// ============================================================
// NPC AI — Two-layer navigation:
//   1) A* waypoint pathfinding for obstacle rings / dead ends
//   2) Smooth local probe-based obstacle avoidance
// ============================================================
class NPCAI {
    constructor(tank) {
        this.tank = tank;
        this.moveAngle = Math.random() * Math.PI * 2;
        this.moveTimer = Utils.randomRange(2, 5);
        this.targetId = -1;
        this.wanderAngle = this.moveAngle;
        this.state = 'wander';
        this.stateTimer = 0;
        this.turnRate = Utils.randomRange(0.5, 2.0);
        this.strafeSign = (Math.random() < 0.5) ? 1 : -1;
        this.strafeTimer = Utils.randomRange(1.5, 4);
        this.stuckTimer = 0;
        this.lastX = tank.x;
        this.lastY = tank.y;

        // Smooth obstacle avoidance state (local layer)
        this._avoidX = 0;
        this._avoidY = 0;
        this._smoothAvoidX = 0;
        this._smoothAvoidY = 0;

        // A* waypoint pathfinding state
        this._waypoints = null;       // array of {x,y} or null
        this._waypointIdx = 0;        // current waypoint index
        this._pathTimer = Utils.randomRange(0, 0.5); // stagger path requests
        this._pathInterval = Utils.randomRange(0.8, 1.2); // how often to re-path
        this._lastTargetX = 0;
        this._lastTargetY = 0;
        this._useWaypoint = false;    // whether current movement uses waypoints
    }

    // ---- Local obstacle probing (unchanged) ----

    _isBlocked(x, y, obstacles, radius) {
        if (!obstacles) return false;
        return !obstacles.isPositionClear(x, y, radius || 24);
    }

    _computeAvoidanceSteering(obstacles, dt) {
        if (!obstacles) return;
        const tank = this.tank;
        const speed = tank.getPixelSpeed();
        const probeLen = 60 + speed * 0.3;
        const probeCount = 9;
        const fanHalf = Math.PI * 0.55;
        let pushX = 0, pushY = 0;

        for (let i = 0; i < probeCount; i++) {
            const t = (i / (probeCount - 1)) * 2 - 1;
            const probeAngle = this.moveAngle + t * fanHalf;
            const steps = 3;
            for (let s = 1; s <= steps; s++) {
                const d = (s / steps) * probeLen;
                const px = tank.x + Math.cos(probeAngle) * d;
                const py = tank.y + Math.sin(probeAngle) * d;
                if (this._isBlocked(px, py, obstacles)) {
                    const distWeight = 1 - (d / probeLen);
                    const centerWeight = 1 - Math.abs(t) * 0.4;
                    const weight = distWeight * centerWeight;
                    pushX -= Math.cos(probeAngle) * weight;
                    pushY -= Math.sin(probeAngle) * weight;
                    break;
                }
            }
        }

        this._avoidX = pushX;
        this._avoidY = pushY;
        const smoothRate = 3.0;
        const lerpT = Math.min(1, dt * smoothRate);
        this._smoothAvoidX += (this._avoidX - this._smoothAvoidX) * lerpT;
        this._smoothAvoidY += (this._avoidY - this._smoothAvoidY) * lerpT;
    }

    _blendWithAvoidance(desiredAngle) {
        const mag = Math.sqrt(this._smoothAvoidX * this._smoothAvoidX + this._smoothAvoidY * this._smoothAvoidY);
        if (mag < 0.01) return desiredAngle;
        const avoidAngle = Math.atan2(this._smoothAvoidY, this._smoothAvoidX);
        const strength = Math.min(0.7, mag * 0.5);
        return Utils.lerpAngle(desiredAngle, avoidAngle, strength);
    }

    // ---- A* waypoint management ----

    _requestPath(tx, ty, obstacles) {
        if (!obstacles || !obstacles.findPath) {
            this._waypoints = null;
            this._useWaypoint = false;
            return;
        }
        const tank = this.tank;
        const path = obstacles.findPath(tank.x, tank.y, tx, ty, 800);
        if (path && path.length > 0) {
            this._waypoints = path;
            this._waypointIdx = 0;
            this._useWaypoint = true;
        } else {
            this._waypoints = null;
            this._useWaypoint = false;
        }
        this._lastTargetX = tx;
        this._lastTargetY = ty;
    }

