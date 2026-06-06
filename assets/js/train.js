/**
 * PPKA Simulator — Train Class
 * Represents a single train moving through the block system.
 */

const TRAIN_PRIORITY = { KLB: 0, JARAK_JAUH: 1, BARANG: 2, KRL: 3 };
const TRAIN_COLORS   = { KRL: '#4fc3f7', BARANG: '#ffb74d', JARAK_JAUH: '#ef5350', KLB: '#ffd700' };
const TRAIN_W        = 52;
const TRAIN_H        = 18;

// Platform block IDs (Tambun)
const PLATFORM_IDS = ['TB_PLAT1','TB_PLAT2','TB_PLAT3','TB_PLAT4'];
// Platform block IDs (Cikarang). CKR_PLATn aliases remain for backward compatibility.
const CKR_PLATFORM_IDS = [
    'CKR_P1','CKR_P2','CKR_P3','CKR_P4','CKR_P5','CKR_P6','CKR_P7','CKR_P8',
    'CKR_PLAT1','CKR_PLAT2','CKR_PLAT3','CKR_PLAT4','CKR_PLAT5','CKR_PLAT6','CKR_PLAT7','CKR_PLAT8',
];
const ALL_PLATFORM_IDS = [...PLATFORM_IDS, ...CKR_PLATFORM_IDS];

// Stop position at TB: train stops at the wesel branch point ("titik hitam")
// CIKARANG trains enter from left → stop near left branch point
// JAKARTA  trains enter from right → stop near right branch point
const SPREAD         = 55;  // same as switch geometry spread
const APPROACH_SECS  = 30;  // sim-seconds to reach stop position (kereta berhenti di detik ke-30)

class Train {
    /**
     * @param {object} data  Row from API (kereta table + _s fields)
     * @param {object} blocks  Block map from buildBlocks()
     */
    constructor(data, blocks) {
        this._rawData     = data;
        this.id          = data.id;
        this.kodeKa      = data.kode_ka;
        this.tipe        = data.tipe;
        this.direction   = data.direction; // 'CIKARANG' | 'JAKARTA'
        this.priority    = TRAIN_PRIORITY[data.tipe] || 3;
        this.color       = TRAIN_COLORS[data.tipe]   || '#90a4ae';

        // Schedule (seconds since midnight)
        this.sched = {
            bkstDepart: data.bkst_depart_s,
            tbArrive:   data.tb_arrive_s,
            tbDepart:   data.tb_depart_s,
            citArrive:  data.cit_arrive_s,
            citExit:    data.cit_exit_s,
            // Cikarang fields
            tlmArr:     data.tlm_arr_s,
            tlmDep:     data.tlm_dep_s,
            ckrArr:     data.ckr_arr_s,
            ckrDep:     data.ckr_dep_s,
            lmbArr:     data.lmb_arr_s,
            lmbDep:     data.lmb_dep_s,
            returnTrainId: data.return_train_id,
        };
        this.isLayover = false; // True when waiting for turnaround at CKR

        // State
        this.status        = 'SCHEDULED'; // SCHEDULED | RUNNING | STOPPED | COMPLETED | DELAYED
        this.blockRoute    = null;   // Array of block IDs
        this.routeIndex    = -1;     // current block index in route
        this.currentBlock  = null;   // Block object

        // Canvas position — constant velocity movement
        this.x        = 0;
        this.y        = 0;
        this.vx       = 0;   // pixels per sim-second (negative for JAKARTA)
        this.vy       = 0;   // pixels per sim-second (Y track-change animation)
        this.endX     = 0;   // X target of current block (clamped to this)
        this.endY     = 0;   // Y target of current block
        this._initPos = true; // set starting X only on very first spawn

        this.displaySpeed = 0; // Simulated realistic speed (km/h) for HUD

        // Timing
        this.blockEntryTime = 0;
        this.blockExitTime  = 0;
        this.waitingAt      = null; // block ID where stopped
        this.delayedSec     = 0;

        // Random Event State
        this.isTrouble      = false;
        this.troubleTimer   = 0;
        this.justBrokeDown  = false; // trigger log once

        // Wesel assignment
        this.assignedPlatform    = null; // 'TB_PLAT1'|'TB_PLAT2'|'TB_PLAT3'|'TB_PLAT4'

        // Signal auto-revert flags — read & cleared each tick by main.js game loop
        this._justEnteredPlatform = null; // null | 'TB_ENTRY_A' | 'TB_ENTRY_B'
        this._justLeftPlatform    = null; // null | 'TB_EXIT_1'...'TB_EXIT_4'
        this._justEnteredApproach = false; // true when entering B2_A or B2_B

        // Position-crossing sentinels (reset on each spawn; fire only once per journey)
        this._entryReverted = false; // true once entry signal has been reverted
        this._exitReverted  = false; // true once exit signal has been reverted

        // Spawn
        this.spawned = false;

        this._blocks = blocks;
    }

