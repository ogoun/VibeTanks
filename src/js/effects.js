class EffectsManager {
    constructor() {
        this.particles = [];
        this.damageNumbers = [];
        this.xpNumbers = [];
    }

    addHitEffect(x, y, isCrit) {
        const count = isCrit ? 12 : 6;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Utils.randomRange(30, 80) * (isCrit ? 1.5 : 1);
            this.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: Utils.randomRange(0.2, 0.5),
                maxLife: 0.5,
                size: isCrit ? Utils.randomRange(2, 4) : Utils.randomRange(1, 3),
                color: isCrit ? [255, 50, 50] : [255, 200, 50],
            });
        }
    }

    addDamageNumber(x, y, damage, isCrit) {
        this.damageNumbers.push({
            x, y,
            text: Math.round(damage).toString(),
            life: 1.0,
            maxLife: 1.0,
            isCrit,
            vy: -40,
            vx: Utils.randomRange(-15, 15),
        });
    }

    addXPNumber(x, y, xpPercent) {
        if (xpPercent <= 0) return;
        this.xpNumbers.push({
            x, y: y - 45,
            text: '+' + xpPercent + '% XP',
            life: 1.5,
            maxLife: 1.5,
            vy: -30,
            scale: Math.min(1.5, 0.8 + xpPercent / 100),
        });
    }

    update(dt) {
        // Swap-remove pattern: O(1) removal instead of O(n) splice
        const p = this.particles;
        for (let i = p.length - 1; i >= 0; i--) {
            const pt = p[i];
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.life -= dt;
            if (pt.life <= 0) {
                p[i] = p[p.length - 1];
                p.pop();
            }
        }

        const d = this.damageNumbers;
        for (let i = d.length - 1; i >= 0; i--) {
            const dn = d[i];
            dn.x += dn.vx * dt;
            dn.y += dn.vy * dt;
            dn.vy *= 0.97;
            dn.vx *= 0.95;
            dn.life -= dt;
            if (dn.life <= 0) {
                d[i] = d[d.length - 1];
                d.pop();
            }
        }

        const x = this.xpNumbers;
        for (let i = x.length - 1; i >= 0; i--) {
            const xn = x[i];
            xn.y += xn.vy * dt;
            xn.vy *= 0.96;
            xn.life -= dt;
            if (xn.life <= 0) {
                x[i] = x[x.length - 1];
                x.pop();
            }
        }
    }

    draw(ctx, camX, camY) {
        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            const sx = p.x - camX, sy = p.y - camY;
            const alpha = p.life / p.maxLife;
            ctx.fillStyle = `rgba(${p.color[0]},${p.color[1]},${p.color[2]},${alpha})`;
            ctx.beginPath();
            ctx.arc(sx, sy, p.size * alpha, 0, Math.PI * 2);
            ctx.fill();
        }

        for (let i = 0; i < this.damageNumbers.length; i++) {
            const d = this.damageNumbers[i];
            const sx = d.x - camX, sy = d.y - camY;
            const alpha = d.life / d.maxLife;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.font = d.isCrit ? 'bold 18px Arial' : '14px Arial';
            ctx.fillStyle = d.isCrit ? '#ff3333' : '#ffcc00';
            ctx.strokeStyle = 'rgba(0,0,0,0.7)';
            ctx.lineWidth = 2;
            ctx.textAlign = 'center';
            ctx.strokeText(d.text, sx, sy);
            ctx.fillText(d.text, sx, sy);
            ctx.restore();
        }

        for (let i = 0; i < this.xpNumbers.length; i++) {
            const x = this.xpNumbers[i];
            const sx = x.x - camX, sy = x.y - camY;
            const lifeRatio = x.life / x.maxLife;
            let alpha;
            if (lifeRatio > 0.85) alpha = (1 - lifeRatio) / 0.15;
            else alpha = Math.min(1, lifeRatio / 0.3);
            const scale = x.scale;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(sx, sy);
            ctx.scale(scale, scale);
            ctx.shadowColor = '#4488ff';
            ctx.shadowBlur = 12;
            ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.strokeStyle = 'rgba(0,0,40,0.8)';
            ctx.lineWidth = 3;
            ctx.strokeText(x.text, 0, 0);
            ctx.fillStyle = '#66bbff';
            ctx.fillText(x.text, 0, 0);
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#aaddff';
            ctx.globalAlpha = alpha * 0.6;
            ctx.fillText(x.text, 0, -0.5);
            ctx.restore();
        }
    }
}
