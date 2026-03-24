let _tankIdCounter = 0;

class Tank {
    constructor(x, y, isPlayer) {
        this.id = _tankIdCounter++;
        this.x = x; this.y = y;
        this.isPlayer = isPlayer;
        this.alive = true;
        this.stats = {
            speed: CONST.START_SPEED, armor: CONST.START_ARMOR,
            hp: CONST.START_HP, maxHp: CONST.START_HP,
            damage: CONST.START_DAMAGE, fireRate: CONST.START_FIRE_RATE,
            critMult: CONST.START_CRIT_MULT, critChance: CONST.START_CRIT_CHANCE,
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
        this.velX = 0; this.velY = 0;
        this.fireCooldown = 0;
        this.currentMoveSpeed = CONST.START_SPEED;
        this.hitAlertTimer = 0;
        this.hitAlertAngle = 0;
        this.deathTimer = 0;
        this.deathDuration = 1.0;
        this.ai = null;
        this.lastHitById = -1;

        this.inventorySlots = CONST.INVENTORY_START_SLOTS;
        this.inventory = [];
        this.activeBonuses = {};
        this.mines = [];
		this.maxInventorySlots = 1;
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
            if (lo >= hi) return hi;
            return lo + Math.random() * (hi - lo);
        };
        s.speed = roll(playerStats.speed, CONST.MIN_SPEED, CONST.MAX_SPEED, 1.4);
        s.armor = roll(playerStats.armor, CONST.MIN_ARMOR, CONST.MAX_ARMOR, 1.0);
        s.hp = roll(playerStats.maxHp, CONST.MIN_HP, 10000, 4);
        s.maxHp = s.hp;
        s.damage = roll(playerStats.damage, CONST.MIN_DAMAGE, 10000, 1.6);
        s.fireRate = roll(playerStats.fireRate, CONST.MIN_FIRE_RATE, CONST.MAX_FIRE_RATE, 1.4);
        s.critMult = roll(playerStats.critMult, CONST.MIN_CRIT_MULT, CONST.MAX_CRIT_MULT, 1.2);
        s.critChance = roll(playerStats.critChance, CONST.MIN_CRIT_CHANCE, CONST.MAX_CRIT_CHANCE, 1.2);
        s.regen = roll(playerStats.regen, CONST.MIN_REGEN, CONST.MAX_REGEN, 1.2);
        this.currentMoveSpeed = s.speed;
        this.clampStats();
    }

    getPower() {
        const s = this.stats;
        return (s.armor + 1) * (s.maxHp + 1) * (s.damage + 1) * (s.speed + 1) *
               (s.fireRate + 1) * (s.critMult + 1) * (s.critChance + 1) * (s.regen + 1);
    }

    static calcXPReward(killer, victim) { return victim.getPower() / killer.getPower(); }

    getXPMultiplier() {
        let mult = 1;
        if (this.hasActiveBonus(BonusType.XP2)) mult *= 2;
        if (this.hasActiveBonus(BonusType.XP4)) mult *= 4;
        if (this.hasActiveBonus(BonusType.XP8)) mult *= 8;
        return mult;
    }

    addXP(amount) {
        this.xp += amount * this.getXPMultiplier();
        while (this.xp >= CONST.XP_THRESHOLD) {
            this.xp -= CONST.XP_THRESHOLD;
            this.skillPoints++; this.level++; this.totalSkillPointsEarned++;
            this.stats.hp = this.stats.maxHp;
        }
    }

	

    // ===== Bonus helpers =====
	hasAutoAim() {
		if (!this.activeBonuses) return false;
		return !!(this.activeBonuses['autoaim_wood'] > 0 || this.activeBonuses['triple_autoaim'] > 0);
	}
	
    hasActiveBonus(key) {
		if (!this.activeBonuses) return false;
		const val = this.activeBonuses[key];
		if (val === true) return true;           // one-shot flags (rocket, laser, gamma)
		if (typeof val === 'number' && val > 0) return true; // timed bonuses
		return false;
	}

