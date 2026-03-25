/* ═══════════════════════════════════════════════════════════════════════════
   npcAI.js — Advanced NPC Intelligence System
   Features:
     1. Threat assessment (aggregate danger evaluation)
     2. Line-of-sight aware shooting (no shooting through walls; gamma exception)
     3. Memory system (remembers seen tanks, pursues them)
     4. Reaction to incoming fire (identifies attacker direction)
     5. Cover-seeking behavior (uses obstacles for regen & evasion)
     6. Bonus usage intelligence (activates pickups optimally)
     7. Smart stat upgrades (role-based, inventory slot planning)
     8. Role system (Hunter, Fortress, Assassin, Support — 4 roles)
     9. Improved pathfinding (escape from enclosures, multi-probe)
    10. Predictive aiming (leads targets with simulated error)
   ═══════════════════════════════════════════════════════════════════════════ */

// ─── Role definitions ────────────────────────────────────────────────────────
var AIRole = {
    HUNTER:   'hunter',    // prioritises speed + damage, aggressive pursuit
    FORTRESS: 'fortress',  // prioritises armor + hp + regen, holds ground
    ASSASSIN: 'assassin',  // prioritises crit + damage, ambush tactics
    SUPPORT:  'support'    // balanced, XP-focused, uses bonuses heavily
};

var ROLE_UPGRADE_PRIORITIES = {
    //                     speed  armor  hp   damage fireRate critMult critChance regen
    [AIRole.HUNTER]:      [0.25,  0.05, 0.10, 0.30,  0.15,   0.05,    0.05,    0.05],
    [AIRole.FORTRESS]:    [0.05,  0.30, 0.25, 0.05,  0.05,   0.05,    0.05,    0.20],
    [AIRole.ASSASSIN]:    [0.15,  0.05, 0.05, 0.25,  0.10,   0.20,    0.15,    0.05],
    [AIRole.SUPPORT]:     [0.15,  0.10, 0.15, 0.15,  0.15,   0.10,    0.10,    0.10]
};

// How each role behaves
var ROLE_BEHAVIOR = {
    [AIRole.HUNTER]: {
        aggressiveness: 0.9,      // 0-1, likelihood to chase
        retreatHpPct:   0.15,     // retreat below this HP%
        preferRange:    250,      // preferred combat range
        coverSeekMult:  0.3,      // how much they seek cover (low = aggressive)
        chaseMemoryMul: 1.5       // multiplier on memory chase duration
    },
    [AIRole.FORTRESS]: {
        aggressiveness: 0.3,
        retreatHpPct:   0.40,
        preferRange:    400,
        coverSeekMult:  1.0,
        chaseMemoryMul: 0.8
    },
    [AIRole.ASSASSIN]: {
        aggressiveness: 0.7,
        retreatHpPct:   0.25,
        preferRange:    200,
        coverSeekMult:  0.6,
        chaseMemoryMul: 1.2
    },
    [AIRole.SUPPORT]: {
        aggressiveness: 0.5,
        retreatHpPct:   0.30,
        preferRange:    350,
        coverSeekMult:  0.7,
        chaseMemoryMul: 1.0
    }
};

// ─── AI States ───────────────────────────────────────────────────────────────
var AIState = {
    IDLE:       'idle',
    WANDER:     'wander',
    CHASE:      'chase',
    ATTACK:     'attack',
    RETREAT:    'retreat',
    SEEK_COVER: 'seek_cover',
    SEEK_BOX:   'seek_box',
    FLEE:       'flee'
};

// ─── Memory Entry ────────────────────────────────────────────────────────────
class MemoryEntry {
    constructor(tankId, x, y, vx, vy, power, time) {
        this.tankId   = tankId;
        this.x        = x;
        this.y        = y;
        this.vx       = vx;       // last known velocity
        this.vy       = vy;
        this.power    = power;
        this.lastSeen = time;     // game-time of last observation
        this.threat   = 0;        // computed threat score
        this.hitMe    = false;    // did this tank shoot us recently?
        this.hitMeTime = 0;
    }
}

