/* =========================================================
   STRIKE 2 — CÁT VÀNG (120m x 120m Desert Oasis Tactical Map)
   - Diagonal Layout: Site A (NE Sân Ốc Đảo) vs Site B (SW Chợ Vòm)
   - CT Spawn (NW Tháp Cát Vàng) vs T Spawn (SE Cổng Đông-Nam)
   - Central Ngã Tư Crossroads + Fountain + 4 Archways (no tunnel!)
   - Mid Kênh Cạn (Canal + 2 Walkable Bridges) & Elevated Short A Catwalk
   - 1:1 Synced Spatial Grid Colliders, A-02 Wallbang Crates & 28-Node BFS NavGraph
   ========================================================= */
(function (global) {
  'use strict';

  const { rayAABB, raySphere } = global.Math3D;

  function box(minX, minY, minZ, maxX, maxY, maxZ, tex, opts) {
    const o = opts || {};
    return {
      id: 0,
      minX, minY, minZ, maxX, maxY, maxZ,
      tex: tex || 'sandstone',
      material: o.material || (tex === 'crate' ? 'wood' : (tex === 'metalDoor' ? 'metal' : (tex === 'sprayTarget' ? 'target' : 'stone'))),
      color: o.color || [1, 1, 1, 1],
      uvScale: o.uvScale || 0.30,
      stretchUV: !!o.stretchUV,
      groundAO: o.groundAO !== false,
      spec: o.spec !== undefined ? o.spec : 0.08,
      radar: o.radar !== false
    };
  }

  function crateAt(boxes, cx, baseY, cz, w, h, d) {
    const hw = w * 0.5, hd = (d || w) * 0.5;
    boxes.push(box(cx - hw, baseY, cz - hd, cx + hw, baseY + h, cz + hd, 'crate', { stretchUV: true, material: 'wood' }));
  }

  function archZ(boxes, cx, cz, width, height, depth) {
    const hw = width * 0.5, hd = depth * 0.5;
    boxes.push(box(cx - hw - 1.2, 0, cz - hd, cx - hw, height, cz + hd, 'brick', { uvScale: 0.35 }));
    boxes.push(box(cx + hw, 0, cz - hd, cx + hw + 1.2, height, cz + hd, 'brick', { uvScale: 0.35 }));
    boxes.push(box(cx - hw - 1.3, height, cz - hd - 0.1, cx + hw + 1.3, height + 1.0, cz + hd + 0.1, 'brick', { uvScale: 0.35, groundAO: false, radar: false }));
  }

  function archX(boxes, cx, cz, width, height, depth) {
    const hw = width * 0.5, hd = depth * 0.5;
    boxes.push(box(cx - hd, 0, cz - hw - 1.2, cx + hd, height, cz - hw, 'brick', { uvScale: 0.35 }));
    boxes.push(box(cx - hd, 0, cz + hw, cx + hd, height, cz + hw + 1.2, 'brick', { uvScale: 0.35 }));
    boxes.push(box(cx - hd - 0.1, height, cz - hw - 1.3, cx + hd + 0.1, height + 1.0, cz + hw + 1.3, 'brick', { uvScale: 0.35, groundAO: false, radar: false }));
  }

  function stallAt(boxes, minX, minZ, maxX, maxZ, isTeal) {
    boxes.push(box(minX, 0, minZ, maxX, 1.2, maxZ, 'crate', { stretchUV: true, material: 'wood' }));
    const awTex = isTeal ? 'awningTeal' : 'awningRed';
    boxes.push(box(minX - 0.35, 2.65, minZ - 0.35, maxX + 0.35, 2.90, maxZ + 0.35, awTex, { stretchUV: true, groundAO: false, radar: false }));
    boxes.push(box(minX, 0, minZ, minX + 0.16, 2.65, minZ + 0.16, 'crate', { material: 'wood', radar: false }));
    boxes.push(box(maxX - 0.16, 0, maxZ - 0.16, maxX, 2.65, maxZ, 'crate', { material: 'wood', radar: false }));
  }

  function palmAt(boxes, cx, cz) {
    boxes.push(box(cx - 0.32, 0, cz - 0.32, cx + 0.32, 5.8, cz + 0.32, 'crate', { material: 'wood' }));
    boxes.push(box(cx - 2.3, 5.8, cz - 2.3, cx + 2.3, 7.6, cz + 2.3, 'palmLeaf', { uvScale: 0.4, groundAO: false, radar: false }));
  }

  function createDustArena() {
    const boxes = [];
    // Cát Vàng 120m x 120m (Playable area X in [-57.5, 57.5], Z in [-57.5, 57.5])
    const W = 57.5, L = 57.5, WALL_H = 9.5;

    // 1. Desert Sand Courtyard Floor
    boxes.push(box(-62, -0.5, -62, 62, 0, 62, 'ground', { uvScale: 0.22, groundAO: false, radar: false }));

    // 2. Perimeter Fortress Walls (1:1 synced colliders)
    boxes.push(box(-60.5, 0, -60.5, -57.5, WALL_H, 60.5, 'sandstone'));
    boxes.push(box( 57.5, 0, -60.5,  60.5, WALL_H, 60.5, 'sandstone'));
    boxes.push(box(-57.5, 0, -60.5,  57.5, WALL_H, -57.5, 'sandstone'));
    boxes.push(box(-57.5, 0,  57.5,  57.5, WALL_H,  60.5, 'sandstone'));

    // Road strips (subtle stone walkways)
    boxes.push(box(-5.0,  0, -46.0,  5.0,  0.03, 46.0, 'concrete', { uvScale: 0.25, groundAO: false, radar: false }));
    boxes.push(box(-50.0, 0, -5.0,   50.0, 0.03,  5.0, 'concrete', { uvScale: 0.25, groundAO: false, radar: false }));
    boxes.push(box(-43.0, 0, -48.5,  37.0, 0.03, -39.5, 'concrete', { uvScale: 0.25, groundAO: false, radar: false }));
    boxes.push(box(-37.0, 0,  39.5,  43.0, 0.03,  48.5, 'concrete', { uvScale: 0.25, groundAO: false, radar: false }));
    boxes.push(box(-52.0, 0, -44.0, -44.0, 0.03,  32.0, 'concrete', { uvScale: 0.25, groundAO: false, radar: false }));
    boxes.push(box( 44.0, 0, -32.0,  52.0, 0.03,  44.0, 'concrete', { uvScale: 0.25, groundAO: false, radar: false }));

    // 3. Site A (NE — Sân Ốc Đảo) & Site B (SW — Chợ Vòm) Painted Floor Stencils
    boxes.push(box(38.0, 0.01, -46.0, 45.0, 0.04, -39.0, 'siteA', { stretchUV: true, groundAO: false, radar: false }));
    boxes.push(box(-45.0, 0.01, 39.0, -38.0, 0.04, 46.0, 'siteB', { stretchUV: true, groundAO: false, radar: false }));

    // 4. Mid — Kênh Cạn (Oasis Canal X=[20, 28], Z=[-22, 38]) + 2 Walkable Stone Bridges
    boxes.push(box(20.2, 0.01, -22.0, 27.8, 0.05, 38.0, 'canalWater', { uvScale: 0.35, groundAO: false, radar: true }));
    boxes.push(box(19.2, 0, -22.0, 20.2, 0.26, 38.0, 'concrete', { uvScale: 0.4 }));
    boxes.push(box(27.8, 0, -22.0, 28.8, 0.26, 38.0, 'concrete', { uvScale: 0.4 }));
    // Bridge 0 (Ngã Tư East -> Long A) with smooth 0.30m step-ups
    boxes.push(box(15.5, 0, -3.2, 32.5, 0.60, 3.2, 'concrete', { uvScale: 0.35 }));
    boxes.push(box(14.0, 0, -3.2, 15.5, 0.30, 3.2, 'concrete', { uvScale: 0.35, radar: false }));
    boxes.push(box(32.5, 0, -3.2, 34.0, 0.30, 3.2, 'concrete', { uvScale: 0.35, radar: false }));
    boxes.push(box(16.0, 0.60, -3.15, 32.0, 1.38, -2.75, 'crate', { material: 'wood', radar: false }));
    boxes.push(box(16.0, 0.60,  2.75, 32.0, 1.38,  3.15, 'crate', { material: 'wood', radar: false }));
    // Bridge 1 (Ngõ sau chợ -> Long A)
    boxes.push(box(15.5, 0, 28.8, 32.5, 0.60, 35.2, 'concrete', { uvScale: 0.35 }));
    boxes.push(box(14.0, 0, 28.8, 15.5, 0.30, 35.2, 'concrete', { uvScale: 0.35, radar: false }));
    boxes.push(box(32.5, 0, 28.8, 34.0, 0.30, 35.2, 'concrete', { uvScale: 0.35, radar: false }));
    boxes.push(box(16.0, 0.60, 28.85, 32.0, 1.38, 29.25, 'crate', { material: 'wood', radar: false }));
    boxes.push(box(16.0, 0.60, 34.75, 32.0, 1.38, 35.15, 'crate', { material: 'wood', radar: false }));

    // 5. Ngã Tư — Chợ Giữa (Central Fountain & 4 Corner Buildings)
    boxes.push(box(-3.3, 0, -3.3, 3.3, 1.05, 3.3, 'concrete', { uvScale: 0.4 }));
    boxes.push(box(-2.6, 1.05, -2.6, 2.6, 1.15, 2.6, 'canalWater', { uvScale: 0.4, groundAO: false, radar: false }));
    boxes.push(box(-0.6, 1.05, -0.6, 0.6, 2.55, 0.6, 'brick', { uvScale: 0.5, radar: false }));
    boxes.push(box(-1.4, 2.40, -1.4, 1.4, 2.75, 1.4, 'concrete', { uvScale: 0.4, groundAO: false, radar: false }));

    // 4 Corner Houses around Ngã Tư
    boxes.push(box(  6.0, 0, -18.0,  18.0, 8.0,  -6.0, 'sandstone'));
    boxes.push(box( -18.0, 0, -18.0,  -6.0, 7.0,  -6.0, 'brick'));
    boxes.push(box( -18.0, 0,   6.0,  -6.0, 8.0,  18.0, 'brick'));
    boxes.push(box(  6.0, 0,   6.0,  18.0, 7.0,  18.0, 'sandstone'));

    // 4 Ngã Tư Branch Archways
    archZ(boxes, 0, -17.0, 8.8, 6.0, 1.2);
    archZ(boxes, 0,  17.0, 8.8, 6.0, 1.2);
    archX(boxes, -17.0, 0, 8.8, 6.0, 1.2);
    archX(boxes,  15.0, 0, 8.8, 6.0, 1.2);

    // 6. Outer City Blocks (NW / NE / East / SE / SW / Site A & Site B Structures)
    boxes.push(box(-38.0, 0, -37.0, -18.0, 9.0, -19.0, 'sandstone')); // b_nw_1
    boxes.push(box(-36.0, 0, -16.0, -20.0, 6.0,  -6.0, 'brick'));     // b_nw_2
    boxes.push(box(-17.0, 0, -36.0,  -7.0, 7.0, -20.0, 'brick'));     // b_nw_3
    boxes.push(box(  6.0, 0, -38.0,  16.0, 7.0, -28.0, 'sandstone')); // b_ne_1
    boxes.push(box( 32.0, 0, -26.0,  44.0, 8.0, -10.0, 'sandstone')); // b_east_1
    boxes.push(box( 32.0, 0,   5.0,  44.0, 7.0,  23.0, 'brick'));     // b_east_2
    boxes.push(box(  6.0, 0,  19.0,  18.0, 7.0,  29.0, 'brick'));     // b_se_1
    boxes.push(box(-29.0, 0,  16.0, -15.0, 8.0,  28.0, 'sandstone')); // b_sw_1
    boxes.push(box(-38.0, 0,   6.0, -22.0, 6.0,  14.0, 'brick'));     // b_sw_2
    boxes.push(box(-17.0, 0,  20.0,  -7.0, 7.0,  36.0, 'sandstone')); // b_sw_3
    boxes.push(box( 45.5, 0, -54.5,  54.5, 6.0, -45.5, 'brick'));     // b_a_pavilion
    boxes.push(box( 30.0, 0, -53.5,  38.0, 5.0, -46.5, 'sandstone')); // b_a_block
    boxes.push(box(-54.5, 0,  45.5, -45.5, 8.0,  54.5, 'brick'));     // b_b_warehouse
    boxes.push(box(-38.0, 0,  46.5, -30.0, 5.0,  53.5, 'sandstone')); // b_b_block

    // 7. Short A — Elevated Catwalk Bridge (Walkable from Ngã Tư North -> across Canal -> Site A!)
    // Smooth 7-step staircase from X=1.5..4.5, Z=-18.5..-16.5 climbing North to Y=3.08
    for (let s = 0; s < 7; s++) {
      const sy = (s + 1) * 0.44;
      const sz0 = -24.8 + (6 - s) * 1.1;
      boxes.push(box(1.5, 0, sz0, 4.5, sy, sz0 + 1.15, 'concrete', { uvScale: 0.4, radar: false }));
    }
    // Upper Catwalk Corner + Bridge across Mid Canal (walk cleanly underneath!)
    boxes.push(box(1.5, 2.75, -31.0, 5.0, 3.10, -24.8, 'concrete', { uvScale: 0.38 }));
    boxes.push(box(5.0, 2.75, -31.0, 29.5, 3.10, -27.2, 'concrete', { uvScale: 0.38 }));
    boxes.push(box(13.5, 0, -29.8, 14.5, 2.75, -28.4, 'brick', { radar: false }));
    boxes.push(box(23.5, 0, -29.8, 24.5, 2.75, -28.4, 'brick', { radar: false }));
    // Smooth 7-step descent into Site A (X=29.5..36.5)
    for (let s = 0; s < 7; s++) {
      const sy = (7 - s) * 0.44 - 0.12;
      const sx0 = 29.5 + s * 1.0;
      boxes.push(box(sx0, 0, -31.0, sx0 + 1.05, sy, -27.2, 'concrete', { uvScale: 0.4, radar: false }));
    }

    // 8. Choke Archways (Long A, Ngõ Bazaar, Phố Bắc, Đại lộ Nam)
    archZ(boxes,  48.0,  20.0, 6.8, 6.0, 1.2);
    archZ(boxes,  48.0, -14.0, 6.8, 6.0, 1.2);
    archZ(boxes, -48.0, -20.0, 6.8, 6.0, 1.2);
    archZ(boxes, -48.0,  18.0, 6.8, 6.0, 1.2);
    archX(boxes, -16.0, -44.0, 7.8, 6.0, 1.2);
    archX(boxes,  16.0,  44.0, 7.8, 6.0, 1.2);

    // 9. Tháp Cát Vàng Landmark (CT Spawn NW Corner — 29.2m tall!)
    boxes.push(box(-56.5, 0,    -56.5, -47.5,  4.0, -47.5, 'sandstone'));
    boxes.push(box(-54.9, 4.0,  -54.9, -49.1, 22.0, -49.1, 'sandstone', { radar: false }));
    boxes.push(box(-56.0, 18.0, -56.0, -48.0, 19.2, -48.0, 'canalWater', { radar: false }));
    boxes.push(box(-54.1, 19.2, -54.1, -49.9, 23.7, -49.9, 'sandstone', { radar: false }));
    boxes.push(box(-55.0, 23.7, -55.0, -49.0, 28.5, -49.0, 'canalWater', { radar: false }));

    // 10. Market Stalls & Awnings (Ngã Tư, Ngõ Bazaar, Đại lộ Nam)
    stallAt(boxes,   5.8,   6.6,  10.2,   9.4, false);
    stallAt(boxes, -10.2,  -9.4,  -5.8,  -6.6, true);
    stallAt(boxes, -46.2, -17.4, -41.8, -14.6, false);
    stallAt(boxes,  13.8, -41.4,  18.2, -38.6, true);
    stallAt(boxes, -18.2,  38.6, -13.8,  41.4, false);
    stallAt(boxes,   5.8, -33.4,  10.2, -30.6, true);
    // Ngõ Bazaar zig-zag stalls (no tunnel!)
    stallAt(boxes, -52.5, -36.3, -49.3, -31.7, false);
    stallAt(boxes, -46.7, -28.3, -43.5, -23.7, true);
    stallAt(boxes, -46.7, -12.3, -43.5,  -7.7, true);
    stallAt(boxes, -52.5,  -4.3, -49.3,   0.3, false);
    stallAt(boxes, -46.7,   3.7, -43.5,   8.3, true);
    stallAt(boxes, -52.5,  11.7, -49.3,  16.3, false);
    stallAt(boxes, -46.7,  19.7, -43.5,  24.3, true);
    // Đại lộ Nam zig-zag stalls
    stallAt(boxes, -26.3,  38.9, -21.7,  41.5, true);
    stallAt(boxes, -15.3,  46.5, -10.7,  49.1, false);
    stallAt(boxes,  -4.3,  38.9,   0.3,  41.5, true);
    stallAt(boxes,   6.7,  46.5,  11.3,  49.1, false);
    stallAt(boxes,  17.7,  38.9,  22.3,  41.5, true);
    stallAt(boxes,  28.7,  46.5,  33.3,  49.1, false);

    // 11. 20 A-02 Wallbangable Wooden Cover Crates
    crateAt(boxes,  38.0, 0, -34.0, 2.4, 2.4, 2.4);
    crateAt(boxes,  46.0, 0, -36.0, 2.0, 1.6, 2.0);
    crateAt(boxes,  48.0, 0, -16.0, 2.2, 2.2, 2.2);
    crateAt(boxes,  47.0, 0,  18.0, 2.4, 2.0, 2.4);
    crateAt(boxes, -38.0, 0,  34.0, 2.4, 2.4, 2.4);
    crateAt(boxes, -46.0, 0,  36.0, 2.0, 1.6, 2.0);
    crateAt(boxes, -48.0, 0,  12.0, 2.2, 1.8, 2.2);
    crateAt(boxes, -20.0, 0,  44.0, 2.0, 2.0, 2.0);
    crateAt(boxes,   8.0, 0,  -4.0, 2.0, 1.6, 2.0);
    crateAt(boxes,  -8.0, 0,   4.0, 2.0, 1.8, 2.0);
    crateAt(boxes,   4.0, 0,  20.0, 2.2, 1.8, 2.2);
    crateAt(boxes,  -4.0, 0, -20.0, 2.2, 1.8, 2.2);
    crateAt(boxes,  20.0, 0, -44.0, 2.4, 2.2, 2.4);
    crateAt(boxes, -20.0, 0, -44.0, 2.0, 1.6, 2.0);
    crateAt(boxes,  34.0, 0,  32.0, 2.2, 1.8, 2.2);
    crateAt(boxes, -34.0, 0,   0.0, 2.2, 1.8, 2.2);
    crateAt(boxes,  14.0, 0,   4.0, 2.0, 1.6, 2.0);
    crateAt(boxes, -14.0, 0,  -4.0, 2.0, 1.6, 2.0);
    crateAt(boxes,   0.0, 0,  38.0, 2.2, 1.8, 2.2);
    crateAt(boxes,   0.0, 0, -38.0, 2.2, 1.8, 2.2);

    // 12. 8 Desert Oasis Palm Trees
    palmAt(boxes,  36.0, -36.0);
    palmAt(boxes, -36.0,  36.0);
    palmAt(boxes,   8.0,  -8.0);
    palmAt(boxes,  -8.0,   8.0);
    palmAt(boxes,  52.0, -32.0);
    palmAt(boxes, -52.0,  32.0);
    palmAt(boxes,  16.0,  44.0);
    palmAt(boxes, -16.0, -44.0);

    // 13. Dedicated Spray Control Wall (Phố Bắc North Wall — 100% clear of obstacles!)
    boxes.push(box(22.2, 0.25, -57.48, 26.8, 4.45, -57.28, 'sprayTarget', { stretchUV: true, groundAO: false, radar: false }));

    // Build 2D Spatial Grid (CELL = 8m)
    const CELL = 8;
    const minGX = Math.floor(-62 / CELL), maxGX = Math.floor(62 / CELL);
    const minGZ = Math.floor(-62 / CELL), maxGZ = Math.floor(62 / CELL);
    const gridW = maxGX - minGX + 1;
    const gridH = maxGZ - minGZ + 1;
    const grid = new Array(gridW * gridH);
    for (let i = 0; i < grid.length; i++) grid[i] = [];

    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      b.id = i + 1;
      if (b.tex === 'ground') continue;
      const x0 = Math.max(0, Math.floor(b.minX / CELL) - minGX);
      const x1 = Math.min(gridW - 1, Math.floor(b.maxX / CELL) - minGX);
      const z0 = Math.max(0, Math.floor(b.minZ / CELL) - minGZ);
      const z1 = Math.min(gridH - 1, Math.floor(b.maxZ / CELL) - minGZ);
      for (let gz = z0; gz <= z1; gz++) {
        const row = gz * gridW;
        for (let gx = x0; gx <= x1; gx++) grid[row + gx].push(b);
      }
    }

    const visitStamp = new Int32Array(boxes.length + 2);
    let currentStamp = 1;
    const nearScratch = [];

    function gatherNearBoxes(minX, minZ, maxX, maxZ) {
      currentStamp++;
      if (currentStamp > 1000000000) { visitStamp.fill(0); currentStamp = 1; }
      nearScratch.length = 0;
      const x0 = Math.max(0, Math.floor(minX / CELL) - minGX);
      const x1 = Math.min(gridW - 1, Math.floor(maxX / CELL) - minGX);
      const z0 = Math.max(0, Math.floor(minZ / CELL) - minGZ);
      const z1 = Math.min(gridH - 1, Math.floor(maxZ / CELL) - minGZ);
      for (let gz = z0; gz <= z1; gz++) {
        const row = gz * gridW;
        for (let gx = x0; gx <= x1; gx++) {
          const cell = grid[row + gx];
          for (let k = 0; k < cell.length; k++) {
            const b = cell[k];
            if (visitStamp[b.id] !== currentStamp) {
              visitStamp[b.id] = currentStamp;
              nearScratch.push(b);
            }
          }
        }
      }
      return nearScratch;
    }

    // Diagonal Spawns: CT (NW Cổng Tây-Bắc) & T (SE Cổng Đông-Nam)
    const ctSpawns = [
      { x: -40.0, y: 0, z: -42.0, yaw: Math.PI * 0.75 },
      { x: -43.5, y: 0, z: -43.5, yaw: Math.PI * 0.75 },
      { x: -37.5, y: 0, z: -44.5, yaw: Math.PI * 0.70 },
      { x: -44.5, y: 0, z: -38.5, yaw: Math.PI * 0.80 },
      { x: -36.5, y: 0, z: -40.0, yaw: Math.PI * 0.75 }
    ];

    const tSpawns = [
      { x: 40.0, y: 0, z: 42.0, yaw: -Math.PI * 0.25 },
      { x: 43.5, y: 0, z: 43.5, yaw: -Math.PI * 0.25 },
      { x: 37.5, y: 0, z: 44.5, yaw: -Math.PI * 0.30 },
      { x: 44.5, y: 0, z: 38.5, yaw: -Math.PI * 0.20 },
      { x: 36.5, y: 0, z: 40.0, yaw: -Math.PI * 0.25 }
    ];

    // 14 Deathmatch Spawns across Cát Vàng
    const dmSpawns = [
      { x: -40.0, y: 0, z: -42.0, yaw: Math.PI * 0.75 },
      { x:  40.0, y: 0, z:  42.0, yaw: -Math.PI * 0.25 },
      { x:  41.5, y: 0, z: -42.5, yaw: -Math.PI * 0.75 },
      { x: -41.5, y: 0, z:  42.5, yaw: Math.PI * 0.25 },
      { x:   0.0, y: 0, z: -44.0, yaw: Math.PI },
      { x:   0.0, y: 0, z:  44.0, yaw: 0 },
      { x:  48.0, y: 0, z:   0.0, yaw: -Math.PI * 0.5 },
      { x: -48.0, y: 0, z:   0.0, yaw: Math.PI * 0.5 },
      { x:  24.0, y: 0, z: -12.0, yaw: Math.PI },
      { x:  24.0, y: 0, z:  14.0, yaw: 0 },
      { x: -25.0, y: 0, z: -44.0, yaw: Math.PI * 0.5 },
      { x:  25.0, y: 0, z:  44.0, yaw: -Math.PI * 0.5 },
      { x:  48.0, y: 0, z: -26.0, yaw: 0 },
      { x: -48.0, y: 0, z:  26.0, yaw: Math.PI }
    ];

    // Aim & Spray Lab (Obstacle-free North Phố Bắc Gallery Z=-56..-49.5)
    const aimRange = {
      playerSpawn: { x: 0.0, y: 0, z: -42.5, yaw: 0 },
      minX: -11.0, maxX: 11.0,
      minY: 1.25,  maxY: 3.85,
      minZ: -55.8, maxZ: -49.5
    };
    const practicePlayerSpawn = aimRange.playerSpawn;
    const sprayWallStation = { x: 24.5, y: 0, z: -46.0, yaw: 0 };
    const practiceBotSpawns = [
      { x: -7.5, y: 0, z: -53.5 },
      { x:  7.5, y: 0, z: -53.5 },
      { x:  0.0, y: 0, z: -52.0 },
      { x: -9.5, y: 0, z: -50.5 },
      { x:  9.5, y: 0, z: -50.5 }
    ];

    // 26-Node Waypoint NavGraph covering Ngã Tư, Kênh Cạn, Short A, Long A, Bazaar, Phố Bắc, Đại lộ Nam
    const waypoints = [
      { id: 0,  x: -40.0, z: -44.0, links: [1, 2] },             // CT Spawn
      { id: 1,  x: -24.0, z: -44.0, links: [0, 3] },             // Phố Bắc West
      { id: 2,  x: -48.0, z: -26.0, links: [0, 4] },             // Ngõ Bazaar North
      { id: 3,  x:   0.0, z: -44.0, links: [1, 5, 6] },          // Phố Bắc Mid
      { id: 4,  x: -48.0, z:   0.0, links: [2, 7, 8] },          // Ngõ Bazaar Mid
      { id: 5,  x:  24.0, z: -44.0, links: [3, 9] },             // Phố Bắc East
      { id: 6,  x:   0.0, z: -24.0, links: [3, 10, 11] },        // Ngã Tư North Branch
      { id: 7,  x: -24.0, z:   0.0, links: [4, 10] },            // Ngã Tư West Branch
      { id: 8,  x: -48.0, z:  26.0, links: [4, 12] },            // Ngõ Bazaar South
      { id: 9,  x:  41.5, z: -42.5, links: [5, 11, 13] },        // Site A Center
      { id: 10, x:   0.0, z:  -5.5, links: [6, 7, 14, 15] },     // Ngã Tư Plaza North
      { id: 11, x:  24.0, z: -29.0, links: [6, 9] },             // Short A Catwalk Bridge
      { id: 12, x: -41.5, z:  42.5, links: [8, 16] },            // Site B Center
      { id: 13, x:  48.0, z: -26.0, links: [9, 17] },            // Long A North
      { id: 14, x:   0.0, z:   5.5, links: [10, 15, 18] },       // Ngã Tư Plaza South
      { id: 15, x:  24.0, z:   0.0, links: [10, 14, 17, 19] },   // Bridge 0 (Mid Canal)
      { id: 16, x: -24.0, z:  44.0, links: [12, 20] },           // Đại lộ Nam West
      { id: 17, x:  48.0, z:   0.0, links: [13, 15, 21] },       // Long A Mid
      { id: 18, x:   0.0, z:  24.0, links: [14, 20, 22] },       // Ngã Tư South Branch
      { id: 19, x:  24.0, z:  16.0, links: [15, 22] },           // Mid Canal Center
      { id: 20, x:   0.0, z:  44.0, links: [16, 18, 23] },       // Đại lộ Nam Mid
      { id: 21, x:  48.0, z:  32.0, links: [17, 22, 24] },       // Long A South
      { id: 22, x:  24.0, z:  32.0, links: [18, 19, 21] },       // Bridge 1 (Ngõ sau chợ)
      { id: 23, x:  24.0, z:  44.0, links: [20, 24] },           // Đại lộ Nam East
      { id: 24, x:  40.0, z:  42.0, links: [21, 23] }            // T Spawn
    ];

    const coverSpots = [
      { x:  38.0, z: -31.5, peekX:  41.5, peekZ: -39.0 },
      { x:  46.0, z: -33.5, peekX:  42.0, peekZ: -41.0 },
      { x: -38.0, z:  31.5, peekX: -41.5, peekZ:  39.0 },
      { x: -46.0, z:  33.5, peekX: -42.0, peekZ:  41.0 },
      { x:   8.0, z:  -6.5, peekX:   2.0, peekZ:  -2.0 },
      { x:  -8.0, z:   6.5, peekX:  -2.0, peekZ:   2.0 },
      { x:  -4.0, z: -22.5, peekX:   0.0, peekZ: -15.0 },
      { x:   4.0, z:  22.5, peekX:   0.0, peekZ:  15.0 },
      { x:  20.0, z: -46.5, peekX:  10.0, peekZ: -44.0 },
      { x: -20.0, z: -46.5, peekX: -10.0, peekZ: -44.0 },
      { x:  48.0, z:  20.5, peekX:  48.0, peekZ:  10.0 },
      { x: -48.0, z: -20.5, peekX: -48.0, peekZ: -10.0 }
    ];

    const bombSites = {
      A: { id: 'A', minX: 29.0, maxX: 55.0, minZ: -54.0, maxZ: -30.0, plantX: 41.5, plantY: 0, plantZ: -42.5 },
      B: { id: 'B', minX: -55.0, maxX: -29.0, minZ: 30.0, maxZ: 54.0, plantX: -41.5, plantY: 0, plantZ: 42.5 }
    };

    const wpCount = waypoints.length;
    const bfsQueue = new Int32Array(wpCount);
    const bfsParent = new Int32Array(wpCount);
    const bfsVisited = new Uint8Array(wpCount);

    function findClosestWpId(x, z) {
      let bestId = 0, bestD = Infinity;
      for (let i = 0; i < wpCount; i++) {
        const d = Math.hypot(waypoints[i].x - x, waypoints[i].z - z);
        if (d < bestD) { bestD = d; bestId = i; }
      }
      return bestId;
    }

    function getNextPathWp(startId, goalId) {
      if (startId === goalId) return goalId;
      bfsVisited.fill(0);
      bfsParent.fill(-1);
      let head = 0, tail = 0;
      bfsQueue[tail++] = startId;
      bfsVisited[startId] = 1;
      while (head < tail) {
        const cur = bfsQueue[head++];
        if (cur === goalId) break;
        const links = waypoints[cur].links;
        for (let i = 0; i < links.length; i++) {
          const nb = links[i];
          if (!bfsVisited[nb]) {
            bfsVisited[nb] = 1;
            bfsParent[nb] = cur;
            bfsQueue[tail++] = nb;
          }
        }
      }
      if (!bfsVisited[goalId]) return startId;
      let step = goalId;
      while (bfsParent[step] !== -1 && bfsParent[step] !== startId) step = bfsParent[step];
      return step;
    }

    return {
      name: 'CAT_VANG_OASIS',
      halfW: W,
      halfL: L,
      boxes,
      ctSpawns,
      tSpawns,
      dmSpawns,
      practicePlayerSpawn,
      sprayWallStation,
      practiceBotSpawns,
      waypoints,
      coverSpots,
      bombSites,
      aimRange,
      findClosestWpId,
      getNextPathWp,

      getBombSiteAt: function (x, z) {
        if (x >= bombSites.A.minX && x <= bombSites.A.maxX && z >= bombSites.A.minZ && z <= bombSites.A.maxZ) return 'A';
        if (x >= bombSites.B.minX && x <= bombSites.B.maxX && z >= bombSites.B.minZ && z <= bombSites.B.maxZ) return 'B';
        return null;
      },

      isInBuyZone: function (team, x, z) {
        if (team === 'CT') return x <= -20.0 && z <= -24.0;
        return x >= 20.0 && z >= 24.0;
      },

      getZoneName: function (x, z) {
        if (x < -28 && z < -28) return 'CT SPAWN (THÁP CÁT VÀNG)';
        if (x > 28 && z > 28) return 'T SPAWN (ĐÔNG-NAM)';
        if (x > 29 && z < -30) return 'SITE A (SÂN ỐC ĐẢO)';
        if (x < -29 && z > 30) return 'SITE B (CHỢ VÒM)';
        if (Math.abs(x) < 16 && Math.abs(z) < 16) return 'NGÃ TƯ (CHỢ GIỮA)';
        if (x > 19 && x < 29 && z > -24 && z < 38) return 'MID (KÊNH CẠN)';
        if (x > 1 && x < 34 && z < -16 && z > -34) return 'SHORT A (CATWALK)';
        if (x > 36) return 'LONG A';
        if (x < -36) return 'NGÕ BAZAAR';
        if (z < -36) return 'PHỐ BẮC';
        if (z > 36) return 'ĐẠI LỘ NAM';
        return 'NGÕ SAU CHỢ';
      },

      rayBoxExit: function (origin, dir, b, entryT) {
        let tmax = 1e9, nx = 0, ny = 0, nz = 0;
        if (Math.abs(dir.x) > 1e-8) {
          const t2 = ((dir.x > 0 ? b.maxX : b.minX) - origin.x) / dir.x;
          if (t2 < tmax) { tmax = t2; nx = dir.x > 0 ? 1 : -1; ny = 0; nz = 0; }
        }
        if (Math.abs(dir.y) > 1e-8) {
          const t2 = ((dir.y > 0 ? b.maxY : b.minY) - origin.y) / dir.y;
          if (t2 < tmax) { tmax = t2; nx = 0; ny = dir.y > 0 ? 1 : -1; nz = 0; }
        }
        if (Math.abs(dir.z) > 1e-8) {
          const t2 = ((dir.z > 0 ? b.maxZ : b.minZ) - origin.z) / dir.z;
          if (t2 < tmax) { tmax = t2; nx = 0; ny = 0; nz = dir.z > 0 ? 1 : -1; }
        }
        const thickness = tmax - entryT;
        if (thickness <= 0.01 || thickness > 3.2) return null;
        return {
          t: tmax, thickness,
          point: { x: origin.x + dir.x * tmax, y: origin.y + dir.y * tmax, z: origin.z + dir.z * tmax },
          normal: { x: nx, y: ny, z: nz }
        };
      },

      raycast: function (origin, dir, maxDist, ignoreBoxId) {
        let best = null, bestT = maxDist;
        if (dir.y < -1e-6 && origin.y > 0) {
          const tFloor = -origin.y / dir.y;
          if (tFloor > 0 && tFloor < bestT) {
            const fx = origin.x + dir.x * tFloor;
            const fz = origin.z + dir.z * tFloor;
            if (fx >= -60 && fx <= 60 && fz >= -60 && fz <= 60) {
              bestT = tFloor;
              best = { t: tFloor, point: { x: fx, y: 0, z: fz }, normal: { x: 0, y: 1, z: 0 }, box: boxes[0], material: 'stone' };
            }
          }
        }
        currentStamp++;
        if (currentStamp > 1000000000) { visitStamp.fill(0); currentStamp = 1; }
        let gx = Math.floor(origin.x / CELL) - minGX;
        let gz = Math.floor(origin.z / CELL) - minGZ;
        const stepX = dir.x >= 0 ? 1 : -1, stepZ = dir.z >= 0 ? 1 : -1;
        const tDeltaX = Math.abs(dir.x) > 1e-7 ? Math.abs(CELL / dir.x) : 1e9;
        const tDeltaZ = Math.abs(dir.z) > 1e-7 ? Math.abs(CELL / dir.z) : 1e9;
        const cellWorldX = (gx + minGX) * CELL, cellWorldZ = (gz + minGZ) * CELL;
        let tMaxX = Math.abs(dir.x) > 1e-7 ? ((dir.x > 0 ? (cellWorldX + CELL - origin.x) : (cellWorldX - origin.x)) / dir.x) : 1e9;
        let tMaxZ = Math.abs(dir.z) > 1e-7 ? ((dir.z > 0 ? (cellWorldZ + CELL - origin.z) : (cellWorldZ - origin.z)) / dir.z) : 1e9;
        let tCur = 0;
        for (let iter = 0; iter < 64; iter++) {
          if (gx >= 0 && gx < gridW && gz >= 0 && gz < gridH) {
            const cell = grid[gz * gridW + gx];
            for (let k = 0; k < cell.length; k++) {
              const b = cell[k];
              if (b.id === ignoreBoxId || visitStamp[b.id] === currentStamp) continue;
              visitStamp[b.id] = currentStamp;
              const hit = rayAABB(origin, dir, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ, bestT);
              if (hit && hit.t < bestT) {
                bestT = hit.t;
                best = { t: hit.t, point: hit.point, normal: hit.normal, box: b, material: b.material };
              }
            }
          }
          if (tMaxX < tMaxZ) { tCur = tMaxX; tMaxX += tDeltaX; gx += stepX; }
          else { tCur = tMaxZ; tMaxZ += tDeltaZ; gz += stepZ; }
          if (tCur > bestT) break;
        }
        return best;
      },

      hasLineOfSight: function (a, b, smokes) {
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.05) return true;
        const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
        if (smokes && smokes.length > 0) {
          for (let i = 0; i < smokes.length; i++) {
            const sm = smokes[i];
            if (sm.radius < 1.2) continue;
            if (raySphere(a, dir, sm.x, sm.y + 2.2, sm.z, sm.radius * 0.96, dist)) return false;
          }
        }
        const hit = this.raycast(a, dir, dist - 0.06);
        return hit === null;
      },

      canStandAt: function (pos, radius, standHeight) {
        const near = gatherNearBoxes(pos.x - radius - 0.1, pos.z - radius - 0.1, pos.x + radius + 0.1, pos.z + radius + 0.1);
        for (let i = 0; i < near.length; i++) {
          const b = near[i];
          if (pos.x + radius > b.minX + 0.01 && pos.x - radius < b.maxX - 0.01 &&
              pos.z + radius > b.minZ + 0.01 && pos.z - radius < b.maxZ - 0.01 &&
              pos.y + standHeight > b.minY + 0.02 && pos.y < b.maxY - 0.02) {
            return false;
          }
        }
        return true;
      },

      moveAndCollide: function (pos, vel, radius, height, dt, stepHeight) {
        const stepH = stepHeight || 0.48;
        const EPS = 0.001;
        let onGround = false;
        const maxDisp = Math.max(Math.abs(vel.x), Math.abs(vel.y), Math.abs(vel.z)) * dt;
        const steps = Math.max(1, Math.min(4, Math.ceil(maxDisp / 0.18)));
        const subDt = dt / steps;
        const pad = radius + maxDisp + 0.45;
        const near = gatherNearBoxes(pos.x - pad, pos.z - pad, pos.x + pad, pos.z + pad);

        for (let s = 0; s < steps; s++) {
          pos.x += vel.x * subDt;
          for (let i = 0; i < near.length; i++) {
            const b = near[i];
            if (pos.x + radius > b.minX && pos.x - radius < b.maxX &&
                pos.z + radius > b.minZ + EPS && pos.z - radius < b.maxZ - EPS &&
                pos.y + height > b.minY + 0.02 && pos.y < b.maxY - 0.02) {
              const climb = b.maxY - pos.y;
              if (climb > 0 && climb <= stepH && vel.y <= 0.5) { pos.y = b.maxY; onGround = true; }
              else {
                const cx = (b.minX + b.maxX) * 0.5;
                if (vel.x > 0 || (vel.x === 0 && pos.x < cx)) pos.x = b.minX - radius - EPS;
                else pos.x = b.maxX + radius + EPS;
                vel.x = 0;
              }
            }
          }

          pos.z += vel.z * subDt;
          for (let i = 0; i < near.length; i++) {
            const b = near[i];
            if (pos.x + radius > b.minX + EPS && pos.x - radius < b.maxX - EPS &&
                pos.z + radius > b.minZ && pos.z - radius < b.maxZ &&
                pos.y + height > b.minY + 0.02 && pos.y < b.maxY - 0.02) {
              const climb = b.maxY - pos.y;
              if (climb > 0 && climb <= stepH && vel.y <= 0.5) { pos.y = b.maxY; onGround = true; }
              else {
                const cz = (b.minZ + b.maxZ) * 0.5;
                if (vel.z > 0 || (vel.z === 0 && pos.z < cz)) pos.z = b.minZ - radius - EPS;
                else pos.z = b.maxZ + radius + EPS;
                vel.z = 0;
              }
            }
          }

          for (let i = 0; i < near.length; i++) {
            const b = near[i];
            if (pos.x + radius > b.minX && pos.x - radius < b.maxX &&
                pos.z + radius > b.minZ && pos.z - radius < b.maxZ &&
                pos.y + height > b.minY + 0.04 && pos.y < b.maxY - 0.04) {
              const penLeft = (pos.x + radius) - b.minX, penRight = b.maxX - (pos.x - radius);
              const penBack = (pos.z + radius) - b.minZ, penFront = b.maxZ - (pos.z - radius);
              const minPen = Math.min(penLeft, penRight, penBack, penFront);
              if (minPen === penLeft) { pos.x -= penLeft + EPS; if (vel.x > 0) vel.x = 0; }
              else if (minPen === penRight) { pos.x += penRight + EPS; if (vel.x < 0) vel.x = 0; }
              else if (minPen === penBack) { pos.z -= penBack + EPS; if (vel.z > 0) vel.z = 0; }
              else { pos.z += penFront + EPS; if (vel.z < 0) vel.z = 0; }
            }
          }

          const prevY = pos.y;
          pos.y += vel.y * subDt;
          for (let i = 0; i < near.length; i++) {
            const b = near[i];
            if (pos.x + radius > b.minX + 0.008 && pos.x - radius < b.maxX - 0.008 &&
                pos.z + radius > b.minZ + 0.008 && pos.z - radius < b.maxZ - 0.008) {
              if (vel.y <= 0 && pos.y <= b.maxY && prevY >= b.maxY - 0.14) {
                pos.y = b.maxY; vel.y = 0; onGround = true;
              } else if (vel.y > 0 && pos.y + height > b.minY && prevY + height <= b.minY + 0.14) {
                pos.y = b.minY - height; vel.y = 0;
              }
            }
          }

          if (pos.y <= 0) { pos.y = 0; if (vel.y < 0) vel.y = 0; onGround = true; }
        }

        const limX = W - radius - 0.02, limZ = L - radius - 0.02;
        if (pos.x < -limX) { pos.x = -limX; if (vel.x < 0) vel.x = 0; }
        else if (pos.x > limX) { pos.x = limX; if (vel.x > 0) vel.x = 0; }
        if (pos.z < -limZ) { pos.z = -limZ; if (vel.z < 0) vel.z = 0; }
        else if (pos.z > limZ) { pos.z = limZ; if (vel.z > 0) vel.z = 0; }
        return onGround;
      },

      moveGrenade: function (g, dt) {
        const r = 0.14;
        let bounced = false;
        const pad = r + Math.max(Math.abs(g.vx), Math.abs(g.vz)) * dt + 0.4;
        const near = gatherNearBoxes(g.x - pad, g.z - pad, g.x + pad, g.z + pad);

        g.x += g.vx * dt;
        for (let i = 0; i < near.length; i++) {
          const b = near[i];
          if (g.x + r > b.minX && g.x - r < b.maxX && g.y + r > b.minY && g.y - r < b.maxY && g.z + r > b.minZ && g.z - r < b.maxZ) {
            g.x = g.vx > 0 ? b.minX - r : b.maxX + r;
            g.vx = -g.vx * 0.52; g.vz *= 0.82; bounced = true; break;
          }
        }
        g.z += g.vz * dt;
        for (let i = 0; i < near.length; i++) {
          const b = near[i];
          if (g.x + r > b.minX && g.x - r < b.maxX && g.y + r > b.minY && g.y - r < b.maxY && g.z + r > b.minZ && g.z - r < b.maxZ) {
            g.z = g.vz > 0 ? b.minZ - r : b.maxZ + r;
            g.vz = -g.vz * 0.52; g.vx *= 0.82; bounced = true; break;
          }
        }
        g.y += g.vy * dt;
        for (let i = 0; i < near.length; i++) {
          const b = near[i];
          if (g.x + r > b.minX && g.x - r < b.maxX && g.y + r > b.minY && g.y - r < b.maxY && g.z + r > b.minZ && g.z - r < b.maxZ) {
            if (g.vy < 0) { g.y = b.maxY + r; g.vy = -g.vy * 0.42; g.vx *= 0.72; g.vz *= 0.72; }
            else { g.y = b.minY - r; g.vy = -g.vy * 0.4; }
            bounced = true; break;
          }
        }
        if (g.y < r) {
          g.y = r;
          if (Math.abs(g.vy) > 1.2) bounced = true;
          g.vy = -g.vy * 0.42; g.vx *= 0.72; g.vz *= 0.72;
          if (Math.abs(g.vy) < 0.45) g.vy = 0;
        }
        return bounced;
      }
    };
  }

  global.GameMap = { createDustArena };
})(window);
