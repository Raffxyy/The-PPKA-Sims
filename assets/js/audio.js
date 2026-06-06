/**
 * PPKA Simulator — Audio System (Web Audio API)
 * Event-based announcements triggered exclusively from TB Entry Signal.
 * Falls back to synthesized chimes when MP3 files are not available.
 *
 * 6 sound events:
 *   krl_berhenti_jalur_1  krl_berhenti_jalur_2
 *   krl_berhenti_jalur_3  krl_berhenti_jalur_4
 *   pass_through_jalur_2  pass_through_jalur_4
 */

class AudioSystem {
    constructor(onLog) {
        this.onLog = onLog;
        this._queue = [];
        this._ctx = null;
        this._buffers = {};
        this._nowPlaying = null;
        this._onPlay = []; // listeners for UI

        this.SOUND_NAMES = [
            'krl_berhenti_jalur_1',
            'krl_berhenti_jalur_2',
            'krl_berhenti_jalur_3',
            'krl_berhenti_jalur_4',
            'pass_through_jalur_2',
            'pass_through_jalur_4',
            's35', // Semboyan 35 — klakson kereta melintas
        ];

        this._s35Cooldown = 0; // prevent repeated trigger
    }

    async init() {
        this._ctx = new (window.AudioContext || window.webkitAudioContext)();

        // Try to load MP3s; fall back to synth if unavailable
        for (const name of this.SOUND_NAMES) {
            await this._tryLoadMP3(name);
        }

        this.onLog('INFO', '🔊 Sistem audio siap');
    }

    async _tryLoadMP3(name) {
        try {
            const res = await fetch(`assets/audio/${name}.mp3?v=${Date.now()}`);
            if (!res.ok) throw new Error('not found');
            const arrayBuf = await res.arrayBuffer();
            this._buffers[name] = await this._ctx.decodeAudioData(arrayBuf);
        } catch (e) {
            // No file or decode error — will use synth
            this.onLog('WARN', `⚠ Gagal memuat audio ${name}: ${e.message}`);
            this._buffers[name] = null;
        }
    }

    // ── Public trigger (Early warning on approach) ─────────────────────────
    /**
     * @param {Train} train The approaching train
     */
    triggerAnnouncement(train) {
        let soundName = null;

        // Calculate dwell time in minutes
        const dwellMins = (train.sched.tbDepart - train.sched.tbArrive) / 60;
        const dir = train.direction; // 'CIKARANG' or 'JAKARTA'
        const isKAJJ = (train.tipe !== 'KRL');

        if (isKAJJ || dwellMins <= 0) {
            // Pass-through: main line (2 or 4)
            soundName = (dir === 'CIKARANG') ? 'pass_through_jalur_2' : 'pass_through_jalur_4';
        } else {
            // Stopping train
            if (dwellMins <= 2) {
                // Short stop: main line (2 or 4)
                soundName = (dir === 'CIKARANG') ? 'krl_berhenti_jalur_2' : 'krl_berhenti_jalur_4';
            } else {
                // Long stop (3+ mins): siding line (1 or 3)
                soundName = (dir === 'CIKARANG') ? 'krl_berhenti_jalur_1' : 'krl_berhenti_jalur_3';
            }
        }

        if (!soundName) return;
        
        this._queue.push(soundName);
        this._processQueue();
    }

    // ── Semboyan 35 (klakson kereta melintas) ───────────────────────
    triggerSemboyan35(trainId) {
        // Cooldown per trainId to prevent re-trigger on same pass
        const now = Date.now();
        if (!this._s35Cooldown) this._s35Cooldown = {};
        if (this._s35Cooldown[trainId] && now - this._s35Cooldown[trainId] < 8000) return;
        this._s35Cooldown[trainId] = now;

        if (this._buffers['s35']) {
            // Play real MP3 immediately (don't queue, bypass announcements)
            if (!this._ctx) return;
            if (this._ctx.state === 'suspended') this._ctx.resume();
            const src = this._ctx.createBufferSource();
            src.buffer = this._buffers['s35'];
            src.connect(this._ctx.destination);
            src.start();
            this.onLog('AUDIO', `📏 Semboyan 35: ${trainId}`);
        } else {
            // Synthesized klakson fallback
            this._synthKlakson();
        }
    }

    _synthKlakson() {
        if (!this._ctx) return;
        const ctx = this._ctx;
        const now = ctx.currentTime;
        // Long horn: 220Hz triangle, 3 seconds
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.linearRampToValueAtTime(150, now + 2);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.25, now + 0.1);
        gain.gain.setValueAtTime(0.25, now + 1.8);
        gain.gain.linearRampToValueAtTime(0, now + 2.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 2.6);
        this.onLog('AUDIO', '📏 Semboyan 35 (synth)');
    }

    _processQueue() {
        if (!this._ctx) return;
        // Do nothing if something is already playing, or if queue is empty
        if (this._nowPlaying !== null || this._queue.length === 0) return;

        if (this._ctx.state === 'suspended') this._ctx.resume();

        const name = this._queue.shift();
        this._nowPlaying = name;
        this._onPlay.forEach(cb => cb(name));
        this.onLog('AUDIO', `🔊 Audio: ${name.replace(/_/g, ' ')}`);

        if (this._buffers[name]) {
            // Buffered MP3
            this.onLog('INFO', `▶ Memutar file MP3: ${name}.mp3`);
            const src = this._ctx.createBufferSource();
            src.buffer = this._buffers[name];
            src.connect(this._ctx.destination);
            src.start();
            src.onended = () => {
                this._nowPlaying = null;
                this._processQueue(); // process next in queue!
            };
        } else {
            // Synthesized fallback
            this.onLog('WARN', `▶ Memutar synth (file MP3 tidak ada): ${name}`);
            this._synthesize(name);
        }
    }

    /** Generate distinct synthesized tones for each event */
    _synthesize(name) {
        const ctx = this._ctx;
        const now = ctx.currentTime;

        // Bell chime prefix
        this._chime(now, 880, 0.3);
        this._chime(now + 0.35, 1100, 0.2);

        // Distinct tone pattern per sound type
        if (name.includes('pass_through')) {
            // Two ascending tones = pass through
            this._tone(now + 0.8, name.includes('2') ? 660 : 550, 0.4);
            this._tone(now + 1.3, name.includes('2') ? 880 : 740, 0.4);
        } else {
            // Three descending tones = stop announcement
            const jalur = parseInt(name.slice(-1));
            const base = [0, 880, 740, 660, 550][jalur] || 660;
            this._tone(now + 0.8, base, 0.3);
            this._tone(now + 1.2, base * 0.9, 0.3);
            this._tone(now + 1.6, base * 0.8, 0.4);
        }

        setTimeout(() => {
            if (this._nowPlaying === name) {
                this._nowPlaying = null;
                this._processQueue();
            }
        }, 2500);
    }

    _chime(t, freq, dur) {
        const osc = this._ctx.createOscillator();
        const gain = this._ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain); gain.connect(this._ctx.destination);
        osc.start(t); osc.stop(t + dur + 0.05);
    }

    _tone(t, freq, dur) {
        const osc = this._ctx.createOscillator();
        const gain = this._ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.3, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain); gain.connect(this._ctx.destination);
        osc.start(t); osc.stop(t + dur + 0.05);
    }

    get nowPlaying() { return this._nowPlaying; }

    onPlayEvent(cb) { this._onPlay.push(cb); }
}

window.AudioSystem = AudioSystem;
