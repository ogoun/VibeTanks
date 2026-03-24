const Utils = {
    clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); },
    dist(x1, y1, x2, y2) {
        const dx = x2 - x1, dy = y2 - y1;
        return Math.sqrt(dx * dx + dy * dy);
    },
    angleBetween(x1, y1, x2, y2) { return Math.atan2(y2 - y1, x2 - x1); },
    angleDiff(a, b) {
        let d = b - a;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        return d;
    },
    randomRange(min, max) { return min + Math.random() * (max - min); },
    randomStep(max, step) {
        if (step <= 0 || max <= 0) return 0;
        const steps = Math.floor(max / step);
        return Math.floor(Math.random() * (steps + 1)) * step;
    },
    lerp(a, b, t) { return a + (b - a) * t; },
    lerpAngle(a, b, t) {
        let d = Utils.angleDiff(a, b);
        return a + d * t;
    },
    lerpColor(c1, c2, t) {
        t = Utils.clamp(t, 0, 1);
        return [
            Math.round(Utils.lerp(c1[0], c2[0], t)),
            Math.round(Utils.lerp(c1[1], c2[1], t)),
            Math.round(Utils.lerp(c1[2], c2[2], t))
        ];
    },
    rgbStr(arr) { return `rgb(${arr[0]},${arr[1]},${arr[2]})`; },
    totalLevelValue(tank) {
        const s = tank.stats;
        const terms = [
            s.armor / CONST.MAX_ARMOR,
            s.critMult / CONST.MAX_CRIT_MULT,
            s.fireRate / CONST.MAX_FIRE_RATE,
            s.speed / CONST.MAX_SPEED,
            s.critChance / CONST.MAX_CRIT_CHANCE,
            s.regen / CONST.MAX_REGEN,
        ];
        return terms.reduce((a, b) => a + b, 0) / terms.length;
    },
    tankColor(tlv) {
        const grey = [150, 150, 150];
        const purple = [160, 50, 220];
        const gold = [240, 200, 50];
        if (tlv < 0.1) return grey;
        if (tlv <= 0.5) {
            const t = (tlv - 0.1) / 0.4;
            return Utils.lerpColor(grey, purple, t);
        }
        const t = (tlv - 0.5) / 0.5;
        return Utils.lerpColor(purple, gold, t);
    },
    pointInRect(px, py, rx, ry, rw, rh, angle) {
        const cos = Math.cos(-angle), sin = Math.sin(-angle);
        const dx = px - rx, dy = py - ry;
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        return Math.abs(lx) <= rw / 2 && Math.abs(ly) <= rh / 2;
    },
    circleRectCollision(cx, cy, cr, rx, ry, rw, rh, rAngle) {
        const cos = Math.cos(-rAngle), sin = Math.sin(-rAngle);
        const dx = cx - rx, dy = cy - ry;
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        const closestX = Utils.clamp(lx, -rw / 2, rw / 2);
        const closestY = Utils.clamp(ly, -rh / 2, rh / 2);
        const ddx = lx - closestX, ddy = ly - closestY;
        return (ddx * ddx + ddy * ddy) <= cr * cr;
    }
};
