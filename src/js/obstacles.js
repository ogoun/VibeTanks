const ObsType = { WOOD: 'wood', STONE: 'stone', METAL: 'metal', CLIFF: 'cliff' };

function _obsSeedRng(seed) {
    let s = seed | 0;
    return function () {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        return (s >>> 0) / 0x7fffffff;
    };
}

class Obstacle {
    constructor(x, y, type, radius, verts, rotation, seed) {
        this.x = x;
        this.y = y;
        this.type = type;
        this.radius = radius;
        this.verts = verts;
        this.rotation = rotation;
        this.alive = true;

        if (type === ObsType.WOOD) {
            this.hp = this.maxHp = CONST.OBS_WOOD_HITS;
            this.minDmg = CONST.OBS_WOOD_MIN_DMG;
        } else if (type === ObsType.STONE) {
            this.hp = this.maxHp = CONST.OBS_STONE_HITS;
            this.minDmg = CONST.OBS_STONE_MIN_DMG;
        } else if (type === ObsType.METAL) {
            this.hp = this.maxHp = CONST.OBS_METAL_HITS;
            this.minDmg = CONST.OBS_METAL_MIN_DMG;
        } else {
            this.hp = this.maxHp = Infinity;
            this.minDmg = Infinity;
        }

        this.left = x - radius - 8;
        this.right = x + radius + 8;
        this.top = y - radius - 14;
        this.bottom = y + radius + 8;
        this.destroyTimer = 0;

        const rng = _obsSeedRng(seed);
        this.decorations = this._generateDecorations(rng);
        this._cachedCanvas = null;
        this._cachedHpState = this.hp;
        this._cacheOx = 0;
        this._cacheOy = 0;
        this._bakeCanvas();
    }

    canBeDamagedBy(bulletRawDamage) {
        if (this.type === ObsType.CLIFF) return false;
        return bulletRawDamage >= this.minDmg;
    }

    hit(bulletRawDamage) {
        if (!this.canBeDamagedBy(bulletRawDamage)) return false;
        this.hp--;
        if (this.hp <= 0) {
            this.alive = false;
            this.destroyTimer = 0.6;
            return true;
        }
        this._cachedHpState = this.hp;
        this._bakeCanvas();
        return false;
    }

    _generateDecorations(rng) {
        const d = {
            planks: [], knots: [], cracks: [], mossPatch: null,
            rivets: [], bolts: [], rustPatches: [], specular: null,
            cliffCracks: [], lichens: [], strata: [],
        };
        const r = this.radius;
        switch (this.type) {
            case ObsType.WOOD: {
                const rI = r * 0.75;
                for (let i = -3; i <= 3; i++) {
                    const y = i * rI * 0.22;
                    d.planks.push({ y, yOff1: rng() * 2, yMid: rng() * 3 - 1.5, yOff2: rng() * 2 });
                }
                for (let i = 0; i < 4; i++) {
                    d.knots.push({
                        x: (rng() - 0.5) * rI * 0.8, y: (rng() - 0.5) * rI * 0.8,
                        r: 1.5 + rng() * 2, ring: rng() > 0.5,
                    });
                }
                break;
            }
            case ObsType.STONE: {
                const nc = 3 + Math.floor(r / 10);
                for (let c = 0; c < nc; c++) {
                    const vi = Math.floor(rng() * this.verts.length);
                    const v = this.verts[vi];
                    d.cracks.push({
                        x1: v.x * 0.65, y1: v.y * 0.65,
                        x2: v.x * 0.1 + (rng() - 0.5) * 6, y2: v.y * 0.1 + (rng() - 0.5) * 6,
                    });
                }
                if (rng() < 0.6) {
                    d.mossPatch = {
                        x: (rng() - 0.5) * r * 0.5, y: (rng() - 0.3) * r * 0.5,
                        r: r * 0.22 + rng() * r * 0.12,
                    };
                }
                break;
            }
            case ObsType.METAL: {
                for (let i = 0; i < this.verts.length; i++) {
                    const v = this.verts[i];
                    d.rivets.push({ x: v.x * 0.78, y: v.y * 0.78, r: 2 + rng() });
                }
                for (let i = 0; i < 3; i++) {
                    d.bolts.push({ x: (rng() - 0.5) * r * 0.6, y: (rng() - 0.5) * r * 0.6, r: 1.5 });
                }
                for (let i = 0; i < 2; i++) {
                    d.rustPatches.push({
                        x: (rng() - 0.5) * r * 0.6, y: (rng() - 0.5) * r * 0.6,
                        r: r * 0.2 + rng() * r * 0.15,
                    });
                }
                d.specular = {
                    x1: -r * 0.4 + rng() * r * 0.2, y1: -r * 0.5 + rng() * r * 0.1,
                    x2: r * 0.3 + rng() * r * 0.1, y2: -r * 0.25 + rng() * r * 0.1,
                };
                break;
            }
            case ObsType.CLIFF: {
                const nc = 4 + Math.floor(r / 8);
                for (let c = 0; c < nc; c++) {
                    const vi = Math.floor(rng() * this.verts.length);
                    const v = this.verts[vi];
                    d.cliffCracks.push({
                        x1: v.x * 0.75, y1: v.y * 0.75,
                        x2: v.x * 0.2 + (rng() - 0.5) * 8, y2: v.y * 0.2 + (rng() - 0.5) * 8,
                        x3: (rng() - 0.5) * r * 0.4, y3: (rng() - 0.5) * r * 0.4,
                    });
                }
                for (let i = 0; i < 3; i++) {
                    d.lichens.push({
                        x: (rng() - 0.5) * r * 0.7, y: (rng() - 0.5) * r * 0.7, r: 2 + rng() * 3,
                    });
                }
                for (let i = 0; i < 3; i++) {
                    const y = (rng() - 0.5) * r * 0.8;
                    d.strata.push({ x1: -r * 0.6, y1: y + rng() * 2, x2: r * 0.6, y2: y + rng() * 2 - 1 });
                }
                break;
            }
        }
        return d;
    }

