class Bullet {
    constructor(ownerId, x, y, angle, damage, critChance, critMult, armor, tankVx, tankVy) {
        this.ownerId = ownerId;
        this.x = x;
        this.y = y;
        const bonusDmg = Math.max(0, damage - CONST.MIN_DAMAGE);
        const bulletSpeed = CONST.BULLET_BASE_SPEED + bonusDmg * CONST.BULLET_DAMAGE_SPEED_SCALE;
        this.vx = Math.cos(angle) * bulletSpeed + (tankVx || 0);
        this.vy = Math.sin(angle) * bulletSpeed + (tankVy || 0);
        this.travelAngle = Math.atan2(this.vy, this.vx);
        this.damage = damage;
        this.critChance = critChance;
        this.critMult = critMult;
        this.radius = CONST.BULLET_RADIUS;
        this.alive = true;
        this.isCrit = Math.random() < critChance;
    }

    getFinalDamage(targetArmor) {
        let dmg = this.damage;
        if (this.isCrit) dmg = dmg + dmg * this.critMult;
        return dmg * (1 - targetArmor);
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
    }

    draw(ctx, camX, camY) {
        const sx = this.x - camX, sy = this.y - camY;
        if (sx < -10 || sx > ctx.canvas.width + 10 || sy < -10 || sy > ctx.canvas.height + 10) return;
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, this.radius, 0, Math.PI * 2);
        if (this.isCrit) {
            ctx.fillStyle = '#ff4444';
            ctx.shadowColor = '#ff0000';
            ctx.shadowBlur = 8;
        } else {
            ctx.fillStyle = '#ffdd44';
            ctx.shadowColor = '#ffaa00';
            ctx.shadowBlur = 4;
        }
        ctx.fill();
        const trailLen = 6;
        const ta = this.travelAngle;
        ctx.strokeStyle = this.isCrit ? 'rgba(255,50,50,0.4)' : 'rgba(255,200,50,0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - Math.cos(ta) * trailLen, sy - Math.sin(ta) * trailLen);
        ctx.stroke();
        ctx.restore();
    }
}
