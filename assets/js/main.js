/**
 * PPKA Simulator - Main Entry Point
 * Wires together Engine, Scheduler, Signals, Wesel, Audio, Canvas, and UI.
 */

(async function () {
    const canvas = document.getElementById('sim-canvas');
    if (!canvas) { console.error('Canvas not found'); return; }

    const engine = new GameEngine();
    const blocks = buildBlocks();
    const renderer = new CanvasRenderer(canvas);

    let logFn = () => {};

    const signalSys = new SignalSystem(blocks, (type, msg) => logFn(type || 'INFO', msg));
    const weselSys = new WeselSystem((type, msg) => logFn(type || 'INFO', msg));
    const audioSys = new AudioSystem((type, msg) => logFn(type || 'AUDIO', msg));

    const ui = new UIManager(engine, signalSys, weselSys, audioSys, (type, msg) => {
        ui.log(type, msg, engine.getTimeStr());
    });
    ui.setBlocks(blocks);

    logFn = (type, msg) => ui.log(type || 'INFO', msg, engine.getTimeStr());

    const scheduler = new Scheduler(
        blocks,
        engine,
        (train) => {
            weselSys.applyToTrain(train);
            ui.updateTimeline(scheduler.getTrains());
        },
        (type, msg) => logFn(type, msg)
    );

    let audioReady = false;
    window.CURRENT_MAP = 'tambun';

    const savedScore = localStorage.getItem('ppka_highscore');
    if (savedScore) {
        const el = document.getElementById('lobby-high-score');
        if (el) el.textContent = savedScore;
    }

    document.querySelectorAll('.map-card:not(.locked)').forEach(card => {
        card.addEventListener('click', () => {
            document.querySelectorAll('.map-card:not(.locked)').forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            window.CURRENT_MAP = card.dataset.map;
        });
    });

    const btnStart = document.getElementById('btn-start-dinas');
    const lobbyScreen = document.getElementById('lobby-screen');

    if (btnStart) {
        btnStart.addEventListener('click', async () => {
            if (!audioReady) {
                await audioSys.init();
                audioReady = true;
                const np = document.getElementById('now-playing');
                if (np) np.textContent = 'SYSTEM READY';
            }

            const mapLabel = window.CURRENT_MAP === 'cikarang'
                ? 'DAOP B: LMB-CKR-TLM'
                : 'DAOP A: BKST-TB-CIT';
            const mapTitle = document.getElementById('map-title');
            if (mapTitle) mapTitle.textContent = mapLabel;

            const newBlocks = buildBlocks(window.CURRENT_MAP);
            Object.assign(blocks, newBlocks);
            Object.keys(blocks).forEach(k => { if (!newBlocks[k]) delete blocks[k]; });

            signalSys.rebuildForMap(Object.values(newBlocks));
            weselSys.rebuildForMap(window.CURRENT_MAP);
            renderer.setMap(window.CURRENT_MAP, newBlocks);
            ui.setBlocks(blocks);
            ui.setMap(window.CURRENT_MAP);

            if (lobbyScreen) lobbyScreen.classList.add('fade-out');

            engine.start();
            logFn('INFO', `Dinas dimulai: PPKA ${mapLabel} aktif.`);
            ui.showToast(`Dinas dimulai: ${mapLabel}`, 'success');
        });
    }

    weselSys.onChange((weselId) => {
        if (weselId === 'CKR_ROUTE') {
            scheduler.getTrains().forEach(t => {
                if (t.isRunning) weselSys.applyToTrain(t);
            });
            return;
        }

        const dir = weselId === 'WESEL_A' ? 'CIKARANG' : 'JAKARTA';
        scheduler.getTrains().forEach(t => {
            if (t.direction === dir && t.isRunning &&
                !['TB_PLAT1', 'TB_PLAT2', 'TB_PLAT3', 'TB_PLAT4'].includes(t.currentBlock?.id)) {
                weselSys.applyToTrain(t);
            }
        });
    });

    window.addEventListener('routePresetRequested', (e) => {
        const { map, platform, direction, origin, routePath } = e.detail;
        if (map === 'cikarang') {
            weselSys.setRoutePreference(platform, direction || 'BOTH', origin || null);
            scheduler.getTrains().forEach(t => {
                if (t.isRunning) weselSys.applyToTrain(t);
            });
        }
        if (renderer.setRoutePreview) renderer.setRoutePreview(routePath || platform);
        logFn('INFO', `Route preset dipilih: ${platform}`);
    });

    window.addEventListener('trainCompleted', (e) => {
        const { kodeKa, score, delayPenalty, x, y } = e.detail;
        engine.addScore(score);

        let msg = `KA ${kodeKa} selesai.`;
        if (delayPenalty > 0) {
            msg += ` (OTP: +200, Delay: -${delayPenalty}, Total: ${score})`;
        } else {
            msg += ` Score +200.`;
        }
        logFn('SUCCESS', msg);

        engine.emit('floating_text', {
            x, y,
            text: score >= 0 ? `+${score}` : `${score}`,
            color: score >= 0 ? '#00e676' : '#ff3d00'
        });
    });

    window.addEventListener('timeJumpRequested', (e) => {
        const { targetSecs } = e.detail;
        engine.setTime(targetSecs);
        scheduler.jumpToTime(targetSecs);
        ui.updateClock(engine.getTimeStr());
        ui.updateTimeline(scheduler.getTrains());
    });

    await scheduler.loadSchedule();
    ui.updateTimeline([]);
    logFn('INFO', 'Simulator siap. Pilih map dan mulai dinas.');

    let tickCount = 0;

    engine.on('tick', ({ simTime, simDelta }) => {
        scheduler.tick(simTime);
        signalSys.updateAuto();

        const trains = scheduler.getTrains();
        trains.forEach(t => {
            t.update(simTime, simDelta, signalSys.asMap());

            const enteredApproach = t._justEnteredApproach;
            if (enteredApproach) {
                t._justEnteredApproach = false;
                if (audioReady) {
                    try {
                        audioSys.triggerAnnouncement(t);
                        if (t.tipe !== 'KRL') audioSys.triggerSemboyan35(t.id);
                    } catch (e) {
                        logFn('WARN', `Error audio: ${e.message}`);
                        console.error('Audio Crash:', e);
                    }
                }
            }

            if (t._justEnteredPlatform) {
                signalSys.autoRevertEntry(t._justEnteredPlatform, 3000);
                logFn('INFO', `${t.kodeKa} masuk platform - ${t._justEnteredPlatform} kembali MERAH.`);
                t._justEnteredPlatform = null;
            }

            if (t._justLeftPlatform) {
                signalSys.autoRevertEntry(t._justLeftPlatform, 3000);
                logFn('INFO', `${t.kodeKa} berangkat - ${t._justLeftPlatform} kembali MERAH.`);
                t._justLeftPlatform = null;
            }

            if (t.justBrokeDown) {
                t.justBrokeDown = false;
                const est = Math.round(t.troubleTimer);
                logFn('WARN', `GANGGUAN TEKNIS: ${t.kodeKa} masalah mesin. Estimasi perbaikan ${est} detik.`);
            }
        });

        _detectConflicts(trains);

        renderer.render(blocks, signalSys.asMap(), weselSys, trains, engine);

        tickCount++;
        if (tickCount % 10 === 0) {
            ui.updateTimeline(trains);
            ui.updateClock(engine.getTimeStr());
            ui.updateScore(engine.score, engine.highScore);
            ui.updateInspector(renderer.followedTrain);
        }
    });

    engine.on('floating_text', (data) => {
        renderer.addFloatingText(data.x, data.y, data.text, data.color);
    });

    engine.on('weatherChange', ({ weather }) => {
        window._gameWeather = weather;
        if (weather === 'RAIN') logFn('WARN', 'Cuaca berubah: Hujan deras. Kecepatan berkurang 20%.');
        if (weather === 'STORM') logFn('WARN', 'Cuaca berubah: Badai petir. Kecepatan berkurang 30%.');
        if (weather === 'CLEAR') logFn('INFO', 'Cuaca kembali cerah.');
    });

    const emergencyBtn = document.getElementById('btn-emergency');
    if (emergencyBtn) {
        emergencyBtn.addEventListener('click', () => {
            engine.addScore(-100);
            logFn('WARN', 'SEMBOYAN 3 DARURAT diaktifkan. Semua kereta direm. Penalti -100.');
            Object.values(signalSys.asMap()).forEach(sig => sig.setAspect('RED'));
            scheduler.getTrains().forEach(t => {
                if (t.isRunning) {
                    t.isTrouble = true;
                    t.troubleTimer = 10;
                }
            });
            emergencyBtn.classList.add('emergency-active');
            setTimeout(() => emergencyBtn.classList.remove('emergency-active'), 2000);
        });
    }

    const _reported = new Set();
    function _detectConflicts(trains) {
        const seen = {};
        trains.forEach(t => {
            if (!t.isRunning || !t.currentBlock) return;
            const bid = t.currentBlock.id;
            if (!seen[bid]) { seen[bid] = t; return; }
            const a = seen[bid];
            const key = [bid, t.id, a.id].sort().join('-');
            if (_reported.has(key)) return;

            _reported.add(key);
            logFn('CONFLICT', `KONFLIK: ${t.kodeKa} & ${a.kodeKa} di blok ${bid}`);
            engine.addScore(-500);
            engine.emit('floating_text', {
                x: t.x,
                y: t.y,
                text: '-500 KONFLIK',
                color: '#ff3d00'
            });
            setTimeout(() => _reported.delete(key), 15000);
        });
    }
})();
