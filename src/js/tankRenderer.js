const TankRenderer = {
    draw(ctx, tank, camX, camY, isGhost) {
        const sx = tank.x - camX, sy = tank.y - camY;
        if (sx < -80 || sx > ctx.canvas.width + 80 || sy < -80 || sy > ctx.canvas.height + 80) return;
        const tlv = Utils.totalLevelValue(tank);
        const baseColor = Utils.tankColor(tlv);
        const colorStr = Utils.rgbStr(baseColor);
        const darkColor = Utils.rgbStr([
            Math.max(0, baseColor[0] - 40), Math.max(0, baseColor[1] - 40), Math.max(0, baseColor[2] - 40)
        ]);
        const lightColor = Utils.rgbStr([
            Math.min(255, baseColor[0] + 40), Math.min(255, baseColor[1] + 40), Math.min(255, baseColor[2] + 40)
        ]);
        const alpha = isGhost ? 0.4 : 1.0;
        ctx.save();
        ctx.globalAlpha = alpha;

        // Shield glow
        if (tank.hasShield && tank.hasShield()) {
            ctx.save();
            const shieldColor = tank.hasMirror() ? 'rgba(200,100,255,0.25)' : 'rgba(80,150,255,0.2)';
            ctx.fillStyle = shieldColor;
            ctx.beginPath();
            ctx.arc(sx, sy, 32, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = tank.hasMirror() ? 'rgba(200,100,255,0.5)' : 'rgba(80,150,255,0.4)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
        }

        // --- BODY ---
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(tank.bodyAngle);
        const bw = CONST.TANK_BODY_W, bh = CONST.TANK_BODY_H;
        const armorSteps = Math.floor(Utils.clamp(tank.stats.armor / CONST.MAX_ARMOR, 0, 1) * 10);
        ctx.fillStyle = darkColor; ctx.strokeStyle = colorStr; ctx.lineWidth = 2;
        this._roundRect(ctx, -bw / 2, -bh / 2, bw, bh, 4);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(-bw / 2 - 3, -bh / 2 + 2, 5, bh - 4);
        ctx.fillRect(bw / 2 - 2, -bh / 2 + 2, 5, bh - 4);
        ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 1;
        for (let i = 0; i < 6; i++) {
            const ty = -bh / 2 + 6 + i * (bh - 12) / 5;
            ctx.beginPath(); ctx.moveTo(-bw / 2 - 3, ty); ctx.lineTo(-bw / 2 + 2, ty); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(bw / 2 - 2, ty); ctx.lineTo(bw / 2 + 3, ty); ctx.stroke();
        }
        if (armorSteps > 0) {
            ctx.strokeStyle = lightColor; ctx.lineWidth = 1;
            for (let i = 0; i < armorSteps; i++) {
                const ay = -bh / 2 + 4 + i * ((bh - 8) / 10);
                const aw = bw * 0.6 + (armorSteps - i) * 0.5;
                ctx.beginPath(); ctx.moveTo(-aw / 2, ay); ctx.lineTo(aw / 2, ay); ctx.stroke();
            }
            if (armorSteps >= 5) {
                ctx.strokeStyle = `rgba(${baseColor[0]},${baseColor[1]},${baseColor[2]},0.3)`;
                ctx.lineWidth = armorSteps >= 8 ? 3 : 2;
                this._roundRect(ctx, -bw / 2 - 2, -bh / 2 - 2, bw + 4, bh + 4, 6); ctx.stroke();
            }
            if (armorSteps >= 3) {
                ctx.fillStyle = `rgba(${baseColor[0]},${baseColor[1]},${baseColor[2]},0.2)`;
                const panelH = bh * (armorSteps / 10) * 0.6;
                ctx.fillRect(-bw / 2 - 5, -panelH / 2, 4, panelH);
                ctx.fillRect(bw / 2 + 1, -panelH / 2, 4, panelH);
            }
        }
        ctx.restore();

        // --- TURRET ---
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(tank.turretAngle);
        const barrelLen = tank.getBarrelLength();
        const barrelW = CONST.TANK_BARREL_W;
        const turretR = CONST.TANK_TURRET_R;
        const frNorm = Utils.clamp(
            (tank.stats.fireRate - CONST.MIN_FIRE_RATE) / (CONST.MAX_FIRE_RATE - CONST.MIN_FIRE_RATE), 0, 1
        );
        const barrelWidthActual = barrelW + frNorm * 3;
        ctx.fillStyle = colorStr; ctx.strokeStyle = lightColor; ctx.lineWidth = 1;
        ctx.fillRect(turretR * 0.3, -barrelWidthActual / 2, barrelLen, barrelWidthActual);
        ctx.strokeRect(turretR * 0.3, -barrelWidthActual / 2, barrelLen, barrelWidthActual);
        if (frNorm > 0.3) {
            const muzzleH = barrelWidthActual + 2 + frNorm * 3;
            const muzzleX = turretR * 0.3 + barrelLen;
            ctx.fillStyle = lightColor;
            ctx.fillRect(muzzleX, -muzzleH / 2, 3, muzzleH);
        }
        if (frNorm > 0.6) {
            const sideH = 2, sideLen = barrelLen * 0.6, offset = barrelWidthActual / 2 + 3;
            ctx.fillStyle = darkColor;
            ctx.fillRect(turretR * 0.3, -offset - sideH / 2, sideLen, sideH);
            ctx.fillRect(turretR * 0.3, offset - sideH / 2, sideLen, sideH);
        }
        ctx.beginPath();
        ctx.arc(0, 0, turretR + frNorm * 2, 0, Math.PI * 2);
        ctx.fillStyle = colorStr; ctx.fill();
        ctx.strokeStyle = lightColor; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.beginPath(); ctx.arc(-2, -2, turretR * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
        ctx.restore();

        // --- HP & XP bars ---
        if (tank.alive) {
            const barW = 40, barH = 4;
            const barY = sy - bh / 2 - 18;
            const xpBarY = barY - 7;
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(sx - barW / 2 - 1, xpBarY - 1, barW + 2, barH + 2);
            ctx.fillStyle = '#4488ff';
            ctx.fillRect(sx - barW / 2, xpBarY, barW * Utils.clamp(tank.xp, 0, 1), barH);
            const hpRatio = tank.stats.hp / tank.stats.maxHp;
            let hpColor;
            if (hpRatio > 0.5) hpColor = Utils.rgbStr(Utils.lerpColor([255, 255, 0], [0, 220, 0], (hpRatio - 0.5) * 2));
            else hpColor = Utils.rgbStr(Utils.lerpColor([220, 0, 0], [255, 255, 0], hpRatio * 2));
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(sx - barW / 2 - 1, barY - 1, barW + 2, barH + 2);
            ctx.fillStyle = hpColor;
            ctx.fillRect(sx - barW / 2, barY, barW * Utils.clamp(hpRatio, 0, 1), barH);
        }
        ctx.globalAlpha = 1;
        ctx.restore();
    },

    drawDeath(ctx, tank, camX, camY) {
        if (tank.deathTimer <= 0) return false;
        const sx = tank.x - camX, sy = tank.y - camY;
        const progress = 1 - tank.deathTimer / tank.deathDuration;
        ctx.save(); ctx.globalAlpha = 1 - progress;
        for (let i = 0; i < 3; i++) {
            const r = 10 + progress * (40 + i * 20);
            ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
            const colors = ['#ff4400', '#ff8800', '#ffcc00'];
            ctx.strokeStyle = colors[i]; ctx.lineWidth = 3 - i; ctx.stroke();
        }
        const numParticles = 8;
        for (let i = 0; i < numParticles; i++) {
            const angle = (i / numParticles) * Math.PI * 2 + progress * 0.5;
            const dist = progress * 50;
            const px = sx + Math.cos(angle) * dist, py = sy + Math.sin(angle) * dist;
            ctx.fillStyle = `rgba(255,${Math.floor(150 - progress * 150)},0,${1 - progress})`;
            ctx.beginPath(); ctx.arc(px, py, 3 * (1 - progress), 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        return tank.deathTimer > 0;
    },

    drawMine(ctx, mine, camX, camY) {
        const sx = mine.x - camX, sy = mine.y - camY;
        if (sx < -100 || sx > ctx.canvas.width + 100 || sy < -100 || sy > ctx.canvas.height + 100) return;
        ctx.save();
        ctx.fillStyle = 'rgba(255,0,0,0.3)';
        ctx.beginPath(); ctx.arc(sx, sy, mine.radius, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff4444';
        ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ff0000'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
    },

    _roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }
};
