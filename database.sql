-- ============================================
-- PPKA Simulator BKST-TB-CIT
-- Database Schema + 15 Seed Trains
-- ============================================

CREATE DATABASE IF NOT EXISTS ppka_sim
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE ppka_sim;

DROP TABLE IF EXISTS kereta;

CREATE TABLE kereta (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    kode_ka      VARCHAR(20) NOT NULL,
    tipe         ENUM('KRL', 'BARANG', 'JARAK_JAUH') NOT NULL,
    direction    ENUM('CIKARANG', 'JAKARTA') NOT NULL DEFAULT 'CIKARANG',
    bkst_depart  TIME NULL COMMENT 'Departure from BKST (CIKARANG) / Arrival at BKST (JAKARTA)',
    tb_arrive    TIME NULL,
    tb_depart    TIME NULL,
    cit_arrive   TIME NULL,
    cit_exit     TIME NULL COMMENT 'Arrival at CIT (CIKARANG) / Departure from CIT (JAKARTA)',
    tlm_arr      TIME NULL,
    tlm_dep      TIME NULL,
    ckr_arr      TIME NULL,
    ckr_dep      TIME NULL,
    lmb_arr      TIME NULL,
    lmb_dep      TIME NULL,
    return_train_id INT NULL,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (return_train_id) REFERENCES kereta(id) ON DELETE SET NULL
);

-- ============================================
-- 15 SEED TRAINS (8 CIKARANG, 7 JAKARTA)
-- ============================================

INSERT INTO kereta (kode_ka, tipe, direction, bkst_depart, tb_arrive, tb_depart, cit_arrive, cit_exit, tlm_arr, tlm_dep, ckr_arr, ckr_dep, lmb_arr, lmb_dep) VALUES

-- === ARAH CIKARANG (BKST → TB → CIT → TLM → CKR → LMB) ===
('KRL 2738', 'KRL',       'CIKARANG', '06:00:00', '06:10:00', '06:12:00', '06:20:00', '06:22:00', '06:27:00', '06:29:00', '06:36:00', NULL,       NULL,       NULL),
('KA 54',    'JARAK_JAUH','CIKARANG', '06:25:00', '06:33:00', '06:35:00', '06:42:00', '06:44:00', '06:47:00', '06:47:00', '06:52:00', '06:54:00', '06:59:00', '06:59:00'),
('KRL 2740', 'KRL',       'CIKARANG', '07:00:00', '07:10:00', '07:12:00', '07:20:00', '07:22:00', '07:27:00', '07:29:00', '07:36:00', NULL,       NULL,       NULL),
('KA 2001',  'BARANG',    'CIKARANG', '07:40:00', '07:52:00', '07:55:00', '08:05:00', '08:08:00', '08:12:00', '08:12:00', '08:18:00', '08:18:00', '08:24:00', '08:24:00'),
('KRL 2742', 'KRL',       'CIKARANG', '08:00:00', '08:10:00', '08:12:00', '08:20:00', '08:22:00', '08:27:00', '08:29:00', '08:36:00', NULL,       NULL,       NULL),
('KA 7',     'JARAK_JAUH','CIKARANG', '08:30:00', '08:38:00', '08:40:00', '08:47:00', '08:49:00', '08:52:00', '08:52:00', '08:58:00', '08:58:00', '09:03:00', '09:03:00'),
('KRL 2744', 'KRL',       'CIKARANG', '09:00:00', '09:10:00', '09:12:00', '09:20:00', '09:22:00', '09:27:00', '09:29:00', '09:36:00', NULL,       NULL,       NULL),
('KRL 2746', 'KRL',       'CIKARANG', '09:30:00', '09:40:00', '09:42:00', '09:50:00', '09:52:00', '09:57:00', '09:59:00', '10:06:00', NULL,       NULL,       NULL),

-- === LOKAL WALAHAR (Hanya jalan di Cikarang) ===
('KA 395',   'JARAK_JAUH','CIKARANG', NULL,       NULL,       NULL,       NULL,       NULL,       NULL,       NULL,       '06:45:00', '06:50:00', '06:55:00', '06:57:00'),

-- === ARAH JAKARTA (LMB → CKR → TLM → CIT → TB → BKST) ===
('KRL 2739', 'KRL',       'JAKARTA',  '06:30:00', '06:20:00', '06:22:00', '06:12:00', '06:02:00', '05:57:00', '05:55:00', NULL,       '05:48:00', NULL,       NULL),
('KA 55',    'JARAK_JAUH','JAKARTA',  '07:00:00', '06:50:00', '06:52:00', '06:43:00', '06:35:00', '06:31:00', '06:31:00', '06:25:00', '06:23:00', '06:18:00', '06:18:00'),
('KRL 2741', 'KRL',       'JAKARTA',  '07:30:00', '07:20:00', '07:22:00', '07:12:00', '07:02:00', '06:57:00', '06:55:00', NULL,       '06:48:00', NULL,       NULL),
('KA 2002',  'BARANG',    'JAKARTA',  '08:20:00', '08:08:00', '08:10:00', '08:00:00', '07:48:00', '07:44:00', '07:44:00', '07:38:00', '07:38:00', '07:32:00', '07:32:00'),
('KRL 2743', 'KRL',       'JAKARTA',  '08:30:00', '08:20:00', '08:22:00', '08:12:00', '08:02:00', '07:57:00', '07:55:00', NULL,       '07:48:00', NULL,       NULL),
('KA 8',     'JARAK_JAUH','JAKARTA',  '09:00:00', '08:50:00', '08:52:00', '08:43:00', '08:35:00', '08:31:00', '08:31:00', '08:25:00', '08:23:00', '08:18:00', '08:18:00'),
('KRL 2745', 'KRL',       'JAKARTA',  '09:30:00', '09:20:00', '09:22:00', '09:12:00', '09:02:00', '08:57:00', '08:55:00', NULL,       '08:48:00', NULL,       NULL),

-- === LOKAL WALAHAR BALIK (Hanya jalan di Cikarang) ===
('KA 396',   'JARAK_JAUH','JAKARTA',  NULL,       NULL,       NULL,       NULL,       NULL,       NULL,       NULL,       '07:20:00', NULL,       '07:12:00', '07:15:00');

-- Set Turnaround pairs (KRL 2738 -> KRL 2741, KA 395 -> KA 396, etc)
UPDATE kereta SET return_train_id = 12 WHERE id = 1; -- KRL 2738 -> KRL 2741
UPDATE kereta SET return_train_id = 17 WHERE id = 9; -- KA 395 -> KA 396


-- ============================================
-- Event log table (for future save/replay)
-- ============================================
CREATE TABLE IF NOT EXISTS event_log (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    sim_time   VARCHAR(20),
    event_type VARCHAR(50),
    message    TEXT,
    logged_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
