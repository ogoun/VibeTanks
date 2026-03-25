const SAVE_KEY = 'tankGame_save';

class Game {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.input = new InputManager(canvas);
        this.ui = new UIManager();
        this.effects = new EffectsManager();
        this.state = 'menu';
        this.worldW = 0;
        this.worldH = 0;
        this.player = null;
        this.tanks = [];
        this.bullets = [];
        this.deadTanks = [];
        this.terrain = null;
        this.obstacles = null;
        this.npcSpawnTimer = 0;

        // ===== ПЛАВНАЯ КАМЕРА =====
        this.camX = 0;
        this.camY = 0;
        this._targetCamX = 0;
        this._targetCamY = 0;

        this._cleanupTimer = 0;
        this._lastTime = 0;
        this._animId = 0;
        this._saveTimer = 30;
        this._terrainSeed = 0;
        this._loadingPhase = '';
        this._loadingPercent = 0;
        this._killerStats = null;
        this._playerDeathStats = null;
        this._boxSpawnTimer = 0;

        // === Smooth camera ===
        this._camTargetX = 0;
        this._camTargetY = 0;
        this._camInitialized = false;
        // === NPC LOD ===
        this._frameCounter = 0;

        // ===== КЭШИ для горячих путей =====
        this._aliveTankCount = 0;
        this._aliveNpcCount = 0;
        this._tankById = new Map(); // быстрый поиск танка по id

        this._resize();
        window.addEventListener('resize', () => this._resize());

        this.ui.onStart = () => this._startGame();
        this.ui.onContinue = () => this._resumeGame();
        this.ui.onRestart = () => this._startGame();
        this.ui.onCloseUpgrade = () => this._closeUpgrade();
        this.ui.onUpgradeStat = (stat) => { if (this.player) this.player.applyUpgrade(stat); };
        this.ui.onSave = () => this._saveGame(true);
        this.ui.onLoad = () => this._loadGame();
        this.ui.onUseInventoryItem = (idx) => {
            if (this.player && idx >= 0 && idx < this.player.inventory.length) {
                const bonusType = this.player.inventory.splice(idx, 1)[0];
                this.player.activateBonus(bonusType);
            }
        };
        this.ui.onDeleteInventoryItem = (idx) => {
            if (this.player && idx >= 0 && idx < this.player.inventory.length) {
                this.player.inventory.splice(idx, 1);
            }
        };
        this.input.onEscape = () => {
            if (this.state === 'playing') {
                this.state = 'paused';
                this.ui.showMainMenu(true, this._hasSave());
            } else if (this.state === 'upgrade') {
                this._closeUpgrade();
            }
        };