    // Get the angle toward the current waypoint (or null if no waypoint active)
    _getWaypointAngle() {
        if (!this._waypoints || this._waypointIdx >= this._waypoints.length) {
            this._useWaypoint = false;
            return null;
        }
        const tank = this.tank;
        const wp = this._waypoints[this._waypointIdx];
        const dx = wp.x - tank.x, dy = wp.y - tank.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // Advance to next waypoint when close enough
        if (dist < 40) {
            this._waypointIdx++;
            if (this._waypointIdx >= this._waypoints.length) {
                this._useWaypoint = false;
                return null;
            }
            const wp2 = this._waypoints[this._waypointIdx];
            return Math.atan2(wp2.y - tank.y, wp2.x - tank.x);
        }
        return Math.atan2(dy, dx);
    }

    // Decide whether to use pathfinding for a given target position
    _updatePathfinding(tx, ty, obstacles, dt) {
        this._pathTimer -= dt;
        if (this._pathTimer > 0) return;
        this._pathTimer = this._pathInterval;

        // Check if direct line of sight exists on the nav grid
        const tank = this.tank;
        if (obstacles && obstacles.hasDirectPath && obstacles.hasDirectPath(tank.x, tank.y, tx, ty)) {
            // Direct path is clear — no A* needed
            this._waypoints = null;
            this._useWaypoint = false;
            return;
        }

        // Path is blocked — request A*
        this._requestPath(tx, ty, obstacles);
    }

    // ---- Main update ----

