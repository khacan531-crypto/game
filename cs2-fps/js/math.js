/* =========================================================
   STRIKE 2 — 3D Math, Matrix & Raycasting Utilities
   Right-handed OpenGL convention: +X Right, +Y Up, -Z Forward
   ========================================================= */
(function (global) {
  'use strict';

  const Math3D = {};

  Math3D.DEG2RAD = Math.PI / 180;
  Math3D.RAD2DEG = 180 / Math.PI;

  Math3D.clamp = function (v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  };

  Math3D.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  Math3D.smoothstep = function (edge0, edge1, x) {
    const t = Math3D.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // Direction vectors from yaw (rad, 0 = -Z, + = right) & pitch (rad, + = up)
  Math3D.dirFromAngles = function (yaw, pitch) {
    const cp = Math.cos(pitch);
    return {
      x: Math.sin(yaw) * cp,
      y: Math.sin(pitch),
      z: -Math.cos(yaw) * cp
    };
  };

  Math3D.rightFromYaw = function (yaw) {
    return { x: Math.cos(yaw), y: 0, z: Math.sin(yaw) };
  };

  Math3D.forwardXZFromYaw = function (yaw) {
    return { x: Math.sin(yaw), y: 0, z: -Math.cos(yaw) };
  };

  // Vec3 helpers
  const Vec3 = {
    create: (x = 0, y = 0, z = 0) => ({ x, y, z }),
    clone: (v) => ({ x: v.x, y: v.y, z: v.z }),
    add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }),
    sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
    scale: (v, s) => ({ x: v.x * s, y: v.y * s, z: v.z * s }),
    dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
    cross: (a, b) => ({
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x
    }),
    lenSq: (v) => v.x * v.x + v.y * v.y + v.z * v.z,
    len: (v) => Math.hypot(v.x, v.y, v.z),
    dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
    distXZ: (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    normalize: (v) => {
      const l = Math.hypot(v.x, v.y, v.z);
      if (l < 1e-8) return { x: 0, y: 0, z: -1 };
      return { x: v.x / l, y: v.y / l, z: v.z / l };
    },
    lerp: (a, b, t) => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t
    })
  };
  Math3D.Vec3 = Vec3;

  // Column-major 4x4 Matrix (Float32Array(16)) for WebGL
  const Mat4 = {
    identity: function (out) {
      const m = out || new Float32Array(16);
      m.fill(0);
      m[0] = m[5] = m[10] = m[15] = 1;
      return m;
    },

    multiply: function (a, b, out) {
      const r = out || new Float32Array(16);
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
      const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
      const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
      const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

      for (let col = 0; col < 4; col++) {
        const i = col * 4;
        const b0 = b[i], b1 = b[i + 1], b2 = b[i + 2], b3 = b[i + 3];
        r[i]     = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
        r[i + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
        r[i + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
        r[i + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
      }
      return r;
    },

    perspective: function (fovYRad, aspect, near, far, out) {
      const m = out || new Float32Array(16);
      m.fill(0);
      const f = 1.0 / Math.tan(fovYRad * 0.5);
      const nf = 1.0 / (near - far);
      m[0] = f / aspect;
      m[5] = f;
      m[10] = (far + near) * nf;
      m[11] = -1;
      m[14] = 2 * far * near * nf;
      return m;
    },

    lookAt: function (eye, target, up, out) {
      const m = out || new Float32Array(16);
      let zx = eye.x - target.x, zy = eye.y - target.y, zz = eye.z - target.z;
      let zl = Math.hypot(zx, zy, zz);
      if (zl < 1e-8) { zz = 1; zl = 1; }
      zx /= zl; zy /= zl; zz /= zl;

      let xx = up.y * zz - up.z * zy;
      let xy = up.z * zx - up.x * zz;
      let xz = up.x * zy - up.y * zx;
      let xl = Math.hypot(xx, xy, xz);
      if (xl < 1e-8) { xx = 1; xy = 0; xz = 0; xl = 1; }
      xx /= xl; xy /= xl; xz /= xl;

      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;

      m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
      m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
      m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
      m[12] = -(xx * eye.x + xy * eye.y + xz * eye.z);
      m[13] = -(yx * eye.x + yy * eye.y + yz * eye.z);
      m[14] = -(zx * eye.x + zy * eye.y + zz * eye.z);
      m[15] = 1;
      return m;
    },

    translate: function (x, y, z, out) {
      const m = Mat4.identity(out);
      m[12] = x; m[13] = y; m[14] = z;
      return m;
    },

    scale: function (sx, sy, sz, out) {
      const m = Mat4.identity(out);
      m[0] = sx; m[5] = sy; m[10] = sz;
      return m;
    },

    rotateX: function (rad, out) {
      const m = Mat4.identity(out);
      const c = Math.cos(rad), s = Math.sin(rad);
      m[5] = c; m[6] = s;
      m[9] = -s; m[10] = c;
      return m;
    },

    rotateY: function (rad, out) {
      const m = Mat4.identity(out);
      const c = Math.cos(rad), s = Math.sin(rad);
      m[0] = c; m[2] = -s;
      m[8] = s; m[10] = c;
      return m;
    },

    rotateZ: function (rad, out) {
      const m = Mat4.identity(out);
      const c = Math.cos(rad), s = Math.sin(rad);
      m[0] = c; m[1] = s;
      m[4] = -s; m[5] = c;
      return m;
    },

    // Compose T * Ry * Rx * Rz * S
    composeTRS: function (tx, ty, tz, rx, ry, rz, sx, sy, sz, out) {
      const m = out || new Float32Array(16);
      const cx = Math.cos(rx), sxr = Math.sin(rx);
      const cy = Math.cos(ry), syr = Math.sin(ry);
      const cz = Math.cos(rz), szr = Math.sin(rz);

      // R = Ry * Rx * Rz
      const r00 = cy * cz + syr * sxr * szr;
      const r01 = cx * szr;
      const r02 = -syr * cz + cy * sxr * szr;

      const r10 = -cy * szr + syr * sxr * cz;
      const r11 = cx * cz;
      const r12 = syr * szr + cy * sxr * cz;

      const r20 = syr * cx;
      const r21 = -sxr;
      const r22 = cy * cx;

      m[0] = r00 * sx; m[1] = r01 * sx; m[2] = r02 * sx; m[3] = 0;
      m[4] = r10 * sy; m[5] = r11 * sy; m[6] = r12 * sy; m[7] = 0;
      m[8] = r20 * sz; m[9] = r21 * sz; m[10] = r22 * sz; m[11] = 0;
      m[12] = tx;      m[13] = ty;      m[14] = tz;      m[15] = 1;
      return m;
    }
  };
  Math3D.Mat4 = Mat4;

  // Exact Ray vs AABB intersection. Returns null or { t, point, normal }
  Math3D.rayAABB = function (origin, dir, minX, minY, minZ, maxX, maxY, maxZ, maxDist) {
    let tmin = 0.0;
    let tmax = maxDist;
    let nx = 0, ny = 0, nz = 0;

    // X slab
    if (Math.abs(dir.x) < 1e-8) {
      if (origin.x < minX || origin.x > maxX) return null;
    } else {
      const invD = 1.0 / dir.x;
      let t1 = (minX - origin.x) * invD;
      let t2 = (maxX - origin.x) * invD;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; nx = s; ny = 0; nz = 0; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    // Y slab
    if (Math.abs(dir.y) < 1e-8) {
      if (origin.y < minY || origin.y > maxY) return null;
    } else {
      const invD = 1.0 / dir.y;
      let t1 = (minY - origin.y) * invD;
      let t2 = (maxY - origin.y) * invD;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; nx = 0; ny = s; nz = 0; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    // Z slab
    if (Math.abs(dir.z) < 1e-8) {
      if (origin.z < minZ || origin.z > maxZ) return null;
    } else {
      const invD = 1.0 / dir.z;
      let t1 = (minZ - origin.z) * invD;
      let t2 = (maxZ - origin.z) * invD;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; nx = 0; ny = 0; nz = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    if (tmin <= 0 || tmin > maxDist) return null;
    return {
      t: tmin,
      point: {
        x: origin.x + dir.x * tmin,
        y: origin.y + dir.y * tmin,
        z: origin.z + dir.z * tmin
      },
      normal: { x: nx, y: ny, z: nz }
    };
  };

  // Ray vs Y-rotated OBB (ideal for bot hitboxes that rotate around Y!)
  Math3D.rayYawBox = function (origin, dir, cx, cy, cz, yaw, hx, hy, hz, maxDist) {
    const cosY = Math.cos(-yaw);
    const sinY = Math.sin(-yaw);
    const ox = origin.x - cx;
    const oy = origin.y - cy;
    const oz = origin.z - cz;

    const localOrigin = {
      x: ox * cosY - oz * sinY,
      y: oy,
      z: ox * sinY + oz * cosY
    };
    const localDir = {
      x: dir.x * cosY - dir.z * sinY,
      y: dir.y,
      z: dir.x * sinY + dir.z * cosY
    };

    const hit = Math3D.rayAABB(localOrigin, localDir, -hx, -hy, -hz, hx, hy, hz, maxDist);
    if (!hit) return null;

    // Transform normal back to world space
    const cW = Math.cos(yaw);
    const sW = Math.sin(yaw);
    return {
      t: hit.t,
      point: {
        x: origin.x + dir.x * hit.t,
        y: origin.y + dir.y * hit.t,
        z: origin.z + dir.z * hit.t
      },
      normal: {
        x: hit.normal.x * cW - hit.normal.z * sW,
        y: hit.normal.y,
        z: hit.normal.x * sW + hit.normal.z * cW
      }
    };
  };

  // Ray vs Sphere (great for headshots!)
  Math3D.raySphere = function (origin, dir, cx, cy, cz, radius, maxDist) {
    const ocx = origin.x - cx;
    const ocy = origin.y - cy;
    const ocz = origin.z - cz;
    const b = ocx * dir.x + ocy * dir.y + ocz * dir.z;
    const c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    if (t <= 0 || t > maxDist) return null;
    const px = origin.x + dir.x * t;
    const py = origin.y + dir.y * t;
    const pz = origin.z + dir.z * t;
    return {
      t,
      point: { x: px, y: py, z: pz },
      normal: Vec3.normalize({ x: px - cx, y: py - cy, z: pz - cz })
    };
  };

  // Gaussian-like random in [-1, 1] for natural CS2 inaccuracy bloom
  Math3D.randSpread = function () {
    const r = Math.sqrt(Math.random());
    const a = Math.random() * Math.PI * 2;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  };

  global.Math3D = Math3D;
})(window);
