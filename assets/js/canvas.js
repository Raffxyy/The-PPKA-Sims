/**
 * PPKA Simulator — Canvas Renderer
 * Draws the full railway layout, signals, wesels, and trains.
 *
 * Layout (1440 × 480):
 *  BKST [0–195] | tracks [195–560] | TB [560–940] | tracks [940–1245] | CIT [1245–1440]
 *
 * Y tracks:
 *  Plat 2 (main A):   165
 *  Plat 1 (siding A): 215
 *  Plat 4 (main B):   295
 *  Plat 3 (siding B): 345
 */

class CanvasRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx    = canvas.getContext('2d');
        this.mapType = 'tambun';
        this.routePreview = null;
        this.W      = LAYOUT.CANVAS_W;
        this.H      = LAYOUT.CANVAS_H;
        canvas.width  = this.W;
        canvas.height = this.H;
        this._initCamera();
    }

    setMap(mapType, blocks) {
        this.mapType = mapType;
        if (mapType === 'cikarang') {
            this.W = LAYOUT_CKR.CANVAS_W;
            this.H = LAYOUT_CKR.CANVAS_H;
        } else {
            this.W = LAYOUT.CANVAS_W;
            this.H = LAYOUT.CANVAS_H;
        }
        this.canvas.width  = this.W;
        this.canvas.height = this.H;
        this.panX = 0; this.panY = 0; this.zoom = 1;
        this.routePreview = null;
    }

    setRoutePreview(platformId) {
        this.routePreview = platformId || null;
    }

    // ── Camera & Interaction ────────────────────────────────────────────────
    _initCamera() {
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.followedTrain = null;
        this.lastTrains = [];
        this.passengers = []; // Particle engine for passengers
        this.floatingTexts = []; // Score/Penalty animations

        // Weather particles
        this._rainDrops = [];
        this._initRain();

        this.isDragging = false;
        this.dragStartX = 0;
        this.dragStartY = 0;
        this.lastPanX = 0;
        this.lastPanY = 0;
        this.hasDragged = false;

        const cvs = this.canvas;

        // Mouse events
        cvs.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
        cvs.addEventListener('mousedown', (e) => this._onDragStart(e.clientX, e.clientY));
        window.addEventListener('mousemove', (e) => this._onDragMove(e.clientX, e.clientY));
        window.addEventListener('mouseup', (e) => this._onDragEnd(e));

        // Touch events
        cvs.addEventListener('touchstart', (e) => this._onTouchStart(e), { passive: false });
        window.addEventListener('touchmove', (e) => this._onTouchMove(e), { passive: false });
        window.addEventListener('touchend', (e) => this._onTouchEnd(e));
    }

    _getLogicalPos(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY
        };
    }

    _getWorldPos(clientX, clientY) {
        const log = this._getLogicalPos(clientX, clientY);
        return {
            x: (log.x - this.panX) / this.zoom,
            y: (log.y - this.panY) / this.zoom
        };
    }

    _onWheel(e) {
        e.preventDefault();
        const zoomIntensity = 0.1;
        const wheel = e.deltaY < 0 ? 1 : -1;
        const newZoom = this.zoom * Math.exp(wheel * zoomIntensity);
        const clampedZoom = Math.min(Math.max(newZoom, 0.3), 5); // Allow wide zoom out

        const logPos = this._getLogicalPos(e.clientX, e.clientY);
        this.panX = logPos.x - (logPos.x - this.panX) * (clampedZoom / this.zoom);
        this.panY = logPos.y - (logPos.y - this.panY) * (clampedZoom / this.zoom);
        this.zoom = clampedZoom;
        this.followedTrain = null; // Break follow
    }

    _onDragStart(clientX, clientY) {
        this.isDragging = true;
        this.hasDragged = false;
        const pos = this._getLogicalPos(clientX, clientY);
        this.dragStartX = pos.x;
        this.dragStartY = pos.y;
        this.lastPanX = this.panX;
        this.lastPanY = this.panY;
    }

    _onDragMove(clientX, clientY) {
        if (!this.isDragging) return;
        const pos = this._getLogicalPos(clientX, clientY);
        const dx = pos.x - this.dragStartX;
        const dy = pos.y - this.dragStartY;
        
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            this.hasDragged = true;
            this.followedTrain = null; // Break follow
        }
        this.panX = this.lastPanX + dx;
        this.panY = this.lastPanY + dy;
    }

    _onDragEnd(e) {
        if (!this.isDragging) return;
        this.isDragging = false;
        if (!this.hasDragged && e) {
            this._trySelectTrain(e.clientX, e.clientY);
        }
    }

    _onTouchStart(e) {
        if (e.touches.length === 1) {
            this._onDragStart(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2) {
            e.preventDefault();
            this.isDragging = false;
            this.initialPinchDist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
            this.initialZoom = this.zoom;
            this.pinchCenterX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
            this.pinchCenterY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
            
            const logPos = this._getLogicalPos(this.pinchCenterX, this.pinchCenterY);
            this.pinchLogX = logPos.x;
            this.pinchLogY = logPos.y;
            this.pinchPanX = this.panX;
            this.pinchPanY = this.panY;
        }
    }

    _onTouchMove(e) {
        if (e.touches.length === 1 && this.isDragging) {
            e.preventDefault();
            this._onDragMove(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2) {
            e.preventDefault();
            const dist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
            const scale = dist / this.initialPinchDist;
            const newZoom = Math.min(Math.max(this.initialZoom * scale, 0.3), 5);

            this.panX = this.pinchLogX - (this.pinchLogX - this.pinchPanX) * (newZoom / this.initialZoom);
            this.panY = this.pinchLogY - (this.pinchLogY - this.pinchPanY) * (newZoom / this.initialZoom);
            this.zoom = newZoom;
            this.followedTrain = null;
        }
    }

    _onTouchEnd(e) {
        if (e.touches.length === 0) {
            if (this.isDragging && !this.hasDragged && e.changedTouches.length > 0) {
                const touch = e.changedTouches[0];
                this._trySelectTrain(touch.clientX, touch.clientY);
            }
            this.isDragging = false;
        }
    }

    _trySelectTrain(clientX, clientY) {
        const w = this._getWorldPos(clientX, clientY);
        for (const t of this.lastTrains) {
            if (!t.isRunning) continue;
            // Hit box approx: x +/- 50, y +/- 15
            if (Math.abs(w.x - t.x) < 50 && Math.abs(w.y - t.y) < 15) {
                this.followedTrain = t;
                return;
            }
        }
        if (this.mapType === 'cikarang' && this.lastBlocks) {
            for (let i = 1; i <= 8; i++) {
                const id = `CKR_P${i}`;
                const b = this.lastBlocks[id];
                if (!b) continue;
                if (w.x >= b.x1 && w.x <= b.x2 && Math.abs(w.y - b.y) <= 18) {
                    window.dispatchEvent(new CustomEvent('cikarangPlatformSelected', {
                        detail: {
                            platform: id,
                            meta: window.CKR_PLATFORM_META?.[id] || null,
                            occupiedBy: b.occupant?.kodeKa || null,
                            occupied: !b.isFree,
                        }
                    }));
                    return;
                }
            }
        }
    }

    render(blocks, signals, wesel, trains, engine) {
        this.lastTrains = trains;
        this.lastBlocks = blocks;
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.W, this.H);

        // 1. Draw static background
        this._drawBackground(ctx, engine);

        // 2. Camera Transform
        if (this.followedTrain && this.followedTrain.isRunning) {
            // Smoothly center the followed train
            const targetPanX = (this.W / 2) - this.followedTrain.x * this.zoom;
            const targetPanY = (this.H / 2) - this.followedTrain.y * this.zoom;
            this.panX += (targetPanX - this.panX) * 0.1;
            this.panY += (targetPanY - this.panY) * 0.1;
        } else if (this.followedTrain && !this.followedTrain.isRunning) {
            this.followedTrain = null; // Train despawned
        }

        ctx.save();
        ctx.translate(this.panX, this.panY);
        ctx.scale(this.zoom, this.zoom);

        // 3. Draw World
        if (this.mapType === 'cikarang') {
            this._drawCikarangMap(ctx, blocks, signals);
        } else {
            this._drawStations(ctx);
            this._drawTBStation(ctx, wesel);
            this._drawTracks(ctx);
            this._drawSwitchGeometry(ctx, wesel);
            this._drawBlocks(ctx, blocks);
            this._drawSignals(ctx, signals);
            this._drawWesel(ctx, wesel);
        }
        
        // 4. Particle Engine (Passengers)
        this._processPassengers(ctx, trains, engine);

        trains.forEach(t => {
            t.draw(ctx, engine ? engine.simTime : 0);
            // Target Indicator
            if (t === this.followedTrain) {
                ctx.save();
                ctx.strokeStyle = '#00e5ff';
                ctx.lineWidth = 2;
                ctx.setLineDash([4, 4]);
                ctx.strokeRect(t.x - 45, t.y - 12, 90, 24);
                ctx.fillStyle = '#00e5ff';
                ctx.font = '10px monospace';
                ctx.fillText('▼ MENGIKUTI', t.x, t.y - 18);
                ctx.restore();
            }
        });

        // 5. Floating Texts (Scores & Penalties)
        this._processFloatingTexts(ctx);

        ctx.restore();

        // 6. Weather overlay (rain, lightning — outside pan/zoom so it covers full screen)
        if (engine) this._drawWeather(ctx, engine);

        // 7. Draw static UI on top
        this._drawSimClock(ctx, engine);
    }

    // ── Background ──────────────────────────────────────────────────────────
    _getAmbientColor(simTime) {
        const h = (simTime / 3600) % 24;
        if (h >= 6.5 && h < 16.5) return ['#1c2838', '#253545']; // Day
        if (h >= 16.5 && h < 18.5) return ['#2b1c24', '#20161b']; // Dusk
        if (h >= 4.5 && h < 6.5) return ['#1a1c32', '#161826']; // Dawn
        return ['#0d0d12', '#111118']; // Night
    }

    // ── Passenger Engine ────────────────────────────────────────────────────
    _spawnPassenger(t, type) {
        // Find platform Y and stairs X
        let platY, stairsX;
        const sp = 60;
        const x1 = LAYOUT.TB_X1, x2 = LAYOUT.TB_X2;
        const platW = x2 - x1 - (sp * 2);
        stairsX = x1 + sp + platW/2;

        if (['TB_PLAT1', 'TB_PLAT2'].includes(t.currentBlock.id)) {
            platY = (LAYOUT.Y.PLAT1 + LAYOUT.Y.PLAT2) / 2;
        } else {
            platY = (LAYOUT.Y.PLAT3 + LAYOUT.Y.PLAT4) / 2;
        }

        const trainDoorX = t.x + (Math.random() * 40 - 20); // random along train body

        const p = {
            type: type,
            alpha: 1,
            speed: 0.3 + Math.random() * 0.4,
            state: 'WALK_VERT', // states: WALK_VERT, WALK_HORIZ, FADEOUT
            color: Math.random() > 0.5 ? '#fff' : '#aab'
        };

        if (type === 'DISEMBARK') {
            p.x = trainDoorX;
            p.y = t.y;
            p.targetY = platY;
            p.targetX = stairsX + (Math.random() * 30 - 15);
        } else { // BOARDING
            p.x = stairsX + (Math.random() * 30 - 15);
            p.y = platY;
            p.targetX = trainDoorX;
            p.targetY = t.y;
            p.state = 'WALK_HORIZ'; // Boards move horiz along plat first
        }

        this.passengers.push(p);
    }

    _processPassengers(ctx, trains, engine) {
        // Chance to spawn new passengers
        trains.forEach(t => {
            if (t.tipe === 'KRL' && t._isPhysicallyStopped && t.status === 'RUNNING') {
                if (t.currentBlock && PLATFORM_IDS.includes(t.currentBlock.id)) {
                    // Hanya memunculkan penumpang baru jika masih ada >15 detik sebelum berangkat
                    const timeUntilDeparture = t.blockExitTime - engine.simTime;
                    if (timeUntilDeparture > 15) {
                        if (Math.random() < 0.08) this._spawnPassenger(t, 'DISEMBARK');
                        if (Math.random() < 0.08) this._spawnPassenger(t, 'BOARD');
                    }
                }
            }
        });

        // Update and Draw
        for (let i = this.passengers.length - 1; i >= 0; i--) {
            const p = this.passengers[i];
            
            if (p.state === 'WALK_VERT') {
                if (Math.abs(p.y - p.targetY) < 1) {
                    p.y = p.targetY;
                    p.state = p.type === 'DISEMBARK' ? 'WALK_HORIZ' : 'FADEOUT';
                } else {
                    p.y += p.y < p.targetY ? p.speed : -p.speed;
                }
            } else if (p.state === 'WALK_HORIZ') {
                if (Math.abs(p.x - p.targetX) < 1) {
                    p.x = p.targetX;
                    p.state = p.type === 'BOARD' ? 'WALK_VERT' : 'FADEOUT';
                } else {
                    p.x += p.x < p.targetX ? p.speed : -p.speed;
                }
            } else if (p.state === 'FADEOUT') {
                p.alpha -= 0.05;
                if (p.alpha <= 0) {
                    this.passengers.splice(i, 1);
                    continue;
                }
            }

            // Draw particle
            ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
            ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
        }
    }

    // ── Floating Texts ──────────────────────────────────────────────────────
    addFloatingText(x, y, text, color) {
        this.floatingTexts.push({
            x: x,
            y: y - 20, // Start slightly above
            text: text,
            color: color,
            alpha: 1.0,
            life: 60 // frames (~1 second)
        });
    }

    _processFloatingTexts(ctx) {
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            
            ctx.save();
            ctx.shadowBlur = 4;
            ctx.shadowColor = ft.color;
            ctx.fillStyle = ft.color;
            ctx.globalAlpha = ft.alpha;
            ctx.font = 'bold 12px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(ft.text, ft.x, ft.y);
            ctx.restore();

            ft.y -= 0.5; // float up
            ft.alpha -= 0.015; // fade out
            ft.life--;

            if (ft.life <= 0 || ft.alpha <= 0) {
                this.floatingTexts.splice(i, 1);
            }
        }
    }

    // ── Weather ─────────────────────────────────────────────────────────
    _initRain() {
        this._rainDrops = [];
        for (let i = 0; i < 400; i++) {
            this._rainDrops.push({
                x: Math.random() * 1400,
                y: Math.random() * 520,
                len: 8 + Math.random() * 12,
                speed: 3 + Math.random() * 4
            });
        }
    }

    _drawWeather(ctx, engine) {
        if (!engine || engine.weather === 'CLEAR') return;

        // Lightning flash
        if (engine.isLightning) {
            ctx.save();
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(0, 0, this.W, this.H);
            ctx.restore();
        }

        // Rain overlay
        const isStorm = engine.weather === 'STORM';
        const alpha = isStorm ? 0.45 : 0.25;
        ctx.save();
        ctx.strokeStyle = `rgba(180, 210, 255, ${alpha})`;
        ctx.lineWidth = isStorm ? 1.2 : 0.8;

        for (const drop of this._rainDrops) {
            // Move
            drop.x += (isStorm ? 3 : 1.5);
            drop.y += drop.speed * (isStorm ? 2.5 : 1.5);

            // Wrap around
            if (drop.y > this.H + 20) { drop.y = -20; drop.x = Math.random() * this.W; }
            if (drop.x > this.W + 20) { drop.x = -20; }

            ctx.beginPath();
            ctx.moveTo(drop.x, drop.y);
            ctx.lineTo(drop.x + (isStorm ? 4 : 2), drop.y + drop.len);
            ctx.stroke();
        }
        ctx.restore();

        // Weather indicator overlay (top-right)
        ctx.save();
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'right';
        ctx.fillStyle = isStorm ? '#ff9800' : '#90caf9';
        ctx.fillText(isStorm ? '⛈ BADAI PETIR' : '🌧 HUJAN DERAS', this.W - 10, 55);
        ctx.restore();
    }

    _drawBackground(ctx, engine) {
        const colors = engine ? this._getAmbientColor(engine.simTime) : ['#0d0d12', '#111118'];
        const grad = ctx.createLinearGradient(0, 0, 0, this.H);
        grad.addColorStop(0,   colors[0]);
        grad.addColorStop(1,   colors[1]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, this.W, this.H);

        // Subtle grid
        ctx.strokeStyle = 'rgba(255,255,255,0.025)';
        ctx.lineWidth   = 1;
        for (let x = 0; x < this.W; x += 60) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.H); ctx.stroke();
        }
        for (let y = 0; y < this.H; y += 60) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W, y); ctx.stroke();
        }
    }

    // ── Stations ────────────────────────────────────────────────────────────
    _drawStation(ctx, x1, x2, label, color) {
        const y1 = 80, y2 = 400;
        // Glow
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur  = 18;
        ctx.fillStyle   = `${color}18`;
        ctx.strokeStyle = `${color}90`;
        ctx.lineWidth   = 1.5;
        ctx.beginPath();
        ctx.roundRect(x1 + 4, y1, x2 - x1 - 8, y2 - y1, 6);
        ctx.fill(); ctx.stroke();
        ctx.restore();

        // Label
        ctx.fillStyle  = color;
        ctx.font       = 'bold 13px "JetBrains Mono", monospace';
        ctx.textAlign  = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(label, (x1 + x2) / 2, y1 + 6);
    }

    _drawStations(ctx) {
        this._drawStation(ctx, LAYOUT.BKST_X1 + 5, LAYOUT.BKST_X2, 'BEKASI TIMUR\n(BKST)', '#42a5f5');
        this._drawStation(ctx, LAYOUT.CIT_X1, LAYOUT.CIT_X2 - 5, 'CIBITUNG\n(CIT)', '#66bb6a');
    }

    // ── Cikarang Map Renderer ───────────────────────────────────────────────
    _drawCikarangMap(ctx, blocks, signals) {
        const L = LAYOUT_CKR;
        const platformIds = Array.from({ length: 8 }, (_, i) => `CKR_P${i + 1}`);
        const routeIds = Array.isArray(this.routePreview) ? this.routePreview : (this.routePreview ? [this.routePreview] : []);
        const meta = window.CKR_PLATFORM_META || {};

        const drawRail = (x1, x2, y, color, active = false) => {
            ctx.save();
            ctx.strokeStyle = active ? '#2fd6ff' : '#2b3440';
            ctx.lineWidth = 12;
            ctx.setLineDash([5, 15]);
            ctx.beginPath();
            ctx.moveTo(x1, y);
            ctx.lineTo(x2, y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.strokeStyle = active ? '#2fd6ff' : color;
            ctx.lineWidth = active ? 4 : 3;
            ctx.beginPath();
            ctx.moveTo(x1, y - 4);
            ctx.lineTo(x2, y - 4);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x1, y + 4);
            ctx.lineTo(x2, y + 4);
            ctx.stroke();
            ctx.restore();
        };

        const drawBlock = (id, label = id) => {
            const b = blocks[id];
            if (!b) return;
            const active = routeIds.includes(id);
            const occupied = !b.isFree;
            const isPlatform = id.startsWith('CKR_P');
            const h = isPlatform ? 28 : 22;
            const x = b.x1 + 4;
            const y = b.y - h / 2;
            const w = Math.max(24, b.x2 - b.x1 - 8);
            ctx.save();
            ctx.fillStyle = occupied ? '#f0525238' : (active ? '#2fd6ff33' : '#34d39916');
            ctx.strokeStyle = occupied ? '#f05252cc' : (active ? '#2fd6ffee' : '#34d39966');
            ctx.lineWidth = active ? 2.5 : 1;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, isPlatform ? 7 : 5);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            ctx.fillStyle = occupied ? '#fca5a5' : (active ? '#9eefff' : '#8ea1b5');
            ctx.font = isPlatform ? 'bold 10px "JetBrains Mono", monospace' : '8px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, b.centerX, b.y);
        };

        const drawSignal = (id, x, y, label) => {
            const sig = signals[id];
            if (!sig) return;
            const color = ASPECT_COLORS[sig.aspect] || '#f44336';
            ctx.save();
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, y + 9);
            ctx.lineTo(x, y + 25);
            ctx.stroke();
            ctx.fillStyle = '#101722';
            ctx.strokeStyle = '#94a3b8';
            ctx.beginPath();
            ctx.arc(x, y, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.shadowColor = color;
            ctx.shadowBlur = 14;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '8px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(label, x, y - 14);
        };

        // Direction bands
        ctx.save();
        ctx.fillStyle = 'rgba(47, 214, 255, 0.08)';
        ctx.strokeStyle = 'rgba(47, 214, 255, 0.25)';
        ctx.beginPath();
        ctx.roundRect(18, 48, 208, 58, 8);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2fd6ff';
        ctx.font = 'bold 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('JAKARTA / BEKASI', 32, 78);

        ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
        ctx.beginPath();
        ctx.roundRect(L.CANVAS_W - 238, 48, 218, 58, 8);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f59e0b';
        ctx.textAlign = 'right';
        ctx.fillText('LEMAHABANG / CIKAMPEK', L.CANVAS_W - 34, 78);
        ctx.restore();

        // Platform zone
        ctx.save();
        ctx.fillStyle = 'rgba(148, 163, 184, 0.10)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(L.CKR_X1 - 28, L.Y.P8 - 46, (L.CKR_X2 - L.CKR_X1) + 56, (L.Y.P1 - L.Y.P8) + 92, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('STASIUN CIKARANG (CKR)', (L.CKR_X1 + L.CKR_X2) / 2, L.Y.P8 - 25);
        ctx.restore();

        // Draw the eight station tracks. P1 bottom, P8 top.
        platformIds.forEach((id, idx) => {
            const pNum = idx + 1;
            const y = L.Y[`P${pNum}`];
            const active = routeIds.includes(id) || routeIds.includes(`CKR_PLAT${pNum}`);
            const serviceColor = pNum <= 3 ? '#4fc3f7' : pNum === 4 ? '#66bb6a' : pNum <= 6 ? '#ffb74d' : '#ef5350';
            drawRail(L.JKT_X1 + 30, L.LMA_X2 - 30, y, '#dc2626cc', active);

            // Neat throat/fan geometry. Diagonal only between throat center and each platform.
            ctx.save();
            ctx.strokeStyle = active ? '#2fd6ffcc' : '#b91c1caa';
            ctx.lineWidth = active ? 3 : 2;
            ctx.beginPath();
            ctx.moveTo(L.JKT_THROAT_X1, L.CENTER_Y);
            ctx.lineTo(L.CKR_X1, y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(L.CKR_X2, y);
            ctx.lineTo(L.LMA_THROAT_X2, L.CENTER_Y);
            ctx.stroke();
            ctx.restore();

            const m = meta[id] || {};
            ctx.fillStyle = active ? '#2fd6ff' : '#e2e8f0';
            ctx.font = 'bold 10px "JetBrains Mono", monospace';
            ctx.textAlign = 'left';
            ctx.fillText(`J${pNum}`, L.CKR_X1 + 10, y - 15);
            ctx.fillStyle = '#94a3b8';
            ctx.font = '9px "JetBrains Mono", monospace';
            ctx.fillText(m.service || '', L.CKR_X1 + 44, y - 15);

            // Platform slab in the center, small enough to keep tracks readable.
            ctx.save();
            ctx.fillStyle = 'rgba(90, 96, 104, 0.72)';
            ctx.strokeStyle = 'rgba(203, 213, 225, 0.24)';
            ctx.beginPath();
            ctx.roundRect((L.CKR_X1 + L.CKR_X2) / 2 - 120, y - 12, 240, 24, 4);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        });

        drawBlock('CKR_JKT_APPROACH', 'JKT APP');
        drawBlock('CKR_JKT_THROAT', 'JKT THROAT');
        platformIds.forEach((id, idx) => drawBlock(id, `P${idx + 1}`));
        drawBlock('CKR_LMA_THROAT', 'LMA THROAT');
        drawBlock('CKR_LMA_APPROACH', 'LMA APP');

        drawSignal('CKR_ENTRY_JKT', L.JKT_THROAT_X1 - 26, L.CENTER_Y - 24, 'IN JKT');
        drawSignal('CKR_ENTRY_LMA', L.LMA_THROAT_X2 + 26, L.CENTER_Y + 24, 'IN LMA');
        drawSignal('CKR_EXIT_JKT',  L.JKT_THROAT_X2 + 18, L.CENTER_Y + 24, 'OUT JKT');
        drawSignal('CKR_EXIT_LMA',  L.LMA_THROAT_X1 - 18, L.CENTER_Y - 24, 'OUT LMA');

        this._arrow(ctx, 190, L.CENTER_Y - 54, 'JAKARTA / BEKASI', '#4fc3f7');
        this._arrow(ctx, L.CANVAS_W - 220, L.CENTER_Y + 54, 'LEMAHABANG / CIKAMPEK', '#ffb74d');
        return;

        const TRACK_COLORS = [
            '#1b3a6b','#1b3a6b','#1b3a6b', // Jalur 1-3: KRL biru
            '#2d4a1e',                     // Jalur 4: KAJJ hijau
            '#6b3a1e','#6b3a1e',           // Jalur 5-6: KAJJ oranye/coklat
            '#3a1e6b','#3a1e6b',           // Jalur 7-8: Barang ungu
        ];
        const RAIL_COLORS = [
            '#4fc3f7','#4fc3f7','#4fc3f7', // KRL
            '#66bb6a',                     // KAJJ hijau
            '#ffb74d','#ffb74d',           // KAJJ coklat/oranye
            '#ce93d8','#ce93d8',           // Barang ungu
        ];

        // --- Draw 8 tracks full width ---
        for (let i = 0; i < 8; i++) {
            const y = L.Y[`P${i+1}`];
            const color = RAIL_COLORS[i];
            const bgColor = TRACK_COLORS[i];
            // Sleepers
            ctx.strokeStyle = '#1a2030';
            ctx.lineWidth = 12;
            ctx.setLineDash([5, 14]);
            ctx.beginPath();
            ctx.moveTo(L.TLM_X2, y); ctx.lineTo(L.LMB_X1, y);
            ctx.stroke();
            // Rails
            ctx.setLineDash([]);
            ctx.strokeStyle = color + '99';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(L.TLM_X2, y-3); ctx.lineTo(L.LMB_X1, y-3);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(L.TLM_X2, y+3); ctx.lineTo(L.LMB_X1, y+3);
            ctx.stroke();
        }

        // --- TLM Station ---
        ctx.save();
        ctx.shadowColor = '#4fc3f7';
        ctx.shadowBlur  = 18;
        ctx.fillStyle   = '#4fc3f715';
        ctx.strokeStyle = '#4fc3f780';
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.roundRect(L.TLM_X1+4, L.Y.P1-30, L.TLM_X2-L.TLM_X1-8, L.Y.P2-L.Y.P1+60, 8);
        ctx.fill(); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#4fc3f7'; ctx.font = 'bold 11px "JetBrains Mono"';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('METLAND', (L.TLM_X1+L.TLM_X2)/2, L.Y.P1-14);
        ctx.fillText('TELAGA MURNI', (L.TLM_X1+L.TLM_X2)/2, L.Y.P1-3);
        ctx.fillText('(TLM)', (L.TLM_X1+L.TLM_X2)/2, L.Y.P1+8);

        // --- CKR Station (8 jalur) ---
        ctx.save();
        ctx.shadowColor = '#ffd54f'; ctx.shadowBlur = 25;
        ctx.fillStyle   = '#ffd54f08';
        ctx.strokeStyle = '#ffd54f70';
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.roundRect(L.CKR_X1, L.Y.P1-35, L.CKR_X2-L.CKR_X1, L.Y.P8-L.Y.P1+70, 10);
        ctx.fill(); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 15px "JetBrains Mono"';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('CIKARANG  (CKR)', (L.CKR_X1+L.CKR_X2)/2, L.Y.P1-20);

        // Draw 4 Island Platforms inside CKR
        // Peron 1 between jalur 1-2, Peron 2 between jalur 2-3, dst (gap between each pair)
        const platW = L.CKR_X2 - L.CKR_X1 - 60;
        const platStartX = L.CKR_X1 + 30;
        const platPairs = [
            [L.Y.P1, L.Y.P2], // Peron between jalur 1 & 2
            [L.Y.P3, L.Y.P4], // Peron between jalur 3 & 4
            [L.Y.P5, L.Y.P6], // Peron between jalur 5 & 6
            [L.Y.P7, L.Y.P8], // Peron between jalur 7 & 8
        ];
        platPairs.forEach(([ya, yb], idx) => {
            const midY = (ya + yb) / 2;
            const platH = 20;
            ctx.fillStyle = '#20202e';
            ctx.strokeStyle = '#3a3a55';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(platStartX, midY - platH/2, platW, platH, 4);
            ctx.fill(); ctx.stroke();
            // Stairs
            ctx.fillStyle = '#ffb74dcc';
            ctx.fillRect(platStartX + platW/2 - 20, midY - platH/2, 40, platH);
            // Label
            ctx.fillStyle = '#aaa'; ctx.font = '9px monospace';
            ctx.textAlign = 'left';
            ctx.fillText(`J${idx*2+1}/${idx*2+2}`, platStartX + 6, midY + 4);
        });

        // Jalur labels on left of CKR
        const jalurLabels = [
            ['J1 KRL', '#4fc3f7'], ['J2 KRL', '#4fc3f7'], ['J3 KRL', '#4fc3f7'],
            ['J4 KAJJ', '#66bb6a'], ['J5 KAJJ', '#ffb74d'], ['J6 KAJJ', '#ffb74d'],
            ['J7 BRG', '#ce93d8'], ['J8 BRG', '#ce93d8'],
        ];
        ctx.font = '9px monospace';
        for (let i = 0; i < 8; i++) {
            const [lbl, clr] = jalurLabels[i];
            const y = L.Y[`P${i+1}`];
            ctx.fillStyle = clr + 'cc'; ctx.textAlign = 'left';
            ctx.fillText(lbl, L.CKR_X1 + 4, y - 10);
        }

        // --- LMB Station ---
        ctx.save();
        ctx.shadowColor = '#ff7043'; ctx.shadowBlur = 18;
        ctx.fillStyle   = '#ff704315';
        ctx.strokeStyle = '#ff704380';
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.roundRect(L.LMB_X1+4, L.Y.P5-30, L.LMB_X2-L.LMB_X1-8, L.Y.P8-L.Y.P5+60, 8);
        ctx.fill(); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#ff7043'; ctx.font = 'bold 11px "JetBrains Mono"';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('LEMAH', (L.LMB_X1+L.LMB_X2)/2, L.Y.P5-18);
        ctx.fillText('ABANG', (L.LMB_X1+L.LMB_X2)/2, L.Y.P5-7);
        ctx.fillText('(LMB)', (L.LMB_X1+L.LMB_X2)/2, L.Y.P5+4);

        // Fan lines (approach tracks): TLM side
        ctx.strokeStyle = '#3a4a5a'; ctx.lineWidth = 1.5; ctx.setLineDash([3,6]);
        // 2 TLM tracks fan out to 4 CKR approach tracks
        ctx.beginPath(); ctx.moveTo(L.TLM_X2, L.Y.P1); ctx.lineTo(L.CKR_X1, L.Y.P1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(L.TLM_X2, L.Y.P2); ctx.lineTo(L.CKR_X1, L.Y.P2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(L.TLM_X2, L.Y.P2); ctx.lineTo(L.CKR_X1, L.Y.P3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(L.TLM_X2, L.Y.P2); ctx.lineTo(L.CKR_X1, L.Y.P4); ctx.stroke();
        // LMB side
        ctx.beginPath(); ctx.moveTo(L.LMB_X1, L.Y.P5); ctx.lineTo(L.CKR_X2, L.Y.P5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(L.LMB_X1, L.Y.P6); ctx.lineTo(L.CKR_X2, L.Y.P6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(L.LMB_X1, L.Y.P6); ctx.lineTo(L.CKR_X2, L.Y.P7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(L.LMB_X1, L.Y.P6); ctx.lineTo(L.CKR_X2, L.Y.P8); ctx.stroke();
        ctx.setLineDash([]);

        this._drawCikarangBlocks(ctx, blocks);
        this._drawCikarangSignals(ctx, signals);

        // Direction arrows
        this._arrow(ctx, 330, L.Y.P1-22, '→ CIKARANG', '#4fc3f7');
        this._arrow(ctx, 1050, L.Y.P5+22, '← LMB/JAKARTA', '#ff7043');
    }

    _drawCikarangBlocks(ctx, blocks) {
        const ids = Object.keys(blocks || {}).filter(id => (
            id.startsWith('APL_') || id.startsWith('CKR_PLAT') || id.startsWith('TLM_') || id.startsWith('LMB_')
        ));

        ids.forEach((id, idx) => {
            const b = blocks[id];
            if (!b) return;
            const occupied = !b.isFree;
            const preview = this.routePreview === id;
            const isPlatform = id.startsWith('CKR_PLAT');
            const h = isPlatform ? 24 : 18;
            const x = b.x1 + 3;
            const y = b.y - h / 2;
            const w = Math.max(20, b.x2 - b.x1 - 6);

            ctx.save();
            ctx.globalAlpha = isPlatform ? 0.72 : 0.52;
            ctx.fillStyle = occupied ? '#f0525238' : (preview ? '#2fd6ff33' : '#34d39918');
            ctx.strokeStyle = occupied ? '#f05252bb' : (preview ? '#2fd6ffdd' : '#34d39966');
            ctx.lineWidth = preview ? 2 : 1;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, isPlatform ? 5 : 4);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            const labelY = b.y + (idx % 2 === 0 ? -15 : 22);
            ctx.fillStyle = occupied ? '#f05252' : (preview ? '#2fd6ff' : '#8ea1b5');
            ctx.font = '8px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(id.replace('CKR_PLAT', 'J'), (b.x1 + b.x2) / 2, labelY);
        });
    }

    _drawCikarangSignals(ctx, signals) {
        const L = LAYOUT_CKR;
        const defs = [
            ['CKR_ENTRY_TLM', L.CKR_X1 - 28, L.Y.P2 - 22, 'IN TLM'],
            ['CKR_ENTRY_LMB', L.CKR_X2 + 28, L.Y.P6 + 22, 'IN LMB'],
            ['CKR_EXIT_LMB',  L.CKR_X2 - 20, L.Y.P6 - 22, 'OUT LMB'],
            ['CKR_EXIT_TLM',  L.CKR_X1 + 20, L.Y.P2 + 22, 'OUT TLM'],
        ];

        defs.forEach(([id, x, y, label]) => {
            const sig = signals[id];
            if (!sig) return;
            const color = ASPECT_COLORS[sig.aspect] || '#f44336';

            ctx.save();
            ctx.strokeStyle = '#6b7280';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, y + 8);
            ctx.lineTo(x, y + 24);
            ctx.stroke();

            ctx.fillStyle = '#101722';
            ctx.strokeStyle = '#8ea1b5';
            ctx.beginPath();
            ctx.arc(x, y, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.shadowColor = color;
            ctx.shadowBlur = 14;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            ctx.fillStyle = '#aab8c7';
            ctx.font = '8px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(label, x, y - 14);
        });
    }

    _drawTBStation(ctx, wesel) {
        const x1 = LAYOUT.TB_X1, x2 = LAYOUT.TB_X2;
        ctx.save();
        ctx.shadowColor = '#ffd54f';
        ctx.shadowBlur  = 22;
        ctx.fillStyle   = '#ffd54f12';
        ctx.strokeStyle = '#ffd54f80';
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.roundRect(x1, 68, x2 - x1, 360, 8);
        ctx.fill(); ctx.stroke();
        ctx.restore();

        ctx.fillStyle    = '#ffd54f';
        ctx.font         = 'bold 14px "JetBrains Mono", monospace';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('TAMBUN  (TB)', (x1 + x2) / 2, 74);

        // ── Physical Platforms (Pulau Peron) ──
        const sp = 60; // spacing from station edges
        const platW = x2 - x1 - (sp * 2);

        // Platform 1 (North)
        ctx.fillStyle = '#1e1e28';
        ctx.strokeStyle = '#2d2d3a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const p1y = (LAYOUT.Y.PLAT1 + LAYOUT.Y.PLAT2) / 2 - 12;
        ctx.roundRect(x1 + sp, p1y, platW, 24, 4);
        ctx.fill(); ctx.stroke();
        // Stairs 1
        ctx.fillStyle = '#ffb74dcc';
        ctx.fillRect(x1 + sp + platW/2 - 25, p1y, 50, 24);

        // Platform 2 (South)
        ctx.fillStyle = '#1e1e28';
        ctx.beginPath();
        const p2y = (LAYOUT.Y.PLAT3 + LAYOUT.Y.PLAT4) / 2 - 12;
        ctx.roundRect(x1 + sp, p2y, platW, 24, 4);
        ctx.fill(); ctx.stroke();
        // Stairs 2
        ctx.fillStyle = '#ffb74dcc';
        ctx.fillRect(x1 + sp + platW/2 - 25, p2y, 50, 24);

        // Platform labels
        const platLabels = [
            ['JALUR 1', LAYOUT.Y.PLAT1, '#4fc3f7'],
            ['JALUR 2', LAYOUT.Y.PLAT2, '#4fc3f7'],
            ['JALUR 4', LAYOUT.Y.PLAT4, '#ffb74d'],
            ['JALUR 3', LAYOUT.Y.PLAT3, '#ffb74d'],
        ];
        ctx.font = 'bold 10px monospace';
        for (const [lbl, y, clr] of platLabels) {
            ctx.fillStyle = clr + 'cc';
            ctx.textAlign = 'left';
            ctx.fillText(lbl, x1 + 8, y - 14);
        }
    }

    // ── Tracks ──────────────────────────────────────────────────────────────
    _drawTracks(ctx) {
        const trackDefs = [
            // [y, x_from, x_to, color]
            // Track A (CIKARANG) main — full width
            [LAYOUT.Y.PLAT2, LAYOUT.BKST_X2, LAYOUT.CIT_X1, '#334466'],
            // Track A siding — only inside TB
            [LAYOUT.Y.PLAT1, LAYOUT.TB_X1 + 20, LAYOUT.TB_X2 - 20, '#334466'],
            // Track B (JAKARTA) main — full width
            [LAYOUT.Y.PLAT4, LAYOUT.BKST_X2, LAYOUT.CIT_X1, '#443322'],
            // Track B siding — only inside TB
            [LAYOUT.Y.PLAT3, LAYOUT.TB_X1 + 20, LAYOUT.TB_X2 - 20, '#443322'],
        ];

        for (const [y, x1, x2, color] of trackDefs) {
            // Rail sleepers
            ctx.strokeStyle = '#1e2a3a';
            ctx.lineWidth   = 12;
            ctx.setLineDash([6, 14]);
            ctx.beginPath();
            ctx.moveTo(x1, y); ctx.lineTo(x2, y);
            ctx.stroke();

            // Rail lines
            ctx.setLineDash([]);
            ctx.strokeStyle = color;
            ctx.lineWidth   = 3;
            ctx.beginPath();
            ctx.moveTo(x1, y - 4); ctx.lineTo(x2, y - 4);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x1, y + 4); ctx.lineTo(x2, y + 4);
            ctx.stroke();
        }

        // Direction arrows
        this._arrow(ctx, 300, LAYOUT.Y.PLAT2 - 28, '→ CIKARANG', '#4fc3f7');
        this._arrow(ctx, 1100, LAYOUT.Y.PLAT4 + 20, '← JAKARTA',  '#ffb74d');
    }

    // ── Wesel / Switch Geometry ─────────────────────────────────────────────
    // Draws the actual diagonal rail lines at every switch point of TB.
    // 4 switch points total:
    //   [L] BKST-entry (WESEL_A) : Track A main→siding diverge (left side of TB)
    //   [L] BKST-exit  (WESEL_B) : Track B siding→main merge   (left side of TB)
    //   [R] CIT-entry  (WESEL_B) : Track B main→siding diverge (right side of TB)
    //   [R] CIT-exit   (WESEL_A) : Track A siding→main merge   (right side of TB)
    _drawSwitchGeometry(ctx, wesel) {
        const L  = LAYOUT;
        const Y  = L.Y;
        // How far (px) the diagonal spreads horizontally before reaching the siding Y
        const spread = 55;

        const stA = wesel.get('WESEL_A'); // 'LURUS' | 'BELOK'
        const stB = wesel.get('WESEL_B');

        // ── LEFT SIDE of TB (x = TB_X1) ─────────────────────────────────────
        // [A-entry] Track A (CIKARANG) enters from left on Plat2 (main).
        //   → branch down to Plat1 (siding) via diagonal
        this._drawSwitchRail(
            ctx,
            L.TB_X1,          Y.PLAT2,   // branch start on main track
            L.TB_X1 + spread, Y.PLAT1,   // branch end on siding
            '#4a6080',
            stA === 'BELOK'              // highlight if this path is ACTIVE
        );

        // [B-exit] Track B (JAKARTA) exits to left from Plat4 (main).
        //   ← Plat3 (siding) merges up to main via diagonal
        this._drawSwitchRail(
            ctx,
            L.TB_X1 + spread, Y.PLAT3,   // siding end inside TB
            L.TB_X1,          Y.PLAT4,   // merge point on main
            '#6b4a30',
            stB === 'BELOK'
        );

        // ── RIGHT SIDE of TB (x = TB_X2) ────────────────────────────────────
        // [B-entry] Track B (JAKARTA) enters from right on Plat4 (main).
        //   → branch down to Plat3 (siding) via diagonal
        this._drawSwitchRail(
            ctx,
            L.TB_X2,          Y.PLAT4,   // branch start on main
            L.TB_X2 - spread, Y.PLAT3,   // branch end on siding
            '#6b4a30',
            stB === 'BELOK'
        );

        // [A-exit] Track A (CIKARANG) exits to right from Plat2 (main).
        //   ← Plat1 (siding) merges up to main via diagonal
        this._drawSwitchRail(
            ctx,
            L.TB_X2 - spread, Y.PLAT1,   // siding end inside TB
            L.TB_X2,          Y.PLAT2,   // merge point on main
            '#4a6080',
            stA === 'BELOK'
        );
    }

    /**
     * Draw a single switch rail pair (2 parallel rails + sleepers) between two points.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x1 / y1  start point
     * @param {number} x2 / y2  end point
     * @param {string} railColor  base track color
     * @param {boolean} active   whether this diverging path is currently selected (BELOK)
     */
    _drawSwitchRail(ctx, x1, y1, x2, y2, railColor, active) {
        const dx   = x2 - x1;
        const dy   = y2 - y1;
        const len  = Math.sqrt(dx * dx + dy * dy);
        if (len < 1) return;

        const ux = dx / len; // unit along track
        const uy = dy / len;
        const nx = -uy * 4;  // perpendicular offset (half rail gauge = 4px)
        const ny =  ux * 4;

        // ── Sleepers (bantalan): short lines perpendicular to diagonal ──────
        const sleeperGap = 13; // px between sleepers along diagonal
        const count      = Math.max(1, Math.floor(len / sleeperGap));
        ctx.strokeStyle  = '#1c2535';
        ctx.lineWidth    = 8;
        ctx.lineCap      = 'round';
        for (let i = 0; i <= count; i++) {
            const t  = i / count;
            const sx = x1 + t * dx;
            const sy = y1 + t * dy;
            ctx.beginPath();
            // Sleeper extends 6px each side of the rail pair
            ctx.moveTo(sx + nx * 1.8, sy + ny * 1.8);
            ctx.lineTo(sx - nx * 1.8, sy - ny * 1.8);
            ctx.stroke();
        }

        // ── Rail lines ────────────────────────────────────────────────────────
        const color  = active ? '#7eb8e0' : railColor; // brighter when BELOK active
        const glow   = active ? 8 : 0;
        ctx.lineCap  = 'round';
        ctx.lineWidth = 3;

        ctx.save();
        if (active) {
            ctx.shadowColor = '#7eb8e0';
            ctx.shadowBlur  = glow;
        }

        // Rail 1 (positive side)
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(x1 + nx, y1 + ny);
        ctx.lineTo(x2 + nx, y2 + ny);
        ctx.stroke();

        // Rail 2 (negative side)
        ctx.beginPath();
        ctx.moveTo(x1 - nx, y1 - ny);
        ctx.lineTo(x2 - nx, y2 - ny);
        ctx.stroke();

        ctx.restore();
    }

    _arrow(ctx, x, y, txt, color) {
        ctx.fillStyle    = color + '99';
        ctx.font         = '10px monospace';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, x, y);
    }

    // ── Block visualisation ─────────────────────────────────────────────────
    _drawBlocks(ctx, blocks) {
        const trackBlocks = ['B1_A','B2_A','B5_A','B6_A','B1_B','B2_B','B5_B','B6_B'];
        for (const id of trackBlocks) {
            const b = blocks[id];
            if (!b) continue;
            const occupied = !b.isFree;
            ctx.save();
            ctx.globalAlpha = 0.55;
            ctx.fillStyle   = occupied ? '#f4433640' : '#4caf5020';
            ctx.strokeStyle = occupied ? '#f44336aa' : '#4caf5055';
            ctx.lineWidth   = 1;
            ctx.beginPath();
            ctx.rect(b.x1 + 2, b.y - 16, b.x2 - b.x1 - 4, 32);
            ctx.fill(); ctx.stroke();
            ctx.restore();

            // Block ID label
            ctx.fillStyle    = occupied ? '#f44336' : '#4caf50';
            ctx.font         = '9px monospace';
            ctx.textAlign    = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(id, (b.x1 + b.x2) / 2, b.y - 18);
        }
    }

    // ── Signals ─────────────────────────────────────────────────────────────
    _drawSignals(ctx, signals) {
        const defs = [
            // [signalId, x, y, label]
            ['BKST_EXIT',  195, LAYOUT.Y.PLAT2 - 30, 'SIG OUT'],
            ['TB_ENTRY_A', 545, LAYOUT.Y.PLAT2 - 30, 'SINMAS TB CIT'],
            ['TB_EXIT_1',  920, LAYOUT.Y.PLAT1 - 28, 'SINYAL JALUR 1'],
            ['TB_EXIT_2',  920, LAYOUT.Y.PLAT2 - 28, 'SINYAL JALUR 2'],
            ['CIT_ENTRY', 1245, LAYOUT.Y.PLAT2 - 30, 'SIG IN'],
            ['CIT_EXIT',  1245, LAYOUT.Y.PLAT4 - 30, 'SIG OUT'],
            ['TB_ENTRY_B', 945, LAYOUT.Y.PLAT4 - 30, 'SINMAS TB BKST'],
            ['TB_EXIT_3',  600, LAYOUT.Y.PLAT3 - 28, 'SINYAL JALUR 3'],
            ['TB_EXIT_4',  600, LAYOUT.Y.PLAT4 - 28, 'SINYAL JALUR 4'],
            ['BKST_ENTRY', 195, LAYOUT.Y.PLAT4 - 30, 'SIG IN'],
        ];

        for (const [id, x, y, lbl] of defs) {
            const sig   = signals[id];
            if (!sig) continue;
            const color = ASPECT_COLORS[sig.aspect];

            // Mast
            ctx.strokeStyle = '#556';
            ctx.lineWidth   = 2;
            ctx.beginPath();
            ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 24);
            ctx.stroke();

            // Head (outer ring)
            ctx.beginPath();
            ctx.arc(x, y, 9, 0, Math.PI * 2);
            ctx.fillStyle = '#1a1a2a';
            ctx.fill();
            ctx.strokeStyle = '#555';
            ctx.lineWidth = 1;
            ctx.stroke();

            // Glow + fill
            ctx.save();
            ctx.shadowColor = color;
            ctx.shadowBlur  = 12;
            ctx.beginPath();
            ctx.arc(x, y, 6, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.restore();

            // Label
            ctx.fillStyle    = '#aaa';
            ctx.font         = '8px monospace';
            ctx.textAlign    = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(lbl, x, y - 12);

            // Manual badge
            if (sig.isManual) {
                ctx.fillStyle = '#ffd54fcc';
                ctx.font      = '7px monospace';
                ctx.fillText('M', x, y - 20);
            }
        }
    }

    // ── Wesel Indicators (at actual branch points on track) ─────────────────
    // WESEL_A: controls Jalur 1 / Jalur 2 (Track A, CIKARANG)
    //   Branch points: left=(TB_X1, PLAT2) and right=(TB_X2, PLAT2)
    // WESEL_B: controls Jalur 3 / Jalur 4 (Track B, JAKARTA)
    //   Branch points: left=(TB_X1, PLAT4) and right=(TB_X2, PLAT4)
    _drawWesel(ctx, wesel) {
        const L  = LAYOUT;
        const Y  = L.Y;
        const sp = 55; // same spread as _drawSwitchGeometry
        const stA = wesel.get('WESEL_A');
        const stB = wesel.get('WESEL_B');

        // WESEL_A (Arah CIT) — 2 branch points (left entry + right exit for Track A)
        // LEFT:  main entry at (TB_X1, PLAT2) → siding goes to (TB_X1+sp, PLAT1)
        this._drawWeselDot(ctx, L.TB_X1, Y.PLAT2, 'CIT', stA,
            stA === 'BELOK' ? [L.TB_X1 + sp, Y.PLAT1] : null,
            'right-below');
        // RIGHT: siding exit at (TB_X2-sp, PLAT1) → merges to (TB_X2, PLAT2)
        this._drawWeselDot(ctx, L.TB_X2, Y.PLAT2, 'CIT', stA,
            stA === 'BELOK' ? [L.TB_X2 - sp, Y.PLAT1] : null,
            'left-below');

        // WESEL_B (Arah BKST) — 2 branch points (right entry + left exit for Track B)
        // RIGHT: main entry at (TB_X2, PLAT4) → siding goes to (TB_X2-sp, PLAT3)
        this._drawWeselDot(ctx, L.TB_X2, Y.PLAT4, 'BKST', stB,
            stB === 'BELOK' ? [L.TB_X2 - sp, Y.PLAT3] : null,
            'left-above');
        // LEFT:  siding exit at (TB_X1+sp, PLAT3) → merges to (TB_X1, PLAT4)
        this._drawWeselDot(ctx, L.TB_X1, Y.PLAT4, 'BKST', stB,
            stB === 'BELOK' ? [L.TB_X1 + sp, Y.PLAT3] : null,
            'right-above');
    }

    /**
     * Draw a compact wesel indicator dot at a physical switch branch point.
     * @param {number} x / y      Center of the branch point on the track
     * @param {string} label      'A' | 'B'
     * @param {string} state      'LURUS' | 'BELOK'
     * @param {Array|null} sidingPt  [sx, sy] — position of siding diverge end (for arrow)
     * @param {string} textPos    where to put the label text ('right-below', 'left-above', ...)
     */
    _drawWeselDot(ctx, x, y, label, state, sidingPt, textPos) {
        const isLurus = state === 'LURUS';
        const color   = isLurus ? '#4caf50' : '#ff9800';
        const R       = 8; // dot radius

        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur  = isLurus ? 8 : 16;

        // ── Outer ring ──────────────────────────────────────────────────────
        ctx.beginPath();
        ctx.arc(x, y, R + 2, 0, Math.PI * 2);
        ctx.fillStyle = '#0d0d12';
        ctx.fill();
        ctx.strokeStyle = color + '60';
        ctx.lineWidth   = 1;
        ctx.stroke();

        // ── Filled dot ──────────────────────────────────────────────────────
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();

        // ── Center symbol ────────────────────────────────────────────────────
        ctx.fillStyle    = '#000';
        ctx.font         = label.length > 1 ? 'bold 6px monospace' : 'bold 9px monospace';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y);

        ctx.restore();

        // ── Arrow line toward siding point (when BELOK) ──────────────────────
        if (sidingPt) {
            const [sx, sy] = sidingPt;
            ctx.save();
            ctx.shadowColor = color;
            ctx.shadowBlur  = 6;
            ctx.strokeStyle = color + 'cc';
            ctx.lineWidth   = 2;
            ctx.setLineDash([4, 5]);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(sx, sy);
            ctx.stroke();
            ctx.setLineDash([]);

            // Arrowhead at siding point
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(sx, sy, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // ── Small state label (positioned around the dot) ────────────────────
        const [tx, ty, align] = this._weselLabelPos(x, y, textPos);
        ctx.fillStyle    = color;
        ctx.font         = 'bold 8px monospace';
        ctx.textAlign    = align;
        ctx.textBaseline = 'middle';
        ctx.fillText(`W${label}:${state}`, tx, ty);
    }

    /** Calculate label position and alignment based on textPos string */
    _weselLabelPos(x, y, pos) {
        switch (pos) {
            case 'right-below': return [x + 14, y + 14, 'left'];
            case 'left-below':  return [x - 14, y + 14, 'right'];
            case 'right-above': return [x + 14, y - 14, 'left'];
            case 'left-above':  return [x - 14, y - 14, 'right'];
            default:            return [x,       y - 18, 'center'];
        }
    }


    // ── Clock ───────────────────────────────────────────────────────────────
    _drawSimClock(ctx, engine) {
        const txt = engine.getTimeStr();
        ctx.save();
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur  = 14;
        ctx.fillStyle   = '#00e5ff';
        ctx.font        = 'bold 20px "JetBrains Mono", monospace';
        ctx.textAlign   = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`⏱ ${txt}  ×${engine.speedMult}`, this.W - 12, this.H - 10);
        ctx.restore();
    }
}

window.CanvasRenderer = CanvasRenderer;