    _bakeCanvas() {
        const pad = 16;
        const size = Math.ceil(this.radius * 2 + pad * 2);
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        const ctx = c.getContext('2d');
        const cx = size / 2;
        const cy = size / 2 + 3;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.rotation);

        const verts = this.verts;
        const r = this.radius;
        const hpRatio = this.maxHp === Infinity ? 1 : (this.hp / this.maxHp);
        const dmgT = 1 - hpRatio;

        let fillColor, strokeColor, shadowAlpha;
        switch (this.type) {
            case ObsType.WOOD: {
                const base = this._lc([145, 100, 45], [90, 60, 25], dmgT);
                fillColor = base; strokeColor = [base[0] - 30, base[1] - 25, base[2] - 15]; shadowAlpha = 0.25; break;
            }
            case ObsType.STONE: {
                const base = this._lc([155, 148, 135], [110, 105, 95], dmgT);
                fillColor = base; strokeColor = [base[0] - 25, base[1] - 25, base[2] - 20]; shadowAlpha = 0.2; break;
            }
            case ObsType.METAL: {
                const base = this._lc([85, 105, 135], [55, 70, 95], dmgT);
                fillColor = base; strokeColor = [base[0] - 15, base[1] - 15, base[2] - 15]; shadowAlpha = 0.3; break;
            }
            case ObsType.CLIFF: {
                fillColor = [62, 58, 55]; strokeColor = [42, 38, 35]; shadowAlpha = 0.35; break;
            }
        }

