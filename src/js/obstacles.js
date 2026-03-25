const ObsType = { CLIFF: 'cliff', TREE: 'tree', BOX_WOOD: 'box_wood', BOX_IRON: 'box_iron', BOX_PLAT: 'box_plat' };

function _obsSeedRng(seed) {
    let s = seed | 0;
    return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >>> 0) / 0x7fffffff; };
}

class Obstacle {
    constructor(x, y, type, radius, verts, rotation, seed) {
        this.x = x; this.y = y;
        this.type = type;
        this.radius = radius;
        this.verts = verts;
        this.rotation = rotation;
        this.alive = true;

        if (type === ObsType.CLIFF) {
            this.hp = this.maxHp = Infinity;
            this.minDmg = Infinity;
        } else if (type === ObsType.TREE) {
            this.hp = this.maxHp = CONST.TREE_HP;
            this.minDmg = CONST.TREE_MIN_DMG;
        } else if (type === ObsType.BOX_WOOD) {
            this.hp = this.maxHp = CONST.BOX_WOOD_HP;
            this.minDmg = CONST.BOX_WOOD_MIN_DMG;
        } else if (type === ObsType.BOX_IRON) {
            this.hp = this.maxHp = CONST.BOX_IRON_HP;
            this.minDmg = CONST.BOX_IRON_MIN_DMG;
        } else if (type === ObsType.BOX_PLAT) {
            this.hp = this.maxHp = CONST.BOX_PLAT_HP;
            this.minDmg = CONST.BOX_PLAT_MIN_DMG;
        }

        this.left = x - radius - 8;
        this.right = x + radius + 8;
        this.top = y - radius - 14;
        this.bottom = y + radius + 8;
        this.destroyTimer = 0;
        this.bonusType = null;

        this._seed = seed || 1;
        this._cachedCanvas = null;
        this._cachedHpState = this.hp;
        this._cacheOx = 0;
        this._cacheOy = 0;
        // Cliff bake is deferred to RockFormation; non-cliffs bake immediately
        this.formationId = -1; // -1 = not part of any formation
        if (type !== ObsType.CLIFF) {
            this._bakeCanvas();
        }
    }

    canBeDamagedBy(bulletRawDamage) {
        if (this.type === ObsType.CLIFF) return false;
        return bulletRawDamage >= this.minDmg;
    }

    hit(bulletRawDamage) {
        if (!this.canBeDamagedBy(bulletRawDamage)) return false;
        this.hp -= bulletRawDamage;
        if (this.hp <= 0) {
            this.hp = 0;
            this.alive = false;
            this.destroyTimer = 0.6;
            return true;
        }
        if (Math.abs(this.hp - this._cachedHpState) > this.maxHp * 0.05) {
            this._cachedHpState = this.hp;
            this._bakeCanvas();
        }
        return false;
    }

    _bakeCanvas() {
        const pad = 16;
        const size = Math.ceil(this.radius * 2 + pad * 2);
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        const ctx = c.getContext('2d');
        const cx = size / 2;
        const cy = size / 2 + 3;
        const r = this.radius;
        const hpRatio = this.maxHp === Infinity ? 1 : Math.max(0, this.hp / this.maxHp);
        const dmgT = 1 - hpRatio;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.rotation);

        switch (this.type) {
            case ObsType.CLIFF:  this._drawCliff(ctx, r); break;
            case ObsType.TREE:   this._drawTree(ctx, r, dmgT); break;
            case ObsType.BOX_WOOD: this._drawBox(ctx, r, dmgT, [180, 140, 70], [130, 95, 40], '#aa8833'); break;
            case ObsType.BOX_IRON: this._drawBox(ctx, r, dmgT, [140, 155, 175], [90, 105, 130], '#8899aa'); break;
            case ObsType.BOX_PLAT: this._drawBox(ctx, r, dmgT, [210, 210, 225], [170, 170, 195], '#ccccdd'); break;
        }

        ctx.restore();

        // HP bar
        if (this.maxHp !== Infinity && this.hp < this.maxHp) {
            const barW = r * 1.5, barH = 4;
            const barX = cx - barW / 2, barY = cy - r - 12;
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(barX, barY, barW, barH);
            ctx.fillStyle = hpRatio > 0.5 ? '#5a5' : (hpRatio > 0.25 ? '#da4' : '#d44');
            ctx.fillRect(barX, barY, barW * hpRatio, barH);
            ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.5;
            ctx.strokeRect(barX, barY, barW, barH);
        }

