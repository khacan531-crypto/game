/* =========================================================
   STRIKE 2 — SỬA CÂY (thay palmAt cũ bằng cây low-poly mẫu A)
   Vấn đề cũ: thân là cột vuông, tán là mặt alpha mỏng như lược
   bay lơ lửng ở y 5.8..7.6.
   Cách sửa: KHÔNG sửa boxes/collider. Khi dựng hình map thì
   bỏ qua 16 box cây cũ (8 thân + 8 tán palmLeaf), vẽ thay
   cây mới: thân trụ thuôn có cành + tán khối đặc nhiều lớp.
   Dùng:
     var trees = Strike2TreeFix.buildTreeBuffers(gl, map.boxes);
     // khi build geometry map: if (!Strike2TreeFix.shouldRenderBox(b)) continue;
     // mỗi frame sau khi vẽ map: Strike2TreeFix.drawTrees(gl, trees, uniforms);
   ========================================================= */
(function (global) {
  'use strict';

  // ---------- Bảng màu Stylized Cel-Shaded (tán xanh tươi rực, thân nâu ấm) ----------
  var COLORS = {
    trunk:     [0.54, 0.34, 0.17],
    trunkDark: [0.40, 0.24, 0.11],
    branch:    [0.48, 0.30, 0.14],
    leafLight: [0.36, 0.78, 0.24],
    leafMid:   [0.24, 0.65, 0.20],
    leafDark:  [0.16, 0.50, 0.16],
    leafDeep:  [0.11, 0.38, 0.13],
    planter:   [0.72, 0.42, 0.22],
    stone:     [0.78, 0.70, 0.58]
  };

  // ---------- Nhận diện cây cũ trong boxes ----------
  // palmAt tạo: thân crate 0.64x5.8x0.64, tán palmLeaf 4.6x1.8x4.6 cùng tâm.
  function center(b) {
    return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2];
  }
  function isPalmCanopy(b) {
    return !!b && b.tex === 'palmLeaf' &&
      (b.maxX - b.minX) > 2.5 && (b.maxZ - b.minZ) > 2.5 && b.minY > 3.5;
  }
  function isPalmTrunkShape(b) {
    if (!b || b.tex !== 'crate') return false;
    var w = b.maxX - b.minX, d = b.maxZ - b.minZ, h = b.maxY - b.minY;
    return w > 0.45 && w < 0.85 && d > 0.45 && d < 0.85 && h > 4.5 && b.minY < 0.2;
  }
  // Trả về [{x,z,canopy,trunk}] — trunk có thể null nếu không khớp.
  function findPalmBoxes(boxes) {
    var palms = [], usedTrunks = {};
    (boxes || []).forEach(function (b) {
      if (!isPalmCanopy(b)) return;
      var c = center(b), best = null, bestDist = 0.6;
      (boxes || []).forEach(function (t) {
        if (!isPalmTrunkShape(t) || usedTrunks[t.id]) return;
        var tc = center(t);
        var dist = Math.hypot(tc[0] - c[0], tc[2] - c[2]);
        if (dist < bestDist) { bestDist = dist; best = t; }
      });
      if (best) usedTrunks[best.id] = true;
      palms.push({ x: c[0], z: c[2], canopy: b, trunk: best });
    });
    return palms;
  }
  // Cache theo mảng boxes để shouldRenderBox gọi nhanh trong vòng build.
  var hideCache = { boxes: null, ids: null };
  function hiddenIds(boxes) {
    if (hideCache.boxes === boxes) return hideCache.ids;
    var ids = {};
    findPalmBoxes(boxes).forEach(function (p) {
      ids[p.canopy.id] = true;
      if (p.trunk) ids[p.trunk.id] = true;
    });
    hideCache = { boxes: boxes, ids: ids };
    return ids;
  }
  // false = không VẼ box này (collider/đạn/nav giữ nguyên 100%).
  // Cần truyền boxes để nhận diện thân cây; nếu chỉ truyền 1 box
  // thì vẫn ẩn được tán palmLeaf.
  function shouldRenderBox(box, boxes) {
    if (!box) return false;
    if (isPalmCanopy(box)) return false;
    if (boxes && hiddenIds(boxes)[box.id]) return false;
    return true;
  }

  // ---------- Random cố định theo vị trí (mỗi cây khác nhau, load nào cũng vậy) ----------
  function seeded(x, z) {
    var s = Math.floor(Math.abs(x * 73856093 + z * 19349663)) % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  // ---------- Bộ dựng hình: position(3) normal(3) color(3), stride 9 ----------
  function Builder() { this.verts = []; this.indices = []; }
  Builder.prototype.tri = function (a, b, c, color) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    var base = this.verts.length / 9;
    [a, b, c].forEach(function (p) {
      this.verts.push(p[0], p[1], p[2], nx, ny, nz, color[0], color[1], color[2]);
    }, this);
    this.indices.push(base, base + 1, base + 2);
  };
  Builder.prototype.quad = function (a, b, c, d, color) {
    this.tri(a, b, c, color); this.tri(a, c, d, color);
  };
  // Trụ thuôn nhiều đoạn dọc theo đường cong nhẹ (thân/cành).
  // points: [[x,y,z,radius],...] từ gốc tới ngọn.
  Builder.prototype.tube = function (points, sides, colorA, colorB, phase) {
    var rings = [];
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      var q = points[Math.min(i + 1, points.length - 1)];
      var prev = points[Math.max(i - 1, 0)];
      var dir = [q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]];
      var dl = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      dir = [dir[0] / dl, dir[1] / dl, dir[2] / dl];
      var side = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      var u = [dir[1] * side[2] - dir[2] * side[1],
               dir[2] * side[0] - dir[0] * side[2],
               dir[0] * side[1] - dir[1] * side[0]];
      var ul = Math.hypot(u[0], u[1], u[2]) || 1;
      u = [u[0] / ul, u[1] / ul, u[2] / ul];
      var v = [dir[1] * u[2] - dir[2] * u[1],
               dir[2] * u[0] - dir[0] * u[2],
               dir[0] * u[1] - dir[1] * u[0]];
      var ring = [];
      for (var j = 0; j < sides; j++) {
        var a = phase + j / sides * Math.PI * 2;
        var ca = Math.cos(a) * p[3], sa = Math.sin(a) * p[3];
        ring.push([p[0] + u[0] * ca + v[0] * sa,
                   p[1] + u[1] * ca + v[1] * sa,
                   p[2] + u[2] * ca + v[2] * sa]);
      }
      rings.push(ring);
    }
    for (var r = 0; r < rings.length - 1; r++) {
      for (var k = 0; k < sides; k++) {
        var k2 = (k + 1) % sides;
        var col = (k % 2 === 0) ? colorA : colorB; // facet xen kẽ cho rõ khối
        this.quad(rings[r][k], rings[r][k2], rings[r + 1][k2], rings[r + 1][k], col);
      }
    }
    // Nắp ngọn
    var top = points[points.length - 1];
    var last = rings[rings.length - 1];
    for (var m = 0; m < sides; m++) {
      this.tri(last[m], last[(m + 1) % sides], [top[0], top[1] + 0.05, top[2]], colorB);
    }
  };
  // Khối lá đặc: icosahedron chia 1 lần, dẹt nhẹ, facet phẳng.
  // Không alpha, không mặt phẳng mỏng — nhìn từ góc nào cũng là khối.
  Builder.prototype.foliageBlob = function (cx, cy, cz, rx, ry, rz, rand, palette) {
    var t = (1 + Math.sqrt(5)) / 2;
    var raw = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],
               [0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
    var faces = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],
                 [11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],
                 [3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
    var verts = raw.map(function (p) {
      var l = Math.hypot(p[0], p[1], p[2]);
      return [p[0] / l, p[1] / l, p[2] / l];
    });
    var rot = rand() * Math.PI * 2, cosR = Math.cos(rot), sinR = Math.sin(rot);
    var self = this;
    function place(p) {
      // Nhiễu nhẹ từng đỉnh để tán không tròn xoe như quả bóng.
      var n = 0.92 + rand() * 0.16;
      var x = p[0] * rx * n, y = p[1] * ry * n, z = p[2] * rz * n;
      return [cx + x * cosR - z * sinR, cy + y, cz + x * sinR + z * cosR];
    }
    var cache = {};
    function mid(a, b) {
      var key = Math.min(a, b) + '_' + Math.max(a, b);
      if (cache[key] !== undefined) return cache[key];
      var p = [(verts[a][0] + verts[b][0]) / 2,
               (verts[a][1] + verts[b][1]) / 2,
               (verts[a][2] + verts[b][2]) / 2];
      var l = Math.hypot(p[0], p[1], p[2]) || 1;
      verts.push([p[0] / l, p[1] / l, p[2] / l]);
      cache[key] = verts.length - 1;
      return cache[key];
    }
    faces.forEach(function (f) {
      var ab = mid(f[0], f[1]), bc = mid(f[1], f[2]), ca = mid(f[2], f[0]);
      [[f[0], ab, ca], [f[1], bc, ab], [f[2], ca, bc], [ab, bc, ca]].forEach(function (g) {
        // Mặt trên sáng, mặt dưới tối -> tán có chiều sâu như mẫu A.
        var ny = (verts[g[0]][1] + verts[g[1]][1] + verts[g[2]][1]) / 3;
        var col = ny > 0.35 ? palette[0] : (ny > -0.1 ? palette[1] :
                  (ny > -0.55 ? palette[2] : palette[3]));
        self.tri(place(verts[g[0]]), place(verts[g[1]]), place(verts[g[2]]), col);
      });
    });
  };
  // Đĩa bóng mềm dưới tán (vẽ alpha, depthWrite tắt).
  Builder.prototype.shadowDisc = function (cx, cz, radius) {
    var seg = 24, y = 0.045;
    for (var i = 0; i < seg; i++) {
      var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      // Màu tối + alpha xử lý ở shader qua uniform; ở đây lưu độ đậm vào color.
      this.tri([cx, y, cz],
        [cx + Math.cos(a0) * radius, y, cz + Math.sin(a0) * radius],
        [cx + Math.cos(a1) * radius, y, cz + Math.sin(a1) * radius],
        [0.16, 0.13, 0.09]);
    }
  };
  // Bồn cây vuông thấp + đá quanh gốc như mẫu A.
  Builder.prototype.planter = function (cx, cz, half, height, rand) {
    var x0 = cx - half, x1 = cx + half, z0 = cz - half, z1 = cz + half;
    var c = COLORS.planter, cd = COLORS.trunkDark;
    this.quad([x0,0,z1],[x1,0,z1],[x1,height,z1],[x0,height,z1], c);
    this.quad([x1,0,z0],[x0,0,z0],[x0,height,z0],[x1,height,z0], cd);
    this.quad([x1,0,z1],[x1,0,z0],[x1,height,z0],[x1,height,z1], c);
    this.quad([x0,0,z0],[x0,0,z1],[x0,height,z1],[x0,height,z0], cd);
    this.quad([x0,height,z0],[x1,height,z0],[x1,height,z1],[x0,height,z1],
      [0.45, 0.34, 0.22]); // mặt đất trong bồn
    for (var i = 0; i < 5; i++) {
      var a = rand() * Math.PI * 2, r = half + 0.18 + rand() * 0.25;
      var sx = cx + Math.cos(a) * r, sz = cz + Math.sin(a) * r;
      var s = 0.13 + rand() * 0.12;
      this.foliageBlob(sx, s * 0.55, sz, s, s * 0.7, s, rand,
        [COLORS.stone, COLORS.stone, COLORS.stone, COLORS.stone]);
    }
  };

  // ---------- Dựng 1 cây tại (cx,cz) ----------
  // Tỉ lệ mẫu A: thân tới ~3.2m rồi tỏa cành, tâm tán 4.6-5.2m,
  // bán kính tán 2.2-2.6m, cao tổng ~6.5m. Gốc thân r=0.30 nằm
  // trong collider cũ 0.64 nên không thò ra ngoài vật cản.
  function buildOneTree(builder, shadowBuilder, cx, cz, opts) {
    var rand = seeded(cx, cz);
    var lean = (rand() - 0.5) * 0.35;          // nghiêng nhẹ, mỗi cây một kiểu
    var leanZ = (rand() - 0.5) * 0.35;
    var scale = 0.92 + rand() * 0.18;
    var forkY = 3.05 * scale;
    var topX = cx + lean, topZ = cz + leanZ;
    // Thân: 4 đoạn cong nhẹ, thuôn 0.30 -> 0.13, 8 cạnh.
    builder.tube([
      [cx, -0.05, cz, 0.31],
      [cx + lean * 0.25, 1.15 * scale, cz + leanZ * 0.25, 0.25],
      [cx + lean * 0.6, 2.15 * scale, cz + leanZ * 0.6, 0.19],
      [topX, forkY, topZ, 0.135]
    ], 8, COLORS.trunk, COLORS.trunkDark, rand() * Math.PI);
    // Rễ nổi nhẹ quanh gốc.
    for (var ri = 0; ri < 4; ri++) {
      var ra = ri / 4 * Math.PI * 2 + rand() * 0.6;
      builder.tube([
        [cx, 0.42, cz, 0.10],
        [cx + Math.cos(ra) * 0.34, 0.10, cz + Math.sin(ra) * 0.34, 0.075],
        [cx + Math.cos(ra) * 0.55, -0.03, cz + Math.sin(ra) * 0.55, 0.04]
      ], 6, COLORS.trunkDark, COLORS.trunk, rand() * Math.PI);
    }
    // Cành: 4 cành tỏa ra đỡ các cụm lá.
    var canopyY = 4.85 * scale;
    var branchTips = [];
    var nb = 4;
    for (var bi = 0; bi < nb; bi++) {
      var ba = bi / nb * Math.PI * 2 + rand() * 0.8;
      var reach = (1.05 + rand() * 0.55) * scale;
      var tip = [topX + Math.cos(ba) * reach,
                 canopyY - 0.55 + rand() * 0.5,
                 topZ + Math.sin(ba) * reach];
      branchTips.push(tip);
      builder.tube([
        [topX, forkY - 0.15, topZ, 0.105],
        [(topX + tip[0]) / 2, (forkY + tip[1]) / 2 + 0.18, (topZ + tip[2]) / 2, 0.07],
        tip.concat([0.04])
      ], 6, COLORS.branch, COLORS.trunkDark, rand() * Math.PI);
    }
    // Thân chính tiếp tục lên giữa tán.
    builder.tube([
      [topX, forkY - 0.1, topZ, 0.12],
      [topX + lean * 0.3, canopyY - 0.4, topZ + leanZ * 0.3, 0.07],
      [topX + lean * 0.45, canopyY + 0.55, topZ + leanZ * 0.45, 0.035]
    ], 7, COLORS.branch, COLORS.trunkDark, rand() * Math.PI);
    // Tán: 1 cụm giữa lớn + cụm quanh đầu cành + 1 cụm đỉnh,
    // xếp lớp như mẫu A (dưới rộng, trên nhỏ dần).
    var palette = [COLORS.leafLight, COLORS.leafMid, COLORS.leafDark, COLORS.leafDeep];
    builder.foliageBlob(topX, canopyY, topZ,
      1.85 * scale, 1.05 * scale, 1.85 * scale, rand, palette);
    branchTips.forEach(function (tip) {
      var r = (0.95 + rand() * 0.35) * scale;
      builder.foliageBlob(tip[0], tip[1] + 0.45, tip[2],
        r, r * 0.62, r, rand, palette);
    });
    builder.foliageBlob(topX + lean * 0.4, canopyY + 0.95 * scale, topZ + leanZ * 0.4,
      1.15 * scale, 0.72 * scale, 1.15 * scale, rand, palette);
    builder.foliageBlob(topX - 0.7 * scale, canopyY - 0.55 * scale, topZ + 0.55 * scale,
      0.95 * scale, 0.58 * scale, 0.95 * scale, rand, palette);
    if (!opts || opts.planter !== false) builder.planter(cx, cz, 0.78, 0.42, rand);
    if (shadowBuilder) {
      shadowBuilder.shadowDisc(cx + 0.55, cz + 0.4, 2.55 * scale);
    }
  }

  // ---------- API chính ----------
  // Trả về {vertices, indices, stride:9, treeCount, hiddenCount,
  //          shadow:{vertices,indices}} — chỉ để VẼ, không collider.
  function buildTreeGeometry(boxes, opts) {
    var palms = findPalmBoxes(boxes);
    var builder = new Builder(), shadows = new Builder();
    palms.forEach(function (p) { buildOneTree(builder, shadows, p.x, p.z, opts); });
    return {
      vertices: new Float32Array(builder.verts),
      indices: new Uint32Array(builder.indices),
      stride: 9,
      treeCount: palms.length,
      hiddenCount: palms.reduce(function (n, p) { return n + (p.trunk ? 2 : 1); }, 0),
      positions: palms.map(function (p) { return [p.x, p.z]; }),
      shadow: {
        vertices: new Float32Array(shadows.verts),
        indices: new Uint32Array(shadows.indices),
        stride: 9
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
  function buildTreeBuffers(gl, boxes, opts) {
    var geo = buildTreeGeometry(boxes, opts);
    return {
      trees: upload(gl, geo),
      shadow: upload(gl, geo.shadow),
      treeCount: geo.treeCount,
      hiddenCount: geo.hiddenCount,
      positions: geo.positions
    };
  }
  // Vẽ cây bằng shader vertex-color đơn giản. uniforms:
  // {program, aPos, aNormal, aColor, uMVP, uSunDir, uAlpha}
  // Nếu game đã có shader riêng, tự bind trees.vbo/ibo theo stride 9.
  function drawPart(gl, part, u, alpha) {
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
  function drawTrees(gl, buffers, u) {
    // Bóng trước: alpha, không ghi depth.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    drawPart(gl, buffers.shadow, u, 0.30);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    drawPart(gl, buffers.trees, u, 1.0);
  }
  // Shader mẫu khớp drawTrees (nếu renderer chưa có shader vertex-color).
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
      '  float toon=smoothstep(0.08,0.22,diff)*0.58+smoothstep(0.54,0.68,diff)*0.42;',
      '  vec3 col=vColor*(0.62+0.52*toon)*vec3(1.04,1.01,0.94);',
      '  gl_FragColor=vec4(min(col,vec3(1.0)),uAlpha); }'
    ].join('\n')
  };
  function selfCheck(boxes) {
    var palms = findPalmBoxes(boxes);
    var hidden = palms.reduce(function (n, p) { return n + (p.trunk ? 2 : 1); }, 0);
    var msg = '[Strike2TreeFix] tim thay ' + palms.length + ' cay cu, an ' +
      hidden + ' box khi ve (collider giu nguyen), vi tri: ' +
      palms.map(function (p) { return '(' + p.x + ',' + p.z + ')'; }).join(' ');
    if (typeof console !== 'undefined') console.log(msg);
    return { palms: palms.length, hidden: hidden, positions: palms.map(function (p) { return [p.x, p.z]; }) };
  }

  global.Strike2TreeFix = {
    COLORS: COLORS,
    findPalmBoxes: findPalmBoxes,
    shouldRenderBox: shouldRenderBox,
    buildTreeGeometry: buildTreeGeometry,
    buildTreeBuffers: buildTreeBuffers,
    drawTrees: drawTrees,
    SHADER: SHADER,
    selfCheck: selfCheck
  };
})(typeof window !== 'undefined' ? window : globalThis);
