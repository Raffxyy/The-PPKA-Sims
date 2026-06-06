/**
 * PPKA Simulator — Game Engine
 * Manages simulation time, game loop, speed multiplier, and event dispatching.
 */
class GameEngine {
    constructor() {
        this.simTime       = 0 * 3600; // Start at 00:00:00 (seconds since midnight)
        this.speedMult     = 1;
        this.running       = false;
        this.paused        = false;
        this._lastTs       = null;
        this._listeners    = {};
        this._rafId        = null;

        // Score system
        this.score         = 0;
        this.highScore     = parseInt(localStorage.getItem('ppka_highscore')) || 0;

        // Weather System
        this.weather       = 'CLEAR'; // CLEAR | RAIN | STORM
        this._weatherTimer = 0;       // seconds until next weather change
        this._nextWeather  = 'CLEAR';
        this._lightningTimer = 0;     // countdown until next lightning
        this.isLightning   = false;   // single-frame flash flag
    }

    // ── Public API ─────────────────────────────────────────────────────────
    start() {
        if (this.running) return;
        this.running = true;
        this._lastTs = null;
        this._rafId  = requestAnimationFrame(this._tick.bind(this));
    }

    pause() {
        this.paused = !this.paused;
        if (!this.paused && this.running) {
            this._lastTs = null;
            this._rafId  = requestAnimationFrame(this._tick.bind(this));
        }
    }

    setSpeed(mult) {
        this.speedMult = mult;
        this.emit('speedChange', { mult });
    }

    setTime(seconds) {
        this.simTime = seconds;
    }

    addScore(points) {
        this.score += points;
        if (this.score < 0) this.score = 0; // prevent negative scores
        if (this.score > this.highScore) {
            this.highScore = this.score;
            localStorage.setItem('ppka_highscore', this.highScore);
        }
        this.emit('scoreChange', { score: this.score, highScore: this.highScore });
    }

    /** Register an event listener. Returns unsubscribe fn. */
    on(event, cb) {
        if (!this._listeners[event]) this._listeners[event] = [];
        this._listeners[event].push(cb);
        return () => {
            this._listeners[event] = this._listeners[event].filter(f => f !== cb);
        };
    }

    emit(event, data = {}) {
        (this._listeners[event] || []).forEach(cb => cb(data));
    }

    /** Formatted simulation time HH:MM:SS */
    getTimeStr() {
        const total = Math.floor(this.simTime) % 86400;
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    }

    // ── Internal ───────────────────────────────────────────────────────────
    _tick(timestamp) {
        if (this.paused) return;

        if (this._lastTs === null) {
            this._lastTs = timestamp;
        }

        const realDelta = Math.min((timestamp - this._lastTs) / 1000, 0.1); // cap at 100ms
        this._lastTs    = timestamp;
        const simDelta  = realDelta * this.speedMult;
        this.simTime   += simDelta;

        // Weather tick
        this._updateWeather(simDelta);

        this.emit('tick', {
            simTime:  this.simTime,
            simDelta,
            realDelta,
        });

        this._rafId = requestAnimationFrame(this._tick.bind(this));
    }

    // ── Weather ─────────────────────────────────────────────────────────
    _updateWeather(simDelta) {
        this._weatherTimer -= simDelta;
        this.isLightning = false;

        if (this._weatherTimer <= 0) {
            this.weather = this._nextWeather;
            // CLEAR: 12-20 sim-hours, RAIN: 1-2 sim-hours, STORM: 30-60 sim-mins
            if (this.weather === 'CLEAR')       this._weatherTimer = 43200 + Math.random() * 28800;
            else if (this.weather === 'RAIN')   this._weatherTimer = 3600  + Math.random() * 3600;
            else                                this._weatherTimer = 1800  + Math.random() * 1800;
            // Pick next weather
            const roll = Math.random();
            if (this.weather === 'CLEAR') {
                this._nextWeather = roll < 0.6 ? 'RAIN' : 'CLEAR';
            } else if (this.weather === 'RAIN') {
                this._nextWeather = roll < 0.3 ? 'STORM' : 'CLEAR';
            } else { // STORM
                this._nextWeather = 'RAIN';
            }
            this.emit('weatherChange', { weather: this.weather });
        }

        if (this.weather === 'STORM') {
            this._lightningTimer -= simDelta;
            if (this._lightningTimer <= 0) {
                this.isLightning = true;
                this._lightningTimer = 5 + Math.random() * 15;
            }
        }
    }
}

window.GameEngine = GameEngine;