    update(dt, allTanks, playerTank, bullets, worldW, worldH, obstacles) {
        const tank = this.tank;
        if (!tank.alive) return;

        this.stateTimer -= dt;
        this.strafeTimer -= dt;
        if (this.strafeTimer <= 0) {
            this.strafeSign = -this.strafeSign;
            this.strafeTimer = Utils.randomRange(1.5, 4);
        }

        // Compute smooth local avoidance vector (independent of state)
        this._computeAvoidanceSteering(obstacles, dt);

        let isAlerted = tank.hitAlertTimer > 0;

        // --- Find nearest visible target ---
        let nearestTarget = null;
        let nearestDist = Infinity;
        const playerDist = (playerTank && playerTank.alive)
            ? Utils.dist(tank.x, tank.y, playerTank.x, playerTank.y) : Infinity;
        const preferPlayer = playerDist < CONST.NPC_AGGRO_PLAYER_RANGE && playerTank.alive;

        for (let i = 0; i < allTanks.length; i++) {
            const other = allTanks[i];
            if (other.id === tank.id || !other.alive) continue;
            const d = Utils.dist(tank.x, tank.y, other.x, other.y);
            if (d > CONST.NPC_VISION_RANGE) continue;
            if (tank.canSee(other)) {
                if (preferPlayer && other.isPlayer) {
                    nearestTarget = other;
                    nearestDist = d;
                    break;
                }
                if (d < nearestDist) { nearestDist = d; nearestTarget = other; }
            }
        }

        // --- State machine: compute desired move angle ---
        let desiredAngle = this.moveAngle;

        if (nearestTarget) {
            this.state = 'attack';
            this.targetId = nearestTarget.id;
            tank.hitAlertTimer = 0;

            const angleToTarget = Utils.angleBetween(tank.x, tank.y, nearestTarget.x, nearestTarget.y);
            tank.targetTurretAngle = angleToTarget;

            const turretDiff = Math.abs(Utils.angleDiff(tank.turretAngle, angleToTarget));
            if (turretDiff < CONST.NPC_FIRE_AIM_TOLERANCE) {
                const bullet = tank.tryFire(tank.turretAngle);
                if (bullet) bullets.push(bullet);
            }

            // Decide on raw desired approach angle
            let rawDesired;
            if (nearestDist > 350) {
                rawDesired = angleToTarget;
            } else if (nearestDist < 120) {
                rawDesired = angleToTarget + Math.PI;
            } else {
                rawDesired = angleToTarget + this.strafeSign * Math.PI / 2;
            }

            // Use A* pathfinding if direct path to target is blocked
            this._updatePathfinding(nearestTarget.x, nearestTarget.y, obstacles, dt);
            if (this._useWaypoint && nearestDist > 150) {
                const wpAngle = this._getWaypointAngle();
                if (wpAngle !== null) {
                    rawDesired = wpAngle;
                }
            }

            desiredAngle = Utils.lerpAngle(this.moveAngle, rawDesired, dt * 3.5);

        } else if (isAlerted) {
            this.state = 'alert';
            this.targetId = -1;

            tank.targetTurretAngle = Utils.lerpAngle(
                tank.targetTurretAngle, tank.hitAlertAngle,
                Math.min(1, dt * CONST.NPC_ALERT_TURN_SPEED)
            );

            // Try to path toward the hit source
            const alertX = tank.x + Math.cos(tank.hitAlertAngle) * 200;
            const alertY = tank.y + Math.sin(tank.hitAlertAngle) * 200;
            this._updatePathfinding(alertX, alertY, obstacles, dt);

            let rawAlert = tank.hitAlertAngle;
            if (this._useWaypoint) {
                const wpAngle = this._getWaypointAngle();
                if (wpAngle !== null) rawAlert = wpAngle;
            }

            desiredAngle = Utils.lerpAngle(this.moveAngle, rawAlert, dt * 2);

            const turretDiff = Math.abs(Utils.angleDiff(tank.turretAngle, tank.hitAlertAngle));
            if (turretDiff < CONST.NPC_FIRE_AIM_TOLERANCE) {
                for (let i = 0; i < allTanks.length; i++) {
                    const other = allTanks[i];
                    if (other.id === tank.id || !other.alive) continue;
                    const d = Utils.dist(tank.x, tank.y, other.x, other.y);
                    if (d < CONST.NPC_VISION_RANGE && tank.canSee(other)) {
                        const bullet = tank.tryFire(tank.turretAngle);
                        if (bullet) bullets.push(bullet);
                        break;
                    }
                }
            }

        } else {
            this.state = 'wander';
            this.targetId = -1;
            this._waypoints = null;
            this._useWaypoint = false;

            this.moveTimer -= dt;
            if (this.moveTimer <= 0) {
                this.wanderAngle += Utils.randomRange(-0.6, 0.6);
                this.moveTimer = Utils.randomRange(2, 5);
            }

            let wantedAngle = this.wanderAngle;
            if (playerTank && playerTank.alive) {
                const angleToPlayer = Utils.angleBetween(tank.x, tank.y, playerTank.x, playerTank.y);
                wantedAngle = Utils.lerpAngle(this.wanderAngle, angleToPlayer, CONST.NPC_PLAYER_GRAVITY);
            }

            desiredAngle = Utils.lerpAngle(this.moveAngle, wantedAngle, dt * this.turnRate);
            tank.targetTurretAngle = Utils.lerpAngle(tank.targetTurretAngle, desiredAngle, dt * 2);
        }

        // Blend desired direction with smooth local obstacle avoidance
        desiredAngle = this._blendWithAvoidance(desiredAngle);

        // Smoothly steer moveAngle toward final desired angle
        const steerSpeed = this.state === 'attack' ? 5.0 : 3.0;
        this.moveAngle = Utils.lerpAngle(this.moveAngle, desiredAngle, Math.min(1, dt * steerSpeed));

        // --- Apply movement ---
        const pxSpeed = tank.getPixelSpeed();
        const vx = Math.cos(this.moveAngle) * pxSpeed;
        const vy = Math.sin(this.moveAngle) * pxSpeed;
        tank.velX = vx;
        tank.velY = vy;
        tank.bodyAngle = Utils.lerpAngle(tank.bodyAngle, this.moveAngle + Math.PI / 2, Math.min(1, dt * 6));

        let nx = tank.x + vx * dt;
        let ny = tank.y + vy * dt;

        // World bounds — gentle reflection
        const margin = 60;
        if (nx < margin || nx > worldW - margin) {
            this.moveAngle = Math.PI - this.moveAngle;
            this.wanderAngle = this.moveAngle;
            nx = Utils.clamp(nx, margin, worldW - margin);
        }
        if (ny < margin || ny > worldH - margin) {
            this.moveAngle = -this.moveAngle;
            this.wanderAngle = this.moveAngle;
            ny = Utils.clamp(ny, margin, worldH - margin);
        }
        nx = Utils.clamp(nx, margin, worldW - margin);
        ny = Utils.clamp(ny, margin, worldH - margin);

        // Hard obstacle collision (safety net)
        if (obstacles) {
            const corrected = obstacles.collideCircle(nx, ny, 20);
            nx = corrected.x;
            ny = corrected.y;
        }

        // Stuck detection — if stuck, force re-path and random turn
        const movedDist = Utils.dist(nx, ny, this.lastX, this.lastY);
        if (movedDist < pxSpeed * dt * 0.12 && pxSpeed > 0) {
            this.stuckTimer += dt;
            if (this.stuckTimer > 0.5) {
                const sign = (Math.random() < 0.5 ? 1 : -1);
                this.moveAngle += sign * (Math.PI * 0.4 + Math.random() * Math.PI * 0.4);
                this.wanderAngle = this.moveAngle;
                this.stuckTimer = 0;
                // Force immediate re-path on next update
                this._pathTimer = 0;
                this._waypoints = null;
                this._useWaypoint = false;
            }
        } else {
            this.stuckTimer = Math.max(0, this.stuckTimer - dt);
        }

        this.lastX = nx;
        this.lastY = ny;
        tank.x = nx;
        tank.y = ny;
    }
}