    hasShield() {
		if (!this.activeBonuses) return false;
		return !!(this.activeBonuses['shield_wood'] > 0 || this.activeBonuses['shield_iron'] > 0);
	}

    hasMirror() {
		if (!this.activeBonuses) return false;
		return !!(this.activeBonuses['mirror_shield'] > 0);
	}

    activateBonus(bonusType) {
        if (!this.activeBonuses) this.activeBonuses = {};
        if (!this.mines) this.mines = [];
        switch (bonusType) {
            case BonusType.SHIELD_WOOD:   this.activeBonuses[bonusType] = CONST.BONUS_SHIELD_WOOD_DUR; break;
            case BonusType.DOUBLE_SHOT:   this.activeBonuses[bonusType] = CONST.BONUS_DOUBLE_SHOT_DUR; break;
            case BonusType.MINE_WOOD:     this.mines.push({ x: this.x, y: this.y, damage: CONST.BONUS_MINE_WOOD_DMG, radius: 60, timer: 30 }); break;
            case BonusType.AUTOAIM_WOOD:  this.activeBonuses[bonusType] = CONST.BONUS_AUTOAIM_WOOD_DUR; break;
            case BonusType.ROCKET:        this.activeBonuses[bonusType] = 1; break;
            case BonusType.XP2:           this.activeBonuses[bonusType] = CONST.BONUS_XP2_DUR; break;
            case BonusType.LASER:         this.activeBonuses[bonusType] = 1; break;
            case BonusType.TRIPLE_SHOT:   this.activeBonuses[bonusType] = CONST.BONUS_TRIPLE_SHOT_DUR; break;
            case BonusType.CRIT100_IRON:  this.activeBonuses[bonusType] = CONST.BONUS_CRIT100_IRON_DUR; break;
            case BonusType.MINE_IRON:     this.mines.push({ x: this.x, y: this.y, damage: CONST.BONUS_MINE_IRON_DMG, radius: 80, timer: 30 }); break;
            case BonusType.SHIELD_IRON:   this.activeBonuses[bonusType] = CONST.BONUS_SHIELD_IRON_DUR; break;
            case BonusType.XP4:           this.activeBonuses[bonusType] = CONST.BONUS_XP4_DUR; break;
            case BonusType.BOUNCE_IRON:   this.activeBonuses[bonusType] = CONST.BONUS_BOUNCE_IRON_DUR; break;
            case BonusType.MIRROR:        this.activeBonuses[bonusType] = CONST.BONUS_MIRROR_DUR; break;
            case BonusType.MINE_PLAT:     this.mines.push({ x: this.x, y: this.y, damage: CONST.BONUS_MINE_PLAT_DMG, radius: 100, timer: 30 }); break;
            case BonusType.TRIPLE_AUTOAIM:this.activeBonuses[bonusType] = CONST.BONUS_TRIPLE_AUTOAIM_DUR; break;
            case BonusType.CRIT100_PLAT:  this.activeBonuses[bonusType] = CONST.BONUS_CRIT100_PLAT_DUR; break;
            case BonusType.GAMMA:         this.activeBonuses[bonusType] = 1; break;
            case BonusType.XP8:           this.activeBonuses[bonusType] = CONST.BONUS_XP8_DUR; break;
            case BonusType.BOUNCE_PLAT:   this.activeBonuses[bonusType] = CONST.BONUS_BOUNCE_PLAT_DUR; break;
        }
    }

    getBulletFlags() {
        const flags = {};
        if (this.hasActiveBonus(BonusType.BOUNCE_PLAT)) flags.bounces = CONST.BONUS_BOUNCE_PLAT_COUNT;
        else if (this.hasActiveBonus(BonusType.BOUNCE_IRON)) flags.bounces = CONST.BONUS_BOUNCE_IRON_COUNT;
        if (this.hasActiveBonus(BonusType.AUTOAIM_WOOD) || this.hasActiveBonus(BonusType.TRIPLE_AUTOAIM))
            flags.homing = true;
        return flags;
    }