        // Shadow
        ctx.beginPath();
        ctx.moveTo(verts[0].x + 4, verts[0].y + 5);
        for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x + 4, verts[i].y + 5);
        ctx.closePath();
        ctx.fillStyle = `rgba(0,0,0,${shadowAlpha})`;
        ctx.fill();

        // Body
        ctx.beginPath();
        ctx.moveTo(verts[0].x, verts[0].y);
        for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
        ctx.closePath();
        ctx.fillStyle = `rgb(${fillColor[0]},${fillColor[1]},${fillColor[2]})`;
        ctx.fill();
        ctx.strokeStyle = `rgb(${Math.max(0, strokeColor[0])},${Math.max(0, strokeColor[1])},${Math.max(0, strokeColor[2])})`;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Type-specific decorations
        const dec = this.decorations;
        switch (this.type) {
            case ObsType.WOOD: {
                const rI = r * 0.75;
                ctx.strokeStyle = 'rgba(80,50,15,0.35)'; ctx.lineWidth = 1;
                for (const p of dec.planks) {
                    ctx.beginPath();
                    ctx.moveTo(-rI, p.y + p.yOff1);
                    ctx.quadraticCurveTo(0, p.y + p.yMid, rI, p.y + p.yOff2);
                    ctx.stroke();
                }
                for (const k of dec.knots) {
                    ctx.fillStyle = 'rgba(70,40,10,0.5)';
                    ctx.beginPath(); ctx.arc(k.x, k.y, k.r, 0, Math.PI * 2); ctx.fill();
                    if (k.ring) {
                        ctx.strokeStyle = 'rgba(90,55,15,0.3)'; ctx.lineWidth = 0.8;
                        ctx.beginPath(); ctx.arc(k.x, k.y, k.r + 2, 0, Math.PI * 2); ctx.stroke();
                    }
                }
                ctx.beginPath();
                const hlN = Math.max(2, Math.floor(verts.length / 3));
                ctx.moveTo(verts[0].x * 0.85, verts[0].y * 0.85);
                for (let i = 1; i < hlN; i++) ctx.lineTo(verts[i].x * 0.85, verts[i].y * 0.85);
                ctx.strokeStyle = 'rgba(200,170,100,0.25)'; ctx.lineWidth = 2; ctx.stroke();
                break;
            }
            case ObsType.STONE: {
                ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 1;
                for (const cr of dec.cracks) {
                    ctx.beginPath(); ctx.moveTo(cr.x1, cr.y1); ctx.lineTo(cr.x2, cr.y2); ctx.stroke();
                }
                if (dec.mossPatch) {
                    ctx.fillStyle = 'rgba(65,100,40,0.22)';
                    ctx.beginPath(); ctx.arc(dec.mossPatch.x, dec.mossPatch.y, dec.mossPatch.r, 0, Math.PI * 2); ctx.fill();
                }
                ctx.beginPath();
                const hlN2 = Math.max(2, Math.floor(verts.length / 3));
                ctx.moveTo(verts[0].x * 0.88, verts[0].y * 0.88);
                for (let i = 1; i < hlN2; i++) ctx.lineTo(verts[i].x * 0.88, verts[i].y * 0.88);
                ctx.strokeStyle = 'rgba(220,215,200,0.18)'; ctx.lineWidth = 2; ctx.stroke();
                break;
            }
            case ObsType.METAL: {
                ctx.strokeStyle = 'rgba(50,65,85,0.4)'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.moveTo(-r * 0.6, 0); ctx.lineTo(r * 0.6, 0); ctx.stroke();
                for (const rv of dec.rivets) {
                    ctx.fillStyle = 'rgba(40,55,75,0.5)';
                    ctx.beginPath(); ctx.arc(rv.x + 0.5, rv.y + 0.5, rv.r, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = 'rgba(140,160,185,0.7)';
                    ctx.beginPath(); ctx.arc(rv.x, rv.y, rv.r, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = 'rgba(200,220,245,0.5)';
                    ctx.beginPath(); ctx.arc(rv.x - 0.5, rv.y - 0.5, rv.r * 0.4, 0, Math.PI * 2); ctx.fill();
                }
                for (const b of dec.bolts) {
                    ctx.fillStyle = 'rgba(60,75,95,0.6)';
                    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
                }
                for (const rp of dec.rustPatches) {
                    ctx.fillStyle = 'rgba(160,90,40,0.18)';
                    ctx.beginPath(); ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2); ctx.fill();
                }
                if (dec.specular) {
                    ctx.strokeStyle = 'rgba(180,210,255,0.3)'; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(dec.specular.x1, dec.specular.y1);
                    ctx.lineTo(dec.specular.x2, dec.specular.y2); ctx.stroke();
                }
                break;
            }
            case ObsType.CLIFF: {
                ctx.strokeStyle = 'rgba(80,75,68,0.4)'; ctx.lineWidth = 1.5;
                for (const s of dec.strata) {
                    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
                }
                ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
                for (const cr of dec.cliffCracks) {
                    ctx.beginPath(); ctx.moveTo(cr.x1, cr.y1); ctx.lineTo(cr.x2, cr.y2);
                    if (cr.x3 !== undefined) ctx.lineTo(cr.x3, cr.y3);
                    ctx.stroke();
                }
                ctx.fillStyle = 'rgba(0,0,0,0.1)';
                ctx.beginPath(); ctx.arc(r * 0.1, r * 0.1, r * 0.45, 0, Math.PI * 2); ctx.fill();
                for (const li of dec.lichens) {
                    ctx.fillStyle = 'rgba(140,145,60,0.2)';
                    ctx.beginPath(); ctx.arc(li.x, li.y, li.r, 0, Math.PI * 2); ctx.fill();
                }
                ctx.beginPath();
                ctx.moveTo(verts[0].x * 0.9, verts[0].y * 0.9);
                const hn = Math.max(2, Math.floor(verts.length / 4));
                for (let i = 1; i < hn; i++) ctx.lineTo(verts[i].x * 0.9, verts[i].y * 0.9);
                ctx.strokeStyle = 'rgba(130,125,115,0.15)'; ctx.lineWidth = 2; ctx.stroke();
                break;
            }
        }
        ctx.restore();

        // HP bar
        if (this.maxHp !== Infinity && this.hp < this.maxHp) {
            const barW = r * 1.5, barH = 4;
            const barX = cx - barW / 2, barY = cy - r - 12;
            ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(barX, barY, barW, barH);
            ctx.fillStyle = hpRatio > 0.5 ? '#5a5' : (hpRatio > 0.25 ? '#da4' : '#d44');
            ctx.fillRect(barX, barY, barW * hpRatio, barH);
            ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.5;
            ctx.strokeRect(barX, barY, barW, barH);
        }

        this._cachedCanvas = c;
        this._cacheOx = cx;
        this._cacheOy = cy;
    }

    _lc(c1, c2, t) {
        return [
            Math.round(c1[0] + (c2[0] - c1[0]) * t),
            Math.round(c1[1] + (c2[1] - c1[1]) * t),
            Math.round(c1[2] + (c2[2] - c1[2]) * t),
        ];
    }
}

// ============================================================
// ObstacleManager — generation, spatial hash, collision,
//                   navigation grid & A* pathfinding
// ============================================================
class ObstacleManager {
    constructor(worldW, worldH) {
        this.worldW = worldW;
        this.worldH = worldH;
        this.obstacles = [];
        this.deadObstacles = [];
        this.spatialCell = CONST.OBS_SPATIAL_CELL;
        this.spatialCols = Math.ceil(worldW / this.spatialCell);
        this.spatialRows = Math.ceil(worldH / this.spatialCell);
        this.spatial = null;

        // Navigation grid for A* pathfinding
        this.navCell = 48;                // nav-grid resolution (px per cell)
        this.navCols = 0;
        this.navRows = 0;
        this.navGrid = null;              // Uint8Array: 0 = walkable, 1 = blocked
    }

