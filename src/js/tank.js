let _tankIdCounter = 0;

class Tank {
    constructor(x, y, isPlayer) {
        this.id = _tankIdCounter++;
        this.x = x;
        this.y = y;
        this.isPlayer = isPlayer;
        this.alive = true;
        this.stats = {
            speed: CONST.START_SPEED,
            armor: CONST.START_ARMOR,
            hp: CONST.START_HP,
            maxHp: CONST.START_HP,
            damage: CONST.START_DAMAGE,
            fireRate: CONST.START_FIRE_RATE,
            critMult: CONST.START_CRIT_MULT,
            critChance: CONST.START_CRIT_CHANCE,
            regen: CONST.START_REGEN,
        };
        this.xp = 0;
        this.skillPoints = 0;
        this.level = 0;
        this.kills = 0;
        this.totalSkillPointsEarned = 0;
        this.bodyAngle = 0;
        this.turretAngle = 0;
        this.targetTurretAngle = 0;
        this.velX = 0;
        this.velY = 0;
        this.fireCooldown = 0;
        this.currentMoveSpeed = CONST.START_SPEED;
        this.hitAlertTimer = 0;
        this.hitAlertAngle = 0;
        this.deathTimer = 0;
        this.deathDuration = 1.0;
        this.ai = null;
        this.lastHitById = -1;
    }

    getPixelSpeed() { return this.currentMoveSpeed * CONST.SPEED_MULTIPLIER; }

    clampStats() {
        const s = this.stats;
        s.speed = Utils.clamp(s.speed, CONST.MIN_SPEED, CONST.MAX_SPEED);
        s.armor = Utils.clamp(s.armor, CONST.MIN_ARMOR, CONST.MAX_ARMOR);
        s.hp = Math.max(CONST.MIN_HP, s.hp);
        s.maxHp = Math.max(CONST.MIN_HP, s.maxHp);
        s.damage = Math.max(CONST.MIN_DAMAGE, s.damage);
        s.fireRate = Utils.clamp(s.fireRate, CONST.MIN_FIRE_RATE, CONST.MAX_FIRE_RATE);
        s.critMult = Utils.clamp(s.critMult, CONST.MIN_CRIT_MULT, CONST.MAX_CRIT_MULT);
        s.critChance = Utils.clamp(s.critChance, CONST.MIN_CRIT_CHANCE, CONST.MAX_CRIT_CHANCE);
        s.regen = Utils.clamp(s.regen, CONST.MIN_REGEN, CONST.MAX_REGEN);
    }

    initAsNPC(playerStats) {
        const s = this.stats;

        const roll = (pVal, minVal, maxVal, maxMul) => {
            const lo = Math.max(minVal, pVal * 0.4);
            const hi = Math.min(maxVal, pVal * maxMul);
            // If lo > hi (player near max), just use the max
            if (lo >= hi) return hi;
            return lo + Math.random() * (hi - lo);
        };

        s.speed     = roll(playerStats.speed,      CONST.MIN_SPEED,       CONST.MAX_SPEED, 1.4);
        s.armor     = roll(playerStats.armor,       CONST.MIN_ARMOR,       CONST.MAX_ARMOR, 1.0);
        s.hp        = roll(playerStats.maxHp,       CONST.MIN_HP,          10000, 4);
        s.maxHp     = s.hp;
        s.damage    = roll(playerStats.damage,      CONST.MIN_DAMAGE,      10000, 1.6);
        s.fireRate  = roll(playerStats.fireRate,     CONST.MIN_FIRE_RATE,   CONST.MAX_FIRE_RATE, 1.4);
        s.critMult  = roll(playerStats.critMult,     CONST.MIN_CRIT_MULT,   CONST.MAX_CRIT_MULT, 1.2);
        s.critChance= roll(playerStats.critChance,   CONST.MIN_CRIT_CHANCE, CONST.MAX_CRIT_CHANCE, 1.2);
        s.regen     = roll(playerStats.regen,        CONST.MIN_REGEN,       CONST.MAX_REGEN, 1.2);

        this.currentMoveSpeed = s.speed;
        this.clampStats();
    }

    getPower() {
        const s = this.stats;
        return (s.armor + 1) * (s.maxHp + 1) * (s.damage + 1) * (s.speed + 1)
             * (s.fireRate + 1) * (s.critMult + 1) * (s.critChance + 1) * (s.regen + 1);
    }

    static calcXPReward(killer, victim) {
        const myPower = killer.getPower();
        const targetPower = victim.getPower();
        return targetPower / myPower;
    }

    addXP(amount) {
        this.xp += amount;
        while (this.xp >= CONST.XP_THRESHOLD) {
            this.xp -= CONST.XP_THRESHOLD;
            this.skillPoints++;
            this.level++;
            this.totalSkillPointsEarned++;
            this.stats.hp = this.stats.maxHp;
        }
    }

