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
        // xpPercent is 0..100 integer showing % of XP bar filled by this reward
        if (xpPercent <= 0) return;
        this.xpNumbers.push({
            x,
            y: y - 45, // above damage numbers
            text: '+' + xpPercent + '% XP',
            life: 1.5,
            maxLife: 1.5,
            vy: -30,
            scale: Math.min(1.5, 0.8 + xpPercent / 100), // bigger text for bigger rewards
        });
    }

    update(dt) {
        // Particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
        // Damage numbers
        for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
            const d = this.damageNumbers[i];
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.vy *= 0.97;
            d.vx *= 0.95;
            d.life -= dt;
            if (d.life <= 0) this.damageNumbers.splice(i, 1);
        }
        // XP numbers
        for (let i = this.xpNumbers.length - 1; i >= 0; i--) {
            const x = this.xpNumbers[i];
            x.y += x.vy * dt;
            x.vy *= 0.96;
            x.life -= dt;
            if (x.life <= 0) this.xpNumbers.splice(i, 1);
        }
    }

    draw(ctx, camX, camY) {
        // Particles
        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            const sx = p.x - camX, sy = p.y - camY;
            const alpha = p.life / p.maxLife;
            ctx.fillStyle = `rgba(${p.color[0]},${p.color[1]},${p.color[2]},${alpha})`;
            ctx.beginPath();
            ctx.arc(sx, sy, p.size * alpha, 0, Math.PI * 2);
            ctx.fill();
        }

        // Damage numbers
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

        // XP numbers
        for (let i = 0; i < this.xpNumbers.length; i++) {
            const x = this.xpNumbers[i];
            const sx = x.x - camX, sy = x.y - camY;
            const lifeRatio = x.life / x.maxLife;

            // Fade in quickly, fade out slowly
            let alpha;
            if (lifeRatio > 0.85) {
                alpha = (1 - lifeRatio) / 0.15; // fade in over first 15%
            } else {
                alpha = Math.min(1, lifeRatio / 0.3); // fade out over last 30%
            }

            const scale = x.scale;

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(sx, sy);
            ctx.scale(scale, scale);

            // Glow
            ctx.shadowColor = '#4488ff';
            ctx.shadowBlur = 12;

            ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            // Outline
            ctx.strokeStyle = 'rgba(0,0,40,0.8)';
            ctx.lineWidth = 3;
            ctx.strokeText(x.text, 0, 0);

            // Fill with gradient feel
            ctx.fillStyle = '#66bbff';
            ctx.fillText(x.text, 0, 0);

            // Brighter inner
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#aaddff';
            ctx.globalAlpha = alpha * 0.6;
            ctx.fillText(x.text, 0, -0.5);

            ctx.restore();
        }
    }
}