        this._cachedCanvas = c;
        this._cacheOx = cx;
        this._cacheOy = cy;
    }

    _drawCliff(ctx, r) {
        const verts = this.verts;
        const rng = _obsSeedRng(this._seed);
        // Shadow
        ctx.beginPath();
        ctx.moveTo(verts[0].x + 4, verts[0].y + 5);
        for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x + 4, verts[i].y + 5);
        ctx.closePath();
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
        // Body
        ctx.beginPath();
        ctx.moveTo(verts[0].x, verts[0].y);
        for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
        ctx.closePath();
        ctx.fillStyle = 'rgb(62,58,55)'; ctx.fill();
        ctx.strokeStyle = 'rgb(42,38,35)'; ctx.lineWidth = 2; ctx.stroke();
        // Cracks
        ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5;
        const nc = 4 + Math.floor(r / 8);
        for (let c = 0; c < nc; c++) {
            const vi = Math.floor(rng() * verts.length);
            const v = verts[vi];
            ctx.beginPath();
            ctx.moveTo(v.x * 0.75, v.y * 0.75);
            ctx.lineTo(v.x * 0.2 + (rng() - 0.5) * 8, v.y * 0.2 + (rng() - 0.5) * 8);
            ctx.stroke();
        }
        // Strata
        ctx.strokeStyle = 'rgba(80,75,68,0.4)'; ctx.lineWidth = 1.5;
        for (let i = 0; i < 3; i++) {
            const y = (rng() - 0.5) * r * 0.8;
            ctx.beginPath();
            ctx.moveTo(-r * 0.6, y + rng() * 2);
            ctx.lineTo(r * 0.6, y + rng() * 2 - 1);
            ctx.stroke();
        }
        // Lichens
        for (let i = 0; i < 3; i++) {
            ctx.fillStyle = 'rgba(140,145,60,0.2)';
            ctx.beginPath();
            ctx.arc((rng() - 0.5) * r * 0.7, (rng() - 0.5) * r * 0.7, 2 + rng() * 3, 0, Math.PI * 2);
            ctx.fill();
        }
        // Inner shadow
        ctx.fillStyle = 'rgba(0,0,0,0.1)';
        ctx.beginPath(); ctx.arc(r * 0.1, r * 0.1, r * 0.45, 0, Math.PI * 2); ctx.fill();
        // Highlight
        const hn = Math.max(2, Math.floor(verts.length / 4));
        ctx.beginPath();
        ctx.moveTo(verts[0].x * 0.9, verts[0].y * 0.9);
        for (let i = 1; i < hn; i++) ctx.lineTo(verts[i].x * 0.9, verts[i].y * 0.9);
        ctx.strokeStyle = 'rgba(130,125,115,0.15)'; ctx.lineWidth = 2; ctx.stroke();
    }

    _drawTree(ctx, r, dmgT) {
        const trunkW = r * 0.4, trunkH = r * 0.7;
        const bark = this._lc([100, 70, 35], [60, 40, 20], dmgT);
        ctx.fillStyle = `rgb(${bark[0]},${bark[1]},${bark[2]})`;
        ctx.fillRect(-trunkW / 2, -trunkH / 4, trunkW, trunkH);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.beginPath(); ctx.ellipse(0, r * 0.35, r * 0.7, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
        const canopyR = r * 0.95;
        const green = this._lc([35, 125, 35], [25, 70, 20], dmgT);
        ctx.fillStyle = `rgb(${green[0]},${green[1]},${green[2]})`;
        ctx.beginPath(); ctx.arc(0, -r * 0.15, canopyR, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(${Math.max(0, green[0] - 20)},${Math.max(0, green[1] - 20)},${Math.max(0, green[2] - 10)},0.5)`;
        ctx.lineWidth = 1.5; ctx.stroke();
        const light = this._lc([55, 155, 45], [35, 95, 30], dmgT);
        ctx.fillStyle = `rgba(${light[0]},${light[1]},${light[2]},0.35)`;
        ctx.beginPath(); ctx.arc(-canopyR * 0.25, -r * 0.35, canopyR * 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.beginPath(); ctx.arc(canopyR * 0.2, r * 0.05, canopyR * 0.55, 0, Math.PI * 2); ctx.fill();
    }

    _drawBox(ctx, r, dmgT, baseCol, darkCol, accentColor) {
        const fill = this._lc(baseCol, darkCol, dmgT);
        const stroke = [Math.max(0, fill[0] - 30), Math.max(0, fill[1] - 30), Math.max(0, fill[2] - 30)];
        const s = r * 1.7;
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(-s / 2 + 3, -s / 2 + 4, s, s);
        ctx.fillStyle = `rgb(${fill[0]},${fill[1]},${fill[2]})`;
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.strokeStyle = `rgb(${stroke[0]},${stroke[1]},${stroke[2]})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(-s / 2, -s / 2, s, s);
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-s / 2, 0); ctx.lineTo(s / 2, 0);
        ctx.moveTo(0, -s / 2); ctx.lineTo(0, s / 2);
        ctx.stroke();
        ctx.fillStyle = accentColor;
        const offset = s / 2 - 4;
        for (let dx = -1; dx <= 1; dx += 2)
            for (let dy = -1; dy <= 1; dy += 2) {
                ctx.beginPath();
                ctx.arc(dx * offset, dy * offset, 2, 0, Math.PI * 2);
                ctx.fill();
            }
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.font = `bold ${Math.round(s * 0.45)}px Arial`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, 1);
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
// RockFormation — visual-only merged rendering of cliff clusters
// Collision stays on individual Obstacle circles (unchanged).
// ============================================================
class RockFormation {
    constructor(cliffs, seed) {
        this.cliffs = cliffs;  // array of Obstacle refs (type CLIFF)
        this.seed = seed;

        // Compute world-space bounding box
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const c of cliffs) {
            const r = c.radius;
            if (c.x - r < minX) minX = c.x - r;
            if (c.y - r < minY) minY = c.y - r;
            if (c.x + r > maxX) maxX = c.x + r;
            if (c.y + r > maxY) maxY = c.y + r;
        }
        const pad = 20; // extra padding for shadow + outline
        this.worldLeft = minX - pad;
        this.worldTop  = minY - pad;
        this.worldRight  = maxX + pad;
        this.worldBottom = maxY + pad;
        this.canvasW = Math.ceil(this.worldRight - this.worldLeft);
        this.canvasH = Math.ceil(this.worldBottom - this.worldTop);
        this._cachedCanvas = null;
        this._bake();
    }

    _bake() {
        const w = this.canvasW, h = this.canvasH;
        if (w <= 0 || h <= 0 || w > 4096 || h > 4096) return;

        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        const rng = _obsSeedRng(this.seed * 37 + 11);

        // Helper: convert world coords to local canvas coords
        const lx = (wx) => wx - this.worldLeft;
        const ly = (wy) => wy - this.worldTop;

        // --- Layer 1: Drop shadow ---
        ctx.fillStyle = 'rgba(0,0,0,0.30)';
        ctx.beginPath();
        for (const cliff of this.cliffs) {
            ctx.moveTo(lx(cliff.x) + cliff.radius + 5, ly(cliff.y) + 6);
            ctx.arc(lx(cliff.x) + 5, ly(cliff.y) + 6, cliff.radius, 0, Math.PI * 2);
        }
        ctx.fill();

        // --- Layer 2: Base rock body (union of circles) ---
        // Draw all circles as a single filled region
        ctx.fillStyle = 'rgb(62,58,55)';
        ctx.beginPath();
        for (const cliff of this.cliffs) {
            ctx.moveTo(lx(cliff.x) + cliff.radius, ly(cliff.y));
            ctx.arc(lx(cliff.x), ly(cliff.y), cliff.radius, 0, Math.PI * 2);
        }
        ctx.fill();

        // --- Layer 3: Outline only the outer boundary ---
        // Use 'destination-over' trick: draw outline for each circle, then
        // mask out interior overlaps by re-filling the body
        ctx.save();
        ctx.strokeStyle = 'rgb(42,38,35)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (const cliff of this.cliffs) {
            ctx.moveTo(lx(cliff.x) + cliff.radius, ly(cliff.y));
            ctx.arc(lx(cliff.x), ly(cliff.y), cliff.radius, 0, Math.PI * 2);
        }
        ctx.stroke();
        // Re-fill the interior to hide internal outlines (strokes between overlapping circles)
        ctx.fillStyle = 'rgb(62,58,55)';
        ctx.beginPath();
        for (const cliff of this.cliffs) {
            ctx.moveTo(lx(cliff.x) + cliff.radius - 1.5, ly(cliff.y));
            ctx.arc(lx(cliff.x), ly(cliff.y), cliff.radius - 1.5, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();

        // --- Layer 4: Clip to formation shape for texture details ---
        ctx.save();
        ctx.beginPath();
        for (const cliff of this.cliffs) {
            ctx.moveTo(lx(cliff.x) + cliff.radius, ly(cliff.y));
            ctx.arc(lx(cliff.x), ly(cliff.y), cliff.radius, 0, Math.PI * 2);
        }
        ctx.clip();

        // Inner shadow gradient per cliff
        for (const cliff of this.cliffs) {
            const cx = lx(cliff.x), cy = ly(cliff.y), r = cliff.radius;
            ctx.fillStyle = 'rgba(0,0,0,0.08)';
            ctx.beginPath();
            ctx.arc(cx + r * 0.15, cy + r * 0.15, r * 0.6, 0, Math.PI * 2);
            ctx.fill();
        }

        // Cracks across the whole formation
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1.5;
        const numCracks = Math.min(this.cliffs.length * 4, 30);
        for (let i = 0; i < numCracks; i++) {
            const cliff = this.cliffs[Math.floor(rng() * this.cliffs.length)];
            const cx = lx(cliff.x), cy = ly(cliff.y), r = cliff.radius;
            const angle = rng() * Math.PI * 2;
            const startR = r * (0.3 + rng() * 0.5);
            const endR = r * (0.0 + rng() * 0.3);
            const endAngle = angle + (rng() - 0.5) * 1.2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(angle) * startR, cy + Math.sin(angle) * startR);
            ctx.lineTo(cx + Math.cos(endAngle) * endR, cy + Math.sin(endAngle) * endR);
            ctx.stroke();
        }

        // Strata lines crossing the formation
        ctx.strokeStyle = 'rgba(80,75,68,0.35)';
        ctx.lineWidth = 1.5;
        const numStrata = 3 + Math.floor(rng() * 4);
        for (let i = 0; i < numStrata; i++) {
            const y = this.worldTop + (rng() * h);
            const yLocal = y - this.worldTop;
            ctx.beginPath();
            ctx.moveTo(0, yLocal + (rng() - 0.5) * 4);
            ctx.lineTo(w, yLocal + (rng() - 0.5) * 4);
            ctx.stroke();
        }

        // Lichens
        const numLichen = Math.min(this.cliffs.length * 2, 15);
        for (let i = 0; i < numLichen; i++) {
            const cliff = this.cliffs[Math.floor(rng() * this.cliffs.length)];
            const cx = lx(cliff.x), cy = ly(cliff.y), r = cliff.radius;
            ctx.fillStyle = `rgba(${120 + Math.floor(rng() * 30)},${130 + Math.floor(rng() * 30)},${50 + Math.floor(rng() * 20)},${0.12 + rng() * 0.12})`;
            ctx.beginPath();
            ctx.arc(cx + (rng() - 0.5) * r, cy + (rng() - 0.5) * r, 2 + rng() * 4, 0, Math.PI * 2);
            ctx.fill();
        }

        // Top-left highlight per cliff
        for (const cliff of this.cliffs) {
            const cx = lx(cliff.x), cy = ly(cliff.y), r = cliff.radius;
            ctx.fillStyle = 'rgba(130,125,115,0.08)';
            ctx.beginPath();
            ctx.arc(cx - r * 0.2, cy - r * 0.25, r * 0.5, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore(); // remove clip

        this._cachedCanvas = c;
    }

    draw(ctx, camX, camY, viewW, viewH) {
        if (!this._cachedCanvas) return;
        const screenL = this.worldLeft - camX;
        const screenT = this.worldTop - camY;
        const screenR = this.worldRight - camX;
        const screenB = this.worldBottom - camY;
        if (screenR < 0 || screenL > viewW || screenB < 0 || screenT > viewH) return;
        ctx.drawImage(this._cachedCanvas, screenL, screenT);
    }

    // For minimap: draw a simplified version
    drawMini(ctx, scale, camX, camY) {
        for (const cliff of this.cliffs) {
            ctx.beginPath();
            ctx.arc(cliff.x * scale, cliff.y * scale, Math.max(1, cliff.radius * scale), 0, Math.PI * 2);
            ctx.fill();
        }
    }
}


// ============================================================
// ObstacleManager
// ============================================================
class ObstacleManager {
    constructor(worldW, worldH) {
        this.worldW = worldW;
        this.worldH = worldH;
        this.obstacles = [];
        this.deadObstacles = [];
        this.formations = [];  // RockFormation array
        this.spatialCell = CONST.OBS_SPATIAL_CELL;
        this.spatialCols = Math.ceil(worldW / this.spatialCell);
        this.spatialRows = Math.ceil(worldH / this.spatialCell);
        this.spatial = null;
        // Nav grid
        this.navCell = 48;
        this.navCols = 0;
        this.navRows = 0;
        this.navGrid = null;
        // Tree growth
        this.treeGrowTimer = CONST.TREE_GROW_INTERVAL;
        // Box spawning
        this.boxSpawnTimer = 0;
    }

    // ========== Async world generation ==========
    async generateAsync(onProgress) {
        const cell = CONST.OBS_GRID_CELL;
        const cols = Math.floor(this.worldW / cell);
        const rows = Math.floor(this.worldH / cell);
        const ns = CONST.OBS_NOISE_SCALE;
        const threshold = CONST.OBS_PLACE_THRESHOLD;
        const ox1 = 3000, oy1 = 4000, ox2 = 7000, oy2 = 8000;
        const grid = new Uint8Array(cols * rows);

        if (onProgress) onProgress('Generating zones...', 0);
        await this._yieldFrame();

        // Phase 1: Noise sampling — place rocks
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
                    if (placement > threshold) grid[gy * cols + gx] = 1;
                }
            }
            const pct = 5 + Math.round((Math.min(gyStart + batchSize, rows) / rows) * 30);
            if (onProgress) onProgress('Sampling noise...', pct);
            await this._yieldFrame();
        }

        // Phase 2: Clear edges & spawn area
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
                if (gx2 >= 0 && gx2 < cols && gy2 >= 0 && gy2 < rows)
                    grid[gy2 * cols + gx2] = 0;
            }

        // Phase 3: Passability
        if (onProgress) onProgress('Ensuring passability...', 40);
        await this._yieldFrame();
        this._ensurePassability(grid, cols, rows);

        // Phase 4: Build cliff obstacles
        if (onProgress) onProgress('Building rocks...', 55);
        await this._yieldFrame();

        let seedCounter = 1;
        let builtCount = 0;
        const totalCells = cols * rows;
        let lastYieldAt = 0;

        // We need to track which grid cells have cliffs for formation grouping
        const cliffGrid = new Int32Array(cols * rows).fill(-1); // maps grid cell -> obstacle index

        for (let gy = 0; gy < rows; gy++) {
            for (let gx = 0; gx < cols; gx++) {
                const idx = gy * cols + gx;
                builtCount++;
                if (grid[idx] !== 1) continue;

                const wx = gx * cell + cell / 2;
                const wy = gy * cell + cell / 2;
                const rng = _obsSeedRng(seedCounter * 7 + gx * 31 + gy * 97);
                const ofx = (rng() - 0.5) * cell * 0.3;
                const ofy = (rng() - 0.5) * cell * 0.3;
                const radius = CONST.OBS_CLIFF_R + _obsSeedRng(seedCounter * 13 + 7)() * 12;
                const verts = this._makeCliffVerts(radius, seedCounter);
                const rotation = _obsSeedRng(seedCounter * 53 + 3)() * Math.PI * 2;

                const obsIdx = this.obstacles.length;
                this.obstacles.push(new Obstacle(
                    wx + ofx, wy + ofy, ObsType.CLIFF, radius, verts, rotation, seedCounter
                ));
                cliffGrid[idx] = obsIdx;
                seedCounter++;
            }
            if (builtCount - lastYieldAt > totalCells * 0.05) {
                lastYieldAt = builtCount;
                const pct = 55 + Math.round((builtCount / totalCells) * 15);
                if (onProgress) onProgress('Building rocks...', pct);
                await this._yieldFrame();
            }
        }

        // Phase 4b: Group cliffs into formations using flood-fill on grid
        if (onProgress) onProgress('Merging rock formations...', 72);
        await this._yieldFrame();

        const visited = new Uint8Array(cols * rows);
        let formationSeed = 1;

        for (let gy = 0; gy < rows; gy++) {
            for (let gx = 0; gx < cols; gx++) {
                const idx = gy * cols + gx;
                if (visited[idx] || cliffGrid[idx] < 0) continue;

                // Flood-fill to find connected cliff cluster (8-connected)
                const cluster = [];
                const queue = [idx];
                visited[idx] = 1;
                while (queue.length > 0) {
                    const ci = queue.pop();
                    cluster.push(cliffGrid[ci]);
                    const cx = ci % cols, cy2 = (ci - cx) / cols;
                    for (let ddy = -1; ddy <= 1; ddy++) {
                        for (let ddx = -1; ddx <= 1; ddx++) {
                            if (ddx === 0 && ddy === 0) continue;
                            const nx = cx + ddx, ny = cy2 + ddy;
                            if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
                            const ni = ny * cols + nx;
                            if (!visited[ni] && cliffGrid[ni] >= 0) {
                                visited[ni] = 1;
                                queue.push(ni);
                            }
                        }
                    }
                }

                if (cluster.length >= 2) {
                    // Merge into a formation
                    const cliffObs = cluster.map(i => this.obstacles[i]);
                    const fid = this.formations.length;
                    for (const obs of cliffObs) obs.formationId = fid;
                    this.formations.push(new RockFormation(cliffObs, formationSeed));
                    formationSeed++;
                } else {
                    // Lone cliff: bake its own canvas
                    this.obstacles[cluster[0]]._bakeCanvas();
                }
            }
        }

        // Phase 5: Spawn initial trees
        if (onProgress) onProgress('Planting trees...', 78);
        await this._yieldFrame();

        this._buildSpatial();
        const initialTrees = Math.min(CONST.TREE_MAX_COUNT, Math.floor(this.obstacles.length * 0.25));
        for (let i = 0; i < initialTrees; i++) {
            this._spawnTreeInternal();
        }

        if (onProgress) onProgress('Building spatial index...', 88);
        await this._yieldFrame();
        this._buildSpatial();

        // Phase 6: Nav grid
        if (onProgress) onProgress('Building nav grid...', 94);
        await this._yieldFrame();
        this._buildNavGrid();

        if (onProgress) onProgress('Done!', 100);
        await this._yieldFrame();
    }

    _makeCliffVerts(radius, seed) {
        const rng = _obsSeedRng(seed * 37 + 11);
        const n = 8 + Math.floor(rng() * 6);
        const irregularity = 0.35;
        const verts = [];
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const r = radius * (1 - irregularity + rng() * irregularity * 2);
            verts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
        }
        return verts;
    }

    _spawnTreeInternal() {
        const margin = 80;
        for (let attempt = 0; attempt < 30; attempt++) {
            const x = Utils.randomRange(margin, this.worldW - margin);
            const y = Utils.randomRange(margin, this.worldH - margin);
            if (this.isPositionClear(x, y, CONST.TREE_R + 8)) {
                const r = CONST.TREE_R + Math.random() * 6;
                const obs = new Obstacle(x, y, ObsType.TREE, r, [], 0, Math.floor(Math.random() * 99999));
                this.obstacles.push(obs);
                return obs;
            }
        }
        return null;
    }

    growTrees(dt, camX, camY, viewW, viewH) {
        this.treeGrowTimer -= dt;
        if (this.treeGrowTimer > 0) return;
        this.treeGrowTimer = CONST.TREE_GROW_INTERVAL;
        if (this.getTreeCount() >= CONST.TREE_MAX_COUNT) return;
        const margin = 80;
        for (let attempt = 0; attempt < 20; attempt++) {
            const x = Utils.randomRange(margin, this.worldW - margin);
            const y = Utils.randomRange(margin, this.worldH - margin);
            if (x > camX - 100 && x < camX + viewW + 100 && y > camY - 100 && y < camY + viewH + 100) continue;
            if (this.isPositionClear(x, y, CONST.TREE_R + 8)) {
                const r = CONST.TREE_R + Math.random() * 6;
                const obs = new Obstacle(x, y, ObsType.TREE, r, [], 0, Math.floor(Math.random() * 99999));
                this.obstacles.push(obs);
                if (this.spatial) this._spatialInsert(obs);
                if (this.navGrid) this._updateNavGridAround(obs);
                return;
            }
        }
    }

    spawnBox(type, tanks) {
        const margin = 100;
        let r;
        if (type === ObsType.BOX_WOOD) r = CONST.BOX_WOOD_R;
        else if (type === ObsType.BOX_IRON) r = CONST.BOX_IRON_R;
        else r = CONST.BOX_PLAT_R;

        for (let attempt = 0; attempt < 50; attempt++) {
            const x = Utils.randomRange(margin, this.worldW - margin);
            const y = Utils.randomRange(margin, this.worldH - margin);
            if (!this.isPositionClear(x, y, r + 8)) continue;
            let tankNearby = false;
            if (tanks) {
                for (let i = 0; i < tanks.length; i++) {
                    if (tanks[i].alive && Utils.dist(x, y, tanks[i].x, tanks[i].y) < 60) {
                        tankNearby = true; break;
                    }
                }
            }
            if (tankNearby) continue;
            let bonusList;
            if (type === ObsType.BOX_WOOD) bonusList = WOOD_BONUSES;
            else if (type === ObsType.BOX_IRON) bonusList = IRON_BONUSES;
            else bonusList = PLAT_BONUSES;
            const bonusType = bonusList[Math.floor(Math.random() * bonusList.length)];
            const obs = new Obstacle(x, y, type, r, [], 0, Math.floor(Math.random() * 99999));
            obs.bonusType = bonusType;
            this.obstacles.push(obs);
            if (this.spatial) this._spatialInsert(obs);
            if (this.navGrid) this._updateNavGridAround(obs);
            return obs;
        }
        return null;
    }

    getBoxCounts() {
        let wood = 0, iron = 0, plat = 0;
        for (let i = 0; i < this.obstacles.length; i++) {
            const o = this.obstacles[i];
            if (!o.alive) continue;
            if (o.type === ObsType.BOX_WOOD) wood++;
            else if (o.type === ObsType.BOX_IRON) iron++;
            else if (o.type === ObsType.BOX_PLAT) plat++;
        }
        return { wood, iron, plat };
    }

    getTreeCount() {
        let count = 0;
        for (let i = 0; i < this.obstacles.length; i++)
            if (this.obstacles[i].alive && this.obstacles[i].type === ObsType.TREE) count++;
        return count;
    }

    // ========== Draw ==========
    draw(ctx, camX, camY, viewW, viewH) {
        // 1. Draw rock formations (merged cliff clusters)
        for (let i = 0; i < this.formations.length; i++) {
            this.formations[i].draw(ctx, camX, camY, viewW, viewH);
        }

        // 2. Draw individual obstacles (lone cliffs, trees, boxes)
        for (let i = 0; i < this.obstacles.length; i++) {
            const obs = this.obstacles[i];
            if (!obs.alive) continue;
            // Skip cliffs that are part of a formation (already drawn above)
            if (obs.type === ObsType.CLIFF && obs.formationId >= 0) continue;
            if (!obs._cachedCanvas) continue;

            const sx = obs.x - obs._cacheOx - camX;
            const sy = obs.y - obs._cacheOy - camY;
            // Frustum cull
            if (sx + obs._cachedCanvas.width < 0 || sx > viewW ||
                sy + obs._cachedCanvas.height < 0 || sy > viewH) continue;
            ctx.drawImage(obs._cachedCanvas, sx, sy);
        }

        // 3. Draw dead obstacle fade-outs
        for (let i = 0; i < this.deadObstacles.length; i++) {
            const obs = this.deadObstacles[i];
            if (!obs._cachedCanvas) continue;
            const alpha = Math.max(0, obs.destroyTimer / 0.6);
            if (alpha <= 0) continue;
            ctx.save();
            ctx.globalAlpha = alpha;
            const sx = obs.x - obs._cacheOx - camX;
            const sy = obs.y - obs._cacheOy - camY;
            ctx.drawImage(obs._cachedCanvas, sx, sy);
            ctx.restore();
        }
    }

    // Called every frame to update dead obstacle timers
    update(dt) {
        for (let i = this.deadObstacles.length - 1; i >= 0; i--) {
            this.deadObstacles[i].destroyTimer -= dt;
            if (this.deadObstacles[i].destroyTimer <= 0) {
                this.deadObstacles[i] = this.deadObstacles[this.deadObstacles.length - 1];
                this.deadObstacles.pop();
            }
        }
    }

    destroyObstacle(obs) {
        obs.alive = false;
        obs.destroyTimer = 0.6;
        this.deadObstacles.push(obs);
        if (this.spatial) this._spatialRemove(obs);
        if (this.navGrid) this._updateNavGridAround(obs);
    }

    // ========== Navigation grid ==========
    _buildNavGrid() {
        const cs = this.navCell;
        this.navCols = Math.ceil(this.worldW / cs);
        this.navRows = Math.ceil(this.worldH / cs);
        const total = this.navCols * this.navRows;
        this.navGrid = new Uint8Array(total);
        const tankRadius = 22;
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

    // A* pathfinding
    findPath(sx, sy, tx, ty, maxNodes) {
        if (!this.navGrid) return null;
        maxNodes = maxNodes || 600;
        const cs = this.navCell;
        const cols = this.navCols, rows = this.navRows;
        const sc2 = Utils.clamp(Math.floor(sx / cs), 0, cols - 1);
        const sr2 = Utils.clamp(Math.floor(sy / cs), 0, rows - 1);
        const tc2 = Utils.clamp(Math.floor(tx / cs), 0, cols - 1);
        const tr2 = Utils.clamp(Math.floor(ty / cs), 0, rows - 1);
        const startIdx = sr2 * cols + sc2;
        const endIdx = tr2 * cols + tc2;
        if (this.navGrid[startIdx] === 1 || this.navGrid[endIdx] === 1) return null;
        if (sc2 === tc2 && sr2 === tr2) return [{ x: tx, y: ty }];

        const DIAG = 1.414;
        const gScore = new Float32Array(cols * rows).fill(Infinity);
        const parent = new Int32Array(cols * rows).fill(-1);
        const closed = new Uint8Array(cols * rows);
        const heapArr = [];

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
        function h(idx) {
            const c = idx % cols, r = (idx - c) / cols;
            const dc = Math.abs(c - tc2), dr = Math.abs(r - tr2);
            return (dc + dr) + (DIAG - 2) * Math.min(dc, dr);
        }

        gScore[startIdx] = 0;
        heapPush(startIdx, h(startIdx));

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
                const path = [];
                let pi = ci;
                while (pi !== startIdx) {
                    const pc = pi % cols, pr = (pi - pc) / cols;
                    path.push({ x: (pc + 0.5) * cs, y: (pr + 0.5) * cs });
                    pi = parent[pi];
                    if (pi < 0) break;
                }
                path.reverse();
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
                if (dirs[d].cost > 1) {
                    if (this.navGrid[cr2 * cols + nc] === 1 || this.navGrid[nr * cols + cc] === 1) continue;
                }
                const ng = gScore[ci] + dirs[d].cost;
                if (ng < gScore[ni]) {
                    gScore[ni] = ng;
                    parent[ni] = ci;
                    heapPush(ni, ng + h(ni));
                }
            }
        }
        return null;
    }

    _smoothPath(path) {
        if (!path || path.length <= 2) return path;
        const result = [path[0]];
        let i = 0;
        while (i < path.length - 1) {
            let farthest = i + 1;
            for (let j = i + 2; j < path.length; j++) {
                if (this._lineOfSight(path[i].x, path[i].y, path[j].x, path[j].y)) farthest = j;
                else break;
            }
            result.push(path[farthest]);
            i = farthest;
        }
        return result;
    }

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

    hasDirectPath(x1, y1, x2, y2) {
        return this._lineOfSight(x1, y1, x2, y2);
    }

    // ========== Passability (BFS carving) ==========
    _ensurePassability(grid, cols, rows) {
        const total = cols * rows;
        const pw = CONST.OBS_PASSAGE_WIDTH;
        let changed = true;
        let iterations = 0;
        while (changed && iterations < 25) {
            changed = false;
            iterations++;
            const visited = new Uint8Array(total);
            const queue = [];
            const cIdx = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
            visited[cIdx] = 1;
            queue.push(cIdx);
            let head = 0;
            while (head < queue.length) {
                const idx = queue[head++];
                const gx = idx % cols, gy = (idx - gx) / cols;
                const nb = [
                    gy > 0 ? idx - cols : -1,
                    gy < rows - 1 ? idx + cols : -1,
                    gx > 0 ? idx - 1 : -1,
                    gx < cols - 1 ? idx + 1 : -1,
                ];
                for (let i = 0; i < 4; i++) {
                    const ni = nb[i];
                    if (ni >= 0 && !visited[ni] && grid[ni] === 0) {
                        visited[ni] = 1;
                        queue.push(ni);
                    }
                }
            }
            const unreachable = [];
            for (let i = 0; i < total; i++)
                if (grid[i] === 0 && !visited[i]) unreachable.push(i);
            if (unreachable.length === 0) break;

            const clustered = new Uint8Array(total);
            for (const start of unreachable) {
                if (clustered[start]) continue;
                const cq = [start];
                clustered[start] = 1;
                let ch = 0;
                while (ch < cq.length) {
                    const ci = cq[ch++];
                    const cgx = ci % cols, cgy = (ci - cgx) / cols;
                    const cn = [
                        cgy > 0 ? ci - cols : -1,
                        cgy < rows - 1 ? ci + cols : -1,
                        cgx > 0 ? ci - 1 : -1,
                        cgx < cols - 1 ? ci + 1 : -1,
                    ];
                    for (let i = 0; i < 4; i++)
                        if (cn[i] >= 0 && !clustered[cn[i]] && grid[cn[i]] === 0 && !visited[cn[i]]) {
                            clustered[cn[i]] = 1;
                            cq.push(cn[i]);
                        }
                }

                const parentArr = new Int32Array(total).fill(-1);
                const bq = [start];
                parentArr[start] = start;
                let found = -1, bh = 0;
                while (bh < bq.length) {
                    const bi = bq[bh++];
                    if (visited[bi] && bi !== start) { found = bi; break; }
                    const bgx = bi % cols, bgy = (bi - bgx) / cols;
                    const bn = [
                        bgy > 0 ? bi - cols : -1,
                        bgy < rows - 1 ? bi + cols : -1,
                        bgx > 0 ? bi - 1 : -1,
                        bgx < cols - 1 ? bi + 1 : -1,
                    ];
                    for (let i = 0; i < 4; i++)
                        if (bn[i] >= 0 && parentArr[bn[i]] === -1) {
                            parentArr[bn[i]] = bi;
                            bq.push(bn[i]);
                        }
                }
                if (found >= 0) {
                    let cur = found;
                    while (cur !== start && cur >= 0) {
                        if (grid[cur] === 1) {
                            grid[cur] = 0;
                            changed = true;
                            const cgx = cur % cols, cgy = (cur - cgx) / cols;
                            for (let dy = -(pw - 1); dy <= (pw - 1); dy++)
                                for (let dx = -(pw - 1); dx <= (pw - 1); dx++) {
                                    const nx = cgx + dx, ny = cgy + dy;
                                    if (nx >= 0 && nx < cols && ny >= 0 && ny < rows)
                                        grid[ny * cols + nx] = 0;
                                }
                        }
                        cur = parentArr[cur];
                    }
                }
            }
        }
    }

    // ========== Spatial hash ==========
    _buildSpatial() {
        const n = this.spatialCols * this.spatialRows;
        this.spatial = new Array(n);
        for (let i = 0; i < n; i++) this.spatial[i] = [];
        for (const obs of this.obstacles) if (obs.alive) this._spatialInsert(obs);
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
                const arr = this.spatial[r * this.spatialCols + c];
                const idx = arr.indexOf(obs);
                if (idx >= 0) arr.splice(idx, 1);
            }
    }

    _getNearby(x, y, radius) {
        const result = [];
        if (!this.spatial) return result;
        if (!this._qid) this._qid = 0;
        this._qid++;
        const qid = this._qid;
        const cs = this.spatialCell;
        const c0 = Math.max(0, Math.floor((x - radius) / cs));
        const c1 = Math.min(this.spatialCols - 1, Math.floor((x + radius) / cs));
        const r0 = Math.max(0, Math.floor((y - radius) / cs));
        const r1 = Math.min(this.spatialRows - 1, Math.floor((y + radius) / cs));
        for (let r = r0; r <= r1; r++) {
            for (let c = c0; c <= c1; c++) {
                const arr = this.spatial[r * this.spatialCols + c];
                if (!arr) continue;
                for (let i = 0; i < arr.length; i++) {
                    const obs = arr[i];
                    if (obs._qid !== qid && obs.alive) {
                        obs._qid = qid;
                        result.push(obs);
                    }
                }
            }
        }
        return result;
    }

    isPositionClear(x, y, radius) {
        const nearby = this._getNearby(x, y, radius + 40);
        for (let i = 0; i < nearby.length; i++) {
            const obs = nearby[i];
            const d = Utils.dist(x, y, obs.x, obs.y);
            if (d < radius + obs.radius) return false;
        }
        return true;
    }

    collideCircle(x, y, radius) {
        const nearby = this._getNearby(x, y, radius + 40);
        let nx = x, ny = y;
        for (let i = 0; i < nearby.length; i++) {
            const obs = nearby[i];
            const dx = nx - obs.x, dy = ny - obs.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const minDist = radius + obs.radius;
            if (dist < minDist && dist > 0.01) {
                const push = (minDist - dist);
                nx += (dx / dist) * push;
                ny += (dy / dist) * push;
            }
        }
        return { x: nx, y: ny };
    }

    collideBullet(x, y, radius) {
        const nearby = this._getNearby(x, y, radius + 40);
        for (let i = 0; i < nearby.length; i++) {
            const obs = nearby[i];
            const d = Utils.dist(x, y, obs.x, obs.y);
            if (d < radius + obs.radius) return obs;
        }
        return null;
    }

    collideBulletSwept(x0, y0, x1, y1, bulletRadius) {
        const dx = x1 - x0;
        const dy = y1 - y0;
        const segLen = Math.sqrt(dx * dx + dy * dy);

        if (segLen < 0.5) {
            const obs = this.collideBullet(x1, y1, bulletRadius);
            if (obs) {
                const nx = x1 - obs.x, ny = y1 - obs.y;
                const nl = Math.sqrt(nx * nx + ny * ny) || 1;
                return { obs, hitX: x1, hitY: y1, nx: nx / nl, ny: ny / nl };
            }
            return null;
        }

        const midX = (x0 + x1) * 0.5;
        const midY = (y0 + y1) * 0.5;
        const queryR = segLen * 0.5 + bulletRadius + 50;
        const nearby = this._getNearby(midX, midY, queryR);

        let bestT = segLen + 1;
        let bestObs = null;
        let bestNx = 0, bestNy = 0;
        const invLen = 1.0 / segLen;
        const ndx = dx * invLen;
        const ndy = dy * invLen;

        for (let i = 0; i < nearby.length; i++) {
            const obs = nearby[i];
            const colR = bulletRadius + obs.radius;
            const ocx = obs.x - x0;
            const ocy = obs.y - y0;
            const proj = ocx * ndx + ocy * ndy;
            const closestT = Math.max(0, Math.min(segLen, proj));
            const cx = x0 + ndx * closestT - obs.x;
            const cy = y0 + ndy * closestT - obs.y;
            if (cx * cx + cy * cy < colR * colR) {
                const b2 = -2 * (ocx * ndx + ocy * ndy);
                const cVal = ocx * ocx + ocy * ocy - colR * colR;
                const disc = b2 * b2 - 4 * cVal;
                let t;
                if (disc >= 0) {
                    t = (-b2 - Math.sqrt(disc)) / 2;
                    if (t < 0) t = 0;
                } else {
                    t = closestT;
                }
                if (t < bestT) {
                    bestT = t;
                    bestObs = obs;
                    const hx = x0 + ndx * t - obs.x;
                    const hy = y0 + ndy * t - obs.y;
                    const hl = Math.sqrt(hx * hx + hy * hy) || 1;
                    bestNx = hx / hl;
                    bestNy = hy / hl;
                }
            }
        }

        if (bestObs) {
            const hitX = x0 + ndx * bestT;
            const hitY = y0 + ndy * bestT;
            return { obs: bestObs, hitX, hitY, nx: bestNx, ny: bestNy };
        }
        return null;
    }

    _yieldFrame() {
        return new Promise(resolve => requestAnimationFrame(resolve));
    }
}
