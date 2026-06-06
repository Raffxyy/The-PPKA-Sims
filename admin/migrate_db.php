<?php
require_once __DIR__ . '/../config.php';

try {
    $db = getDB();
    
    // Add columns if they don't exist
    $queries = [
        "ALTER TABLE kereta ADD COLUMN tlm_arr TIME NULL AFTER cit_exit;",
        "ALTER TABLE kereta ADD COLUMN tlm_dep TIME NULL AFTER tlm_arr;",
        "ALTER TABLE kereta ADD COLUMN ckr_arr TIME NULL AFTER tlm_dep;",
        "ALTER TABLE kereta ADD COLUMN ckr_dep TIME NULL AFTER ckr_arr;",
        "ALTER TABLE kereta ADD COLUMN lmb_arr TIME NULL AFTER ckr_dep;",
        "ALTER TABLE kereta ADD COLUMN lmb_dep TIME NULL AFTER lmb_arr;",
        "ALTER TABLE kereta ADD COLUMN return_train_id INT NULL AFTER lmb_dep;",
        "ALTER TABLE kereta ADD CONSTRAINT fk_return_train FOREIGN KEY (return_train_id) REFERENCES kereta(id) ON DELETE SET NULL;"
    ];
    
    $success = 0;
    foreach ($queries as $q) {
        try {
            $db->exec($q);
            $success++;
        } catch (Exception $e) {
            // ignore if column already exists
        }
    }
    
    // Insert dummy trains (Walahar & Walahar Balik) if they don't exist
    $chk = $db->query("SELECT id FROM kereta WHERE kode_ka = 'KA 395'")->fetch();
    if (!$chk) {
        $db->exec("INSERT INTO kereta (kode_ka, tipe, direction, ckr_arr, ckr_dep, lmb_arr, lmb_dep) VALUES ('KA 395', 'JARAK_JAUH', 'CIKARANG', '06:45:00', '06:50:00', '06:55:00', '06:57:00')");
    }
    
    $chk2 = $db->query("SELECT id FROM kereta WHERE kode_ka = 'KA 396'")->fetch();
    if (!$chk2) {
        $db->exec("INSERT INTO kereta (kode_ka, tipe, direction, ckr_arr, lmb_arr, lmb_dep) VALUES ('KA 396', 'JARAK_JAUH', 'JAKARTA', '07:20:00', '07:12:00', '07:15:00')");
    }
    
    // Update turnaround times (assuming KRL 2738 is ID 1 and KRL 2741 is ID 12)
    // We update KRL 2738 to point to KRL 2741
    // We update KA 395 to point to KA 396
    $db->exec("UPDATE kereta SET return_train_id = (SELECT id FROM (SELECT id FROM kereta WHERE kode_ka='KRL 2741' LIMIT 1) AS t) WHERE kode_ka = 'KRL 2738'");
    $db->exec("UPDATE kereta SET return_train_id = (SELECT id FROM (SELECT id FROM kereta WHERE kode_ka='KA 396' LIMIT 1) AS t) WHERE kode_ka = 'KA 395'");
    
    echo "<h1>✅ Database Migration Berhasil!</h1>";
    echo "<p>Struktur tabel kereta telah diperbarui. Silakan kembali ke <a href='index.php'>Admin Panel</a>.</p>";
    
} catch (Exception $e) {
    echo "<h1>❌ Migration Gagal</h1>";
    echo "<p>" . $e->getMessage() . "</p>";
}
