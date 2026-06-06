<?php
require_once __DIR__ . '/../config.php';
setCORSHeaders();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$body = json_decode(file_get_contents('php://input'), true);
if (!$body) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid JSON']);
    exit;
}

try {
    $db = getDB();
    $stmt = $db->prepare(
        "INSERT INTO event_log (sim_time, event_type, message) VALUES (?, ?, ?)"
    );
    $stmt->execute([
        $body['sim_time']   ?? '',
        $body['event_type'] ?? 'INFO',
        $body['message']    ?? ''
    ]);
    echo json_encode(['success' => true]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
