/**
 * PPKA Simulator — Wesel (Switch) System
 * Controls the two entry wesels at Stasiun Tambun (TB).
 *
 * WESEL_A: BKST-side entry — routes CIKARANG trains to Plat 1 (BELOK) or Plat 2 (LURUS)
 * WESEL_B: CIT-side entry  — routes JAKARTA  trains to Plat 3 (BELOK) or Plat 4 (LURUS)
 */

class WeselSystem {
    constructor(onLog) {
        this.onLog = onLog;
        this.state = {
            WESEL_A: 'LURUS', // 'LURUS' | 'BELOK'
            WESEL_B: 'LURUS',
        };
        this.ckrRoutePreference = {
            CIKARANG: null,
            JAKARTA: null,
            BOTH: null,
            JKT: null,
            LMA: null,
        };
        this._listeners = [];
    }

    get(id)    { return this.state[id]; }
    getAll()   { return { ...this.state }; }

    toggle(id) {
        if (!(id in this.state)) return;
        const prev = this.state[id];
        this.state[id] = prev === 'LURUS' ? 'BELOK' : 'LURUS';
        const next = this.state[id];
        this.onLog('INFO', `🔀 Wesel ${id}: ${prev} → ${next}`);
        this._listeners.forEach(cb => cb(id, next));
    }

    setState(id, state) {
        if (!(id in this.state)) return;
        if (!['LURUS', 'BELOK'].includes(state)) return;
        const prev = this.state[id];
        if (prev === state) return;
        this.state[id] = state;
        this.onLog('INFO', `🔀 Wesel ${id}: ${prev} → ${state}`);
        this._listeners.forEach(cb => cb(id, state));
    }

    setRoutePreference(platformId, direction = 'BOTH', origin = null) {
        if (!platformId) return;
        const normalized = typeof normalizeCkrPlatformId === 'function' ? normalizeCkrPlatformId(platformId) : platformId;
        const dir = direction || 'BOTH';
        this.ckrRoutePreference[dir] = normalized;
        if (origin) this.ckrRoutePreference[origin] = normalized;
        if (dir !== 'BOTH') this.ckrRoutePreference.BOTH = normalized;
        this.onLog('INFO', `🔀 Route CKR preferensi ${origin || dir}: ${normalized}`);
        this._listeners.forEach(cb => cb('CKR_ROUTE', normalized));
    }

    resolveCikarangPlatform(train) {
        const origin = train.direction === 'CIKARANG' ? 'JKT' : 'LMA';
        return this.ckrRoutePreference[origin] || this.ckrRoutePreference[train.direction] || this.ckrRoutePreference.BOTH || null;
    }

    onChange(cb) { this._listeners.push(cb); }

    /**
     * Determine which platform a train should go to based on
     * direction and current wesel state.
     * Returns the block ID: 'TB_PLAT1'|'TB_PLAT2'|'TB_PLAT3'|'TB_PLAT4'
     */
    resolvePlatform(direction) {
        if (direction === 'CIKARANG') {
            return this.state.WESEL_A === 'LURUS' ? 'TB_PLAT2' : 'TB_PLAT1';
        } else {
            return this.state.WESEL_B === 'LURUS' ? 'TB_PLAT4' : 'TB_PLAT3';
        }
    }

    /**
     * Re-route a train based on current wesel state (called just before
     * the train enters the TB_ENTRY block).
     */
    applyToTrain(train) {
        if (window.CURRENT_MAP === 'cikarang') {
            const preferred = this.resolveCikarangPlatform(train);
            if (preferred && typeof train.setCikarangPlatform === 'function') {
                train.setCikarangPlatform(preferred);
                this.onLog('INFO', `🔀 ${train.kodeKa} diarahkan ke ${preferred} (Route Matrix CKR)`);
            }
            return;
        }

        const platform = this.resolvePlatform(train.direction);
        const useSiding = (platform === 'TB_PLAT1' || platform === 'TB_PLAT3');
        const routeBase = useSiding ? SIDING_ROUTES : ROUTES;
        train.blockRoute       = [...routeBase[train.direction]];
        train.assignedPlatform = platform;
        this.onLog('INFO',
            `🔀 ${train.kodeKa} dialihkan ke ${platform} (Wesel ${train.direction === 'CIKARANG' ? 'A' : 'B'}: ${useSiding ? 'BELOK' : 'LURUS'})`
        );
    }

    /** Called when lobby switches the map */
    rebuildForMap(mapType) {
        if (mapType === 'cikarang') {
            // For Cikarang, reset state — wesel logic handled by scheduler
            this.state = {};
            this.ckrRoutePreference = { CIKARANG: null, JAKARTA: null, BOTH: null, JKT: null, LMA: null };
            this.onLog('INFO', '🔀 Wesel sistem: Mode Cikarang aktif (8 jalur dinamis).');
        } else {
            this.state = { WESEL_A: 'LURUS', WESEL_B: 'LURUS' };
            this.ckrRoutePreference = { CIKARANG: null, JAKARTA: null, BOTH: null, JKT: null, LMA: null };
        }
    }
}

window.WeselSystem = WeselSystem;