    // ---- Async world generation (unchanged core, adds nav grid at end) ----
    async generateAsync(onProgress) {
        const cell = CONST.OBS_GRID_CELL;
        const cols = Math.floor(this.worldW / cell);
        const rows = Math.floor(this.worldH / cell);
        const ns = CONST.OBS_NOISE_SCALE;
        const threshold = CONST.OBS_PLACE_THRESHOLD;
        const ox1 = 3000, oy1 = 4000;
        const ox2 = 7000, oy2 = 8000;

        const grid = new Uint8Array(cols * rows);
        const typeIdx = new Uint8Array(cols * rows);

        // Phase 1: Zone map
        if (onProgress) onProgress('Generating zones...', 0);
        await this._yieldFrame();

        const zoneSize = 12;
        const zoneCols = Math.ceil(cols / zoneSize);
        const zoneRows = Math.ceil(rows / zoneSize);
        const zoneTypes = new Uint8Array(zoneCols * zoneRows);
        const zoneRng = _obsSeedRng(42 + cols * 7 + rows * 13);
        for (let i = 0; i < zoneTypes.length; i++) zoneTypes[i] = Math.floor(zoneRng() * 4);

        // Phase 2: Noise sampling
        if (onProgress) onProgress('Sampling noise...', 5);
        await this._yieldFrame();

        const batchSize = Math.max(1, Math.floor(rows / 20));
        for (let gyStart = 0; gyStart < rows; gyStart += batchSize) {
            const gyEnd = Math.min(gyStart + batchSize, rows);
            for (let gy = gyStart; gy < gyEnd; gy++) {
                for (let gx = 0; gx < cols; gx++) {
                    const wx = gx * cell + cell / 2;
                    const wy = gy * cell + cell / 2;
                    const n1 = Perlin.fbm(wx * ns + ox1, wy * ns + oy1, 4, 0.5);
                    const n2 = Perlin.fbm(wx * ns * 1.8 + ox2, wy * ns * 1.8 + oy2, 3, 0.6);
                    const placement = (n1 + n2 * 0.6) / 1.6;
                    const idx = gy * cols + gx;
                    if (placement > threshold) grid[idx] = 1;

                    const zx = Math.floor(gx / zoneSize);
                    const zy = Math.floor(gy / zoneSize);
                    let bestType = 0, bestDist = Infinity;
                    for (let dzy = -1; dzy <= 1; dzy++) {
                        for (let dzx = -1; dzx <= 1; dzx++) {
                            const nzx = zx + dzx, nzy = zy + dzy;
                            if (nzx < 0 || nzx >= zoneCols || nzy < 0 || nzy >= zoneRows) continue;
                            const zcx = (nzx + 0.5) * zoneSize, zcy = (nzy + 0.5) * zoneSize;
                            const ddx = gx - zcx, ddy = gy - zcy;
                            const distort = Perlin.noise2D(gx * 0.08 + 999, gy * 0.08 + 777) * zoneSize * 0.4;
                            const d = Math.sqrt(ddx * ddx + ddy * ddy) + distort;
                            if (d < bestDist) { bestDist = d; bestType = zoneTypes[nzy * zoneCols + nzx]; }
                        }
                    }
                    typeIdx[idx] = bestType;
                }
            }
            const pct = 5 + Math.round((Math.min(gyStart + batchSize, rows) / rows) * 35);
            if (onProgress) onProgress('Sampling noise...', pct);
            await this._yieldFrame();
        }

        // Phase 3: Clear edges & spawn
        const edgeM = 3;
        for (let gy = 0; gy < rows; gy++)
            for (let gx = 0; gx < cols; gx++)
                if (gx < edgeM || gx >= cols - edgeM || gy < edgeM || gy >= rows - edgeM)
                    grid[gy * cols + gx] = 0;

        const ccx = Math.floor(cols / 2), ccy = Math.floor(rows / 2);
        const sc = Math.ceil(CONST.OBS_SPAWN_CLEAR / cell) + 2;
        for (let dy = -sc; dy <= sc; dy++)
            for (let dx = -sc; dx <= sc; dx++) {
                const gx2 = ccx + dx, gy2 = ccy + dy;
                if (gx2 >= 0 && gx2 < cols && gy2 >= 0 && gy2 < rows) grid[gy2 * cols + gx2] = 0;
            }

        // Phase 4: Wave passability
        if (onProgress) onProgress('Ensuring passability...', 45);
        await this._yieldFrame();
        this._ensurePassability(grid, cols, rows);

        // Phase 5: Create obstacle objects
        if (onProgress) onProgress('Building obstacles...', 60);
        await this._yieldFrame();

        const types = [ObsType.WOOD, ObsType.STONE, ObsType.METAL, ObsType.CLIFF];
        let seedCounter = 1;
        let builtCount = 0;
        const totalCells = cols * rows;
        let lastYieldAt = 0;

        for (let gy = 0; gy < rows; gy++) {
            for (let gx = 0; gx < cols; gx++) {
                const idx = gy * cols + gx;
                builtCount++;
                if (grid[idx] !== 1) continue;
                const wx = gx * cell + cell / 2;
                const wy = gy * cell + cell / 2;
                const type = types[typeIdx[idx]];
                const radius = this._radiusForType(type, seedCounter);
                const rng = _obsSeedRng(seedCounter * 7 + gx * 31 + gy * 97);
                const ofx = (rng() - 0.5) * cell * 0.3;
                const ofy = (rng() - 0.5) * cell * 0.3;
                const verts = this._makeVerts(type, radius, seedCounter);
                const rotation = this._rotationForType(type, seedCounter);
                this.obstacles.push(new Obstacle(wx + ofx, wy + ofy, type, radius, verts, rotation, seedCounter));
                seedCounter++;
            }
            if (builtCount - lastYieldAt > totalCells * 0.05) {
                lastYieldAt = builtCount;
                const pct = 60 + Math.round((builtCount / totalCells) * 25);
                if (onProgress) onProgress('Building obstacles...', pct);
                await this._yieldFrame();
            }
        }

        // Phase 6: Spatial hash
        if (onProgress) onProgress('Building spatial index...', 88);
        await this._yieldFrame();
        this._buildSpatial();

        // Phase 7: Build navigation grid for A* pathfinding
        if (onProgress) onProgress('Building nav grid...', 93);
        await this._yieldFrame();
        this._buildNavGrid();

        if (onProgress) onProgress('Done!', 100);
        await this._yieldFrame();
    }