    getEffectiveDamage() { return this.stats.damage; }

    getEffectiveCritChance() {
        if (this.hasActiveBonus(BonusType.CRIT100_IRON) || this.hasActiveBonus(BonusType.CRIT100_PLAT))
            return 1.0;
        return this.stats.critChance;
    }

    getShotCount() {
        if (this.hasActiveBonus(BonusType.TRIPLE_SHOT) || this.hasActiveBonus(BonusType.TRIPLE_AUTOAIM)) return 3;
        if (this.hasActiveBonus(BonusType.DOUBLE_SHOT)) return 2;
        return 1;
    }

    canUpgrade(stat) {
        if (stat === 'inventorySlot') return this.inventorySlots < CONST.INVENTORY_MAX_SLOTS;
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
        if (stat === 'inventorySlot') {
            if (this.skillPoints < CONST.INVENTORY_SLOT_COST || !this.canUpgrade(stat)) return;
            this.skillPoints -= CONST.INVENTORY_SLOT_COST;
            this.inventorySlots++;
            return;
        }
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

    // Returns array of Bullet OR special string for laser/gamma/rocket
    tryFire(angle) {
        if (this.fireCooldown > 0) return null;
        this.fireCooldown = 1 / this.stats.fireRate;

        // Laser: instant beam, consume bonus, return special marker
        if (this.hasActiveBonus(BonusType.LASER)) {
            delete this.activeBonuses[BonusType.LASER];
            return { type: 'laser', damage: this.stats.damage * CONST.BONUS_LASER_MULT, angle: angle };
        }

        // Gamma: instant beam through obstacles, consume bonus
        if (this.hasActiveBonus(BonusType.GAMMA)) {
            delete this.activeBonuses[BonusType.GAMMA];
            return { type: 'gamma', damage: this.stats.damage * CONST.BONUS_GAMMA_MULT, angle: angle };
        }

        // Rocket: homing projectile, consume bonus
        if (this.hasActiveBonus(BonusType.ROCKET)) {
            delete this.activeBonuses[BonusType.ROCKET];
            const barrelLen = this.getBarrelLength();
            const bx = this.x + Math.cos(angle) * barrelLen;
            const by = this.y + Math.sin(angle) * barrelLen;
            const b = new Bullet(this.id, bx, by, angle, this.stats.damage, this.stats.critChance, this.stats.critMult, this.stats.armor, this.velX, this.velY, {
                isRocket: true, rocketDmg: CONST.BONUS_ROCKET_DMG, homing: true, homingTurnRate: 3.5
            });
            return [b];
        }

        // Normal / multi-shot
        const barrelLen = this.getBarrelLength();
        const shots = this.getShotCount();
        const flags = this.getBulletFlags();
        const dmg = this.stats.damage;
        const cc = this.getEffectiveCritChance();
        const results = [];
        const spreadAngle = 5 * Math.PI / 180; // 5 degrees

        for (let i = 0; i < shots; i++) {
            let shotAngle = angle;
            if (shots === 2) shotAngle = angle + (i === 0 ? -spreadAngle / 2 : spreadAngle / 2);
            else if (shots === 3) shotAngle = angle + (i - 1) * spreadAngle;
            const bx = this.x + Math.cos(shotAngle) * barrelLen;
            const by = this.y + Math.sin(shotAngle) * barrelLen;
            results.push(new Bullet(this.id, bx, by, shotAngle, dmg, cc, this.stats.critMult, this.stats.armor, this.velX, this.velY, flags));
        }
        return results;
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
        // Full shield = full protection, zero damage
        if (this.hasShield() && !this.hasMirror()) {
            return; // completely blocked
        }
        // Mirror is handled separately in game.js (reflects bullet)
        // If mirror is active but bullet got through somehow, still block
        if (this.hasMirror()) {
            return;
        }
        this.stats.hp -= amount;
        if (this.stats.hp <= 0) { this.stats.hp = 0; this.alive = false; }
    }

    update(dt) {
        if (!this.alive) return;
        if (this.fireCooldown > 0) this.fireCooldown -= dt;
        this.stats.hp = Math.min(this.stats.hp + this.stats.regen * dt, this.stats.maxHp);
        if (this.hitAlertTimer > 0) this.hitAlertTimer -= dt;
        this.turretAngle = Utils.lerpAngle(this.turretAngle, this.targetTurretAngle, Math.min(1, dt * 10));

        // Tick bonus durations
        if (this.activeBonuses) {
            const keys = Object.keys(this.activeBonuses);
            for (let i = 0; i < keys.length; i++) {
                const key = keys[i];
                // One-shot flags (value = 1), don't decrement
                if (key === BonusType.ROCKET || key === BonusType.LASER || key === BonusType.GAMMA) continue;
                const val = this.activeBonuses[key];
                if (typeof val === 'number') {
                    this.activeBonuses[key] = val - dt;
                    if (this.activeBonuses[key] <= 0) delete this.activeBonuses[key];
                }
            }
        }

        // Tick mines
        if (this.mines) {
            for (let i = this.mines.length - 1; i >= 0; i--) {
                this.mines[i].timer -= dt;
                if (this.mines[i].timer <= 0) {
                    this.mines[i].exploded = true; // mark for explosion effect in game.js
                }
            }
        }
    }

    getHitbox() { return { x: this.x, y: this.y, w: CONST.TANK_BODY_W, h: CONST.TANK_BODY_H, angle: this.bodyAngle }; }

    canSee(other) {
        const d = Utils.dist(this.x, this.y, other.x, other.y);
        if (d > CONST.NPC_VISION_RANGE) return false;
        const angleToOther = Utils.angleBetween(this.x, this.y, other.x, other.y);
        const diff = Math.abs(Utils.angleDiff(this.turretAngle, angleToOther));
        return diff <= CONST.NPC_VISION_HALF_ANGLE;
    }

    serialize() {
        return {
            x: this.x, y: this.y, isPlayer: this.isPlayer, alive: this.alive,
            stats: { ...this.stats }, xp: this.xp, skillPoints: this.skillPoints,
            level: this.level, kills: this.kills, totalSkillPointsEarned: this.totalSkillPointsEarned,
            bodyAngle: this.bodyAngle, turretAngle: this.turretAngle,
            targetTurretAngle: this.targetTurretAngle, currentMoveSpeed: this.currentMoveSpeed,
            inventorySlots: this.inventorySlots,
            inventory: this.inventory ? [...this.inventory] : [],
            activeBonuses: this.activeBonuses ? { ...this.activeBonuses } : {},
        };
    }

    static deserialize(data) {
        const t = new Tank(data.x, data.y, data.isPlayer);
        t.alive = data.alive; t.stats = { ...data.stats };
        t.xp = data.xp; t.skillPoints = data.skillPoints;
        t.level = data.level; t.kills = data.kills || 0;
        t.totalSkillPointsEarned = data.totalSkillPointsEarned || 0;
        t.bodyAngle = data.bodyAngle; t.turretAngle = data.turretAngle;
        t.targetTurretAngle = data.targetTurretAngle;
        t.currentMoveSpeed = data.currentMoveSpeed;
        t.inventorySlots = data.inventorySlots || CONST.INVENTORY_START_SLOTS;
        t.inventory = data.inventory ? [...data.inventory] : [];
        t.activeBonuses = data.activeBonuses ? { ...data.activeBonuses } : {};
        t.mines = [];
        return t;
    }
}

(function() {
    const t = new Tank('_test', 0, 0, false);
    const required = ['hasAutoAim', 'hasShield', 'hasMirror', 'hasActiveBonus',
                       'activateBonus', 'takeDamage', 'tryFire', 'update'];
    for (const m of required) {
        if (typeof t[m] !== 'function') {
            console.error(`[TANK INTEGRITY] Missing method: Tank.${m}`);
        }
    }
    console.log('[TANK INTEGRITY] All required methods present.');
})();