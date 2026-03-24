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

        this.onStart = null; this.onContinue = null; this.onRestart = null;
        this.onCloseUpgrade = null; this.onUpgradeStat = null;
        this.onSave = null; this.onLoad = null;
        this.onUseInventoryItem = null;
		this.onDeleteInventoryItem = null;
        this._isPaused = false;

        this.btnStart.addEventListener('click', () => {
            if (this._isPaused) { if (this.onContinue) this.onContinue(); }
            else { if (this.onStart) this.onStart(); }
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

    hideMainMenu() { this.menuEl.style.display = 'none'; }

    showUpgradeScreen(tank) {
        if (!this.upgradeEl) return;
        this.upgradeEl.style.display = 'flex';
        this._buildUpgradeCards(tank);
    }

    hideUpgradeScreen() {
        if (this.upgradeEl) this.upgradeEl.style.display = 'none';
    }

    _buildUpgradeCards(tank) {
        this.upgradeEl.innerHTML = '';
        this.upgradeEl.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:100;overflow-y:auto;';

        const title = document.createElement('h2');
        title.textContent = 'UPGRADE';
        title.style.cssText = 'color:#fff;text-align:center;margin:16px 0 8px;font-family:"Segoe UI",Arial,sans-serif;';
        this.upgradeEl.appendChild(title);

        const spLabel = document.createElement('div');
        spLabel.style.cssText = 'color:#44ff88;text-align:center;font-size:16px;margin:8px;font-family:"Segoe UI",Arial,sans-serif;';
        spLabel.textContent = `Skill Points: ${tank.skillPoints}`;
        this.upgradeEl.appendChild(spLabel);

        // Stat upgrade cards
        const container = document.createElement('div');
        container.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:12px;padding:10px;max-width:850px;';

        const s = tank.stats;
        const upgrades = [
            { key: 'speed', label: 'Speed', value: s.speed.toFixed(2), max: CONST.MAX_SPEED, color: '#aaddff' },
            { key: 'armor', label: 'Armor', value: (s.armor * 100).toFixed(1) + '%', max: CONST.MAX_ARMOR, color: '#88bbff' },
            { key: 'hp', label: 'Max HP', value: Math.round(s.maxHp), max: '\u221e', color: '#66dd66' },
            { key: 'damage', label: 'Damage', value: Math.round(s.damage), max: '\u221e', color: '#ffaa44' },
            { key: 'fireRate', label: 'Fire Rate', value: s.fireRate.toFixed(1), max: CONST.MAX_FIRE_RATE, color: '#ff8888' },
            { key: 'critMult', label: 'Crit Multi', value: s.critMult.toFixed(1), max: CONST.MAX_CRIT_MULT, color: '#ff66aa' },
            { key: 'critChance', label: 'Crit Chance', value: (s.critChance * 100).toFixed(1) + '%', max: CONST.MAX_CRIT_CHANCE, color: '#ffaa88' },
            { key: 'regen', label: 'Regen', value: s.regen.toFixed(1), max: CONST.MAX_REGEN, color: '#88ffaa' },
        ];

        // Inventory slot upgrade
        if (tank.inventorySlots < CONST.INVENTORY_MAX_SLOTS) {
            upgrades.push({
                key: 'inventorySlot',
                label: 'Inv Slot',
                value: tank.inventorySlots + '/' + CONST.INVENTORY_MAX_SLOTS,
                max: CONST.INVENTORY_MAX_SLOTS,
                color: '#dddd44',
                cost: CONST.INVENTORY_SLOT_COST,
            });
        }

        for (const u of upgrades) {
            const cost = u.cost || 1;
            const canUp = tank.canUpgrade(u.key) && tank.skillPoints >= cost;
            const maxed = !tank.canUpgrade(u.key);
            const card = document.createElement('div');
            card.style.cssText = `padding:10px 14px;border-radius:8px;min-width:130px;text-align:center;cursor:${canUp ? 'pointer' : 'default'};border:2px solid ${maxed ? 'gold' : (canUp ? u.color : 'rgba(255,255,255,0.15)')};background:${maxed ? 'rgba(200,180,50,0.15)' : (canUp ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)')};opacity:${canUp || maxed ? '1' : '0.5'};transition:background 0.15s;font-family:"Segoe UI",Arial,sans-serif;`;
            const costText = cost > 1 ? ` (${cost} SP)` : '';
            card.innerHTML = `<div style="color:${u.color};font-weight:bold;font-size:13px">${u.label}${costText}</div><div style="color:#fff;font-size:18px;margin:4px 0">${u.value}</div><div style="color:rgba(255,255,255,0.4);font-size:11px">max: ${u.max}</div>`;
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
        this.upgradeEl.appendChild(container);

        // ========== Inventory section ==========
        if (tank.inventory.length > 0) {
            const invTitle = document.createElement('div');
            invTitle.style.cssText = 'color:#dddd44;text-align:center;font-size:15px;margin:14px 0 6px;font-family:"Segoe UI",Arial,sans-serif;font-weight:bold;';
            invTitle.textContent = `Inventory (${tank.inventory.length}/${tank.inventorySlots})`;
            this.upgradeEl.appendChild(invTitle);

            const invContainer = document.createElement('div');
            invContainer.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:10px;padding:8px;max-width:700px;';

            for (let i = 0; i < tank.inventory.length; i++) {
                const bonusType = tank.inventory[i];
                const def = BonusDefs[bonusType] || { name: bonusType, desc: '', color: '#888' };
                const slot = document.createElement('div');
                slot.style.cssText = `padding:8px 12px;border-radius:6px;min-width:120px;text-align:center;border:2px solid ${def.color};background:rgba(255,255,255,0.06);font-family:"Segoe UI",Arial,sans-serif;`;
                slot.innerHTML = `<div style="color:${def.color};font-weight:bold;font-size:12px">${def.name}</div><div style="color:rgba(255,255,255,0.5);font-size:10px;margin-top:2px">${def.desc}</div>`;

                const btnRow = document.createElement('div');
                btnRow.style.cssText = 'display:flex;gap:6px;justify-content:center;margin-top:6px;';

                const useBtn = document.createElement('button');
                useBtn.textContent = 'USE';
                useBtn.style.cssText = 'padding:3px 10px;font-size:11px;cursor:pointer;border:1px solid #44ff88;border-radius:4px;color:#44ff88;background:rgba(68,255,136,0.1);font-family:inherit;';
                useBtn.addEventListener('click', () => {
                    if (this.onUseInventoryItem) this.onUseInventoryItem(i);
                    this._buildUpgradeCards(tank);
                });

                const delBtn = document.createElement('button');
                delBtn.textContent = 'DROP';
                delBtn.style.cssText = 'padding:3px 10px;font-size:11px;cursor:pointer;border:1px solid #ff4444;border-radius:4px;color:#ff4444;background:rgba(255,68,68,0.1);font-family:inherit;';
                delBtn.addEventListener('click', () => {
                    if (this.onDeleteInventoryItem) this.onDeleteInventoryItem(i);
                    this._buildUpgradeCards(tank);
                });

                btnRow.appendChild(useBtn);
                btnRow.appendChild(delBtn);
                slot.appendChild(btnRow);
                invContainer.appendChild(slot);
            }
            this.upgradeEl.appendChild(invContainer);
        }

        // Active bonuses display
        const activeKeys = Object.keys(tank.activeBonuses);
        if (activeKeys.length > 0) {
            const actTitle = document.createElement('div');
            actTitle.style.cssText = 'color:#88aaff;text-align:center;font-size:13px;margin:10px 0 4px;font-family:"Segoe UI",Arial,sans-serif;';
            actTitle.textContent = 'Active Bonuses:';
            this.upgradeEl.appendChild(actTitle);
            const actContainer = document.createElement('div');
            actContainer.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:6px;padding:4px;max-width:700px;';
            for (const key of activeKeys) {
                const dur = tank.activeBonuses[key];
                const def = BonusDefs[key] || { name: key, color: '#888' };
                const tag = document.createElement('span');
                tag.style.cssText = `color:${def.color};font-size:11px;padding:2px 8px;border:1px solid ${def.color};border-radius:4px;font-family:"Segoe UI",Arial,sans-serif;`;
                tag.textContent = `${def.name} ${typeof dur === 'number' ? Math.ceil(dur) + 's' : ''}`;
                actContainer.appendChild(tag);
            }
            this.upgradeEl.appendChild(actContainer);
        }

        // Close button
        const closeBtn = document.createElement('button');
        closeBtn.textContent = 'CLOSE (ESC)';
        closeBtn.style.cssText = 'display:block;margin:14px auto;padding:8px 24px;font-size:14px;cursor:pointer;border:1px solid rgba(255,255,255,0.3);border-radius:6px;color:#fff;background:rgba(255,255,255,0.1);font-family:"Segoe UI",Arial,sans-serif;';
        closeBtn.addEventListener('click', () => { if (this.onCloseUpgrade) this.onCloseUpgrade(); });
        this.upgradeEl.appendChild(closeBtn);
    }

    drawHUD(ctx, playerTank) {
        if (!playerTank) return;
        const s = playerTank.stats;
        ctx.save();
        ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        const x = 16, startY = 16, lineH = 24;

        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        this._roundRectFill(ctx, x - 8, startY - 8, 250, lineH * 4 + 16, 6);

        const tlv = Utils.totalLevelValue(playerTank);
        const lines = [
            { label: 'XP', value: `${playerTank.totalSkillPointsEarned}`, color: '#4488ff' },
            { label: 'Kills', value: `${playerTank.kills}`, color: '#ff8844' },
            { label: 'Level', value: `${(tlv * 100).toFixed(1)}%`, color: '#f0c040' },
            { label: 'Skill Points', value: `${playerTank.skillPoints}`, color: playerTank.skillPoints > 0 ? '#44ff88' : '#aaa' },
        ];
        lines.forEach((line, i) => {
            const y = startY + i * lineH;
            ctx.fillStyle = '#888'; ctx.fillText(line.label + ':', x, y);
            ctx.fillStyle = line.color; ctx.fillText(line.value, x + 120, y);
        });

        // Hint
        const hasContent = playerTank.skillPoints > 0 || playerTank.inventory.length > 0;
        if (hasContent) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            this._roundRectFill(ctx, x - 8, startY + lineH * 4 + 12, 250, 24, 6);
            ctx.fillStyle = '#44ff88';
            ctx.font = '13px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Right-click \u2014 Upgrade / Inventory', x, startY + lineH * 4 + 16);
        }

        // Active bonuses bar (top-right area)
        const activeKeys = Object.keys(playerTank.activeBonuses);
        if (activeKeys.length > 0) {
            const abX = ctx.canvas.width - 220, abY = 140;
            ctx.fillStyle = 'rgba(0,0,0,0.4)';
            this._roundRectFill(ctx, abX - 8, abY - 4, 212, activeKeys.length * 18 + 8, 4);
            ctx.font = '12px "Segoe UI", Arial, sans-serif';
            ctx.textAlign = 'left';
            for (let i = 0; i < activeKeys.length; i++) {
                const key = activeKeys[i];
                const dur = playerTank.activeBonuses[key];
                const def = BonusDefs[key] || { name: key, color: '#888' };
                ctx.fillStyle = def.color;
                ctx.fillText(`${def.name}: ${typeof dur === 'number' ? Math.ceil(dur) + 's' : '\u2713'}`, abX, abY + i * 18 + 2);
            }
        }

        // Inventory count
        if (playerTank.inventory.length > 0) {
            const invX = x, invY = startY + lineH * 4 + 40;
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            this._roundRectFill(ctx, invX - 8, invY - 4, 250, 22, 6);
            ctx.fillStyle = '#dddd44';
            ctx.font = '13px "Segoe UI", Arial, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(`Inventory: ${playerTank.inventory.length}/${playerTank.inventorySlots} items`, invX, invY);
        }

        // Bottom-left stats
        const blX = 16, blY = ctx.canvas.height - 16;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        this._roundRectFill(ctx, blX - 8, blY - 62, 280, 58, 6);
        ctx.font = '14px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillStyle = '#aaddff';
        ctx.fillText('Speed: ' + playerTank.currentMoveSpeed.toFixed(1) + ' / ' + s.speed.toFixed(1), blX, blY - 58);
        const armorPct = (s.armor * 100).toFixed(1);
        ctx.fillStyle = '#88bbff';
        ctx.fillText('Armor: ' + armorPct + '%', blX, blY - 40);
        const dmg = Math.round(s.damage);
        const critInfo = s.critChance > 0 ? ' (crit: ' + (s.critChance * 100).toFixed(0) + '% \u00d7' + (1 + s.critMult).toFixed(1) + ')' : '';
        ctx.fillStyle = '#ffaa44';
        ctx.fillText('Damage: ' + dmg + critInfo, blX, blY - 22);

        // Bottom-right hints
        const brX = ctx.canvas.width - 16, brY = ctx.canvas.height - 16;
        ctx.font = '13px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'right'; ctx.textBaseline = 'top';
        const hintLineH = 18, hintPadding = 8;
        const hintBoxH = hintLineH * 3 + hintPadding * 2, hintBoxW = 230;
        const hintBoxX = brX - hintBoxW + 8, hintBoxY = brY - hintBoxH + 4;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        this._roundRectFill(ctx, hintBoxX, hintBoxY, hintBoxW, hintBoxH, 6);
        const hintX = brX;
        let hintY = hintBoxY + hintPadding;
        ctx.fillStyle = hasContent ? '#44ff88' : 'rgba(255,255,255,0.45)';
        ctx.fillText('RMB \u2014 Upgrade menu', hintX, hintY);
        hintY += hintLineH;
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillText('Shift \u2014 Speed up', hintX, hintY);
        hintY += hintLineH;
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
