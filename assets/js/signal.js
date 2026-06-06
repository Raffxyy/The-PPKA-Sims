/**
 * PPKA Simulator — Signal System
 * Manages all signal aspects: auto (block-based) and manual (TB).
 *
 * Signal IDs:
 *   Auto:   BKST_EXIT, B1_A_SIG, B2_A_SIG, CIT_ENTRY, CIT_EXIT,
 *           B1_B_SIG, B2_B_SIG, BKST_ENTRY, B5_A_SIG, B6_A_SIG, B5_B_SIG, B6_B_SIG
 *   Manual: TB_ENTRY_A, TB_ENTRY_B, TB_EXIT_1, TB_EXIT_2, TB_EXIT_3, TB_EXIT_4
 */

const ASPECTS = { GREEN: 'GREEN', YELLOW: 'YELLOW', RED: 'RED' };
const ASPECT_COLORS = { GREEN: '#4caf50', YELLOW: '#ffeb3b', RED: '#f44336' };

class Signal {
    constructor(id, isManual = false, initialAspect = 'GREEN') {
        this.id           = id;
        this.isManual     = isManual;
        this.aspect       = initialAspect;
        this._onChange    = [];
        // Cooldown: real timestamp (ms) until which the button is locked
        this.cooldownUntil = 0;
    }

    get isOnCooldown() { return Date.now() < this.cooldownUntil; }

    startCooldown(durationMs = 3000) {
        this.cooldownUntil = Date.now() + durationMs;
    }

    setAspect(aspect) {
        if (this.aspect === aspect) return;
        this.aspect = aspect;
        this._onChange.forEach(cb => cb(this));
    }

    onChange(cb) { this._onChange.push(cb); }

    toggle() {
        // Manual signals cycle: GREEN → RED → GREEN
        if (!this.isManual) return;
        this.setAspect(this.aspect === 'RED' ? 'GREEN' : 'RED');
    }

    get color() { return ASPECT_COLORS[this.aspect]; }
}

// ── Signal System ────────────────────────────────────────────────────────

class SignalSystem {
    constructor(blocks, onLog) {
        this.blocks          = blocks;
        this.onLog           = onLog;

        this.signals = this._buildSignals();
    }

    _buildSignals() {
        const make = (id, manual, aspect = 'GREEN') => [id, new Signal(id, manual, aspect)];
        const map  = Object.fromEntries([
            // === AUTO (block-controlled) ===
            make('BKST_EXIT',  false),
            make('B1_A_SIG',   false),
            make('B2_A_SIG',   false),
            make('CIT_ENTRY',  false),
            make('CIT_EXIT',   false),
            make('B1_B_SIG',   false),
            make('B2_B_SIG',   false),
            make('BKST_ENTRY', false),
            make('B5_A_SIG',   false),
            make('B6_A_SIG',   false),
            make('B5_B_SIG',   false),
            make('B6_B_SIG',   false),

            // === MANUAL (player-controlled) ===
            make('TB_ENTRY_A', true, 'RED'),  // Entry from BKST side — default RED
            make('TB_ENTRY_B', true, 'RED'),  // Entry from CIT side  — default RED
            make('TB_EXIT_1',  true, 'RED'),  // Exit platform 1
            make('TB_EXIT_2',  true, 'RED'),  // Exit platform 2
            make('TB_EXIT_3',  true, 'RED'),  // Exit platform 3
            make('TB_EXIT_4',  true, 'RED'),  // Exit platform 4
        ]);

        // Attach TB entry signal audio triggers
        map['TB_ENTRY_A'].onChange(sig => this._handleEntrySignalChange(sig, 'CIKARANG'));
        map['TB_ENTRY_B'].onChange(sig => this._handleEntrySignalChange(sig, 'JAKARTA'));

        return map;
    }

    get(id) { return this.signals[id]; }

