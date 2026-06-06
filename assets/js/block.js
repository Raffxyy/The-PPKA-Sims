/**
 * PPKA Simulator - Block System
 * Supports two maps: tambun and cikarang.
 */

const LAYOUT = {
    CANVAS_W: 1440, CANVAS_H: 480,
    BKST_X1: 0, BKST_X2: 195,
    TB_X1: 560, TB_X2: 940,
    CIT_X1: 1245, CIT_X2: 1440,
    Y: {
        PLAT4: 165, PLAT3: 215, PLAT2: 295, PLAT1: 345,
    },
    SIG: {
        BKST_EXIT: 195, BKST_ENTRY: 195,
        B1A_START: 240, B1A_END: 350, B2A_START: 370, B2A_END: 490,
        TB_ENTRY_A: 530, TB_EXIT_1: 905, TB_EXIT_2: 905,
        B5A_START: 980, B5A_END: 1060, B6A_START: 1080, B6A_END: 1180,
        CIT_ENTRY: 1245, CIT_EXIT: 1245,
        B6B_START: 1080, B6B_END: 1180, B5B_START: 980, B5B_END: 1060,
        TB_EXIT_3: 605, TB_EXIT_4: 605, TB_ENTRY_B: 910,
        B2B_START: 370, B2B_END: 490, B1B_START: 240, B1B_END: 350,
    }
};

const LAYOUT_CKR = {
    CANVAS_W: 1520, CANVAS_H: 620,
    JKT_X1: 0, JKT_X2: 250,
    JKT_THROAT_X1: 250, JKT_THROAT_X2: 450,
    CKR_X1: 510, CKR_X2: 1010,
    LMA_THROAT_X1: 1070, LMA_THROAT_X2: 1270,
    LMA_X1: 1270, LMA_X2: 1520,
    CENTER_Y: 310,
    PLATFORM_LABEL_X: 535,
    Y: {
        P1: 500, P2: 445, P3: 390, P4: 335,
        P5: 280, P6: 225, P7: 170, P8: 115,
    }
};

class Block {
    constructor(id, direction, x1, x2, y, type = 'TRACK') {
        this.id = id;
        this.direction = direction;
        this.x1 = x1;
        this.x2 = x2;
        this.y = y;
        this.type = type;
        this.occupant = null;
    }
    get isFree() { return this.occupant === null; }
    get centerX() { return (this.x1 + this.x2) / 2; }
    occupy(train) { if (!this.isFree) return false; this.occupant = train; return true; }
    release(train) { if (this.occupant === train) { this.occupant = null; return true; } return false; }
}

function _buildBlocksTambun() {
    const L = LAYOUT; const map = {};
    const add = (id, dir, x1, x2, y, type = 'TRACK') => { map[id] = new Block(id, dir, x1, x2, y, type); };
    add('BKST_A',   'CIKARANG', L.BKST_X1,    L.BKST_X2,    L.Y.PLAT2, 'STATION');
    add('B1_A',     'CIKARANG', 240,  350,      L.Y.PLAT2);
    add('B2_A',     'CIKARANG', 370,  500,      L.Y.PLAT2);
    add('TB_PLAT1', 'CIKARANG', L.TB_X1+30, L.TB_X2-30, L.Y.PLAT1, 'PLATFORM');
    add('TB_PLAT2', 'CIKARANG', L.TB_X1+30, L.TB_X2-30, L.Y.PLAT2, 'PLATFORM');
    add('B5_A',     'CIKARANG', 980,  1060,     L.Y.PLAT2);
    add('B6_A',     'CIKARANG', 1080, 1180,     L.Y.PLAT2);
    add('CIT_A',    'CIKARANG', L.CIT_X1,     L.CIT_X2,     L.Y.PLAT2, 'STATION');
    add('CIT_B',    'JAKARTA',  L.CIT_X1,     L.CIT_X2,     L.Y.PLAT4, 'STATION');
    add('B1_B',     'JAKARTA',  1080, 1180,    L.Y.PLAT4);
    add('B2_B',     'JAKARTA',  980,  1060,    L.Y.PLAT4);
    add('TB_PLAT3', 'JAKARTA',  L.TB_X1+30, L.TB_X2-30, L.Y.PLAT3, 'PLATFORM');
    add('TB_PLAT4', 'JAKARTA',  L.TB_X1+30, L.TB_X2-30, L.Y.PLAT4, 'PLATFORM');
    add('B5_B',     'JAKARTA',  370,  500,     L.Y.PLAT4);
    add('B6_B',     'JAKARTA',  240,  350,     L.Y.PLAT4);
    add('BKST_B',   'JAKARTA',  L.BKST_X1,    L.BKST_X2,    L.Y.PLAT4, 'STATION');
    return map;
}