    // ── Computed ────────────────────────────────────────────────────────────
    get spawnTime() {
        return this.direction === 'CIKARANG'
            ? this.sched.bkstDepart
            : this.sched.citExit;
    }

    get isRunning()   { return this.status === 'RUNNING';   }
    get isStopped()   { return this.status === 'STOPPED';   }
    get isCompleted() { return this.status === 'COMPLETED'; }

    // ── Route Setup ─────────────────────────────────────────────────────────
    assignRoute(useWeselBelok = false) {
        if (window.CURRENT_MAP === 'cikarang') {
            this.blockRoute = getCikarangRouteForTrain(this._rawData);
            this.assignedPlatform = this.blockRoute.find(id => CKR_PLATFORM_IDS.includes(id)) || null;
            this.routeIndex = 0;
            return;
        }
        // Tambun map
        const base = useWeselBelok ? SIDING_ROUTES : ROUTES;
        this.blockRoute       = [...base[this.direction]];
        this.routeIndex       = 0;
        this.assignedPlatform = useWeselBelok
            ? (this.direction === 'CIKARANG' ? 'TB_PLAT1' : 'TB_PLAT3')
            : (this.direction === 'CIKARANG' ? 'TB_PLAT2' : 'TB_PLAT4');
    }

    setCikarangPlatform(platformId) {
        if (window.CURRENT_MAP !== 'cikarang') return false;
        platformId = typeof normalizeCkrPlatformId === 'function' ? normalizeCkrPlatformId(platformId) : platformId;
        if (!CKR_PLATFORM_IDS.includes(platformId)) return false;
        const currentId = this.currentBlock?.id;
        if (CKR_PLATFORM_IDS.includes(currentId) && this.routeIndex === 0) {
            const target = this._blocks[platformId];
            if (!target || (!target.isFree && target !== this.currentBlock)) return false;
            if (this.currentBlock) this.currentBlock.release(this);
            this.currentBlock = null;
            this._initPos = true;
            this.blockRoute = getCikarangRouteForTrain(this._rawData, platformId);
            this.assignedPlatform = platformId;
            this._enterBlock(0, this.blockEntryTime || 0);
            return true;
        }
        const alreadyAtOrPastCkr = CKR_PLATFORM_IDS.includes(currentId) ||
            (this.blockRoute || []).slice(0, this.routeIndex + 1).some(id => CKR_PLATFORM_IDS.includes(id));
        if (alreadyAtOrPastCkr) return false;

        const newRoute = getCikarangRouteForTrain(this._rawData, platformId);
        const currentIndexInNewRoute = newRoute.indexOf(currentId);
        this.blockRoute = newRoute;
        this.assignedPlatform = platformId;
        if (currentIndexInNewRoute >= 0) {
            this.routeIndex = currentIndexInNewRoute;
        }
        return true;
    }

    spawn(simTime) {
        this.spawned        = true;
        this.status         = 'RUNNING';
        this.isLayover      = false;
        this._entryReverted = false;
        this._exitReverted  = false;
        this._justEnteredApproach = false;
        this.assignRoute(false);
        this._enterBlock(0, simTime);
    }