    /** Update all AUTO signals each tick (multi-block lookahead) */
    updateAuto() {
        const B = this.blocks;
        const S = this.signals;

        // ── Track A: BKST→TB ─────────────────────────────────────────────
        this._setAuto('BKST_EXIT',  B['B1_A'],  B['B2_A'],  null);
        this._setAuto('B1_A_SIG',   B['B2_A'],  null,        null);
        this._setAuto('B2_A_SIG',   null,        null,        null); // just before TB_ENTRY_A (manual)

        // ── Track A: TB→CIT ───────────────────────────────────────────────
        this._setAuto('B5_A_SIG',   B['B6_A'],  B['CIT_A'], null);
        this._setAuto('B6_A_SIG',   B['CIT_A'], null,        null);
        this._setAuto('CIT_ENTRY',  B['CIT_A'], null,        null);
        this._setAuto('CIT_EXIT',   null,        null,        null); // end of line

        // ── Track B: CIT→TB ───────────────────────────────────────────────
        this._setAuto('CIT_EXIT',   B['B1_B'],  B['B2_B'],  null);
        this._setAuto('B1_B_SIG',   B['B2_B'],  null,        null);

        // ── Track B: TB→BKST ─────────────────────────────────────────────
        this._setAuto('B5_B_SIG',   B['B6_B'],  B['BKST_B'],null);
        this._setAuto('B6_B_SIG',   B['BKST_B'],null,        null);
        this._setAuto('BKST_ENTRY', B['BKST_B'],null,        null);
    }

    /**
     * Multi-block lookahead:
     *   GREEN  = b1 free && b2 free
     *   YELLOW = b1 free && b2 occupied
     *   RED    = b1 occupied
     */
    _setAuto(sigId, b1, b2) {
        const sig = this.signals[sigId];
        if (!sig || sig.isManual) return;

        let aspect;
        if (!b1 || b1.isFree) {
            if (!b2 || b2.isFree) aspect = 'GREEN';
            else                   aspect = 'YELLOW';
        } else {
            aspect = 'RED';
        }
        sig.setAspect(aspect);
    }

    /** Player toggles a manual signal — blocked during cooldown */
    toggleManual(id) {
        const sig = this.signals[id];
        if (!sig || !sig.isManual) return;
        if (sig.isOnCooldown) {
            const remaining = Math.ceil((sig.cooldownUntil - Date.now()) / 1000);
            this.onLog('WARN', `⛔ ${id} dalam cooldown (${remaining}s lagi)`);
            return;
        }
        const prev = sig.aspect;
        sig.toggle();
        this.onLog('INFO', `🚦 Sinyal ${id}: ${prev} → ${sig.aspect}`);
    }

    /** Direct aspect setter for dashboard controls. Manual signals only. */
    setManualAspect(id, aspect) {
        const sig = this.signals[id];
        if (!sig || !sig.isManual) return false;
        if (!ASPECTS[aspect]) return false;
        if (sig.isOnCooldown) {
            const remaining = Math.ceil((sig.cooldownUntil - Date.now()) / 1000);
            this.onLog('WARN', `⛔ ${id} dalam cooldown (${remaining}s lagi)`);
            return false;
        }
        const prev = sig.aspect;
        sig.setAspect(aspect);
        this.onLog('INFO', `🚦 Sinyal ${id}: ${prev} → ${aspect}`);
        return true;
    }

    /**
     * Auto-revert an entry signal to RED after a train passes.
     * Called from main.js when a train successfully enters a platform block.
     * @param {string} signalId  e.g. 'TB_ENTRY_A' | 'TB_ENTRY_B'
     * @param {number} cooldownMs  how long (real ms) before player can toggle again
     */
    autoRevertEntry(signalId, cooldownMs = 3000) {
        const sig = this.signals[signalId];
        if (!sig) return;
        if (sig.aspect !== 'RED') {
            sig.setAspect('RED');
            this.onLog('INFO', `🚦 ${signalId} otomatis → MERAH (kereta lewat)`);
        }
        sig.startCooldown(cooldownMs);
    }

    /** Called when TB entry signal changes — trigger audio */
    _handleEntrySignalChange(sig, direction) {
        if (sig.aspect === 'GREEN' || sig.aspect === 'YELLOW') {
            if (typeof this.onAudioTrigger === 'function') {
                this.onAudioTrigger(sig.id, direction, sig.aspect);
            }
        }
    }

    /** Return all signals as a plain map for trains to read */
    asMap() { return this.signals; }

    /** Called when map switches — rebuild signal list for new map */
    rebuildForMap(blockList) {
        if (window.CURRENT_MAP === 'cikarang') {
            const make = (id, manual, aspect = 'RED') => [id, new Signal(id, manual, aspect)];
            this.signals = Object.fromEntries([
                make('CKR_ENTRY_JKT', true, 'RED'),
                make('CKR_ENTRY_LMA', true, 'RED'),
                make('CKR_EXIT_JKT',  true, 'RED'),
                make('CKR_EXIT_LMA',  true, 'RED'),
            ]);
        } else {
            this.signals = this._buildSignals();
        }
    }
}

window.ASPECTS      = ASPECTS;
window.ASPECT_COLORS= ASPECT_COLORS;
window.Signal       = Signal;
window.SignalSystem  = SignalSystem;