// ═══════════════════════════════════════════════════════════════════════════
class NPCAI {
    constructor(tank, obstacles) {
        this.tank = tank;
        this.obstacles = obstacles;

        // ── Role assignment (random at creation) ──
        const roles = [AIRole.HUNTER, AIRole.FORTRESS, AIRole.ASSASSIN, AIRole.SUPPORT];
        this.role = roles[Math.floor(Math.random() * roles.length)];
        this.behavior = ROLE_BEHAVIOR[this.role];

        // ── State machine ──
        this.state      = AIState.WANDER;
        this.stateTimer = 0;          // time in current state
        this.stateDuration = 0;       // planned duration

        // ── Memory ──
        this.memory = new Map();      // tankId -> MemoryEntry
        this.memoryDuration = 8;      // seconds to remember a tank after losing sight

        // ── Targeting ──
        this.targetId      = null;    // current primary target tank id
        this.targetTank    = null;    // direct reference (may be null if out of sight)
        this.lastTargetPos = null;    // {x,y} last known position of target
		this._wanderTarget = null;

        // ── Movement ──
        this.moveAngle     = Math.random() * Math.PI * 2;
        this.desiredAngle  = this.moveAngle;
        this.pathWaypoints = [];
        this.pathIndex     = 0;
        this.pathAge       = 0;       // time since last path request
        this.pathCooldown  = 0;       // minimum time between path requests

        // ── Avoidance ──
        this.avoidVec      = { x: 0, y: 0 };
        this.avoidSmooth   = { x: 0, y: 0 };

        // ── Aiming ──
        this.aimAngle      = tank.turretAngle || 0;
        this.predictError  = (Math.random() - 0.5) * 0.3; // per-NPC aiming imperfection
        this.aimLeadFactor = 0.8 + Math.random() * 0.4;   // 0.8-1.2, how well they lead

        // ── Incoming fire tracking ──
        this.lastHitAngle  = null;    // angle from which last damage came
        this.lastHitTime   = 0;
        this.recentDamage  = 0;       // damage received in last 2 seconds
        this.damageTimer   = 0;

        // ── Cover seeking ──
        this.coverTarget   = null;    // {x,y} of cover position to move to
        this.coverAge      = 0;

        // ── Box seeking ──
        this.boxTarget     = null;    // reference to a box obstacle to go pick up
        this.boxSeekTimer  = 0;

        // ── Stuck detection ──
        this.lastPos       = { x: tank.x, y: tank.y };
        this.stuckTimer    = 0;
        this.stuckThreshold = 0.6;    // seconds with minimal movement
        this.emergencyTimer = 0;

        // ── Upgrade planning ──
        this.wantsInventorySlot = false;
        this.upgradeCheckTimer  = 0;

        // ── Timers ──
        this.scanTimer     = 0;       // time until next full scan
        this.scanInterval  = 0.2;     // scan every 200ms
        this.bonusCheckTimer = 0;
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  MAIN UPDATE
    // ═════════════════════════════════════════════════════════════════════════
    update(dt, allTanks, allBullets, worldW, worldH, obstacles) {
        const t = this.tank;
        if (!t.alive) return;

        this.obstacles = obstacles;
		this._cachedNow = performance.now() / 1000;
		
        this.stateTimer += dt;
        this.pathAge    += dt;
        this.pathCooldown = Math.max(0, this.pathCooldown - dt);
        this.coverAge   += dt;
        this.boxSeekTimer = Math.max(0, this.boxSeekTimer - dt);
        this.damageTimer += dt;
        this.bonusCheckTimer -= dt;
        this.upgradeCheckTimer -= dt;

        // Decay recent damage tracker
        if (this.damageTimer > 2) {
            this.recentDamage = 0;
            this.damageTimer  = 0;
        }

        // ── 1. Periodic scan: update memory, evaluate threats ──
        this.scanTimer -= dt;
        if (this.scanTimer <= 0) {
            this.scanTimer = this.scanInterval;
            this._scanEnvironment(allTanks, allBullets);
        }

        // ── 2. Check bonuses ──
        if (this.bonusCheckTimer <= 0) {
            this.bonusCheckTimer = 1.0;
            this._evaluateBonuses();
        }

        // ── 3. Check upgrades ──
        if (this.upgradeCheckTimer <= 0) {
            this.upgradeCheckTimer = 2.0;
            this._smartUpgrade();
        }

        // ── 4. State machine decision ──
        this._decideState(allTanks, allBullets, worldW, worldH);

        // ── 5. Execute current state ──
        this._executeState(dt, allTanks, allBullets, worldW, worldH);

        // ── 6. Compute avoidance ──
        this._computeAvoidance(dt, worldW, worldH);

        // ── 7. Apply movement ──
        this._applyMovement(dt, worldW, worldH);

        // ── 8. Aim turret ──
        this._updateAim(dt, allTanks);

        // ── 9. Fire decision ──
        const fireResult = this._fireDecision(dt, allTanks, allBullets);

        // ── 10. Stuck detection ──
        this._detectStuck(dt, worldW, worldH);

        // ── 11. Expire old memories ──
        this._expireMemory();
		
		return fireResult;
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  1. SCAN & MEMORY — update memory entries, detect threats, incoming fire
    // ═════════════════════════════════════════════════════════════════════════
    _scanEnvironment(allTanks, allBullets) {
        const t = this.tank;
        const now = this._cachedNow || (performance.now() / 1000);
        const visionRange = (t.stats.speed || 3) * 120 + 500;
        const visionAngle = Math.PI * 0.85;

        for (let idx = 0; idx < allTanks.length; idx++) {
            const other = allTanks[idx];
            if (other === t || !other.alive) continue;

            const dx = other.x - t.x;
            const dy = other.y - t.y;
            const distSq = dx * dx + dy * dy;

            if (distSq > visionRange * visionRange) continue;
            const dist = Math.sqrt(distSq);

            let canSee = false;
            const angleToOther = Math.atan2(dy, dx);
            let angleDiff = angleToOther - this.moveAngle;
            angleDiff = Math.atan2(Math.sin(angleDiff), Math.cos(angleDiff));
            if (Math.abs(angleDiff) < visionAngle || dist < 150) {
                canSee = this.obstacles && this.obstacles.hasDirectPath
                    ? this.obstacles.hasDirectPath(t.x, t.y, other.x, other.y)
                    : true;
            }

            if (canSee) {
                const entry = this.memory.get(other.id) || new MemoryEntry(other.id, 0, 0, 0, 0, 0, 0);
                entry.x = other.x;
                entry.y = other.y;
                entry.vx = other.velX || other.vx || 0;
                entry.vy = other.velY || other.vy || 0;
                entry.power = other.getPower ? other.getPower() : 1;
                entry.lastSeen = now;
                this.memory.set(other.id, entry);
            }
        }

        // Track incoming bullets — only check close ones
        for (let idx = 0; idx < allBullets.length; idx++) {
            const b = allBullets[idx];
            if (b.ownerId === t.id || !b.alive) continue;
            const bx = b.x - t.x;
            const by = b.y - t.y;
            if (bx * bx + by * by < 6400) { // 80^2
                this.lastHitAngle = Math.atan2(-by, -bx);
                this.lastHitTime = now;
                const shooterEntry = this.memory.get(b.ownerId);
                if (shooterEntry) {
                    shooterEntry.hitMe = true;
                    shooterEntry.hitMeTime = now;
                }
            }
        }
    }



    // ═════════════════════════════════════════════════════════════════════════
    //  THREAT ASSESSMENT — computes aggregate threat from all known enemies
    // ═════════════════════════════════════════════════════════════════════════
    _computeThreats() {
        const t = this.tank;
        const now = this._cachedNow || (performance.now() / 1000);
        let totalThreat = 0;
        let highestThreatId = null;
        let highestThreat = 0;

        for (const [id, mem] of this.memory) {
            const age = now - mem.lastSeen;
            if (age > this.memoryDuration * (this.behavior.chaseMemoryMul || 1)) continue;

            const dx = mem.x - t.x;
            const dy = mem.y - t.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            let threat = (mem.power + 1) / Math.max(dist, 50);
            if (mem.hitMe && (now - mem.hitMeTime) < 4) {
                threat *= 3.0;
            }
            threat *= Math.max(0, 1 - age / this.memoryDuration);
            mem.threat = threat;
            totalThreat += threat;
            if (threat > highestThreat) {
                highestThreat = threat;
                highestThreatId = id;
            }
        }
        return { totalThreat, highestThreatId, highestThreat };
    }


    // ═════════════════════════════════════════════════════════════════════════
    //  2. STATE DECISION
    // ═════════════════════════════════════════════════════════════════════════
    _decideState(allTanks, allBullets, worldW, worldH) {
        const t = this.tank;
        const hpPct = t.stats.hp / t.stats.maxHp;
        const { totalThreat, highestThreatId, highestThreat } = this._computeThreats();

        // Find target tank by scanning (avoid .find)
        let targetTank = null;
        if (highestThreatId != null) {
            for (let i = 0; i < allTanks.length; i++) {
                if (allTanks[i].id === highestThreatId && allTanks[i].alive) {
                    targetTank = allTanks[i];
                    break;
                }
            }
        }

        // React to incoming fire
        const now = performance.now() / 1000;
        if (!targetTank && this.lastHitAngle !== null && (now - this.lastHitTime) < 2.0) {
            for (const [id, mem] of this.memory) {
                if (mem.hitMe && (now - mem.hitMeTime) < 3) {
                    for (let i = 0; i < allTanks.length; i++) {
                        if (allTanks[i].id === id && allTanks[i].alive) {
                            targetTank = allTanks[i];
                            break;
                        }
                    }
                    if (targetTank) break;
                }
            }
        }

        this.targetId = highestThreatId;
        this.targetTank = targetTank;

        if (hpPct < this.behavior.retreatHpPct * 0.5 && totalThreat > 0.02) {
            this._transitionTo(AIState.FLEE);
            return;
        }

        if (hpPct < this.behavior.retreatHpPct && totalThreat > 0.01) {
            if (this.state !== AIState.RETREAT && this.state !== AIState.SEEK_COVER) {
                this._transitionTo(AIState.SEEK_COVER);
            }
            return;
        }

        if (totalThreat < 0.01 && this.boxSeekTimer <= 0) {
            const nearBox = this._findNearestBox(600);
            if (nearBox) {
                this.boxTarget = nearBox;
                this._transitionTo(AIState.SEEK_BOX);
                return;
            }
        }

        if (targetTank) {
            const dx = targetTank.x - t.x;
            const dy = targetTank.y - t.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const hasLOS = this.obstacles && this.obstacles.hasDirectPath
                ? this.obstacles.hasDirectPath(t.x, t.y, targetTank.x, targetTank.y)
                : true;

            if (hasLOS && dist < this.behavior.preferRange * 1.5) {
                this._transitionTo(AIState.ATTACK);
            } else {
                this._transitionTo(AIState.CHASE);
            }
            return;
        }

        if (highestThreatId != null) {
            const mem = this.memory.get(highestThreatId);
            if (mem) {
                this.lastTargetPos = { x: mem.x, y: mem.y };
                this._transitionTo(AIState.CHASE);
                return;
            }
        }

        if (this.state !== AIState.WANDER || this.stateTimer > this.stateDuration) {
            this._transitionTo(AIState.WANDER);
        }
    }


    _transitionTo(newState) {
        if (this.state === newState) return; // don't reset timer if same state
        this.state      = newState;
        this.stateTimer = 0;
		this.avoidSmooth.x = 0;
		this.avoidSmooth.y = 0;
        switch (newState) {
            case AIState.WANDER:
                this.stateDuration = 3 + Math.random() * 5;
                this.desiredAngle  = Math.random() * Math.PI * 2;
                this.pathWaypoints = [];
                break;
            case AIState.FLEE:
                this.stateDuration = 4 + Math.random() * 3;
                break;
            case AIState.SEEK_COVER:
                this.stateDuration = 5;
                this.coverTarget   = null;
                break;
            case AIState.SEEK_BOX:
                this.stateDuration = 6;
                break;
            case AIState.ATTACK:
                this.stateDuration = 10;
                break;
            case AIState.CHASE:
                this.stateDuration = 8;
                break;
        }
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  3. STATE EXECUTION
    // ═════════════════════════════════════════════════════════════════════════
    _executeState(dt, allTanks, allBullets, worldW, worldH) {
        switch (this.state) {
            case AIState.WANDER:     this._execWander(dt, worldW, worldH); break;
            case AIState.CHASE:      this._execChase(dt, allTanks, worldW, worldH); break;
            case AIState.ATTACK:     this._execAttack(dt, allTanks, worldW, worldH); break;
            case AIState.RETREAT:    this._execRetreat(dt, allTanks, worldW, worldH); break;
            case AIState.SEEK_COVER: this._execSeekCover(dt, allTanks, worldW, worldH); break;
            case AIState.FLEE:       this._execFlee(dt, allTanks, worldW, worldH); break;
            case AIState.SEEK_BOX:   this._execSeekBox(dt, worldW, worldH); break;
        }
    }

    // ── WANDER ──
    _execWander(dt, worldW, worldH) {
		const t = this.tank;
	
		// Время вышло или ещё нет цели — выбрать новую точку
		if (this.stateTimer > this.stateDuration || !this._wanderTarget) {
			this._pickNewWanderTarget(worldW, worldH);
			this.stateDuration = 3 + Math.random() * 5;
			this.stateTimer = 0;
		}
	
		// Двигаться к точке
		if (this._wanderTarget) {
			const dx = this._wanderTarget.x - t.x;
			const dy = this._wanderTarget.y - t.y;
			const dist = Math.sqrt(dx * dx + dy * dy);
	
			if (dist < 60) {
				// Достигли — новая точка
				this._pickNewWanderTarget(worldW, worldH);
			} else {
				this.desiredAngle = Math.atan2(dy, dx);
			}
		}
	
		// Drift toward center if far out
		const cx = worldW / 2, cy = worldH / 2;
		const dxC = cx - t.x, dyC = cy - t.y;
		const distC = Math.sqrt(dxC * dxC + dyC * dyC);
		if (distC > worldW * 0.4) {
			const toCenter = Math.atan2(dyC, dxC);
			this.desiredAngle = this._lerpAngle(this.desiredAngle, toCenter, 0.3);
		}
	}


    // ── CHASE ──
    _execChase(dt, allTanks, worldW, worldH) {
        const t = this.tank;
        let tx, ty;

        if (this.targetTank && this.targetTank.alive) {
            tx = this.targetTank.x;
            ty = this.targetTank.y;
            this.lastTargetPos = { x: tx, y: ty };
        } else if (this.lastTargetPos) {
            // Chase last known position from memory
            const mem = this.targetId ? this.memory.get(this.targetId) : null;
            if (mem) {
                // Extrapolate position based on last known velocity
                const elapsed = performance.now() / 1000 - mem.lastSeen;
                tx = mem.x + mem.vx * elapsed * 0.5; // assume they slow down
                ty = mem.y + mem.vy * elapsed * 0.5;
            } else {
                tx = this.lastTargetPos.x;
                ty = this.lastTargetPos.y;
            }
        } else {
            this._transitionTo(AIState.WANDER);
            return;
        }

        const dx = tx - t.x;
        const dy = ty - t.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // If very close to last known position and no target visible, wander
        if (!this.targetTank && dist < 80) {
            this._transitionTo(AIState.WANDER);
            return;
        }

        // Use pathfinding if there's no direct path
        const hasDirectPath = this.obstacles && this.obstacles.hasDirectPath
            ? this.obstacles.hasDirectPath(t.x, t.y, tx, ty)
            : true;

        if (!hasDirectPath && this.pathCooldown <= 0) {
            this._requestPath(tx, ty);
        }

        if (this.pathWaypoints.length > 0 && !hasDirectPath) {
            this.desiredAngle = this._followPath();
        } else {
            this.desiredAngle = Math.atan2(dy, dx);
        }
    }

    // ── ATTACK ──
    _execAttack(dt, allTanks, worldW, worldH) {
        const t = this.tank;
        if (!this.targetTank || !this.targetTank.alive) {
            this._transitionTo(AIState.WANDER);
            return;
        }

        const dx = this.targetTank.x - t.x;
        const dy = this.targetTank.y - t.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const prefRange = this.behavior.preferRange;

        // Strafe: maintain preferred distance
        let moveTowardAngle = Math.atan2(dy, dx);

        if (dist < prefRange * 0.6) {
            // Too close — back away at an angle
            moveTowardAngle = moveTowardAngle + Math.PI + (Math.random() - 0.5) * 1.0;
        } else if (dist > prefRange * 1.4) {
            // Too far — close in
            moveTowardAngle = moveTowardAngle + (Math.random() - 0.5) * 0.4;
        } else {
            // Good range — strafe
            const strafeDir = (this.tank.id % 2 === 0) ? 1 : -1;
            moveTowardAngle = moveTowardAngle + (Math.PI / 2) * strafeDir;
        }

        // If no LOS, try to reposition
        const hasLOS = this.obstacles && this.obstacles.hasDirectPath
            ? this.obstacles.hasDirectPath(t.x, t.y, this.targetTank.x, this.targetTank.y)
            : true;

        if (!hasLOS) {
            // Can't shoot — move toward target to get LOS
            // Check if we have gamma shot (can shoot through walls)
            const hasGamma = t.hasActiveBonus && t.hasActiveBonus('gamma_shot');
            if (!hasGamma) {
                // Pathfind to a position with LOS
                if (this.pathCooldown <= 0) {
                    this._requestPath(this.targetTank.x, this.targetTank.y);
                }
                if (this.pathWaypoints.length > 0) {
                    this.desiredAngle = this._followPath();
                    return;
                }
                this.desiredAngle = moveTowardAngle;
                return;
            }
        }

        this.desiredAngle = moveTowardAngle;
    }

    // ── RETREAT / SEEK_COVER ──
    _execSeekCover(dt, allTanks, worldW, worldH) {
        const t = this.tank;

        // Find a cover position if we don't have one or it's stale
        if (!this.coverTarget || this.coverAge > 3) {
            this.coverTarget = this._findCoverPosition(allTanks, worldW, worldH);
            this.coverAge = 0;
        }

        if (this.coverTarget) {
            const dx = this.coverTarget.x - t.x;
            const dy = this.coverTarget.y - t.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < 40) {
                // Reached cover — stay and regen
                this._transitionTo(AIState.RETREAT);
                return;
            }

            const hasDirectPath = this.obstacles && this.obstacles.hasDirectPath
                ? this.obstacles.hasDirectPath(t.x, t.y, this.coverTarget.x, this.coverTarget.y)
                : true;

            if (!hasDirectPath && this.pathCooldown <= 0) {
                this._requestPath(this.coverTarget.x, this.coverTarget.y);
            }

            if (this.pathWaypoints.length > 0 && !hasDirectPath) {
                this.desiredAngle = this._followPath();
            } else {
                this.desiredAngle = Math.atan2(dy, dx);
            }
        } else {
            // No cover found — just flee
            this._transitionTo(AIState.FLEE);
        }
    }

    _execRetreat(dt, allTanks, worldW, worldH) {
        const t = this.tank;
        // Idle behind cover, regenerating
        // Slight movement to avoid being a sitting duck
        if (this.stateTimer > 3 || t.hp / t.stats.hp > 0.7) {
            this._transitionTo(AIState.WANDER);
        }
        // Stay mostly still, maybe wiggle a little
        this.desiredAngle = this.moveAngle + (Math.random() - 0.5) * 0.3;
    }

    // ── FLEE ──
    _execFlee(dt, allTanks, worldW, worldH) {
        const t = this.tank;
        // Run away from the highest threat
        const { highestThreatId } = this._computeThreats();
        if (highestThreatId != null) {
            const mem = this.memory.get(highestThreatId);
            if (mem) {
                const awayAngle = Math.atan2(t.y - mem.y, t.x - mem.x);
                this.desiredAngle = awayAngle + (Math.random() - 0.5) * 0.5;
            }
        }
        // Also seek cover while fleeing
        if (!this.coverTarget || this.coverAge > 2) {
            this.coverTarget = this._findCoverPosition(allTanks, worldW, worldH);
            this.coverAge = 0;
        }
        if (this.coverTarget) {
            const dx = this.coverTarget.x - t.x;
            const dy = this.coverTarget.y - t.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 50) {
                this._transitionTo(AIState.RETREAT);
                return;
            }
            const coverAngle = Math.atan2(dy, dx);
            // Blend flee direction with cover direction
            this.desiredAngle = this._lerpAngle(this.desiredAngle, coverAngle, 0.4);
        }

        if (this.stateTimer > this.stateDuration) {
            this._transitionTo(AIState.WANDER);
        }
    }

    // ── SEEK_BOX ──
    _execSeekBox(dt, worldW, worldH) {
        const t = this.tank;

        if (!this.boxTarget || (this.boxTarget.hp !== undefined && this.boxTarget.hp <= 0)) {
            this.boxTarget    = null;
            this.boxSeekTimer = 5; // cooldown before seeking another box
            this._transitionTo(AIState.WANDER);
            return;
        }

        const dx = this.boxTarget.x - t.x;
        const dy = this.boxTarget.y - t.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 60) {
            // Close enough — shoot the box
            this.aimAngle = Math.atan2(dy, dx);
            // State will naturally exit when box is destroyed
        }

        const hasDirectPath = this.obstacles && this.obstacles.hasDirectPath
            ? this.obstacles.hasDirectPath(t.x, t.y, this.boxTarget.x, this.boxTarget.y)
            : true;

        if (!hasDirectPath && this.pathCooldown <= 0) {
            this._requestPath(this.boxTarget.x, this.boxTarget.y);
        }

        if (this.pathWaypoints.length > 0 && !hasDirectPath) {
            this.desiredAngle = this._followPath();
        } else {
            this.desiredAngle = Math.atan2(dy, dx);
        }

        if (this.stateTimer > this.stateDuration) {
            this.boxTarget    = null;
            this.boxSeekTimer = 5;
            this._transitionTo(AIState.WANDER);
        }
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  4. AVOIDANCE — multi-probe obstacle + wall avoidance
    // ═════════════════════════════════════════════════════════════════════════
    _computeAvoidance(dt, worldW, worldH) {
        const t = this.tank;
        const speed = t.getPixelSpeed ? t.getPixelSpeed() : (t.stats.speed * 40);
        const probeLen = 60 + speed * 0.3;
        const numProbes = 5;
        const fanAngle = Math.PI * 0.7;

        let avX = 0, avY = 0;

        for (let i = 0; i < numProbes; i++) {
            const frac = (i / (numProbes - 1)) - 0.5;
            const angle = this.moveAngle + frac * fanAngle;
            const px = t.x + Math.cos(angle) * probeLen;
            const py = t.y + Math.sin(angle) * probeLen;
            let blocked = false;

            if (px < 40 || px > worldW - 40 || py < 40 || py > worldH - 40) {
                blocked = true;
            }

            if (!blocked && this.obstacles && this.obstacles._getNearby) {
                const nearby = this.obstacles._getNearby(px, py, 50);
                for (let j = 0; j < nearby.length; j++) {
                    const o = nearby[j];
                    const odx = px - o.x;
                    const ody = py - o.y;
                    const oRad = o.radius + 22;
                    if (odx * odx + ody * ody < oRad * oRad) {
                        blocked = true;
                        break;
                    }
                }
            }

            if (blocked) {
                const weight = 1 - Math.abs(frac) * 0.6;
                avX -= Math.cos(angle) * weight;
                avY -= Math.sin(angle) * weight;
            }
        }

        const smooth = 0.2;
        this.avoidSmooth.x += (avX - this.avoidSmooth.x) * smooth;
        this.avoidSmooth.y += (avY - this.avoidSmooth.y) * smooth;

        const avoidMag = Math.sqrt(this.avoidSmooth.x * this.avoidSmooth.x + this.avoidSmooth.y * this.avoidSmooth.y);
        if (avoidMag > 0.1) {
            const avoidAngle = Math.atan2(this.avoidSmooth.y, this.avoidSmooth.x);
            const blendStr = Math.min(avoidMag * 0.5, 0.6);
            this.desiredAngle = this._lerpAngle(this.desiredAngle, avoidAngle, blendStr);
        }
    }




    // ═════════════════════════════════════════════════════════════════════════
    //  5. MOVEMENT — smooth steering + application
    // ═════════════════════════════════════════════════════════════════════════
    _applyMovement(dt, worldW, worldH) {
        const t = this.tank;

		// Protect against NaN infection
		if (isNaN(this.desiredAngle)) this.desiredAngle = Math.random() * Math.PI * 2;
		if (isNaN(this.moveAngle))    this.moveAngle = this.desiredAngle;
	
		const turnRate = 4.0;
		let diff = this.desiredAngle - this.moveAngle;
		diff = Math.atan2(Math.sin(diff), Math.cos(diff));
		this.moveAngle += Math.sign(diff) * Math.min(Math.abs(diff), turnRate * dt);
		this.moveAngle = Math.atan2(Math.sin(this.moveAngle), Math.cos(this.moveAngle));

        let speedMul = 1.0;
        if (this.state === AIState.RETREAT) speedMul = 0.2;
        else if (this.state === AIState.FLEE) speedMul = 1.0;
        else if (this.state === AIState.ATTACK) speedMul = 0.7;

        const speed = (t.getPixelSpeed ? t.getPixelSpeed() : (t.stats.speed * 40)) * speedMul;
        const vx = Math.cos(this.moveAngle) * speed;
        const vy = Math.sin(this.moveAngle) * speed;
        t.velX = vx;
        t.velY = vy;

        const nx = t.x + vx * dt;
        const ny = t.y + vy * dt;
        const margin = 25;
		
    // DEBUG: поймать первопричину
    if (!isNaN(t.x) && isNaN(nx) && !this._nanRootFound) {
        this._nanRootFound = true;
        console.error(`[NaN ROOT] Tank #${t.id} t.x=${t.x} vx=${vx} dt=${dt} moveAngle=${this.moveAngle} speed=${speed} speedMul=${speedMul}`);
    }
		
        t.x = Math.max(margin, Math.min(worldW - margin, nx));
        t.y = Math.max(margin, Math.min(worldH - margin, ny));

        // Collision via ObstacleManager's own method (uses spatial hash internally)
        if (this.obstacles && this.obstacles.collideCircle) {
            const corrected = this.obstacles.collideCircle(t.x, t.y, 20);
            t.x = corrected.x;
            t.y = corrected.y;
        }

        // Update body angle to face movement direction
        t.bodyAngle = Utils.lerpAngle(t.bodyAngle, this.moveAngle + Math.PI / 2, Math.min(1, dt * 6));

        // Wall reflection — FIX: sync desiredAngle
		if (t.x <= margin + 1 || t.x >= worldW - margin - 1) {
			this.moveAngle = Math.PI - this.moveAngle;
			this.desiredAngle = this.moveAngle; // <-- ДОБАВИТЬ
			this.avoidSmooth.x = 0;             // <-- ДОБАВИТЬ
			this.avoidSmooth.y = 0;             // <-- ДОБАВИТЬ
		}
		if (t.y <= margin + 1 || t.y >= worldH - margin - 1) {
			this.moveAngle = -this.moveAngle;
			this.desiredAngle = this.moveAngle; // <-- ДОБАВИТЬ
			this.avoidSmooth.x = 0;             // <-- ДОБАВИТЬ
			this.avoidSmooth.y = 0;             // <-- ДОБАВИТЬ
		}
		
		if (isNaN(t.x) || isNaN(t.y)) {
			t.x = this.lastPos.x || worldW / 2;
			t.y = this.lastPos.y || worldH / 2;
			this.moveAngle = Math.random() * Math.PI * 2;
			this.desiredAngle = this.moveAngle;
		}
    }


    // ═════════════════════════════════════════════════════════════════════════
    //  6. AIMING — predictive targeting with error
    // ═════════════════════════════════════════════════════════════════════════
    _updateAim(dt, allTanks) {
        const t = this.tank;
        let aimTarget = null;

        if (this.targetTank && this.targetTank.alive) {
            aimTarget = this.targetTank;
        }

        // Fallback: if hit from behind, aim at inferred direction
        if (!aimTarget && this.lastHitAngle !== null) {
            const now = performance.now() / 1000;
            if (now - this.lastHitTime < 2) {
                this.aimAngle = this._lerpAngle(this.aimAngle, this.lastHitAngle, 6.0 * dt);
                t.targetTurretAngle = this.aimAngle;
                return;
            }
        }

        if (!aimTarget) {
            // Aim forward along movement
            this.aimAngle = this._lerpAngle(this.aimAngle, this.moveAngle, 3.0 * dt);
            t.targetTurretAngle = this.aimAngle;
            return;
        }

        // Predictive aiming
        const dx = aimTarget.x - t.x;
        const dy = aimTarget.y - t.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        const bulletSpeed = CONST.BULLET_BASE_SPEED + Math.max(0, t.stats.damage - CONST.MIN_DAMAGE) * CONST.BULLET_DAMAGE_SPEED_SCALE;
        const tof = dist / bulletSpeed;

        const tvx = aimTarget.velX || aimTarget.vx || 0;
        const tvy = aimTarget.velY || aimTarget.vy || 0;

        const lead = tof * this.aimLeadFactor;
        const predX = aimTarget.x + tvx * lead;
        const predY = aimTarget.y + tvy * lead;

        const errPhase = (performance.now() * 0.001) * 1.7 + this.predictError * 10;
        const aimErr = Math.sin(errPhase) * 0.04;

        const goalAngle = Math.atan2(predY - t.y, predX - t.x) + aimErr;

        // Fast turret rotation: 8 rad/s
        this.aimAngle = this._lerpAngle(this.aimAngle, goalAngle, 8.0 * dt);
        t.targetTurretAngle = this.aimAngle;
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  7. FIRE DECISION — don't shoot through walls, use gamma exception
    // ═════════════════════════════════════════════════════════════════════════
    _fireDecision(dt, allTanks, allBullets) {
        const t = this.tank;
        if (!t.tryFire) return null;

        let shouldFire = false;
        let fireTarget = this.targetTank;

        // SEEK_BOX: shoot at the box
        if (this.state === AIState.SEEK_BOX && this.boxTarget) {
            const dx = this.boxTarget.x - t.x;
            const dy = this.boxTarget.y - t.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 400) {
                const hasLOS = this.obstacles && this.obstacles.hasDirectPath
                    ? this.obstacles.hasDirectPath(t.x, t.y, this.boxTarget.x, this.boxTarget.y)
                    : true;
                if (hasLOS) shouldFire = true;
            }
        }

        // Attack/Chase: shoot at target
        if (!shouldFire && (this.state === AIState.ATTACK || this.state === AIState.CHASE) && fireTarget && fireTarget.alive) {
            const dx = fireTarget.x - t.x;
            const dy = fireTarget.y - t.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const hasGamma = t.hasActiveBonus && t.hasActiveBonus('gamma');
            const hasLOS = this.obstacles && this.obstacles.hasDirectPath
                ? this.obstacles.hasDirectPath(t.x, t.y, fireTarget.x, fireTarget.y)
                : true;

            if (hasLOS || hasGamma) {
                const aimToTarget = Math.atan2(dy, dx);
                let angleDiff = this.aimAngle - aimToTarget;
                angleDiff = Math.atan2(Math.sin(angleDiff), Math.cos(angleDiff));
                const tolerance = (t.hasAutoAim && t.hasAutoAim()) ? 0.5 : 0.2;
                if (Math.abs(angleDiff) < tolerance && dist < 800) {
                    shouldFire = true;
                }
            }
        }

        // Flee/retreat: fire backward
        if (!shouldFire && (this.state === AIState.FLEE || this.state === AIState.RETREAT) && fireTarget && fireTarget.alive) {
            const dx = fireTarget.x - t.x;
            const dy = fireTarget.y - t.y;
            const aimToTarget = Math.atan2(dy, dx);
            let angleDiff = this.aimAngle - aimToTarget;
            angleDiff = Math.atan2(Math.sin(angleDiff), Math.cos(angleDiff));
            const hasLOS = this.obstacles && this.obstacles.hasDirectPath
                ? this.obstacles.hasDirectPath(t.x, t.y, fireTarget.x, fireTarget.y)
                : true;
            if (Math.abs(angleDiff) < 0.3 && hasLOS) {
                shouldFire = true;
            }
        }

        if (shouldFire) {
            // Fire using the AIM angle, not turretAngle (which may lag behind)
            const result = t.tryFire(this.aimAngle);
            if (result) return result;
        }
        return null;
    }


    // ═════════════════════════════════════════════════════════════════════════
    //  8. COVER FINDING — find obstacle to hide behind
    // ═════════════════════════════════════════════════════════════════════════
    _findCoverPosition(allTanks, worldW, worldH) {
        const t = this.tank;
        if (!this.obstacles || !this.obstacles._getNearby) return null;

        const { highestThreatId } = this._computeThreats();
        let threatAngle = this.lastHitAngle || 0;
        if (highestThreatId) {
            const mem = this.memory.get(highestThreatId);
            if (mem) threatAngle = Math.atan2(mem.y - t.y, mem.x - t.x);
        }

        const nearby = this.obstacles._getNearby(t.x, t.y, 500);
        let bestScore = -Infinity;
        let bestPos = null;

        for (let i = 0; i < nearby.length; i++) {
            const o = nearby[i];
            const oRad = o.radius || 30;
            const behindX = o.x - Math.cos(threatAngle) * (oRad + 30);
            const behindY = o.y - Math.sin(threatAngle) * (oRad + 30);

            const dx = behindX - t.x;
            const dy = behindY - t.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 500) continue;
            if (behindX < 30 || behindX > worldW - 30 || behindY < 30 || behindY > worldH - 30) continue;

            let score = 400 - dist;
            if (o.type === ObsType.CLIFF) score += 200;
            if (score > bestScore) {
                bestScore = score;
                bestPos = { x: behindX, y: behindY };
            }
        }
        return bestPos;
    }


