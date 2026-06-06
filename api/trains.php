<?php
require_once __DIR__ . '/../config.php';
setCORSHeaders();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

try {
    $db = getDB();
    $stmt = $db->query("SELECT * FROM kereta ORDER BY
        CASE direction
            WHEN 'CIKARANG' THEN bkst_depart
            WHEN 'JAKARTA'  THEN cit_exit
        END ASC");
    $trains = $stmt->fetchAll();

    // Convert TIME fields to seconds-since-midnight for JS engine
    foreach ($trains as &$t) {
        $t['bkst_depart_s'] = timeToSeconds($t['bkst_depart']);
        $t['tb_arrive_s']   = timeToSeconds($t['tb_arrive']);
        $t['tb_depart_s']   = timeToSeconds($t['tb_depart']);
        $t['cit_arrive_s']  = timeToSeconds($t['cit_arrive']);
        $t['cit_exit_s']    = timeToSeconds($t['cit_exit']);
        
        $t['tlm_arr_s']     = timeToSeconds($t['tlm_arr']);
        $t['tlm_dep_s']     = timeToSeconds($t['tlm_dep']);
        $t['ckr_arr_s']     = timeToSeconds($t['ckr_arr']);
        $t['ckr_dep_s']     = timeToSeconds($t['ckr_dep']);
        $t['lmb_arr_s']     = timeToSeconds($t['lmb_arr']);
        $t['lmb_dep_s']     = timeToSeconds($t['lmb_dep']);
    }

    echo json_encode(['success' => true, 'trains' => $trains]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}

function timeToSeconds(?string $time): ?int {
    if ($time === null) return null;
    [$h, $m, $s] = explode(':', $time);
    return (int)$h * 3600 + (int)$m * 60 + (int)$s;
}