function _buildBlocksCikarang() {
    const L = LAYOUT_CKR; const map = {};
    const add = (id, dir, x1, x2, y, type = 'TRACK') => { map[id] = new Block(id, dir, x1, x2, y, type); };

    add('CKR_JKT_APPROACH', 'CIKARANG', L.JKT_X1, L.JKT_X2, L.CENTER_Y, 'STATION');
    add('CKR_JKT_THROAT',   'BOTH',     L.JKT_THROAT_X1, L.JKT_THROAT_X2, L.CENTER_Y);

    for (let i = 1; i <= 8; i++) {
        add(`CKR_P${i}`, 'BOTH', L.CKR_X1, L.CKR_X2, L.Y[`P${i}`], 'PLATFORM');
        map[`CKR_PLAT${i}`] = map[`CKR_P${i}`];
    }

    add('CKR_LMA_THROAT',   'BOTH',    L.LMA_THROAT_X1, L.LMA_THROAT_X2, L.CENTER_Y);
    add('CKR_LMA_APPROACH', 'JAKARTA', L.LMA_X1, L.LMA_X2, L.CENTER_Y, 'STATION');

    map.TLM_A = map.CKR_JKT_APPROACH;
    map.TLM_B = map.CKR_JKT_APPROACH;
    map.LMB_A = map.CKR_LMA_APPROACH;
    map.LMB_B = map.CKR_LMA_APPROACH;
    map.LMB_C = map.CKR_LMA_APPROACH;
    map.LMB_D = map.CKR_LMA_APPROACH;
    map.APL_TLM_A = map.CKR_JKT_THROAT;
    map.APL_TLM_B = map.CKR_JKT_THROAT;
    map.APL_TLM_C = map.CKR_JKT_THROAT;
    map.APL_TLM_D = map.CKR_JKT_THROAT;
    map.APL_LMB_A = map.CKR_LMA_THROAT;
    map.APL_LMB_B = map.CKR_LMA_THROAT;
    map.APL_LMB_C = map.CKR_LMA_THROAT;
    map.APL_LMB_D = map.CKR_LMA_THROAT;

    return map;
}

function buildBlocks(mapType = 'tambun') {
    return mapType === 'cikarang' ? _buildBlocksCikarang() : _buildBlocksTambun();
}

const ROUTES = {
    CIKARANG: ['BKST_A', 'B1_A', 'B2_A', 'TB_PLAT2', 'B5_A', 'B6_A', 'CIT_A'],
    JAKARTA:  ['CIT_B',  'B1_B', 'B2_B', 'TB_PLAT4', 'B5_B', 'B6_B', 'BKST_B'],
};

const SIDING_ROUTES = {
    CIKARANG: ['BKST_A', 'B1_A', 'B2_A', 'TB_PLAT1', 'B5_A', 'B6_A', 'CIT_A'],
    JAKARTA:  ['CIT_B',  'B1_B', 'B2_B', 'TB_PLAT3', 'B5_B', 'B6_B', 'BKST_B'],
};

const CKR_PLATFORM_META = {
    CKR_P1: { label: 'Jalur 1', service: 'KRL', direction: 'BOTH', role: 'KRL commuter platform' },
    CKR_P2: { label: 'Jalur 2', service: 'KRL', direction: 'BOTH', role: 'KRL commuter platform' },
    CKR_P3: { label: 'Jalur 3', service: 'KRL', direction: 'BOTH', role: 'KRL commuter platform' },
    CKR_P4: { label: 'Jalur 4', service: 'Lokal Walahar', direction: 'BOTH', role: 'Lokal Walahar' },
    CKR_P5: { label: 'Jalur 5', service: 'LMA susul', direction: 'CIKARANG', role: 'Tunggu/susul arah Lemahabang, bisa Walahar' },
    CKR_P6: { label: 'Jalur 6', service: 'LMA main', direction: 'CIKARANG', role: 'Berhenti sebentar atau melintas arah Lemahabang' },
    CKR_P7: { label: 'Jalur 7', service: 'JKT main', direction: 'JAKARTA', role: 'Melintas atau berhenti sebentar arah Jakarta' },
    CKR_P8: { label: 'Jalur 8', service: 'JKT susul', direction: 'JAKARTA', role: 'Tunggu/susul arah Jakarta' },
};

const ROUTES_CKR = {
    JKT_TO_PLATFORM: (plat = 6) => ['CKR_JKT_APPROACH', 'CKR_JKT_THROAT', `CKR_P${plat}`],
    LMA_TO_PLATFORM: (plat = 7) => ['CKR_LMA_APPROACH', 'CKR_LMA_THROAT', `CKR_P${plat}`],
    PLATFORM_TO_LMA: (plat = 6) => [`CKR_P${plat}`, 'CKR_LMA_THROAT', 'CKR_LMA_APPROACH'],
    PLATFORM_TO_JKT: (plat = 7) => [`CKR_P${plat}`, 'CKR_JKT_THROAT', 'CKR_JKT_APPROACH'],
    JKT_THROUGH_LMA: (plat = 6) => ['CKR_JKT_APPROACH', 'CKR_JKT_THROAT', `CKR_P${plat}`, 'CKR_LMA_THROAT', 'CKR_LMA_APPROACH'],
    LMA_THROUGH_JKT: (plat = 7) => ['CKR_LMA_APPROACH', 'CKR_LMA_THROAT', `CKR_P${plat}`, 'CKR_JKT_THROAT', 'CKR_JKT_APPROACH'],
};

