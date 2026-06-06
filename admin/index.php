<?php
require_once __DIR__ . '/../config.php';

$flash = '';
if (isset($_GET['msg'])) {
    $msg = htmlspecialchars($_GET['msg']);
    $type = ($_GET['type'] ?? 'success') === 'error' ? 'flash-error' : 'flash-success';
    $flash = "<div class='flash {$type}'>{$msg}</div>";
}

try {
    $db    = getDB();
    $stmt  = $db->query("SELECT * FROM kereta ORDER BY direction, bkst_depart, cit_exit");
    $rows  = $stmt->fetchAll();
} catch (Exception $e) {
    $rows = [];
    $flash = "<div class='flash flash-error'>DB Error: " . htmlspecialchars($e->getMessage()) . "</div>";
}

function tipeBadge(string $tipe): string {
    $map = [
        'KRL'       => ['badge-krl', 'KRL'],
        'BARANG'    => ['badge-bar', 'BRG'],
        'JARAK_JAUH'=> ['badge-jj',  'JJ'],
    ];
    [$cls, $lbl] = $map[$tipe] ?? ['', $tipe];
    return "<span class='badge {$cls}'>{$lbl}</span>";
}

function dirBadge(string $dir): string {
    if ($dir === 'CIKARANG') return "<span class='badge-cik'>→ CIKARANG</span>";
    return "<span class='badge-jkt'>← JAKARTA</span>";
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Admin Panel — PPKA Simulator</title>
    <link rel="stylesheet" href="../assets/css/admin.css?v=<?= time() ?>">
</head>
<body>
<div class="admin-wrap">

    <div class="admin-header">
        <h1>⚙ Admin Panel — Jadwal Kereta</h1>
        <a href="../" class="back-btn">← Kembali ke Simulator</a>
    </div>

    <?= $flash ?>

    <div style="margin-bottom:14px">
        <a href="create.php" class="btn-add">+ Tambah Kereta</a>
    </div>

    <div class="admin-table-wrap">
        <table class="admin-table">
            <thead>
                <tr>
                    <th>#</th>
                    <th>Kode KA</th>
                    <th>Tipe</th>
                    <th>Arah</th>
                    <th>BKST Dep</th>
                    <th>TB Tiba</th>
                    <th>TB Brgkt</th>
                    <th>CIT Tiba</th>
                    <th>CIT Keluar</th>
                    <th>TLM Tiba</th>
                    <th>TLM Brgkt</th>
                    <th>CKR Tiba</th>
                    <th>CKR Brgkt</th>
                    <th>LMB Tiba</th>
                    <th>LMB Brgkt</th>
                    <th>Return ID</th>
                    <th>Aksi</th>
                </tr>
            </thead>
            <tbody>
            <?php if (empty($rows)): ?>
                <tr><td colspan="10" style="text-align:center;color:#555;padding:20px">Belum ada data</td></tr>
            <?php else: foreach ($rows as $r): ?>
                <tr>
                    <td><?= $r['id'] ?></td>
                    <td><?= htmlspecialchars($r['kode_ka']) ?></td>
                    <td><?= tipeBadge($r['tipe']) ?></td>
                    <td><?= dirBadge($r['direction']) ?></td>
                    <td><?= $r['bkst_depart'] ?? '–' ?></td>
                    <td><?= $r['tb_arrive']   ?? '–' ?></td>
                    <td><?= $r['tb_depart']   ?? '–' ?></td>
                    <td><?= $r['cit_arrive']  ?? '–' ?></td>
                    <td><?= $r['cit_exit']    ?? '–' ?></td>
                    <td><?= $r['tlm_arr']     ?? '–' ?></td>
                    <td><?= $r['tlm_dep']     ?? '–' ?></td>
                    <td><?= $r['ckr_arr']     ?? '–' ?></td>
                    <td><?= $r['ckr_dep']     ?? '–' ?></td>
                    <td><?= $r['lmb_arr']     ?? '–' ?></td>
                    <td><?= $r['lmb_dep']     ?? '–' ?></td>
                    <td><?= $r['return_train_id'] ? '#' . $r['return_train_id'] : '–' ?></td>
                    <td>
                        <div class="action-btns">
                            <a href="edit.php?id=<?= $r['id'] ?>" class="btn-edit">Edit</a>
                            <form method="POST" action="delete.php" onsubmit="return confirm('Hapus <?= htmlspecialchars($r['kode_ka']) ?>?')">
                                <input type="hidden" name="id" value="<?= $r['id'] ?>">
                                <button type="submit" class="btn-del">Hapus</button>
                            </form>
                        </div>
                    </td>
                </tr>
            <?php endforeach; endif; ?>
            </tbody>
        </table>
    </div>

    <p style="color:#555;font-size:11px;text-align:center">
        Total: <?= count($rows) ?> kereta &nbsp;|&nbsp; PPKA Simulator v1.0
    </p>

</div>
</body>
</html>
