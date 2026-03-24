class Bullet {
    constructor(ownerId, x, y, angle, damage, critChance, critMult, armor, tankVx, tankVy, flags) {
        this.ownerId = ownerId;
        this.x = x; this.y = y;
        const bonusDmg = Math.max(0, damage - CONST.MIN_DAMAGE);
        const bulletSpeed = CONST.BULLET_BASE_SPEED + bonusDmg * CONST.BULLET_DAMAGE_SPEED_SCALE;
        this.speed = bulletSpeed;
        this.vx = Math.cos(angle) * bulletSpeed + (tankVx || 0);
        this.vy = Math.sin(angle) * bulletSpeed + (tankVy || 0);
        this.travelAngle = Math.atan2(this.vy, this.vx);
        this.damage = damage;
        this.critChance = critChance;
        this.critMult = critMult;
        this.radius = CONST.BULLET_RADIUS;
        this.alive = true;
        this.isCrit = Math.random() < critChance;

        flags = flags || {};
        this.bouncesLeft = flags.bounces || 0;   // bounces off obstacles only, NOT tanks
        this.homing = flags.homing || false;      // auto-aim: curves toward nearest enemy
        this.homingTurnRate = flags.homingTurnRate || 2.5; // rad/s
        this.isRocket = flags.isRocket || false;  // rocket: homing + visual
        this.rocketDmg = flags.rocketDmg || 0;
        this.gamma = flags.gamma || false;        // instant beam handled in game.js; flag kept for draw
    }

    getFinalDamage(targetArmor) {
        let dmg = this.damage + this.rocketDmg;
        if (this.isCrit) dmg = dmg + dmg * this.critMult;
        return dmg * (1 - targetArmor);
    }

    // Bounce off obstacle surface normal
    bounceOffObstacle(nx, ny) {
        const dot = this.vx * nx + this.vy * ny;
        this.vx -= 2 * dot * nx;
        this.vy -= 2 * dot * ny;
        this.travelAngle = Math.atan2(this.vy, this.vx);
        this.bouncesLeft--;
    }

    update(dt, allTanks) {
        // Homing: curve toward nearest enemy
        if (this.homing || this.isRocket) {
            let bestDist = Infinity, bestAngle = this.travelAngle;
            if (allTanks) {
                for (let i = 0; i < allTanks.length; i++) {
                    const t = allTanks[i];
                    if (!t.alive || t.id === this.ownerId) continue;
                    const d = Utils.dist(this.x, this.y, t.x, t.y);
                    if (d < bestDist) {
                        bestDist = d;
                        bestAngle = Utils.angleBetween(this.x, this.y, t.x, t.y);
                    }
                }
            }
            if (bestDist < 1200) {
                const turnRate = this.isRocket ? 3.5 : this.homingTurnRate;
                const diff = Utils.angleDiff(this.travelAngle, bestAngle);
                const maxTurn = turnRate * dt;
                const turn = Utils.clamp(diff, -maxTurn, maxTurn);
                this.travelAngle += turn;
                const spd = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
                this.vx = Math.cos(this.travelAngle) * spd;
                this.vy = Math.sin(this.travelAngle) * spd;
            }
        }

        this.x += this.vx * dt;
        this.y += this.vy * dt;
    }

    draw(ctx, camX, camY) {
        const sx = this.x - camX, sy = this.y - camY;
        if (sx < -10 || sx > ctx.canvas.width + 10 || sy < -10 || sy > ctx.canvas.height + 10) return;
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, this.isRocket ? 5 : this.radius, 0, Math.PI * 2);

        if (this.isRocket) {
            ctx.fillStyle = '#ff6600';
            ctx.shadowColor = '#ff3300';
            ctx.shadowBlur = 12;
        } else if (this.homing) {
            ctx.fillStyle = '#66ff66';
            ctx.shadowColor = '#00ff00';
            ctx.shadowBlur = 6;
        } else if (this.isCrit) {
            ctx.fillStyle = '#ff4444';
            ctx.shadowColor = '#ff0000';
            ctx.shadowBlur = 8;
        } else {
            ctx.fillStyle = '#ffdd44';
            ctx.shadowColor = '#ffaa00';
            ctx.shadowBlur = 4;
        }
        ctx.fill();

        // Trail
        const trailLen = this.isRocket ? 12 : 6;
        const ta = this.travelAngle;
        ctx.strokeStyle = this.isRocket ? 'rgba(255,100,0,0.5)' : (this.isCrit ? 'rgba(255,50,50,0.4)' : 'rgba(255,200,50,0.4)');
        ctx.lineWidth = this.isRocket ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - Math.cos(ta) * trailLen, sy - Math.sin(ta) * trailLen);
        ctx.stroke();
        ctx.restore();
    }
}