    // ========== Navigation grid ==========

    _buildNavGrid() {
        const cs = this.navCell;
        this.navCols = Math.ceil(this.worldW / cs);
        this.navRows = Math.ceil(this.worldH / cs);
        const total = this.navCols * this.navRows;
        this.navGrid = new Uint8Array(total);  // 0 = walkable

        // For each nav cell, check if a tank-sized circle can stand at the center
        const tankRadius = 22;  // slightly larger than tank collision radius (20)
        for (let r = 0; r < this.navRows; r++) {
            for (let c = 0; c < this.navCols; c++) {
                const wx = (c + 0.5) * cs;
                const wy = (r + 0.5) * cs;
                if (!this.isPositionClear(wx, wy, tankRadius)) {
                    this.navGrid[r * this.navCols + c] = 1;
                }
            }
        }
    }

    // Rebuild nav grid when an obstacle is destroyed (local update)
    _updateNavGridAround(obs) {
        if (!this.navGrid) return;
        const cs = this.navCell;
        const tankRadius = 22;
        const pad = obs.radius + tankRadius + cs;
        const c0 = Math.max(0, Math.floor((obs.x - pad) / cs));
        const c1 = Math.min(this.navCols - 1, Math.floor((obs.x + pad) / cs));
        const r0 = Math.max(0, Math.floor((obs.y - pad) / cs));
        const r1 = Math.min(this.navRows - 1, Math.floor((obs.y + pad) / cs));
        for (let r = r0; r <= r1; r++) {
            for (let c = c0; c <= c1; c++) {
                const wx = (c + 0.5) * cs;
                const wy = (r + 0.5) * cs;
                this.navGrid[r * this.navCols + c] = this.isPositionClear(wx, wy, tankRadius) ? 0 : 1;
            }
        }
    }

    // A* pathfinding on the nav grid. Returns array of {x,y} world coords, or null.
    // maxNodes caps the search to avoid frame spikes.
    findPath(sx, sy, tx, ty, maxNodes) {
        if (!this.navGrid) return null;
        maxNodes = maxNodes || 600;

        const cs = this.navCell;
        const cols = this.navCols, rows = this.navRows;

        const sc = Math.floor(sx / cs), sr = Math.floor(sy / cs);
        const tc = Math.floor(tx / cs), tr = Math.floor(ty / cs);

        // Clamp to grid
        const sc2 = Utils.clamp(sc, 0, cols - 1), sr2 = Utils.clamp(sr, 0, rows - 1);
        const tc2 = Utils.clamp(tc, 0, cols - 1), tr2 = Utils.clamp(tr, 0, rows - 1);

        // If start or end is blocked, try to snap to nearest walkable
        const startIdx = sr2 * cols + sc2;
        const endIdx   = tr2 * cols + tc2;

        if (this.navGrid[startIdx] === 1 || this.navGrid[endIdx] === 1) return null;
        if (sc2 === tc2 && sr2 === tr2) return [{ x: tx, y: ty }];

        // A* with binary heap (simple array-based open set)
        const DIAG = 1.414;
        const gScore = new Float32Array(cols * rows).fill(Infinity);
        const parent = new Int32Array(cols * rows).fill(-1);
        const closed = new Uint8Array(cols * rows);

        // Simple binary min-heap for open set
        const heapArr = [];  // elements: { idx, f }
        const inOpen = new Uint8Array(cols * rows);

        function heapPush(idx, f) {
            heapArr.push({ idx, f });
            let i = heapArr.length - 1;
            while (i > 0) {
                const pi = (i - 1) >> 1;
                if (heapArr[pi].f <= heapArr[i].f) break;
                const tmp = heapArr[pi]; heapArr[pi] = heapArr[i]; heapArr[i] = tmp;
                i = pi;
            }
        }
        function heapPop() {
            const top = heapArr[0];
            const last = heapArr.pop();
            if (heapArr.length > 0) {
                heapArr[0] = last;
                let i = 0;
                while (true) {
                    let s = i;
                    const l = 2 * i + 1, r = 2 * i + 2;
                    if (l < heapArr.length && heapArr[l].f < heapArr[s].f) s = l;
                    if (r < heapArr.length && heapArr[r].f < heapArr[s].f) s = r;
                    if (s === i) break;
                    const tmp = heapArr[s]; heapArr[s] = heapArr[i]; heapArr[i] = tmp;
                    i = s;
                }
            }
            return top;
        }

        // Heuristic: octile distance
        function h(idx) {
            const c = idx % cols, r = (idx - c) / cols;
            const dc = Math.abs(c - tc2), dr = Math.abs(r - tr2);
            return (dc + dr) + (DIAG - 2) * Math.min(dc, dr);
        }

        gScore[startIdx] = 0;
        heapPush(startIdx, h(startIdx));
        inOpen[startIdx] = 1;

        // 8-directional neighbors
        const dirs = [
            { dc: 1, dr: 0, cost: 1 }, { dc: -1, dr: 0, cost: 1 },
            { dc: 0, dr: 1, cost: 1 }, { dc: 0, dr: -1, cost: 1 },
            { dc: 1, dr: 1, cost: DIAG }, { dc: 1, dr: -1, cost: DIAG },
            { dc: -1, dr: 1, cost: DIAG }, { dc: -1, dr: -1, cost: DIAG },
        ];

        let visited = 0;
        while (heapArr.length > 0 && visited < maxNodes) {
            const cur = heapPop();
            const ci = cur.idx;
            if (closed[ci]) continue;
            closed[ci] = 1;
            visited++;

            if (ci === endIdx) {
                // Reconstruct path
                const path = [];
                let pi = ci;
                while (pi !== startIdx) {
                    const pc = pi % cols, pr = (pi - pc) / cols;
                    path.push({ x: (pc + 0.5) * cs, y: (pr + 0.5) * cs });
                    pi = parent[pi];
                    if (pi < 0) break;
                }
                path.reverse();
                // Smooth: add actual target as last point
                if (path.length > 0) path[path.length - 1] = { x: tx, y: ty };
                else path.push({ x: tx, y: ty });
                return this._smoothPath(path);
            }

            const cc = ci % cols, cr2 = (ci - cc) / cols;
            for (let d = 0; d < 8; d++) {
                const nc = cc + dirs[d].dc, nr = cr2 + dirs[d].dr;
                if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
                const ni = nr * cols + nc;
                if (closed[ni] || this.navGrid[ni] === 1) continue;

                // For diagonal moves, make sure both adjacent cardinals are walkable
                if (dirs[d].cost > 1) {
                    if (this.navGrid[cr2 * cols + nc] === 1 || this.navGrid[nr * cols + cc] === 1) continue;
                }

                const ng = gScore[ci] + dirs[d].cost;
                if (ng < gScore[ni]) {
                    gScore[ni] = ng;
                    parent[ni] = ci;
                    heapPush(ni, ng + h(ni));
                    inOpen[ni] = 1;
                }
            }
        }
        return null;  // no path found within budget
    }

