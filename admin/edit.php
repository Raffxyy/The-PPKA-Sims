<?php
require_once __DIR__ . '/../config.php';

$id = (int)($_GET['id'] ?? 0);
if (!$id) { header('Location: index.php'); exit; }

$db  = getDB();
$row = $db->prepare("SELECT * FROM kereta WHERE id = ?");
$row->execute([$id]);
$train = $row->fetch();
if (!$train) { header('Location: index.php?msg=Data+tidak+ditemukan&type=error'); exit; }

$all_trains = $db->query("SELECT id, kode_ka FROM kereta WHERE id != $id ORDER BY kode_ka")->fetchAll();

$errors = [];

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

    if (!$kode) $errors[] = 'Kode KA wajib diisi.';
    if (!in_array($tipe, ['KRL','BARANG','JARAK_JAUH'])) $errors[] = 'Tipe tidak valid.';

    if (empty($errors)) {
        try {
            $stmt = $db->prepare(
                "UPDATE kereta SET kode_ka=?, tipe=?, direction=?,
                 bkst_depart=?, tb_arrive=?, tb_depart=?, cit_arrive=?, cit_exit=?,
                 tlm_arr=?, tlm_dep=?, ckr_arr=?, ckr_dep=?, lmb_arr=?, lmb_dep=?, return_train_id=?
                 WHERE id=?"
            );
            $stmt->execute([
                $kode, $tipe, $direction,
                $bkst_dep ?: null, $tb_arr ?: null, $tb_dep ?: null,
                $cit_arr  ?: null, $cit_exit ?: null,
                $tlm_arr  ?: null, $tlm_dep ?: null,
                $ckr_arr  ?: null, $ckr_dep ?: null,
                $lmb_arr  ?: null, $lmb_dep ?: null,
                $ret_id   ?: null,
                $id
            ]);
            header('Location: index.php?msg=' . urlencode("✅ {$kode} berhasil diperbarui") . '&type=success');
            exit;
        } catch (Exception $e) {
            $errors[] = 'Database error: ' . $e->getMessage();
        }
    }
    // repopulate from POST on error
    $train = array_merge($train, [
        'kode_ka'=>$kode,'tipe'=>$tipe,'direction'=>$direction,
        'bkst_depart'=>$bkst_dep,'tb_arrive'=>$tb_arr,'tb_depart'=>$tb_dep,
        'cit_arrive'=>$cit_arr,'cit_exit'=>$cit_exit,
        'tlm_arr'=>$tlm_arr,'tlm_dep'=>$tlm_dep,'ckr_arr'=>$ckr_arr,'ckr_dep'=>$ckr_dep,
        'lmb_arr'=>$lmb_arr,'lmb_dep'=>$lmb_dep,'return_train_id'=>$ret_id
    ]);
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Edit Kereta — Admin PPKA</title>
    <link rel="stylesheet" href="../assets/css/admin.css?v=<?= time() ?>">
</head>
<body>
<div class="admin-wrap">
    <div class="admin-header">
        <h1>✏ Edit: <?= htmlspecialchars($train['kode_ka']) ?></h1>
        <a href="index.php" class="back-btn">← Kembali</a>
    </div>

    <?php if ($errors): ?>
        <div class="flash flash-error"><?= implode('<br>', array_map('htmlspecialchars', $errors)) ?></div>
    <?php endif; ?>

    <form method="POST" class="admin-form">
        <div class="form-grid">
            <div class="form-group">
                <label>Kode KA</label>
                <input type="text" name="kode_ka" value="<?= htmlspecialchars($train['kode_ka']) ?>" required>
            </div>
            <div class="form-group">
                <label>Tipe</label>
                <select name="tipe">
                    <option value="KRL"        <?= $train['tipe']==='KRL'        ?'selected':'' ?>>KRL</option>
                    <option value="BARANG"      <?= $train['tipe']==='BARANG'     ?'selected':'' ?>>Barang</option>
                    <option value="JARAK_JAUH"  <?= $train['tipe']==='JARAK_JAUH' ?'selected':'' ?>>Jarak Jauh</option>
                </select>
            </div>
            <div class="form-group full">
                <label>Arah</label>
                <select name="direction">
                    <option value="CIKARANG" <?= $train['direction']==='CIKARANG'?'selected':'' ?>>→ CIKARANG</option>
                    <option value="JAKARTA"  <?= $train['direction']==='JAKARTA' ?'selected':'' ?>>← JAKARTA</option>
                </select>
            </div>
            <div class="form-group">
                <label>BKST Dep / Arr</label>
                <input type="time" name="bkst_depart" value="<?= substr($train['bkst_depart']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group">
                <label>TB Tiba</label>
                <input type="time" name="tb_arrive" value="<?= substr($train['tb_arrive']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group">
                <label>TB Berangkat</label>
                <input type="time" name="tb_depart" value="<?= substr($train['tb_depart']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group">
                <label>CIT Tiba</label>
                <input type="time" name="cit_arrive" value="<?= substr($train['cit_arrive']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group">
                <label>CIT Keluar</label>
                <input type="time" name="cit_exit" value="<?= substr($train['cit_exit']??'',0,5) ?>" step="60">
            </div>

            <!-- New Fields for Phase 7.2 -->
            <div class="form-group">
                <label>TLM Tiba</label>
                <input type="time" name="tlm_arr" value="<?= substr($train['tlm_arr']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group">
                <label>TLM Berangkat</label>
                <input type="time" name="tlm_dep" value="<?= substr($train['tlm_dep']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group">
                <label>CKR Tiba</label>
                <input type="time" name="ckr_arr" value="<?= substr($train['ckr_arr']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group">
                <label>CKR Berangkat</label>
                <input type="time" name="ckr_dep" value="<?= substr($train['ckr_dep']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group">
                <label>LMB Tiba</label>
                <input type="time" name="lmb_arr" value="<?= substr($train['lmb_arr']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group">
                <label>LMB Berangkat</label>
                <input type="time" name="lmb_dep" value="<?= substr($train['lmb_dep']??'',0,5) ?>" step="60">
            </div>
            <div class="form-group full">
                <label>Pilih Kereta Balik (Turnaround di CKR)</label>
                <select name="return_train_id">
                    <option value="">-- Tidak Ada / Melintas Langsung --</option>
                    <?php foreach ($all_trains as $tr): ?>
                        <option value="<?= $tr['id'] ?>" <?= ($train['return_train_id'] ?? '') == $tr['id'] ? 'selected' : '' ?>>
                            <?= htmlspecialchars($tr['kode_ka']) ?>
                        </option>
                    <?php endforeach; ?>
                </select>
                <small style="color:#888;display:block;margin-top:4px">Jika kereta tiba di CKR lalu putar balik, pilih kereta tujuan baliknya di sini.</small>
            </div>
        </div>
        <button type="submit" class="btn-submit">💾 Update</button>
        <a href="index.php" class="btn-cancel">Batal</a>
    </form>
</div>
</body>
</html>