    // ── Block Transitions ───────────────────────────────────────────────────
    _enterBlock(routeIdx, simTime) {
        this.routeIndex = routeIdx;
        const blockId   = this.blockRoute[routeIdx];
        const block     = this._blocks[blockId];

        if (!block) { this._complete(); return; }

        // Try to occupy block
        if (!block.isFree) {
            this.status    = 'STOPPED';
            this.waitingAt = blockId;
            return;
        }

        if (this.currentBlock) this.currentBlock.release(this);
        block.occupy(this);
        this.currentBlock = block;
        this.waitingAt    = null;

        const goRight = (this.direction === 'CIKARANG');

        // Set spawn position only once (avoid teleport on subsequent entries)
        if (this._initPos) {
            this.x        = goRight ? block.x1 : block.x2;
            this.y        = block.y;
            this._initPos = false;
        }

        this.endY = block.y;

        // ── Audio Approach Trigger ───────────────────────────────────────────
        if (blockId === 'B2_A' || blockId === 'B2_B') {
            this._justEnteredApproach = true;
        }

        // ── PLATFORM BLOCK: 2-phase model ────────────────────────────────────
        // Phase 1 (0–APPROACH_SECS): train moves to the "titik hitam" stop point
        //   → stop position = wesel branch point at platform entry
        // Phase 2 (APPROACH_SECS–dwell): train stationary until tbDepart
        //   → x is clamped at endX, vx still runs but has no effect
        if (PLATFORM_IDS.includes(blockId)) {
            // Tambun stop model
            const stopX = goRight
                ? (LAYOUT.TB_X2 - SPREAD - TRAIN_W / 2 - 4)
                : (LAYOUT.TB_X1 + SPREAD + TRAIN_W / 2 + 4);
            this.endX = stopX;
            const dx = stopX - this.x;
            this.vx  = dx / APPROACH_SECS;
            const dy    = this.endY - this.y;
            this.vy = dy / Math.max(APPROACH_SECS * 0.4, 1.5);
            const dwell = Math.max(this.sched.tbDepart - this.sched.tbArrive, APPROACH_SECS);
            this.blockEntryTime = simTime;
            this.blockExitTime  = simTime + dwell;
            if (this.status !== 'RUNNING') this.status = 'RUNNING';
            return;
        }

        // ── CKR PLATFORM BLOCK: stop in middle of platform ─────────────────────
        if (CKR_PLATFORM_IDS.includes(blockId)) {
            const stopX = (block.x1 + block.x2) / 2; // stop at center of CKR platform
            this.endX = stopX;
            const dx = stopX - this.x;
            this.vx  = dx / APPROACH_SECS;
            const dy = this.endY - this.y;
            this.vy  = dy / Math.max(APPROACH_SECS * 0.4, 1.5);
            // Dwell: use CKR arr→dep schedule
            const ckrDwell = this.sched.ckrDep && this.sched.ckrArr
                ? Math.max(this.sched.ckrDep - this.sched.ckrArr, APPROACH_SECS)
                : 60; // default 60s dwell
            this.blockEntryTime = simTime;
            this.blockExitTime  = simTime + ckrDwell;
            // Check if this train has a return (LAYOVER)
            if (this.sched.returnTrainId) {
                this.isLayover = true; // will be handled by scheduler
            }
            if (this.status !== 'RUNNING') this.status = 'RUNNING';
            return;
        }

        // ── TRACK / STATION BLOCKS: constant velocity ─────────────────────────
        const transitSecs = Math.max(this._blockTransitTime(blockId), 0.5);

        this.endX = goRight ? block.x2 : block.x1;

        const dx2   = this.endX - this.x;
        this.vx = dx2 / transitSecs;

        const dy2   = this.endY - this.y;
        this.vy = dy2 / Math.max(transitSecs * 0.4, 1.5);

        this.blockEntryTime = simTime;
        this.blockExitTime  = simTime + transitSecs;

        if (this.status !== 'RUNNING') this.status = 'RUNNING';
    }

