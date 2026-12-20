/*
 * STRIKE 2 - Graphics Sample A
 * Mau da duyet: mau nang am + bong do mem (mau 1), chi tiet cho vua phai (mau 2 giam bot),
 * mai hien soc do/teal, bien "CHO SA MAC", vai chau cay/thung go, tuong be, san cat + plaza gach,
 * troi xanh, cay low-poly, KHONG vien muc cel-shaded, khong qua sang.
 *
 * Module nay viet rieng cho map dang mang AABB cua GameMap.createDustArena:
 *   {id,minX,minY,minZ,maxX,maxY,maxZ,tex,material,color:[r,g,b,a],uvScale,stretchUV,groundAO,spec,radar}
 * No chi doi texture/mau/spec/uvScale va them decor renderer-only.
 * No KHONG doi min/max, id, radar, spawn, waypoint, collider, raycast hay physics.
 */
(function (global) {
  'use strict';

  // ============================================================
  // 1) BANG MAU MAU A - lay/gan dung tu anh da duyet
  // ============================================================
  function hexToRgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function rgba(hex, a) { var c = hexToRgb(hex); return [c[0], c[1], c[2], a == null ? 1 : a]; }

  var PALETTE = {
    skyTop: '#268ee6', skyHorizon: '#b9e3fb', fog: '#cde6f2',
    sand: '#f0d7a2', sandShade: '#dfc085', plazaTile: '#cbd6df', plazaLine: '#637384',
    wall: '#e0bc84', wallLight: '#efd19d', wallShade: '#c39a62', mortar: '#9e7748',
    brick: '#d1a06c', concrete: '#cbd6df',
    wood: '#b9752f', woodDark: '#784415', crate: '#c87c2e',
    awningRed: '#d64536', awningTeal: '#238580', awningCream: '#f2e4c2',
    foliage: '#46ae32', foliageDark: '#277220', palmLeaf: '#4eb838', trunk: '#8a5828',
    terracotta: '#bd522e', signBg: '#efe0ba', signBorder: '#6e4219', signText: '#4c2b0e',
    canalWater: '#349fa8', metalDoor: '#677a86', siteA: '#d64536', siteB: '#238580'
  };
  var PALETTE_RGB = {};
  Object.keys(PALETTE).forEach(function (k) { PALETTE_RGB[k] = hexToRgb(PALETTE[k]); });

  // ============================================================
  // 2) ANH SANG / SUONG / PHOI SANG - diu, khong chay sang
  // ============================================================
  var LIGHTING = {
    // Huong TU mat dat TOI mat troi (da chuan hoa xap xi). Bong do nga ve phia truoc-phai nhu anh mau.
    sunDirection: [0.42, 0.82, 0.39],
    sunPosition: [26, 42, 20],          // dung khi dung shadow map truc giao
    sunColor: rgba('#fff1d6', 1),
    sunIntensity: 1.08,
    hemisphereSky: rgba('#bcd9ea', 1),
    hemisphereGround: rgba('#cbb28a', 1),
    hemisphereIntensity: 0.58,
    ambientIntensity: 0.16,
    exposure: 0.98,                       // < 1 de tranh sang qua nhu ban truoc
    fogColor: rgba(PALETTE.fog, 1),
    fogNear: 46,
    fogFar: 118,
    fogDensity: 0.0055,                   // neu renderer dung fog mu
    shadow: {
      mapSize: 2048,
      orthoHalfExtent: 46,
      near: 1,
      far: 110,
      bias: 0.0012,
      normalBias: 0.025,
      pcfRadius: 1.6,                     // texel; 3x3 PCF cho bong mem
      darkness: 0.42                      // bong khong den tuyet doi, van thay mau cat
    }
  };

  // ============================================================
  // 3) STYLE CHO TUNG tex CO SAN TRONG MAP
  // color nhan voi texture nen de [1,1,1,1] o hau het cho; texture da mang mau mau A.
  // uvScale: so lan lap texture tren 1 met (khi stretchUV=false).
  // ============================================================
  var TEX_STYLE = {
    ground:      { color: [1, 1, 1, 1],       spec: 0.02, uvScale: 0.16, stretchUV: false, groundAO: false },
    sandstone:   { color: [1, 1, 1, 1],       spec: 0.03, uvScale: 0.38, stretchUV: false, groundAO: true  },
    brick:       { color: [1, 1, 1, 1],       spec: 0.03, uvScale: 0.42, stretchUV: false, groundAO: true  },
    concrete:    { color: [1, 1, 1, 1],       spec: 0.06, uvScale: 0.45, stretchUV: false, groundAO: true  },
    crate:       { color: [1, 1, 1, 1],       spec: 0.05, uvScale: 1.00, stretchUV: true,  groundAO: true  },
    awningTeal:  { color: [1, 1, 1, 1],       spec: 0.04, uvScale: 0.55, stretchUV: false, groundAO: false },
    awningRed:   { color: [1, 1, 1, 1],       spec: 0.04, uvScale: 0.55, stretchUV: false, groundAO: false },
    palmLeaf:    { color: [1, 1, 1, 1],       spec: 0.05, uvScale: 1.00, stretchUV: true,  groundAO: false },
    canalWater:  { color: [1, 1, 1, 0.88],    spec: 0.65, uvScale: 0.20, stretchUV: false, groundAO: false },
    siteA:       { color: [1, 1, 1, 1],       spec: 0.02, uvScale: 1.00, stretchUV: true,  groundAO: false },
    siteB:       { color: [1, 1, 1, 1],       spec: 0.02, uvScale: 1.00, stretchUV: true,  groundAO: false },
    sprayTarget: { color: [1, 1, 1, 1],       spec: 0.02, uvScale: 1.00, stretchUV: true,  groundAO: false },
    metalDoor:   { color: [1, 1, 1, 1],       spec: 0.42, uvScale: 1.00, stretchUV: true,  groundAO: true  },
    // Texture moi chi dung cho decor renderer-only o muc 7:
    signChoSaMac:{ color: [1, 1, 1, 1],       spec: 0.03, uvScale: 1.00, stretchUV: true,  groundAO: false },
    terracotta:  { color: [1, 1, 1, 1],       spec: 0.04, uvScale: 0.50, stretchUV: false, groundAO: true  },
    foliage:     { color: [1, 1, 1, 1],       spec: 0.04, uvScale: 0.45, stretchUV: false, groundAO: false },
    wood:        { color: [1, 1, 1, 1],       spec: 0.05, uvScale: 0.35, stretchUV: false, groundAO: true  },
    plain:       { color: [1, 1, 1, 1],       spec: 0.03, uvScale: 1.00, stretchUV: true,  groundAO: false }
  };

  // Ap style len mang boxes ma KHONG dung vao hinh hoc/collider.
  // Mac dinh clone tung box; truyen {mutate:true} neu muon sua tai cho.
  function applySampleAStyleToBoxes(boxes, options) {
    options = options || {};
    return boxes.map(function (b) {
      var out = options.mutate ? b : Object.assign({}, b);
      var st = TEX_STYLE[b.tex];
      if (st) {
        out.color = st.color.slice();
        out.spec = st.spec;
        if (!options.keepUvScale) out.uvScale = st.uvScale;
        if (!options.keepStretchUV) out.stretchUV = st.stretchUV;
        if (!options.keepGroundAO) out.groundAO = st.groundAO;
      }
      return out;
    });
  }

  // ============================================================
  // 4) TEXTURE VE BANG CANVAS - dung dung ten tex cua map
  // ============================================================
  function makeCanvas(size) {
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas'); c.width = c.height = size || 256; return c;
  }
  // Random co hat giong co dinh de texture khong nhay moi lan tai trang.
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function shade(hex, f) {
    var c = hexToRgb(hex).map(function (v) { return Math.max(0, Math.min(255, Math.round(v * 255 * f))); });
    return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
  }
  function speckle(ctx, S, rand, n, colors, aMax, rMax) {
    for (var i = 0; i < n; i++) {
      ctx.globalAlpha = 0.05 + rand() * aMax;
      ctx.fillStyle = colors[(rand() * colors.length) | 0];
      var r = 0.6 + rand() * rMax;
      ctx.beginPath(); ctx.arc(rand() * S, rand() * S, r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  var PAINTERS = {
    // San cat: hat nho, vet loang rat nhe, khong co duong ke gay roi mat.
    ground: function (ctx, S) {
      var r = rng(11); ctx.fillStyle = PALETTE.sand; ctx.fillRect(0, 0, S, S);
      for (var i = 0; i < 26; i++) { ctx.globalAlpha = 0.05 + r() * 0.06; ctx.fillStyle = i % 2 ? PALETTE.sandShade : PALETTE.wallLight;
        ctx.beginPath(); ctx.ellipse(r() * S, r() * S, 18 + r() * 46, 8 + r() * 20, r() * 3, 0, 6.2832); ctx.fill(); }
      ctx.globalAlpha = 1; speckle(ctx, S, r, 2600, [PALETTE.sandShade, '#f4e3ba', '#c8a76f'], 0.16, 1.6);
    },
    // Tuong da cat stylized: block sach se, net mach ro, 1 dai ngang tram dac trung nhu anh mau.
    sandstone: function (ctx, S) {
      var r = rng(23); ctx.fillStyle = PALETTE.mortar; ctx.fillRect(0, 0, S, S);
      var rows = 4, bh = S / rows;
      for (var y = 0; y < rows; y++) {
        var cols = 2, bw = S / cols, off = (y % 2) * bw * 0.5;
        var rowTint = (y === 2) ? 0.90 : 1.0; // subtle architectural trim band like reference image
        for (var x = -1; x < cols + 1; x++) {
          ctx.fillStyle = shade(PALETTE.wall, rowTint * (0.96 + r() * 0.08));
          ctx.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, bh - 4);
          ctx.globalAlpha = 0.14; ctx.fillStyle = '#fff5dc'; ctx.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, 3); ctx.globalAlpha = 1;
        }
      }
      speckle(ctx, S, r, 420, [PALETTE.wallShade, PALETTE.wallLight], 0.08, 1.5);
    },
    // Gach am hon sandstone mot chut, vien nho hon.
    brick: function (ctx, S) {
      var r = rng(37); ctx.fillStyle = '#8b6540'; ctx.fillRect(0, 0, S, S);
      var rows = 8, bh = S / rows, bw = S / 3;
      for (var y = 0; y < rows; y++) for (var x = -1; x < 4; x++) {
        ctx.fillStyle = shade(PALETTE.brick, 0.94 + r() * 0.12);
        ctx.fillRect(x * bw + (y % 2) * bw * 0.5 + 2, y * bh + 2, bw - 4, bh - 4);
      }
      speckle(ctx, S, r, 380, [PALETTE.wallShade, '#ebd0a2'], 0.08, 1.4);
    },
    // Be tong/plaza: gach lat xam-xanh sang mat, duong ron sac net nhu anh mau.
    concrete: function (ctx, S) {
      var r = rng(41); ctx.fillStyle = PALETTE.plazaLine; ctx.fillRect(0, 0, S, S);
      var n = 2, t = S / n;
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
        ctx.fillStyle = shade(PALETTE.plazaTile, 0.95 + r() * 0.09);
        ctx.fillRect(x * t + 3, y * t + 3, t - 6, t - 6);
        ctx.globalAlpha = 0.18; ctx.fillStyle = '#ffffff'; ctx.fillRect(x * t + 3, y * t + 3, t - 6, 3); ctx.globalAlpha = 1;
      }
      speckle(ctx, S, r, 450, ['#a9b8c5', '#e4ecf2', '#8f9fae'], 0.08, 1.3);
    },
    // Thung go A-02 stylized: go cam am, khung vien dam + net muc sac net + chu A-02.
    crate: function (ctx, S) {
      var r = rng(53); ctx.fillStyle = PALETTE.crate; ctx.fillRect(0, 0, S, S);
      var planks = 4, ph = S / planks;
      for (var i = 0; i < planks; i++) {
        ctx.fillStyle = shade(PALETTE.crate, 0.94 + r() * 0.12); ctx.fillRect(0, i * ph + 2, S, ph - 3);
        ctx.fillStyle = 'rgba(52,28,10,0.42)'; ctx.fillRect(0, i * ph, S, 2);
      }
      ctx.strokeStyle = PALETTE.woodDark; ctx.lineWidth = 18; ctx.strokeRect(9, 9, S - 18, S - 18);
      ctx.strokeStyle = '#331d0c'; ctx.lineWidth = 3; ctx.strokeRect(2, 2, S - 4, S - 4); ctx.strokeRect(18, 18, S - 36, S - 36);
      ctx.fillStyle = '#3a200d';
      [[10,10],[S-10,10],[10,S-10],[S-10,S-10]].forEach(function(pt){ ctx.fillRect(pt[0]-4, pt[1]-4, 8, 8); });
      ctx.strokeStyle = PALETTE.woodDark; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(20, S - 20); ctx.lineTo(S - 20, 20); ctx.stroke();
      ctx.fillStyle = 'rgba(54,30,12,0.85)'; ctx.font = 'bold 26px Arial'; ctx.fillText('A-02', 26, 46);
    },
    // Mai hien: ca hai tex deu soc do/teal nhu mau A; ban teal chi dao mau teal hon.
    awningRed: function (ctx, S) { paintAwning(ctx, S, PALETTE.awningRed, PALETTE.awningTeal); },
    awningTeal: function (ctx, S) { paintAwning(ctx, S, PALETTE.awningTeal, PALETTE.awningRed); },
    // La co: nen trong suot + nan la; shader cat alpha < 0.5 (alphaTest).
    palmLeaf: function (ctx, S) {
      ctx.clearRect(0, 0, S, S); var r = rng(67);
      ctx.strokeStyle = PALETTE.foliageDark; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(8, S - 8); ctx.quadraticCurveTo(S * 0.45, S * 0.45, S - 10, 14); ctx.stroke();
      for (var i = 0; i < 26; i++) {
        var t = i / 25, x = 8 + (S - 18) * t, y = (S - 8) - (S - 22) * t * t;
        var len = 26 + Math.sin(t * Math.PI) * 58;
        ctx.strokeStyle = shade(PALETTE.palmLeaf, 0.88 + r() * 0.25); ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len * 0.5, y - len * 0.28, x + len, y + len * 0.18); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - len * 0.28, y - len * 0.5, x - len * 0.55, y - len * 0.72); ctx.stroke();
      }
    },
    canalWater: function (ctx, S) {
      var r = rng(71); ctx.fillStyle = PALETTE.canalWater; ctx.fillRect(0, 0, S, S);
      for (var i = 0; i < 42; i++) { ctx.globalAlpha = 0.10 + r() * 0.16; ctx.strokeStyle = i % 3 ? '#bfe6e2' : '#2c6f78'; ctx.lineWidth = 2 + r() * 2;
        var y = r() * S, x = r() * S; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 24, y - 5, x + 52 + r() * 40, y); ctx.stroke(); }
      ctx.globalAlpha = 1;
    },
    siteA: function (ctx, S) { paintSite(ctx, S, 'A', PALETTE.siteA); },
    siteB: function (ctx, S) { paintSite(ctx, S, 'B', PALETTE.siteB); },
    sprayTarget: function (ctx, S) {
      ctx.fillStyle = '#e9e2d2'; ctx.fillRect(0, 0, S, S);
      var rings = ['#3c4650', '#e9e2d2', PALETTE.awningRed, '#e9e2d2', PALETTE.awningRed];
      rings.forEach(function (c, i) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * (0.46 - i * 0.085), 0, 6.2832); ctx.fill(); });
    },
    metalDoor: function (ctx, S) {
      var r = rng(83); ctx.fillStyle = PALETTE.metalDoor; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(35,45,48,0.55)'; ctx.lineWidth = 4; ctx.strokeRect(14, 14, S - 28, S - 28);
      ctx.beginPath(); ctx.moveTo(S / 2, 14); ctx.lineTo(S / 2, S - 14); ctx.stroke();
      ctx.fillStyle = 'rgba(30,38,40,0.7)';
      [[28, 28], [S - 28, 28], [28, S - 28], [S - 28, S - 28], [S / 2 - 16, S / 2], [S / 2 + 16, S / 2]].forEach(function (p) {
        ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, 6.2832); ctx.fill(); });
      speckle(ctx, S, r, 500, ['#8b9a9c', '#57686b'], 0.14, 1.6);
    },
    // Bien cho decor: nen kem, vien hoa van don gian, chu ro.
    signChoSaMac: function (ctx, S) {
      ctx.fillStyle = PALETTE.signBg; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = PALETTE.signBorder; ctx.lineWidth = 10; ctx.strokeRect(10, 10, S - 20, S - 20);
      ctx.fillStyle = PALETTE.awningRed;
      for (var x = 34; x < S - 20; x += 34) { diamond(ctx, x, 34, 9); diamond(ctx, x, S - 34, 9); }
      ctx.fillStyle = PALETTE.signText; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 44px Arial'; ctx.fillText('CHỢ', S / 2, S * 0.40);
      ctx.font = 'bold 40px Arial'; ctx.fillText('SA MẠC', S / 2, S * 0.62);
    },
    terracotta: function (ctx, S) {
      var r = rng(97); ctx.fillStyle = PALETTE.terracotta; ctx.fillRect(0, 0, S, S);
      speckle(ctx, S, r, 900, ['#96522f', '#cf8660'], 0.14, 1.8);
    },
    foliage: function (ctx, S) {
      var r = rng(103); ctx.fillStyle = PALETTE.foliage; ctx.fillRect(0, 0, S, S);
      speckle(ctx, S, r, 1800, [PALETTE.foliageDark, '#7cae55', '#4d8438'], 0.28, 5);
    },
    wood: function (ctx, S) {
      var r = rng(109); ctx.fillStyle = PALETTE.wood; ctx.fillRect(0, 0, S, S);
      for (var i = 0; i < 30; i++) { ctx.globalAlpha = 0.16 + r() * 0.2; ctx.strokeStyle = i % 2 ? PALETTE.woodDark : '#c68d4c'; ctx.lineWidth = 1 + r() * 2;
        var y = r() * S; ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(S * 0.3, y + r() * 6 - 3, S * 0.7, y + r() * 6 - 3, S, y); ctx.stroke(); }
      ctx.globalAlpha = 1;
    },
    plain: function (ctx, S) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S); }
  };
  function diamond(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); }
  function paintAwning(ctx, S, main, second) {
    var stripes = 6, w = S / stripes;
    for (var i = 0; i < stripes; i++) { ctx.fillStyle = i % 2 ? second : main; ctx.fillRect(i * w, 0, w + 1, S); }
    var r = rng(59); speckle(ctx, S, r, 500, ['#000000', '#ffffff'], 0.05, 1.4);
    ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(0, S - 14, S, 14); // mep vai hoi toi
  }
  function paintSite(ctx, S, letter, color) {
    PAINTERS.concrete(ctx, S);
    ctx.strokeStyle = color; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.38, 0, 6.2832); ctx.stroke();
    ctx.fillStyle = color; ctx.font = 'bold 150px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(letter, S / 2, S / 2 + 6);
  }

  // Tao canvas cho 1 tex; tra null neu chay ngoai trinh duyet (Node test).
  function createTextureCanvas(tex, size) {
    var c = makeCanvas(size || 256); if (!c) return null;
    var paint = PAINTERS[tex] || PAINTERS.plain;
    paint(c.getContext('2d'), c.width);
    return c;
  }
  // Tao WebGLTexture cho tat ca tex; renderer cu chi can thay ham nap texture bang ham nay.
  function createTextures(gl, size) {
    var out = {};
    Object.keys(PAINTERS).forEach(function (tex) {
      var canvas = createTextureCanvas(tex, size || 256);
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (canvas) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      out[tex] = t;
    });
    gl.bindTexture(gl.TEXTURE_2D, null);
    return out;
  }

  // ============================================================
  // 5) DUNG HINH TU MANG AABB - dinh dang interleaved
  // [x,y,z, nx,ny,nz, r,g,b, u,v] stride 11 float.
  // Renderer cu dung stride 9 (pos/normal/color): dung stripUV() o duoi.
  // ============================================================
  var STRIDE = 11;
  function Builder() { this.parts = {}; }
  Builder.prototype.part = function (tex, spec, alpha) {
    var key = tex + '|' + spec.toFixed(3) + '|' + alpha.toFixed(3);
    if (!this.parts[key]) this.parts[key] = { name: key, tex: tex, spec: spec, alpha: alpha, vertices: [], indices: [] };
    return this.parts[key];
  };
  Builder.prototype.quad = function (tex, spec, corners, color, uvs, alpha) {
    var p = this.part(tex, spec, alpha == null ? color[3] : alpha);
    var a = corners[0], b = corners[1], d = corners[3];
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
    var base = p.vertices.length / STRIDE;
    for (var i = 0; i < 4; i++) {
      var c = Array.isArray(color[0]) ? color[i] : color; // mau rieng tung dinh (groundAO)
      p.vertices.push(corners[i][0], corners[i][1], corners[i][2], nx, ny, nz,
        c[0], c[1], c[2], uvs[i][0], uvs[i][1]);
    }
    p.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  // Khoi cau dep low-poly cho tan la/trai cay decor (mat phang, it dinh).
  Builder.prototype.ellipsoid = function (tex, center, radii, color) {
    var seg = 9, rings = 6;
    function pt(i, j) {
      var th = i / seg * Math.PI * 2, ph = j / rings * Math.PI;
      return [center[0] + Math.cos(th) * Math.sin(ph) * radii[0],
              center[1] + Math.cos(ph) * radii[1],
              center[2] + Math.sin(th) * Math.sin(ph) * radii[2]];
    }
    for (var j = 0; j < rings; j++) for (var i = 0; i < seg; i++) {
      this.quad(tex, 0.04, [pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), pt(i, j)], color,
        [[i / seg, j / rings], [(i + 1) / seg, j / rings], [(i + 1) / seg, (j + 1) / rings], [i / seg, (j + 1) / rings]], color[3]);
    }
  };
  Builder.prototype.finish = function () {
    var self = this;
    return Object.keys(this.parts).map(function (k) {
      var p = self.parts[k];
      return { name: p.name, tex: p.tex, spec: p.spec, alpha: p.alpha,
        vertices: new Float32Array(p.vertices), indices: new Uint32Array(p.indices), stride: STRIDE };
    }).filter(function (p) { return p.indices.length > 0; });
  };

  // Mot AABB cua map -> 6 mat. uv theo kich thuoc that * uvScale, tru khi stretchUV.
  function addAABB(builder, b) {
    var st = TEX_STYLE[b.tex] || TEX_STYLE.plain;
    var color = b.color || st.color;
    var spec = b.spec == null ? st.spec : b.spec;
    var uvScale = b.uvScale == null ? st.uvScale : b.uvScale;
    var stretch = b.stretchUV == null ? st.stretchUV : b.stretchUV;
    var groundAO = b.groundAO == null ? st.groundAO : b.groundAO;
    var x0 = b.minX, y0 = b.minY, z0 = b.minZ, x1 = b.maxX, y1 = b.maxY, z1 = b.maxZ;
    var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    function colAt(y) {
      if (!groundAO || dy <= 0.001) return color;
      var t = Math.max(0, Math.min(1, (y - y0) / Math.min(dy, 1.4)));
      var f = 0.80 + 0.20 * t; // chan tuong toi hon 20%, len cao dan ve mau goc
      return [color[0] * f, color[1] * f, color[2] * f, color[3]];
    }
    function face(corners, w, h) {
      var u = stretch ? 1 : Math.max(0.05, w * uvScale);
      var v = stretch ? 1 : Math.max(0.05, h * uvScale);
      builder.quad(b.tex || 'plain', spec, corners, corners.map(function (c) { return colAt(c[1]); }),
        [[0, 0], [u, 0], [u, v], [0, v]], color[3]);
    }
    face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], dz, dy); // +X
    face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], dz, dy); // -X
    face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], dx, dz); // +Y
    face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], dx, dz); // -Y
    face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], dx, dy); // +Z
    face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], dx, dy); // -Z
  }
  // Ca mang boxes -> cac part gop theo tex/spec/alpha (it draw call).
  function buildBoxesGeometry(boxes) {
    var builder = new Builder();
    boxes.forEach(function (b) { addAABB(builder, b); });
    return builder.finish();
  }
  // Bo UV de hop renderer stride 9 cu (position/normal/color).
  function stripUV(part) {
    var n = part.vertices.length / STRIDE, out = new Float32Array(n * 9);
    for (var i = 0; i < n; i++) for (var j = 0; j < 9; j++) out[i * 9 + j] = part.vertices[i * STRIDE + j];
    return { name: part.name, tex: part.tex, spec: part.spec, alpha: part.alpha,
      vertices: out, indices: part.indices, stride: 9 };
  }
  // Tao VBO/IBO cho cac part (can OES_element_index_uint neu > 65535 dinh).
  function createBuffers(gl, parts) {
    return parts.map(function (p) {
      var vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, p.vertices, gl.STATIC_DRAW);
      var ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, p.indices, gl.STATIC_DRAW);
      return { name: p.name, tex: p.tex, spec: p.spec, alpha: p.alpha, vbo: vbo, ibo: ibo,
        indexCount: p.indices.length, stride: p.stride };
    });
  }

  // ============================================================
  // 6) DECOR RENDERER-ONLY - TUYET DOI KHONG THEM VAO boxes
  // Moi box trong map deu la collider; decor o day chi de ve,
  // collide:false / raycast:false, khong chan di chuyen hay dan.
  // ============================================================
  var DECOR_SAMPLE_A = [
    { type: 'sign', tex: 'signChoSaMac', position: [9.0, 1.82, -6.15], rotationY: -0.18, size: [1.35, 0.85], collide: false, raycast: false },
    { type: 'pottedPlant', position: [-3.55, 0, -4.6], scale: 1.0, collide: false, raycast: false },
    { type: 'pottedPlant', position: [4.15, 0, -2.7], scale: 0.85, collide: false, raycast: false },
    { type: 'pottedPlant', position: [8.55, 0, -3.4], scale: 0.95, collide: false, raycast: false },
    { type: 'pottedPlant', position: [-3.7, 0, 1.8], scale: 0.8, collide: false, raycast: false },
    { type: 'fruitPile', position: [7.48, 1.42, -7.95], color: '#e08a3c', collide: false, raycast: false },
    { type: 'fruitPile', position: [8.72, 1.42, -7.95], color: '#7cae55', collide: false, raycast: false }
  ];
  function rotY(p, a) { var c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; }
  function addDecor(builder, d) {
    if (d.type === 'sign') {
      var w = d.size[0] / 2, h = d.size[1] / 2, a = d.rotationY || 0;
      var local = [[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0]];
      var corners = local.map(function (p) { var q = rotY(p, a);
        return [q[0] + d.position[0], q[1] + d.position[1], q[2] + d.position[2]]; });
      builder.quad('signChoSaMac', 0.03, corners, [1, 1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], 1);
      // Day treo + thanh ngang bang box mong (chi ve, khong collider).
      [-w * 0.72, w * 0.72].forEach(function (lx) {
        var top = rotY([lx, h, 0], a), bot = rotY([lx, h + 0.42, 0], a);
        builder.quad('wood', 0.05, [
          [top[0] + d.position[0] - 0.015, top[1] + d.position[1], top[2] + d.position[2]],
          [top[0] + d.position[0] + 0.015, top[1] + d.position[1], top[2] + d.position[2]],
          [bot[0] + d.position[0] + 0.015, bot[1] + d.position[1], bot[2] + d.position[2]],
          [bot[0] + d.position[0] - 0.015, bot[1] + d.position[1], bot[2] + d.position[2]]],
          rgba(PALETTE.woodDark), [[0, 0], [0.1, 0], [0.1, 0.4], [0, 0.4]], 1);
      });
    } else if (d.type === 'fruitPile') {
      var fc = rgba(d.color || '#e08a3c');
      [[-0.22, 0.10, 0], [0, 0.12, 0.14], [0.22, 0.10, 0], [-0.11, 0.10, -0.16], [0.12, 0.26, 0.02]].forEach(function (o) {
        builder.ellipsoid('plain', [d.position[0] + o[0], d.position[1] + o[1], d.position[2] + o[2]],
          [0.13, 0.12, 0.13], fc);
      });
    } else if (d.type === 'pottedPlant') {
      var s = d.scale || 1, x = d.position[0], y = d.position[1], z = d.position[2];
      // Chau dat nung dang hop thu nho dan len tren (low-poly).
      addAABB(builder, { minX: x - 0.20 * s, minY: y, minZ: z - 0.20 * s, maxX: x + 0.20 * s, maxY: y + 0.34 * s, maxZ: z + 0.20 * s,
        tex: 'terracotta', color: [1, 1, 1, 1], spec: 0.04, uvScale: 0.5, stretchUV: false, groundAO: true });
      addAABB(builder, { minX: x - 0.24 * s, minY: y + 0.34 * s, minZ: z - 0.24 * s, maxX: x + 0.24 * s, maxY: y + 0.44 * s, maxZ: z + 0.24 * s,
        tex: 'terracotta', color: [0.92, 0.92, 0.92, 1], spec: 0.04, uvScale: 0.5, stretchUV: false, groundAO: false });
      // Tan la: 3 khoi cau dep lech nhau, low-poly mem hon hop vuong.
      [[0, 0.74, 0, 0.36], [-0.22, 0.60, 0.08, 0.25], [0.22, 0.62, -0.06, 0.26]].forEach(function (L) {
        builder.ellipsoid('foliage', [x + L[0] * s, y + L[1] * s, z + L[2] * s],
          [L[3] * s, L[3] * 0.78 * s, L[3] * s], [1, 1, 1, 1]);
      });
    }
  }
  // (fruitPile xu ly trong addDecor ben tren qua nhanh else-if rieng)
  function buildDecorGeometry(decor) {
    var builder = new Builder();
    (decor || DECOR_SAMPLE_A).forEach(function (d) { addDecor(builder, d); });
    return builder.finish();
  }

  // ============================================================
  // 7) BONG MEM: shadow map PCF + phuong an blob re tien
  // ============================================================
  var SHADERS = {
    skyVertex: [
      'attribute vec2 aPos; varying vec2 vUv;',
      'void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.999, 1.0); }'
    ].join('\n'),
    skyFragment: [
      'precision mediump float; varying vec2 vUv;',
      'uniform vec3 uSkyTop; uniform vec3 uSkyHorizon; uniform vec3 uSunDir; uniform vec2 uResolution;',
      'void main(){',
      '  float t = smoothstep(0.42, 0.92, vUv.y);',
      '  vec3 col = mix(uSkyHorizon, uSkyTop, t);',
      '  vec2 p = (vUv - vec2(0.72, 0.86)) * vec2(uResolution.x / uResolution.y, 1.0);',
      '  col += vec3(1.0, 0.92, 0.76) * pow(max(0.0, 1.0 - length(p) * 2.4), 3.0) * 0.22;',
      '  gl_FragColor = vec4(col, 1.0); }'
    ].join('\n'),
    depthVertex: [
      'attribute vec3 aPos; uniform mat4 uLightMVP;',
      'void main(){ gl_Position = uLightMVP * vec4(aPos, 1.0); }'
    ].join('\n'),
    depthFragment: 'precision mediump float; void main(){ gl_FragColor = vec4(1.0); }',
    sceneVertex: [
      'attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor; attribute vec2 aUv;',
      'uniform mat4 uMVP; uniform mat4 uLightMVP; uniform float uNormalBias;',
      'varying vec3 vWorld; varying vec3 vNormal; varying vec3 vColor; varying vec2 vUv; varying vec4 vShadowPos;',
      'void main(){ vWorld = aPos; vNormal = aNormal; vColor = aColor; vUv = aUv;',
      '  vShadowPos = uLightMVP * vec4(aPos + aNormal * uNormalBias, 1.0); gl_Position = uMVP * vec4(aPos, 1.0); }'
    ].join('\n'),
    sceneFragment: [
      'precision mediump float;',
      'varying vec3 vWorld; varying vec3 vNormal; varying vec3 vColor; varying vec2 vUv; varying vec4 vShadowPos;',
      'uniform sampler2D uMap; uniform sampler2D uShadowMap;',
      'uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunIntensity;',
      'uniform vec3 uHemiSky; uniform vec3 uHemiGround; uniform float uHemiIntensity;',
      'uniform vec3 uCameraPos; uniform float uSpec; uniform float uAlpha; uniform float uAlphaTest;',
      'uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform float uExposure;',
      'uniform float uUseShadow; uniform float uShadowDarkness; uniform float uShadowBias; uniform vec2 uShadowTexel;',
      'float shadowFactor(vec3 n){',
      '  if (uUseShadow < 0.5) return 1.0;',
      '  vec3 p = vShadowPos.xyz / vShadowPos.w * 0.5 + 0.5;',
      '  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;',
      '  float bias = uShadowBias + 0.0025 * (1.0 - max(dot(n, uSunDir), 0.0));',
      '  float lit = 0.0;',
      '  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {',
      '    float d = texture2D(uShadowMap, p.xy + vec2(float(x), float(y)) * uShadowTexel * 1.6).r;',
      '    lit += (p.z - bias <= d) ? 1.0 : 0.0; }',
      '  return mix(1.0 - uShadowDarkness, 1.0, lit / 9.0); }',
      'void main(){',
      '  vec4 tex = texture2D(uMap, vUv);',
      '  if (tex.a < uAlphaTest) discard;',
      '  vec3 n = normalize(vNormal);',
      '  float diff = max(dot(n, uSunDir), 0.0);',
      '  vec3 hemi = mix(uHemiGround, uHemiSky, n.y * 0.5 + 0.5) * uHemiIntensity;',
      '  vec3 viewDir = normalize(uCameraPos - vWorld);',
      '  vec3 halfDir = normalize(uSunDir + viewDir);',
      '  float spec = pow(max(dot(n, halfDir), 0.0), 42.0) * uSpec;',
      '  vec3 base = tex.rgb * vColor;',
      '  vec3 col = base * (hemi + uSunColor * uSunIntensity * diff * shadowFactor(n)) + spec * uSunColor;',
      '  col = 1.0 - exp(-col * uExposure * 1.55);', // phoi sang mem, giu mau am khong chay
      '  float fogF = smoothstep(uFogNear, uFogFar, length(uCameraPos - vWorld));',
      '  col = mix(col, uFogColor, fogF);',
      '  gl_FragColor = vec4(col, tex.a * uAlpha); }'
    ].join('\n')
  };
  // Blob shadow: dia toi mem duoi chan prop khi renderer chua co shadow map.
  // Ve sau san, truoc prop, blend alpha, depthWrite=false. Chi la decor.
  function buildBlobShadows(spots) {
    var builder = new Builder();
    (spots || []).forEach(function (s) {
      var seg = 18, cx = s.position[0], cz = s.position[2], rx = s.radius[0], rz = s.radius[1];
      var y = (s.position[1] || 0) + 0.02;
      for (var i = 0; i < seg; i++) {
        var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
        builder.quad('plain', 0, [
          [cx, y, cz],
          [cx + Math.cos(a0) * rx, y, cz + Math.sin(a0) * rz],
          [cx + Math.cos(a1) * rx, y, cz + Math.sin(a1) * rz],
          [cx, y, cz]], [0.16, 0.13, 0.09, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], s.alpha == null ? 0.30 : s.alpha);
      }
    });
    return builder.finish();
  }

  // ============================================================
  // 8) AP STYLE VAO RENDERER
  // ============================================================
  function applyStyle(gl, uniforms) {
    var fog = LIGHTING.fogColor;
    gl.clearColor(fog[0], fog[1], fog[2], 1);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
    if (uniforms) { // uniforms: {ten: WebGLUniformLocation} cua chuong trinh scene
      var set3 = function (name, v) { if (uniforms[name]) gl.uniform3f(uniforms[name], v[0], v[1], v[2]); };
      var set1 = function (name, v) { if (uniforms[name]) gl.uniform1f(uniforms[name], v); };
      set3('uSunDir', LIGHTING.sunDirection); set3('uSunColor', LIGHTING.sunColor);
      set1('uSunIntensity', LIGHTING.sunIntensity);
      set3('uHemiSky', LIGHTING.hemisphereSky); set3('uHemiGround', LIGHTING.hemisphereGround);
      set1('uHemiIntensity', LIGHTING.hemisphereIntensity);
      set3('uFogColor', LIGHTING.fogColor); set1('uFogNear', LIGHTING.fogNear); set1('uFogFar', LIGHTING.fogFar);
      set1('uExposure', LIGHTING.exposure);
      set1('uShadowDarkness', LIGHTING.shadow.darkness); set1('uShadowBias', LIGHTING.shadow.bias);
      set1('uNormalBias', LIGHTING.shadow.normalBias);
    }
  }

  // ============================================================
  // 9) SCENE DEMO DUNG DUNG FORMAT boxes CUA MAP THAT
  // Goc Pho Bac thu nho: tuong trai, plaza, cay giua, thung + sap cho phai.
  // ============================================================
  function demoBox(id, minX, minY, minZ, maxX, maxY, maxZ, tex, extra) {
    var st = TEX_STYLE[tex] || TEX_STYLE.plain;
    return Object.assign({ id: id, minX: minX, minY: minY, minZ: minZ, maxX: maxX, maxY: maxY, maxZ: maxZ,
      tex: tex, material: tex, color: st.color.slice(), uvScale: st.uvScale,
      stretchUV: st.stretchUV, groundAO: st.groundAO, spec: st.spec, radar: true }, extra || {});
  }
  var DEMO_BOXES = [
    demoBox('ground', -16, -0.2, -24, 18, 0, 16, 'ground'),
    demoBox('plaza', -3.6, 0, -16, 9.6, 0.04, 3.4, 'concrete'),
    // Tuong trai dai + doan quay dau gan camera
    demoBox('wallLeft', -5.2, 0, -17, -4.4, 4.3, 5.5, 'sandstone'),
    demoBox('wallLeftReturn', -8.5, 0, 4.7, -4.4, 3.4, 5.5, 'sandstone'),
    // Tuong phai va tuong sau
    demoBox('wallRight', 9.8, 0, -18, 10.6, 4.8, 4.5, 'sandstone'),
    demoBox('wallBack', -5.2, 0, -17.8, 10.6, 4.0, -17, 'brick'),
    demoBox('backBuilding', -1.5, 4.0, -19.5, 4.5, 6.4, -17.8, 'sandstone'),
    demoBox('backBuilding2', 5.5, 4.0, -19.5, 9.8, 5.6, -17.8, 'brick'),
    // Cay low-poly giua san (than + tan khoi, dung AABB nhu palmAt)
    demoBox('treeTrunk', 0.15, 0, -13.2, 0.65, 3.1, -12.7, 'wood'),
    demoBox('treePlanter', -0.35, 0, -13.7, 1.15, 0.55, -12.2, 'crate'),
    demoBox('treeCanopy', -1.45, 2.95, -14.7, 2.25, 4.25, -11.2, 'foliage'),
    demoBox('treeCanopyTop', -0.55, 4.05, -13.9, 1.35, 4.75, -12.0, 'foliage'),
    // Thung A-02 phai
    demoBox('crate1', 3.9, 0, -5.4, 5.5, 1.55, -3.8, 'crate'),
    demoBox('crate2', 5.6, 0, -5.2, 7.5, 1.05, -4.1, 'crate'),
    // Sap cho: quay, cot, mai hien soc (2 tam lech cao do tao do doc)
    demoBox('stallCounter', 6.4, 0, -8.6, 9.5, 1.05, -7.2, 'wood'),
    demoBox('stallPostL', 6.45, 0, -6.9, 6.62, 2.75, -6.73, 'wood'),
    demoBox('stallPostR', 9.3, 0, -6.9, 9.47, 2.75, -6.73, 'wood'),
    demoBox('stallAwningFront', 6.1, 2.48, -7.6, 9.8, 2.66, -6.35, 'awningRed'),
    demoBox('stallAwningValance', 6.1, 2.14, -6.48, 9.8, 2.5, -6.34, 'awningRed'),
    demoBox('stallAwningBack', 6.1, 2.95, -9.3, 9.8, 3.11, -7.55, 'awningRed'),
    demoBox('stallCrateFruit', 7.0, 1.05, -8.35, 7.95, 1.42, -7.55, 'crate'),
    demoBox('stallCrateFruit2', 8.25, 1.05, -8.35, 9.2, 1.42, -7.55, 'crate'),
    // Mai hien nho o xa giua san nhu anh mau
    demoBox('farAwning', 2.2, 2.35, -15.6, 5.4, 2.52, -14.2, 'awningTeal'),
    demoBox('farStallPostL', 2.45, 0, -14.45, 2.6, 2.4, -14.3, 'wood'),
    demoBox('farStallPostR', 5.0, 0, -14.45, 5.15, 2.4, -14.3, 'wood'),
    demoBox('farStall', 2.5, 0, -15.4, 5.1, 0.95, -14.5, 'wood'),
    // Cong/vom va cua sat de kiem tra cac tex con lai
    demoBox('archL', -4.4, 0, -10.4, -3.8, 3.2, -9.8, 'brick'),
    demoBox('archTop', -4.4, 3.2, -10.4, -1.8, 3.85, -9.8, 'brick'),
    demoBox('metalDoor', 9.72, 0, -1.6, 9.86, 2.5, 0.2, 'metalDoor')
  ];

  global.Strike2GraphicsA = {
    PALETTE: PALETTE, PALETTE_RGB: PALETTE_RGB, LIGHTING: LIGHTING, TEX_STYLE: TEX_STYLE,
    PAINTERS: PAINTERS, SHADERS: SHADERS, STRIDE: STRIDE,
    DECOR_SAMPLE_A: DECOR_SAMPLE_A, DEMO_BOXES: DEMO_BOXES,
    hexToRgb: hexToRgb, rgba: rgba,
    applySampleAStyleToBoxes: applySampleAStyleToBoxes,
    createTextureCanvas: createTextureCanvas, createTextures: createTextures,
    Builder: Builder, addAABB: addAABB, buildBoxesGeometry: buildBoxesGeometry,
    buildDecorGeometry: buildDecorGeometry, buildBlobShadows: buildBlobShadows,
    stripUV: stripUV, createBuffers: createBuffers, applyStyle: applyStyle
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.Strike2GraphicsA;
})(typeof window !== 'undefined' ? window : globalThis);