    // ═════════════════════════════════════════════════════════════════════════
    //  9. BOX FINDING — locate nearest box to collect
    // ═════════════════════════════════════════════════════════════════════════
    _findNearestBox(maxDist) {
        const t = this.tank;
        if (!this.obstacles) return null;
        const obs = this.obstacles.obstacles || this.obstacles.list || [];

        let closest     = null;
        let closestDist = maxDist;

        for (const o of obs) {
            // Identify boxes by type
            const isBox = (typeof ObsType !== 'undefined' &&
                          (o.type === ObsType.BOX_WOOD || o.type === ObsType.BOX_IRON || o.type === ObsType.BOX_PLAT))
                          || o.isBox;
            if (!isBox) continue;
            if (o.hp !== undefined && o.hp <= 0) continue;

            // Check if this NPC can actually damage it
            const dmg = t.stats.damage || 10;
            if (typeof ObsType !== 'undefined') {
                if (o.type === ObsType.BOX_IRON && dmg < 500) continue;
                if (o.type === ObsType.BOX_PLAT && dmg < 10000) continue;
            }

            const dx = o.x - t.x;
            const dy = o.y - t.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < closestDist) {
                closestDist = dist;
                closest = o;
            }
        }

        return closest;
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  10. PATHFINDING — request path and follow waypoints
    // ═════════════════════════════════════════════════════════════════════════
    _requestPath(destX, destY) {
        if (!this.obstacles || !this.obstacles.findPath) return;
        this.pathCooldown = 0.5; // min time between requests
        const t = this.tank;

        try {
            const path = this.obstacles.findPath(t.x, t.y, destX, destY);
            if (path && path.length > 0) {
                this.pathWaypoints = path;
                this.pathIndex     = 0;
                this.pathAge       = 0;
            } else {
                // A* failed — try emergency escape
                this._emergencyEscape();
            }
        } catch (e) {
            this.pathWaypoints = [];
        }
    }