    _blockTransitTime(blockId) {
        if (window.CURRENT_MAP === 'cikarang') {
            const minTransit = 12;
            if (['CKR_JKT_APPROACH', 'CKR_JKT_THROAT', 'TLM_A', 'TLM_B', 'APL_TLM_A', 'APL_TLM_B', 'APL_TLM_C', 'APL_TLM_D'].includes(blockId)) {
                const jktToCkr = (this.sched.ckrArr != null && this.sched.tlmDep != null)
                    ? Math.abs(this.sched.ckrArr - this.sched.tlmDep)
                    : 180;
                return Math.max(jktToCkr / 2, minTransit);
            }
            if (['CKR_LMA_APPROACH', 'CKR_LMA_THROAT', 'LMB_A', 'LMB_B', 'LMB_C', 'LMB_D', 'APL_LMB_A', 'APL_LMB_B', 'APL_LMB_C', 'APL_LMB_D'].includes(blockId)) {
                const ckrToLma = (this.sched.lmbArr != null && this.sched.ckrDep != null)
                    ? Math.abs(this.sched.lmbArr - this.sched.ckrDep)
                    : ((this.sched.ckrArr != null && this.sched.lmbDep != null) ? Math.abs(this.sched.ckrArr - this.sched.lmbDep) : 180);
                return Math.max(ckrToLma / 2, minTransit);
            }
            return 35;
        }

        // Track blocks — distribute journey time evenly across 2 blocks per segment
        if (this.direction === 'CIKARANG') {
            const bkstToTb = this.sched.tbArrive  - this.sched.bkstDepart;
            const tbToCit  = this.sched.citArrive - this.sched.tbDepart;
            if (['B1_A','B2_A'].includes(blockId)) return Math.max(bkstToTb / 2, 1);
            if (['B5_A','B6_A'].includes(blockId)) return Math.max(tbToCit  / 2, 1);
        } else {
            const citToTb  = Math.abs(this.sched.tbArrive  - this.sched.citExit);
            const tbToBkst = Math.abs(this.sched.bkstDepart- this.sched.tbDepart);
            if (['B1_B','B2_B'].includes(blockId)) return Math.max(citToTb  / 2, 1);
            if (['B5_B','B6_B'].includes(blockId)) return Math.max(tbToBkst / 2, 1);
        }
        // Station blocks — short transit
        return 2;
    }

