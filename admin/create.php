<?php
require_once __DIR__ . '/../config.php';

$errors = [];
$old    = ['kode_ka'=>'','tipe'=>'KRL','direction'=>'CIKARANG',
           'bkst_depart'=>'','tb_arrive'=>'','tb_depart'=>'',
           'cit_arrive'=>'','cit_exit'=>'',
           'tlm_arr'=>'','tlm_dep'=>'','ckr_arr'=>'','ckr_dep'=>'',
           'lmb_arr'=>'','lmb_dep'=>'','return_train_id'=>''];

// Fetch all trains for return_train_id dropdown
$all_trains = [];
try {
    $db = getDB();
    $all_trains = $db->query("SELECT id, kode_ka FROM kereta ORDER BY kode_ka")->fetchAll();
} catch (Exception $e) {}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $kode      = trim($_POST['kode_ka']   ?? '');
    $tipe      = $_POST['tipe']           ?? '';
    $direction = $_POST['direction']      ?? '';
    $bkst_dep  = $_POST['bkst_depart']   ?? '';
    $tb_arr    = $_POST['tb_arrive']      ?? '';
    $tb_dep    = $_POST['tb_depart']      ?? '';
    $cit_arr   = $_POST['cit_arrive']     ?? '';
    $cit_exit  = $_POST['cit_exit']       ?? '';
    $tlm_arr   = $_POST['tlm_arr']        ?? '';
    $tlm_dep   = $_POST['tlm_dep']        ?? '';
    $ckr_arr   = $_POST['ckr_arr']        ?? '';
    $ckr_dep   = $_POST['ckr_dep']        ?? '';
    $lmb_arr   = $_POST['lmb_arr']        ?? '';
    $lmb_dep   = $_POST['lmb_dep']        ?? '';
    $ret_id    = $_POST['return_train_id'] ?? '';

    // Validation
    if (!$kode)                              $errors[] = 'Kode KA wajib diisi.';
    if (!in_array($tipe, ['KRL','BARANG','JARAK_JAUH'])) $errors[] = 'Tipe tidak valid.';
    if (!in_array($direction, ['CIKARANG','JAKARTA']))   $errors[] = 'Arah tidak valid.';

    $old = compact('kode_ka','tipe','direction','bkst_dep','tb_arr','tb_dep','cit_arr','cit_exit',
                   'tlm_arr','tlm_dep','ckr_arr','ckr_dep','lmb_arr','lmb_dep','ret_id');

    if (empty($errors)) {
        try {
            $db   = getDB();
            $stmt = $db->prepare(
                "INSERT INTO kereta (kode_ka, tipe, direction, bkst_depart, tb_arrive, tb_depart, cit_arrive, cit_exit, tlm_arr, tlm_dep, ckr_arr, ckr_dep, lmb_arr, lmb_dep, return_train_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );
            $stmt->execute([
                $kode, $tipe, $direction,
                $bkst_dep ?: null, $tb_arr ?: null, $tb_dep ?: null,
                $cit_arr  ?: null, $cit_exit ?: null,
                $tlm_arr  ?: null, $tlm_dep ?: null,
                $ckr_arr  ?: null, $ckr_dep ?: null,
                $lmb_arr  ?: null, $lmb_dep ?: null,
                $ret_id   ?: null
            ]);
            header('Location: index.php?msg=' . urlencode("✅ Kereta {$kode} berhasil ditambahkan") . '&type=success');
            exit;
        } catch (Exception $e) {
            $errors[] = 'Database error: ' . $e->getMessage();
        }
    }
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Tambah Kereta — Admin PPKA</title>
    <link rel="stylesheet" href="../assets/css/admin.css?v=<?= time() ?>">
</head>
<body>
<div class="admin-wrap">
    <div class="admin-header">
        <h1>+ Tambah Kereta Baru</h1>
        <a href="index.php" class="back-btn">← Kembali</a>
    </div>

    <?php if ($errors): ?>
        <div class="flash flash-error"><?= implode('<br>', array_map('htmlspecialchars', $errors)) ?></div>
    <?php endif; ?>

    <form method="POST" class="admin-form">
        <div class="form-grid">
            <div class="form-group">
                <label>Kode KA</label>
                <input type="text" name="kode_ka" value="<?= htmlspecialchars($old['kode_ka']) ?>" placeholder="e.g. KRL 2738" required>
            </div>
            <div class="form-group">
                <label>Tipe</label>
                <select name="tipe">
                    <option value="KRL"        <?= $old['tipe']==='KRL'        ?'selected':'' ?>>KRL (Commuterline)</option>
                    <option value="BARANG"      <?= $old['tipe']==='BARANG'     ?'selected':'' ?>>Barang (Freight)</option>
                    <option value="JARAK_JAUH"  <?= $old['tipe']==='JARAK_JAUH' ?'selected':'' ?>>Jarak Jauh (Long Distance)</option>
                </select>
            </div>
            <div class="form-group full">
                <label>Arah / Direction</label>
                <select name="direction">
                    <option value="CIKARANG" <?= $old['direction']==='CIKARANG'?'selected':'' ?>>→ CIKARANG (BKST → TB → CIT)</option>
                    <option value="JAKARTA"  <?= $old['direction']==='JAKARTA' ?'selected':'' ?>>← JAKARTA  (CIT → TB → BKST)</option>
                </select>
            </div>
            <div class="form-group">
                <label>BKST Depart / BKST Arrive</label>
                <input type="time" name="bkst_depart" value="<?= htmlspecialchars($old['bkst_depart'] ?? '') ?>" step="60">
            </div>
            <div class="form-group">
                <label>TB Tiba (Arrive)</label>
                <input type="time" name="tb_arrive" value="<?= htmlspecialchars($old['tb_arrive'] ?? '') ?>" step="60">
            </div>
            <div class="form-group">
                <label>TB Berangkat (Depart)</label>
                <input type="time" name="tb_depart" value="<?= htmlspecialchars($old['tb_depart'] ?? '') ?>" step="60">
            </div>
            <div class="form-group">
                <label>CIT Tiba (Arrive)</label>
                <input type="time" name="cit_arrive" value="<?= htmlspecialchars($old['cit_arrive'] ?? '') ?>" step="60">
            </div>
            <div class="form-group">
                <label>CIT Keluar / CIT Depart (JAKARTA)</label>
                <input type="time" name="cit_exit" value="<?= htmlspecialchars($old['cit_exit'] ?? '') ?>" step="60">
            </div>

            <!-- New Fields for Phase 7.2 -->
            <div class="form-group">
                <label>TLM Tiba</label>
                <input type="time" name="tlm_arr" value="<?= htmlspecialchars($old['tlm_arr'] ?? '') ?>" step="60">
            </div>
            <div class="form-group">
                <label>TLM Berangkat</label>
                <input type="time" name="tlm_dep" value="<?= htmlspecialchars($old['tlm_dep'] ?? '') ?>" step="60">
            </div>
            <div class="form-group">
                <label>CKR Tiba</label>
                <input type="time" name="ckr_arr" value="<?= htmlspecialchars($old['ckr_arr'] ?? '') ?>" step="60">
            </div>
            <div class="form-group">
                <label>CKR Berangkat</label>
                <input type="time" name="ckr_dep" value="<?= htmlspecialchars($old['ckr_dep'] ?? '') ?>" step="60">
            </div>
            <div class="form-group">
                <label>LMB Tiba</label>
                <input type="time" name="lmb_arr" value="<?= htmlspecialchars($old['lmb_arr'] ?? '') ?>" step="60">
            </div>
            <div class="form-group">
                <label>LMB Berangkat</label>
                <input type="time" name="lmb_dep" value="<?= htmlspecialchars($old['lmb_dep'] ?? '') ?>" step="60">
            </div>
            <div class="form-group full">
                <label>Pilih Kereta Balik (Khusus Putar-Balik KRL/Walahar di CKR)</label>
                <select name="return_train_id">
                    <option value="">-- Tidak Ada / Melintas Langsung --</option>
                    <?php foreach ($all_trains as $tr): ?>
                        <option value="<?= $tr['id'] ?>" <?= ($old['return_train_id'] ?? '') == $tr['id'] ? 'selected' : '' ?>>
                            <?= htmlspecialchars($tr['kode_ka']) ?>
                        </option>
                    <?php endforeach; ?>
                </select>
                <small style="color:#888;display:block;margin-top:4px">Jika kereta tiba di CKR lalu diam untuk berganti jadwal dan putar balik, pilih kereta tujuan baliknya di sini.</small>
            </div>
        </div>
        <button type="submit" class="btn-submit">💾 Simpan Kereta</button>
        <a href="index.php" class="btn-cancel">Batal</a>
    </form>
</div>
</body>
</html>
