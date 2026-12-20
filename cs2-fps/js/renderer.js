/* =========================================================
   STRIKE 2 — Ultra-Smooth Zero-GC WebGL 3D Renderer
   - Low-End PC Quality Scaling (0.85x / 1.0x / HiDPI)
   - Zero per-frame array/matrix allocations (eliminates GC stutter!)
   - Renders Map, Bots, Tracers, Decals, Grenades, Explosions & Smoke Clouds
   ========================================================= */
(function (global) {
  'use strict';

  const { Mat4, Vec3 } = global.Math3D;
  const SUN_DIR = Vec3.normalize({ x: 0.42, y: 0.82, z: 0.39 });

  const SKY_VS = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos;
      gl_Position = vec4(aPos, 0.9999, 1.0);
    }
  `;

  const SKY_FS = `
    precision mediump float;
    varying vec2 vUv;
    uniform vec3 uCamForward;
    uniform vec3 uCamRight;
    uniform vec3 uCamUp;
    uniform float uTanHalfFov;
    uniform float uAspect;
    uniform vec3 uSunDir;

    void main() {
      vec3 dir = normalize(
        uCamForward +
        uCamRight * (vUv.x * uAspect * uTanHalfFov) +
        uCamUp * (vUv.y * uTanHalfFov)
      );
      float h = clamp(dir.y, -0.2, 1.0);
      // Stylized crisp cel-shaded bright blue desert sky (#1b87ea -> #6bc1fc -> #c6ecff)
      vec3 zenith  = vec3(0.106, 0.529, 0.918);
      vec3 midSky  = vec3(0.410, 0.745, 0.985);
      vec3 horizon = vec3(0.776, 0.925, 0.996);
      vec3 ground  = vec3(0.920, 0.825, 0.625);
      vec3 col = h >= 0.0
        ? (h < 0.35 ? mix(horizon, midSky, h / 0.35) : mix(midSky, zenith, pow((h - 0.35) / 0.65, 0.75)))
        : mix(horizon, ground, clamp(-h * 5.0, 0.0, 1.0));
      float sunDot = max(dot(dir, uSunDir), 0.0);
      col += vec3(1.0, 0.94, 0.78) * pow(sunDot, 14.0) * 0.22;
      col += vec3(1.0, 0.98, 0.90) * smoothstep(0.9985, 0.9995, sunDot) * 1.1;
      // Stylized crisp cartoon clouds (flat white top + soft sky-blue underside like Borderlands/Valorant art!)
      if (dir.y > 0.03) {
        vec2 cuv = dir.xz / (dir.y + 0.19);
        float c1 = sin(cuv.x * 0.85 + 0.7) * cos(cuv.y * 0.78 - 0.4)
                 + sin(cuv.x * 1.9 - cuv.y * 1.4 + 1.2) * 0.42
                 + cos(cuv.x * 3.1 + cuv.y * 2.4) * 0.16;
        float mask = smoothstep(0.42, 0.47, c1) * smoothstep(0.03, 0.12, dir.y);
        float shadeBand = smoothstep(0.42, 0.62, c1);
        vec3 cloudCol = mix(vec3(0.84, 0.93, 0.99), vec3(1.0, 1.0, 1.0), shadeBand);
        col = mix(col, cloudCol, mask * 0.94);
      }
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const LIT_VS = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    attribute vec2 aUv;
    attribute float aAo;

    uniform mat4 uModel;
    uniform mat4 uViewProj;
    uniform mat4 uLightViewProj;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vAo;
    varying vec4 vShadowPos;

    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(mat3(uModel) * aNormal);
      vUv = aUv;
      vAo = aAo;
      vShadowPos = uLightViewProj * vec4(wp.xyz + vNormal * 0.04, 1.0);
      gl_Position = uViewProj * wp;
    }
  `;

  const LIT_FS = `
    precision mediump float;
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vAo;
    varying vec4 vShadowPos;

    uniform sampler2D uTex;
    uniform sampler2D uShadowMap;
    uniform vec4 uColor;
    uniform vec3 uSunDir;
    uniform vec3 uCamPos;
    uniform float uSpecStrength;
    uniform float uFogFactor;
    uniform float uMuzzleFlash;
    uniform float uUnlit;
    uniform float uUseShadow;
    uniform float uShadowTexel;

    float sampleShadow(vec3 N) {
      if (uUseShadow < 0.5) return 1.0;
      vec3 p = vShadowPos.xyz / vShadowPos.w * 0.5 + 0.5;
      if (p.x < 0.03 || p.x > 0.97 || p.y < 0.03 || p.y > 0.97 || p.z > 1.0) return 1.0;
      float bias = 0.0038 + 0.0042 * (1.0 - max(dot(N, uSunDir), 0.0));
      float lit = 0.0;
      float r = uShadowTexel * 1.4;
      for (int x = -1; x <= 1; x++) {
        for (int y = -1; y <= 1; y++) {
          float d = texture2D(uShadowMap, p.xy + vec2(float(x), float(y)) * r).r;
          lit += (p.z - bias <= d) ? 1.0 : 0.0;
        }
      }
      return mix(0.64, 1.0, lit / 9.0);
    }

    void main() {
      vec4 tex = texture2D(uTex, vUv);
      vec3 base = tex.rgb * uColor.rgb;
      float alpha = tex.a * uColor.a;
      if (alpha < 0.45) discard;

      if (uUnlit > 0.5) {
        gl_FragColor = vec4(base, alpha);
        return;
      }

      vec3 N = normalize(vNormal);
      float ndl = max(dot(N, uSunDir), 0.0);
      float sh = sampleShadow(N);
      // Stylized Cel-Shaded 2.5-band warm desert lighting (crisp sunlit gold vs warm terracotta shadow!)
      float toonDiff = smoothstep(0.06, 0.22, ndl) * 0.62 + smoothstep(0.58, 0.74, ndl) * 0.38;
      vec3 skyCol = vec3(0.74, 0.86, 0.96);
      vec3 groundBounce = vec3(0.84, 0.72, 0.54);
      vec3 hemi = mix(groundBounce, skyCol, N.y * 0.5 + 0.5) * 0.60;
      vec3 sunCol = vec3(1.04, 0.97, 0.85) * toonDiff * 0.76 * sh;
      vec3 lit = base * (hemi + sunCol) * mix(0.86, 1.0, vAo);

      if (uSpecStrength > 0.02) {
        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 H = normalize(uSunDir + V);
        float spec = smoothstep(0.84, 0.92, max(dot(N, H), 0.0)) * uSpecStrength * 0.85 * sh;
        lit += vec3(1.0, 0.96, 0.86) * spec;
      }

      if (uMuzzleFlash > 0.02) {
        lit += vec3(1.0, 0.68, 0.26) * uMuzzleFlash * 0.58;
      }

      // Clean vibrant tone curve preserving cel warmth without muddying shadows
      lit = clamp(lit * 1.02, 0.0, 1.0);

      if (uFogFactor > 0.001) {
        float dist = length(uCamPos - vWorldPos);
        float fog = smoothstep(52.0, 132.0, dist) * 0.44 * uFogFactor;
        lit = mix(lit, vec3(0.80, 0.90, 0.96), fog);
      }

      gl_FragColor = vec4(lit, alpha);
    }
  `;

  const DEPTH_VS = `
    attribute vec3 aPos;
    uniform mat4 uLightViewProj;
    void main() {
      gl_Position = uLightViewProj * vec4(aPos, 1.0);
    }
  `;
  const DEPTH_FS = `precision mediump float; void main() { gl_FragColor = vec4(1.0); }`;

  // Crisp Cel-Shaded Architectural Edge Ink Shader (1 single gl.LINES draw call for all map walls & crates!)
  const EDGE_VS = `
    attribute vec3 aPos;
    uniform mat4 uViewProj;
    varying vec3 vWorldPos;
    void main() {
      vWorldPos = aPos;
      vec4 clip = uViewProj * vec4(aPos, 1.0);
      clip.z -= 0.0014 * clip.w;
      gl_Position = clip;
    }
  `;
  const EDGE_FS = `
    precision mediump float;
    varying vec3 vWorldPos;
    uniform vec3 uCamPos;
    uniform vec3 uInkColor;
    void main() {
      float dist = length(uCamPos - vWorldPos);
      float fade = 1.0 - smoothstep(38.0, 95.0, dist);
      if (fade < 0.05) discard;
      gl_FragColor = vec4(uInkColor, fade * 0.78);
    }
  `;

  // Inverted-Hull Cel-Shaded Ink Outline Shader (for Viewmodel Guns, 3D Trees & 3D Market Stalls!)
  const OUTLINE_VS = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    uniform mat4 uModel;
    uniform mat4 uViewProj;
    uniform float uOutlineWidth;
    void main() {
      vec3 p = aPos + normalize(aNormal) * uOutlineWidth;
      gl_Position = uViewProj * (uModel * vec4(p, 1.0));
    }
  `;
  const OUTLINE_FS = `
    precision mediump float;
    uniform vec4 uInkColor;
    void main() {
      gl_FragColor = uInkColor;
    }
  `;

  function makeOrtho(l, r, b, t, n, f, out) {
    const m = out || new Float32Array(16);
    m.fill(0);
    m[0] = 2 / (r - l);
    m[5] = 2 / (t - b);
    m[10] = -2 / (f - n);
    m[12] = -(r + l) / (r - l);
    m[13] = -(t + b) / (t - b);
    m[14] = -(f + n) / (f - n);
    m[15] = 1;
    return m;
  }

  // Per-Vertex Colored Lit Shader for High-Detail GLB Weapons (ak47.glb)
  const VCOL_VS = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    attribute vec4 aColor;

    uniform mat4 uModel;
    uniform mat4 uViewProj;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec4 vColor;

    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(mat3(uModel) * aNormal);
      vColor = aColor;
      gl_Position = uViewProj * wp;
    }
  `;

  const VCOL_FS = `
    precision mediump float;
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec4 vColor;

    uniform vec4 uColor;
    uniform vec3 uSunDir;
    uniform vec3 uCamPos;
    uniform float uSpecStrength;
    uniform float uFogFactor;
    uniform float uMuzzleFlash;

    void main() {
      vec3 base = vColor.rgb * uColor.rgb;
      float alpha = vColor.a * uColor.a;
      vec3 N = normalize(vNormal);
      float ndl = max(dot(N, uSunDir), 0.0);
      // Stylized Cel-Shaded Weapon Shader (crisp 2-band toon metal + vibrant warm wood!)
      float toon = smoothstep(0.08, 0.24, ndl) * 0.65 + smoothstep(0.58, 0.72, ndl) * 0.35;
      vec3 skyCol = vec3(0.62, 0.76, 0.94);
      vec3 groundBounce = vec3(0.66, 0.56, 0.44);
      vec3 hemi = mix(groundBounce, skyCol, N.y * 0.5 + 0.5) * 0.74;
      vec3 sunCol = vec3(1.12, 1.04, 0.92) * toon * 0.76;
      vec3 lit = base * (hemi + sunCol);

      if (uSpecStrength > 0.05) {
        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 H = normalize(uSunDir + V);
        float spec = smoothstep(0.86, 0.93, max(dot(N, H), 0.0)) * uSpecStrength * 0.75;
        lit += vec3(0.95, 0.98, 1.0) * spec;
      }
      if (uMuzzleFlash > 0.02) {
        lit += vec3(1.0, 0.68, 0.26) * uMuzzleFlash * 0.58;
      }
      if (uFogFactor > 0.001) {
        float dist = length(uCamPos - vWorldPos);
        float fog = smoothstep(52.0, 132.0, dist) * 0.44 * uFogFactor;
        lit = mix(lit, vec3(0.80, 0.90, 0.96), fog);
      }
      gl_FragColor = vec4(clamp(lit, 0.0, 1.0), alpha);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader error:', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  function linkProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  function appendBoxVertices(arr, minX, minY, minZ, maxX, maxY, maxZ, uvScale, stretchUV, groundAO) {
    const sx = maxX - minX, sy = maxY - minY, sz = maxZ - minZ;
    const uScale = uvScale || 0.5;
    function aoAt(y) {
      if (!groundAO) return 1.0;
      if (y <= 0.08) return 0.74;
      if (y <= 0.6) return 0.88;
      return 1.0;
    }
    function pushFace(p0, p1, p2, p3, n, uLen, vLen) {
      const u1 = stretchUV ? 1.0 : uLen * uScale;
      const v1 = stretchUV ? 1.0 : vLen * uScale;
      const verts = [
        [p0, 0, v1], [p1, u1, v1], [p2, u1, 0],
        [p0, 0, v1], [p2, u1, 0],  [p3, 0, 0]
      ];
      for (const [p, u, v] of verts) {
        arr.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, aoAt(p[1]));
      }
    }
    pushFace([minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ], [0, 0, 1], sx, sy);
    pushFace([maxX, minY, minZ], [minX, minY, minZ], [minX, maxY, minZ], [maxX, maxY, minZ], [0, 0, -1], sx, sy);
    pushFace([maxX, minY, maxZ], [maxX, minY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ], [1, 0, 0], sz, sy);
    pushFace([minX, minY, minZ], [minX, minY, maxZ], [minX, maxY, maxZ], [minX, maxY, minZ], [-1, 0, 0], sz, sy);
    pushFace([minX, maxY, maxZ], [maxX, maxY, maxZ], [maxX, maxY, minZ], [minX, maxY, minZ], [0, 1, 0], sx, sz);
    pushFace([minX, minY, minZ], [maxX, minY, minZ], [maxX, minY, maxZ], [minX, minY, maxZ], [0, -1, 0], sx, sz);
  }

  // Wide Volumetric CS2 Smoke Cloud Puff Offsets (covers whole Mid Doors / chokepoints!)
  const SMOKE_LOBES = [
    [0.0,  1.9,  0.0,  1.45],
    [2.3,  1.6,  1.1,  1.22],
    [-2.3, 1.6, -1.0,  1.22],
    [1.0,  1.7, -2.4,  1.20],
    [-1.1, 1.7,  2.4,  1.20],
    [0.0,  3.5,  0.0,  1.15],
    [1.6,  3.1, -1.5,  1.02],
    [-1.6, 3.1,  1.5,  1.02],
    [2.8,  1.2, -1.7,  1.00],
    [-2.8, 1.2,  1.7,  1.00],
    [2.6,  1.3,  2.2,  0.96],
    [-2.6, 1.3, -2.2,  0.96]
  ];

  // Static reusable color buffers (ZERO allocations in hot render loop!)
  const COL_SHADOW   = new Float32Array([0.05, 0.05, 0.05, 0.34]);
  const COL_BOOTS    = new Float32Array([0.12, 0.12, 0.12, 1.0]);
  const COL_POUCH    = new Float32Array([0.19, 0.19, 0.18, 1.0]);
  const COL_BOT_GUN  = new Float32Array([0.14, 0.15, 0.17, 1.0]);
  const COL_BOT_MAG  = new Float32Array([0.22, 0.16, 0.11, 1.0]);
  const COL_MUZZLE   = new Float32Array([1.0, 0.86, 0.35, 0.94]);
  const COL_SHELL    = new Float32Array([0.92, 0.75, 0.28, 1.0]);
  const COL_NADE_HE  = new Float32Array([0.28, 0.36, 0.22, 1.0]);
  const COL_NADE_FL  = new Float32Array([0.82, 0.88, 0.94, 1.0]);
  const COL_NADE_SM  = new Float32Array([0.52, 0.56, 0.54, 1.0]);
  const COL_BLIND_FX = new Float32Array([1.0, 0.98, 0.75, 0.95]);
  const COL_CT_PACK  = new Float32Array([0.13, 0.22, 0.35, 1.0]);
  const COL_CT_TRIM  = new Float32Array([0.32, 0.65, 0.96, 1.0]);
  const COL_T_BAND   = new Float32Array([0.88, 0.34, 0.16, 1.0]);
  const COL_C4_BODY  = new Float32Array([0.28, 0.34, 0.22, 1.0]);
  const COL_C4_LED   = new Float32Array([1.0, 0.15, 0.15, 1.0]);
  const COL_C4_LCD   = new Float32Array([0.22, 0.88, 0.42, 1.0]);
  const COL_KNEEPAD  = new Float32Array([0.11, 0.13, 0.16, 1.0]);
  const COL_TGT_BACK = new Float32Array([0.13, 0.17, 0.24, 1.0]);
  const COL_TGT_OUT  = new Float32Array([0.94, 0.96, 0.98, 1.0]);
  const COL_TGT_MID  = new Float32Array([0.14, 0.72, 0.94, 1.0]);
  const COL_TGT_BULL = new Float32Array([0.96, 0.20, 0.28, 1.0]);
  const COL_TGT_POLE = new Float32Array([0.28, 0.32, 0.38, 1.0]);

  class Renderer3D {
    constructor(canvas) {
      this.canvas = canvas;
      // Standard synchronized double-buffered WebGL (NO desynchronized:true = zero tearing/flicker!)
      // Keep antialias:false for 2.5x higher FPS on weak/integrated GPUs while rendering crisp 1:1 native pixels.
      const gl = canvas.getContext('webgl', {
        antialias: false,
        alpha: false,
        depth: true,
        stencil: false,
        powerPreference: 'high-performance'
      }) || canvas.getContext('experimental-webgl');

      if (!gl) throw new Error('Trình duyệt không hỗ trợ WebGL.');
      this.gl = gl;
      this.textures = global.Textures.createAll(gl);
      if (global.Strike2GraphicsA) {
        Object.assign(this.textures, global.Strike2GraphicsA.createTextures(gl, 256));
      }
      this.ak47Mesh = global.AK47Model ? global.AK47Model.buildGLMesh(gl) : null;
      this.gunMeshes = global.GunPackModels ? global.GunPackModels.buildAll(gl) : {};
      if (this.ak47Mesh) this.gunMeshes.ak47 = this.ak47Mesh;
      this.karambitMesh = global.KarambitModel ? global.KarambitModel.buildGLMesh(gl) : null;
      if (this.karambitMesh) this.gunMeshes.knife = this.karambitMesh;
      if (global.GrenadeModels) {
        const he = global.GrenadeModels.buildHEHeld(gl);
        const fl = global.GrenadeModels.buildFlashHeld(gl);
        const sm = global.GrenadeModels.buildSmokeHeld(gl);
        if (he && he.held) this.gunMeshes.hegrenade = { body: he.held, mag: null, bolt: null };
        if (fl && fl.held) this.gunMeshes.flashbang = { body: fl.held, mag: null, bolt: null };
        if (sm && sm.held) this.gunMeshes.smokegrenade = { body: sm.held, mag: null, bolt: null };
      }
      this.enemyMesh = global.EnemyModel ? global.EnemyModel.buildGLMeshParts(gl) : null;
      this.ctMesh = global.CTModel ? global.CTModel.buildGLMeshParts(gl) : null;
      this.quality = 'medium'; // Native 1:1 crisp resolution (no fractional pixel-crawl!)
      this.maxDecals = 110;
      this.maxParticles = 70;

      this.skyProg = linkProgram(gl, SKY_VS, SKY_FS);
      this.litProg = linkProgram(gl, LIT_VS, LIT_FS);
      this.vcolProg = linkProgram(gl, VCOL_VS, VCOL_FS);
      this.depthProg = linkProgram(gl, DEPTH_VS, DEPTH_FS);
      this.depthLoc = {
        aPos: gl.getAttribLocation(this.depthProg, 'aPos'),
        uLightViewProj: gl.getUniformLocation(this.depthProg, 'uLightViewProj')
      };
      this.edgeProg = linkProgram(gl, EDGE_VS, EDGE_FS);
      this.edgeLoc = {
        aPos: gl.getAttribLocation(this.edgeProg, 'aPos'),
        uViewProj: gl.getUniformLocation(this.edgeProg, 'uViewProj'),
        uCamPos: gl.getUniformLocation(this.edgeProg, 'uCamPos'),
        uInkColor: gl.getUniformLocation(this.edgeProg, 'uInkColor')
      };
      this.outlineProg = linkProgram(gl, OUTLINE_VS, OUTLINE_FS);
      this.outlineLoc = {
        aPos: gl.getAttribLocation(this.outlineProg, 'aPos'),
        aNormal: gl.getAttribLocation(this.outlineProg, 'aNormal'),
        uModel: gl.getUniformLocation(this.outlineProg, 'uModel'),
        uViewProj: gl.getUniformLocation(this.outlineProg, 'uViewProj'),
        uOutlineWidth: gl.getUniformLocation(this.outlineProg, 'uOutlineWidth'),
        uInkColor: gl.getUniformLocation(this.outlineProg, 'uInkColor')
      };
      this.worldEdgesVbo = null;
      this.worldEdgesCount = 0;
      gl.getExtension('OES_element_index_uint');
      this.treeProg = global.Strike2TreeFix
        ? linkProgram(gl, global.Strike2TreeFix.SHADER.vertex, global.Strike2TreeFix.SHADER.fragment)
        : null;
      this.treeLoc = this.treeProg ? {
        aPos: gl.getAttribLocation(this.treeProg, 'aPos'),
        aNormal: gl.getAttribLocation(this.treeProg, 'aNormal'),
        aColor: gl.getAttribLocation(this.treeProg, 'aColor'),
        uMVP: gl.getUniformLocation(this.treeProg, 'uMVP'),
        uSunDir: gl.getUniformLocation(this.treeProg, 'uSunDir'),
        uAlpha: gl.getUniformLocation(this.treeProg, 'uAlpha')
      } : null;
      this.treeBuffers = null;
      this.stallBuffers = null;

      // Camera-following PCF Soft Shadow Map (1024x1024, 2m snap -> 0% FPS overhead while aiming!)
      this.shadowSize = 1024;
      this.shadowTex = null;
      this.shadowFbo = null;
      this.lightViewMat = new Float32Array(16);
      this.lightProjMat = makeOrtho(-36, 36, -36, 36, 5, 115, new Float32Array(16));
      this.lightViewProjMat = Mat4.identity();
      this.lastShadowSnapX = 999999;
      this.lastShadowSnapZ = 999999;
      if (gl.getExtension('WEBGL_depth_texture')) {
        const stex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, stex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, this.shadowSize, this.shadowSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const sfbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, sfbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, stex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
          this.shadowTex = stex;
          this.shadowFbo = sfbo;
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      this.skyLoc = {
        aPos: gl.getAttribLocation(this.skyProg, 'aPos'),
        uCamForward: gl.getUniformLocation(this.skyProg, 'uCamForward'),
        uCamRight: gl.getUniformLocation(this.skyProg, 'uCamRight'),
        uCamUp: gl.getUniformLocation(this.skyProg, 'uCamUp'),
        uTanHalfFov: gl.getUniformLocation(this.skyProg, 'uTanHalfFov'),
        uAspect: gl.getUniformLocation(this.skyProg, 'uAspect'),
        uSunDir: gl.getUniformLocation(this.skyProg, 'uSunDir')
      };

      this.litLoc = {
        aPos: gl.getAttribLocation(this.litProg, 'aPos'),
        aNormal: gl.getAttribLocation(this.litProg, 'aNormal'),
        aUv: gl.getAttribLocation(this.litProg, 'aUv'),
        aAo: gl.getAttribLocation(this.litProg, 'aAo'),
        uModel: gl.getUniformLocation(this.litProg, 'uModel'),
        uViewProj: gl.getUniformLocation(this.litProg, 'uViewProj'),
        uLightViewProj: gl.getUniformLocation(this.litProg, 'uLightViewProj'),
        uTex: gl.getUniformLocation(this.litProg, 'uTex'),
        uShadowMap: gl.getUniformLocation(this.litProg, 'uShadowMap'),
        uColor: gl.getUniformLocation(this.litProg, 'uColor'),
        uSunDir: gl.getUniformLocation(this.litProg, 'uSunDir'),
        uCamPos: gl.getUniformLocation(this.litProg, 'uCamPos'),
        uSpecStrength: gl.getUniformLocation(this.litProg, 'uSpecStrength'),
        uFogFactor: gl.getUniformLocation(this.litProg, 'uFogFactor'),
        uMuzzleFlash: gl.getUniformLocation(this.litProg, 'uMuzzleFlash'),
        uUnlit: gl.getUniformLocation(this.litProg, 'uUnlit'),
        uUseShadow: gl.getUniformLocation(this.litProg, 'uUseShadow'),
        uShadowTexel: gl.getUniformLocation(this.litProg, 'uShadowTexel')
      };

      this.vcolLoc = {
        aPos: gl.getAttribLocation(this.vcolProg, 'aPos'),
        aNormal: gl.getAttribLocation(this.vcolProg, 'aNormal'),
        aColor: gl.getAttribLocation(this.vcolProg, 'aColor'),
        uModel: gl.getUniformLocation(this.vcolProg, 'uModel'),
        uViewProj: gl.getUniformLocation(this.vcolProg, 'uViewProj'),
        uColor: gl.getUniformLocation(this.vcolProg, 'uColor'),
        uSunDir: gl.getUniformLocation(this.vcolProg, 'uSunDir'),
        uCamPos: gl.getUniformLocation(this.vcolProg, 'uCamPos'),
        uSpecStrength: gl.getUniformLocation(this.vcolProg, 'uSpecStrength'),
        uFogFactor: gl.getUniformLocation(this.vcolProg, 'uFogFactor'),
        uMuzzleFlash: gl.getUniformLocation(this.vcolProg, 'uMuzzleFlash')
      };
      this.tmpMat3 = new Float32Array(16);
      this.curCamPos = { x: 0, y: 0, z: 0 };
      this.cWhite = new Float32Array([1, 1, 1, 1]);

      this.skyVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      const cubeArr = [];
      appendBoxVertices(cubeArr, -0.5, -0.5, -0.5, 0.5, 0.5, 0.5, 1.0, true, false);
      this.cubeVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cubeArr), gl.STATIC_DRAW);
      this.cubeVertCount = cubeArr.length / 9;

      const quadArr = [
        -0.5, -0.5, 0,  0, 0, 1,  0, 1, 1,
         0.5, -0.5, 0,  0, 0, 1,  1, 1, 1,
         0.5,  0.5, 0,  0, 0, 1,  1, 0, 1,
        -0.5, -0.5, 0,  0, 0, 1,  0, 1, 1,
         0.5,  0.5, 0,  0, 0, 1,  1, 0, 1,
        -0.5,  0.5, 0,  0, 0, 1,  0, 0, 1
      ];
      this.quadVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(quadArr), gl.STATIC_DRAW);

      // Pre-allocated scratch buffers (zero GC churn!)
      this.worldBatches = [];
      this.identityMat = Mat4.identity();
      this.botRootMat = new Float32Array(16);
      this.vmRootMat = new Float32Array(16);
      this.tmpMat = new Float32Array(16);
      this.tmpMat2 = new Float32Array(16);
      this.viewMat = new Float32Array(16);
      this.projMat = new Float32Array(16);
      this.viewProjMat = new Float32Array(16);
      this.vmProjMat = new Float32Array(16);
      this.cUniform = new Float32Array(4);
      this.cVest = new Float32Array(4);
      this.cPants = new Float32Array(4);
      this.cSkin = new Float32Array(4);
      this.cHelmet = new Float32Array(4);
      this.cVisor = new Float32Array(4);
      this.cTemp = new Float32Array(4);

      this.decals = [];
      this.tracers = [];
      this.particles = [];
      this.shells = [];
      this.explosions = [];

      this.lastBoundTex = null;
      this.lastUnlit = -1;

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      this.resize();
    }

    setQuality(q) {
      this.quality = q;
      if (q === 'low') {
        this.maxDecals = 70;
        this.maxParticles = 48;
      } else if (q === 'medium') {
        this.maxDecals = 120;
        this.maxParticles = 85;
      } else {
        this.maxDecals = 180;
        this.maxParticles = 120;
      }
      while (this.decals.length > this.maxDecals) this.decals.shift();
      this.resize();
    }

    resize() {
      let scale = 1.0;
      if (this.quality === 'low') scale = 0.75;
      else if (this.quality === 'medium') scale = 1.0;
      else scale = Math.min(window.devicePixelRatio || 1, 1.5);

      const w = Math.max(320, Math.floor(window.innerWidth * scale));
      const h = Math.max(200, Math.floor(window.innerHeight * scale));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.aspect = this.canvas.width / Math.max(1, this.canvas.height);
    }

    buildWorldGeometry(mapBoxes) {
      const gl = this.gl;
      for (const b of this.worldBatches) gl.deleteBuffer(b.vbo);
      this.worldBatches = [];

      const styledBoxes = global.Strike2GraphicsA
        ? global.Strike2GraphicsA.applySampleAStyleToBoxes(mapBoxes)
        : mapBoxes;

      if (global.Strike2TreeFix) {
        if (this.treeBuffers) {
          if (this.treeBuffers.trees) { gl.deleteBuffer(this.treeBuffers.trees.vbo); gl.deleteBuffer(this.treeBuffers.trees.ibo); }
          if (this.treeBuffers.shadow) { gl.deleteBuffer(this.treeBuffers.shadow.vbo); gl.deleteBuffer(this.treeBuffers.shadow.ibo); }
        }
        // Use guarded tree builder so the 2 trees inside Ngã Tư corner houses relocate cleanly to the plaza!
        this.treeBuffers = global.Strike2StallFix
          ? global.Strike2StallFix.buildGuardedTreeBuffers(gl, styledBoxes, global.Strike2TreeFix)
          : global.Strike2TreeFix.buildTreeBuffers(gl, styledBoxes);
      }

      if (global.Strike2StallFix) {
        if (this.stallBuffers) {
          if (this.stallBuffers.stalls) { gl.deleteBuffer(this.stallBuffers.stalls.vbo); gl.deleteBuffer(this.stallBuffers.stalls.ibo); }
          if (this.stallBuffers.shadow) { gl.deleteBuffer(this.stallBuffers.shadow.vbo); gl.deleteBuffer(this.stallBuffers.shadow.ibo); }
        }
        this.stallBuffers = global.Strike2StallFix.buildStallBuffers(gl, styledBoxes);
      }

      const groups = {};
      const edgeVerts = [];
      for (const box of styledBoxes) {
        if (global.Strike2TreeFix && !global.Strike2TreeFix.shouldRenderBox(box, styledBoxes)) continue;
        if (global.Strike2StallFix && !global.Strike2StallFix.shouldRenderBox(box, styledBoxes)) continue;
        const key = box.tex || 'sandstone';
        if (!groups[key]) {
          groups[key] = {
            texName: key,
            color: new Float32Array(box.color || [1, 1, 1, 1]),
            spec: box.spec || 0.05,
            verts: []
          };
        }
        appendBoxVertices(
          groups[key].verts,
          box.minX, box.minY, box.minZ,
          box.maxX, box.maxY, box.maxZ,
          box.uvScale || 0.35, !!box.stretchUV, box.groundAO !== false
        );
        // Build crisp cel-shaded ink edge lines for architectural walls & crates (skip ground-coplanar bottom edges to prevent floor flicker!)
        const h = box.maxY - box.minY;
        const x0 = box.minX, x1 = box.maxX, y0 = box.minY, y1 = box.maxY, z0 = box.minZ, z1 = box.maxZ;
        if (h > 0.18 && key !== 'canalWater' && key !== 'siteA' && key !== 'siteB' && key !== 'sprayTarget') {
          const yb = y0 <= 0.05 ? 0.075 : y0;
          // 4 vertical + 4 top edges (plus bottom ring only when elevated above ground)
          edgeVerts.push(
            x0,yb,z0, x0,y1,z0,  x1,yb,z0, x1,y1,z0,  x1,yb,z1, x1,y1,z1,  x0,yb,z1, x0,y1,z1,
            x0,y1,z0, x1,y1,z0,  x1,y1,z0, x1,y1,z1,  x1,y1,z1, x0,y1,z1,  x0,y1,z1, x0,y1,z0
          );
          if (y0 > 0.08) {
            edgeVerts.push(
              x0,y0,z0, x1,y0,z0,  x1,y0,z0, x1,y0,z1,  x1,y0,z1, x0,y0,z1,  x0,y0,z1, x0,y0,z0
            );
          }
        } else if (key === 'concrete' && h <= 0.18 && h > 0.01) {
          // Slightly raised border outline around stone plaza walkways (zero z-fighting!)
          const ye = y1 + 0.014;
          edgeVerts.push(
            x0,ye,z0, x1,ye,z0,  x1,ye,z0, x1,ye,z1,  x1,ye,z1, x0,ye,z1,  x0,ye,z1, x0,ye,z0
          );
        }
      }
      if (this.worldEdgesVbo) gl.deleteBuffer(this.worldEdgesVbo);
      this.worldEdgesVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.worldEdgesVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(edgeVerts), gl.STATIC_DRAW);
      this.worldEdgesCount = edgeVerts.length / 3;

      // Non-colliding Sample A Decor (potted plants + Ngã Tư south arch sign; stall signs & fruit piles are now rendered by Strike2StallFix)
      if (global.Strike2GraphicsA) {
        const catVangDecor = [
          { type: 'sign', tex: 'signChoSaMac', position: [0, 3.1, 16.2], rotationY: Math.PI, size: [2.6, 1.5], collide: false, raycast: false },
          { type: 'pottedPlant', position: [4.6, 0, 4.6], scale: 1.0, collide: false, raycast: false },
          { type: 'pottedPlant', position: [-4.6, 0, -4.6], scale: 0.9, collide: false, raycast: false },
          { type: 'pottedPlant', position: [2.3, 0, 37.3], scale: 0.9, collide: false, raycast: false },
          { type: 'pottedPlant', position: [45.5, 0, -34.5], scale: 0.95, collide: false, raycast: false },
          { type: 'pottedPlant', position: [-45.5, 0, 34.5], scale: 0.95, collide: false, raycast: false },
          { type: 'pottedPlant', position: [21.5, 0, -45.5], scale: 0.92, collide: false, raycast: false },
          { type: 'pottedPlant', position: [-22.5, 0, -45.5], scale: 0.88, collide: false, raycast: false },
          { type: 'pottedPlant', position: [-34.5, 0, -45.5], scale: 0.96, collide: false, raycast: false },
          { type: 'pottedPlant', position: [34.5, 0, 45.5], scale: 0.96, collide: false, raycast: false }
        ];
        const decorParts = global.Strike2GraphicsA.buildDecorGeometry(catVangDecor);
        for (let i = 0; i < decorParts.length; i++) {
          const dp = decorParts[i];
          const texKey = dp.tex || 'plain';
          const batchKey = 'decor_' + texKey + '_' + i;
          const v = dp.vertices;
          const idx = dp.indices;
          const outVerts = [];
          let cr = 1, cg = 1, cb = 1;
          if (v.length >= 11) { cr = v[6]; cg = v[7]; cb = v[8]; }
          for (let j = 0; j < idx.length; j++) {
            const o = idx[j] * 11;
            const py = v[o + 1];
            const ao = Math.min(1.0, 0.80 + Math.max(0, py) * 0.14);
            outVerts.push(v[o], py, v[o + 2], v[o + 3], v[o + 4], v[o + 5], v[o + 9], v[o + 10], ao);
          }
          groups[batchKey] = {
            texName: texKey,
            color: new Float32Array([cr, cg, cb, 1.0]),
            spec: dp.spec || 0.06,
            verts: outVerts
          };
        }
      }
      this.lastShadowSnapX = 999999;
      this.lastShadowSnapZ = 999999;

      for (const k of Object.keys(groups)) {
        const g = groups[k];
        if (!g.verts.length) continue;
        const vbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.verts), gl.STATIC_DRAW);
        this.worldBatches.push({
          vbo,
          count: g.verts.length / 9,
          tex: this.textures[g.texName] || this.textures.sandstone,
          color: g.color,
          spec: g.spec
        });
      }
    }

    bindLitAttributes(vbo) {
      const gl = this.gl;
      const loc = this.litLoc;
      const stride = 36;
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(loc.aNormal);
      gl.vertexAttribPointer(loc.aNormal, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(loc.aUv);
      gl.vertexAttribPointer(loc.aUv, 2, gl.FLOAT, false, stride, 24);
      gl.enableVertexAttribArray(loc.aAo);
      gl.vertexAttribPointer(loc.aAo, 1, gl.FLOAT, false, stride, 32);
    }

    drawCube(modelMat, color, spec, tex, unlit) {
      const gl = this.gl;
      const loc = this.litLoc;
      const t = tex || this.textures.white;
      const u = unlit ? 1.0 : 0.0;
      if (this.lastBoundTex !== t) {
        gl.bindTexture(gl.TEXTURE_2D, t);
        this.lastBoundTex = t;
      }
      if (this.lastUnlit !== u) {
        gl.uniform1f(loc.uUnlit, u);
        this.lastUnlit = u;
      }
      gl.uniformMatrix4fv(loc.uModel, false, modelMat);
      gl.uniform4fv(loc.uColor, color);
      gl.uniform1f(loc.uSpecStrength, spec || 0.08);
      gl.drawArrays(gl.TRIANGLES, 0, this.cubeVertCount);
    }

    // ---------- VFX Spawners ----------
    addDecal(point, normal, isTargetWall) {
      this.decals.push({
        x: point.x + normal.x * 0.015,
        y: point.y + normal.y * 0.015,
        z: point.z + normal.z * 0.015,
        nx: normal.x, ny: normal.y, nz: normal.z,
        size: isTargetWall ? 0.14 : 0.12,
        isTarget: !!isTargetWall
      });
      if (this.decals.length > this.maxDecals) this.decals.shift();
    }

    clearDecals() {
      this.decals.length = 0;
    }

    // Authentic CS2 High-Speed Travelling Bullet Tracer Streak (zips from muzzle to impact!)
    addTracer(start, end, color, isSubtle) {
      const dx = end.x - start.x, dy = end.y - start.y, dz = end.z - start.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.8) return;
      const inv = 1.0 / dist;
      this.tracers.push({
        sx: start.x, sy: start.y, sz: start.z,
        dx: dx * inv, dy: dy * inv, dz: dz * inv,
        yaw: Math.atan2(dx, -dz),
        pitch: Math.asin(Math.max(-1, Math.min(1, dy * inv))),
        dist,
        travelled: Math.min(dist, 2.2),
        streakLen: isSubtle ? 2.4 : 4.2,
        speed: isSubtle ? 240.0 : 210.0,
        thick: isSubtle ? 0.008 : 0.012,
        r: color ? color[0] : 1.0, g: color ? color[1] : 0.90, b: color ? color[2] : 0.52,
        a: isSubtle ? 0.42 : (color ? color[3] : 0.92)
      });
    }

    spawnExplosion(x, y, z, type) {
      if (type === 'he') {
        this.explosions.push({ x, y: y + 0.45, z, type: 'he', life: 0.58, maxLife: 0.58 });
        const count = this.quality === 'low' ? 18 : 30;
        for (let i = 0; i < count; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 5.5 + Math.random() * 10.5;
          const isFire = Math.random() > 0.38;
          this.particles.push({
            x, y: y + 0.3, z,
            vx: Math.cos(ang) * spd,
            vy: 4.2 + Math.random() * 8.2,
            vz: Math.sin(ang) * spd,
            size: isFire ? 0.42 : 0.28,
            r: isFire ? 1.0 : 0.22, g: isFire ? (0.45 + Math.random() * 0.35) : 0.20, b: isFire ? 0.10 : 0.18, a: 0.96,
            life: 0.42 + Math.random() * 0.52, maxLife: 0.94
          });
        }
      } else if (type === 'flash') {
        this.explosions.push({ x, y: y + 0.25, z, type: 'flash', life: 0.32, maxLife: 0.32 });
      }
      while (this.particles.length > this.maxParticles) this.particles.shift();
    }

    spawnImpactSparks(point, normal, kind) {
      const baseCount = kind === 'headshot' ? 10 : (kind === 'blood' ? 6 : 5);
      const count = this.quality === 'low' ? Math.max(3, Math.floor(baseCount * 0.65)) : baseCount;
      for (let i = 0; i < count; i++) {
        const speed = (kind === 'headshot' ? 4.0 : 2.6) + Math.random() * 2.6;
        let r = 0.85, g = 0.78, b = 0.64, a = 0.85;
        if (kind === 'headshot') {
          if (Math.random() > 0.4) { r = 1.0; g = 0.86; b = 0.25; a = 1.0; }
          else { r = 0.92; g = 0.12; b = 0.16; a = 1.0; }
        } else if (kind === 'blood') { r = 0.78; g = 0.08; b = 0.10; a = 0.95; }
        else if (kind === 'wood') { r = 0.68; g = 0.48; b = 0.26; a = 0.95; }
        else if (kind === 'metal') { r = 1.0; g = 0.82; b = 0.35; a = 1.0; }

        this.particles.push({
          x: point.x, y: point.y, z: point.z,
          vx: normal.x * speed + (Math.random() - 0.5) * 3.0,
          vy: normal.y * speed + Math.random() * 2.2 + 0.5,
          vz: normal.z * speed + (Math.random() - 0.5) * 3.0,
          size: kind === 'headshot' ? 0.046 : 0.036,
          r, g, b, a,
          life: 0.20 + Math.random() * 0.18, maxLife: 0.38
        });
      }
      while (this.particles.length > this.maxParticles) this.particles.shift();
    }

    spawnShell(camPos, right, up, forward) {
      if (this.quality === 'low' && this.shells.length > 6) return;
      this.shells.push({
        x: camPos.x + right.x * 0.24 - up.x * 0.14 + forward.x * 0.36,
        y: camPos.y + right.y * 0.24 - up.y * 0.14 + forward.y * 0.36,
        z: camPos.z + right.z * 0.24 - up.z * 0.14 + forward.z * 0.36,
        vx: right.x * (2.2 + Math.random() * 0.7) + up.x * 1.2,
        vy: 1.5 + Math.random() * 0.5,
        vz: right.z * (2.2 + Math.random() * 0.7) + up.z * 1.2,
        rx: Math.random() * 6, ry: Math.random() * 6,
        life: 0.55
      });
    }

    updateVFX(dt) {
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        const tr = this.tracers[i];
        tr.travelled += tr.speed * dt;
        if (tr.travelled - tr.streakLen >= tr.dist) this.tracers.splice(i, 1);
      }
      for (let i = this.explosions.length - 1; i >= 0; i--) {
        this.explosions[i].life -= dt;
        if (this.explosions[i].life <= 0) this.explosions.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.vy -= 12.5 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
      }
      for (let i = this.shells.length - 1; i >= 0; i--) {
        const s = this.shells[i];
        s.life -= dt;
        if (s.life <= 0) { this.shells.splice(i, 1); continue; }
        s.vy -= 11.0 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        s.rx += 14 * dt; s.ry += 11 * dt;
      }
    }

    // ---------- Main Render Pass ----------
    render(scene) {
      const gl = this.gl;
      const { camPos, camYaw, camPitch, fovDeg, bots, grenades, smokes, viewmodelState, muzzleFlash } = scene;
      this.curCamPos = camPos;
      const forward = global.Math3D.dirFromAngles(camYaw, camPitch);
      const right = Vec3.normalize(Vec3.cross(forward, { x: 0, y: 1, z: 0 }));
      const up = Vec3.cross(right, forward);
      const fovRad = fovDeg * global.Math3D.DEG2RAD;

      // 0. Camera-following PCF Soft Shadow Map Pass (texel-snapped in light space -> zero ground swimming/flicker!)
      const useShadow = !!(this.shadowFbo && this.quality !== 'low');
      if (useShadow) {
        const sx = Math.round(camPos.x / 4) * 4;
        const sz = Math.round(camPos.z / 4) * 4;
        if (sx !== this.lastShadowSnapX || sz !== this.lastShadowSnapZ) {
          this.lastShadowSnapX = sx;
          this.lastShadowSnapZ = sz;
          const eye = { x: sx + SUN_DIR.x * 58, y: SUN_DIR.y * 58, z: sz + SUN_DIR.z * 58 };
          Mat4.lookAt(eye, { x: sx, y: 0, z: sz }, { x: 0, y: 1, z: 0 }, this.lightViewMat);
          Mat4.multiply(this.lightProjMat, this.lightViewMat, this.lightViewProjMat);
          // Snap shadow projection origin to exact shadow-map texel grid to prevent ground edge shimmer
          const halfTex = this.shadowSize * 0.5;
          const ox = this.lightViewProjMat[12] * halfTex;
          const oy = this.lightViewProjMat[13] * halfTex;
          this.lightViewProjMat[12] += (Math.round(ox) - ox) / halfTex;
          this.lightViewProjMat[13] += (Math.round(oy) - oy) / halfTex;

          gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
          gl.viewport(0, 0, this.shadowSize, this.shadowSize);
          gl.clear(gl.DEPTH_BUFFER_BIT);
          gl.colorMask(false, false, false, false);
          gl.useProgram(this.depthProg);
          gl.uniformMatrix4fv(this.depthLoc.uLightViewProj, false, this.lightViewProjMat);
          gl.disableVertexAttribArray(this.litLoc.aNormal);
          gl.disableVertexAttribArray(this.litLoc.aUv);
          gl.disableVertexAttribArray(this.litLoc.aAo);
          gl.enableVertexAttribArray(this.depthLoc.aPos);
          for (let i = 0; i < this.worldBatches.length; i++) {
            const batch = this.worldBatches[i];
            gl.bindBuffer(gl.ARRAY_BUFFER, batch.vbo);
            gl.vertexAttribPointer(this.depthLoc.aPos, 3, gl.FLOAT, false, 36, 0);
            gl.drawArrays(gl.TRIANGLES, 0, batch.count);
          }
          gl.colorMask(true, true, true, true);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        }
      }

      gl.clearColor(0.55, 0.68, 0.82, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.lastBoundTex = null;
      this.lastUnlit = -1;

      // 1. Sky Dome Pass (cleanly disable unused lit attributes so ANGLE/D3D11 stays happy!)
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disableVertexAttribArray(this.litLoc.aNormal);
      gl.disableVertexAttribArray(this.litLoc.aUv);
      gl.disableVertexAttribArray(this.litLoc.aAo);
      gl.useProgram(this.skyProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
      gl.enableVertexAttribArray(this.skyLoc.aPos);
      gl.vertexAttribPointer(this.skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3f(this.skyLoc.uCamForward, forward.x, forward.y, forward.z);
      gl.uniform3f(this.skyLoc.uCamRight, right.x, right.y, right.z);
      gl.uniform3f(this.skyLoc.uCamUp, up.x, up.y, up.z);
      gl.uniform1f(this.skyLoc.uTanHalfFov, Math.tan(fovRad * 0.5));
      gl.uniform1f(this.skyLoc.uAspect, this.aspect);
      gl.uniform3f(this.skyLoc.uSunDir, SUN_DIR.x, SUN_DIR.y, SUN_DIR.z);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);

      // ViewProjection (near = 0.14, far = 215 for spacious 92x96m sightlines!)
      const target = { x: camPos.x + forward.x, y: camPos.y + forward.y, z: camPos.z + forward.z };
      Mat4.lookAt(camPos, target, { x: 0, y: 1, z: 0 }, this.viewMat);
      Mat4.perspective(fovRad, this.aspect, 0.14, 215.0, this.projMat);
      Mat4.multiply(this.projMat, this.viewMat, this.viewProjMat);

      // 2. World Geometry Pass (Sample A Textures + Camera-Following PCF Soft Shadows!)
      gl.useProgram(this.litProg);
      const loc = this.litLoc;
      gl.uniformMatrix4fv(loc.uViewProj, false, this.viewProjMat);
      gl.uniformMatrix4fv(loc.uLightViewProj, false, this.lightViewProjMat);
      gl.uniform3f(loc.uSunDir, SUN_DIR.x, SUN_DIR.y, SUN_DIR.z);
      gl.uniform3f(loc.uCamPos, camPos.x, camPos.y, camPos.z);
      gl.uniform1f(loc.uFogFactor, 1.0);
      gl.uniform1f(loc.uMuzzleFlash, 0.0);
      gl.uniform1f(loc.uUnlit, 0.0);
      gl.uniform1f(loc.uUseShadow, useShadow ? 1.0 : 0.0);
      gl.uniform1f(loc.uShadowTexel, 1.0 / this.shadowSize);
      this.lastUnlit = 0.0;
      if (useShadow) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
        gl.uniform1i(loc.uShadowMap, 1);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(loc.uTex, 0);

      for (let i = 0; i < this.worldBatches.length; i++) {
        const batch = this.worldBatches[i];
        this.bindLitAttributes(batch.vbo);
        gl.uniformMatrix4fv(loc.uModel, false, this.identityMat);
        gl.uniform4fv(loc.uColor, batch.color);
        gl.uniform1f(loc.uSpecStrength, batch.spec);
        gl.bindTexture(gl.TEXTURE_2D, batch.tex);
        this.lastBoundTex = batch.tex;
        gl.drawArrays(gl.TRIANGLES, 0, batch.count);
      }

      // 2a. Stylized Cel-Shaded Architectural Edge Ink Pass (1 draw call for all walls, crates & plaza borders!)
      if (this.worldEdgesVbo && this.worldEdgesCount > 0 && this.edgeProg) {
        gl.disableVertexAttribArray(loc.aNormal);
        gl.disableVertexAttribArray(loc.aUv);
        gl.disableVertexAttribArray(loc.aAo);
        gl.useProgram(this.edgeProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.worldEdgesVbo);
        gl.enableVertexAttribArray(this.edgeLoc.aPos);
        gl.vertexAttribPointer(this.edgeLoc.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix4fv(this.edgeLoc.uViewProj, false, this.viewProjMat);
        gl.uniform3f(this.edgeLoc.uCamPos, camPos.x, camPos.y, camPos.z);
        gl.uniform3f(this.edgeLoc.uInkColor, 0.17, 0.12, 0.09);
        gl.drawArrays(gl.LINES, 0, this.worldEdgesCount);
        gl.disableVertexAttribArray(this.edgeLoc.aPos);
      }

      // 2b. Sample A 3D Trees & Detailed Market Stalls Pass + Stylized Cel Ink Outlines!
      if (this.treeProg && (this.treeBuffers || this.stallBuffers)) {
        gl.disableVertexAttribArray(loc.aPos);
        gl.disableVertexAttribArray(loc.aNormal);
        gl.disableVertexAttribArray(loc.aUv);
        gl.disableVertexAttribArray(loc.aAo);
        // Inverted-hull ink silhouette pass for 3D trees & market stalls (skipped on low quality for weak PCs)
        if (this.quality !== 'low' && this.outlineProg) {
          gl.useProgram(this.outlineProg);
          gl.cullFace(gl.FRONT);
          gl.uniformMatrix4fv(this.outlineLoc.uModel, false, this.identityMat);
          gl.uniformMatrix4fv(this.outlineLoc.uViewProj, false, this.viewProjMat);
          gl.uniform4f(this.outlineLoc.uInkColor, 0.15, 0.11, 0.08, 1.0);
          const drawHull = (part, width) => {
            if (!part || !part.count) return;
            gl.uniform1f(this.outlineLoc.uOutlineWidth, width);
            gl.bindBuffer(gl.ARRAY_BUFFER, part.vbo);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.ibo);
            const st = part.stride * 4;
            gl.enableVertexAttribArray(this.outlineLoc.aPos);
            gl.vertexAttribPointer(this.outlineLoc.aPos, 3, gl.FLOAT, false, st, 0);
            gl.enableVertexAttribArray(this.outlineLoc.aNormal);
            gl.vertexAttribPointer(this.outlineLoc.aNormal, 3, gl.FLOAT, false, st, 12);
            gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);
          };
          if (this.treeBuffers && this.treeBuffers.trees) drawHull(this.treeBuffers.trees, 0.030);
          gl.disableVertexAttribArray(this.outlineLoc.aPos);
          gl.disableVertexAttribArray(this.outlineLoc.aNormal);
          gl.cullFace(gl.BACK);
        }
        gl.useProgram(this.treeProg);
        gl.uniformMatrix4fv(this.treeLoc.uMVP, false, this.viewProjMat);
        gl.uniform3f(this.treeLoc.uSunDir, SUN_DIR.x, SUN_DIR.y, SUN_DIR.z);
        if (this.treeBuffers && global.Strike2TreeFix) {
          global.Strike2TreeFix.drawTrees(gl, this.treeBuffers, this.treeLoc);
        }
        if (this.stallBuffers && global.Strike2StallFix) {
          global.Strike2StallFix.drawStalls(gl, this.stallBuffers, this.treeLoc);
        }
        gl.disableVertexAttribArray(this.treeLoc.aPos);
        gl.disableVertexAttribArray(this.treeLoc.aNormal);
        gl.disableVertexAttribArray(this.treeLoc.aColor);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.litProg);
      } else {
        gl.useProgram(this.litProg);
      }

      // 3. Textured Round Bullet Impact Decals Pass (depthMask=false so overlapping round holes never clip!)
      if (this.decals.length > 0) {
        this.bindLitAttributes(this.quadVbo);
        gl.uniform1f(loc.uUnlit, 1.0);
        this.lastUnlit = 1.0;
        this.cTemp[0] = 1.0; this.cTemp[1] = 1.0; this.cTemp[2] = 1.0; this.cTemp[3] = 1.0;
        gl.uniform4fv(loc.uColor, this.cTemp);
        gl.disable(gl.CULL_FACE);
        gl.depthMask(false);
        for (let i = 0; i < this.decals.length; i++) {
          const d = this.decals[i];
          const tex = d.isTarget ? this.textures.targetHole : this.textures.bulletHole;
          if (this.lastBoundTex !== tex) {
            gl.bindTexture(gl.TEXTURE_2D, tex);
            this.lastBoundTex = tex;
          }
          let rx = 0, ry = 0;
          if (Math.abs(d.ny) > 0.8) rx = d.ny > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
          else ry = Math.atan2(d.nx, d.nz);
          Mat4.composeTRS(d.x, d.y, d.z, rx, ry, 0, d.size, d.size, 1, this.tmpMat);
          gl.uniformMatrix4fv(loc.uModel, false, this.tmpMat);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
        gl.depthMask(true);
        gl.enable(gl.CULL_FACE);
      }

      // 4. Articulated 3D Bots Pass (Custom GLB character for enemies, tactical uniform for allies)
      const pTeam = scene.playerTeam || 'CT';
      this.bindLitAttributes(this.cubeVbo);
      for (let i = 0; i < bots.length; i++) {
        if (bots[i].deadTimer <= 2.2) this.renderBot(bots[i], bots[i].team !== pTeam);
      }

      // 4b. Planted / Dropped 3D C4 Bomb (Competitive 5v5)
      if (scene.bomb && (scene.bomb.planted || scene.bomb.dropped)) {
        this.renderC4World(scene.bomb);
      }

      // 4c. 3D Aim Training Targets (Aim & Spray Lab)
      if (scene.aimTargets && scene.aimTargets.length > 0) {
        this.renderAimTargets(scene.aimTargets);
      }

      // 5. Flying Grenades, VFX & Volumetric CS2 Smoke Clouds
      this.renderGrenadesAndSmokes(grenades, smokes);
      this.renderVFX();

      // 6. First-Person 3D Weapon Viewmodel Pass
      if (viewmodelState && !viewmodelState.hideModel) {
        this.renderViewmodel(viewmodelState, muzzleFlash);
      }
    }

    drawBotPart(lx, ly, lz, rx, ry, rz, sx, sy, sz, col, spec) {
      Mat4.composeTRS(lx, ly, lz, rx, ry, rz, sx, sy, sz, this.tmpMat);
      Mat4.multiply(this.botRootMat, this.tmpMat, this.tmpMat2);
      this.drawCube(this.tmpMat2, col, spec, this.textures.white, false);
    }

    drawEnemyMeshPart(part, lx, ly, lz, rx, ry, rz, col, paletteTex) {
      if (!part || !part.count) return;
      const gl = this.gl;
      Mat4.composeTRS(lx, ly, lz, rx, ry, rz, 1, 1, 1, this.tmpMat);
      Mat4.multiply(this.botRootMat, this.tmpMat, this.tmpMat2);
      this.bindLitAttributes(part.vbo);
      gl.uniformMatrix4fv(this.litLoc.uModel, false, this.tmpMat2);
      gl.uniform4fv(this.litLoc.uColor, col);
      gl.uniform1f(this.litLoc.uSpecStrength, 0.08);
      if (this.lastUnlit !== 0.0) {
        gl.uniform1f(this.litLoc.uUnlit, 0.0);
        this.lastUnlit = 0.0;
      }
      const tex = paletteTex || (this.enemyMesh && this.enemyMesh.paletteTex);
      if (tex && this.lastBoundTex !== tex) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        this.lastBoundTex = tex;
      }
      gl.drawArrays(gl.TRIANGLES, 0, part.count);
    }

    drawAK47Model(rootMat, viewProjMat, camPos, sunX, sunY, sunZ, fogFactor, muzzleFlash, tintCol, boltSlide, magDrop) {
      this.drawGLBGunModel(this.ak47Mesh, rootMat, viewProjMat, camPos, sunX, sunY, sunZ, fogFactor, muzzleFlash, tintCol, boltSlide, magDrop);
    }

    drawGLBGunModel(meshSet, rootMat, viewProjMat, camPos, sunX, sunY, sunZ, fogFactor, muzzleFlash, tintCol, boltSlide, magDrop) {
      if (!meshSet) return;
      const gl = this.gl;
      const vloc = this.vcolLoc;

      // Disable litProg attributes cleanly so no out-of-range vertex attrib warnings occur!
      gl.disableVertexAttribArray(this.litLoc.aPos);
      gl.disableVertexAttribArray(this.litLoc.aNormal);
      gl.disableVertexAttribArray(this.litLoc.aUv);
      gl.disableVertexAttribArray(this.litLoc.aAo);

      gl.useProgram(this.vcolProg);
      gl.uniformMatrix4fv(vloc.uViewProj, false, viewProjMat);
      gl.uniform3f(vloc.uCamPos, camPos.x, camPos.y, camPos.z);
      gl.uniform3f(vloc.uSunDir, sunX, sunY, sunZ);
      gl.uniform1f(vloc.uFogFactor, fogFactor);
      gl.uniform1f(vloc.uMuzzleFlash, muzzleFlash || 0.0);
      gl.uniform4fv(vloc.uColor, tintCol || this.cWhite);
      gl.uniform1f(vloc.uSpecStrength, 0.42);

      const drawSub = (sub, mat) => {
        if (!sub || !sub.indexCount) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, sub.vbo);
        gl.enableVertexAttribArray(vloc.aPos);
        gl.vertexAttribPointer(vloc.aPos, 3, gl.FLOAT, false, 40, 0);
        gl.enableVertexAttribArray(vloc.aNormal);
        gl.vertexAttribPointer(vloc.aNormal, 3, gl.FLOAT, false, 40, 12);
        gl.enableVertexAttribArray(vloc.aColor);
        gl.vertexAttribPointer(vloc.aColor, 4, gl.FLOAT, false, 40, 24);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sub.ibo);
        gl.uniformMatrix4fv(vloc.uModel, false, mat);
        gl.drawElements(gl.TRIANGLES, sub.indexCount, gl.UNSIGNED_SHORT, 0);
      };

      // 1. Main gun body
      drawSub(meshSet.body, rootMat);

      // 2. Magazine (drops downward during reload!)
      if (magDrop > 0.002) {
        Mat4.composeTRS(0, -magDrop * 0.24, 0, -magDrop * 0.25, 0, 0, 1, 1, 1, this.tmpMat);
        Mat4.multiply(rootMat, this.tmpMat, this.tmpMat2);
        drawSub(meshSet.mag, this.tmpMat2);
      } else {
        drawSub(meshSet.mag, rootMat);
      }

      // 3. Reciprocating Slide / Bolt / Charging Handle (snaps backward along +Z on every shot!)
      if (boltSlide > 0.002) {
        Mat4.composeTRS(0, 0, boltSlide * 0.075, 0, 0, 0, 1, 1, 1, this.tmpMat);
        Mat4.multiply(rootMat, this.tmpMat, this.tmpMat2);
        drawSub(meshSet.bolt, this.tmpMat2);
      } else {
        drawSub(meshSet.bolt, rootMat);
      }

      // 4. Stylized Cel-Shaded Inverted-Hull Ink Outline for First-Person Weapons (crisp comic border around AK/AWP/Karambit!)
      if (fogFactor < 0.01 && this.quality !== 'low' && this.outlineProg) {
        gl.disableVertexAttribArray(vloc.aPos);
        gl.disableVertexAttribArray(vloc.aNormal);
        gl.disableVertexAttribArray(vloc.aColor);
        gl.useProgram(this.outlineProg);
        gl.cullFace(gl.FRONT);
        gl.uniformMatrix4fv(this.outlineLoc.uViewProj, false, viewProjMat);
        gl.uniform1f(this.outlineLoc.uOutlineWidth, 0.0022);
        gl.uniform4f(this.outlineLoc.uInkColor, 0.10, 0.09, 0.09, 1.0);
        const drawSubOutline = (sub, mat) => {
          if (!sub || !sub.indexCount) return;
          gl.bindBuffer(gl.ARRAY_BUFFER, sub.vbo);
          gl.enableVertexAttribArray(this.outlineLoc.aPos);
          gl.vertexAttribPointer(this.outlineLoc.aPos, 3, gl.FLOAT, false, 40, 0);
          gl.enableVertexAttribArray(this.outlineLoc.aNormal);
          gl.vertexAttribPointer(this.outlineLoc.aNormal, 3, gl.FLOAT, false, 40, 12);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sub.ibo);
          gl.uniformMatrix4fv(this.outlineLoc.uModel, false, mat);
          gl.drawElements(gl.TRIANGLES, sub.indexCount, gl.UNSIGNED_SHORT, 0);
        };
        drawSubOutline(meshSet.body, rootMat);
        if (magDrop > 0.002) {
          Mat4.composeTRS(0, -magDrop * 0.24, 0, -magDrop * 0.25, 0, 0, 1, 1, 1, this.tmpMat);
          Mat4.multiply(rootMat, this.tmpMat, this.tmpMat2);
          drawSubOutline(meshSet.mag, this.tmpMat2);
        } else {
          drawSubOutline(meshSet.mag, rootMat);
        }
        if (boltSlide > 0.002) {
          Mat4.composeTRS(0, 0, boltSlide * 0.075, 0, 0, 0, 1, 1, 1, this.tmpMat);
          Mat4.multiply(rootMat, this.tmpMat, this.tmpMat2);
          drawSubOutline(meshSet.bolt, this.tmpMat2);
        } else {
          drawSubOutline(meshSet.bolt, rootMat);
        }
        gl.disableVertexAttribArray(this.outlineLoc.aPos);
        gl.disableVertexAttribArray(this.outlineLoc.aNormal);
        gl.cullFace(gl.BACK);
      } else {
        gl.disableVertexAttribArray(vloc.aPos);
        gl.disableVertexAttribArray(vloc.aNormal);
        gl.disableVertexAttribArray(vloc.aColor);
      }

      // Restore litProg cleanly
      gl.useProgram(this.litProg);
      this.bindLitAttributes(this.cubeVbo);
    }

    renderC4World(bomb) {
      const bx = bomb.x, by = bomb.y + 0.06, bz = bomb.z;
      Mat4.composeTRS(bx, by, bz, 0, 0.35, 0, 0.36, 0.11, 0.26, this.tmpMat);
      this.drawCube(this.tmpMat, COL_C4_BODY, 0.25, this.textures.white, false);
      Mat4.composeTRS(bx, by + 0.065, bz, 0, 0.35, 0, 0.18, 0.03, 0.15, this.tmpMat);
      this.drawCube(this.tmpMat, COL_BOOTS, 0.5, this.textures.white, false);
      Mat4.composeTRS(bx - 0.04, by + 0.085, bz, 0, 0.35, 0, 0.10, 0.02, 0.06, this.tmpMat);
      this.drawCube(this.tmpMat, COL_C4_LCD, 0, this.textures.white, true);
      if (bomb.planted && bomb.ledOn) {
        Mat4.composeTRS(bx + 0.06, by + 0.10, bz, 0, 0, 0, 0.08, 0.08, 0.08, this.tmpMat);
        this.drawCube(this.tmpMat, COL_C4_LED, 0, this.textures.white, true);
        // Subtle pulsing red halo so CT players can spot the planted C4 cleanly!
        this.cTemp[0] = 1.0; this.cTemp[1] = 0.18; this.cTemp[2] = 0.18; this.cTemp[3] = 0.35;
        Mat4.composeTRS(bx + 0.06, by + 0.12, bz, 0, 0.5, 0, 0.28, 0.28, 0.28, this.tmpMat);
        this.drawCube(this.tmpMat, this.cTemp, 0, this.textures.white, true);
      }
    }

    // Crisp Layered 3D Aim Training Targets (Bullseye + Cyan/White Contrast Rings!)
    renderAimTargets(targets) {
      for (let i = 0; i < targets.length; i++) {
        const tg = targets[i];
        if (!tg.alive) continue;
        const sc = Math.min(1.0, tg.popAnim || 1.0);
        const r = tg.radius * sc;
        const x = tg.x, y = tg.y, z = tg.z;

        // Ground pole stand for low/static targets
        if (tg.grounded) {
          const poleH = Math.max(0.1, y - r);
          Mat4.composeTRS(x, poleH * 0.5, z - 0.03, 0, 0, 0, 0.08, poleH, 0.08, this.tmpMat);
          this.drawCube(this.tmpMat, COL_TGT_POLE, 0.3, this.textures.white, false);
        }

        // Steel backing frame
        Mat4.composeTRS(x, y, z - 0.03, 0, 0, 0, r * 2.15, r * 2.15, 0.08, this.tmpMat);
        this.drawCube(this.tmpMat, COL_TGT_BACK, 0.35, this.textures.white, false);
        // Crisp white outer target plate
        Mat4.composeTRS(x, y, z, 0, 0, 0, r * 1.88, r * 1.88, 0.06, this.tmpMat);
        this.drawCube(this.tmpMat, COL_TGT_OUT, 0.12, this.textures.white, false);
        // High-visibility cyan inner ring
        Mat4.composeTRS(x, y, z + 0.02, 0, 0, 0, r * 1.24, r * 1.24, 0.05, this.tmpMat);
        this.drawCube(this.tmpMat, COL_TGT_MID, 0.2, this.textures.white, false);
        // Glowing crimson bullseye center (faces South +Z toward player at Z = -42.5!)
        const br = (tg.bullseyeRadius || r * 0.38) * sc;
        Mat4.composeTRS(x, y, z + 0.04, 0, 0, 0, br * 2.0, br * 2.0, 0.04, this.tmpMat);
        this.drawCube(this.tmpMat, COL_TGT_BULL, 0.0, this.textures.white, true);
      }
    }

    renderBot(bot, isEnemy) {
      const isCT = bot.team === 'CT';
      const flash = bot.hitFlash > 0 ? 0.35 : 0.0;
      const alpha = bot.alive ? 1.0 : Math.max(0, 1.0 - Math.max(0, bot.deadTimer - 1.0) / 1.2);

      const fallTilt = bot.alive ? 0 : Math.min(Math.PI * 0.48, bot.deadTimer * 4.8);
      const crouchDrop = (bot.alive && bot.crouching) ? -0.34 : 0;
      const runBob = (bot.alive && !bot.isAirborne && !bot.crouching) ? Math.abs(Math.sin(bot.walkCycle)) * 0.042 * bot.moveFactor : 0;
      const baseY = bot.y + (bot.alive ? runBob : -Math.sin(fallTilt) * 0.22);

      let strideL = 0, strideR = 0, legLift = 0;
      if (bot.alive) {
        if (bot.isAirborne) {
          strideL = 0.55; strideR = -0.35; legLift = 0.14;
        } else if (bot.crouching) {
          strideL = 0.55; strideR = 0.45; legLift = 0.0;
        } else {
          strideL = Math.sin(bot.walkCycle) * 0.54 * bot.moveFactor;
          strideR = -strideL;
        }
      }

      if (bot.alive) {
        Mat4.composeTRS(bot.x, bot.y + 0.02, bot.z, 0, 0, 0, 0.72, 0.015, 0.72, this.tmpMat);
        this.drawCube(this.tmpMat, COL_SHADOW, 0, this.textures.white, true);
      }

      const forwardLean = (bot.alive && !bot.crouching) ? (0.08 * bot.moveFactor) : (bot.crouching ? 0.14 : 0);
      Mat4.composeTRS(bot.x, baseY, bot.z, -fallTilt + forwardLean, -bot.yaw, 0, 1, 1, 1, this.botRootMat);

      const ty = crouchDrop;
      const flinchX = (bot.hitFlash > 0 ? 0.28 : 0) - (bot.shootKick || 0) * 0.45;
      const kick = bot.shootKick || 0;

      // Custom Uploaded 3D Character Models (CT = Desert Special Ops GLB, T = Terrorist GLB, Two-Handed CS2 Rifle Stance!)
      const charMesh = isCT ? this.ctMesh : this.enemyMesh;
      if (charMesh) {
        const parts = charMesh.parts;
        const palTex = charMesh.paletteTex;
        const tint = 1.0 + flash * 1.4;
        this.cTemp[0] = tint; this.cTemp[1] = tint; this.cTemp[2] = tint; this.cTemp[3] = alpha;
        const crouchLegY = bot.crouching ? -0.14 : 0;
        const isReloading = bot.reloadTimer > 0;

        // Two-handed rifle + arms rig: subtle run sway, shooting recoil kick, reload tilt, flash blind!
        let rigRx = kick * 0.22;
        let rigRy = Math.sin(bot.walkCycle) * 0.04 * bot.moveFactor;
        let rigRz = 0;
        let rigZOff = kick * 0.08;
        let rigYOff = Math.abs(Math.cos(bot.walkCycle)) * 0.015 * bot.moveFactor;
        if (bot.blindTimer > 0) {
          rigRx = -0.55; rigRz = 0.25;
        } else if (isReloading) {
          const rp = Math.sin((bot.reloadTimer / 1.75) * Math.PI);
          rigRx = 0.22 * rp; rigRy = -0.25 * rp; rigRz = 0.48 * rp; rigYOff -= 0.06 * rp;
        }
        const wp = parts.weaponRig;

        // Team-colored distance-scaled cel outline (T = deep crimson #8e2318, CT = deep teal #14524c) for crisp readability against sand walls!
        if (this.quality !== 'low' && this.outlineProg && alpha > 0.65) {
          const bDist = Math.hypot(bot.x - this.curCamPos.x, bot.z - this.curCamPos.z);
          const outW = bDist <= 6 ? 0.015 : Math.max(0.006, 0.015 * Math.sqrt(6 / bDist));
          const gl = this.gl;
          gl.disableVertexAttribArray(this.litLoc.aPos);
          gl.disableVertexAttribArray(this.litLoc.aNormal);
          gl.disableVertexAttribArray(this.litLoc.aUv);
          gl.disableVertexAttribArray(this.litLoc.aAo);
          gl.useProgram(this.outlineProg);
          gl.cullFace(gl.FRONT);
          gl.uniformMatrix4fv(this.outlineLoc.uViewProj, false, this.viewProjMat);
          gl.uniform1f(this.outlineLoc.uOutlineWidth, outW);
          if (isCT) gl.uniform4f(this.outlineLoc.uInkColor, 0.078, 0.322, 0.298, alpha);
          else gl.uniform4f(this.outlineLoc.uInkColor, 0.557, 0.137, 0.094, alpha);
          const drawCharOut = (part, lx, ly, lz, rx, ry, rz) => {
            if (!part || !part.count) return;
            Mat4.composeTRS(lx, ly, lz, rx, ry, rz, 1, 1, 1, this.tmpMat);
            Mat4.multiply(this.botRootMat, this.tmpMat, this.tmpMat2);
            gl.bindBuffer(gl.ARRAY_BUFFER, part.vbo);
            gl.enableVertexAttribArray(this.outlineLoc.aPos);
            gl.vertexAttribPointer(this.outlineLoc.aPos, 3, gl.FLOAT, false, 36, 0);
            gl.enableVertexAttribArray(this.outlineLoc.aNormal);
            gl.vertexAttribPointer(this.outlineLoc.aNormal, 3, gl.FLOAT, false, 36, 12);
            gl.uniformMatrix4fv(this.outlineLoc.uModel, false, this.tmpMat2);
            gl.drawArrays(gl.TRIANGLES, 0, part.count);
          };
          drawCharOut(parts.legL, parts.legL.pivot[0], parts.legL.pivot[1] + legLift + crouchLegY, parts.legL.pivot[2], strideL, 0, 0);
          drawCharOut(parts.legR, parts.legR.pivot[0], parts.legR.pivot[1] + legLift + crouchLegY, parts.legR.pivot[2], strideR, 0, 0);
          drawCharOut(parts.torso, 0, ty, 0, 0, 0, 0);
          drawCharOut(parts.head, parts.head.pivot[0], parts.head.pivot[1] + ty, parts.head.pivot[2], flinchX, 0, 0);
          drawCharOut(wp, wp.pivot[0], wp.pivot[1] + ty + rigYOff, wp.pivot[2] + rigZOff, rigRx, rigRy, rigRz);
          gl.disableVertexAttribArray(this.outlineLoc.aPos);
          gl.disableVertexAttribArray(this.outlineLoc.aNormal);
          gl.cullFace(gl.BACK);
          gl.useProgram(this.litProg);
          this.lastBoundTex = null;
          this.lastUnlit = -1;
        }

        this.drawEnemyMeshPart(parts.legL, parts.legL.pivot[0], parts.legL.pivot[1] + legLift + crouchLegY, parts.legL.pivot[2], strideL, 0, 0, this.cTemp, palTex);
        this.drawEnemyMeshPart(parts.legR, parts.legR.pivot[0], parts.legR.pivot[1] + legLift + crouchLegY, parts.legR.pivot[2], strideR, 0, 0, this.cTemp, palTex);
        this.drawEnemyMeshPart(parts.torso, 0, ty, 0, 0, 0, 0, this.cTemp, palTex);
        this.drawEnemyMeshPart(parts.head, parts.head.pivot[0], parts.head.pivot[1] + ty, parts.head.pivot[2], flinchX, 0, 0, this.cTemp, palTex);
        this.drawEnemyMeshPart(wp, wp.pivot[0], wp.pivot[1] + ty + rigYOff, wp.pivot[2] + rigZOff, rigRx, rigRy, rigRz, this.cTemp, palTex);

        // Render high-detail GLB weapon held directly inside the character's two-handed weaponRig!
        const fallbackGun = isCT ? ((this.gunMeshes && this.gunMeshes.m4a1s) || this.ak47Mesh) : this.ak47Mesh;
        const botGunMesh = (this.gunMeshes && this.gunMeshes[bot.weaponId]) || fallbackGun;
        if (botGunMesh) {
          Mat4.composeTRS(wp.pivot[0], wp.pivot[1] + ty + rigYOff, wp.pivot[2] + rigZOff, rigRx, rigRy, rigRz, 1, 1, 1, this.tmpMat);
          Mat4.multiply(this.botRootMat, this.tmpMat, this.tmpMat3);
          Mat4.composeTRS(0.15, -0.04, -0.41, 0, 0, 0, 1.04, 1.04, 1.04, this.tmpMat);
          Mat4.multiply(this.tmpMat3, this.tmpMat, this.tmpMat3);
          const botMagDrop = isReloading ? Math.sin((bot.reloadTimer / 1.75) * Math.PI) * 0.65 : 0;
          this.drawGLBGunModel(
            botGunMesh, this.tmpMat3, this.viewProjMat, this.curCamPos,
            SUN_DIR.x, SUN_DIR.y, SUN_DIR.z, 1.0, bot.muzzleFlash > 0 ? 0.6 : 0,
            this.cTemp, kick, botMagDrop
          );
          this.lastBoundTex = null;
          this.lastUnlit = -1;
        } else {
          this.bindLitAttributes(this.cubeVbo);
        }

        if (bot.hasBomb) {
          const ledBlink = ((performance.now() % 700) < 300);
          this.drawBotPart(0, 1.22 + ty, 0.22, 0, 0, 0, 0.30, 0.24, 0.13, COL_C4_BODY, 0.22);
          this.drawBotPart(0, 1.28 + ty, 0.29, 0, 0, 0, 0.07, 0.07, 0.04, ledBlink ? COL_C4_LED : COL_BOOTS, 0.8);
        }
        if (bot.muzzleFlash > 0) {
          this.drawBotPart(0.15, 1.24 + ty + kick * 0.04, -0.98 + rigZOff, 0, 0, bot.walkCycle * 3, 0.22, 0.22, 0.28, COL_MUZZLE, 0);
        }
        return;
      }

      // Sharp, unmistakable CS2 CT (Navy + Steel Blue + Cyan Visor) vs T (Desert Tan + Dark Rig + Red-Amber Scarf)
      this.cUniform[0] = (isCT ? 0.16 : 0.64) + flash; this.cUniform[1] = (isCT ? 0.28 : 0.50) + flash; this.cUniform[2] = isCT ? 0.48 : 0.32; this.cUniform[3] = alpha;
      this.cVest[0]    = (isCT ? 0.11 : 0.24) + flash; this.cVest[1]    = (isCT ? 0.16 : 0.19) + flash; this.cVest[2]    = isCT ? 0.25 : 0.15; this.cVest[3]    = alpha;
      this.cPants[0]   = isCT ? 0.13 : 0.26;           this.cPants[1]   = isCT ? 0.20 : 0.24;           this.cPants[2]   = isCT ? 0.33 : 0.21; this.cPants[3]   = alpha;
      this.cSkin[0]    = 0.84 + flash * 0.4;           this.cSkin[1]    = 0.68;                         this.cSkin[2]    = 0.56;               this.cSkin[3]    = alpha;
      this.cHelmet[0]  = isCT ? 0.13 : 0.18;           this.cHelmet[1]  = isCT ? 0.22 : 0.15;           this.cHelmet[2]  = isCT ? 0.34 : 0.13; this.cHelmet[3]  = alpha;
      this.cVisor[0]   = isCT ? 0.22 : 0.94;           this.cVisor[1]   = isCT ? 0.72 : 0.48;           this.cVisor[2]   = isCT ? 1.00 : 0.14; this.cVisor[3]   = alpha;

      // Legs + Tactical Knee Pads + Boots
      const legH = bot.crouching ? 0.52 : 0.76;
      const legY = (bot.crouching ? 0.28 : 0.40) + legLift;
      this.drawBotPart(-0.14, legY, 0, strideL, 0, 0, 0.18, legH, 0.20, this.cPants, 0.06);
      this.drawBotPart( 0.14, legY, 0, strideR, 0, 0, 0.18, legH, 0.20, this.cPants, 0.06);
      this.drawBotPart(-0.14, legY + 0.02, -0.10, strideL, 0, 0, 0.15, 0.14, 0.05, COL_KNEEPAD, 0.25);
      this.drawBotPart( 0.14, legY + 0.02, -0.10, strideR, 0, 0, 0.15, 0.14, 0.05, COL_KNEEPAD, 0.25);
      this.drawBotPart(-0.14, 0.07 + legLift, -0.04, 0, 0, 0, 0.19, 0.14, 0.27, COL_BOOTS, 0.16);
      this.drawBotPart( 0.14, 0.07 + legLift, -0.04, 0, 0, 0, 0.19, 0.14, 0.27, COL_BOOTS, 0.16);

      // Pelvis / Belt + Upper Torso + Kevlar Plate Carrier + Shoulder Pads
      this.drawBotPart(0, 0.88 + ty, 0, 0, 0, 0, 0.44, 0.24, 0.26, this.cUniform, 0.06);
      this.drawBotPart(0, 1.22 + ty, 0, 0, 0, 0, 0.50, 0.48, 0.30, this.cUniform, 0.08);
      this.drawBotPart(0, 1.23 + ty, 0, 0, 0, 0, 0.54, 0.40, 0.34, this.cVest, 0.18);
      this.drawBotPart(0, 1.07 + ty, -0.18, 0, 0, 0, 0.38, 0.14, 0.07, COL_POUCH, 0.12);

      // Distinct CT Tactical Backpack & Shoulder Pads vs T Chest Scarf & C4 Carrier Pack!
      if (isCT) {
        this.drawBotPart(-0.30, 1.40 + ty, 0, 0, 0, 0.15, 0.16, 0.14, 0.22, COL_CT_PACK, 0.22);
        this.drawBotPart( 0.30, 1.40 + ty, 0, 0, 0, -0.15, 0.16, 0.14, 0.22, COL_CT_PACK, 0.22);
        this.drawBotPart(0, 1.24 + ty, 0.22, 0, 0, 0, 0.34, 0.40, 0.16, COL_CT_PACK, 0.16);
        this.drawBotPart(0, 1.38 + ty, 0.30, 0, 0, 0, 0.24, 0.06, 0.03, COL_CT_TRIM, 0.45);
      } else {
        this.drawBotPart(0, 1.47 + ty, -0.02, 0, 0, 0, 0.32, 0.10, 0.30, COL_T_BAND, 0.12);
        if (bot.hasBomb) {
          const ledBlink = ((performance.now() % 700) < 300);
          this.drawBotPart(0, 1.22 + ty, 0.22, 0, 0, 0, 0.30, 0.24, 0.13, COL_C4_BODY, 0.22);
          this.drawBotPart(0, 1.28 + ty, 0.29, 0, 0, 0, 0.07, 0.07, 0.04, ledBlink ? COL_C4_LED : COL_BOOTS, 0.8);
        }
      }

      // Head, Ballistic Helmet (CT) / Balaclava+Bandana (T) & Team Visor
      this.drawBotPart(0, 1.62 + ty, 0, flinchX, 0, 0, 0.26, 0.27, 0.26, this.cSkin, 0.08);
      this.drawBotPart(0, 1.71 + ty, 0.01, flinchX, 0, 0, isCT ? 0.32 : 0.29, isCT ? 0.19 : 0.16, isCT ? 0.32 : 0.29, this.cHelmet, 0.32);
      this.drawBotPart(0, 1.64 + ty, -0.14, flinchX, 0, 0, 0.25, 0.08, 0.05, bot.blindTimer > 0 ? COL_BLIND_FX : this.cVisor, 0.68);

      // Articulated Arms & Rifle: Blinded / Reloading / Planting / Shooting Recoil!
      const isReloading = bot.reloadTimer > 0;
      if (bot.blindTimer > 0) {
        this.drawBotPart(-0.22, 1.50 + ty, -0.18, -2.1, -0.3, 0, 0.15, 0.44, 0.15, this.cUniform, 0.06);
        this.drawBotPart( 0.22, 1.50 + ty, -0.18, -2.1,  0.3, 0, 0.15, 0.44, 0.15, this.cUniform, 0.06);
      } else if (isReloading) {
        const rp = Math.sin((bot.reloadTimer / 1.75) * Math.PI);
        // Reload stance: tilt rifle sideways and lower left hand to swap magazine!
        this.drawBotPart(-0.24, 1.14 + ty - rp * 0.16, -0.18, -0.4 + rp * 0.5, -0.45, 0, 0.15, 0.44, 0.15, this.cUniform, 0.06);
        this.drawBotPart( 0.26, 1.24 + ty, -0.16, -0.9, 0.25, 0.4, 0.15, 0.44, 0.15, this.cUniform, 0.06);
        this.drawBotPart(0.10, 1.22 + ty, -0.36, 0.25, -0.35, 0.65, 0.07, 0.10, 0.68, COL_BOT_GUN, 0.45);
        this.drawBotPart(0.06, 1.08 + ty - rp * 0.18, -0.38, 0.2, -0.35, 0.65, 0.05, 0.16, 0.08, COL_BOT_MAG, 0.2);
      } else {
        this.drawBotPart(-0.30, 1.26 + ty, -0.14 + kick * 0.08, -0.7 + kick * 0.35, -0.25, 0, 0.15, 0.44, 0.15, this.cUniform, 0.06);
        this.drawBotPart( 0.28, 1.24 + ty, -0.18 + kick * 0.10, -1.1 + kick * 0.45,  0.15, 0, 0.15, 0.44, 0.15, this.cUniform, 0.06);
        this.drawBotPart(0.14, 1.24 + ty + kick * 0.03, -0.42 + kick * 0.12, kick * 0.32, 0, 0, 0.07, 0.10, 0.68, COL_BOT_GUN, 0.45);
        this.drawBotPart(0.14, 1.15 + ty + kick * 0.02, -0.44 + kick * 0.12, 0.2 + kick * 0.32, 0, 0, 0.05, 0.16, 0.08, COL_BOT_MAG, 0.2);
      }

      if (bot.muzzleFlash > 0) {
        this.drawBotPart(0.14, 1.26 + ty, -0.82, 0, 0, bot.walkCycle * 3, 0.20, 0.20, 0.26, COL_MUZZLE, 0);
      }
    }

    renderGrenadesAndSmokes(grenades, smokes) {
      // Flying Grenades (3D GLB models for HE / Flashbang / Smoke!)
      if (grenades && grenades.length > 0) {
        for (let i = 0; i < grenades.length; i++) {
          const g = grenades[i];
          const gKey = g.type === 'he' ? 'hegrenade' : (g.type === 'flash' ? 'flashbang' : 'smokegrenade');
          const gMesh = this.gunMeshes && this.gunMeshes[gKey];
          if (gMesh) {
            Mat4.composeTRS(g.x, g.y, g.z, g.spin, g.spin * 0.7, g.spin * 0.4, 1.45, 1.45, 1.45, this.tmpMat);
            this.drawGLBGunModel(
              gMesh, this.tmpMat, this.viewProjMat, this.curCamPos,
              SUN_DIR.x, SUN_DIR.y, SUN_DIR.z, 1.0, 0.0, this.cWhite, 0, 0
            );
            this.lastBoundTex = null;
            this.lastUnlit = -1;
          } else {
            const col = g.type === 'he' ? COL_NADE_HE : (g.type === 'flash' ? COL_NADE_FL : COL_NADE_SM);
            Mat4.composeTRS(g.x, g.y, g.z, g.spin, g.spin * 0.7, 0, 0.11, 0.17, 0.11, this.tmpMat);
            this.drawCube(this.tmpMat, col, 0.45, this.textures.white, false);
          }
        }
      }

      // CS2 Wide Volumetric Smoke Clouds (multi-lobed billowing 3D puffs!)
      if (smokes && smokes.length > 0) {
        const lobeCount = this.quality === 'low' ? 8 : SMOKE_LOBES.length;
        const now = performance.now() * 0.0005;
        for (let i = 0; i < smokes.length; i++) {
          const sm = smokes[i];
          const fadeIn = Math.min(1, sm.age / 0.75);
          const fadeOut = Math.min(1, sm.life / 2.6);
          const grow = 0.25 + 0.75 * fadeIn;
          const alpha = 0.93 * fadeIn * fadeOut;
          for (let j = 0; j < lobeCount; j++) {
            const lb = SMOKE_LOBES[j];
            const wob = Math.sin(now + i * 2.1 + j * 1.3) * 0.18;
            const s = sm.radius * 0.62 * lb[3] * grow;
            const shade = 0.78 + (j % 3) * 0.05;
            this.cTemp[0] = shade; this.cTemp[1] = shade + 0.01; this.cTemp[2] = shade + 0.02; this.cTemp[3] = alpha;
            Mat4.composeTRS(
              sm.x + lb[0] * grow + wob,
              sm.y + lb[1] * grow,
              sm.z + lb[2] * grow - wob,
              wob * 0.5, j * 0.7 + now * 0.25, wob * 0.4,
              s, s * 0.90, s,
              this.tmpMat
            );
            this.drawCube(this.tmpMat, this.cTemp, 0, this.textures.white, false);
          }
        }
      }
    }

    renderVFX() {
      // High-Speed Travelling CS2 Bullet Tracer Streaks!
      for (let i = 0; i < this.tracers.length; i++) {
        const tr = this.tracers[i];
        const head = Math.min(tr.dist, tr.travelled);
        const tail = Math.max(0.4, tr.travelled - tr.streakLen);
        const segLen = head - tail;
        if (segLen < 0.08) continue;
        const mid = (head + tail) * 0.5;
        const mx = tr.sx + tr.dx * mid;
        const my = tr.sy + tr.dy * mid;
        const mz = tr.sz + tr.dz * mid;
        const fade = Math.min(1, segLen / tr.streakLen);
        this.cTemp[0] = tr.r; this.cTemp[1] = tr.g; this.cTemp[2] = tr.b;
        this.cTemp[3] = tr.a * fade;
        Mat4.composeTRS(mx, my, mz, tr.pitch, -tr.yaw, 0, tr.thick, tr.thick, segLen, this.tmpMat);
        this.drawCube(this.tmpMat, this.cTemp, 0, this.textures.white, true);
      }

      // Explosion Shockwaves / Flash Orbs (expanded wide HE blast & intense Flash!)
      for (let i = 0; i < this.explosions.length; i++) {
        const ex = this.explosions[i];
        const prog = 1.0 - ex.life / ex.maxLife;
        if (ex.type === 'he') {
          const rad = 1.4 + prog * 9.2;
          this.cTemp[0] = 1.0; this.cTemp[1] = 0.64 - prog * 0.38; this.cTemp[2] = 0.12;
          this.cTemp[3] = (1.0 - prog) * 0.80;
          Mat4.composeTRS(ex.x, ex.y, ex.z, prog * 2, prog * 3, 0, rad, rad * 0.85, rad, this.tmpMat);
          this.drawCube(this.tmpMat, this.cTemp, 0, this.textures.white, true);
        } else {
          const rad = 1.0 + prog * 4.2;
          this.cTemp[0] = 1.0; this.cTemp[1] = 1.0; this.cTemp[2] = 0.98;
          this.cTemp[3] = (1.0 - prog) * 0.96;
          Mat4.composeTRS(ex.x, ex.y, ex.z, 0, prog * 4, 0, rad, rad, rad, this.tmpMat);
          this.drawCube(this.tmpMat, this.cTemp, 0, this.textures.white, true);
        }
      }

      // Particles
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        this.cTemp[0] = p.r; this.cTemp[1] = p.g; this.cTemp[2] = p.b;
        this.cTemp[3] = Math.min(1, p.life / p.maxLife) * p.a;
        Mat4.composeTRS(p.x, p.y, p.z, p.life * 8, p.life * 6, 0, p.size, p.size, p.size, this.tmpMat);
        this.drawCube(this.tmpMat, this.cTemp, 0, this.textures.white, true);
      }

      // Brass Shells
      for (let i = 0; i < this.shells.length; i++) {
        const s = this.shells[i];
        Mat4.composeTRS(s.x, s.y, s.z, s.rx, s.ry, 0, 0.012, 0.012, 0.036, this.tmpMat);
        this.drawCube(this.tmpMat, COL_SHELL, 0.75, this.textures.white, false);
      }
    }

    renderViewmodel(vm, muzzleFlash) {
      const gl = this.gl;
      const loc = this.litLoc;

      gl.clear(gl.DEPTH_BUFFER_BIT);
      Mat4.perspective(60 * global.Math3D.DEG2RAD, this.aspect, 0.02, 10.0, this.vmProjMat);

      gl.useProgram(this.litProg);
      gl.uniformMatrix4fv(loc.uViewProj, false, this.vmProjMat);
      gl.uniform3f(loc.uCamPos, 0, 0, 0);
      gl.uniform3f(loc.uSunDir, 0.35, 0.80, 0.48);
      gl.uniform1f(loc.uFogFactor, 0.0);
      gl.uniform1f(loc.uMuzzleFlash, muzzleFlash || 0.0);
      gl.uniform1f(loc.uUseShadow, 0.0);

      this.bindLitAttributes(this.cubeVbo);

      const baseX = 0.21 + vm.swayX + vm.bobX;
      const baseY = -0.195 + vm.swayY + vm.bobY - vm.drawOffset * 0.28 - vm.reloadDip * 0.22;
      const baseZ = -0.45 + vm.kickZ;
      const rotX = vm.kickPitch + vm.inspectPitch - vm.drawOffset * 0.45 - vm.reloadDip * 0.35;
      const rotY = vm.swayYaw + vm.inspectYaw;
      const rotZ = vm.reloadRoll + vm.inspectRoll + vm.swayRoll;

      Mat4.composeTRS(baseX, baseY, baseZ, rotX, rotY, rotZ, 1, 1, 1, this.vmRootMat);

      const { parts, count } = global.Weapons.fillViewmodelParts(vm.weaponId, vm);
      for (let i = 0; i < count; i++) {
        const part = parts[i];
        Mat4.composeTRS(part.x, part.y, part.z, part.rx, part.ry, part.rz, part.sx, part.sy, part.sz, this.tmpMat);
        Mat4.multiply(this.vmRootMat, this.tmpMat, this.tmpMat2);
        this.drawCube(this.tmpMat2, part.color, part.spec, this.textures.white, part.unlit);
      }

      // Render high-detail GLB weapon model for all 7 firearms + Karambit knife!
      const gunMesh = this.gunMeshes && this.gunMeshes[vm.weaponId];
      if (gunMesh) {
        if (vm.weaponId === 'knife') {
          const sw = Math.sin((vm.slashSwing || 0) * Math.PI);
          const drawSpin = (vm.drawOffset || 0) * Math.PI * 2.0;
          // Compact CS2 Karambit reverse-grip horizontal pose: pushed slightly forward so full hand & forearm show clearly
          const kx =  0.045 - sw * 0.24;
          const ky =  0.008 + sw * 0.03;
          const kz = -0.11 - sw * 0.14;
          const krx = -0.10 - sw * 0.45;
          const kry = -1.28 + sw * 1.35;
          const krz = Math.PI + 0.16 + sw * 0.45 + drawSpin;
          Mat4.composeTRS(kx, ky, kz, krx, kry, krz, 1.35, 1.35, 1.35, this.tmpMat);
          Mat4.multiply(this.vmRootMat, this.tmpMat, this.tmpMat3);
        } else if (vm.weaponId === 'hegrenade' || vm.weaponId === 'flashbang' || vm.weaponId === 'smokegrenade') {
          const sw = Math.sin((vm.slashSwing || 0) * Math.PI);
          const gx = -0.01;
          const gy =  0.01 + sw * 0.06;
          const gz = -0.08 + sw * 0.16;
          // HELD-FIX viewmodel angles: pitch +12 deg (0.21 rad) tilting fuze slightly toward camera, yaw -28 deg (-0.49 rad) showing pull ring
          Mat4.composeTRS(gx, gy, gz, 0.21, -0.49, 0.0, 1.18, 1.18, 1.18, this.tmpMat);
          Mat4.multiply(this.vmRootMat, this.tmpMat, this.tmpMat3);
        } else {
          const isPistol = vm.weaponId === 'deagle' || vm.weaponId === 'usps';
          const isMP9 = vm.weaponId === 'mp9';
          const isAWP = vm.weaponId === 'awp';
          const gx = 0.0;
          const gy = isPistol ? -0.012 : (isMP9 ? -0.016 : -0.022);
          const gz = isPistol ? -0.06 : (isMP9 ? 0.02 : (isAWP ? 0.04 : 0.0));
          const gScale = isPistol ? 1.08 : (isMP9 ? 1.08 : (isAWP ? 1.06 : 1.15));
          Mat4.composeTRS(gx, gy, gz, 0, 0, 0, gScale, gScale, gScale, this.tmpMat);
          Mat4.multiply(this.vmRootMat, this.tmpMat, this.tmpMat3);
        }
        this.drawGLBGunModel(
          gunMesh, this.tmpMat3, this.vmProjMat, { x: 0, y: 0, z: 0 },
          0.35, 0.80, 0.48, 0.0, muzzleFlash || 0.0,
          this.cWhite, vm.boltSlide || 0, vm.magDrop || 0
        );
        this.lastBoundTex = null;
        this.lastUnlit = -1;
      }

      if (muzzleFlash > 0.05 && vm.muzzleTip) {
        gl.uniform1f(loc.uMuzzleFlash, 0);
        const s = 0.068 + muzzleFlash * 0.105;
        const spin = performance.now() * 0.045;
        // Outer golden-amber cross burst
        for (let i = 0; i < 2; i++) {
          Mat4.composeTRS(
            vm.muzzleTip[0], vm.muzzleTip[1], vm.muzzleTip[2],
            0, 0, spin + i * 0.78,
            s * (i === 0 ? 1.6 : 0.62), s * (i === 0 ? 0.52 : 1.6), 0.02,
            this.tmpMat
          );
          Mat4.multiply(this.vmRootMat, this.tmpMat, this.tmpMat2);
          this.drawCube(this.tmpMat2, COL_MUZZLE, 0, this.textures.white, true);
        }
        // Bright white-hot inner muzzle core!
        this.cTemp[0] = 1.0; this.cTemp[1] = 0.98; this.cTemp[2] = 0.88; this.cTemp[3] = Math.min(1, muzzleFlash * 1.15);
        Mat4.composeTRS(vm.muzzleTip[0], vm.muzzleTip[1], vm.muzzleTip[2] - 0.01, 0, 0, spin, s * 0.58, s * 0.58, 0.03, this.tmpMat);
        Mat4.multiply(this.vmRootMat, this.tmpMat, this.tmpMat2);
        this.drawCube(this.tmpMat2, this.cTemp, 0, this.textures.white, true);
      }
    }
  }

  global.Renderer3D = Renderer3D;
})(window);