    // ── Update (called each tick) ────────────────────────────────────────────
    // simDelta: sim-seconds elapsed since last tick (= realDelta × speedMult)
    update(simTime, simDelta, signals) {
        if (!this.spawned || this.isCompleted) return;

        // Reset per-tick signal flags (main.js reads them after this call)
        this._justEnteredPlatform = null;
        this._justLeftPlatform    = null;

        // ── Stopped train: retry entering waitingAt block ────────────────────
        // BUG FIX: routeIndex was NOT advanced when stopped by RED signal, so
        // naive retry re-entered the current block. We use indexOf to find the
        // correct target index, and also re-check the signal before retrying.
        if (this.isStopped && this.waitingAt) {
            const target  = this._blocks[this.waitingAt];
            const waitIdx = this.blockRoute.indexOf(this.waitingAt);
            const tryIdx  = waitIdx >= 0 ? waitIdx : this.routeIndex;

            if (target && target.isFree) {
                const sig = this._getSignalForNext(this.waitingAt, signals);
                if (sig !== 'RED') {
                    this._enterBlock(tryIdx, simTime);
                } else {
                    this.delayedSec += simDelta; // still waiting for signal
                }
            } else {
                this.delayedSec += simDelta; // block still occupied
            }
            return;
        }

        // ── Constant-velocity X movement ────────────────────────────────────
        const prevX = this.x;               // snapshot before move (for crossing detection)
        if (!this.isTrouble) {              // Freeze physically when in trouble/emergency stop
            this.x += this.vx * simDelta;
        }

        let isPhysicallyStoppedX = false;
        // Clamp so we never overshoot endX (train stops at stop position)
        if (this.vx > 0 && this.x >= this.endX) { this.x = this.endX; isPhysicallyStoppedX = true; }
        if (this.vx < 0 && this.x <= this.endX) { this.x = this.endX; isPhysicallyStoppedX = true; }
        if (this.vx === 0) isPhysicallyStoppedX = true;

        // ── Trouble (Breakdown) Logic ────────────────────────────────────────
        if (this.status === 'RUNNING' && !isPhysicallyStoppedX && !this.isTrouble) {
            // Chance: 0.00001 per tick (~7% per trip)
            if (Math.random() < 0.00001) {
                this.isTrouble = true;
                this.troubleTimer = 30 + Math.random() * 30; // 30 to 60 sim-seconds of trouble
                this.justBrokeDown = true;
            }
        }

        if (this.isTrouble) {
            this.troubleTimer -= simDelta;
            if (this.troubleTimer <= 0) {
                this.isTrouble = false; // Recovered!
            } else {
                // Force physics to stop
                isPhysicallyStoppedX = true;
                // Delay block exit time by simDelta so it doesn't instantly leave when recovered
                this.blockExitTime += simDelta;
            }
        }
        
        this._isPhysicallyStopped = isPhysicallyStoppedX || this.isStopped || this.isTrouble;

        // ── Smooth HUD Speed Simulation ──────────────────────────────────────
        let targetSpeedKmh = 0;
        if (!this._isPhysicallyStopped) {
            targetSpeedKmh = 80;
            // Slow down at stations
            if (this.currentBlock && PLATFORM_IDS.includes(this.currentBlock.id)) {
                targetSpeedKmh = this.tipe === 'KRL' ? 18 : 25;
            }
            // Weather speed penalty: rain -20%, storm -30%
            if (window._gameWeather === 'RAIN')  targetSpeedKmh *= 0.8;
            if (window._gameWeather === 'STORM') targetSpeedKmh *= 0.7;
        }
        
        // Acceleration/Deceleration factor (km/h per sim-second)
        const accel = 4.0; 
        const decel = 12.0; // Fast decel so it doesn't look like it's sliding when physically stopped

        if (this.displaySpeed < targetSpeedKmh) {
            this.displaySpeed += accel * simDelta;
            if (this.displaySpeed > targetSpeedKmh) this.displaySpeed = targetSpeedKmh;
        } else if (this.displaySpeed > targetSpeedKmh) {
            this.displaySpeed -= decel * simDelta;
            if (this.displaySpeed < targetSpeedKmh) this.displaySpeed = targetSpeedKmh;
        }

        // ── Block Exit Detection ──────────────────────────────────────────────
        // Fires ONCE per journey when the train's front visually touches the line.
        const frontX = this.vx >= 0 ? (this.x + TRAIN_W / 2) : (this.x - TRAIN_W / 2);
        const prevFX = this.vx >= 0 ? (prevX  + TRAIN_W / 2) : (prevX  - TRAIN_W / 2);

        const EXIT_SIG_MAP = {
            'TB_PLAT1': 'TB_EXIT_1', 'TB_PLAT2': 'TB_EXIT_2',
            'TB_PLAT3': 'TB_EXIT_3', 'TB_PLAT4': 'TB_EXIT_4',
        };

        if (this.direction === 'CIKARANG') {
            // ENTRY: front crosses TB_X1 (left edge) going right
            if (!this._entryReverted && prevFX < LAYOUT.TB_X1 && frontX >= LAYOUT.TB_X1) {
                this._justEnteredPlatform = 'TB_ENTRY_A';
                this._entryReverted = true;
            }
            // EXIT: front crosses TB_X2 (right edge) going right
            if (!this._exitReverted && prevFX < LAYOUT.TB_X2 && frontX >= LAYOUT.TB_X2) {
                this._justLeftPlatform = EXIT_SIG_MAP[this.assignedPlatform] || null;
                this._exitReverted = true;
            }
        } else {
            // ENTRY: front crosses TB_X2 (right edge) going left
            if (!this._entryReverted && prevFX > LAYOUT.TB_X2 && frontX <= LAYOUT.TB_X2) {
                this._justEnteredPlatform = 'TB_ENTRY_B';
                this._entryReverted = true;
            }
            // EXIT: front crosses TB_X1 (left edge) going left
            if (!this._exitReverted && prevFX > LAYOUT.TB_X1 && frontX <= LAYOUT.TB_X1) {
                this._justLeftPlatform = EXIT_SIG_MAP[this.assignedPlatform] || null;
                this._exitReverted = true;
            }
        }

        // ── Smooth Y track-change ────────────────────────────────────────────
        if (Math.abs(this.y - this.endY) > 0.5) {
            this.y += this.vy * simDelta;
            if (this.vy > 0 && this.y >= this.endY) { this.y = this.endY; this.vy = 0; }
            if (this.vy < 0 && this.y <= this.endY) { this.y = this.endY; this.vy = 0; }
        }

        // ── Block exit: advance when dwell/transit time has elapsed ──────────
        if (simTime < this.blockExitTime) return;

        const nextIdx = this.routeIndex + 1;
        if (nextIdx >= this.blockRoute.length) {
            this._complete();
            return;
        }

        // Check controlling signal for next block
        const nextBlockId = this.blockRoute[nextIdx];
        const signal      = this._getSignalForNext(nextBlockId, signals);

        if (signal === 'RED') {
            this.status    = 'STOPPED';
            this.waitingAt = nextBlockId;
            return;
        }

        this._enterBlock(nextIdx, simTime);
    }

