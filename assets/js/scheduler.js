/**
 * PPKA Simulator — Scheduler
 * Loads train schedule from API and spawns trains at correct sim-time.
 */
class Scheduler {
    constructor(blocks, engine, onSpawn, onLog) {
        this.blocks    = blocks;
        this.engine    = engine;
        this.onSpawn   = onSpawn; // callback(train)
        this.onLog     = onLog;   // callback(type, msg)
        this.trainData = [];      // raw API data
        this.trains    = [];      // Train instances
        this.spawned   = new Set();

        // Phase 5: KLB State
        this.klb = {
            active: false,
            state: 'INACTIVE', // INACTIVE, WARNING, SPAWNED
            spawnTime: 0,
            direction: '',
            notified5m: false,
            notified1m: false,
            lastCheck: 0
        };
    }

    async loadSchedule() {
        try {
            const res  = await fetch('api/trains.php');
            const json = await res.json();
            if (!json.success) throw new Error('API error');
            this.trainData = json.trains;
            this.onLog('INFO', `📋 Jadwal dimuat: ${this.trainData.length} kereta`);

            // Automatically skip trains scheduled before the initial simulation time
            this.jumpToTime(this.engine.simTime);

            return true;
        } catch (e) {
            this.onLog('WARN', `⚠ Gagal memuat jadwal: ${e.message}`);
            return false;
        }
    }

    /** Called every tick — check if any train should now spawn */
    tick(simTime) {
        for (const data of this.trainData) {
            if (this.spawned.has(data.id)) continue;
            const spawnAt = this._getSpawnTime(data);
            if (spawnAt !== null && simTime >= spawnAt) {
                this._spawn(data, simTime);
            }
        }
        this._updateKLB(simTime);
    }

    /** Get spawn time based on current active map */
    _getSpawnTime(data) {
        if (window.CURRENT_MAP === 'cikarang') {
            // Cikarang map supports through services and CKR-origin/terminal services.
            if (data.direction === 'CIKARANG') {
                return data.tlm_dep_s ?? data.ckr_dep_s ?? null;
            } else {
                return data.lmb_dep_s ?? data.ckr_dep_s ?? null;
            }
        }
        // Tambun map: BKST depart (CIKARANG) or CIT exit (JAKARTA)
        return data.direction === 'CIKARANG' ? data.bkst_depart_s : data.cit_exit_s;
    }

    _updateKLB(simTime) {
        // Randomly trigger KLB every hour if not active
        if (!this.klb.active && simTime - this.klb.lastCheck > 3600) {
            this.klb.lastCheck = simTime;
            // 20% chance to spawn KLB per hour
            if (Math.random() < 0.2) {
                this.klb.active = true;
                this.klb.state = 'WARNING';
                this.klb.spawnTime = simTime + 600; // 10 minutes (600s) from now
                this.klb.direction = Math.random() > 0.5 ? 'CIKARANG' : 'JAKARTA';
                this.klb.notified5m = false;
                this.klb.notified1m = false;
                
                this.onLog('WARN', `🚨 INFO PK: KLB VIP RI 1 akan melintas dari arah ${this.klb.direction} dalam 10 menit! Sterilkan Jalur!`);
            }
        }

        if (this.klb.state === 'WARNING') {
            const timeLeft = this.klb.spawnTime - simTime;
            if (timeLeft <= 300 && !this.klb.notified5m) {
                this.klb.notified5m = true;
                this.onLog('WARN', `🚨 INFO PK: KLB VIP tiba dalam 5 Menit!`);
            }
            if (timeLeft <= 60 && !this.klb.notified1m) {
                this.klb.notified1m = true;
                this.onLog('WARN', `🚨 INFO PK: KLB VIP tiba dalam 1 Menit! Segera buka jalur!`);
            }

            if (timeLeft <= 0) {
                this._spawnKLB(simTime);
            }
        }
    }

    _spawnKLB(simTime) {
        this.klb.state = 'SPAWNED';
        const klbData = {
            id: 'KLB-' + Math.floor(Math.random() * 1000),
            kode_ka: 'KLB VIP',
            tipe: 'KLB',
            direction: this.klb.direction,
            bkst_depart_s: this.klb.direction === 'CIKARANG' ? simTime : 0,
            cit_exit_s: this.klb.direction === 'JAKARTA' ? simTime : 0,
            tb_arrive_s: 0, // No stop
            tb_depart_s: 0,
            cit_arrive_s: 0,
            tlm_dep_s: this.klb.direction === 'CIKARANG' ? simTime : null,
            ckr_arr_s: this.klb.direction === 'CIKARANG' ? simTime + 180 : simTime + 180,
            ckr_dep_s: this.klb.direction === 'CIKARANG' ? simTime + 210 : simTime + 210,
            lmb_dep_s: this.klb.direction === 'JAKARTA' ? simTime : null,
            lmb_arr_s: this.klb.direction === 'CIKARANG' ? simTime + 390 : null,
            tlm_arr_s: this.klb.direction === 'JAKARTA' ? simTime + 390 : null
        };

        this._spawn(klbData, simTime);

        // Reset KLB State after a while so it can happen again later
        setTimeout(() => {
            this.klb.active = false;
            this.klb.state = 'INACTIVE';
        }, 120000); // Wait real time before it can happen again
    }

    _spawn(data, simTime) {
        this.spawned.add(data.id);
        const train = new Train(data, this.blocks);
        train.spawn(simTime);
        this.trains.push(train);
        this.onSpawn(train);
        this.onLog('INFO',
            `🚂 Spawn: ${data.kode_ka} (${data.tipe}) → arah ${data.direction}`
        );
    }

    /** Return all Train instances */
    getTrains() { return this.trains; }

    /** Return train by kode_ka */
    getByKode(kode) { return this.trains.find(t => t.kodeKa === kode) || null; }

    /** Jumps the scheduler to a specific time, skipping trains that should have already spawned */
    jumpToTime(targetSimTime) {
        this.trains.forEach(t => { if (t.currentBlock) t.currentBlock.release(t); });
        this.trains = [];
        this.spawned.clear();

        let skippedCount = 0;
        for (const data of this.trainData) {
            const spawnAt = this._getSpawnTime(data);
            if (spawnAt !== null && spawnAt < targetSimTime) {
                this.spawned.add(data.id);
                skippedCount++;
            }
        }
        this.onLog('INFO', `⏳ Lompat waktu ke ${this.engine.getTimeStr()} — melewati ${skippedCount} jadwal lama.`);
    }
}

window.Scheduler = Scheduler;
