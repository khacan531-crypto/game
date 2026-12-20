/* =========================================================
   STRIKE 2 — Authentic CS2 Weapons, Tuned CS2 Aim-Punch Spray
   Patterns, Grenade Utility (HE / Flash / Smoke) & 3D Viewmodels
   ========================================================= */
(function (global) {
  'use strict';

  // Authentic Counter-Strike 2 deterministic spray patterns (cumulative [pitchUpDeg, yawRightDeg]).
  // Matches real CS2 bullet wall patterns:
  // AK-47: shots 1-2 tight vertical, 3-7 steep upward climb + slight right drift,
  // 8-13 sharp hook hard LEFT, 14-21 long fast sweep all the way RIGHT, 22-30 swing back LEFT!
  const AK47_PATTERN = [
    [0.00,  0.00], [0.72, -0.04], [1.75,  0.08], [3.00, -0.06], [4.32,  0.26],
    [5.55,  0.76], [6.55,  1.18], [7.22,  0.65], [7.52, -0.85], [7.58, -2.35],
    [7.55, -3.65], [7.50, -4.35], [7.48, -4.15], [7.52, -3.10], [7.58, -1.65],
    [7.62,  0.05], [7.66,  1.75], [7.68,  3.25], [7.70,  4.35], [7.70,  4.85],
    [7.66,  4.45], [7.62,  3.50], [7.58,  2.15], [7.56,  0.65], [7.55, -0.85],
    [7.58, -2.20], [7.62, -3.05], [7.64, -2.65], [7.65, -1.65], [7.66, -0.85]
  ];

  // M4A1-S: ultra-tight CS2 laser climb then compact left-right hook
  const M4A1S_PATTERN = [
    [0.00,  0.00], [0.42,  0.02], [1.10,  0.06], [1.95,  0.14], [2.88,  0.26],
    [3.80,  0.40], [4.62,  0.52], [5.22,  0.22], [5.50, -0.55], [5.58, -1.45],
    [5.60, -2.10], [5.58, -2.25], [5.56, -1.70], [5.58, -0.75], [5.62,  0.40],
    [5.66,  1.45], [5.68,  2.05], [5.66,  1.90], [5.64,  1.15], [5.62,  0.25]
  ];

  // M4A4: brisk 666 RPM vertical climb then classic M4 left -> right -> left top bar
  const M4A4_PATTERN = [
    [0.00,  0.00], [0.50,  0.04], [1.28,  0.10], [2.25,  0.20], [3.35,  0.38],
    [4.42,  0.62], [5.38,  0.86], [6.10,  0.75], [6.50,  0.05], [6.65, -1.05],
    [6.70, -2.15], [6.72, -3.00], [6.70, -3.20], [6.68, -2.55], [6.70, -1.40],
    [6.74, -0.10], [6.78,  1.25], [6.80,  2.40], [6.82,  3.15], [6.80,  3.25],
    [6.78,  2.45], [6.76,  1.25], [6.74, -0.05], [6.76, -1.25], [6.80, -2.15],
    [6.82, -2.40], [6.84, -1.65], [6.85, -0.60], [6.86,  0.45], [6.88,  1.15]
  ];

  const DEAGLE_PATTERN = [
    [0.00, 0.00], [2.20, 0.18], [4.10, -0.35], [5.80, 0.50], [7.00, -0.45], [7.80, 0.30], [8.40, -0.25]
  ];

  const USPS_PATTERN = [
    [0.00, 0.00], [0.62, 0.05], [1.35, -0.07], [2.08, 0.12], [2.72, -0.12], [3.20, 0.09],
    [3.52, -0.06], [3.72, 0.07], [3.85, -0.09], [3.92, 0.06], [3.98, -0.05], [4.02, 0.04]
  ];

  const AWP_PATTERN = [
    [0.00, 0.00], [3.4, 0.25]
  ];

  // MP9 SMG (857 RPM): compact fast climb + playful CS2 SMG zig-zag!
  const MP9_PATTERN = [
    [0.00,  0.00], [0.32,  0.06], [0.78, -0.08], [1.35,  0.14], [2.05,  0.32],
    [2.80,  0.55], [3.55,  0.42], [4.15, -0.15], [4.50, -0.95], [4.68, -1.65],
    [4.75, -2.05], [4.72, -1.75], [4.70, -0.95], [4.72,  0.05], [4.76,  1.05],
    [4.80,  1.85], [4.82,  2.20], [4.80,  1.80], [4.76,  0.95], [4.74, -0.15],
    [4.75, -1.10], [4.78, -1.75], [4.80, -1.55], [4.78, -0.80], [4.76,  0.15],
    [4.78,  0.95], [4.80,  1.45], [4.82,  1.15], [4.80,  0.45], [4.78, -0.25]
  ];

  const DEFS = {
    ak47: {
      id: 'ak47',
      name: 'AK-47',
      category: 'Súng trường (Rifle)',
      buyGroup: 'rifles',
      slot: 1,
      price: 2700,
      killReward: 300,
      desc: 'Biểu tượng CS2: 1 viên xuyên mũ (1-tap HS), độ giật mạnh hình số 7 chuẩn mực.',
      damage: 36,
      armorPen: 0.775,
      woodPen: 0.58,
      hsMult: 4.0,
      rpm: 600,
      cycleTime: 0.10,
      auto: true,
      magSize: 30,
      reserveMax: 90,
      reloadTime: 2.35,
      drawTime: 0.62,
      moveSpeed: 215,
      inaccuracyStand: 0.07,
      inaccuracyCrouch: 0.04,
      inaccuracyMove: 4.8,
      inaccuracyJump: 8.8,
      inaccuracyFire: 0.085,
      maxFireBloom: 0.42,     // Authentic tight CS2 rifle spray cone (crisp "7" bullet line, not random scatter!)
      recoveryTime: 0.37,
      viewPunchRatio: 0.46,   // Authentic CS2 aimPunch camera lift ratio
      kickImpulseDeg: 0.55,   // Crisp muzzle jolt per shot
      kickBack: 0.062,
      kickPitch: 0.088,
      pattern: AK47_PATTERN,
      tracerColor: [1.0, 0.86, 0.42, 0.92],
      hasScope: false,
      suppressed: false,
      muzzleTip: [0, 0.042, -0.58]
    },
    m4a1s: {
      id: 'm4a1s',
      name: 'M4A1-S',
      category: 'Súng trường giảm thanh',
      buyGroup: 'rifles',
      slot: 1,
      price: 2900,
      killReward: 300,
      desc: 'Độ giật cực êm, tâm gọn, giảm thanh mượt mà — bắn burst & giữ góc chuẩn xác.',
      damage: 38,
      armorPen: 0.70,
      woodPen: 0.52,
      hsMult: 3.45,
      rpm: 600,
      cycleTime: 0.10,
      auto: true,
      magSize: 20,
      reserveMax: 80,
      reloadTime: 2.25,
      drawTime: 0.60,
      moveSpeed: 225,
      inaccuracyStand: 0.05,
      inaccuracyCrouch: 0.03,
      inaccuracyMove: 4.0,
      inaccuracyJump: 7.5,
      inaccuracyFire: 0.055,
      maxFireBloom: 0.28,
      recoveryTime: 0.31,
      viewPunchRatio: 0.42,
      kickImpulseDeg: 0.34,
      kickBack: 0.042,
      kickPitch: 0.055,
      pattern: M4A1S_PATTERN,
      tracerColor: [0.82, 0.92, 1.0, 0.45],
      hasScope: false,
      suppressed: true,
      muzzleTip: [0, 0.042, -0.66]
    },
    m4a4: {
      id: 'm4a4',
      name: 'M4A4',
      category: 'Súng trường (Rifle)',
      buyGroup: 'rifles',
      slot: 1,
      price: 3100,
      killReward: 300,
      desc: 'Tốc độ bắn 666 RPM, 30 viên/băng — độ giật sắc nét, lý tưởng spray đa mục tiêu.',
      damage: 33,
      armorPen: 0.70,
      woodPen: 0.52,
      hsMult: 3.9,
      rpm: 666,
      cycleTime: 0.09,
      auto: true,
      magSize: 30,
      reserveMax: 90,
      reloadTime: 2.38,
      drawTime: 0.60,
      moveSpeed: 225,
      inaccuracyStand: 0.07,
      inaccuracyCrouch: 0.04,
      inaccuracyMove: 4.2,
      inaccuracyJump: 7.9,
      inaccuracyFire: 0.07,
      maxFireBloom: 0.35,
      recoveryTime: 0.33,
      viewPunchRatio: 0.44,
      kickImpulseDeg: 0.42,
      kickBack: 0.048,
      kickPitch: 0.068,
      pattern: M4A4_PATTERN,
      tracerColor: [1.0, 0.88, 0.48, 0.88],
      hasScope: false,
      suppressed: false,
      muzzleTip: [0, 0.042, -0.54]
    },
    mp9: {
      id: 'mp9',
      name: 'MP9',
      category: 'Tiểu liên (SMG)',
      buyGroup: 'midtier',
      slot: 1,
      price: 1250,
      killReward: 600,
      desc: 'Tốc độ bắn siêu nhanh 857 RPM, vừa chạy vừa bắn cực ổn ở tầm gần, cơ động cao!',
      damage: 26,
      armorPen: 0.60,
      woodPen: 0.35,
      hsMult: 4.0,
      rpm: 857,
      cycleTime: 0.07,
      auto: true,
      magSize: 30,
      reserveMax: 120,
      reloadTime: 1.95,
      drawTime: 0.48,
      moveSpeed: 240,
      inaccuracyStand: 0.24,
      inaccuracyCrouch: 0.16,
      inaccuracyMove: 1.45,   // Authentic CS2 MP9: very accurate while running & jumping!
      inaccuracyJump: 3.2,
      inaccuracyFire: 0.09,
      maxFireBloom: 0.58,
      recoveryTime: 0.26,
      viewPunchRatio: 0.36,
      kickImpulseDeg: 0.28,
      kickBack: 0.032,
      kickPitch: 0.042,
      pattern: MP9_PATTERN,
      tracerColor: [1.0, 0.90, 0.56, 0.80],
      hasScope: false,
      suppressed: false,
      muzzleTip: [0, 0.040, -0.36]
    },
    awp: {
      id: 'awp',
      name: 'AWP',
      category: 'Súng bắn tỉa (Sniper)',
      buyGroup: 'midtier',
      slot: 1,
      price: 4750,
      killReward: 100,
      desc: 'Sniper huyền thoại: 1 viên hạ gục thân/đầu, 2 mức Zoom (Chuột Phải), đổi nhanh Q.',
      damage: 115,
      armorPen: 0.975,
      woodPen: 0.80,
      hsMult: 4.0,
      rpm: 65,
      cycleTime: 0.88,
      auto: false,
      magSize: 5,
      reserveMax: 30,
      reloadTime: 3.10,
      drawTime: 0.80,
      moveSpeed: 200,
      scopedMoveSpeed: 100,
      inaccuracyStand: 6.4,
      inaccuracyCrouch: 3.6,
      inaccuracyScoped: 0.018,
      inaccuracyMove: 7.4,
      inaccuracyJump: 12.0,
      inaccuracyFire: 1.6,
      maxFireBloom: 3.0,
      recoveryTime: 0.68,
      viewPunchRatio: 0.55,
      kickImpulseDeg: 2.6,
      kickBack: 0.15,
      kickPitch: 0.22,
      pattern: AWP_PATTERN,
      tracerColor: [1.0, 0.95, 0.72, 1.0],
      hasScope: true,
      suppressed: false,
      muzzleTip: [0, 0.048, -0.76]
    },
    deagle: {
      id: 'deagle',
      name: 'DESERT EAGLE',
      category: 'Súng lục hạng nặng',
      buyGroup: 'pistols',
      slot: 2,
      price: 700,
      killReward: 300,
      desc: '1-tap headshot mọi khoảng cách! Giật bật cổ tay mạnh, cần đợi tâm hồi giữa mỗi phát.',
      damage: 53,
      armorPen: 0.932,
      woodPen: 0.55,
      hsMult: 4.0,
      rpm: 267,
      cycleTime: 0.225,
      auto: false,
      magSize: 7,
      reserveMax: 35,
      reloadTime: 1.95,
      drawTime: 0.52,
      moveSpeed: 230,
      inaccuracyStand: 0.08,
      inaccuracyCrouch: 0.05,
      inaccuracyMove: 4.5,
      inaccuracyJump: 9.6,
      inaccuracyFire: 1.75,
      maxFireBloom: 4.5,      // CS2 Deagle: laser 1-tap, wild bloom when spammed!
      recoveryTime: 0.68,
      viewPunchRatio: 0.52,
      kickImpulseDeg: 1.85,
      kickBack: 0.105,
      kickPitch: 0.26,
      pattern: DEAGLE_PATTERN,
      tracerColor: [1.0, 0.88, 0.50, 0.92],
      hasScope: false,
      suppressed: false,
      muzzleTip: [0, 0.048, -0.34]
    },
    usps: {
      id: 'usps',
      name: 'USP-S',
      category: 'Súng lục giảm thanh',
      buyGroup: 'pistols',
      slot: 2,
      price: 200,
      killReward: 300,
      desc: 'Súng lục CT cực chuẩn để 1-tap đầu, ít giật và hồi tâm siêu nhanh.',
      damage: 35,
      armorPen: 0.505,
      woodPen: 0.32,
      hsMult: 4.0,
      rpm: 352,
      cycleTime: 0.17,
      auto: false,
      magSize: 12,
      reserveMax: 24,
      reloadTime: 1.85,
      drawTime: 0.44,
      moveSpeed: 240,
      inaccuracyStand: 0.07,
      inaccuracyCrouch: 0.04,
      inaccuracyMove: 2.3,
      inaccuracyJump: 6.0,
      inaccuracyFire: 0.24,
      maxFireBloom: 1.35,
      recoveryTime: 0.25,
      viewPunchRatio: 0.38,
      kickImpulseDeg: 0.42,
      kickBack: 0.048,
      kickPitch: 0.10,
      pattern: USPS_PATTERN,
      tracerColor: [0.85, 0.92, 1.0, 0.38],
      hasScope: false,
      suppressed: true,
      muzzleTip: [0, 0.042, -0.42]
    },
    knife: {
      id: 'knife',
      name: 'KARAMBIT',
      category: 'Dao cận chiến (Melee)',
      slot: 3,
      price: 0,
      killReward: 1500,
      desc: 'Tốc độ chạy tối đa (250 u/s). Chuột Trái chém nhanh, Chuột Phải đâm chí mạng sau lưng.',
      damage: 40,
      heavyDamage: 65,
      backstabDamage: 180,
      armorPen: 0.85,
      hsMult: 1.0,
      rpm: 140,
      cycleTime: 0.42,
      heavyCycleTime: 0.85,
      auto: true,
      magSize: 0,
      reserveMax: 0,
      reloadTime: 0,
      drawTime: 0.38,
      moveSpeed: 250,
      inaccuracyStand: 0, inaccuracyCrouch: 0, inaccuracyMove: 0, inaccuracyJump: 0, inaccuracyFire: 0,
      recoveryTime: 0.2, viewPunchRatio: 0, kickImpulseDeg: 0, kickBack: 0, kickPitch: 0,
      pattern: [[0, 0]],
      hasScope: false,
      isMelee: true,
      muzzleTip: null
    },
    hegrenade: {
      id: 'hegrenade',
      name: 'HE GRENADE',
      category: 'Lựu đạn nổ',
      slot: 4,
      price: 300,
      maxCarry: 1,
      moveSpeed: 245,
      drawTime: 0.36,
      cycleTime: 0.55,
      fuseTime: 1.65,
      isGrenade: true,
      grenadeType: 'he',
      pattern: [[0, 0]],
      inaccuracyStand: 0, inaccuracyCrouch: 0, inaccuracyMove: 0, inaccuracyJump: 0, inaccuracyFire: 0,
      recoveryTime: 0.2, viewPunchRatio: 0, kickImpulseDeg: 0, kickBack: 0, kickPitch: 0
    },
    flashbang: {
      id: 'flashbang',
      name: 'FLASHBANG',
      category: 'Lựu đạn choáng',
      slot: 5,
      price: 200,
      maxCarry: 2,
      moveSpeed: 245,
      drawTime: 0.36,
      cycleTime: 0.55,
      fuseTime: 1.45,
      isGrenade: true,
      grenadeType: 'flash',
      pattern: [[0, 0]],
      inaccuracyStand: 0, inaccuracyCrouch: 0, inaccuracyMove: 0, inaccuracyJump: 0, inaccuracyFire: 0,
      recoveryTime: 0.2, viewPunchRatio: 0, kickImpulseDeg: 0, kickBack: 0, kickPitch: 0
    },
    smokegrenade: {
      id: 'smokegrenade',
      name: 'SMOKE GRENADE',
      category: 'Lựu đạn khói',
      slot: 6,
      price: 300,
      maxCarry: 1,
      moveSpeed: 245,
      drawTime: 0.36,
      cycleTime: 0.55,
      fuseTime: 1.55,
      isGrenade: true,
      grenadeType: 'smoke',
      pattern: [[0, 0]],
      inaccuracyStand: 0, inaccuracyCrouch: 0, inaccuracyMove: 0, inaccuracyJump: 0, inaccuracyFire: 0,
      recoveryTime: 0.2, viewPunchRatio: 0, kickImpulseDeg: 0, kickBack: 0, kickPitch: 0
    },
    c4: {
      id: 'c4',
      name: 'C4 EXPLOSIVE',
      category: 'Bom C4',
      slot: 7,
      price: 0,
      moveSpeed: 250,
      drawTime: 0.42,
      cycleTime: 0.5,
      isBomb: true,
      pattern: [[0, 0]],
      inaccuracyStand: 0, inaccuracyCrouch: 0, inaccuracyMove: 0, inaccuracyJump: 0, inaccuracyFire: 0,
      recoveryTime: 0.2, viewPunchRatio: 0, kickImpulseDeg: 0, kickBack: 0, kickPitch: 0
    }
  };

  function samplePattern(weaponId, shotFloat, crouchScale) {
    const def = DEFS[weaponId];
    if (!def || !def.pattern || def.pattern.length === 0) return { pitch: 0, yaw: 0 };
    const pat = def.pattern;
    const clamped = Math.max(0, Math.min(pat.length - 1, shotFloat));
    const idx = Math.floor(clamped);
    const frac = clamped - idx;
    const a = pat[idx];
    const b = pat[Math.min(pat.length - 1, idx + 1)];
    const sc = crouchScale || 1.0;
    return {
      pitch: (a[0] + (b[0] - a[0]) * frac) * sc,
      yaw: (a[1] + (b[1] - a[1]) * frac) * sc
    };
  }

  function computeDamage(weaponId, hitZone, targetHasArmor, distMeters) {
    const def = DEFS[weaponId];
    if (!def) return { hpDmg: 0, armorDmg: 0 };
    const falloffBase = def.slot === 2 ? 0.88 : (def.id === 'awp' ? 0.99 : 0.975);
    let raw = def.damage * Math.pow(falloffBase, distMeters / 13.0);

    if (hitZone === 'head') raw *= def.hsMult;
    else if (hitZone === 'stomach') raw *= 1.25;
    else if (hitZone === 'legs') raw *= 0.75;

    let hpDmg = raw;
    let armorDmg = 0;
    if (targetHasArmor && hitZone !== 'legs') {
      hpDmg = raw * def.armorPen;
      armorDmg = Math.max(1, Math.round((raw - hpDmg) * 0.5));
    }
    return { hpDmg: Math.max(1, Math.round(hpDmg)), armorDmg };
  }

  // ---------- Pre-allocated Zero-GC First-Person 3D Viewmodels ----------
  const COL_STEEL    = new Float32Array([0.17, 0.19, 0.22, 1]);
  const COL_DARK     = new Float32Array([0.10, 0.11, 0.13, 1]);
  const COL_CHROME   = new Float32Array([0.76, 0.80, 0.84, 1]);
  const COL_WOOD     = new Float32Array([0.54, 0.29, 0.14, 1]);
  const COL_WOOD_DK  = new Float32Array([0.40, 0.20, 0.09, 1]);
  const COL_MAG_AK   = new Float32Array([0.46, 0.24, 0.12, 1]);
  const COL_AWP_GRN  = new Float32Array([0.27, 0.36, 0.21, 1]);
  const COL_GLOVE    = new Float32Array([0.16, 0.17, 0.19, 1]);
  const COL_SLEEVE   = new Float32Array([0.18, 0.25, 0.36, 1]);
  const COL_AMBER    = new Float32Array([0.95, 0.65, 0.14, 1]);
  const COL_GOLD1    = new Float32Array([0.85, 0.65, 0.22, 1]);
  const COL_GOLD2    = new Float32Array([0.95, 0.78, 0.30, 1]);
  const COL_M4S_BODY = new Float32Array([0.14, 0.15, 0.17, 1]);
  const COL_M4_BODY  = new Float32Array([0.20, 0.21, 0.23, 1]);
  const COL_SILENCER = new Float32Array([0.11, 0.12, 0.14, 1]);
  const COL_HE_OLIVE = new Float32Array([0.26, 0.33, 0.20, 1]);
  const COL_HE_RED   = new Float32Array([0.85, 0.18, 0.18, 1]);
  const COL_FL_BODY  = new Float32Array([0.72, 0.76, 0.80, 1]);
  const COL_FL_BLUE  = new Float32Array([0.18, 0.56, 0.90, 1]);
  const COL_SM_BODY  = new Float32Array([0.48, 0.52, 0.50, 1]);
  const COL_SM_GREEN = new Float32Array([0.22, 0.72, 0.38, 1]);

  // Reusable parts pool so zero objects are allocated during render!
  const POOL = [];
  for (let i = 0; i < 32; i++) {
    POOL.push({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, color: COL_STEEL, spec: 0.35, unlit: false });
  }
  let poolCount = 0;

  function pushPart(x, y, z, rx, ry, rz, sx, sy, sz, color, spec) {
    const p = POOL[poolCount++];
    p.x = x; p.y = y; p.z = z;
    p.rx = rx; p.ry = ry; p.rz = rz;
    p.sx = sx; p.sy = sy; p.sz = sz;
    p.color = color; p.spec = spec; p.unlit = false;
  }

  function pushHands(leftX, leftY, leftZ, rightX, rightY, rightZ) {
    pushPart(rightX, rightY, rightZ, 0, 0, 0, 0.062, 0.064, 0.082, COL_GLOVE, 0.15);
    pushPart(rightX + 0.025, rightY - 0.055, rightZ + 0.14, 0.22, -0.12, 0, 0.068, 0.068, 0.22, COL_SLEEVE, 0.08);
    if (leftX !== null) {
      pushPart(leftX, leftY, leftZ, 0, 0, 0, 0.066, 0.056, 0.085, COL_GLOVE, 0.15);
      pushPart(leftX - 0.055, leftY - 0.065, leftZ + 0.13, 0.28, 0.34, 0, 0.064, 0.064, 0.21, COL_SLEEVE, 0.08);
    }
  }

  // Returns { parts: POOL, count: poolCount } with ZERO allocations!
  function fillViewmodelParts(weaponId, vm) {
    poolCount = 0;
    const boltSlide = (vm && vm.boltSlide) || 0;
    const magDrop = (vm && vm.magDrop) || 0;
    const slashSwing = (vm && vm.slashSwing) || 0;

    if (weaponId === 'ak47') {
      if (global.AK47Model) {
        // High-detail ak47.glb is rendered directly by Renderer3D — keep player gloves/sleeves gripping grip & handguard!
        pushHands(-0.015, -0.025, -0.22, 0.008, -0.075, 0.09);
      } else {
        pushPart(0, 0.02, -0.02, 0, 0, 0, 0.062, 0.078, 0.34, COL_STEEL, 0.48);
        pushPart(0, 0.065, 0.01, 0, 0, 0, 0.056, 0.025, 0.24, COL_DARK, 0.55);
        pushPart(0.042, 0.042, -0.03 + boltSlide * 0.09, 0, 0, 0, 0.03, 0.018, 0.05, COL_CHROME, 0.85);
        pushPart(0, 0.015, -0.27, 0, 0, 0, 0.060, 0.058, 0.19, COL_WOOD, 0.25);
        pushPart(0, 0.052, -0.26, 0, 0, 0, 0.048, 0.032, 0.16, COL_WOOD_DK, 0.22);
        pushPart(0, 0.038, -0.47, 0, 0, 0, 0.024, 0.024, 0.24, COL_DARK, 0.65);
        pushPart(0, 0.062, -0.40, 0, 0, 0, 0.020, 0.018, 0.14, COL_STEEL, 0.55);
        pushPart(0, 0.072, -0.53, 0, 0, 0, 0.016, 0.052, 0.024, COL_DARK, 0.5);
        pushPart(0, 0.076, -0.14, 0, 0, 0, 0.032, 0.02, 0.045, COL_DARK, 0.5);
        pushPart(0, -0.01, 0.24, -0.08, 0, 0, 0.054, 0.088, 0.22, COL_WOOD, 0.22);
        pushPart(0, -0.075, 0.08, 0.32, 0, 0, 0.042, 0.12, 0.052, COL_WOOD_DK, 0.22);
        const my = -0.08 - magDrop * 0.26;
        pushPart(0, my, -0.12, -0.22, 0, 0, 0.042, 0.13, 0.068, COL_MAG_AK, 0.35);
        pushPart(0, my - 0.09, -0.16, -0.48, 0, 0, 0.040, 0.11, 0.065, COL_WOOD_DK, 0.35);
        pushHands(-0.02, -0.03, -0.25, 0.01, -0.08, 0.09);
      }
    } else if (weaponId === 'm4a1s' || weaponId === 'm4a4') {
      if (global.GunPackModels) {
        pushHands(-0.015, -0.025, -0.22, 0.008, -0.075, 0.08);
      } else {
        const isSil = weaponId === 'm4a1s';
        const bodyCol = isSil ? COL_M4S_BODY : COL_M4_BODY;
        pushPart(0, 0.022, -0.02, 0, 0, 0, 0.060, 0.082, 0.29, bodyCol, 0.45);
        pushPart(0, 0.072, -0.04, 0, 0, 0, 0.036, 0.020, 0.30, COL_DARK, 0.55);
        pushPart(0, 0.094, 0.02, 0, 0, 0, 0.032, 0.032, 0.055, COL_DARK, 0.55);
        pushPart(0.033, 0.04, -0.03 + boltSlide * 0.06, 0, 0, 0, 0.012, 0.022, 0.07, COL_CHROME, 0.75);
        pushPart(0, 0.032, -0.27, 0, 0, 0, 0.054, 0.056, 0.22, COL_DARK, 0.38);
        pushPart(0, 0.082, -0.40, 0, 0, 0, 0.018, 0.058, 0.028, COL_DARK, 0.5);
        pushPart(0, 0.038, -0.46, 0, 0, 0, 0.022, 0.022, 0.18, COL_STEEL, 0.65);
        if (isSil) pushPart(0, 0.038, -0.57, 0, 0, 0, 0.038, 0.038, 0.21, COL_SILENCER, 0.5);
        else pushPart(0, 0.038, -0.54, 0, 0, 0, 0.028, 0.028, 0.05, COL_DARK, 0.7);
        pushPart(0, 0.02, 0.22, 0, 0, 0, 0.048, 0.092, 0.20, COL_DARK, 0.3);
        pushPart(0, -0.072, 0.07, 0.28, 0, 0, 0.040, 0.115, 0.052, COL_DARK, 0.28);
        const my = -0.085 - magDrop * 0.25;
        pushPart(0, my, -0.09, -0.10, 0, 0, 0.038, isSil ? 0.14 : 0.18, 0.068, COL_STEEL, 0.5);
        pushHands(-0.02, -0.02, -0.26, 0.01, -0.08, 0.08);
      }
    } else if (weaponId === 'mp9') {
      if (global.GunPackModels) {
        pushHands(-0.015, -0.045, -0.14, 0.008, -0.065, 0.04);
      } else {
        pushPart(0, 0.028, -0.04, 0, 0, 0, 0.056, 0.072, 0.27, COL_STEEL, 0.44);
        pushPart(0, 0.068, -0.05, 0, 0, 0, 0.032, 0.016, 0.24, COL_DARK, 0.55);
        pushPart(0.034, 0.040, -0.04 + boltSlide * 0.055, 0, 0, 0, 0.014, 0.020, 0.05, COL_CHROME, 0.78);
        pushPart(0, 0.038, -0.25, 0, 0, 0, 0.024, 0.024, 0.16, COL_DARK, 0.65);
        pushPart(0, -0.035, -0.15, -0.08, 0, 0, 0.032, 0.085, 0.038, COL_DARK, 0.28);
        pushPart(0.02, 0.02, 0.16, 0, 0, 0, 0.024, 0.056, 0.16, COL_DARK, 0.32);
        pushPart(0, -0.062, 0.04, 0.18, 0, 0, 0.038, 0.11, 0.048, COL_DARK, 0.25);
        const my = -0.10 - magDrop * 0.24;
        pushPart(0, my, 0.03, 0.18, 0, 0, 0.028, 0.16, 0.038, COL_SILENCER, 0.55);
        pushHands(-0.02, -0.04, -0.15, 0.01, -0.06, 0.05);
      }
    } else if (weaponId === 'awp') {
      if (global.GunPackModels) {
        pushHands(-0.015, -0.030, -0.24, 0.008, -0.070, 0.10);
      } else {
        pushPart(0, 0.015, -0.04, 0, 0, 0, 0.066, 0.085, 0.44, COL_AWP_GRN, 0.28);
        pushPart(0, 0.01, 0.26, 0, 0, 0, 0.056, 0.105, 0.22, COL_AWP_GRN, 0.25);
        pushPart(0, -0.055, 0.10, 0.2, 0, 0, 0.048, 0.10, 0.06, COL_DARK, 0.22);
        pushPart(0, 0.048, -0.48, 0, 0, 0, 0.032, 0.032, 0.52, COL_DARK, 0.7);
        pushPart(0, 0.048, -0.74, 0, 0, 0, 0.044, 0.040, 0.065, COL_STEEL, 0.75);
        pushPart(0.048, 0.055 + boltSlide * 0.03, 0.04 + boltSlide * 0.11, 0, 0, -boltSlide * 0.8, 0.045, 0.018, 0.022, COL_CHROME, 0.9);
        pushPart(0, 0.075, -0.02, 0, 0, 0, 0.032, 0.035, 0.025, COL_DARK, 0.5);
        pushPart(0, 0.075, -0.16, 0, 0, 0, 0.032, 0.035, 0.025, COL_DARK, 0.5);
        pushPart(0, 0.108, -0.09, 0, 0, 0, 0.040, 0.040, 0.30, COL_DARK, 0.65);
        pushPart(0, 0.108, -0.25, 0, 0, 0, 0.056, 0.056, 0.09, COL_STEEL, 0.7);
        pushPart(0, 0.108, 0.07, 0, 0, 0, 0.048, 0.048, 0.06, COL_STEEL, 0.7);
        pushPart(0, -0.06 - magDrop * 0.22, -0.10, 0, 0, 0, 0.044, 0.10, 0.09, COL_DARK, 0.4);
        pushHands(-0.02, -0.03, -0.24, 0.01, -0.07, 0.11);
      }
    } else if (weaponId === 'deagle') {
      if (global.GunPackModels) {
        pushHands(-0.032, -0.065, -0.01, 0.006, -0.065, 0.01);
      } else {
        pushPart(0, 0.035, -0.12 + boltSlide * 0.065, 0, 0, 0, 0.044, 0.052, 0.25, COL_CHROME, 0.92);
        pushPart(0, 0.042, -0.25, 0, 0, 0, 0.040, 0.046, 0.11, COL_CHROME, 0.88);
        pushPart(0, 0.005, -0.11, 0, 0, 0, 0.040, 0.026, 0.22, COL_STEEL, 0.6);
        pushPart(0, -0.062, -0.02, 0.28, 0, 0, 0.042, 0.125, 0.062, COL_DARK, 0.22);
        pushPart(0, 0.068, -0.28, 0, 0, 0, 0.010, 0.016, 0.018, COL_DARK, 0.4);
        if (magDrop > 0.01) pushPart(0, -0.09 - magDrop * 0.22, -0.02, 0.28, 0, 0, 0.032, 0.11, 0.046, COL_STEEL, 0.6);
        pushHands(-0.04, -0.07, -0.01, 0.01, -0.07, 0.01);
      }
    } else if (weaponId === 'usps') {
      if (global.GunPackModels) {
        pushHands(-0.032, -0.060, -0.01, 0.006, -0.060, 0.01);
      } else {
        pushPart(0, 0.036, -0.10 + boltSlide * 0.05, 0, 0, 0, 0.036, 0.044, 0.21, COL_STEEL, 0.55);
        pushPart(0, 0.038, -0.31, 0, 0, 0, 0.034, 0.034, 0.21, COL_SILENCER, 0.48);
        pushPart(0, -0.055, -0.02, 0.24, 0, 0, 0.036, 0.115, 0.054, COL_DARK, 0.25);
        if (magDrop > 0.01) pushPart(0, -0.08 - magDrop * 0.20, -0.02, 0.24, 0, 0, 0.028, 0.10, 0.040, COL_STEEL, 0.6);
        pushHands(-0.04, -0.06, -0.01, 0.01, -0.06, 0.01);
      }
    } else if (weaponId === 'knife') {
      const sw = Math.sin(slashSwing * Math.PI);
      const kx = 0.045 - sw * 0.24, ky = 0.008 + sw * 0.03, kz = -0.11 - sw * 0.14;
      const kry = sw * 1.1, krz = 0.35 + sw * 0.65;
      if (!global.KarambitModel) {
        pushPart(kx, ky - 0.02, kz + 0.05, 0.3, kry, krz, 0.026, 0.11, 0.036, COL_DARK, 0.3);
        pushPart(kx + 0.01, ky + 0.045, kz + 0.06, 0, kry, krz, 0.036, 0.036, 0.018, COL_AMBER, 0.85);
        pushPart(kx - 0.02, ky - 0.01, kz - 0.05, -0.35, kry, krz, 0.012, 0.045, 0.11, COL_GOLD1, 0.95);
        pushPart(kx - 0.045, ky + 0.03, kz - 0.13, -0.85, kry, krz, 0.010, 0.034, 0.10, COL_GOLD2, 0.98);
        pushPart(kx + 0.01, ky - 0.03, kz + 0.07, 0, kry * 0.5, 0, 0.066, 0.066, 0.082, COL_GLOVE, 0.18);
        pushPart(kx + 0.04, ky - 0.085, kz + 0.20, 0.24, -0.18, 0, 0.070, 0.070, 0.23, COL_SLEEVE, 0.08);
      } else {
        // Mathematically collinear glove -> wrist -> long forearm sleeve along +Z axis of (rx=0.32, ry=+0.36): dir=(+0.334, -0.315, +0.888)
        const hx = kx - 0.028, hy = ky - 0.004, hz = kz + 0.008;
        const armRx = 0.32, armRy = 0.36 + kry * 0.35, armRz = 0.12;
        const dx = Math.sin(armRy) * Math.cos(armRx);
        const dy = -Math.sin(armRx);
        const dz = Math.cos(armRy) * Math.cos(armRx);
        pushPart(hx,             hy,             hz,             armRx, armRy, armRz, 0.068, 0.048, 0.092, COL_GLOVE,  0.18);
        pushPart(hx + dx * 0.06, hy + dy * 0.06, hz + dz * 0.06, armRx, armRy, armRz, 0.060, 0.048, 0.068, COL_GLOVE,  0.14);
        pushPart(hx + dx * 0.22, hy + dy * 0.22, hz + dz * 0.22, armRx, armRy, armRz, 0.068, 0.058, 0.300, COL_SLEEVE, 0.08);
      }
    } else if (weaponId === 'hegrenade' || weaponId === 'flashbang' || weaponId === 'smokegrenade') {
      // CS2 Hand-Held Grenade Canister with Pin & Throw Pull-Back animation!
      const sw = Math.sin(slashSwing * Math.PI);
      const gx = -0.01, gy = 0.01 + sw * 0.06, gz = -0.08 + sw * 0.16;
      if (!global.GrenadeModels) {
        const bodyCol = weaponId === 'hegrenade' ? COL_HE_OLIVE : (weaponId === 'flashbang' ? COL_FL_BODY : COL_SM_BODY);
        const bandCol = weaponId === 'hegrenade' ? COL_HE_RED : (weaponId === 'flashbang' ? COL_FL_BLUE : COL_SM_GREEN);
        const isHE = weaponId === 'hegrenade';
        pushPart(gx, gy, gz, 0.15, 0, 0.1, isHE ? 0.078 : 0.064, isHE ? 0.095 : 0.135, isHE ? 0.078 : 0.064, bodyCol, 0.35);
        pushPart(gx, gy + 0.01, gz, 0.15, 0, 0.1, isHE ? 0.082 : 0.068, 0.022, isHE ? 0.082 : 0.068, bandCol, 0.45);
        pushPart(gx, gy + (isHE ? 0.062 : 0.082), gz, 0.15, 0, 0.1, 0.032, 0.032, 0.032, COL_DARK, 0.6);
        pushPart(gx + 0.042, gy + 0.02, gz, 0.15, 0, -0.25, 0.014, 0.095, 0.024, COL_STEEL, 0.7);
        pushPart(gx - 0.035, gy + (isHE ? 0.065 : 0.085), gz, 0, 0, 0, 0.032, 0.032, 0.012, COL_CHROME, 0.9);
      }
      // Right hand holding canister
      pushHands(null, 0, 0, gx + 0.012, gy - 0.045, gz + 0.028);
    } else if (weaponId === 'c4') {
      // Tactical CS2 C4 Explosive Package with Keypad & Blinking Red LED!
      const blink = ((performance.now() % 600) < 280);
      pushPart(-0.04, -0.02, -0.04, 0.45, -0.12, 0.05, 0.17, 0.065, 0.13, COL_HE_OLIVE, 0.25);
      pushPart(-0.04, 0.015, -0.04, 0.45, -0.12, 0.05, 0.095, 0.018, 0.085, COL_DARK, 0.55);
      pushPart(-0.04, 0.025, -0.05, 0.45, -0.12, 0.05, 0.058, 0.012, 0.032, COL_SM_GREEN, 0.7);
      pushPart(0.005, 0.026, -0.02, 0.45, -0.12, 0.05, 0.016, 0.014, 0.016, blink ? COL_HE_RED : COL_DARK, 0.9);
      pushHands(-0.11, -0.04, -0.03, 0.03, -0.04, -0.03);
    }

    return { parts: POOL, count: poolCount };
  }

  // Crisp inline SVG Weapon Illustrations for the CS2 Categorized Armory (zero external images!)
  const WEAPON_SVG = {
    ak47: '<svg viewBox="0 0 120 42" fill="none"><path d="M8 22h18l6-5h36l5 3h32v3H73l-4 3H44l-4 11-7-2 3-9H26l-16 6-2-5z" fill="#d8dee9"/><path d="M8 22l16-3v7l-14 4-2-5z" fill="#b86b35"/><path d="M51 17h18v7H51z" fill="#a85c28"/><path d="M57 26l6 13 6-2-5-11h-7z" fill="#7c4724"/><rect x="100" y="13" width="3" height="7" fill="#d8dee9"/></svg>',
    m4a1s: '<svg viewBox="0 0 120 42" fill="none"><path d="M6 19h19v9H6v-9zm19 2h8l3-4h30l3 3h22v5H69l-3 2H46l-3 10-6-1 2-9H25v-6z" fill="#cbd5e1"/><rect x="91" y="19" width="24" height="6" rx="2" fill="#475569"/><rect x="44" y="13" width="14" height="4" fill="#94a3b8"/><path d="M54 27l3 11h6l-2-11h-7z" fill="#64748b"/></svg>',
    m4a4: '<svg viewBox="0 0 120 42" fill="none"><path d="M8 18h20v10H8V18zm20 2h8l3-4h35l3 3h28v5H77l-3 2H49l-3 11-6-1 2-10H28v-6z" fill="#dbe4f0"/><rect x="44" y="12" width="18" height="4" fill="#94a3b8"/><path d="M56 26l4 13h7l-3-13h-8z" fill="#64748b"/><rect x="104" y="18" width="8" height="7" fill="#475569"/></svg>',
    mp9: '<svg viewBox="0 0 120 42" fill="none"><path d="M22 18h14v4H22v-4zm14-3h44v11H64l-4 12h-8l2-12H36V15z" fill="#cbd5e1"/><rect x="80" y="17" width="14" height="5" fill="#64748b"/><rect x="68" y="26" width="6" height="10" rx="1" fill="#475569"/><rect x="52" y="26" width="7" height="14" rx="1" fill="#94a3b8"/></svg>',
    awp: '<svg viewBox="0 0 120 42" fill="none"><path d="M5 20h26l8-3h26l4 3h46v4H68l-5 4H36l-8 5H7l-2-13z" fill="#5e7c44"/><rect x="66" y="19" width="49" height="4" fill="#94a3b8"/><rect x="37" y="10" width="32" height="6" rx="2" fill="#cbd5e1"/><rect x="43" y="16" width="4" height="3" fill="#475569"/><rect x="59" y="16" width="4" height="3" fill="#475569"/><rect x="48" y="27" width="11" height="7" fill="#334155"/></svg>',
    deagle: '<svg viewBox="0 0 120 42" fill="none"><path d="M28 13h58l4 5v6H56l-6 14H37l5-15H28V13z" fill="#e2e8f0"/><path d="M38 24h13l-5 14h-9l4-14z" fill="#334155"/><rect x="78" y="10" width="4" height="3" fill="#94a3b8"/></svg>',
    usps: '<svg viewBox="0 0 120 42" fill="none"><path d="M24 14h42v9H50l-5 14H34l4-14H24v-9z" fill="#cbd5e1"/><rect x="66" y="15" width="32" height="6" rx="2" fill="#475569"/><path d="M35 23h11l-4 14h-8l3-14z" fill="#334155"/></svg>',
    he: '<svg viewBox="0 0 48 48" fill="none"><ellipse cx="24" cy="27" rx="11" ry="13" fill="#4d683b"/><rect x="13" y="24" width="22" height="5" fill="#e11d48"/><rect x="20" y="10" width="8" height="6" fill="#94a3b8"/><circle cx="17" cy="12" r="3.5" stroke="#cbd5e1" stroke-width="2"/></svg>',
    flash: '<svg viewBox="0 0 48 48" fill="none"><rect x="16" y="13" width="16" height="26" rx="4" fill="#cbd5e1"/><rect x="16" y="21" width="16" height="6" fill="#0ea5e9"/><rect x="20" y="8" width="8" height="5" fill="#64748b"/><circle cx="16" cy="11" r="3" stroke="#e2e8f0" stroke-width="2"/></svg>',
    smoke: '<svg viewBox="0 0 48 48" fill="none"><rect x="16" y="13" width="16" height="26" rx="4" fill="#7c8783"/><rect x="16" y="22" width="16" height="6" fill="#22c55e"/><rect x="20" y="8" width="8" height="5" fill="#475569"/><circle cx="16" cy="11" r="3" stroke="#cbd5e1" stroke-width="2"/></svg>',
    armor: '<svg viewBox="0 0 48 48" fill="none"><path d="M24 7l14 5v11c0 9-6 15-14 18-8-3-14-9-14-18V12l14-5z" fill="#3b82f6" fill-opacity="0.28" stroke="#60a5fa" stroke-width="2.5"/><path d="M24 14v18M17 22h14" stroke="#93c5fd" stroke-width="2.5"/></svg>',
    kit: '<svg viewBox="0 0 48 48" fill="none"><rect x="10" y="15" width="28" height="22" rx="4" fill="#0ea5e9" fill-opacity="0.25" stroke="#38bdf8" stroke-width="2.5"/><path d="M18 15v-4h12v4" stroke="#38bdf8" stroke-width="2.5"/><path d="M18 26h12M24 20v12" stroke="#7dd3fc" stroke-width="2.5"/></svg>'
  };

  global.Weapons = {
    DEFS,
    ORDER: ['ak47', 'm4a1s', 'm4a4', 'mp9', 'awp', 'deagle', 'usps', 'knife'],
    SVG: WEAPON_SVG,
    samplePattern,
    computeDamage,
    fillViewmodelParts
  };
})(window);
