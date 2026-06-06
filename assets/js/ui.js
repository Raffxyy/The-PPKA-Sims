/**
 * PPKA Simulator - Dashboard UI Manager
 * Handles dashboard controls, map-aware panels, train cards, event timeline,
 * toasts, modal reset, and keyboard shortcuts.
 */

class UIManager {
    constructor(engine, signals, wesel, audio, onLog) {
        this.engine = engine;
        this.signals = signals;
        this.wesel = wesel;
        this.audio = audio;
        this.onLog = onLog;
        this._logEntries = [];
        this._trains = [];
        this._blocks = {};
        this._activeRoute = null;
        this._currentMap = window.CURRENT_MAP || 'tambun';

        this._bindControls();
        this._bindAudioIndicator();
        this.setMap(this._currentMap);
    }

    setBlocks(blocks) {
        this._blocks = blocks || {};
        this._renderRoutePresets();
    }

    setMap(mapType) {
        this._currentMap = mapType || 'tambun';
        this._activeRoute = null;
        this._updateMapLabels();
        this._renderSignalControls();
        this._renderWeselControls();
        this._renderRoutePresets();
    }

    showToast(message, type = 'info') {
        const stack = document.getElementById('toast-stack');
        if (!stack) return;
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        stack.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(8px)';
            setTimeout(() => toast.remove(), 180);
        }, 3200);
    }

    _bindControls() {
        document.querySelectorAll('.speed-btn').forEach(btn => {
            btn.addEventListener('click', () => this._setSpeedFromButton(btn));
        });

        const playBtn = document.getElementById('btn-top-play') || document.getElementById('btn-pause');
        if (playBtn) {
            playBtn.addEventListener('click', () => this._togglePause());
        }

        const resetBtn = document.getElementById('btn-reset-sim');
        if (resetBtn) resetBtn.addEventListener('click', () => this._openResetModal());

        const cancelReset = document.getElementById('btn-cancel-reset');
        if (cancelReset) cancelReset.addEventListener('click', () => this._closeResetModal());

        const confirmReset = document.getElementById('btn-confirm-reset');
        if (confirmReset) {
            confirmReset.addEventListener('click', () => {
                this.showToast('Reset simulasi...', 'warning');
                window.location.reload();
            });
        }

        const setTimeBtn = document.getElementById('btn-set-time');
        const timeInput = document.getElementById('time-input');
        if (setTimeBtn && timeInput) {
            setTimeBtn.addEventListener('click', () => this._jumpToTime(timeInput.value));
        }

        document.querySelectorAll('.quick-time-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (timeInput) timeInput.value = btn.dataset.time;
                this._jumpToTime(btn.dataset.time);
            });
        });

        setInterval(() => {
            this._signalDefs().forEach(def => this._updateSignalControl(def.id));
        }, 250);

        window.addEventListener('cikarangPlatformSelected', (e) => {
            const { platform, meta, occupiedBy, occupied } = e.detail;
            const label = meta?.label || platform;
            const role = meta?.role || 'Jalur Cikarang';
            const status = occupied ? `Terisi ${occupiedBy || 'kereta'}` : 'Kosong';
            this.showToast(`${label}: ${role}. Status: ${status}`, occupied ? 'warning' : 'info');
        });

        document.addEventListener('keydown', (e) => this._handleShortcut(e));
    }

    _setSpeedFromButton(btn) {
        const mult = parseInt(btn.dataset.speed, 10);
        if (!Number.isFinite(mult)) return;
        this.engine.setSpeed(mult);
        document.querySelectorAll('.speed-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.showToast(`Kecepatan simulasi ${mult}x`, 'info');
    }

    _setSpeed(mult) {
        const btn = document.querySelector(`.speed-btn[data-speed="${mult}"]`);
        if (btn) this._setSpeedFromButton(btn);
    }

    _togglePause() {
        this.engine.pause();
        const isPaused = this.engine.paused;
        this._updateRunState();
        this.showToast(isPaused ? 'Simulasi dijeda' : 'Simulasi berjalan', isPaused ? 'warning' : 'success');
        if (this.onLog) this.onLog('INFO', isPaused ? 'Simulasi dijeda' : 'Simulasi dilanjutkan');
    }

    _openResetModal() {
        const modal = document.getElementById('reset-modal');
        if (modal) modal.classList.remove('hidden');
    }

    _closeResetModal() {
        const modal = document.getElementById('reset-modal');
        if (modal) modal.classList.add('hidden');
    }

    _handleShortcut(e) {
        const tag = (e.target && e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

        if (e.code === 'Space') {
            e.preventDefault();
            this._togglePause();
        } else if (e.key === 'r' || e.key === 'R') {
            this._openResetModal();
        } else if (e.key === '1') {
            this._setSpeed(1);
        } else if (e.key === '2') {
            this._setSpeed(2);
        } else if (e.key === '4') {
            this._setSpeed(4);
        } else if (e.key === 'Escape') {
            this._closeResetModal();
        }
    }

    _jumpToTime(value) {
        if (!value) return;
        const parts = value.split(':');
        if (parts.length < 2) return;
        const h = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        if (!Number.isFinite(h) || !Number.isFinite(m)) return;
        const totalSecs = (h * 3600) + (m * 60);
        window.dispatchEvent(new CustomEvent('timeJumpRequested', {
            detail: { targetSecs: totalSecs }
        }));
        this.showToast(`Lompat waktu ke ${value}`, 'warning');
    }

    _updateMapLabels() {
        const isCkr = this._currentMap === 'cikarang';
        const title = isCkr ? 'DAOP B: LMB-CKR-TLM' : 'DAOP A: BKST-TB-CIT';
        const panelTitle = isCkr ? 'Cikarang Dispatch' : 'Tambun Dispatch';
        const panelSub = isCkr
            ? 'Route matrix CKR, sinyal masuk/keluar, dan Jalur 1-8.'
            : 'Sinyal TB, wesel masuk, dan route Jalur 1-4.';

        this._setText('map-title', title);
        this._setText('panel-map-title', panelTitle);
        this._setText('panel-map-subtitle', panelSub);

        const weselPanel = document.getElementById('wesel-panel');
        if (weselPanel) weselPanel.style.display = isCkr ? 'none' : '';
    }

    _signalDefs() {
        if (this._currentMap === 'cikarang') {
            return [
                { id: 'CKR_ENTRY_JKT', label: 'Entry Jakarta', meta: 'Masuk CKR dari Jakarta/Bekasi' },
                { id: 'CKR_ENTRY_LMA', label: 'Entry Lemahabang', meta: 'Masuk CKR dari Lemahabang/Cikampek' },
                { id: 'CKR_EXIT_JKT', label: 'Exit Jakarta', meta: 'Keluar CKR ke Jakarta/Bekasi' },
                { id: 'CKR_EXIT_LMA', label: 'Exit Lemahabang', meta: 'Keluar CKR ke Lemahabang/Cikampek' },
            ];
        }
        return [
            { id: 'TB_ENTRY_A', label: 'Sinmas TB CIT', meta: 'Masuk Tambun dari BKST' },
            { id: 'TB_ENTRY_B', label: 'Sinmas TB BKST', meta: 'Masuk Tambun dari CIT' },
            { id: 'TB_EXIT_1', label: 'Sinyal Jalur 1', meta: 'Keluar Jalur 1' },
            { id: 'TB_EXIT_2', label: 'Sinyal Jalur 2', meta: 'Keluar Jalur 2' },
            { id: 'TB_EXIT_3', label: 'Sinyal Jalur 3', meta: 'Keluar Jalur 3' },
            { id: 'TB_EXIT_4', label: 'Sinyal Jalur 4', meta: 'Keluar Jalur 4' },
        ];
    }

    _renderSignalControls() {
        const root = document.getElementById('signal-control-list');
        if (!root) return;
        root.innerHTML = this._signalDefs().map(def => this._signalControlTemplate(def)).join('');

        this._signalDefs().forEach(def => {
            const sig = this.signals.get(def.id);
            sig?.onChange(() => this._updateSignalControl(def.id));
            this._updateSignalControl(def.id);
        });

        root.querySelectorAll('.aspect-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const sigId = btn.dataset.signal;
                const aspect = btn.dataset.aspect;
                const sig = this.signals.get(sigId);
                if (!sig || sig.isOnCooldown) {
                    this.showToast(`${sigId} sedang terkunci`, 'warning');
                    return;
                }
                if (this.signals.setManualAspect) {
                    this.signals.setManualAspect(sigId, aspect);
                } else {
                    this.signals.toggleManual(sigId);
                }
                this._updateSignalControl(sigId);
                this.showToast(`${sigId} -> ${aspect}`, aspect === 'RED' ? 'danger' : 'success');
            });
        });
    }

    _signalControlTemplate(def) {
        return `<div class="signal-control" data-signal="${def.id}">
            <div class="signal-headline">
                <div>
                    <div class="signal-name">${this._escape(def.label)}</div>
                    <div class="signal-meta">${this._escape(def.meta)}</div>
                </div>
                <span class="aspect-badge badge-red" data-role="badge">RED</span>
            </div>
            <div class="aspect-row">
                <span class="signal-lamp red" data-role="lamp"></span>
                <div class="aspect-buttons">
                    <button class="aspect-btn" data-signal="${def.id}" data-aspect="RED">Merah</button>
                    <button class="aspect-btn" data-signal="${def.id}" data-aspect="YELLOW">Kuning</button>
                    <button class="aspect-btn" data-signal="${def.id}" data-aspect="GREEN">Hijau</button>
                </div>
            </div>
        </div>`;
    }

    _updateSignalControl(sigId) {
        const box = document.querySelector(`.signal-control[data-signal="${sigId}"]`);
        const sig = this.signals.get(sigId);
        if (!box || !sig) return;

        const aspect = sig.aspect || 'RED';
        const lower = aspect.toLowerCase();
        const locked = sig.isOnCooldown;
        const remaining = locked ? Math.ceil((sig.cooldownUntil - Date.now()) / 1000) : 0;

        box.classList.toggle('locked', locked);
        const lamp = box.querySelector('[data-role="lamp"]');
        if (lamp) lamp.className = `signal-lamp ${lower}`;

        const badge = box.querySelector('[data-role="badge"]');
        if (badge) {
            const color = aspect === 'GREEN' ? 'badge-green' : aspect === 'YELLOW' ? 'badge-yellow' : 'badge-red';
            badge.className = `aspect-badge ${locked ? 'state-warning' : color}`;
            badge.textContent = locked ? `LOCKED ${remaining}s` : aspect;
        }

        box.querySelectorAll('.aspect-btn').forEach(btn => {
            btn.disabled = locked;
            btn.classList.toggle('active', btn.dataset.aspect === aspect);
        });
    }

    _renderWeselControls() {
        const root = document.getElementById('wesel-control-list');
        if (!root) return;
        if (this._currentMap === 'cikarang') {
            root.innerHTML = '';
            return;
        }

        const defs = [
            { id: 'WESEL_A', label: 'Wesel A', meta: 'BKST -> TB, Jalur 1/2' },
            { id: 'WESEL_B', label: 'Wesel B', meta: 'CIT -> TB, Jalur 3/4' },
        ];

        root.innerHTML = defs.map(def => `<div class="wesel-control" data-wesel="${def.id}">
            <div class="wesel-headline">
                <div>
                    <div class="wesel-name">${def.label}</div>
                    <div class="wesel-meta">${def.meta}</div>
                </div>
                <span class="state-badge state-success" data-role="badge">NORMAL</span>
            </div>
            <div class="wesel-buttons">
                <button class="wesel-toggle" data-wesel="${def.id}" data-state="LURUS">Normal</button>
                <button class="wesel-toggle" data-wesel="${def.id}" data-state="BELOK">Belok</button>
            </div>
        </div>`).join('');

        defs.forEach(def => {
            this._updateWeselControl(def.id);
            this.wesel.onChange((id) => {
                if (id === def.id) this._updateWeselControl(def.id);
            });
        });

        root.querySelectorAll('.wesel-toggle').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.wesel;
                const state = btn.dataset.state;
                if (this.wesel.setState) this.wesel.setState(id, state);
                else if (this.wesel.get(id) !== state) this.wesel.toggle(id);
                this._updateWeselControl(id);
                this.showToast(`${id} -> ${state === 'LURUS' ? 'Normal' : 'Belok'}`, 'info');
            });
        });
    }

    _updateWeselControl(weselId) {
        const box = document.querySelector(`.wesel-control[data-wesel="${weselId}"]`);
        if (!box) return;
        const state = this.wesel.get(weselId) || 'LURUS';
        const badge = box.querySelector('[data-role="badge"]');
        if (badge) {
            badge.textContent = state === 'LURUS' ? 'NORMAL' : 'BELOK';
            badge.className = `state-badge ${state === 'LURUS' ? 'state-success' : 'state-warning'}`;
        }
        box.querySelectorAll('.wesel-toggle').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.state === state);
        });
    }

    _routeDefs() {
        if (window.MAP_ROUTE_PRESETS && window.MAP_ROUTE_PRESETS[this._currentMap]) {
            return window.MAP_ROUTE_PRESETS[this._currentMap];
        }
        if (this._currentMap === 'cikarang') {
            return Array.from({ length: 8 }, (_, i) => ({
                id: `CKR_PLAT${i + 1}`,
                label: `Jalur ${i + 1}`,
                platform: `CKR_PLAT${i + 1}`,
                direction: 'BOTH',
                desc: 'CKR'
            }));
        }
        return [
            { id: 'TB_PLAT1', label: 'Jalur 1', platform: 'TB_PLAT1', direction: 'CIKARANG', desc: 'Siding arah CKR' },
            { id: 'TB_PLAT2', label: 'Jalur 2', platform: 'TB_PLAT2', direction: 'CIKARANG', desc: 'Utama arah CKR' },
            { id: 'TB_PLAT3', label: 'Jalur 3', platform: 'TB_PLAT3', direction: 'JAKARTA', desc: 'Siding arah JKT' },
            { id: 'TB_PLAT4', label: 'Jalur 4', platform: 'TB_PLAT4', direction: 'JAKARTA', desc: 'Utama arah JKT' },
        ];
    }

    _renderRoutePresets() {
        const root = document.getElementById('route-preset-grid');
        if (!root) return;
        const defs = this._routeDefs();
        root.innerHTML = defs.map(def => this._routeButtonTemplate(def)).join('');
        root.querySelectorAll('.route-btn').forEach(btn => {
            btn.addEventListener('click', () => this._handleRoutePreset(btn.dataset.route));
        });
        this._updateRouteStates();
    }

    _routeButtonTemplate(def) {
        return `<button class="route-btn" data-route="${def.id}">
            <span class="route-title">${this._escape(def.label)}</span>
            <span class="route-sub">${this._escape(def.desc || def.platform)}</span>
            <span class="route-state route-safe" data-role="state">AMAN</span>
        </button>`;
    }

    _handleRoutePreset(routeId) {
        const def = this._routeDefs().find(r => r.id === routeId);
        if (!def) return;
        const routeState = this._getRouteState(def);

        if (routeState.key === 'occupied') {
            this.showToast(`${def.label} sedang terpakai`, 'warning');
        } else if (routeState.key === 'conflict') {
            this.showToast(`${def.label} konflik dengan blok aktif`, 'danger');
        } else if (routeState.key === 'locked') {
            this.showToast(`${def.label} sedang terkunci`, 'warning');
        }

        this._activeRoute = routeId;

        if (this._currentMap === 'tambun') {
            if (def.platform === 'TB_PLAT1') this.wesel.setState?.('WESEL_A', 'BELOK');
            if (def.platform === 'TB_PLAT2') this.wesel.setState?.('WESEL_A', 'LURUS');
            if (def.platform === 'TB_PLAT3') this.wesel.setState?.('WESEL_B', 'BELOK');
            if (def.platform === 'TB_PLAT4') this.wesel.setState?.('WESEL_B', 'LURUS');
        }

        window.dispatchEvent(new CustomEvent('routePresetRequested', {
            detail: {
                map: this._currentMap,
                routeId: def.id,
                origin: def.origin || null,
                platform: def.platform,
                direction: def.direction || 'BOTH',
                routePath: def.routePath || null
            }
        }));

        this._updateRouteStates();
        this.showToast(`${def.label} dipilih`, routeState.key === 'safe' ? 'success' : routeState.toastType);
    }

    _getRouteState(def) {
        const path = Array.isArray(def.routePath) && def.routePath.length ? def.routePath : [def.platform];
        const routeBlocks = path.map(id => this._blocks[id]).filter(Boolean);
        const platformBlock = this._blocks[def.platform];
        const locked = Boolean(def.locked) || routeBlocks.some(b => b.locked || b.isLocked);
        const occupiedPlatform = platformBlock && !platformBlock.isFree;
        const occupiedRoute = routeBlocks.some(b => b !== platformBlock && !b.isFree);

        if (locked) return { key: 'locked', text: 'LOCKED', className: 'route-locked', toastType: 'warning' };
        if (occupiedRoute) return { key: 'conflict', text: 'KONFLIK', className: 'route-conflict', toastType: 'danger' };
        if (occupiedPlatform) return { key: 'occupied', text: 'TERPAKAI', className: 'route-occupied', toastType: 'warning' };
        return { key: 'safe', text: 'AMAN', className: 'route-safe', toastType: 'success' };
    }

    _updateRouteStates() {
        document.querySelectorAll('.route-btn').forEach(btn => {
            const routeId = btn.dataset.route;
            const def = this._routeDefs().find(r => r.id === routeId);
            if (!def) return;
            const routeState = this._getRouteState(def);
            const state = btn.querySelector('[data-role="state"]');
            btn.classList.toggle('active', this._activeRoute === routeId);
            if (state) {
                state.className = `route-state ${routeState.className}`;
                state.textContent = routeState.text;
            }
        });
    }

    _bindAudioIndicator() {
        this.audio.onPlayEvent(name => {
            const el = document.getElementById('now-playing');
            if (!el) return;
            el.textContent = name.replace(/_/g, ' ');
            el.classList.add('playing');
            setTimeout(() => {
                el.classList.remove('playing');
                el.textContent = 'Audio idle';
            }, 4000);
        });
    }

    log(type, message, simTimeStr) {
        let eventType = type || 'INFO';
        let eventMessage = message;
        if (message === undefined) {
            eventMessage = type;
            eventType = 'INFO';
        }
        this._logEntries.unshift({
            type: eventType,
            message: eventMessage || '',
            time: simTimeStr || this.engine.getTimeStr()
        });
        if (this._logEntries.length > 120) this._logEntries.pop();
        this._renderLog();

        if (['WARN', 'CONFLICT', 'DANGER'].includes(eventType)) {
            this.showToast(String(eventMessage || ''), eventType === 'WARN' ? 'warning' : 'danger');
        }
    }

    _renderLog() {
        const el = document.getElementById('event-log');
        if (!el) return;
        el.innerHTML = this._logEntries.map(e => {
            const colorClass = {
                INFO: 'log-info',
                SUCCESS: 'log-success',
                WARN: 'log-warn',
                AUDIO: 'log-audio',
                CONFLICT: 'log-conflict',
                DANGER: 'log-danger',
            }[e.type] || 'log-info';
            return `<div class="log-entry ${colorClass}">
                <span class="log-time">${this._escape(e.time)}</span>
                <span class="log-msg">${this._escape(e.message)}</span>
            </div>`;
        }).join('');
        el.scrollTop = 0;
    }

    updateClock(timeStr) {
        this._setText('sim-clock', timeStr);
        this._updateRunState();
    }

    updateScore(score, highScore) {
        this._setText('current-score', score);
        this._setText('high-score', highScore);
    }

    updateTimeline(trains) {
        this._trains = trains || [];
        this._setText('active-train-count', this._trains.filter(t => t.spawned && !t.isCompleted).length);
        this._renderTrainCards();
        this._updateRouteStates();
    }

    _renderTrainCards() {
        const el = document.getElementById('active-train-list');
        if (!el) return;
        const active = this._trains.filter(t => t.spawned && !t.isCompleted);
        if (active.length === 0) {
            el.innerHTML = '<div class="train-card empty">Belum ada kereta aktif</div>';
            return;
        }
        el.innerHTML = active.map(t => {
            const statusClass = t.isTrouble ? 'train-late' : t.isStopped ? 'train-stop' : 'train-run';
            const statusText = t.isTrouble ? 'GANGGUAN' : t.isStopped ? 'MENUNGGU' : 'JALAN';
            const dwell = t.currentBlock && (window.ALL_PLATFORM_IDS || []).includes(t.currentBlock.id)
                ? Math.max(0, Math.round(t.blockExitTime - this.engine.simTime))
                : null;
            return `<article class="train-card">
                <div class="train-card-head">
                    <div>
                        <div class="train-code">${this._escape(t.kodeKa)}</div>
                        <div class="train-meta">${this._escape(t.tipe)} / ${this._escape(t.direction)}</div>
                    </div>
                    <span class="train-status ${statusClass}">${statusText}</span>
                </div>
                <div class="train-fields">
                    <div class="train-field">Blok<strong>${this._escape(t.currentBlock?.id || '-')}</strong></div>
                    <div class="train-field">Jalur<strong>${this._escape(t.assignedPlatform || '-')}</strong></div>
                    <div class="train-field">Delay<strong>${Math.round(t.delayedSec || 0)}s</strong></div>
                    <div class="train-field">Dwell<strong>${dwell === null ? '-' : `${dwell}s`}</strong></div>
                </div>
            </article>`;
        }).join('');
    }

    updateInspector(train) {
        const panel = document.getElementById('train-inspector');
        if (!panel) return;

        if (!train) {
            panel.classList.add('hidden');
            return;
        }

        panel.classList.remove('hidden');
        this._setText('hud-id', train.kodeKa);
        this._setText('hud-tipe', train.tipe);
        this._setText('hud-speed', `${Math.round(train.displaySpeed || 0)} km/h`);

        let status = 'BERJALAN';
        if (train.isTrouble) status = 'GANGGUAN TEKNIS';
        else if (train.isStopped) status = 'BERHENTI';
        else if (train.status === 'COMPLETED') status = 'SELESAI';

        this._setText('hud-status', status);
        const statusEl = document.getElementById('hud-status');
        if (statusEl) {
            statusEl.style.color = train.isTrouble ? '#f05252' : '#fff';
            statusEl.style.textShadow = train.isTrouble ? '0 0 5px #f05252' : 'none';
        }
    }

    _updateRunState() {
        const badge = document.getElementById('sim-mode-badge');
        const play = document.getElementById('btn-top-play') || document.getElementById('btn-pause');
        if (!badge) return;
        const running = this.engine.running && !this.engine.paused;
        badge.className = `status-pill ${running ? 'status-running' : 'status-paused'}`;
        badge.textContent = running ? 'RUNNING' : (this.engine.running ? 'PAUSED' : 'STANDBY');
        if (play) play.textContent = running ? '||' : '▶';
    }

    _setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    }

    _escape(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        }[ch]));
    }
}

window.UIManager = UIManager;
