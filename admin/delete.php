<?php
require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: index.php');
    exit;
}

$id = (int)($_POST['id'] ?? 0);
if (!$id) {
    header('Location: index.php?msg=ID+tidak+valid&type=error');
    exit;
}

try {
    $db   = getDB();
    // Get kode_ka for flash message
    $stmt = $db->prepare("SELECT kode_ka FROM kereta WHERE id = ?");
    $stmt->execute([$id]);
    $row  = $stmt->fetch();

    if (!$row) {
        header('Location: index.php?msg=Data+tidak+ditemukan&type=error');
        exit;
    }

    $del  = $db->prepare("DELETE FROM kereta WHERE id = ?");
    $del->execute([$id]);

    $kode = urlencode($row['kode_ka']);
    header("Location: index.php?msg=🗑+{$kode}+berhasil+dihapus&type=success");
    exit;
} catch (Exception $e) {
    $msg = urlencode('Error: ' . $e->getMessage());
    header("Location: index.php?msg={$msg}&type=error");
    exit;
}
