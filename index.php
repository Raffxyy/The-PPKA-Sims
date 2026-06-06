<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>PPKA Simulator</title>
    <meta name="description" content="Simulasi pengendalian perjalanan kereta api real-time berbasis dashboard dispatcher.">
    <link rel="stylesheet" href="assets/css/game.css?v=<?= time() ?>">
</head>
<body>
<div id="app">

    <div id="lobby-screen">
        <div class="lobby-content">
            <h1 class="lobby-title">PPKA <span>HQ</span></h1>
            <p class="lobby-subtitle">Pusat Pengendali Kereta Api</p>

            <div class="lobby-stats">
                <div class="stat-box">
                    <span class="stat-icon">BEST</span>
                    <span class="stat-value" id="lobby-high-score">0</span>
                    <span class="stat-label">SKOR TERTINGGI</span>
                </div>
                <div class="stat-box">
                    <span class="stat-icon">OPS</span>
                    <span class="stat-value">PPKA SENIOR</span>
                    <span class="stat-label">RATING JABATAN</span>
                </div>
            </div>

            <h3 class="lobby-section-title">DAFTAR DINAS</h3>
            <div class="lobby-maps">
                <div class="map-card active" data-map="tambun">
                    <div class="map-card-bg tambun-bg"></div>
                    <div class="map-card-content">
                        <h4>DAOP A: TAMBUN</h4>
                        <p>Relasi: BKST - TB - CIT</p>
                        <span class="badge badge-active">SIAP OPERASI</span>
                    </div>
                </div>
                <div class="map-card" data-map="cikarang">
                    <div class="map-card-bg cikarang-bg"></div>
                    <div class="map-card-content">
                        <h4>DAOP B: CIKARANG</h4>
                        <p>Relasi: LMB - CKR - TLM</p>
                        <span class="badge badge-active">SIAP OPERASI</span>
                    </div>
                </div>
            </div>

            <button id="btn-start-dinas" class="btn-glow">MULAI DINAS</button>
        </div>
    </div>

    <header id="topbar">
        <div class="topbar-brand">
            <div class="logo">PPKA <span>SIMULATOR</span></div>
            <div id="map-title">DAOP A: BKST-TB-CIT</div>
        </div>

        <div class="topbar-clock">
            <div class="clock-label">WAKTU SIMULASI</div>
            <div id="sim-clock">00:00:00</div>
        </div>

        <div class="topbar-status-strip">
            <div id="sim-mode-badge" class="status-pill status-paused">STANDBY</div>
            <div class="metric-pill"><span>Score</span><strong id="current-score">0</strong></div>
            <div class="metric-pill"><span>Best</span><strong id="high-score">0</strong></div>
            <div class="metric-pill"><span>Aktif</span><strong id="active-train-count">0</strong></div>
        </div>

        <div class="topbar-actions">
            <button id="btn-top-play" class="icon-action" title="Space: Play/Pause">▶</button>
            <div class="segmented speed-group" aria-label="Kecepatan simulasi">
                <button class="speed-btn active" data-speed="1">1x</button>
                <button class="speed-btn" data-speed="2">2x</button>
                <button class="speed-btn" data-speed="4">4x</button>
            </div>
            <button id="btn-reset-sim" class="control-chip chip-warning" title="R: Reset simulasi">Reset</button>
            <button id="btn-emergency" class="control-chip chip-danger" title="Semboyan 3 Darurat: hentikan semua kereta.">
                Darurat
            </button>
            <div id="now-playing">Audio idle</div>
            <a href="admin/" id="btn-admin" target="_blank">Admin</a>
        </div>
    </header>

    <main id="canvas-area">
        <canvas id="sim-canvas"></canvas>

        <div id="train-inspector" class="hidden">
            <div class="hud-title">INSPECTOR</div>
            <div class="hud-row"><span class="hud-lbl">ID:</span> <span id="hud-id" class="hud-val">-</span></div>
            <div class="hud-row"><span class="hud-lbl">Tipe:</span> <span id="hud-tipe" class="hud-val">-</span></div>
            <div class="hud-row"><span class="hud-lbl">Speed:</span> <span id="hud-speed" class="hud-val">-</span></div>
            <div class="hud-row"><span class="hud-lbl">Status:</span> <span id="hud-status" class="hud-val">-</span></div>
        </div>
    </main>

    <aside id="control-panel">
        <div class="panel-section control-summary">
            <div class="panel-kicker">PANEL DINAS</div>
            <div id="panel-map-title">Tambun Dispatch</div>
            <p id="panel-map-subtitle">Sinyal TB, wesel masuk, dan route Jalur 1-4.</p>
        </div>

        <div class="panel-section" id="signal-panel">
            <div class="panel-title">Sinyal Manual</div>
            <div id="signal-control-list" class="control-stack"></div>
        </div>

        <div class="panel-section" id="wesel-panel">
            <div class="panel-title">Wesel</div>
            <div id="wesel-control-list" class="control-stack"></div>
        </div>

        <div class="panel-section">
            <div class="panel-title">Route Preset</div>
            <div id="route-preset-grid" class="route-grid"></div>
            <div id="route-help" class="helper-text">Pilih jalur untuk menyiapkan preferensi rute.</div>
        </div>

        <div class="panel-section">
            <div class="panel-title">Lompat Waktu</div>
            <div class="quick-time-grid">
                <button class="quick-time-btn" data-time="05:30">05:30</button>
                <button class="quick-time-btn" data-time="06:00">06:00</button>
                <button class="quick-time-btn" data-time="07:00">07:00</button>
                <button class="quick-time-btn" data-time="08:00">08:00</button>
            </div>
            <div class="time-group compact-time">
                <input type="time" id="time-input" value="06:00" step="60">
                <button id="btn-set-time">Set</button>
            </div>
        </div>

        <div class="panel-section shortcut-panel">
            <div class="panel-title">Shortcut</div>
            <div class="shortcut-grid">
                <span><kbd>Space</kbd> Play/Pause</span>
                <span><kbd>R</kbd> Reset</span>
                <span><kbd>1</kbd> 1x</span>
                <span><kbd>2</kbd> 2x</span>
                <span><kbd>4</kbd> 4x</span>
                <span><kbd>Esc</kbd> Tutup modal</span>
            </div>
        </div>
    </aside>

    <section id="bottom-section">
        <div id="timeline-panel">
            <div class="panel-title">Kereta Aktif</div>
            <div id="timeline-scroll">
                <div id="active-train-list" class="train-card-grid"></div>
                <table id="timeline-table" class="legacy-timeline" aria-hidden="true">
                    <tbody id="timeline-list"></tbody>
                </table>
            </div>
        </div>

        <div id="log-panel">
            <div class="panel-title">Event Log</div>
            <div id="event-log"></div>
        </div>
    </section>

    <div id="toast-stack" aria-live="polite"></div>

    <div id="reset-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="reset-modal-title">
        <div class="modal-card">
            <div class="modal-eyebrow">Konfirmasi</div>
            <h2 id="reset-modal-title">Reset simulasi?</h2>
            <p>Semua kereta aktif, status rute, dan posisi kamera akan dimulai ulang. High score tetap disimpan.</p>
            <div class="modal-actions">
                <button id="btn-cancel-reset" class="control-chip">Batal</button>
                <button id="btn-confirm-reset" class="control-chip chip-danger">Reset Sekarang</button>
            </div>
        </div>
    </div>

</div>

<script src="assets/js/engine.js?v=<?= time() ?>"></script>
<script src="assets/js/block.js?v=<?= time() ?>"></script>
<script src="assets/js/train.js?v=<?= time() ?>"></script>
<script src="assets/js/scheduler.js?v=<?= time() ?>"></script>
<script src="assets/js/signal.js?v=<?= time() ?>"></script>
<script src="assets/js/wesel.js?v=<?= time() ?>"></script>
<script src="assets/js/audio.js?v=<?= time() ?>"></script>
<script src="assets/js/canvas.js?v=<?= time() ?>"></script>
<script src="assets/js/ui.js?v=<?= time() ?>"></script>
<script src="assets/js/main.js?v=<?= time() ?>"></script>
</body>
</html>
