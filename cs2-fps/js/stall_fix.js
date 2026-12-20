/* =========================================================
   STRIKE 2 — Sửa gian hàng chợ v3 (mẫu A) + chặn cây xuyên tường
   v3: CHỈ ~7 sạp chính (hero) được trưng bày đầy đủ, trải đều
   map; các sạp còn lại thành quầy gỗ che chắn đơn giản (không
   mái/cột/hàng/biển) để map bớt "chợ" mà vẫn giữ cover.
   Sạp chính trưng bày giàu hơn v2: 3 khay 3 màu quả, thùng xếp
   chồng, bao tải, thùng rượu/ghế, biển, thảm, chậu cây, đèn lồng,
   bảng giá. Quả vẫn nằm trong khay (không lơ lửng).
   ---------------------------------------------------------
   Lỗi cũ (ảnh người dùng gửi):
   - Quầy là 1 hộp texture 'crate' khổng lồ, chữ A-02 to đùng.
   - Mái hiên là tấm phẳng mỏng y2.65..2.90, sọc nhỏ.
   - Chỉ 2 cột ở 2 góc đối diện -> nhìn như mái bay.
   - Trái cây là mấy cục nâu bé xíu trên quầy.
   - 3 sạp nằm chìm trong khối nhà đặc (Ngã Tư SE/NW, Phố Bắc).
   - 2 cây cọ (8,-8) và (-8,8) nằm TRONG nhà góc Ngã Tư ->
     tán cây mới xuyên qua tường (mảng xanh trên tường).
   Cách sửa: KHÔNG sửa boxes/collider/đạn/nav. Chỉ thay cách VẼ:
   ẩn box sạp cũ khi dựng geometry, vẽ gian hàng mới bằng
   geometry riêng (ván gỗ, 4 cột, mái dốc sọc to + diềm,
   thùng/trái cây/bao tải to rõ). Sạp chìm trong nhà: bỏ qua,
   không vẽ thay. Cây trong nhà: dời hình vẽ ra góc plaza.
   Format geometry: position(3)+normal(3)+color(3), stride 9.
   ========================================================= */