const MAP_ROUTE_PRESETS = {
    tambun: [
        { id: 'TB_PLAT1', label: 'Jalur 1', platform: 'TB_PLAT1', direction: 'CIKARANG', desc: 'Siding arah CKR' },
        { id: 'TB_PLAT2', label: 'Jalur 2', platform: 'TB_PLAT2', direction: 'CIKARANG', desc: 'Utama arah CKR' },
        { id: 'TB_PLAT3', label: 'Jalur 3', platform: 'TB_PLAT3', direction: 'JAKARTA', desc: 'Siding arah JKT' },
        { id: 'TB_PLAT4', label: 'Jalur 4', platform: 'TB_PLAT4', direction: 'JAKARTA', desc: 'Utama arah JKT' },
    ],
    cikarang: ['JKT', 'LMA'].flatMap(origin => (
        Object.entries(CKR_PLATFORM_META).map(([platform, meta]) => ({
            id: `CKR_${origin}_${platform}`,
            label: `${origin === 'JKT' ? 'Jakarta' : 'Lemahabang'} -> ${meta.label}`,
            platform,
            origin,
            direction: origin === 'JKT' ? 'CIKARANG' : 'JAKARTA',
            desc: `${meta.service} / ${meta.role}`,
            routePath: origin === 'JKT'
                ? ['CKR_JKT_APPROACH', 'CKR_JKT_THROAT', platform]
                : ['CKR_LMA_APPROACH', 'CKR_LMA_THROAT', platform],
        }))
    )),
};

function _routePlatformNumber(platformId, fallback) {
    const match = String(platformId || '').match(/(\d+)$/);
    return match ? parseInt(match[1], 10) : fallback;
}

function normalizeCkrPlatformId(platformId) {
    if (!platformId) return null;
    const n = _routePlatformNumber(platformId, null);
    return n ? `CKR_P${n}` : platformId;
}

function _defaultCkrPlatform(data) {
    if (data.tipe === 'KRL') return 2;
    if (data.tipe === 'BARANG') return data.direction === 'CIKARANG' ? 5 : 8;
    if (data.kode_ka && String(data.kode_ka).includes('395')) return 4;
    if (data.kode_ka && String(data.kode_ka).includes('396')) return 4;
    return data.direction === 'CIKARANG' ? 6 : 7;
}

function getCikarangRouteForTrain(data, preferredPlatform = null) {
    const plat = _routePlatformNumber(preferredPlatform, _defaultCkrPlatform(data));
    const hasJktDep = data.tlm_dep_s != null || data.tlmDep != null;
    const hasJktArr = data.tlm_arr_s != null || data.tlmArr != null;
    const hasCkrDep = data.ckr_dep_s != null || data.ckrDep != null;
    const hasLmaDep = data.lmb_dep_s != null || data.lmbDep != null;
    const hasLmaArr = data.lmb_arr_s != null || data.lmbArr != null;

    if (data.direction === 'CIKARANG') {
        if (hasJktDep && hasLmaArr) return ROUTES_CKR.JKT_THROUGH_LMA(plat);
        if (hasJktDep) return ROUTES_CKR.JKT_TO_PLATFORM(plat);
        if (hasCkrDep && hasLmaArr) return ROUTES_CKR.PLATFORM_TO_LMA(plat);
        return ROUTES_CKR.JKT_TO_PLATFORM(plat);
    }

    if (hasLmaDep && hasJktArr) return ROUTES_CKR.LMA_THROUGH_JKT(plat);
    if (hasLmaDep) return ROUTES_CKR.LMA_TO_PLATFORM(plat);
    if (hasCkrDep && hasJktArr) return ROUTES_CKR.PLATFORM_TO_JKT(plat);
    return ROUTES_CKR.LMA_TO_PLATFORM(plat);
}

window.LAYOUT = LAYOUT;
window.LAYOUT_CKR = LAYOUT_CKR;
window.Block = Block;
window.buildBlocks = buildBlocks;
window.ROUTES = ROUTES;
window.SIDING_ROUTES = SIDING_ROUTES;
window.ROUTES_CKR = ROUTES_CKR;
window.CKR_PLATFORM_META = CKR_PLATFORM_META;
window.MAP_ROUTE_PRESETS = MAP_ROUTE_PRESETS;
window.normalizeCkrPlatformId = normalizeCkrPlatformId;
window.getCikarangRouteForTrain = getCikarangRouteForTrain;