        this.ui.showMainMenu(false, this._hasSave());
        this._lastTime = performance.now();
        this._loop(this._lastTime);
    }

    _resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.viewW = this.canvas.width;
        this.viewH = this.canvas.height;
    }

    _hasSave() { return localStorage.getItem(SAVE_KEY) !== null; }

    // ===== Быстрый индекс танков =====
    _rebuildTankIndex() {
        this._tankById.clear();
        let alive = 0, aliveNpc = 0;
        for (let i = 0; i < this.tanks.length; i++) {
            const t = this.tanks[i];
            this._tankById.set(t.id, t);
            if (t.alive) {
                alive++;
                if (!t.isPlayer) aliveNpc++;
            }
        }
        this._aliveTankCount = alive;
        this._aliveNpcCount = aliveNpc;
    }

    _findTankById(id) {
        return this._tankById.get(id) || null;
    }

    _saveGame(showConfirm) {
        if (!this.player) return;
        const npcs = [];
        for (let i = 0; i < this.tanks.length; i++) {
            const t = this.tanks[i];
            if (!t.isPlayer && t.alive) npcs.push(t.serialize());
        }
        const data = {
            version: 2,
            timestamp: Date.now(),
            terrainSeed: this._terrainSeed,
            worldW: this.worldW,
            worldH: this.worldH,
            player: this.player.serialize(),
            npcs: npcs,
            obstacleState: this._serializeObstacles(),
        };
        try {
            localStorage.setItem(SAVE_KEY, JSON.stringify(data));
            if (showConfirm) {
                this.ui.btnSave.textContent = 'SAVED!';
                setTimeout(() => { this.ui.btnSave.textContent = 'SAVE'; }, 1500);
            }
        } catch (e) {
            console.warn('Save failed:', e);
            if (showConfirm) {
                this.ui.btnSave.textContent = 'SAVE FAILED';
                setTimeout(() => { this.ui.btnSave.textContent = 'SAVE'; }, 2000);
            }
        }
        if (this.state === 'paused') this.ui.showMainMenu(true, true);
    }

    _serializeObstacles() {
        if (!this.obstacles) return [];
        const result = [];
        const obs = this.obstacles.obstacles;
        for (let i = 0; i < obs.length; i++) {
            const o = obs[i];
            if (!o.alive || o.hp < o.maxHp) {
                result.push({ i, alive: o.alive, hp: o.hp === Infinity ? -1 : o.hp });
            }
        }
        return result;
    }

    async _loadGame() {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return;
        let data;
        try { data = JSON.parse(raw); } catch (e) { console.warn('Load failed'); return; }

        this.ui.hideMainMenu();
        this.ui.hideUpgradeScreen();
        this.state = 'loading';
        this.worldW = data.worldW;
        this.worldH = data.worldH;
        this._terrainSeed = data.terrainSeed;
        _tankIdCounter = 0;
        this.tanks = [];
        this.bullets = [];
        this.deadTanks = [];
        this.effects = new EffectsManager();
        this._killerStats = null;
        this._playerDeathStats = null;

        this._loadingPhase = 'Regenerating terrain...';
        this._loadingPercent = 0;
        this._drawLoadingScreen();
        await this._yieldFrame();

        Perlin.seed(data.terrainSeed);
        this.terrain = new Terrain(this.worldW, this.worldH);
        this._loadingPercent = 10;
        this._drawLoadingScreen();
        await this._yieldFrame();

        Perlin.seed(data.terrainSeed);
        this.obstacles = new ObstacleManager(this.worldW, this.worldH);
        await this.obstacles.generateAsync((phase, pct) => {
            this._loadingPhase = phase;
            this._loadingPercent = 10 + Math.round(pct * 0.7);
            this._drawLoadingScreen();
        });

        if (data.obstacleState && this.obstacles) {
            for (const os of data.obstacleState) {
                if (os.i >= 0 && os.i < this.obstacles.obstacles.length) {
                    const obs = this.obstacles.obstacles[os.i];
                    if (!os.alive) this.obstacles.destroyObstacle(obs);
                    else if (os.hp >= 0) { obs.hp = os.hp; obs._bakeCanvas(); }
                }
            }
        }

        this._loadingPhase = 'Restoring player...';
        this._loadingPercent = 85;
        this._drawLoadingScreen();
        await this._yieldFrame();

        this.player = Tank.deserialize(data.player);
        this.tanks.push(this.player);

        this._loadingPhase = 'Restoring NPCs...';
        this._loadingPercent = 90;
        this._drawLoadingScreen();
        await this._yieldFrame();

        for (const npcData of data.npcs) {
            const npc = Tank.deserialize(npcData);
            npc.isPlayer = false;
            npc.ai = new NPCAI(npc, this.obstacles);
            this.tanks.push(npc);
        }

        this._rebuildTankIndex();
        const npcCount = this._aliveNpcCount;
        for (let i = npcCount; i < CONST.INITIAL_NPC; i++) this._spawnNPC();

        this._loadingPhase = 'Done!';
        this._loadingPercent = 100;
        this._drawLoadingScreen();
        await this._yieldFrame();

        this.npcSpawnTimer = CONST.NPC_SPAWN_INTERVAL;
        this._saveTimer = 30;
        this._cleanupTimer = 0;
        this._boxSpawnTimer = 0;
        this.camX = this._targetCamX = this.player.x - this.viewW / 2;
        this.camY = this._targetCamY = this.player.y - this.viewH / 2;
        this.state = 'playing';
        this._lastTime = performance.now();
    }

    async _startGame() {
        this.ui.hideMainMenu();
        this.ui.hideUpgradeScreen();
        this.state = 'loading';
        this.worldW = this.viewW * CONST.WORLD_MULTIPLIER;
        this.worldH = this.viewH * CONST.WORLD_MULTIPLIER;
        _tankIdCounter = 0;
        this.tanks = [];
        this.bullets = [];
        this.deadTanks = [];
        this.effects = new EffectsManager();
        this._killerStats = null;
        this._playerDeathStats = null;
        this._terrainSeed = Math.floor(Math.random() * 999999);

        this._loadingPhase = 'Generating terrain...';
        this._loadingPercent = 0;
        this._drawLoadingScreen();
        await this._yieldFrame();

        Perlin.seed(this._terrainSeed);
        this.terrain = new Terrain(this.worldW, this.worldH);
        this._loadingPercent = 10;
        this._drawLoadingScreen();
        await this._yieldFrame();

        Perlin.seed(this._terrainSeed);
        this.obstacles = new ObstacleManager(this.worldW, this.worldH);
        await this.obstacles.generateAsync((phase, pct) => {
            this._loadingPhase = phase;
            this._loadingPercent = 10 + Math.round(pct * 0.8);
            this._drawLoadingScreen();
        });

        this._loadingPhase = 'Spawning tanks...';
        this._loadingPercent = 92;
        this._drawLoadingScreen();
        await this._yieldFrame();

        this.player = new Tank(this.worldW / 2, this.worldH / 2, true);
        this.tanks.push(this.player);
        for (let i = 0; i < CONST.INITIAL_NPC; i++) this._spawnNPC();

        this._rebuildTankIndex();

        this._loadingPhase = 'Ready!';
        this._loadingPercent = 100;
        this._drawLoadingScreen();
        await this._yieldFrame();

        this.npcSpawnTimer = CONST.NPC_SPAWN_INTERVAL;
        this._saveTimer = 30;
        this._cleanupTimer = 0;
        this._boxSpawnTimer = 0;
        this.camX = this._targetCamX = this.player.x - this.viewW / 2;
        this.camY = this._targetCamY = this.player.y - this.viewH / 2;
        this.state = 'playing';
        this._lastTime = performance.now();
    }

    _drawLoadingScreen() {
        const ctx = this.ctx;
        const W = this.viewW, H = this.viewH;
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.font = 'bold 32px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GENERATING WORLD', W / 2, H / 2 - 60);
        ctx.font = '16px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillText(this._loadingPhase, W / 2, H / 2 - 20);
        const barW = 320, barH = 20;
        const barX = (W - barW) / 2, barY = H / 2 + 10, barR = 10;
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.beginPath();
        ctx.moveTo(barX + barR, barY);
        ctx.lineTo(barX + barW - barR, barY);
        ctx.arcTo(barX + barW, barY, barX + barW, barY + barR, barR);
        ctx.lineTo(barX + barW, barY + barH - barR);
        ctx.arcTo(barX + barW, barY + barH, barX + barW - barR, barY + barH, barR);
        ctx.lineTo(barX + barR, barY + barH);
        ctx.arcTo(barX, barY + barH, barX, barY + barH - barR, barR);
        ctx.lineTo(barX, barY + barR);
        ctx.arcTo(barX, barY, barX + barR, barY, barR);
        ctx.closePath();
        ctx.fill();
        const fillW = Math.max(0, (barW - 4) * (this._loadingPercent / 100));
        if (fillW > 0) {
            const fX = barX + 2, fY = barY + 2, fH = barH - 4, fR = barR - 1;
            const grad = ctx.createLinearGradient(fX, 0, fX + fillW, 0);
            grad.addColorStop(0, '#4488ff');
            grad.addColorStop(1, '#44ff88');
            ctx.fillStyle = grad;
            ctx.beginPath();
            if (fillW > fR * 2) {
                ctx.moveTo(fX + fR, fY);
                ctx.lineTo(fX + fillW - fR, fY);
                ctx.arcTo(fX + fillW, fY, fX + fillW, fY + fR, fR);
                ctx.lineTo(fX + fillW, fY + fH - fR);
                ctx.arcTo(fX + fillW, fY + fH, fX + fillW - fR, fY + fH, fR);
                ctx.lineTo(fX + fR, fY + fH);
                ctx.arcTo(fX, fY + fH, fX, fY + fH - fR, fR);
                ctx.lineTo(fX, fY + fR);
                ctx.arcTo(fX, fY, fX + fR, fY, fR);
            } else { ctx.rect(fX, fY, fillW, fH); }
            ctx.closePath();
            ctx.fill();
        }
        ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#fff';
        ctx.fillText(this._loadingPercent + '%', W / 2, barY + barH + 24);
        ctx.restore();
    }

    _yieldFrame() { return new Promise(resolve => requestAnimationFrame(resolve)); }

    _resumeGame() {
        if (this.state === 'paused') {
            this.state = 'playing';
            this.ui.hideMainMenu();
            this._lastTime = performance.now();
        }
    }

    _closeUpgrade() {
        if (this.state === 'upgrade') {
            this.state = 'playing';
            this.ui.hideUpgradeScreen();
        }
    }

    _spawnNPC() {
        if (this._aliveNpcCount >= CONST.MAX_NPC) return;
        const margin = 80, viewMargin = 100;
        let x, y, attempts = 0;
        do {
            x = Utils.randomRange(margin, this.worldW - margin);
            y = Utils.randomRange(margin, this.worldH - margin);
            attempts++;
        } while (
            attempts < 80 &&
            ((x > this.camX - viewMargin && x < this.camX + this.viewW + viewMargin &&
              y > this.camY - viewMargin && y < this.camY + this.viewH + viewMargin) ||
             (this.obstacles && !this.obstacles.isPositionClear(x, y, 30)))
        );

        const npc = new Tank(x, y, false);
        npc.initAsNPC(this.player.stats);
        npc.ai = new NPCAI(npc, this.obstacles);
        npc.bodyAngle = Math.random() * Math.PI * 2;
        npc.turretAngle = npc.bodyAngle;
        npc.targetTurretAngle = npc.bodyAngle;
        this.tanks.push(npc);
        this._aliveNpcCount++;
    }

    _updateBoxSpawning(dt) {
        if (!this.obstacles) return;
        this._boxSpawnTimer -= dt;
        if (this._boxSpawnTimer > 0) return;

        const tankCount = this._aliveTankCount;
        const counts = this.obstacles.getBoxCounts();

        const woodMin = Math.floor(tankCount / 2);
        const woodMax = Math.floor(tankCount / 3);
        const ironMin = Math.floor(tankCount / 3);
        const ironMax = Math.floor(tankCount / 4);
        const platMin = Math.floor(tankCount / 4);
        const platMax = Math.floor(tankCount / 5);

        let spawnType = null;
        let fast = false;

        if (counts.wood < Math.max(1, woodMax)) {
            spawnType = ObsType.BOX_WOOD;
            fast = counts.wood < Math.max(1, woodMin);
        } else if (counts.iron < Math.max(1, ironMax)) {
            spawnType = ObsType.BOX_IRON;
            fast = counts.iron < Math.max(1, ironMin);
        } else if (counts.plat < Math.max(1, platMax)) {
            spawnType = ObsType.BOX_PLAT;
            fast = counts.plat < Math.max(1, platMin);
        }

        if (spawnType) {
            this.obstacles.spawnBox(spawnType, this.tanks);
            this._boxSpawnTimer = fast ? CONST.BOX_SPAWN_FAST : CONST.BOX_SPAWN_SLOW;
        } else {
            this._boxSpawnTimer = CONST.BOX_SPAWN_SLOW;
        }
    }

    _loop(time) {
        this._animId = requestAnimationFrame((t) => this._loop(t));
        const rawDt = (time - this._lastTime) / 1000;
        // Cap dt to prevent huge jumps; also sub-step if dt is too large
        const dt = Math.min(rawDt, 0.05);
        this._lastTime = time;
        this._frameCounter++;

        if (this.state === 'playing') this._update(dt);
        if (this.state !== 'loading') this._draw();
    }


    _fireLaserOrGamma(tank, result) {
        const isGamma = result.type === 'gamma';
        const angle = result.angle;
        const damage = result.damage;
        const maxDist = 2000;
        const steps = 200;
        const stepLen = maxDist / steps;
        const cosA = Math.cos(angle), sinA = Math.sin(angle);
        let hitTank = null;
        let hitX = tank.x + cosA * maxDist;
        let hitY = tank.y + sinA * maxDist;

        for (let s = 1; s <= steps; s++) {
            const cx = tank.x + cosA * s * stepLen;
            const cy = tank.y + sinA * s * stepLen;
            if (!isGamma && this.obstacles) {
                const obs = this.obstacles.collideBullet(cx, cy, 2);
                if (obs) {
                    hitX = cx; hitY = cy;
                    if (obs.canBeDamagedBy(damage)) {
                        const destroyed = obs.hit(damage);
                        if (destroyed) {
                            this.obstacles.destroyObstacle(obs);
                            if (obs.bonusType) this._giveBonus(tank, obs.bonusType);
                        }
                    }
                    this.effects.addHitEffect(cx, cy, true);
                    break;
                }
            }
            for (let j = 0; j < this.tanks.length; j++) {
                const t = this.tanks[j];
                if (!t.alive || t.id === tank.id) continue;
                const hb = t.getHitbox();
                if (Utils.circleRectCollision(cx, cy, 4, hb.x, hb.y, hb.w, hb.h, hb.angle)) {
                    hitTank = t; hitX = cx; hitY = cy; break;
                }
            }
            if (hitTank) break;
        }
        this._laserBeams = this._laserBeams || [];
        this._laserBeams.push({ x1: tank.x, y1: tank.y, x2: hitX, y2: hitY, timer: 0.3, maxTimer: 0.3, color: isGamma ? '#44ff44' : '#ff44ff' });
        if (hitTank) {
            if (hitTank.hasMirror()) {
                this.effects.addHitEffect(hitX, hitY, false);
            } else if (hitTank.hasShield()) {
                this.effects.addHitEffect(hitX, hitY, false);
            } else {
                const finalDmg = damage * (1 - hitTank.stats.armor);
                hitTank.stats.hp -= finalDmg;
                this.effects.addHitEffect(hitX, hitY, true);
                this.effects.addDamageNumber(hitTank.x, hitTank.y - 30, finalDmg, true);
                if (hitTank.stats.hp <= 0) {
                    hitTank.stats.hp = 0;
                    hitTank.alive = false;
                    hitTank.deathTimer = hitTank.deathDuration;
                    this.deadTanks.push(hitTank);
                    const xpReward = Tank.calcXPReward(tank, hitTank);
                    tank.addXP(xpReward);
                    tank.kills++;
                    this.effects.addXPNumber(tank.x, tank.y, Math.round((xpReward / CONST.XP_THRESHOLD) * 100));
                }
            }
        }
    }

    _giveBonus(tank, bonusType) {
        if (!tank || !tank.alive) return;
        if (tank.inventory && tank.inventory.length < tank.inventorySlots) {
            tank.inventory.push(bonusType);
        } else {
            tank.activateBonus(bonusType);
        }
    }

    _update(dt) {
        if (!this.player || !this.player.alive) {
            if (this.state !== 'dead') {
                this._playerDeathStats = { ...this.player.stats };
                this._playerDeathStats.kills = this.player.kills;
                this._playerDeathStats.totalXP = this.player.totalSkillPointsEarned;
                const killerId = this.player.lastHitById;
                const killer = this._tankById.get(killerId);
                if (killer) {
                    this._killerStats = { ...killer.stats };
                    this._killerStats.kills = killer.kills;
                } else this._killerStats = null;
            }
            this.state = 'dead';
            this.ui.showMainMenu(false, this._hasSave());
            return;
        }

        // === Rebuild tank lookup cache ===
        this._tankById.clear();
        this._aliveTankCount = 0;
        this._aliveNpcCount = 0;
        for (let i = 0; i < this.tanks.length; i++) {
            const t = this.tanks[i];
            if (t.alive) {
                this._tankById.set(t.id, t);
                this._aliveTankCount++;
                if (!t.isPlayer) this._aliveNpcCount++;
            }
        }

        this._handlePlayerInput(dt);

        // === NPC AI with LOD ===
        const viewPadding = Math.max(this.viewW, this.viewH) * 0.8;
        for (let i = 0; i < this.tanks.length; i++) {
            const t = this.tanks[i];
            if (!t.isPlayer && t.alive && t.ai) {
                // LOD: distant NPCs update less frequently
                const dx = t.x - this.player.x;
                const dy = t.y - this.player.y;
                const distSq = dx * dx + dy * dy;
                const farAway = distSq > viewPadding * viewPadding;

                if (farAway && (this._frameCounter + i) % 3 !== 0) {
                    continue; // skip 2 out of 3 frames for distant NPCs
                }

                const fireResult = t.ai.update(dt, this.tanks, this.bullets, this.worldW, this.worldH, this.obstacles);
                if (fireResult) {
                    if (fireResult.type === 'laser' || fireResult.type === 'gamma') {
                        this._fireLaserOrGamma(t, fireResult);
                    } else if (Array.isArray(fireResult)) {
                        for (let b = 0; b < fireResult.length; b++) this.bullets.push(fireResult[b]);
                    } else if (fireResult.alive !== undefined) {
                        this.bullets.push(fireResult);
                    }
                }
				if (!t.alive) {
					console.error(`[BUG!] Tank #${t.id} died during AI update! hp=${t.stats.hp}`);
				}
            }
        }

        for (let i = 0; i < this.tanks.length; i++) this.tanks[i].update(dt);

        // === Mine logic ===
        for (let i = 0; i < this.tanks.length; i++) {
            const t = this.tanks[i];
            if (!t.mines) continue;
            for (let m = t.mines.length - 1; m >= 0; m--) {
                const mine = t.mines[m];
                if (mine.exploded || mine.timer <= 0) {
                    this.effects.addHitEffect(mine.x, mine.y, true);
                    for (let j = 0; j < this.tanks.length; j++) {
                        const other = this.tanks[j];
                        if (!other.alive) continue;
                        if (Utils.dist(mine.x, mine.y, other.x, other.y) < mine.radius) {
                            if (!other.hasShield()) {
                                other.stats.hp -= mine.damage;
                                this.effects.addDamageNumber(other.x, other.y - 30, mine.damage, true);
                                if (other.stats.hp <= 0) {
                                    other.stats.hp = 0;
                                    other.alive = false;
                                    other.deathTimer = other.deathDuration;
                                    this.deadTanks.push(other);
                                    if (t.alive) {
                                        t.kills++;
                                        t.addXP(Tank.calcXPReward(t, other));
                                    }
                                }
                            }
                        }
                    }
                    t.mines.splice(m, 1);
                    continue;
                }
                for (let j = 0; j < this.tanks.length; j++) {
                    const other = this.tanks[j];
                    if (!other.alive || other.id === t.id) continue;
                    if (Utils.dist(mine.x, mine.y, other.x, other.y) < mine.radius) {
                        mine.timer = 0;
                        break;
                    }
                }
            }
        }

        // === Bullet logic with SWEPT collision ===
        let writeIdx = 0;
        for (let i = 0; i < this.bullets.length; i++) {
            const b = this.bullets[i];
            
            // Save previous position for swept collision
            const prevX = b.x;
            const prevY = b.y;
			
            b.update(dt, this.tanks);

            // Out of bounds check
            if (b.x < -100 || b.x > this.worldW + 100 || b.y < -100 || b.y > this.worldH + 100) {
                b.alive = false;
            }

            // Obstacle collision — SWEPT for accuracy
            if (b.alive && this.obstacles && !b.gamma) {
                const sweep = this.obstacles.collideBulletSwept(prevX, prevY, b.x, b.y, b.radius);
                if (sweep) {
                    const hitObs = sweep.obs;
                    b.x = sweep.hitX;
                    b.y = sweep.hitY;

                    if (hitObs.canBeDamagedBy(b.damage + b.rocketDmg)) {
                        const destroyed = hitObs.hit(b.damage + b.rocketDmg);
                        if (destroyed) {
                            this.obstacles.destroyObstacle(hitObs);
                            this.effects.addHitEffect(b.x, b.y, true);
                            if (hitObs.bonusType) {
                                const shooter = this._tankById.get(b.ownerId) || null;
                                this._giveBonus(shooter, hitObs.bonusType);
                            }
                        } else {
                            this.effects.addHitEffect(b.x, b.y, false);
                        }
                    } else {
                        this.effects.addHitEffect(b.x, b.y, false);
                    }

                    if (b.bouncesLeft > 0) {
                        b.bounceOffObstacle(sweep.nx, sweep.ny);
                        b.x += sweep.nx * (hitObs.radius + b.radius + 2);
                        b.y += sweep.ny * (hitObs.radius + b.radius + 2);
                    } else {
                        b.alive = false;
                    }
                }
            }

            if (!b.alive) continue; // don't write to compacted array

            // Tank collision
            let bulletConsumed = false;
            for (let j = 0; j < this.tanks.length; j++) {
                const t = this.tanks[j];
                if (!t.alive || t.id === b.ownerId) continue;
                const hb = t.getHitbox();
                if (!Utils.circleRectCollision(b.x, b.y, b.radius, hb.x, hb.y, hb.w, hb.h, hb.angle)) continue;

                if (t.hasMirror()) {
                    const dx = b.x - t.x, dy = b.y - t.y;
                    const reflectAngle = Math.atan2(dy, dx) + Utils.randomRange(-0.3, 0.3);
                    const spd = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
                    b.vx = Math.cos(reflectAngle) * spd;
                    b.vy = Math.sin(reflectAngle) * spd;
                    b.travelAngle = reflectAngle;
                    b.ownerId = t.id;
                    b.x = t.x + Math.cos(reflectAngle) * 30;
                    b.y = t.y + Math.sin(reflectAngle) * 30;
                    this.effects.addHitEffect(t.x, t.y, false);
                    break;
                }

                if (t.hasShield()) {
                    this.effects.addHitEffect(b.x, b.y, false);
                    b.alive = false;
                    bulletConsumed = true;
                    break;
                }

                // Normal damage
                const finalDmg = b.getFinalDamage(t.stats.armor);
                t.onHitBy(b);
                t.takeDamage(finalDmg);

                if (t.ai && t.ai.onHitBy) {
                    const shooter = this._tankById.get(b.ownerId);
                    if (shooter) {
                        t.ai.onHitBy(b.ownerId, shooter.x, shooter.y);
                    } else if (t.ai.onTakeDamage) {
                        t.ai.onTakeDamage(finalDmg, Math.atan2(b.vy || 0, b.vx || 0) + Math.PI);
                    }
                }

                this.effects.addHitEffect(b.x, b.y, b.isCrit);
                this.effects.addDamageNumber(t.x, t.y - 30, finalDmg, b.isCrit);

                if (!t.alive) {
                    const shooter = this._tankById.get(b.ownerId);
                    if (shooter && shooter.alive) {
                        const xpReward = Tank.calcXPReward(shooter, t);
                        shooter.addXP(xpReward);
                        shooter.kills++;
                        this.effects.addXPNumber(shooter.x, shooter.y, Math.round((xpReward / CONST.XP_THRESHOLD) * 100));
                        if (!shooter.isPlayer && shooter.skillPoints > 0) this._npcAutoUpgrade(shooter);
                    }
                    t.deathTimer = t.deathDuration;
                    this.deadTanks.push(t);
                }

                b.alive = false;
                bulletConsumed = true;
                break;
            }

            if (!bulletConsumed && b.alive) {
                this.bullets[writeIdx++] = b;
            }
        }
        // Compact bullet array (O(1) per bullet instead of O(n) splice)
        this.bullets.length = writeIdx;

        // Laser beam fade
        if (this._laserBeams) {
            for (let i = this._laserBeams.length - 1; i >= 0; i--) {
                this._laserBeams[i].timer -= dt;
                if (this._laserBeams[i].timer <= 0) {
                    // swap-remove
                    this._laserBeams[i] = this._laserBeams[this._laserBeams.length - 1];
                    this._laserBeams.pop();
                }
            }
        }

        // Remove dead tanks (swap-remove)
        for (let i = this.tanks.length - 1; i >= 0; i--) {
            if (!this.tanks[i].alive) {
                this.tanks[i] = this.tanks[this.tanks.length - 1];
                this.tanks.pop();
            }
        }

        // Dead tank animation fade
        for (let i = this.deadTanks.length - 1; i >= 0; i--) {
            this.deadTanks[i].deathTimer -= dt;
            if (this.deadTanks[i].deathTimer <= 0) {
                this.deadTanks[i] = this.deadTanks[this.deadTanks.length - 1];
                this.deadTanks.pop();
            }
        }

        if (this.obstacles) {
            this.obstacles.update(dt);
            this.obstacles.growTrees(dt, this.camX, this.camY, this.viewW, this.viewH);
        }

        this.npcSpawnTimer -= dt;
        while (this.npcSpawnTimer <= 0) {
            this._spawnNPC();
            this.npcSpawnTimer += CONST.NPC_SPAWN_INTERVAL;
        }

        this._updateBoxSpawning(dt);

        if (this.input.consumeRightClick()) {
            if (this.player.skillPoints > 0 || this.player.inventory.length > 0) {
                this.state = 'upgrade';
                this.ui.showUpgradeScreen(this.player);
            }
        }

        this.effects.update(dt);

        // === Smooth camera ===
        this._camTargetX = this.player.x - this.viewW / 2;
        this._camTargetY = this.player.y - this.viewH / 2;
        if (!this._camInitialized) {
            this.camX = this._camTargetX;
            this.camY = this._camTargetY;
            this._camInitialized = true;
        } else {
            const camSmooth = 1 - Math.exp(-12 * dt); // exponential smoothing
            this.camX += (this._camTargetX - this.camX) * camSmooth;
            this.camY += (this._camTargetY - this.camY) * camSmooth;
        }
        // Round to half-pixel to prevent sub-pixel jitter
        this.camX = Math.round(this.camX * 2) / 2;
        this.camY = Math.round(this.camY * 2) / 2;

        this._cleanupTimer -= dt;
        if (this._cleanupTimer <= 0) {
            this._cleanupTimer = 5;
            if (this.terrain) this.terrain.cleanup(this.camX, this.camY, this.viewW, this.viewH);
        }

        this._saveTimer -= dt;
        if (this._saveTimer <= 0) {
            this._saveTimer = 30;
            this._saveGame(false);
        }
    }

    _handlePlayerInput(dt) {
        const p = this.player;
        if (!p || !p.alive) return;
        const changeRate = CONST.SPEED_CHANGE_RATE * dt;
        if (this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight'))
            p.currentMoveSpeed = Math.min(p.currentMoveSpeed + changeRate, p.stats.speed);
        if (this.input.isDown('ControlLeft') || this.input.isDown('ControlRight'))
            p.currentMoveSpeed = Math.max(p.currentMoveSpeed - changeRate, CONST.MIN_SPEED);
        p.currentMoveSpeed = Math.min(p.currentMoveSpeed, p.stats.speed);

        let dx = 0, dy = 0;
        if (this.input.isDown('KeyW') || this.input.isDown('ArrowUp')) dy -= 1;
        if (this.input.isDown('KeyS') || this.input.isDown('ArrowDown')) dy += 1;
        if (this.input.isDown('KeyA') || this.input.isDown('ArrowLeft')) dx -= 1;
        if (this.input.isDown('KeyD') || this.input.isDown('ArrowRight')) dx += 1;

        if (dx !== 0 || dy !== 0) {
            const moveAngle = Math.atan2(dy, dx);
            const len = Math.sqrt(dx * dx + dy * dy);
            const pxSpeed = p.getPixelSpeed();
            p.x += (dx / len) * pxSpeed * dt;
            p.y += (dy / len) * pxSpeed * dt;
            p.velX = (dx / len) * pxSpeed;
            p.velY = (dy / len) * pxSpeed;
            p.bodyAngle = Utils.lerpAngle(p.bodyAngle, moveAngle + Math.PI / 2, Math.min(1, dt * 8));
        } else {
            p.velX = 0;
            p.velY = 0;
        }

        const margin = 30;
        p.x = Utils.clamp(p.x, margin, this.worldW - margin);
        p.y = Utils.clamp(p.y, margin, this.worldH - margin);
        if (this.obstacles) {
            const c = this.obstacles.collideCircle(p.x, p.y, 20);
            p.x = c.x; p.y = c.y;
        }

        const wmx = this.input.mouseX + this.camX;
        const wmy = this.input.mouseY + this.camY;
        let aimAngle = Utils.angleBetween(p.x, p.y, wmx, wmy);
        if (p.hasAutoAim && p.hasAutoAim()) {
            let bestDist = Infinity, bestTank = null;
            for (let i = 0; i < this.tanks.length; i++) {
                const t = this.tanks[i];
                if (t.isPlayer || !t.alive) continue;
                const tdx = p.x - t.x, tdy = p.y - t.y;
                const d = Math.sqrt(tdx * tdx + tdy * tdy);
                if (d < CONST.NPC_VISION_RANGE && d < bestDist) { bestDist = d; bestTank = t; }
            }
            if (bestTank) aimAngle = Utils.angleBetween(p.x, p.y, bestTank.x, bestTank.y);
        }
        p.targetTurretAngle = aimAngle;

        if (this.input.mouseDown) {
            const result = p.tryFire(p.turretAngle);
            if (result) {
                if (result.type === 'laser' || result.type === 'gamma') {
                    this._fireLaserOrGamma(p, result);
                } else if (Array.isArray(result)) {
                    for (let b = 0; b < result.length; b++) this.bullets.push(result[b]);
                }
            }
        }
    }

    _npcAutoUpgrade(tank) {
        if (tank.ai && tank.ai._smartUpgrade) { tank.ai._smartUpgrade(); return; }
        const allStats = ['speed', 'armor', 'hp', 'damage', 'fireRate', 'critMult', 'critChance', 'regen'];
        const shuffled = allStats.sort(() => Math.random() - 0.5);
        for (const stat of shuffled) {
            if (tank.canUpgrade(stat) && tank.skillPoints > 0) {
                tank.applyUpgrade(stat);
                if (tank.skillPoints <= 0) break;
            }
        }
    }

    _draw() {
        const ctx = this.ctx;
        const W = this.viewW, H = this.viewH;
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(0, 0, W, H);
        if (this.state === 'menu' && !this.player) return;
        if (!this.player) return;

        if (this.terrain) this.terrain.draw(ctx, this.camX, this.camY, W, H);
        if (this.obstacles) this.obstacles.draw(ctx, this.camX, this.camY, W, H);
        this._drawWorldBounds(ctx);

        for (let i = 0; i < this.deadTanks.length; i++)
            TankRenderer.drawDeath(ctx, this.deadTanks[i], this.camX, this.camY);
        for (let i = 0; i < this.bullets.length; i++)
            this.bullets[i].draw(ctx, this.camX, this.camY);

        for (let i = 0; i < this.tanks.length; i++) {
            const t = this.tanks[i];
            if (t.mines) {
                for (let m = 0; m < t.mines.length; m++)
                    TankRenderer.drawMine(ctx, t.mines[m], this.camX, this.camY);
            }
        }
        for (let i = 0; i < this.tanks.length; i++) {
            const t = this.tanks[i];
            if (!t.isPlayer && t.alive) TankRenderer.draw(ctx, t, this.camX, this.camY, false);
        }
		
        if (this.player.alive) TankRenderer.draw(ctx, this.player, this.camX, this.camY, false);
        this.effects.draw(ctx, this.camX, this.camY);

        if (this._laserBeams) {
            for (let i = 0; i < this._laserBeams.length; i++) {
                const beam = this._laserBeams[i];
                const alpha = beam.timer / beam.maxTimer;
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.strokeStyle = beam.color;
                ctx.lineWidth = 4 * alpha;
                ctx.shadowColor = beam.color;
                ctx.shadowBlur = 15;
                ctx.beginPath();
                ctx.moveTo(beam.x1 - this.camX, beam.y1 - this.camY);
                ctx.lineTo(beam.x2 - this.camX, beam.y2 - this.camY);
                ctx.stroke();
                ctx.restore();
            }
        }

        this._drawMinimap(ctx);
        if (this.player.alive) this.ui.drawHUD(ctx, this.player);

        if (this.state === 'dead') this._drawDeathScreen(ctx, W, H);
        if (this.state === 'paused') {
            ctx.save();
            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.fillRect(0, 0, W, H);
            ctx.font = 'bold 36px "Segoe UI", Arial, sans-serif';
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.fillText('PAUSED', W / 2, H / 2 - 80);
            ctx.restore();
        }
    }

    _drawDeathScreen(ctx, W, H) {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(0, 0, W, H);
        const cx = W / 2;
        let y = 60;
        ctx.font = 'bold 48px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#ff4444';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('DESTROYED', cx, y);
        y += 70;
        ctx.font = '20px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#ccc';
        ctx.fillText(`Kills: ${this.player.kills}  Level: ${(Utils.totalLevelValue(this.player) * 100).toFixed(1)}%`, cx, y);
        y += 50;
        const ps = this._playerDeathStats;
        const ks = this._killerStats;
        if (ps) {
            const tableW = 520;
            const tableX = cx - tableW / 2;
            const rowH = 26;
            const headerH = 34;
            const rows = [
                { label: 'HP', pVal: Math.round(ps.maxHp), kVal: ks ? Math.round(ks.maxHp) : '' },
                { label: 'Armor', pVal: (ps.armor * 100).toFixed(1) + '%', kVal: ks ? (ks.armor * 100).toFixed(1) + '%' : '' },
                { label: 'Damage', pVal: Math.round(ps.damage), kVal: ks ? Math.round(ks.damage) : '' },
                { label: 'Speed', pVal: ps.speed.toFixed(2), kVal: ks ? ks.speed.toFixed(2) : '' },
                { label: 'Fire Rate', pVal: ps.fireRate.toFixed(1), kVal: ks ? ks.fireRate.toFixed(1) : '' },
                { label: 'Crit Chance', pVal: (ps.critChance * 100).toFixed(1) + '%', kVal: ks ? (ks.critChance * 100).toFixed(1) + '%' : '' },
                { label: 'Crit Multi', pVal: ps.critMult.toFixed(1), kVal: ks ? ks.critMult.toFixed(1) : '' },
                { label: 'Regen', pVal: ps.regen.toFixed(1), kVal: ks ? ks.regen.toFixed(1) : '' },
                { label: 'Kills', pVal: ps.kills, kVal: ks ? ks.kills : '' },
            ];
            const totalH = headerH + rows.length * rowH + 10;
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            this._roundRectFill(ctx, tableX - 10, y - 6, tableW + 20, totalH + 12, 10);
            ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
            ctx.textBaseline = 'top';
            ctx.textAlign = 'center'; ctx.fillStyle = '#888'; ctx.fillText('STAT', cx, y);
            ctx.textAlign = 'right'; ctx.fillStyle = '#44ff88'; ctx.fillText('YOU', tableX + tableW * 0.32, y);
            ctx.textAlign = 'left'; ctx.fillStyle = '#ff6666'; ctx.fillText(ks ? 'KILLER' : 'UNKNOWN', tableX + tableW * 0.68, y);
            y += headerH;
            ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(tableX, y - 4); ctx.lineTo(tableX + tableW, y - 4); ctx.stroke();
            ctx.font = '14px "Segoe UI", Arial, sans-serif';
            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                const ry = y + i * rowH;
                if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fillRect(tableX, ry - 2, tableW, rowH); }
                ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillText(row.label, cx, ry);
                ctx.textAlign = 'right';
                const pNum = parseFloat(row.pVal), kNum = parseFloat(row.kVal);
                const canCompare = ks && !isNaN(pNum) && !isNaN(kNum);
                if (canCompare && pNum > kNum) ctx.fillStyle = '#44ff88';
                else if (canCompare && pNum < kNum) ctx.fillStyle = '#ff6666';
                else ctx.fillStyle = '#ddd';
                ctx.fillText('' + row.pVal, tableX + tableW * 0.32, ry);
                ctx.textAlign = 'left';
                if (canCompare && kNum > pNum) ctx.fillStyle = '#44ff88';
                else if (canCompare && kNum < pNum) ctx.fillStyle = '#ff6666';
                else ctx.fillStyle = '#ddd';
                ctx.fillText('' + row.kVal, tableX + tableW * 0.68, ry);
            }
        }
        ctx.restore();
    }

    _roundRectFill(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arcTo(x + w, y, x + w, y + r, r);
        ctx.lineTo(x + w, y + h - r);
        ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.lineTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r);
        ctx.closePath();
        ctx.fill();
    }

    _drawWorldBounds(ctx) {
        ctx.strokeStyle = 'rgba(255,50,50,0.4)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (this.camX < 10) { ctx.moveTo(-this.camX, 0); ctx.lineTo(-this.camX, this.viewH); }
        if (this.camX + this.viewW > this.worldW - 10) { ctx.moveTo(this.worldW - this.camX, 0); ctx.lineTo(this.worldW - this.camX, this.viewH); }
        if (this.camY < 10) { ctx.moveTo(0, -this.camY); ctx.lineTo(this.viewW, -this.camY); }
        if (this.camY + this.viewH > this.worldH - 10) { ctx.moveTo(0, this.worldH - this.camY); ctx.lineTo(this.viewW, this.worldH - this.camY); }
        ctx.stroke();
    }

    _drawMinimap(ctx) {
        const mmW = 160, mmH = 120;
        const mmX = this.viewW - mmW - 12, mmY = 12;
        const scaleX = mmW / this.worldW, scaleY = mmH / this.worldH;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 1;
        ctx.fillRect(mmX, mmY, mmW, mmH);
        ctx.strokeRect(mmX, mmY, mmW, mmH);
        if (this.obstacles) this.obstacles.drawMinimap(ctx, mmX, mmY, mmW, mmH, this.worldW, this.worldH);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.strokeRect(mmX + this.camX * scaleX, mmY + this.camY * scaleY, this.viewW * scaleX, this.viewH * scaleY);
        for (let i = 0; i < this.tanks.length; i++) {
            const t = this.tanks[i];
            if (!t.alive) continue;
            ctx.fillStyle = t.isPlayer ? '#44ff88' : '#ff4444';
            ctx.fillRect(mmX + t.x * scaleX - 1, mmY + t.y * scaleY - 1, t.isPlayer ? 4 : 2, t.isPlayer ? 4 : 2);
        }
        ctx.restore();
    }
}
