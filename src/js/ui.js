class UIManager {
    constructor() {
        this.menuEl = document.getElementById('mainMenu');
        this.upgradeEl = document.getElementById('upgradeScreen');

        this.menuEl.innerHTML = '';

        this.btnStart = this._createBtn('START');
        this.btnLoad = this._createBtn('LOAD');
        this.btnSave = this._createBtn('SAVE');
        this.btnRestart = this._createBtn('RESTART');

        this.menuEl.appendChild(this.btnStart);
        this.menuEl.appendChild(this.btnLoad);
        this.menuEl.appendChild(this.btnSave);
        this.menuEl.appendChild(this.btnRestart);

        this.onStart = null;
        this.onContinue = null;
        this.onRestart = null;
        this.onCloseUpgrade = null;
        this.onUpgradeStat = null;
        this.onSave = null;
        this.onLoad = null;

        this._isPaused = false;

        this.btnStart.addEventListener('click', () => {
            if (this._isPaused) {
                if (this.onContinue) this.onContinue();
            } else {
                if (this.onStart) this.onStart();
            }
        });
        this.btnLoad.addEventListener('click', () => { if (this.onLoad) this.onLoad(); });
        this.btnSave.addEventListener('click', () => { if (this.onSave) this.onSave(); });
        this.btnRestart.addEventListener('click', () => { if (this.onRestart) this.onRestart(); });
    }

    _createBtn(text) {
        const btn = document.createElement('button');
        btn.textContent = text;
        btn.style.cssText = 'display:block;margin:8px auto;padding:12px 40px;font-size:18px;font-family:"Segoe UI",Arial,sans-serif;font-weight:bold;cursor:pointer;border:2px solid rgba(255,255,255,0.3);border-radius:8px;color:#fff;background:rgba(255,255,255,0.1);transition:background 0.2s;min-width:200px;';
        btn.addEventListener('mouseenter', () => { btn.style.background = 'rgba(255,255,255,0.25)'; });
        btn.addEventListener('mouseleave', () => { btn.style.background = 'rgba(255,255,255,0.1)'; });
        return btn;
    }

    showMainMenu(isPaused, hasSave) {
        this._isPaused = isPaused;
        this.menuEl.style.display = 'flex';

        if (isPaused) {
            this.btnStart.textContent = 'CONTINUE';
            this.btnStart.style.display = 'block';
            this.btnSave.style.display = 'block';
            this.btnLoad.style.display = hasSave ? 'block' : 'none';
            this.btnRestart.style.display = 'block';
        } else {
            this.btnStart.textContent = 'START';
            this.btnStart.style.display = 'block';
            this.btnSave.style.display = 'none';
            this.btnLoad.style.display = hasSave ? 'block' : 'none';
            this.btnRestart.style.display = 'none';
        }
    }

    hideMainMenu() {
        this.menuEl.style.display = 'none';
    }

    showUpgradeScreen(tank) {
        if (!this.upgradeEl) return;
        this.upgradeEl.style.display = 'flex';
        this._buildUpgradeCards(tank);
    }

    hideUpgradeScreen() {
        if (this.upgradeEl) this.upgradeEl.style.display = 'none';
    }

    _buildUpgradeCards(tank) {
        let container = this.upgradeEl.querySelector('.upgradeCards');
        if (!container) {
            container = document.createElement('div');
            container.className = 'upgradeCards';
            container.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:12px;padding:20px;max-width:800px;';

            this.upgradeEl.innerHTML = '';

            const title = document.createElement('h2');
            title.textContent = 'UPGRADE';
            title.style.cssText = 'color:#fff;text-align:center;margin:16px 0 8px;font-family:"Segoe UI",Arial,sans-serif;';

            const closeBtn = document.createElement('button');
            closeBtn.textContent = 'CLOSE (ESC)';
            closeBtn.style.cssText = 'display:block;margin:12px auto;padding:8px 24px;font-size:14px;cursor:pointer;border:1px solid rgba(255,255,255,0.3);border-radius:6px;color:#fff;background:rgba(255,255,255,0.1);font-family:"Segoe UI",Arial,sans-serif;';
            closeBtn.addEventListener('click', () => { if (this.onCloseUpgrade) this.onCloseUpgrade(); });

            const spLabel = document.createElement('div');
            spLabel.className = 'spLabel';
            spLabel.style.cssText = 'color:#44ff88;text-align:center;font-size:16px;margin:8px;font-family:"Segoe UI",Arial,sans-serif;';

            this.upgradeEl.appendChild(title);
            this.upgradeEl.appendChild(spLabel);
            this.upgradeEl.appendChild(container);
            this.upgradeEl.appendChild(closeBtn);
        } else {
            container.innerHTML = '';
        }

        const spLabel = this.upgradeEl.querySelector('.spLabel');
        if (spLabel) spLabel.textContent = `Skill Points: ${tank.skillPoints}`;

        const s = tank.stats;
        const upgrades = [
            { key: 'speed',      label: 'Speed',       value: s.speed.toFixed(2),                    max: CONST.MAX_SPEED,       color: '#aaddff' },
            { key: 'armor',      label: 'Armor',       value: (s.armor * 100).toFixed(1) + '%',      max: CONST.MAX_ARMOR,       color: '#88bbff' },
            { key: 'hp',         label: 'Max HP',      value: Math.round(s.maxHp),                   max: '\u221e',              color: '#66dd66' },
            { key: 'damage',     label: 'Damage',      value: Math.round(s.damage),                  max: '\u221e',              color: '#ffaa44' },
            { key: 'fireRate',   label: 'Fire Rate',   value: s.fireRate.toFixed(1),                 max: CONST.MAX_FIRE_RATE,   color: '#ff8888' },
            { key: 'critMult',   label: 'Crit Multi',  value: s.critMult.toFixed(1),                 max: CONST.MAX_CRIT_MULT,   color: '#ff66aa' },
            { key: 'critChance', label: 'Crit Chance',  value: (s.critChance * 100).toFixed(1) + '%', max: CONST.MAX_CRIT_CHANCE, color: '#ffaa88' },
            { key: 'regen',      label: 'Regen',       value: s.regen.toFixed(1),                    max: CONST.MAX_REGEN,       color: '#88ffaa' },
        ];

        for (const u of upgrades) {
            const card = document.createElement('div');
            const canUp = tank.canUpgrade(u.key) && tank.skillPoints > 0;
            const maxed = !tank.canUpgrade(u.key);

            card.style.cssText = `padding:10px 14px;border-radius:8px;min-width:140px;text-align:center;cursor:${canUp ? 'pointer' : 'default'};border:2px solid ${maxed ? 'gold' : (canUp ? u.color : 'rgba(255,255,255,0.15)')};background:${maxed ? 'rgba(200,180,50,0.15)' : (canUp ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)')};opacity:${canUp || maxed ? '1' : '0.5'};transition:background 0.15s;font-family:"Segoe UI",Arial,sans-serif;`;

            card.innerHTML = `<div style="color:${u.color};font-weight:bold;font-size:14px;">${u.label}</div><div style="color:#fff;font-size:20px;margin:4px 0;">${u.value}</div><div style="color:rgba(255,255,255,0.4);font-size:11px;">max: ${u.max}</div>`;

            if (canUp) {
                card.addEventListener('mouseenter', () => { card.style.background = 'rgba(255,255,255,0.18)'; });
                card.addEventListener('mouseleave', () => { card.style.background = 'rgba(255,255,255,0.08)'; });
                card.addEventListener('click', () => {
                    if (this.onUpgradeStat) this.onUpgradeStat(u.key);
                    this._buildUpgradeCards(tank);
                });
            }
            container.appendChild(card);
        }
    }

    drawHUD(ctx, playerTank) {
        if (!playerTank) return;
        const s = playerTank.stats;

        ctx.save();
        ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';

        const x = 16, startY = 16;
        const lineH = 24;

        // Top-left background panel
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        this._roundRectFill(ctx, x - 8, startY - 8, 250, lineH * 4 + 16, 6);

        const tlv = Utils.totalLevelValue(playerTank);

        const lines = [
            { label: 'XP',           value: `${playerTank.totalSkillPointsEarned}`, color: '#4488ff' },
            { label: 'Kills',        value: `${playerTank.kills}`,                  color: '#ff8844' },
            { label: 'Level',        value: `${(tlv * 100).toFixed(1)}%`,           color: '#f0c040' },
            { label: 'Skill Points', value: `${playerTank.skillPoints}`,            color: playerTank.skillPoints > 0 ? '#44ff88' : '#aaa' },
        ];

        lines.forEach((line, i) => {
            const y = startY + i * lineH;
            ctx.fillStyle = '#888';
            ctx.fillText(line.label + ':', x, y);
            ctx.fillStyle = line.color;
            ctx.fillText(line.value, x + 120, y);
        });

        // Skill points hint
        if (playerTank.skillPoints > 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            this._roundRectFill(ctx, x - 8, startY + lineH * 4 + 12, 250, 24, 6);
            ctx.fillStyle = '#44ff88';
            ctx.font = '13px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Right-click to spend skill points', x, startY + lineH * 4 + 16);
        }

        // --- Bottom-left: Speed, Armor, Damage ---
        const blX = 16;
        const blY = ctx.canvas.height - 16;

        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        this._roundRectFill(ctx, blX - 8, blY - 62, 280, 58, 6);

        ctx.font = '14px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';

        // Speed
        ctx.fillStyle = '#aaddff';
        ctx.fillText('Speed: ' + playerTank.currentMoveSpeed.toFixed(1) + ' / ' + s.speed.toFixed(1), blX, blY - 58);

        // Armor
        const armorPct = (s.armor * 100).toFixed(1);
        ctx.fillStyle = '#88bbff';
        ctx.fillText('Armor: ' + armorPct + '%', blX, blY - 40);

        // Damage + crit info
        const dmg = Math.round(s.damage);
        const critInfo = s.critChance > 0
            ? '  (crit: ' + (s.critChance * 100).toFixed(0) + '% \u00d7' + (1 + s.critMult).toFixed(1) + ')'
            : '';
        ctx.fillStyle = '#ffaa44';
        ctx.fillText('Damage: ' + dmg + critInfo, blX, blY - 22);

        // --- Bottom-right: Controls hints ---
        const brX = ctx.canvas.width - 16;
        const brY = ctx.canvas.height - 16;

        ctx.font = '13px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';

        // Background for 3 lines of hints
        const hintLineH = 18;
        const hintPadding = 8;
        const hintBoxH = hintLineH * 3 + hintPadding * 2;
        const hintBoxW = 230;
        const hintBoxX = brX - hintBoxW + 8;
        const hintBoxY = brY - hintBoxH + 4;

        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        this._roundRectFill(ctx, hintBoxX, hintBoxY, hintBoxW, hintBoxH, 6);

        const hintX = brX;
        let hintY = hintBoxY + hintPadding;

        // Line 1: RMB upgrade
        ctx.fillStyle = playerTank.skillPoints > 0 ? '#44ff88' : 'rgba(255,255,255,0.45)';
        ctx.fillText('RMB \u2014 Upgrade menu', hintX, hintY);
        hintY += hintLineH;

        // Line 2: Shift speed up
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillText('Shift \u2014 Speed up', hintX, hintY);
        hintY += hintLineH;

        // Line 3: Ctrl slow down
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillText('Ctrl \u2014 Slow down', hintX, hintY);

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
}