    _followPath() {
		const t = this.tank;
		if (this.pathIndex >= this.pathWaypoints.length) {
			this.pathWaypoints = [];
			// FIX: не возвращать desiredAngle если он NaN
			return isNaN(this.desiredAngle) ? this.moveAngle : this.desiredAngle;
		}
	
		const wp = this.pathWaypoints[this.pathIndex];
		const dx = wp.x - t.x;
		const dy = wp.y - t.y;
		const dist = Math.sqrt(dx * dx + dy * dy);
	
		if (dist < 30) {
			this.pathIndex++;
			if (this.pathIndex >= this.pathWaypoints.length) {
				this.pathWaypoints = [];
				return isNaN(this.desiredAngle) ? this.moveAngle : this.desiredAngle;
			}
			const nextWp = this.pathWaypoints[this.pathIndex];
			return Math.atan2(nextWp.y - t.y, nextWp.x - t.x);
		}
	
		return Math.atan2(dy, dx);
	}

    // Emergency: try 8 directions to find a free one
    _emergencyEscape() {
        const t = this.tank;
        const dist = 80;

        for (let i = 0; i < 8; i++) {
            const angle = (Math.PI * 2 * i) / 8;
            const tx = t.x + Math.cos(angle) * dist;
            const ty = t.y + Math.sin(angle) * dist;

            let clear = true;
            if (this.obstacles) {
                const obs = this.obstacles.obstacles || this.obstacles.list || [];
                for (const o of obs) {
                    if (o.hp !== undefined && o.hp <= 0) continue;
                    const dx = tx - o.x;
                    const dy = ty - o.y;
                    const r = (o.radius || 30) + 20;
                    if (dx * dx + dy * dy < r * r) { clear = false; break; }
                }
            }

            if (clear) {
                this.desiredAngle = angle;
                this.pathWaypoints = [[tx, ty]];
                this.pathIndex = 0;
                return;
            }
        }

        // Really stuck — try 16 directions at larger distance
        for (let i = 0; i < 16; i++) {
            const angle = (Math.PI * 2 * i) / 16;
            const tx = t.x + Math.cos(angle) * 150;
            const ty = t.y + Math.sin(angle) * 150;

            let clear = true;
            if (this.obstacles) {
                const obs = this.obstacles.obstacles || this.obstacles.list || [];
                for (const o of obs) {
                    if (o.hp !== undefined && o.hp <= 0) continue;
                    const dx = tx - o.x;
                    const dy = ty - o.y;
                    const r = (o.radius || 30) + 20;
                    if (dx * dx + dy * dy < r * r) { clear = false; break; }
                }
            }

            if (clear) {
                this.desiredAngle = angle;
                return;
            }
        }

        // Last resort: random direction
        this.desiredAngle = Math.random() * Math.PI * 2;
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  11. STUCK DETECTION
    // ═════════════════════════════════════════════════════════════════════════
    _detectStuck(dt, worldW, worldH) {
        const t = this.tank;
        const dx = t.x - this.lastPos.x;
        const dy = t.y - this.lastPos.y;
        const moved = Math.sqrt(dx * dx + dy * dy);

        if (moved < 2) {
            this.stuckTimer += dt;
        } else {
            this.stuckTimer = 0;
        }

        this.lastPos.x = t.x;
        this.lastPos.y = t.y;

        if (this.stuckTimer > this.stuckThreshold) {
            this.stuckTimer = 0;
            this.emergencyTimer = 0.5;
            this._emergencyEscape();
            // Force a path recalculation
            this.pathCooldown = 0;
            this.pathWaypoints = [];
        }

        // Emergency movement: temporarily override desired angle
        if (this.emergencyTimer > 0) {
            this.emergencyTimer -= dt;
        }
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  12. BONUS INTELLIGENCE — activate collected bonuses wisely
    // ═════════════════════════════════════════════════════════════════════════
    _evaluateBonuses() {
        const t = this.tank;
        if (!t.inventory || t.inventory.length === 0) return;
        if (!t.activateBonus) return;

        const hpPct = t.hp / t.stats.hp;
        const { totalThreat, highestThreat } = this._computeThreats();
        const inCombat = this.state === AIState.ATTACK || this.state === AIState.CHASE;
        const inDanger = hpPct < this.behavior.retreatHpPct || this.state === AIState.FLEE;

        for (let i = t.inventory.length - 1; i >= 0; i--) {
            const bonus = t.inventory[i];
            if (!bonus) continue;

            let shouldUse = false;

            // ── Shield bonuses: use when taking damage or low HP ──
            if (this._isBonusType(bonus, 'shield') || this._isBonusType(bonus, 'mirror')) {
                if (inDanger || (inCombat && hpPct < 0.5)) {
                    shouldUse = true;
                }
            }

            // ── Damage bonuses: use in combat ──
            if (this._isBonusType(bonus, 'laser') || this._isBonusType(bonus, 'gamma') ||
                this._isBonusType(bonus, 'crit') || this._isBonusType(bonus, 'rocket')) {
                if (inCombat && this.targetTank) {
                    shouldUse = true;
                }
            }

            // ── Triple/double shot: use in combat ──
            if (this._isBonusType(bonus, 'triple') || this._isBonusType(bonus, 'double')) {
                if (inCombat) {
                    shouldUse = true;
                }
            }

            // ── Bounce shots: great for complex terrain fights ──
            if (this._isBonusType(bonus, 'bounce') || this._isBonusType(bonus, 'ricochet')) {
                if (inCombat) {
                    shouldUse = true;
                }
            }

            // ── Mine: deploy when enemy is close ──
            if (this._isBonusType(bonus, 'mine')) {
                if (this.targetTank) {
                    const dx = this.targetTank.x - t.x;
                    const dy = this.targetTank.y - t.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist < 300) {
                        shouldUse = true;
                    }
                }
            }

            // ── Auto-aim: use in combat ──
            if (this._isBonusType(bonus, 'autoaim') || this._isBonusType(bonus, 'auto_aim')) {
                if (inCombat) {
                    shouldUse = true;
                }
            }

            // ── XP bonuses: use when safe ──
            if (this._isBonusType(bonus, 'xp')) {
                if (!inDanger && totalThreat < 0.01) {
                    shouldUse = true;
                }
            }

            if (shouldUse) {
                try {
                    t.activateBonus(bonus);
                    t.inventory.splice(i, 1);
                } catch (e) { /* ignore */ }
                break; // one bonus per check cycle
            }
        }
    }

    _isBonusType(bonus, keyword) {
        if (!bonus) return false;
        const name = (typeof bonus === 'string') ? bonus : (bonus.type || bonus.name || bonus.id || '');
        return name.toLowerCase().includes(keyword);
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  13. SMART UPGRADES — role-based with inventory slot planning
    // ═════════════════════════════════════════════════════════════════════════
    _smartUpgrade() {
        const t = this.tank;
        if (!t.skillPoints || t.skillPoints <= 0) return;
        if (!t.canUpgrade || !t.applyUpgrade) return;

        // Stat names matching the upgrade system
        const statKeys = ['speed', 'armor', 'hp', 'damage', 'fireRate', 'critMult', 'critChance', 'regen'];
        const priorities = ROLE_UPGRADE_PRIORITIES[this.role] || ROLE_UPGRADE_PRIORITIES[AIRole.SUPPORT];

        while (t.skillPoints > 0) {
            // ── Consider inventory slot upgrade ──
            if (this._shouldBuyInventorySlot(t)) {
                if (t.skillPoints >= 20) {
                    t.maxInventorySlots = (t.maxInventorySlots || 1) + 1;
                    t.skillPoints -= 20;
                    continue;
                } else {
                    // Save points for inventory slot
                    return;
                }
            }

            // ── Weighted random stat selection ──
            // Adjust weights based on current stat levels
            const weights = priorities.slice();

            // Boost weight of low stats relative to their max
            for (let i = 0; i < statKeys.length; i++) {
                const key = statKeys[i];
                if (typeof CONST !== 'undefined' && CONST.STAT_MAX && CONST.STAT_MAX[key]) {
                    const currentVal = t.stats[key] || 0;
                    const maxVal = CONST.STAT_MAX[key];
                    const pct = currentVal / maxVal;
                    if (pct > 0.9) {
                        weights[i] *= 0.1; // near max, rarely upgrade
                    } else if (pct > 0.7) {
                        weights[i] *= 0.5;
                    }
                }
            }

            // Normalize weights
            const totalWeight = weights.reduce((a, b) => a + b, 0);
            if (totalWeight <= 0) return;

            let roll = Math.random() * totalWeight;
            let chosenIdx = 0;
            for (let i = 0; i < weights.length; i++) {
                roll -= weights[i];
                if (roll <= 0) { chosenIdx = i; break; }
            }

            const chosenStat = statKeys[chosenIdx];

            if (t.canUpgrade(chosenStat)) {
                t.applyUpgrade(chosenStat);
            } else {
                // Can't upgrade this stat, try another
                let upgraded = false;
                for (let i = 0; i < statKeys.length; i++) {
                    if (t.canUpgrade(statKeys[i])) {
                        t.applyUpgrade(statKeys[i]);
                        upgraded = true;
                        break;
                    }
                }
                if (!upgraded) return; // nothing to upgrade
            }
        }
    }

    _shouldBuyInventorySlot(t) {
        const currentSlots = t.maxInventorySlots || 1;
        if (currentSlots >= 10) return false; // max reached

        // Role-based desire for inventory
        const inventoryDesire = {
            [AIRole.HUNTER]:   0.3,
            [AIRole.FORTRESS]: 0.2,
            [AIRole.ASSASSIN]: 0.5,
            [AIRole.SUPPORT]:  0.7
        };

        const desire = inventoryDesire[this.role] || 0.3;

        // More likely to buy if:
        // 1. Level is high enough that 20 SP isn't a huge cost
        // 2. Inventory is full (has items to use)
        // 3. Role values bonuses highly
        const level = t.level || 1;
        if (level < 5) return false; // too early

        const inventoryFull = t.inventory && t.inventory.length >= currentSlots;
        if (inventoryFull && currentSlots < 5) return true; // always expand if full and < 5

        // Statistical check: have at least 60% of base stats upgraded significantly
        const statsGood = this._areBaseStatsAdequate(t);
        if (statsGood && Math.random() < desire) return true;

        return false;
    }

    _areBaseStatsAdequate(t) {
        if (typeof CONST === 'undefined' || !CONST.STAT_MAX) return false;
        const statKeys = ['speed', 'armor', 'hp', 'damage', 'fireRate'];
        let good = 0;
        for (const key of statKeys) {
            const max = CONST.STAT_MAX[key];
            if (max && (t.stats[key] || 0) > max * 0.4) good++;
        }
        return good >= 3;
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  MEMORY EXPIRY
    // ═════════════════════════════════════════════════════════════════════════
    _expireMemory() {
        const now = performance.now() / 1000;
        const maxAge = this.memoryDuration * (this.behavior.chaseMemoryMul || 1);

        for (const [id, mem] of this.memory) {
            if (now - mem.lastSeen > maxAge) {
                this.memory.delete(id);
            }
        }
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  UTILITY FUNCTIONS
    // ═════════════════════════════════════════════════════════════════════════
    _lerpAngle(from, to, t) {
        let diff = to - from;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        return from + diff * Math.min(t, 1);
    }

    // Notify this AI that its tank took damage (called from game.js)
    onTakeDamage(amount, fromAngle) {
        this.recentDamage += amount;
        this.damageTimer = 0;
        if (fromAngle !== undefined && fromAngle !== null) {
            this.lastHitAngle = fromAngle;
            this.lastHitTime  = performance.now() / 1000;
        }
    }

    // Notify this AI that its tank took a hit from a specific tank
    onHitBy(attackerId, attackerX, attackerY) {
		const now = this._cachedNow || performance.now() / 1000;
		this.lastHitAngle = Math.atan2(attackerY - this.tank.y, attackerX - this.tank.x);
		this.lastHitTime = now;
		this.recentDamage += 10;
		this.damageTimer = 0;
	
		let entry = this.memory.get(attackerId);
		if (!entry) {
			entry = new MemoryEntry(attackerId, attackerX, attackerY, 0, 0, 1, now);
			this.memory.set(attackerId, entry);
		}
		entry.x = attackerX;
		entry.y = attackerY;
		entry.hitMe = true;
		entry.hitMeTime = now;
		entry.lastSeen = now;
	}
	
	_pickNewWanderTarget(worldW, worldH) {
		const t = this.tank;
		const margin = 150;
		const angle = Math.random() * Math.PI * 2;
		const dist = 300 + Math.random() * 800;
		const px = Math.max(margin, Math.min(worldW - margin, t.x + Math.cos(angle) * dist));
		const py = Math.max(margin, Math.min(worldH - margin, t.y + Math.sin(angle) * dist));
		this._wanderTarget = { x: px, y: py };
		this.desiredAngle = Math.atan2(py - t.y, px - t.x);
	}


    // ═════════════════════════════════════════════════════════════════════════
    //  SERIALIZATION (for save/load)
    // ═════════════════════════════════════════════════════════════════════════
    serialize() {
        return {
            role: this.role,
            state: this.state,
            moveAngle: this.moveAngle,
            aimAngle: this.aimAngle,
            predictError: this.predictError,
            aimLeadFactor: this.aimLeadFactor
        };
    }

    static deserialize(data, tank, obstacles) {
        const ai = new NPCAI(tank, obstacles);
        if (data.role && ROLE_BEHAVIOR[data.role]) ai.role = data.role;
        ai.behavior = ROLE_BEHAVIOR[ai.role];
        if (data.state) ai.state = data.state;
        if (data.moveAngle !== undefined) ai.moveAngle = data.moveAngle;
        if (data.aimAngle !== undefined) ai.aimAngle = data.aimAngle;
        if (data.predictError !== undefined) ai.predictError = data.predictError;
        if (data.aimLeadFactor !== undefined) ai.aimLeadFactor = data.aimLeadFactor;
        return ai;
    }
}
