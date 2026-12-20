/* =========================================================
   STRIKE 2 — Procedural High-Detail CS2 Dust-2 Textures
   Generates crisp 256x256 / 512x512 WebGL textures on canvas
   ========================================================= */
(function (global) {
  'use strict';

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return { canvas: c, ctx: c.getContext('2d') };
  }

  // Deterministic pseudo-random for crisp repeatable procedural grain
  function seededRand(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function addNoise(ctx, w, h, amount, seed) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const rnd = seededRand(seed);
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * amount;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
  }

  // 1. Dust-2 Sunlit Sandstone Plaster Wall
  function genSandstone() {
    const { canvas, ctx } = makeCanvas(256, 256);
    const rnd = seededRand(101);
    ctx.fillStyle = '#d4bc96';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle weathered plaster blotches
    for (let i = 0; i < 90; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 10 + rnd() * 32;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const tone = rnd() > 0.5 ? 'rgba(235,214,178,0.16)' : 'rgba(155,126,88,0.14)';
      g.addColorStop(0, tone);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Subtle sandstone stone-block seams with gentle top highlight & bottom shadow bevel
    const rows = 4;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.fillStyle = 'rgba(116, 90, 58, 0.28)';
      ctx.fillRect(0, y, 256, 2);
      ctx.fillStyle = 'rgba(248, 232, 200, 0.20)';
      ctx.fillRect(0, y + 2, 256, 2);

      const offset = (r % 2) * 64;
      for (let c = 0; c < 2; c++) {
        const x = (c * 128 + offset) % 256;
        ctx.fillStyle = 'rgba(116, 90, 58, 0.24)';
        ctx.fillRect(x, y, 2, rh);
        ctx.fillStyle = 'rgba(248, 232, 200, 0.14)';
        ctx.fillRect(x + 2, y, 2, rh);
      }
    }

    // Subtle decorative stone trim shadow along base
    ctx.fillStyle = 'rgba(102, 78, 50, 0.20)';
    ctx.fillRect(0, 238, 256, 18);
    ctx.fillStyle = 'rgba(246, 230, 198, 0.16)';
    ctx.fillRect(0, 236, 256, 2);

    addNoise(ctx, 256, 256, 16, 102);
    return canvas;
  }

  // 2. Sandstone Trim / Decorative Upper Arch Brick
  function genSandstoneBrick() {
    const { canvas, ctx } = makeCanvas(256, 256);
    const rnd = seededRand(202);
    ctx.fillStyle = '#c5a476';
    ctx.fillRect(0, 0, 256, 256);

    const rows = 8, cols = 4;
    const rw = 256 / cols, rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (rw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * rw + off;
        const by = r * rh;
        const shade = Math.floor((rnd() - 0.5) * 24);
        ctx.fillStyle = `rgb(${198 + shade}, ${166 + shade}, ${122 + shade})`;
        ctx.fillRect(bx + 2, by + 2, rw - 4, rh - 4);
        // Subtle bevel highlight
        ctx.fillStyle = 'rgba(255,244,224,0.18)';
        ctx.fillRect(bx + 2, by + 2, rw - 4, 3);
      }
    }
    addNoise(ctx, 256, 256, 20, 203);
    return canvas;
  }

  // 3. Desert Cobble / Sand Courtyard Floor
  function genGround() {
    const { canvas, ctx } = makeCanvas(256, 256);
    const rnd = seededRand(303);
    ctx.fillStyle = '#c6b08c';
    ctx.fillRect(0, 0, 256, 256);

    // Paving tiles
    const size = 64;
    for (let y = 0; y < 256; y += size) {
      for (let x = 0; x < 256; x += size) {
        const v = Math.floor((rnd() - 0.5) * 16);
        ctx.fillStyle = `rgb(${194 + v}, ${174 + v}, ${140 + v})`;
        ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
      }
    }

    // Wind-blown sand patches
    for (let i = 0; i < 45; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 12 + rnd() * 26;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(222, 198, 155, 0.28)');
      g.addColorStop(1, 'rgba(222, 198, 155, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    addNoise(ctx, 256, 256, 22, 304);
    return canvas;
  }

  // 4. CS2 Tactical Wooden Crate
  function genCrate() {
    const { canvas, ctx } = makeCanvas(256, 256);
    const rnd = seededRand(404);
    ctx.fillStyle = '#9a6e3e';
    ctx.fillRect(0, 0, 256, 256);

    // Horizontal wood planks
    for (let i = 0; i < 6; i++) {
      const y = i * (256 / 6);
      const shade = Math.floor((rnd() - 0.5) * 16);
      ctx.fillStyle = `rgb(${156 + shade}, ${114 + shade}, ${67 + shade})`;
      ctx.fillRect(0, y + 1, 256, 256 / 6 - 2);
      ctx.fillStyle = 'rgba(55, 35, 16, 0.45)';
      ctx.fillRect(0, y, 256, 2);
    }

    // Wood grain lines
    ctx.strokeStyle = 'rgba(72, 46, 20, 0.18)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 80; i++) {
      const y = rnd() * 256;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + (rnd() - 0.5) * 6, 170, y + (rnd() - 0.5) * 6, 256, y);
      ctx.stroke();
    }

    // Diagonal brace
    ctx.save();
    ctx.strokeStyle = '#7e562e';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(16, 240);
    ctx.lineTo(240, 16);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(42, 24, 10, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 220, 220);
    ctx.restore();

    // Outer thick wooden frame with crisp sunlit bevel
    ctx.fillStyle = '#82572d';
    ctx.fillRect(0, 0, 256, 22);
    ctx.fillRect(0, 234, 256, 22);
    ctx.fillRect(0, 0, 22, 256);
    ctx.fillRect(234, 0, 22, 256);
    ctx.strokeStyle = 'rgba(255, 228, 185, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.strokeStyle = 'rgba(38, 22, 10, 0.55)';
    ctx.strokeRect(22, 22, 212, 212);

    // Metal corner brackets & rivets
    ctx.fillStyle = '#3c4249';
    const corners = [[0, 0], [228, 0], [0, 228], [228, 228]];
    for (const [cx, cy] of corners) {
      ctx.fillRect(cx, cy, 28, 28);
      ctx.fillStyle = '#69727c';
      ctx.beginPath();
      ctx.arc(cx + 14, cy + 14, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3c4249';
    }

    // Stencil tactical mark
    ctx.fillStyle = 'rgba(30, 26, 22, 0.42)';
    ctx.font = 'bold 26px Consolas, monospace';
    ctx.fillText('A-02', 32, 54);

    addNoise(ctx, 256, 256, 16, 405);
    return canvas;
  }

  // 5. Iconic Dust-2 Mid Metal Double Doors (weathered olive/steel)
  function genMetalDoor() {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#47544c';
    ctx.fillRect(0, 0, 256, 256);

    // Corrugated / reinforced panels
    ctx.fillStyle = '#3c4740';
    ctx.fillRect(14, 14, 228, 106);
    ctx.fillRect(14, 136, 228, 106);

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, 228, 106);
    ctx.strokeRect(14, 136, 228, 106);

    // Industrial diagonal hazard stripes near bottom
    ctx.save();
    ctx.beginPath();
    ctx.rect(18, 212, 220, 24);
    ctx.clip();
    ctx.fillStyle = '#c9932c';
    ctx.fillRect(18, 212, 220, 24);
    ctx.fillStyle = '#252927';
    for (let x = -20; x < 260; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 236);
      ctx.lineTo(x + 14, 236);
      ctx.lineTo(x + 28, 212);
      ctx.lineTo(x + 14, 212);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Rivets
    ctx.fillStyle = '#6c7c73';
    for (let y = 24; y <= 232; y += 34) {
      ctx.beginPath(); ctx.arc(8, y, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(248, y, 2.5, 0, Math.PI * 2); ctx.fill();
    }

    addNoise(ctx, 256, 256, 20, 505);
    return canvas;
  }

  // 6. Concrete Ramp / Catwalk Platform
  function genConcrete() {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#9b9a94';
    ctx.fillRect(0, 0, 256, 256);

    // Slab joints
    ctx.strokeStyle = 'rgba(60, 60, 58, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 124, 124);
    ctx.strokeRect(130, 2, 124, 124);
    ctx.strokeRect(2, 130, 124, 124);
    ctx.strokeRect(130, 130, 124, 124);

    // Subtle yellow site border paint line
    ctx.fillStyle = 'rgba(220, 168, 52, 0.45)';
    ctx.fillRect(0, 0, 256, 10);

    addNoise(ctx, 256, 256, 24, 606);
    return canvas;
  }

  // 7. CS2 Recoil / Spray Practice Target Wall (512x512 crisp chart!)
  function genSprayTarget() {
    const { canvas, ctx } = makeCanvas(512, 512);
    ctx.fillStyle = '#e7e4dc';
    ctx.fillRect(0, 0, 512, 512);

    // Precision grid
    ctx.strokeStyle = 'rgba(60, 75, 92, 0.18)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 512; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }

    // Center silhouette target
    const cx = 256, cy = 270;
    const rings = [
      { r: 165, col: '#2c3642' },
      { r: 122, col: '#e7e4dc' },
      { r: 84,  col: '#2c3642' },
      { r: 46,  col: '#f5a623' },
      { r: 16,  col: '#e11d48' }
    ];
    for (const rg of rings) {
      ctx.fillStyle = rg.col;
      ctx.beginPath();
      ctx.arc(cx, cy, rg.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crosshair reference lines
    ctx.strokeStyle = 'rgba(225, 29, 72, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 190, cy); ctx.lineTo(cx + 190, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - 190); ctx.lineTo(cx, cy + 190); ctx.stroke();

    // Header banner
    ctx.fillStyle = '#1b2430';
    ctx.fillRect(0, 0, 512, 62);
    ctx.fillStyle = '#f5a623';
    ctx.font = 'bold 26px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CS2 RECOIL & SPRAY TARGET', 256, 38);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 14px Consolas, monospace';
    ctx.fillText('AIM CENTER — PULL DOWN & COUNTER HORIZONTAL SWAY', 256, 55);

    addNoise(ctx, 512, 512, 8, 707);
    return canvas;
  }

  // 8. Neutral White Texture
  function genWhite() {
    const { canvas, ctx } = makeCanvas(8, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 8, 8);
    return canvas;
  }

  // 9. Crisp Round CS2 Bullet Impact Crater Decal (transparent halo + scorched core!)
  function genBulletHole(isTarget) {
    const { canvas, ctx } = makeCanvas(64, 64);
    ctx.clearRect(0, 0, 64, 64);
    const cx = 32, cy = 32;
    if (isTarget) {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 28);
      g.addColorStop(0.0, 'rgba(20, 12, 12, 1.0)');
      g.addColorStop(0.42, 'rgba(235, 38, 48, 0.98)');
      g.addColorStop(0.72, 'rgba(255, 110, 80, 0.72)');
      g.addColorStop(1.0, 'rgba(255, 80, 60, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, 28, 0, Math.PI * 2); ctx.fill();
    } else {
      const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, 28);
      g.addColorStop(0.0, 'rgba(14, 12, 10, 0.98)');
      g.addColorStop(0.38, 'rgba(34, 30, 26, 0.90)');
      g.addColorStop(0.65, 'rgba(175, 155, 125, 0.50)');
      g.addColorStop(1.0, 'rgba(175, 155, 125, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, 28, 0, Math.PI * 2); ctx.fill();
    }
    return canvas;
  }

  // 10. Painted Tactical Bombsite A / B Concrete Floor Stencils
  function genBombsiteFloor(letter) {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#99978f';
    ctx.fillRect(0, 0, 256, 256);
    // Hazard border stripes
    ctx.strokeStyle = 'rgba(218, 162, 42, 0.85)';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 236);
    // Dashed inner tactical boundary
    ctx.setLineDash([16, 10]);
    ctx.strokeStyle = 'rgba(220, 48, 56, 0.72)';
    ctx.lineWidth = 5;
    ctx.strokeRect(26, 26, 204, 204);
    ctx.setLineDash([]);
    // Big bold CS2 bombsite spray-painted stencil letter
    ctx.fillStyle = 'rgba(204, 38, 44, 0.82)';
    ctx.font = '900 132px Segoe UI, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 128, 134);
    ctx.fillStyle = 'rgba(30, 34, 40, 0.68)';
    ctx.font = 'bold 20px Consolas, monospace';
    ctx.fillText('BOMB SITE', 128, 214);
    addNoise(ctx, 256, 256, 20, letter === 'A' ? 811 : 812);
    return canvas;
  }

  function uploadTexture(gl, canvas, repeat) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);

    // Anisotropic filtering if supported (makes floors & walls razor sharp!)
    const ext = gl.getExtension('EXT_texture_filter_anisotropic') ||
                gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    if (ext) {
      const maxAniso = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
    }
    return tex;
  }

  // 11. Cát Vàng Desert Oasis Textures (Canal Water, Palm Fronds, Market Awnings)
  function genCanalWater() {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#2f7f86';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? 'rgba(95, 195, 200, 0.22)' : 'rgba(20, 75, 82, 0.20)';
      ctx.fillRect(0, y, 256, 6);
    }
    addNoise(ctx, 256, 256, 12, 901);
    return canvas;
  }

  function genPalmLeaf() {
    const { canvas, ctx } = makeCanvas(128, 128);
    ctx.fillStyle = '#3d8a49';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(24, 70, 32, 0.45)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 128; i += 16) {
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(128, i + 12); ctx.stroke();
    }
    addNoise(ctx, 128, 128, 16, 902);
    return canvas;
  }

  function genAwning(c1, c2) {
    const { canvas, ctx } = makeCanvas(128, 128);
    for (let x = 0; x < 128; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? c1 : c2;
      ctx.fillRect(x, 0, 32, 128);
    }
    addNoise(ctx, 128, 128, 10, 903);
    return canvas;
  }

  global.Textures = {
    createAll: function (gl) {
      return {
        sandstone: uploadTexture(gl, genSandstone(), true),
        brick: uploadTexture(gl, genSandstoneBrick(), true),
        ground: uploadTexture(gl, genGround(), true),
        crate: uploadTexture(gl, genCrate(), true),
        metalDoor: uploadTexture(gl, genMetalDoor(), false),
        concrete: uploadTexture(gl, genConcrete(), true),
        canalWater: uploadTexture(gl, genCanalWater(), true),
        palmLeaf: uploadTexture(gl, genPalmLeaf(), true),
        awningRed: uploadTexture(gl, genAwning('#c84438', '#e8dfd0'), true),
        awningTeal: uploadTexture(gl, genAwning('#23858a', '#e8dfd0'), true),
        siteA: uploadTexture(gl, genBombsiteFloor('A'), false),
        siteB: uploadTexture(gl, genBombsiteFloor('B'), false),
        sprayTarget: uploadTexture(gl, genSprayTarget(), false),
        bulletHole: uploadTexture(gl, genBulletHole(false), false),
        targetHole: uploadTexture(gl, genBulletHole(true), false),
        white: uploadTexture(gl, genWhite(), false)
      };
    }
  };
})(window);