    // Simple path smoothing: skip waypoints that have direct line-of-sight
    _smoothPath(path) {
        if (!path || path.length <= 2) return path;
        const result = [path[0]];
        let i = 0;
        while (i < path.length - 1) {
            // Look as far ahead as possible with clear line of sight
            let farthest = i + 1;
            for (let j = i + 2; j < path.length; j++) {
                if (this._lineOfSight(path[i].x, path[i].y, path[j].x, path[j].y)) {
                    farthest = j;
                } else {
                    break;
                }
            }
            result.push(path[farthest]);
            i = farthest;
        }
        return result;
    }

    // Check if a straight line between two points is clear of obstacles (nav grid)
    _lineOfSight(x1, y1, x2, y2) {
        const cs = this.navCell;
        const dx = x2 - x1, dy = y2 - y1;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const steps = Math.ceil(dist / (cs * 0.5));
        if (steps === 0) return true;
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const x = x1 + dx * t, y = y1 + dy * t;
            const c = Math.floor(x / cs), r = Math.floor(y / cs);
            if (c < 0 || c >= this.navCols || r < 0 || r >= this.navRows) continue;
            if (this.navGrid[r * this.navCols + c] === 1) return false;
        }
        return true;
    }

    // Check direct walkability between two world positions (for NPC to decide if path is needed)
    hasDirectPath(x1, y1, x2, y2) {
        return this._lineOfSight(x1, y1, x2, y2);
    }

    // ---- Existing methods (unchanged) ----

    _yieldFrame() { return new Promise(resolve => requestAnimationFrame(resolve)); }

    _ensurePassability(grid, cols, rows) {
        const total = cols * rows;
        const pw = CONST.OBS_PASSAGE_WIDTH;
        let changed = true;
        let iterations = 0;
        while (changed && iterations < 25) {
            changed = false; iterations++;
            const visited = new Uint8Array(total);
            const queue = [];
            const cIdx = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
            visited[cIdx] = 1; queue.push(cIdx);
            let head = 0;
            while (head < queue.length) {
                const idx = queue[head++];
                const gx = idx % cols, gy = (idx - gx) / cols;
                const nb = [
                    gy > 0 ? idx - cols : -1, gy < rows - 1 ? idx + cols : -1,
                    gx > 0 ? idx - 1 : -1, gx < cols - 1 ? idx + 1 : -1,
                ];
                for (let i = 0; i < 4; i++) {
                    const ni = nb[i];
                    if (ni >= 0 && !visited[ni] && grid[ni] === 0) { visited[ni] = 1; queue.push(ni); }
                }
            }
            const unreachable = [];
            for (let i = 0; i < total; i++) if (grid[i] === 0 && !visited[i]) unreachable.push(i);
            if (unreachable.length === 0) break;

            const clustered = new Uint8Array(total);
            for (const start of unreachable) {
                if (clustered[start]) continue;
                const cq = [start]; clustered[start] = 1; let ch = 0;
                while (ch < cq.length) {
                    const ci = cq[ch++];
                    const cgx = ci % cols, cgy = (ci - cgx) / cols;
                    const cn = [
                        cgy > 0 ? ci - cols : -1, cgy < rows - 1 ? ci + cols : -1,
                        cgx > 0 ? ci - 1 : -1, cgx < cols - 1 ? ci + 1 : -1,
                    ];
                    for (let i = 0; i < 4; i++)
                        if (cn[i] >= 0 && !clustered[cn[i]] && grid[cn[i]] === 0 && !visited[cn[i]]) {
                            clustered[cn[i]] = 1; cq.push(cn[i]);
                        }
                }
                const parentArr = new Int32Array(total).fill(-1);
                const bq = [start]; parentArr[start] = start;
                let found = -1, bh = 0;
                while (bh < bq.length) {
                    const bi = bq[bh++];
                    if (visited[bi] && bi !== start) { found = bi; break; }
                    const bgx = bi % cols, bgy = (bi - bgx) / cols;
                    const bn = [
                        bgy > 0 ? bi - cols : -1, bgy < rows - 1 ? bi + cols : -1,
                        bgx > 0 ? bi - 1 : -1, bgx < cols - 1 ? bi + 1 : -1,
                    ];
                    for (let i = 0; i < 4; i++)
                        if (bn[i] >= 0 && parentArr[bn[i]] === -1) { parentArr[bn[i]] = bi; bq.push(bn[i]); }
                }
                if (found >= 0) {
                    let cur = found;
                    while (cur !== start && cur >= 0) {
                        if (grid[cur] === 1) {
                            grid[cur] = 0; changed = true;
                            const cgx = cur % cols, cgy = (cur - cgx) / cols;
                            for (let dy = -(pw - 1); dy <= (pw - 1); dy++)
                                for (let dx = -(pw - 1); dx <= (pw - 1); dx++) {
                                    const nx = cgx + dx, ny = cgy + dy;
                                    if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) grid[ny * cols + nx] = 0;
                                }
                        }
                        cur = parentArr[cur];
                    }
                }
            }
        }
    }

    _radiusForType(type, seed) {
        const rng = _obsSeedRng(seed * 13 + 7);
        switch (type) {
            case ObsType.WOOD:  return CONST.OBS_WOOD_R  + rng() * 8;
            case ObsType.STONE: return CONST.OBS_STONE_R + rng() * 8;
            case ObsType.METAL: return CONST.OBS_METAL_R + rng() * 6;
            case ObsType.CLIFF: return CONST.OBS_CLIFF_R + rng() * 12;
        }
        return 20;
    }

    _rotationForType(type, seed) {
        const rng = _obsSeedRng(seed * 53 + 3);
        switch (type) {
            case ObsType.WOOD:  return Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.15;
            case ObsType.METAL: return Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.08;
            case ObsType.STONE: return rng() * Math.PI * 2;
            case ObsType.CLIFF: return rng() * Math.PI * 2;
        }
        return 0;
    }

    _makeVerts(type, radius, seed) {
        const rng = _obsSeedRng(seed * 37 + 11);
        let n, irregularity;
        switch (type) {
            case ObsType.WOOD:  n = 4 + Math.floor(rng() * 2); irregularity = 0.15; break;
            case ObsType.STONE: n = 7 + Math.floor(rng() * 4); irregularity = 0.25; break;
            case ObsType.METAL: n = 4; irregularity = 0.10; break;
            case ObsType.CLIFF: n = 8 + Math.floor(rng() * 6); irregularity = 0.35; break;
            default: n = 6; irregularity = 0.2;
        }
        const verts = [];
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const r = radius * (1 - irregularity + rng() * irregularity * 2);
            verts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
        }
        return verts;
    }

    _buildSpatial() {
        const n = this.spatialCols * this.spatialRows;
        this.spatial = new Array(n);
        for (let i = 0; i < n; i++) this.spatial[i] = [];
        for (const obs of this.obstacles)
            if (obs.alive) this._spatialInsert(obs);
    }

    _spatialInsert(obs) {
        const cs = this.spatialCell;
        const c0 = Math.max(0, Math.floor(obs.left / cs));
        const c1 = Math.min(this.spatialCols - 1, Math.floor(obs.right / cs));
        const r0 = Math.max(0, Math.floor(obs.top / cs));
        const r1 = Math.min(this.spatialRows - 1, Math.floor(obs.bottom / cs));
        for (let r = r0; r <= r1; r++)
            for (let c = c0; c <= c1; c++)
                this.spatial[r * this.spatialCols + c].push(obs);
    }

    _spatialRemove(obs) {
        const cs = this.spatialCell;
        const c0 = Math.max(0, Math.floor(obs.left / cs));
        const c1 = Math.min(this.spatialCols - 1, Math.floor(obs.right / cs));
        const r0 = Math.max(0, Math.floor(obs.top / cs));
        const r1 = Math.min(this.spatialRows - 1, Math.floor(obs.bottom / cs));
        for (let r = r0; r <= r1; r++)
            for (let c = c0; c <= c1; c++) {
                const cell = this.spatial[r * this.spatialCols + c];
                const idx = cell.indexOf(obs);
                if (idx >= 0) cell.splice(idx, 1);
            }
    }

    _getNearby(x, y, radius) {
        if (!this.spatial) return [];
        const cs = this.spatialCell;
        const c0 = Math.max(0, Math.floor((x - radius) / cs));
        const c1 = Math.min(this.spatialCols - 1, Math.floor((x + radius) / cs));
        const r0 = Math.max(0, Math.floor((y - radius) / cs));
        const r1 = Math.min(this.spatialRows - 1, Math.floor((y + radius) / cs));
        const result = [];
        const seen = new Set();
        for (let r = r0; r <= r1; r++)
            for (let c = c0; c <= c1; c++) {
                const cell = this.spatial[r * this.spatialCols + c];
                if (!cell) continue;
                for (let i = 0; i < cell.length; i++)
                    if (!seen.has(cell[i])) { seen.add(cell[i]); result.push(cell[i]); }
            }
        return result;
    }

    collideCircle(cx, cy, cr) {
        const nearby = this._getNearby(cx, cy, cr + 50);
        let px = cx, py = cy;
        for (const obs of nearby) {
            if (!obs.alive) continue;
            const dx = px - obs.x, dy = py - obs.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const minSep = cr + obs.radius * 0.82;
            if (dist < minSep && dist > 0.01) {
                const push = minSep - dist;
                px += (dx / dist) * push;
                py += (dy / dist) * push;
            }
        }
        return { x: px, y: py };
    }

    collideBullet(bx, by, br) {
        const nearby = this._getNearby(bx, by, br + 50);
        for (const obs of nearby) {
            if (!obs.alive) continue;
            const dx = bx - obs.x, dy = by - obs.y;
            if (dx * dx + dy * dy < (br + obs.radius * 0.78) * (br + obs.radius * 0.78)) return obs;
        }
        return null;
    }

    isPositionClear(x, y, clearRadius) {
        const nearby = this._getNearby(x, y, clearRadius + 50);
        for (const obs of nearby) {
            if (!obs.alive) continue;
            const dx = x - obs.x, dy = y - obs.y;
            if (dx * dx + dy * dy < (clearRadius + obs.radius) * (clearRadius + obs.radius)) return false;
        }
        return true;
    }

    destroyObstacle(obs) {
        obs.alive = false;
        obs.destroyTimer = 0.6;
        this.deadObstacles.push(obs);
        this._spatialRemove(obs);
        // Update nav grid locally so paths through destroyed obstacles become available
        this._updateNavGridAround(obs);
    }

    update(dt) {
        for (let i = this.deadObstacles.length - 1; i >= 0; i--) {
            this.deadObstacles[i].destroyTimer -= dt;
            if (this.deadObstacles[i].destroyTimer <= 0) this.deadObstacles.splice(i, 1);
        }
    }

    draw(ctx, camX, camY, viewW, viewH) {
        const pad = 60;
        const l = camX - pad, r = camX + viewW + pad;
        const t = camY - pad, b = camY + viewH + pad;
        for (let i = 0; i < this.obstacles.length; i++) {
            const obs = this.obstacles[i];
            if (!obs.alive) continue;
            if (obs.right < l || obs.left > r || obs.bottom < t || obs.top > b) continue;
            ctx.drawImage(obs._cachedCanvas, obs.x - camX - obs._cacheOx, obs.y - camY - obs._cacheOy);
        }
        for (let i = 0; i < this.deadObstacles.length; i++)
            this._drawDestruction(ctx, this.deadObstacles[i], camX, camY);
    }

    _drawDestruction(ctx, obs, camX, camY) {
        const sx = obs.x - camX, sy = obs.y - camY;
        const t = obs.destroyTimer / 0.6;
        const alpha = t;
        const spread = (1 - t) * obs.radius * 2.5;
        ctx.save();
        ctx.globalAlpha = alpha;
        let debrisColors;
        switch (obs.type) {
            case ObsType.WOOD:  debrisColors = ['rgba(145,100,45,','rgba(120,80,30,','rgba(90,60,20,'];  break;
            case ObsType.STONE: debrisColors = ['rgba(155,148,135,','rgba(130,125,115,','rgba(110,105,95,']; break;
            case ObsType.METAL: debrisColors = ['rgba(85,105,135,','rgba(140,160,185,','rgba(55,70,95,'];   break;
            default:            debrisColors = ['rgba(62,58,55,','rgba(85,80,72,','rgba(42,38,35,'];        break;
        }
        const verts = obs.verts;
        for (let i = 0; i < verts.length; i++) {
            const a = (i / verts.length) * Math.PI * 2;
            const fx = sx + verts[i].x + Math.cos(a) * spread;
            const fy = sy + verts[i].y + Math.sin(a) * spread;
            const fs = obs.radius * 0.22 * t;
            ctx.fillStyle = debrisColors[i % debrisColors.length] + alpha + ')';
            ctx.beginPath(); ctx.arc(fx, fy, fs, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = `rgba(180,170,150,${alpha * 0.25})`;
        ctx.beginPath(); ctx.arc(sx, sy, obs.radius + spread * 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    drawMinimap(ctx, mmX, mmY, mmW, mmH, worldW, worldH) {
        const scaleX = mmW / worldW, scaleY = mmH / worldH;
        const step = Math.max(1, Math.floor(this.obstacles.length / 500));
        for (let i = 0; i < this.obstacles.length; i += step) {
            const obs = this.obstacles[i];
            if (!obs.alive) continue;
            switch (obs.type) {
                case ObsType.WOOD:  ctx.fillStyle = 'rgba(145,100,45,0.5)';   break;
                case ObsType.STONE: ctx.fillStyle = 'rgba(155,148,135,0.55)';  break;
                case ObsType.METAL: ctx.fillStyle = 'rgba(85,105,150,0.6)';    break;
                case ObsType.CLIFF: ctx.fillStyle = 'rgba(40,38,35,0.7)';      break;
            }
            const ox = mmX + obs.x * scaleX, oy = mmY + obs.y * scaleY;
            const or2 = Math.max(1, obs.radius * scaleX);
            ctx.fillRect(ox - or2 / 2, oy - or2 / 2, or2, or2);
        }
    }
}