    canUpgrade(stat) {
        const s = this.stats;
        switch (stat) {
            case 'speed': return s.speed < CONST.MAX_SPEED;
            case 'armor': return s.armor < CONST.MAX_ARMOR;
            case 'hp': return true;
            case 'damage': return true;
            case 'fireRate': return s.fireRate < CONST.MAX_FIRE_RATE;
            case 'critMult': return s.critMult < CONST.MAX_CRIT_MULT;
            case 'critChance': return s.critChance < CONST.MAX_CRIT_CHANCE;
            case 'regen': return s.regen < CONST.MAX_REGEN;
        }
        return false;
    }

    applyUpgrade(stat) {
        if (this.skillPoints <= 0 || !this.canUpgrade(stat)) return;
        this.skillPoints--;
        const s = this.stats;
        switch (stat) {
            case 'speed': s.speed = Math.min(parseFloat((s.speed + CONST.UP_SPEED).toFixed(3)), CONST.MAX_SPEED); break;
            case 'armor': s.armor = Math.min(parseFloat((s.armor + CONST.UP_ARMOR).toFixed(3)), CONST.MAX_ARMOR); break;
            case 'hp': s.maxHp += CONST.UP_HP; s.hp += CONST.UP_HP; break;
            case 'damage': s.damage += CONST.UP_DAMAGE; break;
            case 'fireRate': s.fireRate = Math.min(s.fireRate + CONST.UP_FIRE_RATE, CONST.MAX_FIRE_RATE); break;
            case 'critMult': s.critMult = Math.min(s.critMult + CONST.UP_CRIT_MULT, CONST.MAX_CRIT_MULT); break;
            case 'critChance': s.critChance = Math.min(parseFloat((s.critChance + CONST.UP_CRIT_CHANCE).toFixed(3)), CONST.MAX_CRIT_CHANCE); break;
            case 'regen': s.regen = Math.min(s.regen + CONST.UP_REGEN, CONST.MAX_REGEN); break;
        }
        this.clampStats();
    }

    tryFire(angle) {
        if (this.fireCooldown > 0) return null;
        this.fireCooldown = 1 / this.stats.fireRate;
        const barrelLen = this.getBarrelLength();
        const bx = this.x + Math.cos(angle) * barrelLen;
        const by = this.y + Math.sin(angle) * barrelLen;
        return new Bullet(
            this.id, bx, by, angle,
            this.stats.damage, this.stats.critChance, this.stats.critMult,
            this.stats.armor, this.velX, this.velY
        );
    }

    getBarrelLength() {
        const base = CONST.TANK_BARREL_H;
        const bonus = Math.min(20, (this.stats.damage - CONST.MIN_DAMAGE) / 50);
        return CONST.TANK_TURRET_R + base + bonus;
    }

    onHitBy(bullet) {
        this.hitAlertAngle = bullet.travelAngle + Math.PI;
        this.hitAlertTimer = CONST.NPC_HIT_MEMORY_DURATION;
        this.lastHitById = bullet.ownerId;
    }

    takeDamage(amount) {
        this.stats.hp -= amount;
        if (this.stats.hp <= 0) {
            this.stats.hp = 0;
            this.alive = false;
        }
    }

    update(dt) {
        if (!this.alive) return;
        if (this.fireCooldown > 0) this.fireCooldown -= dt;
        this.stats.hp = Math.min(this.stats.hp + this.stats.regen * dt, this.stats.maxHp);
        if (this.hitAlertTimer > 0) this.hitAlertTimer -= dt;
        this.turretAngle = Utils.lerpAngle(this.turretAngle, this.targetTurretAngle, Math.min(1, dt * 10));
    }

    getHitbox() {
        return { x: this.x, y: this.y, w: CONST.TANK_BODY_W, h: CONST.TANK_BODY_H, angle: this.bodyAngle };
    }

    canSee(other) {
        const d = Utils.dist(this.x, this.y, other.x, other.y);
        if (d > CONST.NPC_VISION_RANGE) return false;
        const angleToOther = Utils.angleBetween(this.x, this.y, other.x, other.y);
        const diff = Math.abs(Utils.angleDiff(this.turretAngle, angleToOther));
        return diff <= CONST.NPC_VISION_HALF_ANGLE;
    }

    serialize() {
        return {
            x: this.x, y: this.y,
            isPlayer: this.isPlayer,
            alive: this.alive,
            stats: { ...this.stats },
            xp: this.xp,
            skillPoints: this.skillPoints,
            level: this.level,
            kills: this.kills,
            totalSkillPointsEarned: this.totalSkillPointsEarned,
            bodyAngle: this.bodyAngle,
            turretAngle: this.turretAngle,
            targetTurretAngle: this.targetTurretAngle,
            currentMoveSpeed: this.currentMoveSpeed,
        };
    }

    static deserialize(data) {
        const t = new Tank(data.x, data.y, data.isPlayer);
        t.alive = data.alive;
        t.stats = { ...data.stats };
        t.xp = data.xp;
        t.skillPoints = data.skillPoints;
        t.level = data.level;
        t.kills = data.kills || 0;
        t.totalSkillPointsEarned = data.totalSkillPointsEarned || 0;
        t.bodyAngle = data.bodyAngle;
        t.turretAngle = data.turretAngle;
        t.targetTurretAngle = data.targetTurretAngle;
        t.currentMoveSpeed = data.currentMoveSpeed;
        return t;
    }
}