(function (global) {
  'use strict';

  // ---------- Bảng màu Stylized Cel-Shaded ----------
  var COLORS = {
    woodLight: [0.88, 0.60, 0.28], wood: [0.76, 0.48, 0.21],
    woodDark: [0.52, 0.31, 0.13], woodTop: [0.64, 0.39, 0.17],
    post: [0.46, 0.27, 0.12],
    awningRed: [0.85, 0.28, 0.22], awningTeal: [0.14, 0.54, 0.52],
    awningRedDark: [0.66, 0.20, 0.16], awningTealDark: [0.10, 0.41, 0.40],
    cream: [0.95, 0.89, 0.74], sack: [0.82, 0.70, 0.50],
    orange: [0.95, 0.55, 0.16], apple: [0.82, 0.22, 0.18],
    lime: [0.45, 0.72, 0.25], mango: [0.97, 0.76, 0.25],
    shadow: [0.42, 0.34, 0.22], stem: [0.30, 0.42, 0.16],
    rugRed: [0.62, 0.25, 0.22], rugTeal: [0.20, 0.45, 0.44],
    lantern: [0.98, 0.72, 0.28], leaf: [0.32, 0.58, 0.24],
    leafDark: [0.22, 0.44, 0.18], pot: [0.62, 0.36, 0.22],
    board: [0.30, 0.34, 0.30]
  };

  // ---------- Hằng số chỉnh nhanh (v2) ----------
  var CONFIG = {
    GOODS_DENSITY: 1.0,    // giữ tương thích v2; v3 hero luôn 3 khay
    FRUIT_RADIUS: 0.105,    // bán kính quả cơ bản (m), dao động 0.085..0.115
    MAX_HERO_STALLS: 7,    // tối đa sạp chính trưng bày đầy đủ
    // Tâm (cx,cz) các sạp chính, trải đều map, không chìm trong nhà.
    // Muốn đổi: sửa danh sách này (lấy tâm footprint stallAt).
    HERO_STALL_POSITIONS: [
      [16.0, -40.0],   // Phố Bắc đông (nhánh bắc Ngã Tư / gần Short A)
      [-44.0, -16.0],  // đầu Ngõ Bazaar phía Phố Bắc
      [-45.1, 6.0],    // Ngõ Bazaar giữa
      [-45.1, 22.0],   // Ngõ Bazaar nam (đường vào Site B)
      [-16.0, 40.0],   // Đại lộ Nam tây (gần Site B)
      [-2.0, 40.2],    // Đại lộ Nam giữa (nhánh nam Ngã Tư)
      [20.0, 40.2]     // Đại lộ Nam đông
    ],
    COUNTER_TOP_Y: 1.11,   // mặt bàn quầy (mặt trên tấm slab)
    SHELF_TOP_Y: 1.14,     // ván kệ trong đặt khay
    TRAY_FLOOR_THICK: 0.04,
    TRAY_RIM_H: 0.13       // chiều cao thành khay tính từ mặt kệ
  };

  function approx(a, b, tol) { return Math.abs(a - b) <= (tol || 0.06); }
  function overlapArea(a, b) {
    var x = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
    var z = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
    return (x > 0 && z > 0) ? x * z : 0;
  }
  function seeded(x, z) { // ngẫu nhiên cố định theo vị trí (hash trộn đều)
    var h = Math.imul(Math.round(x * 100) | 0, 374761393) ^
      Math.imul(Math.round(z * 100) | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    var a = (h ^ (h >>> 16)) >>> 0;
    return function () { // mulberry32
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Nhận diện sạp cũ từ boxes ----------
  // Dấu hiệu: box mái tex awningRed/awningTeal, y ~2.65..2.90,
  // footprint mái = footprint sạp nới 0.35 mỗi phía (stallAt).
  function isAwningBox(b) {
    return (b.tex === 'awningRed' || b.tex === 'awningTeal') &&
      approx(b.minY, 2.65, 0.1) && approx(b.maxY, 2.90, 0.1);
  }
  function isTallBuilding(b) { // nhà đặc: tường cao, footprint lớn
    return (b.tex === 'sandstone' || b.tex === 'brick') && b.maxY >= 5 &&
      (b.maxX - b.minX) * (b.maxZ - b.minZ) > 20;
  }

  function findStalls(boxes) {
    boxes = boxes || [];
    var stalls = [];
    boxes.forEach(function (aw) {
      if (!isAwningBox(aw)) return;
      var fp = { // footprint thật của sạp (bỏ phần mái nới 0.35)
        minX: aw.minX + 0.35, maxX: aw.maxX - 0.35,
        minZ: aw.minZ + 0.35, maxZ: aw.maxZ - 0.35
      };
      var base = null, posts = [];
      boxes.forEach(function (b) {
        if (b === aw || b.tex !== 'crate') return;
        // Đế quầy: cao đúng 1.2, footprint khớp sạp.
        // Thùng A-02 thường cao 1.6..2.4 và footprint vuông -> không khớp.
        if (approx(b.maxY, 1.2) && approx(b.minY, 0) &&
            approx(b.minX, fp.minX, 0.08) && approx(b.maxX, fp.maxX, 0.08) &&
            approx(b.minZ, fp.minZ, 0.08) && approx(b.maxZ, fp.maxZ, 0.08)) base = b;
        // Cột cũ: 0.16 vuông, cao 2.65, nằm trong footprint sạp.
        if (approx(b.maxX - b.minX, 0.16, 0.04) && approx(b.maxZ - b.minZ, 0.16, 0.04) &&
            approx(b.maxY, 2.65, 0.1) &&
            b.minX >= fp.minX - 0.05 && b.maxX <= fp.maxX + 0.05 &&
            b.minZ >= fp.minZ - 0.05 && b.maxZ <= fp.maxZ + 0.05) posts.push(b);
      });
      var w = fp.maxX - fp.minX, d = fp.maxZ - fp.minZ;
      var area = w * d, buried = false, buriedBy = null;
      boxes.forEach(function (b) {
        if (buried || !isTallBuilding(b)) return;
        if (overlapArea(fp, b) > area * 0.3) { buried = true; buriedBy = b; }
      });
      stalls.push({
        minX: fp.minX, maxX: fp.maxX, minZ: fp.minZ, maxZ: fp.maxZ,
        cx: (fp.minX + fp.maxX) / 2, cz: (fp.minZ + fp.maxZ) / 2,
        width: w, depth: d, longAxis: w >= d ? 'x' : 'z',
        isTeal: aw.tex === 'awningTeal',
        awning: aw, base: base, posts: posts,
        buried: buried, buriedBy: buriedBy
      });
    });
    return stalls;
  }

  var hiddenCache = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
  function hiddenIds(boxes) {
    if (hiddenCache && hiddenCache.has(boxes)) return hiddenCache.get(boxes);
    var ids = {};
    findStalls(boxes).forEach(function (s) {
      ids[s.awning.id] = true;
      if (s.base) ids[s.base.id] = true;
      s.posts.forEach(function (p) { ids[p.id] = true; });
    });
    if (hiddenCache) hiddenCache.set(boxes, ids);
    return ids;
  }
  // false = ẩn khi VẼ (collider/đạn vẫn nguyên). Thùng A-02 thường
  // không bị ẩn vì không khớp footprint+chiều cao đế sạp.
  function shouldRenderBox(box, boxes) {
    if (!box) return true;
    if (boxes) return !hiddenIds(boxes)[box.id];
    return !isAwningBox(box); // không có boxes: chỉ ẩn được mái
  }

  // ---------- Chặn cây xuyên tường ----------
  // Cây cọ mà tâm nằm trong nhà đặc -> tán xuyên tường.
  // Dời HÌNH VẼ ra góc plaza gần đài phun nước (chỗ trống thật:
  // nhà góc bắt đầu |x|>=6 hoặc |z|>=6, đài phun |x|,|z|<=3.3).
  var TREE_RELOCATIONS = [
    { from: [8, -8], to: [4.8, -4.8] },
    { from: [-8, 8], to: [-4.8, 4.8] }
  ];
  function findBuriedTrees(boxes) {
    boxes = boxes || [];
    var out = [];
    boxes.forEach(function (b) {
      if (b.tex !== 'palmLeaf') return;
      var cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
      var inside = boxes.some(function (h) {
        return isTallBuilding(h) && cx > h.minX && cx < h.maxX && cz > h.minZ && cz < h.maxZ;
      });
      if (!inside) return;
      var rel = null;
      TREE_RELOCATIONS.forEach(function (r) {
        if (approx(cx, r.from[0], 0.6) && approx(cz, r.from[1], 0.6)) rel = r.to;
      });
      out.push({ x: cx, z: cz, relocatedTo: rel }); // null = bỏ vẽ cây này
    });
    return out;
  }
  function shouldRenderTreeAt(x, z, boxes) {
    return !findBuriedTrees(boxes).some(function (t) {
      return approx(x, t.x, 0.6) && approx(z, t.z, 0.6);
    });
  }
  function getCorrectedTreePositions(boxes) {
    var buried = findBuriedTrees(boxes), out = [];
    (boxes || []).forEach(function (b) {
      if (b.tex !== 'palmLeaf') return;
      var cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, hit = null;
      buried.forEach(function (t) { if (approx(cx, t.x, 0.6) && approx(cz, t.z, 0.6)) hit = t; });
      if (!hit) out.push([cx, cz]);
      else if (hit.relocatedTo) out.push(hit.relocatedTo.slice());
    });
    return out;
  }
  // Dùng chung tree_fix.js: đưa bản COPY boxes đã dời cây trong nhà
  // ra plaza cho Strike2TreeFix dựng hình. boxes gốc không đổi,
  // collider thân cây cũ vẫn ở vị trí cũ (trong nhà, vô hình).
  function guardedTreeBoxes(boxes) {
    var buried = findBuriedTrees(boxes);
    if (!buried.length) return boxes;
    return boxes.map(function (b) {
      var isPalmPart = b.tex === 'palmLeaf' ||
        (b.tex === 'crate' && approx(b.maxX - b.minX, 0.64, 0.06) && approx(b.maxY, 5.8, 0.1));
      if (!isPalmPart) return b;
      var cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, hit = null;
      buried.forEach(function (t) { if (approx(cx, t.x, 0.6) && approx(cz, t.z, 0.6)) hit = t; });
      if (!hit) return b;
      if (!hit.relocatedTo) return Object.assign({}, b, { tex: '__skipTree' });
      var dx = hit.relocatedTo[0] - hit.x, dz = hit.relocatedTo[1] - hit.z;
      return Object.assign({}, b, {
        minX: b.minX + dx, maxX: b.maxX + dx, minZ: b.minZ + dz, maxZ: b.maxZ + dz
      });
    });
  }
  function buildGuardedTreeBuffers(gl, boxes, treeFix, opts) {
    if (!treeFix) throw new Error('Can Strike2TreeFix (tree_fix.js) truoc');
    return treeFix.buildTreeBuffers(gl, guardedTreeBoxes(boxes), opts);
  }

  // ---------- Bộ dựng hình stride 9 ----------
  function Builder() { this.verts = []; this.indices = []; }
  Builder.prototype.tri = function (a, b, c, color) {
    if (this.flip) { var tmp = b; b = c; c = tmp; } // sạp quay mặt ngược trục
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var len = Math.hypot(nx, ny, nz) || 1;
    var base = this.verts.length / 9, self = this;
    [a, b, c].forEach(function (p) {
      self.verts.push(p[0], p[1], p[2], nx / len, ny / len, nz / len,
        color[0], color[1], color[2]);
    });
    this.indices.push(base, base + 1, base + 2);
  };
  Builder.prototype.quad = function (a, b, c, d, color) {
    this.tri(a, b, c, color); this.tri(a, c, d, color);
  };
  function shade(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }
  // Hộp trục thẳng, mỗi mặt tô sáng/tối khác nhau cho có khối.
  Builder.prototype.box = function (x0, y0, z0, x1, y1, z1, color) {
    var A = [x0, y0, z0], B = [x1, y0, z0], C = [x1, y0, z1], D = [x0, y0, z1];
    var E = [x0, y1, z0], F = [x1, y1, z0], G = [x1, y1, z1], H = [x0, y1, z1];
    this.quad(E, H, G, F, shade(color, 1.10));       // mặt trên (winding hướng lên, v1 bị ngược -> quầy rỗng)
    this.quad(D, C, G, H, shade(color, 0.96));       // +Z
    this.quad(B, A, E, F, shade(color, 0.82));       // -Z
    this.quad(C, B, F, G, shade(color, 0.90));       // +X
    this.quad(A, D, H, E, shade(color, 0.76));       // -X
  };
  // Quả/trái cây/bao tải: cầu low-poly facet phẳng (luôn hướng pháp tuyến ra ngoài, không bị đảo theo bd.flip!).
  Builder.prototype.ball = function (cx, cy, cz, r, squash, color) {
    var prevFlip = this.flip;
    this.flip = false;
    var seg = 7, rings = 4, pts = [], i, j;
    for (i = 0; i <= rings; i++) {
      var phi = Math.PI * i / rings, row = [];
      for (j = 0; j < seg; j++) {
        var th = 2 * Math.PI * j / seg;
        row.push([cx + r * Math.sin(phi) * Math.cos(th),
          cy + r * squash * Math.cos(phi),
          cz + r * Math.sin(phi) * Math.sin(th)]);
      }
      pts.push(row);
    }
    for (i = 0; i < rings; i++) for (j = 0; j < seg; j++) {
      var j1 = (j + 1) % seg;
      this.quad(pts[i][j], pts[i][j1], pts[i + 1][j1], pts[i + 1][j],
        shade(color, 0.88 + 0.18 * (1 - i / rings)));
    }
    this.flip = prevFlip;
  };

  // Thùng rượu/ghế: trụ low-poly có phình bụng + vành tối (luôn hướng pháp tuyến ra ngoài!).
  Builder.prototype.barrel = function (cx, cz, r, h, color) {
    var prevFlip = this.flip;
    this.flip = false;
    var seg = 9, prof = [[0.82, 0], [0.97, 0.18], [1.05, 0.5], [0.97, 0.82], [0.82, 1]];
    for (var i = 0; i < prof.length - 1; i++) {
      for (var j = 0; j < seg; j++) {
        var a0 = 2 * Math.PI * j / seg, a1 = 2 * Math.PI * (j + 1) / seg;
        var r0 = r * prof[i][0], r1 = r * prof[i + 1][0];
        var band = (i === 0 || i === 3) ? shade(color, 0.55) : shade(color, 0.92 + 0.1 * (j % 2));
        this.quad(
          [cx + r0 * Math.cos(a1), h * prof[i][1], cz + r0 * Math.sin(a1)],
          [cx + r0 * Math.cos(a0), h * prof[i][1], cz + r0 * Math.sin(a0)],
          [cx + r1 * Math.cos(a0), h * prof[i + 1][1], cz + r1 * Math.sin(a0)],
          [cx + r1 * Math.cos(a1), h * prof[i + 1][1], cz + r1 * Math.sin(a1)], band);
      }
    }
    for (var k = 0; k < seg; k++) { // mặt trên
      var b0 = 2 * Math.PI * k / seg, b1 = 2 * Math.PI * (k + 1) / seg;
      this.tri([cx, h, cz],
        [cx + r * 0.82 * Math.cos(b1), h, cz + r * 0.82 * Math.sin(b1)],
        [cx + r * 0.82 * Math.cos(b0), h, cz + r * 0.82 * Math.sin(b0)], shade(color, 1.08));
    }
    this.flip = prevFlip;
  };
  Builder.prototype.shadowDisc = function (cx, cz, rx, rz) {
    var prevFlip = this.flip;
    this.flip = false;
    var seg = 18, i;
    for (i = 0; i < seg; i++) {
      var a0 = 2 * Math.PI * i / seg, a1 = 2 * Math.PI * (i + 1) / seg;
      this.tri([cx, 0.072, cz],
        [cx + rx * Math.cos(a1), 0.072, cz + rz * Math.sin(a1)],
        [cx + rx * Math.cos(a0), 0.072, cz + rz * Math.sin(a0)], COLORS.shadow);
    }
    this.flip = prevFlip;
  };

  // ---------- Dựng 1 gian hàng mẫu A ----------
  // Hệ toạ độ cục bộ: u = trục dài, v = trục sâu (v+ = mặt tiền).
  function buildOneStall(bd, shadowBd, s, opts, audit, hero) {
    opts = opts || {};
    var rand = seeded(s.cx, s.cz);
    var density = (opts.goodsDensity !== undefined) ? opts.goodsDensity : CONFIG.GOODS_DENSITY;
    hero = !!hero; // do buildStallGeometry chọn theo HERO_STALL_POSITIONS
    // Mặt tiền quay ra đường: sạp hàng nam Đại lộ (cz>44) quay bắc,
    // sạp phía đông Ngõ Bazaar quay tây, còn lại quay +v.
    var frontSign = (s.cz > 44 || (s.cx < -40 && s.cx > -48)) ? -1 : 1;
    bd.flip = frontSign < 0;
    var longX = s.longAxis === 'x';
    var L = longX ? s.width : s.depth;   // chiều dài quầy
    var D = longX ? s.depth : s.width;   // chiều sâu quầy
    function P(u, y, v) { // cục bộ -> thế giới (v+ = mặt tiền)
      return longX ? [s.cx + u, y, s.cz + v * frontSign]
                   : [s.cx + v * frontSign, y, s.cz + u];
    }
    function boxUV(u0, y0, v0, u1, y1, v1, color) {
      var a = P(u0, y0, v0), b = P(u1, y1, v1);
      // bd.box always builds outward-facing CCW faces from min..max — disable bd.flip so reversed stalls never invert normals/turn black!
      var prevFlip = bd.flip;
      bd.flip = false;
      bd.box(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]),
             Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2]), color);
      bd.flip = prevFlip;
    }
    var hl = L / 2, hd = D / 2;

    // Raise plain/empty cover stalls slightly (+0.35m) so they stand taller & cleaner, while hero stalls stay at COUNTER_TOP_Y
    var topY = hero ? CONFIG.COUNTER_TOP_Y : 1.46;
    var plankRows = hero ? 4 : 5;
    var plankStep = (topY - 0.14) / plankRows;

    // Đế quầy ván gỗ ngang (KHÔNG texture crate/A-02 nữa):
    // thân trong + hàng ván mặt tiền/mặt sau/hông, màu xen kẽ.
    // Lõi đặc tới sát mặt bàn: nhìn từ trên/sau không thấy rỗng ruột.
    boxUV(-hl + 0.03, 0, -hd + 0.03, hl - 0.03, topY - 0.09, hd - 0.03, COLORS.woodDark);
    var plankCols = [COLORS.woodLight, COLORS.wood, COLORS.woodLight, COLORS.wood, COLORS.woodLight];
    for (var r = 0; r < plankRows; r++) {
      var y0 = 0.04 + r * plankStep, y1 = y0 + plankStep - 0.035, c = plankCols[r % plankCols.length];
      boxUV(-hl + 0.02, y0, hd - 0.05, hl - 0.02, y1, hd + 0.01, c);        // mặt tiền
      boxUV(-hl + 0.02, y0, -hd - 0.01, hl - 0.02, y1, -hd + 0.05, shade(c, 0.9)); // mặt sau
      boxUV(-hl - 0.01, y0, -hd + 0.02, -hl + 0.05, y1, hd - 0.02, shade(c, 0.94));
      boxUV(hl - 0.05, y0, -hd + 0.02, hl + 0.01, y1, hd - 0.02, shade(c, 0.94));
    }
    // Mặt bàn ván dọc nhô 0.10: 5 dải ván màu xen kẽ + khe tối,
    // không còn tấm cam phẳng khổng lồ như ảnh lỗi v2.
    var topShades = [1.12, 0.98, 1.08, 0.94, 1.05];
    for (var ts = 0; ts < 5; ts++) {
      var tv0 = -hd - 0.10 + (2 * hd + 0.20) * ts / 5;
      var tv1 = -hd - 0.10 + (2 * hd + 0.20) * (ts + 1) / 5;
      boxUV(-hl - 0.10, topY - 0.09, tv0 + 0.012,
        hl + 0.10, topY, tv1 - 0.012,
        shade(COLORS.woodTop, topShades[ts]));
    }
    // Gờ viền tối quanh mặt bàn.
    boxUV(-hl - 0.11, topY - 0.05, hd + 0.06,
      hl + 0.11, topY + 0.015, hd + 0.11, COLORS.woodDark);
    boxUV(-hl - 0.11, topY - 0.05, -hd - 0.11,
      hl + 0.11, topY + 0.015, -hd - 0.06, COLORS.woodDark);
    // Ván kệ trong: khay quả đặt trên ván này (SHELF_TOP_Y), chỉ sạp chính.
    if (hero) boxUV(-hl + 0.08, CONFIG.COUNTER_TOP_Y, -hd + 0.08,
      hl - 0.08, CONFIG.SHELF_TOP_Y, hd - 0.08, shade(COLORS.woodTop, 0.92));
    // Chân quầy nhỏ 4 góc.
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (sg) {
      boxUV(sg[0] * (hl - 0.16) - 0.06, 0, sg[1] * (hd - 0.16) - 0.06,
        sg[0] * (hl - 0.16) + 0.06, 0.10, sg[1] * (hd - 0.16) + 0.06, COLORS.post);
    });

    if (!hero) {
      // Sạp thường v3: CHỈ quầy gỗ che chắn. Không mái/cột/hàng/biển.
      // Collider đế quầy khớp hình vẽ; collider mái/cột cũ phía trên
      // vẫn còn (mái cao 2.65, cột mỏng) — xem README nếu muốn xoá hẳn.
      if (shadowBd) shadowBd.shadowDisc(s.cx + 0.25, s.cz + 0.22, hl + 0.35, hd + 0.35);
      bd.flip = false;
      return;
    }
    // 4 cột góc (cũ chỉ có 2 cột chéo -> mái bay).
    var postU = hl - 0.14, postV = hd - 0.14;
    [[-postU, postV, 2.88], [postU, postV, 2.88],
     [-postU, -postV, 3.28], [postU, -postV, 3.28]].forEach(function (p) {
      boxUV(p[0] - 0.05, 0, p[1] - 0.05, p[0] + 0.05, p[2], p[1] + 0.05, COLORS.post);
    });
    // Xà ngang đỡ mái mặt tiền + mặt sau.
    boxUV(-postU, 2.80, postV - 0.04, postU, 2.89, postV + 0.04, COLORS.post);
    boxUV(-postU, 3.20, -postV - 0.04, postU, 3.29, -postV + 0.04, COLORS.post);

    // Mái dốc sọc TO đỏ/teal: mặt tiền thấp 2.52, mặt sau cao 2.96,
    // võng nhẹ ở giữa, vẽ cả mặt dưới tối hơn + diềm trước 0.30.
    var stripes = Math.max(6, Math.round(L / 0.55));
    var sw = (L + 0.7) / stripes;
    for (var i = 0; i < stripes; i++) {
      var u0 = -hl - 0.35 + i * sw, u1 = u0 + sw;
      var red = (i % 2 === 0) !== s.isTeal;
      var top = red ? COLORS.awningRed : COLORS.awningTeal;
      var under = red ? COLORS.awningRedDark : COLORS.awningTealDark;
      var vSegs = [[hd + 0.42, 2.86], [0.2, 3.02], [-hd + 0.1, 3.20], [-hd - 0.36, 3.32]];
      for (var k = 0; k < vSegs.length - 1; k++) {
        var a = P(u0, vSegs[k][1], vSegs[k][0]), bq = P(u1, vSegs[k][1], vSegs[k][0]);
        var cq = P(u1, vSegs[k + 1][1], vSegs[k + 1][0]), dq = P(u0, vSegs[k + 1][1], vSegs[k + 1][0]);
        bd.quad(a, bq, cq, dq, shade(top, 1 - k * 0.05));
        bd.quad(bq, a, dq, cq, under); // mặt dưới
      }
      // Diềm mái mặt tiền.
      bd.quad(P(u0, 2.86, hd + 0.42), P(u1, 2.86, hd + 0.42),
        P(u1, 2.58, hd + 0.42), P(u0, 2.58, hd + 0.42), shade(top, 0.92));
      bd.quad(P(u1, 2.86, hd + 0.42), P(u0, 2.86, hd + 0.42),
        P(u0, 2.58, hd + 0.42), P(u1, 2.58, hd + 0.42), under);
    }
    // Vải che hông một bên (một số sạp).
    if (rand() < 0.75) {
      var side = rand() < 0.5 ? -1 : 1;
      var cloth = s.isTeal ? COLORS.awningTealDark : COLORS.awningRedDark;
      bd.quad(P(side * (hl + 0.02), 2.90, hd - 0.05), P(side * (hl + 0.02), 3.24, -hd + 0.05),
        P(side * (hl + 0.02), 1.15, -hd + 0.05), P(side * (hl + 0.02), 1.15, hd - 0.05), cloth);
      bd.quad(P(side * (hl + 0.02), 3.24, -hd + 0.05), P(side * (hl + 0.02), 2.90, hd - 0.05),
        P(side * (hl + 0.02), 1.15, hd - 0.05), P(side * (hl + 0.02), 1.15, -hd + 0.05), shade(cloth, 0.85));
    }
    // Biển "CHỢ SA MẠC" treo đầu phải dưới mái (như ảnh mẫu):
    // bảng kem viền gỗ, chữ vẽ bằng ô vuông nhỏ màu nâu đậm.
    { // biển sạp chính
      var signU = hl - 0.85, signV = hd + 0.34, signY = 2.02;
      boxUV(signU - 0.80, signY, signV, signU + 0.80, signY + 0.46, signV + 0.05, COLORS.post);
      boxUV(signU - 0.74, signY + 0.05, signV + 0.05, signU + 0.74, signY + 0.41, signV + 0.075, COLORS.cream);
      boxUV(signU - 0.70, signY + 0.46, signV + 0.01, signU - 0.64, 2.58, signV + 0.04, COLORS.post);
      boxUV(signU + 0.64, signY + 0.46, signV + 0.01, signU + 0.70, 2.58, signV + 0.04, COLORS.post);
      var FONT = { // font ô 3x5, bỏ dấu cho gọn (CHỢ->CHO., MẠC->MAC.)
        C: ['111','100','100','100','111'], H: ['101','101','111','101','101'],
        O: ['111','101','101','101','111'], S: ['111','100','111','001','111'],
        A: ['111','101','111','101','101'], M: ['101','111','111','101','101'],
        ' ': ['000','000','000','000','000']
      };
      var word = 'CHO SA MAC', px = 0.032, x0 = signU - (word.length * 4 - 1) * px / 2;
      for (var li = 0; li < word.length; li++) {
        var glyph = FONT[word[li]] || FONT[' '];
        for (var gy = 0; gy < 5; gy++) for (var gx = 0; gx < 3; gx++) {
          if (glyph[gy][gx] !== '1') continue;
          var pu = x0 + (li * 4 + gx) * px, py = signY + 0.36 - gy * px;
          bd.quad(P(pu, py - px * 0.85, signV + 0.115), P(pu + px * 0.85, py - px * 0.85, signV + 0.115),
            P(pu + px * 0.85, py, signV + 0.115), P(pu, py, signV + 0.115),
            [0.35, 0.20, 0.10]);
        }
      }
      // Chấm dấu dưới Ợ/Ạ cho gần chữ thật.
      [2, 7].forEach(function (li2) {
        var du = x0 + (li2 * 4 + 1) * px;
        bd.quad(P(du, signY + 0.075 - px * 0.7, signV + 0.115), P(du + px * 0.85, signY + 0.075 - px * 0.7, signV + 0.115),
          P(du + px * 0.85, signY + 0.075, signV + 0.115),
          P(du, signY + 0.075, signV + 0.115), [0.35, 0.20, 0.10]);
      });
    }

    // ---------- Hàng hoá v2: ÍT và nằm gọn trong khay ----------
    // Quả chỉ nằm trong khay nông trên ván kệ. Tâm quả =
    // trayFloorY + r*0.82 (chìm nhẹ vào đáy khay, không lơ lửng,
    // không lăn ra ngoài footprint khay).
    var fruitCols = [COLORS.orange, COLORS.apple, COLORS.lime, COLORS.mango];
    var trayFloorY = CONFIG.SHELF_TOP_Y + CONFIG.TRAY_FLOOR_THICK;
    var trayW = Math.min(1.02, L * 0.30), trayD = Math.min(0.58, D * 0.66);
    function buildTray(cu, cv, withSecondLayer, colorIdx) {
      var hw2 = trayW / 2, hd2 = trayD / 2, rimTop = CONFIG.SHELF_TOP_Y + CONFIG.TRAY_RIM_H;
      // Đáy khay + 4 thành khay.
      boxUV(cu - hw2, CONFIG.SHELF_TOP_Y, cv - hd2, cu + hw2, trayFloorY, cv + hd2, COLORS.wood);
      boxUV(cu - hw2, CONFIG.SHELF_TOP_Y, cv + hd2 - 0.035, cu + hw2, rimTop, cv + hd2, COLORS.woodDark);
      boxUV(cu - hw2, CONFIG.SHELF_TOP_Y, cv - hd2, cu + hw2, rimTop, cv - hd2 + 0.035, COLORS.woodDark);
      boxUV(cu - hw2, CONFIG.SHELF_TOP_Y, cv - hd2, cu - hw2 + 0.035, rimTop, cv + hd2, COLORS.woodDark);
      boxUV(cu + hw2 - 0.035, CONFIG.SHELF_TOP_Y, cv - hd2, cu + hw2, rimTop, cv + hd2, COLORS.woodDark);
      var fc = fruitCols[colorIdx % fruitCols.length];
      var cols = 4, rows = 2;
      var placed = [];
      for (var ri = 0; ri < rows; ri++) for (var ci2 = 0; ci2 < cols; ci2++) {
        var r = Math.max(0.085, Math.min(0.115,
          CONFIG.FRUIT_RADIUS * (0.9 + rand() * 0.25)));
        // Lưới đều trong lòng khay, jitter nhỏ, luôn trong footprint.
        var fu = cu + (cols === 1 ? 0 : (ci2 / (cols - 1) - 0.5) * (trayW - 0.07 - 2 * r))
          + (rand() - 0.5) * 0.02;
        var fv = cv + (rows === 1 ? 0 : (ri / (rows - 1) - 0.5) * (trayD - 0.07 - 2 * r))
          + (rand() - 0.5) * 0.02;
        var cy = trayFloorY + r * 0.82;
        var fp = P(fu, cy, fv);
        bd.ball(fp[0], fp[1], fp[2], r, 0.92, shade(fc, 0.9 + rand() * 0.2));
        // Cuống nhỏ.
        boxUV(fu - 0.008, cy + r * 0.82, fv - 0.008, fu + 0.008, cy + r * 0.82 + 0.035, fv + 0.008, COLORS.stem);
        placed.push({ u: fu, v: fv, r: r, cy: cy });
        if (audit) audit.push({ x: fp[0], y: cy, z: fp[2], r: r, layer: 1,
          trayFloorY: trayFloorY, counterTopY: CONFIG.COUNTER_TOP_Y,
          stall: [s.cx, s.cz], hero: hero });
      }
      // Lớp 2: chỉ sạp chính, 2-3 quả nằm lọt giữa lớp 1.
      if (withSecondLayer) {
        var n2 = density >= 0.85 ? 3 : 2;
        for (var k2 = 0; k2 < n2; k2++) {
          var base = placed[Math.floor(placed.length / 2) + (k2 - 1)] || placed[0];
          var r2 = Math.max(0.085, Math.min(0.11, CONFIG.FRUIT_RADIUS * (0.9 + rand() * 0.2)));
          var fu2 = base.u + (k2 - 1) * r2 * 1.15, fv2 = base.v + (rand() - 0.5) * 0.03;
          var cy2 = base.cy + r2 * 1.28; // tựa lên lớp 1, không bay
          var fp2 = P(fu2, cy2, fv2);
          bd.ball(fp2[0], fp2[1], fp2[2], r2, 0.92, shade(fc, 1.02));
          boxUV(fu2 - 0.008, cy2 + r2 * 0.82, fv2 - 0.008, fu2 + 0.008, cy2 + r2 * 0.82 + 0.035, fv2 + 0.008, COLORS.stem);
          if (audit) audit.push({ x: fp2[0], y: cy2, z: fp2[2], r: r2, layer: 2,
            trayFloorY: trayFloorY, counterTopY: CONFIG.COUNTER_TOP_Y,
            stall: [s.cx, s.cz], hero: hero });
        }
      }
    }
    // 3 khay 3 màu trải ngang quầy, khay giữa xếp lớp 2.
    var trayUs = [-L * 0.31, 0, L * 0.31];
    var colorStart = Math.floor(rand() * fruitCols.length);
    trayUs.forEach(function (tu, ti) {
      buildTray(tu, 0.04, ti === 1, colorStart + ti);
    });
    { // đồ trang trí sạp chính
      // Đồ trang trí CHỈ ở sạp chính: 1 bao tải, 2 thùng rượu,
      // ghế đẩu, 1 thùng gỗ dưới đất (đáy đúng y=0, không quả rời).
      // Thảm sọc trước quầy (nằm sát đất, không cản đường).
      for (var ri2 = 0; ri2 < 6; ri2++) {
        var ru0 = -hl + 0.15 + (L - 0.3) * ri2 / 6;
        var ru1 = -hl + 0.15 + (L - 0.3) * (ri2 + 1) / 6;
        boxUV(ru0, 0.012, hd + 0.18, ru1 - 0.02, 0.035, hd + 1.05,
          ri2 % 2 ? COLORS.rugTeal : COLORS.rugRed);
      }
      // Bao tải đôi bên trái.
      var sackP = P(-hl + 0.30, 0.26, hd + 0.42);
      bd.ball(sackP[0], sackP[1], sackP[2], 0.30, 0.88, COLORS.sack);
      var sackP2 = P(-hl + 0.78, 0.21, hd + 0.36);
      bd.ball(sackP2[0], sackP2[1], sackP2[2], 0.24, 0.88, shade(COLORS.sack, 0.9));
      // Thùng rượu đôi + ghế đẩu bên phải (như ảnh mẫu).
      var barrel1 = P(hl - 0.52, 0, hd + 0.60), barrel2 = P(hl - 1.16, 0, hd + 0.55);
      bd.barrel(barrel1[0], barrel1[2], 0.29, 0.76, COLORS.wood);
      bd.barrel(barrel2[0], barrel2[2], 0.26, 0.68, shade(COLORS.wood, 0.92));
      var stool = P(hl - 1.72, 0, hd + 0.58);
      bd.barrel(stool[0], stool[2], 0.23, 0.42, COLORS.woodLight);
      // Thùng gỗ xếp chồng bên hông phải, đáy chạm đất/khớp nhau.
      boxUV(hl + 0.16, 0, hd - 0.78, hl + 0.90, 0.42, hd - 0.06, COLORS.wood);
      boxUV(hl + 0.13, 0.42, hd - 0.81, hl + 0.93, 0.49, hd - 0.03, COLORS.woodDark);
      boxUV(hl + 0.24, 0.49, hd - 0.70, hl + 0.82, 0.85, hd - 0.14, shade(COLORS.wood, 1.05));
      boxUV(hl + 0.21, 0.85, hd - 0.73, hl + 0.85, 0.91, hd - 0.11, COLORS.woodDark);
      // Chậu cây bên hông trái: chậu + tán khối.
      var potP = P(-hl - 0.42, 0, hd - 0.35);
      bd.barrel(potP[0], potP[2], 0.24, 0.38, COLORS.pot);
      var leafP = P(-hl - 0.42, 0.72, hd - 0.35);
      bd.ball(leafP[0], leafP[1], leafP[2], 0.36, 0.9, COLORS.leaf);
      var leafP2 = P(-hl - 0.62, 0.55, hd - 0.18);
      bd.ball(leafP2[0], leafP2[1], leafP2[2], 0.24, 0.9, COLORS.leafDark);
      // Đèn lồng treo góc mái trái (tĩnh): dây + thân + nắp.
      var lanU = -hl + 0.28, lanV = hd + 0.30;
      boxUV(lanU - 0.015, 2.42, lanV - 0.015, lanU + 0.015, 2.72, lanV + 0.015, COLORS.post);
      var lanP = P(lanU, 2.28, lanV);
      bd.ball(lanP[0], lanP[1], lanP[2], 0.15, 1.15, COLORS.lantern);
      boxUV(lanU - 0.09, 2.42, lanV - 0.09, lanU + 0.09, 2.47, lanV + 0.09, COLORS.woodDark);
      boxUV(lanU - 0.09, 2.08, lanV - 0.09, lanU + 0.09, 2.13, lanV + 0.09, COLORS.woodDark);
      // Bảng giá dựng trước quầy trái: bảng + 2 chân + vệt phấn.
      var bdU = -hl + 0.55, bdV = hd + 0.85;
      boxUV(bdU - 0.30, 0.28, bdV, bdU + 0.30, 0.92, bdV + 0.05, COLORS.board);
      boxUV(bdU - 0.26, 0, bdV + 0.01, bdU - 0.20, 0.30, bdV + 0.05, COLORS.post);
      boxUV(bdU + 0.20, 0, bdV + 0.01, bdU + 0.26, 0.30, bdV + 0.05, COLORS.post);
      for (var li3 = 0; li3 < 3; li3++) {
        boxUV(bdU - 0.20, 0.74 - li3 * 0.16, bdV + 0.05,
          bdU + 0.12 - li3 * 0.06, 0.78 - li3 * 0.16, bdV + 0.065, COLORS.cream);
      }
    }
    if (shadowBd) shadowBd.shadowDisc(s.cx + 0.35, s.cz + 0.30, hl + 0.55, hd + 0.55);
    bd.flip = false;
  }

  // ---------- API chính ----------
  // Chọn sạp chính: khớp HERO_STALL_POSITIONS (hoặc opts.heroPositions),
  // bỏ sạp chìm, tối đa MAX_HERO_STALLS (hoặc opts.maxHeroStalls).
  function selectHeroStalls(stalls, opts) {
    opts = opts || {};
    var positions = opts.heroPositions || CONFIG.HERO_STALL_POSITIONS;
    var maxHero = (opts.maxHeroStalls !== undefined)
      ? opts.maxHeroStalls : CONFIG.MAX_HERO_STALLS;
    var heroes = [];
    positions.forEach(function (pos) {
      if (heroes.length >= maxHero) return;
      var best = null, bestD = 1.6;
      stalls.forEach(function (s) {
        if (s.buried || heroes.indexOf(s) >= 0) return;
        var d = Math.hypot(s.cx - pos[0], s.cz - pos[1]);
        if (d < bestD) { bestD = d; best = s; }
      });
      if (best) heroes.push(best);
    });
    if (opts.forceHero) { // tương thích demo cũ: mọi sạp vẽ đều là hero
      heroes = stalls.filter(function (s) { return !s.buried; }).slice(0, Math.max(maxHero, 99));
    }
    return heroes;
  }
  function buildStallGeometry(boxes, opts) {
    opts = opts || {};
    var stalls = findStalls(boxes);
    var heroes = selectHeroStalls(stalls, opts);
    var bd = new Builder(), shadows = new Builder();
    var built = 0, buried = [], audit = [], heroCount = 0, plainCount = 0;
    stalls.forEach(function (s) {
      if (s.buried && !opts.buildBuried) { buried.push(s); return; }
      var isHero = heroes.indexOf(s) >= 0;
      buildOneStall(bd, shadows, s, opts, audit, isHero); built++;
      if (isHero) heroCount++; else plainCount++;
    });
    return {
      vertices: new Float32Array(bd.verts),
      indices: new Uint32Array(bd.indices),
      stride: 9,
      stallCount: stalls.length, builtCount: built,
      buriedCount: buried.length,
      buriedPositions: buried.map(function (s) { return [s.cx, s.cz]; }),
      heroCount: heroCount, plainCount: plainCount,
      heroPositions: heroes.map(function (s) { return [s.cx, s.cz]; }),
      fruitCount: audit.length,
      fruitAudit: audit,
      hiddenCount: stalls.reduce(function (n, s) {
        return n + 1 + (s.base ? 1 : 0) + s.posts.length;
      }, 0),
      shadow: {
        vertices: new Float32Array(shadows.verts),
        indices: new Uint32Array(shadows.indices), stride: 9
      }
    };
  }
  function upload(gl, geo) {
    var vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, geo.vertices, gl.STATIC_DRAW);
    var ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);
    return { vbo: vbo, ibo: ibo, count: geo.indices.length, stride: geo.stride };
  }
  function buildStallBuffers(gl, boxes, opts) {
    var geo = buildStallGeometry(boxes, opts);
    return {
      stalls: upload(gl, geo), shadow: upload(gl, geo.shadow),
      stallCount: geo.stallCount, builtCount: geo.builtCount,
      buriedCount: geo.buriedCount, buriedPositions: geo.buriedPositions,
      heroCount: geo.heroCount, plainCount: geo.plainCount,
      heroPositions: geo.heroPositions, fruitCount: geo.fruitCount,
      hiddenCount: geo.hiddenCount
    };
  }
  function drawPart(gl, part, u, alpha) {
    if (!part.count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, part.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.ibo);
    var stride = part.stride * 4;
    gl.enableVertexAttribArray(u.aPos);
    gl.vertexAttribPointer(u.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(u.aNormal);
    gl.vertexAttribPointer(u.aNormal, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(u.aColor);
    gl.vertexAttribPointer(u.aColor, 3, gl.FLOAT, false, stride, 24);
    if (u.uAlpha) gl.uniform1f(u.uAlpha, alpha);
    gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);
  }
  function drawStalls(gl, buffers, u) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    drawPart(gl, buffers.shadow, u, 0.28);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    drawPart(gl, buffers.stalls, u, 1.0);
  }
  var SHADER = {
    vertex: [
      'attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor;',
      'uniform mat4 uMVP; varying vec3 vColor; varying vec3 vNormal;',
      'void main(){ vColor=aColor; vNormal=aNormal;',
      '  gl_Position=uMVP*vec4(aPos,1.0); }'
    ].join('\n'),
    fragment: [
      'precision mediump float;',
      'uniform vec3 uSunDir; uniform float uAlpha;',
      'varying vec3 vColor; varying vec3 vNormal;',
      'void main(){',
      '  float diff=max(dot(normalize(vNormal),normalize(uSunDir)),0.0);',
      '  float wrap=diff*0.75+0.25;',
      '  vec3 col=vColor*(0.52+0.62*wrap)*vec3(1.04,1.0,0.92);',
      '  gl_FragColor=vec4(col,uAlpha); }'
    ].join('\n')
  };
  function selfCheck(boxes) {
    var stalls = findStalls(boxes);
    var buried = stalls.filter(function (s) { return s.buried; });
    var trees = findBuriedTrees(boxes);
    var geo = buildStallGeometry(boxes);
    var msg = '[Strike2StallFix v3] tim thay ' + stalls.length + ' sap, ve moi ' +
      (stalls.length - buried.length) + ', bo qua ' + buried.length +
      ' sap chim trong nha tai ' +
      buried.map(function (s) { return '(' + s.cx.toFixed(1) + ',' + s.cz.toFixed(1) + ')'; }).join(' ') +
      ' | sap chinh: ' + geo.heroCount + ' tai ' +
      geo.heroPositions.map(function (p) { return '(' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ')'; }).join(' ') +
      ', quay thuong: ' + geo.plainCount + ', tong qua: ' + geo.fruitCount +
      ' | cay trong tuong: ' + trees.length + ' tai ' +
      trees.map(function (t) {
        return '(' + t.x + ',' + t.z + ')->' +
          (t.relocatedTo ? '(' + t.relocatedTo.join(',') + ')' : 'bo ve');
      }).join(' ');
    if (typeof console !== 'undefined') console.log(msg);
    return {
      stalls: stalls.length, built: stalls.length - buried.length,
      buried: buried.map(function (s) { return [s.cx, s.cz]; }),
      heroCount: geo.heroCount, plainCount: geo.plainCount,
      heroPositions: geo.heroPositions, fruitCount: geo.fruitCount,
      buriedTrees: trees
    };
  }

  global.Strike2StallFix = {
    COLORS: COLORS,
    CONFIG: CONFIG,
    findStalls: findStalls,
    selectHeroStalls: selectHeroStalls,
    shouldRenderBox: shouldRenderBox,
    buildStallGeometry: buildStallGeometry,
    buildStallBuffers: buildStallBuffers,
    drawStalls: drawStalls,
    findBuriedTrees: findBuriedTrees,
    shouldRenderTreeAt: shouldRenderTreeAt,
    getCorrectedTreePositions: getCorrectedTreePositions,
    guardedTreeBoxes: guardedTreeBoxes,
    buildGuardedTreeBuffers: buildGuardedTreeBuffers,
    TREE_RELOCATIONS: TREE_RELOCATIONS,
    SHADER: SHADER,
    selfCheck: selfCheck
  };
})(typeof window !== 'undefined' ? window : globalThis);
