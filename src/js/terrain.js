class Terrain {
    constructor(worldW, worldH) {
        this.worldW = worldW;
        this.worldH = worldH;
        this.chunkSize = CONST.TERRAIN_CHUNK_SIZE;
        this.chunksX = Math.ceil(worldW / this.chunkSize);
        this.chunksY = Math.ceil(worldH / this.chunkSize);
        this.cache = new Map();
        this.seed = Math.floor(Math.random() * 999999);
        Perlin.seed(this.seed);
    }

    _sampleTerrain(wx, wy) {
        const s1 = CONST.TERRAIN_NOISE_SCALE;
        const oct = CONST.TERRAIN_NOISE_OCTAVES;
        const per = CONST.TERRAIN_NOISE_PERSISTENCE;
        const elevation = Perlin.fbm(wx * s1, wy * s1, oct, per);
        const moisture = Perlin.fbm(wx * s1 * 0.7 + 300, wy * s1 * 0.7 + 700, 3, 0.5);
        const detail = Perlin.fbm(wx * s1 * 4 + 1000, wy * s1 * 4 + 2000, 2, 0.5);
        const rocky = Perlin.fbm(wx * s1 * 1.5 + 500, wy * s1 * 1.5 - 500, 3, 0.6);
        return { elevation, moisture, detail, rocky };
    }

    _colorFromLayers(elev, moist, detail, rocky) {
        let r, g, b;
        if (elev < -0.3) {
            r = 38 + detail * 8; g = 32 + detail * 6; b = 22 + detail * 4;
        } else if (elev < -0.05) {
            const t = (elev + 0.3) / 0.25;
            r = Utils.lerp(38, 52, t) + detail * 8;
            g = Utils.lerp(32, 58, t) + detail * 10;
            b = Utils.lerp(22, 30, t) + detail * 5;
        } else if (elev < 0.15) {
            const t = (elev + 0.05) / 0.2;
            r = Utils.lerp(52, 62, t) + detail * 6;
            g = Utils.lerp(58, 72, t) + detail * 12;
            b = Utils.lerp(30, 35, t) + detail * 4;
        } else if (elev < 0.4) {
            const t = (elev - 0.15) / 0.25;
            r = Utils.lerp(62, 85, t) + detail * 8;
            g = Utils.lerp(72, 78, t) + detail * 8;
            b = Utils.lerp(35, 45, t) + detail * 5;
        } else {
            const t = Math.min(1, (elev - 0.4) / 0.4);
            r = Utils.lerp(85, 95, t) + detail * 6;
            g = Utils.lerp(78, 85, t) + detail * 6;
            b = Utils.lerp(45, 55, t) + detail * 5;
        }

        if (moist > 0.1) {
            const mf = Math.min(1, (moist - 0.1) / 0.6) * 0.35;
            g += mf * 25; r -= mf * 12; b -= mf * 5;
        }
        if (moist < -0.2) {
            const df = Math.min(1, (-0.2 - moist) / 0.5) * 0.3;
            r += df * 20; g += df * 10; b -= df * 8;
        }
        if (rocky > 0.3) {
            const rf = Math.min(1, (rocky - 0.3) / 0.4) * 0.4;
            const grey = (r + g + b) / 3;
            r = Utils.lerp(r, grey + 10, rf);
            g = Utils.lerp(g, grey + 5, rf);
            b = Utils.lerp(b, grey, rf);
        }

        return [
            Math.max(0, Math.min(255, Math.round(r))),
            Math.max(0, Math.min(255, Math.round(g))),
            Math.max(0, Math.min(255, Math.round(b)))
        ];
    }

    _generateChunk(cx, cy) {
        const size = this.chunkSize;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const imgData = ctx.createImageData(size, size);
        const data = imgData.data;
        const baseX = cx * size, baseY = cy * size;

        const step = 2;
        const gridW = Math.ceil(size / step) + 1;
        const gridH = Math.ceil(size / step) + 1;
        const colorGrid = new Array(gridW * gridH);

        for (let gy = 0; gy < gridH; gy++) {
            for (let gx = 0; gx < gridW; gx++) {
                const wx = baseX + gx * step;
                const wy = baseY + gy * step;
                const s = this._sampleTerrain(wx, wy);
                colorGrid[gy * gridW + gx] = this._colorFromLayers(s.elevation, s.moisture, s.detail, s.rocky);
            }
        }

        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const gx = px / step, gy = py / step;
                const gx0 = Math.floor(gx), gy0 = Math.floor(gy);
                const gx1 = Math.min(gx0 + 1, gridW - 1);
                const gy1 = Math.min(gy0 + 1, gridH - 1);
                const fx = gx - gx0, fy = gy - gy0;
                const c00 = colorGrid[gy0 * gridW + gx0];
                const c10 = colorGrid[gy0 * gridW + gx1];
                const c01 = colorGrid[gy1 * gridW + gx0];
                const c11 = colorGrid[gy1 * gridW + gx1];
                const idx = (py * size + px) * 4;
                for (let ch = 0; ch < 3; ch++) {
                    const top = c00[ch] + (c10[ch] - c00[ch]) * fx;
                    const bot = c01[ch] + (c11[ch] - c01[ch]) * fx;
                    data[idx + ch] = Math.round(top + (bot - top) * fy);
                }
                data[idx + 3] = 255;
            }
        }

        ctx.putImageData(imgData, 0, 0);

        ctx.strokeStyle = 'rgba(0,0,0,0.06)';
        ctx.lineWidth = 1;
        const gs = CONST.GRID_SIZE;
        const gridOffX = baseX % gs, gridOffY = baseY % gs;
        ctx.beginPath();
        for (let x = -gridOffX; x < size; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, size); }
        for (let y = -gridOffY; y < size; y += gs) { ctx.moveTo(0, y); ctx.lineTo(size, y); }
        ctx.stroke();

        return canvas;
    }

    _getChunk(cx, cy) {
        const key = cx + ',' + cy;
        if (!this.cache.has(key)) this.cache.set(key, this._generateChunk(cx, cy));
        return this.cache.get(key);
    }

    draw(ctx, camX, camY, viewW, viewH) {
        const size = this.chunkSize;
        const startCX = Math.max(0, Math.floor(camX / size));
        const startCY = Math.max(0, Math.floor(camY / size));
        const endCX = Math.min(this.chunksX - 1, Math.floor((camX + viewW) / size));
        const endCY = Math.min(this.chunksY - 1, Math.floor((camY + viewH) / size));
        for (let cy = startCY; cy <= endCY; cy++)
            for (let cx = startCX; cx <= endCX; cx++) {
                const chunk = this._getChunk(cx, cy);
                ctx.drawImage(chunk, cx * size - camX, cy * size - camY);
            }
    }

    cleanup(camX, camY, viewW, viewH) {
        const size = this.chunkSize;
        const margin = 3;
        const minCX = Math.floor(camX / size) - margin;
        const maxCX = Math.floor((camX + viewW) / size) + margin;
        const minCY = Math.floor(camY / size) - margin;
        const maxCY = Math.floor((camY + viewH) / size) + margin;
        for (const [key] of this.cache) {
            const parts = key.split(',');
            const cx = parseInt(parts[0]), cy = parseInt(parts[1]);
            if (cx < minCX || cx > maxCX || cy < minCY || cy > maxCY) this.cache.delete(key);
        }
    }
}
