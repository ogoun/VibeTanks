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
        this.camX = 0;
        this.camY = 0;
        this._cleanupTimer = 0;
        this._lastTime = 0;
        this._animId = 0;
        this._saveTimer = 30;
        this._terrainSeed = 0;
        this._loadingPhase = '';
        this._loadingPercent = 0;

        // Death screen data
        this._killerStats = null;
        this._playerDeathStats = null;

        this._resize();
        window.addEventListener('resize', () => this._resize());

        this.ui.onStart = () => this._startGame();
        this.ui.onContinue = () => this._resumeGame();
        this.ui.onRestart = () => this._startGame();
        this.ui.onCloseUpgrade = () => this._closeUpgrade();
        this.ui.onUpgradeStat = (stat) => { if (this.player) this.player.applyUpgrade(stat); };
        this.ui.onSave = () => this._saveGame(true);
        this.ui.onLoad = () => this._loadGame();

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

    _saveGame(showConfirm) {
        if (!this.player) return;
        const data = {
            version: 1,
            timestamp: Date.now(),
            terrainSeed: this._terrainSeed,
            worldW: this.worldW,
            worldH: this.worldH,
            player: this.player.serialize(),
            npcs: this.tanks.filter(t => !t.isPlayer && t.alive).map(t => t.serialize()),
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
        for (let i = 0; i < this.obstacles.obstacles.length; i++) {
            const obs = this.obstacles.obstacles[i];
            if (!obs.alive || obs.hp < obs.maxHp) {
                result.push({ i, alive: obs.alive, hp: obs.hp === Infinity ? -1 : obs.hp });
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
            npc.ai = new NPCAI(npc);
            this.tanks.push(npc);
        }
        const npcCount = this.tanks.filter(t => !t.isPlayer && t.alive).length;
        for (let i = npcCount; i < CONST.INITIAL_NPC; i++) this._spawnNPC();

        this._loadingPhase = 'Done!';
        this._loadingPercent = 100;
        this._drawLoadingScreen();
        await this._yieldFrame();

        this.npcSpawnTimer = CONST.NPC_SPAWN_INTERVAL;
        this._saveTimer = 30;
        this._cleanupTimer = 0;
        this.camX = this.player.x - this.viewW / 2;
        this.camY = this.player.y - this.viewH / 2;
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

        this._loadingPhase = 'Ready!';
        this._loadingPercent = 100;
        this._drawLoadingScreen();
        await this._yieldFrame();

        this.npcSpawnTimer = CONST.NPC_SPAWN_INTERVAL;
        this._saveTimer = 30;
        this._cleanupTimer = 0;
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
            } else {
                ctx.rect(fX, fY, fillW, fH);
            }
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
        const npcCount = this.tanks.filter(t => !t.isPlayer && t.alive).length;
        if (npcCount >= CONST.MAX_NPC) return;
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
        npc.ai = new NPCAI(npc);
        npc.bodyAngle = Math.random() * Math.PI * 2;
        npc.turretAngle = npc.bodyAngle;
        npc.targetTurretAngle = npc.bodyAngle;
        this.tanks.push(npc);
    }

    _loop(time) {
        this._animId = requestAnimationFrame((t) => this._loop(t));
        const dt = Math.min((time - this._lastTime) / 1000, 0.05);
        this._lastTime = time;
        if (this.state === 'playing') this._update(dt);
        if (this.state !== 'loading') this._draw();
    }

    _update(dt) {
        if (!this.player || !this.player.alive) {
            // Capture killer info before switching state
            if (this.state !== 'dead') {
                this._playerDeathStats = { ...this.player.stats };
                this._playerDeathStats.kills = this.player.kills;
                this._playerDeathStats.totalXP = this.player.totalSkillPointsEarned;

                // Find killer
                const killerId = this.player.lastHitById;
                const killer = this.tanks.find(t => t.id === killerId);
                if (killer) {
                    this._killerStats = { ...killer.stats };
                    this._killerStats.kills = killer.kills;
                    this._killerStats.totalXP = killer.totalSkillPointsEarned;
                } else {
                    this._killerStats = null;
                }
            }
            this.state = 'dead';
            this.ui.showMainMenu(false, this._hasSave());
            return;
        }

        this._handlePlayerInput(dt);

        for (let i = 0; i < this.tanks.length; i++) {
            const t = this.tanks[i];
            if (!t.isPlayer && t.alive && t.ai)
                t.ai.update(dt, this.tanks, this.player, this.bullets, this.worldW, this.worldH, this.obstacles);
        }

        for (let i = 0; i < this.tanks.length; i++) this.tanks[i].update(dt);

        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.update(dt);

            if (b.x < 0 || b.x > this.worldW || b.y < 0 || b.y > this.worldH) b.alive = false;

            if (b.alive && this.obstacles) {
                const hitObs = this.obstacles.collideBullet(b.x, b.y, b.radius);
                if (hitObs) {
                    if (hitObs.canBeDamagedBy(b.damage)) {
                        const destroyed = hitObs.hit(b.damage);
                        if (destroyed) { this.obstacles.destroyObstacle(hitObs); this.effects.addHitEffect(b.x, b.y, true); }
                        else this.effects.addHitEffect(b.x, b.y, false);
                    } else this.effects.addHitEffect(b.x, b.y, false);
                    b.alive = false;
                }
            }

            if (!b.alive) { this.bullets.splice(i, 1); continue; }

            for (let j = 0; j < this.tanks.length; j++) {
                const t = this.tanks[j];
                if (!t.alive || t.id === b.ownerId) continue;
                const hb = t.getHitbox();
                if (Utils.circleRectCollision(b.x, b.y, b.radius, hb.x, hb.y, hb.w, hb.h, hb.angle)) {
                    const finalDmg = b.getFinalDamage(t.stats.armor);
                    t.onHitBy(b);
                    t.takeDamage(finalDmg);
                    this.effects.addHitEffect(b.x, b.y, b.isCrit);
                    this.effects.addDamageNumber(t.x, t.y - 30, finalDmg, b.isCrit);

                    if (!t.alive) {
                        const shooter = this.tanks.find(s => s.id === b.ownerId);
                        if (shooter && shooter.alive) {
                            const xpReward = Tank.calcXPReward(shooter, t);
                            const xpPercent = Math.round((xpReward / CONST.XP_THRESHOLD) * 100);
                            shooter.addXP(xpReward);
                            shooter.kills++;
                            this.effects.addXPNumber(shooter.x, shooter.y, xpPercent);
                            if (!shooter.isPlayer && shooter.skillPoints > 0) this._npcAutoUpgrade(shooter);
                        }
                        t.deathTimer = t.deathDuration;
                        this.deadTanks.push(t);
                    }
                    b.alive = false;
                    this.bullets.splice(i, 1);
                    break;
                }
            }
        }

        this.tanks = this.tanks.filter(t => t.alive);

        for (let i = this.deadTanks.length - 1; i >= 0; i--) {
            this.deadTanks[i].deathTimer -= dt;
            if (this.deadTanks[i].deathTimer <= 0) this.deadTanks.splice(i, 1);
        }

        if (this.obstacles) this.obstacles.update(dt);

        this.npcSpawnTimer -= dt;
        while (this.npcSpawnTimer <= 0) { this._spawnNPC(); this.npcSpawnTimer += CONST.NPC_SPAWN_INTERVAL; }

        if (this.input.consumeRightClick() && this.player.skillPoints > 0) {
            this.state = 'upgrade';
            this.ui.showUpgradeScreen(this.player);
        }

        this.effects.update(dt);
        this.camX = this.player.x - this.viewW / 2;
        this.camY = this.player.y - this.viewH / 2;

        this._cleanupTimer -= dt;
        if (this._cleanupTimer <= 0) {
            this._cleanupTimer = 5;
            if (this.terrain) this.terrain.cleanup(this.camX, this.camY, this.viewW, this.viewH);
        }

        this._saveTimer -= dt;
        if (this._saveTimer <= 0) { this._saveTimer = 30; this._saveGame(false); }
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
        } else { p.velX = 0; p.velY = 0; }

        const margin = 30;
        p.x = Utils.clamp(p.x, margin, this.worldW - margin);
        p.y = Utils.clamp(p.y, margin, this.worldH - margin);
        if (this.obstacles) {
            const c = this.obstacles.collideCircle(p.x, p.y, 20);
            p.x = c.x; p.y = c.y;
        }

        const wmx = this.input.mouseX + this.camX;
        const wmy = this.input.mouseY + this.camY;
        p.targetTurretAngle = Utils.angleBetween(p.x, p.y, wmx, wmy);

        if (this.input.mouseDown) {
            const bullet = p.tryFire(p.turretAngle);
            if (bullet) this.bullets.push(bullet);
        }
    }

    _npcAutoUpgrade(tank) {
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
            if (!t.isPlayer && t.alive) TankRenderer.draw(ctx, t, this.camX, this.camY, false);
        }
        if (this.player.alive) TankRenderer.draw(ctx, this.player, this.camX, this.camY, false);

        this.effects.draw(ctx, this.camX, this.camY);
        this._drawMinimap(ctx);
        if (this.player.alive) this.ui.drawHUD(ctx, this.player);

        if (this.state === 'dead') {
            this._drawDeathScreen(ctx, W, H);
        }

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

        // Title
        ctx.font = 'bold 48px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#ff4444';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('DESTROYED', cx, y);
        y += 70;

        // Summary line
        ctx.font = '20px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#ccc';
        ctx.fillText(
            `Kills: ${this.player.kills}   Level: ${(Utils.totalLevelValue(this.player) * 100).toFixed(1)}%`,
            cx, y
        );
        y += 50;

        // Comparison table
        const ps = this._playerDeathStats;
        const ks = this._killerStats;

        if (ps) {
            const tableW = 520;
            const tableX = cx - tableW / 2;
            const rowH = 26;
            const headerH = 34;

            const rows = [
                { label: 'HP',          pVal: Math.round(ps.maxHp),                     kVal: ks ? Math.round(ks.maxHp) : '—' },
                { label: 'Armor',       pVal: (ps.armor * 100).toFixed(1) + '%',        kVal: ks ? (ks.armor * 100).toFixed(1) + '%' : '—' },
                { label: 'Damage',      pVal: Math.round(ps.damage),                    kVal: ks ? Math.round(ks.damage) : '—' },
                { label: 'Speed',       pVal: ps.speed.toFixed(2),                      kVal: ks ? ks.speed.toFixed(2) : '—' },
                { label: 'Fire Rate',   pVal: ps.fireRate.toFixed(1),                   kVal: ks ? ks.fireRate.toFixed(1) : '—' },
                { label: 'Crit Chance', pVal: (ps.critChance * 100).toFixed(1) + '%',   kVal: ks ? (ks.critChance * 100).toFixed(1) + '%' : '—' },
                { label: 'Crit Multi',  pVal: ps.critMult.toFixed(1),                   kVal: ks ? ks.critMult.toFixed(1) : '—' },
                { label: 'Regen',       pVal: ps.regen.toFixed(1),                      kVal: ks ? ks.regen.toFixed(1) : '—' },
                { label: 'Kills',       pVal: ps.kills,                                 kVal: ks ? ks.kills : '—' },
            ];

            const totalH = headerH + rows.length * rowH + 10;

            // Table background
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            this._roundRectFill(ctx, tableX - 10, y - 6, tableW + 20, totalH + 12, 10);

            // Header
            ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
            ctx.textBaseline = 'top';

            ctx.textAlign = 'center';
            ctx.fillStyle = '#888';
            ctx.fillText('STAT', cx, y);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#44ff88';
            ctx.fillText('YOU', tableX + tableW * 0.32, y);

            ctx.textAlign = 'left';
            ctx.fillStyle = '#ff6666';
            ctx.fillText(ks ? 'KILLER' : 'UNKNOWN', tableX + tableW * 0.68, y);

            y += headerH;

            // Divider
            ctx.strokeStyle = 'rgba(255,255,255,0.15)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(tableX, y - 4);
            ctx.lineTo(tableX + tableW, y - 4);
            ctx.stroke();

            // Rows
            ctx.font = '14px "Segoe UI", Arial, sans-serif';

            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                const ry = y + i * rowH;

                // Zebra stripe
                if (i % 2 === 0) {
                    ctx.fillStyle = 'rgba(255,255,255,0.03)';
                    ctx.fillRect(tableX, ry - 2, tableW, rowH);
                }

                // Stat label
                ctx.textAlign = 'center';
                ctx.fillStyle = 'rgba(255,255,255,0.5)';
                ctx.fillText(row.label, cx, ry);

                // Player value
                ctx.textAlign = 'right';
                const pNum = parseFloat(row.pVal);
                const kNum = parseFloat(row.kVal);
                const canCompare = ks && !isNaN(pNum) && !isNaN(kNum);

                if (canCompare && pNum > kNum) ctx.fillStyle = '#44ff88';
                else if (canCompare && pNum < kNum) ctx.fillStyle = '#ff6666';
                else ctx.fillStyle = '#ddd';
                ctx.fillText('' + row.pVal, tableX + tableW * 0.32, ry);

                // Killer value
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