    _getSignalForNext(nextBlockId, signals) {
        if (window.CURRENT_MAP === 'cikarang') {
            let sigId = null;
            const currentId = this.currentBlock?.id;
            if (CKR_PLATFORM_IDS.includes(nextBlockId)) {
                sigId = this.direction === 'CIKARANG' ? 'CKR_ENTRY_JKT' : 'CKR_ENTRY_LMA';
            } else if (nextBlockId === 'CKR_LMA_THROAT' || nextBlockId === 'CKR_LMA_APPROACH' || nextBlockId?.startsWith('APL_LMB') || nextBlockId?.startsWith('LMB')) {
                sigId = 'CKR_EXIT_LMA';
            } else if (nextBlockId === 'CKR_JKT_THROAT' || nextBlockId === 'CKR_JKT_APPROACH' || nextBlockId?.startsWith('APL_TLM') || nextBlockId?.startsWith('TLM')) {
                sigId = 'CKR_EXIT_JKT';
            } else if (currentId && CKR_PLATFORM_IDS.includes(currentId) && nextBlockId?.startsWith('CKR_LMA')) {
                sigId = 'CKR_EXIT_LMA';
            } else if (currentId && CKR_PLATFORM_IDS.includes(currentId) && nextBlockId?.startsWith('CKR_JKT')) {
                sigId = 'CKR_EXIT_JKT';
            }
            if (!sigId || !signals[sigId]) return 'GREEN';
            return signals[sigId].aspect;
        }

        const sigMap = {
            'B1_A':     'BKST_EXIT',
            'B2_A':     'B1_A_SIG',
            'TB_PLAT1': 'TB_ENTRY_A',
            'TB_PLAT2': 'TB_ENTRY_A',
            'B5_A':     'TB_EXIT_2', // overridden below by platform
            'B6_A':     'B5_A_SIG',
            'CIT_A':    'CIT_ENTRY',
            'B1_B':     'CIT_EXIT',
            'B2_B':     'B1_B_SIG',
            'TB_PLAT3': 'TB_ENTRY_B',
            'TB_PLAT4': 'TB_ENTRY_B',
            'B5_B':     'TB_EXIT_4', // overridden below by platform
            'B6_B':     'B5_B_SIG',
            'BKST_B':   'BKST_ENTRY',
        };

        // Platform-specific exit signals
        if (nextBlockId === 'B5_A') {
            if (this.assignedPlatform === 'TB_PLAT1') sigMap['B5_A'] = 'TB_EXIT_1';
            if (this.assignedPlatform === 'TB_PLAT2') sigMap['B5_A'] = 'TB_EXIT_2';
        }
        if (nextBlockId === 'B5_B') {
            if (this.assignedPlatform === 'TB_PLAT3') sigMap['B5_B'] = 'TB_EXIT_3';
            if (this.assignedPlatform === 'TB_PLAT4') sigMap['B5_B'] = 'TB_EXIT_4';
        }

        const sigId = sigMap[nextBlockId];
        if (!sigId || !signals[sigId]) return 'GREEN'; // auto-pass if no signal
        return signals[sigId].aspect;
    }

