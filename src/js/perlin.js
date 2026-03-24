const Perlin = (function() {
    const perm = new Uint8Array(512);
    const grad3 = [
        [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
        [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
        [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]
    ];
    let seeded = false;

    function seed(s) {
        const p = new Uint8Array(256);
        for (let i = 0; i < 256; i++) p[i] = i;
        for (let i = 255; i > 0; i--) {
            s = (s * 16807 + 0) % 2147483647;
            const j = s % (i + 1);
            const tmp = p[i]; p[i] = p[j]; p[j] = tmp;
        }
        for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
        seeded = true;
    }

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function dot3(g, x, y) { return g[0] * x + g[1] * y; }

    function noise2D(x, y) {
        if (!seeded) seed(42);
        const X = Math.floor(x) & 255;
        const Y = Math.floor(y) & 255;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);
        const u = fade(xf);
        const v = fade(yf);
        const gi00 = perm[X + perm[Y]] % 12;
        const gi01 = perm[X + perm[Y + 1]] % 12;
        const gi10 = perm[X + 1 + perm[Y]] % 12;
        const gi11 = perm[X + 1 + perm[Y + 1]] % 12;
        const n00 = dot3(grad3[gi00], xf, yf);
        const n10 = dot3(grad3[gi10], xf - 1, yf);
        const n01 = dot3(grad3[gi01], xf, yf - 1);
        const n11 = dot3(grad3[gi11], xf - 1, yf - 1);
        const nx0 = n00 + u * (n10 - n00);
        const nx1 = n01 + u * (n11 - n01);
        return nx0 + v * (nx1 - nx0);
    }

    function fbm(x, y, octaves, persistence) {
        let total = 0, frequency = 1, amplitude = 1, maxVal = 0;
        for (let i = 0; i < octaves; i++) {
            total += noise2D(x * frequency, y * frequency) * amplitude;
            maxVal += amplitude;
            amplitude *= persistence;
            frequency *= 2;
        }
        return total / maxVal;
    }

    return { seed, noise2D, fbm };
})();