    _complete() {
        if (this.currentBlock) {
            this.currentBlock.release(this);
            this.currentBlock = null;
        }
        this.status = 'COMPLETED';
        
        let earnedScore = 0;
        let penalty = 0;

        if (this.tipe === 'KLB') {
            if (this.delayedSec === 0) {
                earnedScore = 500;
            } else {
                earnedScore = -500;
                penalty = 500;
            }
        } else {
            // Reguler: OTP Score +200
            earnedScore = 200;
            // Delay Penalty: -5 per 5 seconds of delay
            if (this.delayedSec > 0) {
                penalty = Math.floor(this.delayedSec / 5) * 5;
                earnedScore -= penalty;
            }
        }

        window.dispatchEvent(new CustomEvent('trainCompleted', {
            detail: { 
                trainId: this.id, 
                kodeKa: this.kodeKa,
                x: this.x,
                y: this.y,
                score: earnedScore,
                delayPenalty: penalty
            }
        }));
    }

    // ── Draw ────────────────────────────────────────────────────────────────
    draw(ctx, simTime = 0) {
        if (!this.spawned || this.isCompleted) return;

        const x = this.x - TRAIN_W / 2;
        const y = this.y - TRAIN_H / 2;

        ctx.save();
        ctx.shadowColor = this.color;
        ctx.shadowBlur  = this.isRunning ? 8 : 0;

        // Body
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.roundRect(x, y, TRAIN_W, TRAIN_H, 3);
        ctx.fill();

        const isCikarang = (this.direction === 'CIKARANG');
        
        // Headlights (Night/Dawn/Dusk) - Only when moving!
        const h = (simTime / 3600) % 24;
        const isNight = h < 6.5 || h >= 16.5;
        if (isNight && !this._isPhysicallyStopped && this.isRunning) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            const headX = isCikarang ? this.x + TRAIN_W/2 : this.x - TRAIN_W/2;
            const dirMultiplier = isCikarang ? 1 : -1;
            const beamLen = 120 * dirMultiplier;
            
            const grad = ctx.createLinearGradient(headX, this.y, headX + beamLen, this.y);
            grad.addColorStop(0, 'rgba(255, 255, 180, 0.4)');
            grad.addColorStop(1, 'rgba(255, 255, 180, 0)');
            
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(headX, this.y - 4);
            ctx.lineTo(headX + beamLen, this.y - 15);
            ctx.lineTo(headX + beamLen, this.y + 15);
            ctx.lineTo(headX, this.y + 4);
            ctx.fill();
            ctx.restore();
        }

        // Stopped overlay (dimmed)
        if (this.isStopped) {
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.beginPath();
            ctx.roundRect(x, y, TRAIN_W, TRAIN_H, 3);
            ctx.fill();
        }

        // Label
        ctx.shadowBlur   = 0;
        ctx.fillStyle    = '#fff';
        ctx.font         = 'bold 9px monospace';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.kodeKa, this.x, this.y);

        // Warning Icon if Trouble
        if (this.isTrouble) {
            // Blink effect
            if (Math.floor(simTime * 2) % 2 === 0) {
                ctx.fillStyle = '#ff3d00';
                ctx.font = '14px sans-serif';
                ctx.fillText('⚠️', this.x, this.y - 14);
            }
        }

        ctx.restore();
    }
}

window.Train        = Train;
window.TRAIN_COLORS = TRAIN_COLORS;
window.PLATFORM_IDS = PLATFORM_IDS;
window.CKR_PLATFORM_IDS = CKR_PLATFORM_IDS;
window.ALL_PLATFORM_IDS = ALL_PLATFORM_IDS;
