/* =========================================================
   STRIKE 2 — Tactical CS2 Bot AI (BFS Pathfinding, 4 Behavioral
   Difficulty Tiers, Environmental Reactions & Aim Lab Bot Modes)
   ========================================================= */
(function (global) {
  'use strict';

  const { raySphere, rayYawBox, Vec3, clamp } = global.Math3D;

  const BOT_NAMES_T  = ['BOT_Viper', 'BOT_Kodiak', 'BOT_Maverick', 'BOT_Scorpion', 'BOT_Reaper', 'BOT_Blaze', 'BOT_Draco', 'BOT_Riot'];
  const BOT_NAMES_CT = ['BOT_Phoenix', 'BOT_Atlas', 'BOT_Hawk', 'BOT_Cobalt', 'BOT_Vanguard', 'BOT_Echo'];

  // 4 Distinct Behavioral Skill Tiers (real tactical differences, not just speed tweaks!)
  const DIFFICULTY = {
    easy: {
      id: 'easy', label: 'Easy',
      reactMin: 0.50, reactMax: 0.80, spreadDeg: 7.4,
      burstMin: 1, burstMax: 2, shotInterval: 0.16, burstCooldown: 1.15,
      dmgScale: 0.52, moveSpeed: 4.15, aimSpeed: 3.4, hearDist: 14,
      strafeChance: 0.28, coverChance: 0.0, holdChance: 0.0,
      canUseCover: false, canDodgeHE: false, canCrouchShoot: false,
      canCoordinate: false, calloutDist: 0, canHoldAngles: false,
      canReactSmoke: false, canPreAim: false
    },
    normal: {
      id: 'normal', label: 'Normal',
      reactMin: 0.28, reactMax: 0.40, spreadDeg: 3.1,
      burstMin: 2, burstMax: 3, shotInterval: 0.115, burstCooldown: 0.62,
      dmgScale: 0.78, moveSpeed: 4.60, aimSpeed: 6.8, hearDist: 23,
      strafeChance: 0.64, coverChance: 0.45, holdChance: 0.28,
      canUseCover: true, canDodgeHE: false, canCrouchShoot: false,
      canCoordinate: false, calloutDist: 0, canHoldAngles: true,
      canReactSmoke: true, canPreAim: false
    },
    hard: {
      id: 'hard', label: 'Hard',
      reactMin: 0.15, reactMax: 0.23, spreadDeg: 1.65,
      burstMin: 2, burstMax: 4, shotInterval: 0.10, burstCooldown: 0.42,
      dmgScale: 0.95, moveSpeed: 4.85, aimSpeed: 9.8, hearDist: 30,
      strafeChance: 0.84, coverChance: 0.76, holdChance: 0.44,
      canUseCover: true, canDodgeHE: true, canCrouchShoot: true,
      canCoordinate: true, calloutDist: 20, canHoldAngles: true,
      canReactSmoke: true, canPreAim: true
    },
    expert: {
      id: 'expert', label: 'Expert',
      reactMin: 0.09, reactMax: 0.14, spreadDeg: 0.92,
      burstMin: 3, burstMax: 5, shotInterval: 0.092, burstCooldown: 0.28,
      dmgScale: 1.08, moveSpeed: 5.05, aimSpeed: 13.8, hearDist: 38,
      strafeChance: 0.94, coverChance: 0.94, holdChance: 0.56,
      canUseCover: true, canDodgeHE: true, canCrouchShoot: true,
      canCoordinate: true, calloutDist: 34, canHoldAngles: true,
      canReactSmoke: true, canPreAim: true
    }
  };

  function normalizeDifficulty(key) {
    if (key === 'medium') return 'normal';
    if (key === 'pro') return 'expert';
    return DIFFICULTY[key] ? key : 'normal';
  }

  function getDifficultyConfig(key) {
    return DIFFICULTY[normalizeDifficulty(key)];
  }

  let nextBotId = 1;

  class Bot {
    constructor(team, name, spawn, weaponId) {
      this.id = nextBotId++;
      this.team = team;
      this.name = name;
      this.weaponId = weaponId || (team === 'CT' ? 'm4a1s' : 'ak47');

      this.x = spawn.x;
      this.y = spawn.y || 0;
      this.z = spawn.z;
      this.vx = 0; this.vy = 0; this.vz = 0;
      this.yaw = spawn.yaw || 0;

      this.hp = 100;
      this.armor = 100;
      this.ammo = 25;
      this.reloadTimer = 0;
      this.alive = true;
      this.deadTimer = 0;
      this.respawnTimer = 0;
      this.spawnTime = performance.now();

      this.kills = 0;
      this.deaths = 0;
      this.headshots = 0;

      this.walkCycle = Math.random() * 6;
      this.moveFactor = 0;
      this.hitFlash = 0;
      this.muzzleFlash = 0;
      this.shootKick = 0;
      this.crouching = false;
      this.isAirborne = false;
      this.hasBomb = false;
      this.bombActionTimer = 0;
      this.targetSite = Math.random() < 0.5 ? 'A' : 'B';
      this.blindTimer = 0;
      this.radarRevealTimer = 0;

      // Tactical AI state
      this.aiScanTimer = Math.random() * 0.10;
      this.cachedEnemy = null;
      this.lastSeenX = 0;
      this.lastSeenZ = 0;
      this.lastSeenTimer = 0;
      this.alertX = 0;
      this.alertZ = 0;
      this.alertTimer = 0;

      // Cover, Smoke Evade & Angle Holding
      this.coverTarget = null;
      this.coverHideTimer = 0;
      this.coverCooldown = 0;
      this.holdAngleTimer = 0;
      this.holdScanPhase = Math.random() * 6;
      this.smokeRotateTimer = 0;
      this.role = Math.random() < 0.45 ? 'flank' : 'push';

      // Non-repetitive Waypoint History & BFS Navigation
      this.recentWps = [];
      this.targetWp = null;
      this.stuckTimer = 0;
      this.lastCheckX = spawn.x;
      this.lastCheckZ = spawn.z;

      // Combat & Strafe State
      this.strafeDir = Math.random() > 0.5 ? 1 : -1;
      this.strafeTimer = 0.5 + Math.random() * 0.7;
      this.spotTimer = 0;
      this.currentReactDelay = 0.45;
      this.fireCooldown = 0.25;
      this.burstLeft = 0;
      this.burstPause = 0;
      this.homePos = { x: spawn.x, y: spawn.y || 0, z: spawn.z };

      // Aim Lab Movement State (Patrol / Random / Wave)
      this.patrolAx = spawn.patrolAx !== undefined ? spawn.patrolAx : clamp(spawn.x - 4.0, -11.5, 11.5);
      this.patrolAz = spawn.patrolAz !== undefined ? spawn.patrolAz : spawn.z;
      this.patrolBx = spawn.patrolBx !== undefined ? spawn.patrolBx : clamp(spawn.x + 4.0, -11.5, 11.5);
      this.patrolBz = spawn.patrolBz !== undefined ? spawn.patrolBz : spawn.z;
      this.patrolGoingB = Math.random() > 0.5;
      this.randGoalX = spawn.x;
      this.randGoalZ = spawn.z;
      this.randTimer = 0.2 + Math.random() * 0.6;
      this.waveStyle = spawn.waveStyle || 'patrol';

      this._pos = { x: 0, y: 0, z: 0 };
      this._vel = { x: 0, y: 0, z: 0 };
      this._eye = { x: 0, y: 0, z: 0 };
    }

    respawnAt(spawn) {
      this.x = spawn.x;
      this.y = spawn.y || 0;
      this.z = spawn.z;
      this.vx = this.vy = this.vz = 0;
      this.yaw = spawn.yaw !== undefined ? spawn.yaw : Math.random() * Math.PI * 2;
      this.hp = 100;
      this.armor = 100;
      this.ammo = 25;
      this.reloadTimer = 0;
      this.alive = true;
      this.deadTimer = 0;
      this.respawnTimer = 0;
      this.spawnTime = performance.now();
      this.hitFlash = 0;
      this.muzzleFlash = 0;
      this.shootKick = 0;
      this.crouching = false;
      this.isAirborne = false;
      this.hasBomb = false;
      this.bombActionTimer = 0;
      this.targetSite = Math.random() < 0.5 ? 'A' : 'B';
      this.blindTimer = 0;
      this.cachedEnemy = null;
      this.lastSeenTimer = 0;
      this.alertTimer = 0;
      this.coverTarget = null;
      this.coverHideTimer = 0;
      this.coverCooldown = 0;
      this.holdAngleTimer = 0;
      this.smokeRotateTimer = 0;
      this.recentWps.length = 0;
      this.role = Math.random() < 0.5 ? 'flank' : 'push';
      this.stuckTimer = 0;
      this.lastCheckX = spawn.x;
      this.lastCheckZ = spawn.z;
      this.targetWp = null;
      this.spotTimer = 0;
      this.burstLeft = 0;
      this.homePos.x = spawn.x; this.homePos.y = spawn.y || 0; this.homePos.z = spawn.z;
      if (spawn.patrolAx !== undefined) {
        this.patrolAx = spawn.patrolAx; this.patrolAz = spawn.patrolAz;
        this.patrolBx = spawn.patrolBx; this.patrolBz = spawn.patrolBz;
      }
      if (spawn.waveStyle) this.waveStyle = spawn.waveStyle;
      this.randGoalX = spawn.x;
      this.randGoalZ = spawn.z;
      this.randTimer = 0.25 + Math.random() * 0.5;
    }

    getEyePos() {
      this._eye.x = this.x;
      this._eye.y = this.y + (this.crouching ? 1.28 : 1.62);
      this._eye.z = this.z;
      return this._eye;
    }

    alertTo(x, z, duration) {
      if (!this.alive || this.blindTimer > 0) return;
      this.alertX = x;
      this.alertZ = z;
      this.alertTimer = Math.max(this.alertTimer, duration || 2.0);
      this.holdAngleTimer = 0;
      this.aiScanTimer = 0;
    }

    raycastHitbox(origin, dir, maxDist) {
      if (!this.alive) return null;
      const cx = this.x, cy = this.y + 0.95, cz = this.z;
      const ocx = origin.x - cx, ocy = origin.y - cy, ocz = origin.z - cz;
      const proj = ocx * dir.x + ocy * dir.y + ocz * dir.z;
      const closestSq = (ocx * ocx + ocy * ocy + ocz * ocz) - proj * proj;
      if (closestSq > 1.35 * 1.35) return null;

      let best = null;
      let bestT = maxDist;

      const crouchOff = this.crouching ? -0.34 : 0;
      const headHit = raySphere(origin, dir, this.x, this.y + 1.64 + crouchOff, this.z, 0.215, bestT);
      if (headHit && headHit.t < bestT) {
        bestT = headHit.t;
        best = { t: headHit.t, point: headHit.point, normal: headHit.normal, zone: 'head' };
      }

      const chestHit = rayYawBox(origin, dir, this.x, this.y + 1.24 + crouchOff, this.z, this.yaw, 0.29, 0.25, 0.20, bestT);
      if (chestHit && chestHit.t < bestT) {
        bestT = chestHit.t;
        best = { t: chestHit.t, point: chestHit.point, normal: chestHit.normal, zone: 'chest' };
      }

      const stomHit = rayYawBox(origin, dir, this.x, this.y + 0.88, this.z, this.yaw, 0.24, 0.14, 0.17, bestT);
      if (stomHit && stomHit.t < bestT) {
        bestT = stomHit.t;
        best = { t: stomHit.t, point: stomHit.point, normal: stomHit.normal, zone: 'stomach' };
      }

      const legHit = rayYawBox(origin, dir, this.x, this.y + 0.40, this.z, this.yaw, 0.24, 0.40, 0.16, bestT);
      if (legHit && legHit.t < bestT) {
        bestT = legHit.t;
        best = { t: legHit.t, point: legHit.point, normal: legHit.normal, zone: 'legs' };
      }

      return best;
    }

    takeDamage(hpDmg, armorDmg, attackerPos) {
      if (!this.alive) return false;
      this.hp -= hpDmg;
      this.armor = Math.max(0, this.armor - armorDmg);
      this.hitFlash = 0.14;
      if (attackerPos && this.hp > 0) {
        this.alertTo(attackerPos.x, attackerPos.z, 2.8);
      }
      if (this.hp <= 0) {
        this.hp = 0;
        this.alive = false;
        this.deaths++;
        this.deadTimer = 0;
        this.respawnTimer = 2.4;
        return true;
      }
      return false;
    }
  }

  function turnToward(bot, targetYaw, turnRate, dt) {
    let dy = targetYaw - bot.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    bot.yaw += clamp(dy, -turnRate * dt, turnRate * dt);
    return dy;
  }

  function pickClosestWaypoint(map, x, z) {
    return map.waypoints[map.findClosestWpId(x, z)];
  }

  // Exact BFS Shortest-Path Steering across Dust-2 rooms/sites (never walks blindly into walls!)
  function navigateToward(map, bot, goalX, goalZ, speed, dt, outMove, smokes, lookTarget) {
    const dxG = goalX - bot.x;
    const dzG = goalZ - bot.z;
    const distG = Math.hypot(dxG, dzG);

    // Direct steering if close & clear of walls
    if (distG < 8.5) {
      const a = { x: bot.x, y: bot.y + 1.1, z: bot.z };
      const b = { x: goalX, y: bot.y + 1.1, z: goalZ };
      if (distG < 2.2 || map.hasLineOfSight(a, b, null)) {
        if (distG > 0.25) {
          outMove.x = (dxG / distG) * speed;
          outMove.z = (dzG / distG) * speed;
        }
        const yawTarget = lookTarget
          ? Math.atan2(lookTarget.x - bot.x, -(lookTarget.z - bot.z))
          : Math.atan2(dxG, -dzG);
        turnToward(bot, yawTarget, 7.5, dt);
        return;
      }
    }

    const curId = map.findClosestWpId(bot.x, bot.z);
    const goalId = map.findClosestWpId(goalX, goalZ);
    const nextId = map.getNextPathWp(curId, goalId);
    let wp = map.waypoints[nextId];

    // If we are still far from our nearest current waypoint, walk to curId first
    const curWp = map.waypoints[curId];
    if (Math.hypot(curWp.x - bot.x, curWp.z - bot.z) > 3.2 && curId !== goalId) {
      const a = { x: bot.x, y: bot.y + 1.1, z: bot.z };
      const nextPt = { x: wp.x, y: bot.y + 1.1, z: wp.z };
      if (!map.hasLineOfSight(a, nextPt, null)) wp = curWp;
    }

    bot.targetWp = wp;
    const dxW = wp.x - bot.x;
    const dzW = wp.z - bot.z;
    const distW = Math.hypot(dxW, dzW);
    if (distW > 0.2) {
      outMove.x = (dxW / distW) * speed;
      outMove.z = (dzW / distW) * speed;
    }
    const yawTarget = lookTarget
      ? Math.atan2(lookTarget.x - bot.x, -(lookTarget.z - bot.z))
      : Math.atan2(dxW, -dzW);
    turnToward(bot, yawTarget, 7.8, dt);
  }

  // Pick a nearby cover spot behind a crate/wall that actually hides the bot from threatPos!
  function findNearestSafeCover(map, bot, threatPos, smokes) {
    const spots = map.coverSpots;
    if (!spots || !spots.length) return null;
    let best = null;
    let bestScore = Infinity;
    const tEye = { x: threatPos.x, y: (threatPos.y || 0) + 1.5, z: threatPos.z };
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const distBot = Math.hypot(sp.x - bot.x, sp.z - bot.z);
      if (distBot < 1.2 || distBot > 18.0) continue;
      const cEye = { x: sp.x, y: 1.5, z: sp.z };
      if (!map.hasLineOfSight(cEye, tEye, smokes)) {
        const score = distBot + Math.random() * 2.5;
        if (score < bestScore) { bestScore = score; best = sp; }
      }
    }
    return best;
  }

  // Detect live incoming HE grenade nearby (Hard/Expert environmental reaction!)
  function findNearbyHEDanger(bot, grenades, radius) {
    if (!grenades || !grenades.length) return null;
    let closest = null;
    let bestD = radius;
    for (let i = 0; i < grenades.length; i++) {
      const g = grenades[i];
      if (g.type !== 'he') continue;
      const d = Math.hypot(g.x - bot.x, g.z - bot.z);
      if (d < bestD) { bestD = d; closest = g; }
    }
    return closest;
  }

  // Pick a safe Deathmatch bot respawn point: far from player, NOT in direct player LOS, not overlapping another bot!
  function pickSafeBotDMSpawn(map, game, bots, selfBot) {
    const pPos = game.player.pos;
    const pEye = game.getPlayerEyePos();
    let best = map.dmSpawns[0];
    let bestScore = -Infinity;

    for (let s = 0; s < map.dmSpawns.length; s++) {
      const sp = map.dmSpawns[s];
      const distP = Vec3.distXZ(sp, pPos);
      if (distP < 12.0) continue;

      let crowded = false;
      for (let b = 0; b < bots.length; b++) {
        const other = bots[b];
        if (other !== selfBot && other.alive && Vec3.distXZ(sp, other) < 3.0) {
          crowded = true; break;
        }
      }
      if (crowded) continue;

      const spEye = { x: sp.x, y: (sp.y || 0) + 1.62, z: sp.z };
      const inPlayerLOS = game.player.alive && distP < 48 && map.hasLineOfSight(spEye, pEye, game.smokes);

      // Huge bonus for out-of-LOS safe spawns (never pop up right in front of the player!)
      let score = distP * 0.75 + Math.random() * 11.0;
      if (!inPlayerLOS) score += 85.0;
      if (distP > 18.0) score += 16.0;

      if (score > bestScore) {
        bestScore = score;
        best = sp;
      }
    }
    return best;
  }

  // Choose next waypoint avoiding the last 3 visited nodes (no repetitive ping-pong!)
  function pickNextSmartWaypoint(map, bot, focusPos, avoidSmoke) {
    const links = bot.targetWp.links;
    let bestId = links[0];
    let bestScore = -Infinity;
    for (let i = 0; i < links.length; i++) {
      const id = links[i];
      const wp = map.waypoints[id];
      let score = Math.random() * 14.0;
      const recIdx = bot.recentWps.indexOf(id);
      if (recIdx !== -1) score -= (recIdx + 1) * 18.0;
      if (bot.role === 'flank' && Math.abs(wp.x) > 15) score += 7.5;
      if (focusPos && bot.role === 'push') {
        const d = Math.hypot(wp.x - focusPos.x, wp.z - focusPos.z);
        score += Math.max(0, 28 - d) * 0.38;
      }
      if (avoidSmoke && avoidSmoke.length > 0) {
        for (let s = 0; s < avoidSmoke.length; s++) {
          const sm = avoidSmoke[s];
          if (Math.hypot(wp.x - sm.x, wp.z - sm.z) < sm.radius + 2.5) {
            score -= 22.0;
          }
        }
      }
      if (score > bestScore) { bestScore = score; bestId = id; }
    }
    bot.recentWps.push(bot.targetWp.id);
    if (bot.recentWps.length > 3) bot.recentWps.shift();
    return map.waypoints[bestId];
  }

  // Step physics for a single bot (shared by Aim Lab & Combat modes — guarantees zero wall clipping!)
  function stepBotPhysics(map, bot, moveX, moveZ, maxSpeed, dt) {
    bot.vx += (moveX - bot.vx) * Math.min(1, dt * 11);
    bot.vz += (moveZ - bot.vz) * Math.min(1, dt * 11);
    bot.vy -= 20.0 * dt;

    bot._pos.x = bot.x; bot._pos.y = bot.y; bot._pos.z = bot.z;
    bot._vel.x = bot.vx; bot._vel.y = bot.vy; bot._vel.z = bot.vz;
    const botOnGround = map.moveAndCollide(bot._pos, bot._vel, 0.42, bot.crouching ? 1.38 : 1.82, dt, 0.45);
    bot.isAirborne = !botOnGround && Math.abs(bot._vel.y) > 0.6;
    bot.x = bot._pos.x; bot.y = bot._pos.y; bot.z = bot._pos.z;
    bot.vx = bot._vel.x; bot.vy = bot._vel.y; bot.vz = bot._vel.z;

    const horizSpeed = Math.hypot(bot.vx, bot.vz);
    bot.moveFactor = clamp(horizSpeed / Math.max(1.0, maxSpeed), 0, 1);
    bot.walkCycle += dt * (3 + horizSpeed * 2.1);
  }

  // Dedicated Aim Lab Bot Controller (Static / Patrol / Random / Wave + Peaceful vs Return-Fire toggle!)
  function updateAimLabBot(bot, game, map, diff, pEye, dt) {
    const cfg = game.aimLab;
    const speedMult = cfg.speed || 1.0;
    const bMode = cfg.botMode || 'patrol';
    const effectiveMode = (bMode === 'wave') ? (bot.waveStyle || 'patrol') : bMode;
    const maxSpeed = 3.8 * speedMult;
    const range = map.aimRange;

    let moveX = 0, moveZ = 0;

    if (effectiveMode === 'static') {
      // Hold stationary aim drill stance
      moveX = 0; moveZ = 0;
    } else if (effectiveMode === 'patrol') {
      // Smooth patrol between Point A and Point B inside the firing range
      const tx = bot.patrolGoingB ? bot.patrolBx : bot.patrolAx;
      const tz = bot.patrolGoingB ? bot.patrolBz : bot.patrolAz;
      const dx = tx - bot.x, dz = tz - bot.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.6) {
        bot.patrolGoingB = !bot.patrolGoingB;
      } else {
        moveX = (dx / dist) * maxSpeed;
        moveZ = (dz / dist) * maxSpeed;
      }
    } else {
      // 'random': unpredictable 2D roaming & direction switches inside range bounds
      bot.randTimer -= dt;
      const dx = bot.randGoalX - bot.x, dz = bot.randGoalZ - bot.z;
      const dist = Math.hypot(dx, dz);
      if (bot.randTimer <= 0 || dist < 0.85) {
        bot.randGoalX = range.minX + 0.6 + Math.random() * (range.maxX - range.minX - 1.2);
        bot.randGoalZ = range.minZ + 0.4 + Math.random() * (range.maxZ - range.minZ - 0.8);
        // Keep a comfortable >= 5.5m buffer from player so bots never rush into camera face
        if (Math.hypot(bot.randGoalX - game.player.pos.x, bot.randGoalZ - game.player.pos.z) < 5.5) {
          bot.randGoalZ = range.maxZ - 0.8;
        }
        bot.randTimer = (0.75 + Math.random() * 1.1) / Math.max(0.5, speedMult);
      } else {
        moveX = (dx / dist) * maxSpeed * 1.05;
        moveZ = (dz / dist) * maxSpeed * 1.05;
      }
    }

    // Face player cleanly
    const targetYaw = Math.atan2(game.player.pos.x - bot.x, -(game.player.pos.z - bot.z));
    const deltaYaw = turnToward(bot, targetYaw, cfg.botPeaceful ? 8.5 : diff.aimSpeed, dt);

    // Optional Return-Fire Mode when Peaceful toggle is OFF!
    if (!cfg.botPeaceful && game.player.alive) {
      const eye = bot.getEyePos();
      const canSee = map.hasLineOfSight(eye, pEye, game.smokes);
      if (canSee) {
        if (bot.spotTimer === 0) {
          bot.currentReactDelay = diff.reactMin + Math.random() * (diff.reactMax - diff.reactMin);
        }
        bot.spotTimer += dt;
        bot.fireCooldown -= dt;
        bot.burstPause -= dt;
        if (bot.reloadTimer <= 0 && bot.spotTimer >= bot.currentReactDelay && Math.abs(deltaYaw) < 0.30) {
          if (bot.burstLeft <= 0 && bot.burstPause <= 0) {
            const span = Math.max(1, diff.burstMax - diff.burstMin + 1);
            bot.burstLeft = diff.burstMin + Math.floor(Math.random() * span);
            bot.burstPause = diff.burstCooldown + Math.random() * 0.35;
          }
          if (bot.burstLeft > 0 && bot.fireCooldown <= 0) {
            bot.burstLeft--;
            bot.ammo--;
            bot.fireCooldown = diff.shotInterval;
            fireBotShot(bot, { type: 'player', ref: game.player }, pEye, diff, game);
            if (bot.ammo <= 0) {
              bot.reloadTimer = 1.75;
              bot.burstLeft = 0;
            }
          }
        }
      } else {
        bot.spotTimer = 0;
      }
    } else {
      bot.spotTimer = 0;
      bot.burstLeft = 0;
    }

    stepBotPhysics(map, bot, moveX, moveZ, maxSpeed, dt);
  }

  function updateBots(bots, game, dt) {
    const map = game.map;
    const mode = game.mode;
    const smokes = game.smokes;
    const diff = getDifficultyConfig(game.settings.difficulty);
    const pEye = game.getPlayerEyePos();
    const navOut = { x: 0, z: 0 };

    // Determine which T bot should retrieve dropped C4 (only 1 closest alive T bot!)
    let droppedBombCollectorId = -1;
    if (mode === 'competitive' && game.bomb && game.bomb.dropped && !game.bomb.planted) {
      let bestD = Infinity;
      for (let i = 0; i < bots.length; i++) {
        const b = bots[i];
        if (!b.alive || b.team !== 'T') continue;
        const d = Math.hypot(b.x - game.bomb.x, b.z - game.bomb.z);
        if (d < bestD) { bestD = d; droppedBombCollectorId = b.id; }
      }
    }

    // Check Aim Lab Wave Mode clear status
    let aliveCount = 0;

    for (let idx = 0; idx < bots.length; idx++) {
      const bot = bots[idx];
      if (bot.hitFlash > 0) bot.hitFlash = Math.max(0, bot.hitFlash - dt);
      if (bot.muzzleFlash > 0) bot.muzzleFlash = Math.max(0, bot.muzzleFlash - dt);
      if (bot.shootKick > 0) bot.shootKick = Math.max(0, bot.shootKick - dt * 7.5);
      if (bot.blindTimer > 0) bot.blindTimer = Math.max(0, bot.blindTimer - dt);
      if (bot.radarRevealTimer > 0) bot.radarRevealTimer = Math.max(0, bot.radarRevealTimer - dt);
      if (bot.lastSeenTimer > 0) bot.lastSeenTimer = Math.max(0, bot.lastSeenTimer - dt);
      if (bot.alertTimer > 0) bot.alertTimer = Math.max(0, bot.alertTimer - dt);
      if (bot.coverCooldown > 0) bot.coverCooldown = Math.max(0, bot.coverCooldown - dt);
      if (bot.smokeRotateTimer > 0) bot.smokeRotateTimer = Math.max(0, bot.smokeRotateTimer - dt);
      bot.crouching = false;

      if (bot.reloadTimer > 0) {
        bot.reloadTimer -= dt;
        if (bot.reloadTimer <= 0) {
          bot.reloadTimer = 0;
          bot.ammo = 25;
        }
      }

      if (!bot.alive) {
        bot.deadTimer += dt;
        if (mode === 'deathmatch') {
          bot.respawnTimer -= dt;
          if (bot.respawnTimer <= 0) {
            const safeSpawn = pickSafeBotDMSpawn(map, game, bots, bot);
            bot.respawnAt(safeSpawn);
          }
        } else if (mode === 'practice' && game.aimLab && game.aimLab.category === 'bots') {
          // In Wave mode, bots stay dead until the whole wave is cleared!
          if (game.aimLab.botMode !== 'wave') {
            bot.respawnTimer -= dt;
            if (bot.respawnTimer <= 0) {
              const sp = game.getAimLabBotSpawn ? game.getAimLabBotSpawn(idx) : bot.homePos;
              bot.respawnAt(sp);
            }
          }
        }
        continue;
      }

      aliveCount++;

      // Flashbang Blinded Stagger Behavior (Environmental reaction!)
      if (bot.blindTimer > 0) {
        bot.burstLeft = 0;
        bot.cachedEnemy = null;
        bot.yaw += dt * 1.45 * bot.strafeDir;
        stepBotPhysics(map, bot, bot.vx * 0.4, bot.vz * 0.4, diff.moveSpeed, dt);
        bot.moveFactor = 0.15;
        continue;
      }

      // Aim Lab Practice Mode Bot Modes (Static / Patrol / Random / Wave + Peaceful Toggle)
      if (mode === 'practice') {
        if (game.aimLab && game.aimLab.category === 'bots') {
          updateAimLabBot(bot, game, map, diff, pEye, dt);
        }
        continue;
      }

      if (game.inFreezeTime) {
        bot.moveFactor = 0;
        continue;
      }

      // Throttled 10Hz Enemy Visibility Scan
      bot.aiScanTimer -= dt;
      if (bot.aiScanTimer <= 0) {
        bot.aiScanTimer = 0.10;
        const eye = bot.getEyePos();
        let found = null;
        let bestDist = Infinity;

        if (bot.team !== game.player.team && game.player.alive) {
          const d = Vec3.dist(eye, pEye);
          if (d < 58 && map.hasLineOfSight(eye, pEye, smokes)) {
            found = { type: 'player', ref: game.player };
            bestDist = d;
          }
        }

        if (mode === 'competitive') {
          for (let j = 0; j < bots.length; j++) {
            const other = bots[j];
            if (!other.alive || other.team === bot.team) continue;
            const oEye = other.getEyePos();
            const d = Vec3.dist(eye, oEye);
            if (d < bestDist && d < 54 && map.hasLineOfSight(eye, oEye, smokes)) {
              found = { type: 'bot', ref: other };
              bestDist = d;
            }
          }
        }

        // Roll tier-specific reaction delay upon acquiring a new target
        if (found && !bot.cachedEnemy) {
          bot.spotTimer = 0;
          bot.currentReactDelay = diff.reactMin + Math.random() * (diff.reactMax - diff.reactMin);
        }

        // Smoke environmental reaction: if we just lost sight of an enemy because of a smoke cloud, rotate!
        if (!found && bot.cachedEnemy && diff.canReactSmoke && smokes.length > 0) {
          const prevPos = bot.cachedEnemy.type === 'player' ? pEye : bot.cachedEnemy.ref.getEyePos();
          const clearWithoutSmoke = map.hasLineOfSight(eye, prevPos, null);
          if (clearWithoutSmoke) {
            bot.smokeRotateTimer = 2.6;
            bot.role = 'flank';
            if (bot.targetWp) bot.targetWp = pickNextSmartWaypoint(map, bot, null, smokes);
          }
        }

        // Hard & Expert Squad Coordination: share target callouts across team!
        if (found && !bot.cachedEnemy && mode === 'competitive' && diff.canCoordinate) {
          const spotX = found.type === 'player' ? game.player.pos.x : found.ref.x;
          const spotZ = found.type === 'player' ? game.player.pos.z : found.ref.z;
          for (let j = 0; j < bots.length; j++) {
            const mate = bots[j];
            if (mate !== bot && mate.alive && mate.team === bot.team && Vec3.distXZ(mate, bot) < diff.calloutDist) {
              mate.alertTo(spotX, spotZ, diff.id === 'expert' ? 3.2 : 2.2);
              if (diff.id === 'expert' && mate.role === 'push' && !mate.cachedEnemy) {
                mate.targetWp = map.waypoints[map.getNextPathWp(map.findClosestWpId(mate.x, mate.z), map.findClosestWpId(spotX, spotZ))];
              }
            }
          }
        }

        bot.cachedEnemy = found;
      }

      let enemy = bot.cachedEnemy;
      let enemyPos = null;
      if (enemy) {
        if (enemy.type === 'player') {
          if (game.player.alive) enemyPos = pEye;
          else { enemy = null; bot.cachedEnemy = null; }
        } else {
          if (enemy.ref.alive) enemyPos = enemy.ref.getEyePos();
          else { enemy = null; bot.cachedEnemy = null; }
        }
      }

      const maxSpeed = diff.moveSpeed;
      let moveX = 0, moveZ = 0;
      let stateHandled = false;

      // PRIORITY 0 (Hard/Expert): Environmental HE Grenade Evade!
      if (diff.canDodgeHE) {
        const heDanger = findNearbyHEDanger(bot, game.grenades, diff.id === 'expert' ? 11.0 : 9.2);
        if (heDanger) {
          const ex = bot.x - heDanger.x;
          const ez = bot.z - heDanger.z;
          const ed = Math.hypot(ex, ez) || 1;
          moveX = (ex / ed) * maxSpeed * 1.10;
          moveZ = (ez / ed) * maxSpeed * 1.10;
          turnToward(bot, Math.atan2(moveX, -moveZ), 10.5, dt);
          bot.bombActionTimer = 0;
          stateHandled = true;
        }
      }

      // PRIORITY 1: COMPETITIVE 5V5 C4 OBJECTIVE LOGIC (True BFS Shortest-Path Routing!)
      if (!stateHandled && mode === 'competitive' && game.bomb && !enemy) {
        const bomb = game.bomb;

        // 1A. Dropped C4 Recovery (nearest T bot retrieves dropped C4!)
        if (bot.team === 'T' && bomb.dropped && !bomb.planted && bot.id === droppedBombCollectorId) {
          const distD = Math.hypot(bomb.x - bot.x, bomb.z - bot.z);
          if (distD < 1.6) {
            bomb.dropped = false;
            bomb.carrier = bot;
            bot.hasBomb = true;
          } else {
            navOut.x = 0; navOut.z = 0;
            navigateToward(map, bot, bomb.x, bomb.z, maxSpeed * 1.04, dt, navOut, smokes, null);
            moveX = navOut.x; moveZ = navOut.z;
          }
          stateHandled = true;
        }
        // 1B. T Bomb Carrier: BFS route to target bombsite & plant C4!
        else if (bot.team === 'T' && bot.hasBomb && !bomb.planted) {
          const site = map.bombSites[bot.targetSite] || map.bombSites.A;
          const distS = Math.hypot(site.plantX - bot.x, site.plantZ - bot.z);
          if (distS < 2.6 && map.getBombSiteAt(bot.x, bot.z)) {
            bot.crouching = true;
            bot.bombActionTimer += dt;
            if (Math.floor(bot.bombActionTimer * 3) !== Math.floor((bot.bombActionTimer - dt) * 3)) {
              if (Vec3.distXZ(bot, game.player.pos) < 26) game.audio.playC4Keypad();
            }
            if (bot.bombActionTimer >= 3.2) {
              bot.hasBomb = false;
              bot.bombActionTimer = 0;
              game.plantC4At(bot.x, bot.y, bot.z, map.getBombSiteAt(bot.x, bot.z), bot);
            }
            stateHandled = true;
          } else {
            bot.bombActionTimer = 0;
            navOut.x = 0; navOut.z = 0;
            const preAim = (diff.canPreAim && bot.alertTimer > 0) ? { x: bot.alertX, z: bot.alertZ } : null;
            navigateToward(map, bot, site.plantX, site.plantZ, maxSpeed, dt, navOut, smokes, preAim);
            moveX = navOut.x; moveZ = navOut.z;
            stateHandled = true;
          }
        }
        // 1C. CT Bot Retake & Defuse when C4 is planted (BFS from ANYWHERE on map!)
        else if (bot.team === 'CT' && bomb.planted) {
          const dxB = bomb.x - bot.x, dzB = bomb.z - bot.z;
          const distB = Math.hypot(dxB, dzB);
          if (distB < 2.3 && !game.playerDefusing) {
            bot.crouching = true;
            turnToward(bot, Math.atan2(dxB, -dzB), 8.0, dt);
            bot.bombActionTimer += dt;
            if (bot.bombActionTimer >= 7.0) {
              bot.bombActionTimer = 0;
              game.completeC4Defuse(bot);
            }
            stateHandled = true;
          } else {
            bot.bombActionTimer = 0;
            navOut.x = 0; navOut.z = 0;
            const lookThreat = (diff.canPreAim && bot.alertTimer > 0) ? { x: bot.alertX, z: bot.alertZ } : null;
            navigateToward(map, bot, bomb.x, bomb.z, maxSpeed * 1.03, dt, navOut, smokes, lookThreat);
            moveX = navOut.x; moveZ = navOut.z;
            stateHandled = true;
          }
        }
        // 1D. T Post-Plant Defense: hold perimeter around planted C4!
        else if (bot.team === 'T' && bomb.planted) {
          const distB = Math.hypot(bomb.x - bot.x, bomb.z - bot.z);
          if (distB > 13.5) {
            navOut.x = 0; navOut.z = 0;
            navigateToward(map, bot, bomb.x, bomb.z, maxSpeed, dt, navOut, smokes, null);
            moveX = navOut.x; moveZ = navOut.z;
            stateHandled = true;
          }
        }
      } else {
        bot.bombActionTimer = 0;
      }

      // Trigger Tactical Cover-Seek (Normal / Hard / Expert only — Easy bots fight in the open!)
      const wantsCover = !stateHandled && diff.canUseCover &&
        (bot.reloadTimer > 0 || (bot.hp < 55 && enemy)) && !bot.coverTarget && bot.coverCooldown <= 0;
      if (wantsCover && Math.random() < diff.coverChance) {
        const threat = enemyPos || { x: bot.alertX || game.player.pos.x, y: 0, z: bot.alertZ || game.player.pos.z };
        const spot = findNearestSafeCover(map, bot, threat, smokes);
        if (spot) {
          bot.coverTarget = spot;
          bot.coverHideTimer = 1.0 + Math.random() * 0.8;
          bot.coverCooldown = 5.5;
        }
      }

      // STATE 1: Sprinting behind cover / Hiding to reload & peek
      if (stateHandled) {
        // Movement already computed
      } else if (bot.coverTarget) {
        const dxC = bot.coverTarget.x - bot.x;
        const dzC = bot.coverTarget.z - bot.z;
        const distC = Math.hypot(dxC, dzC);
        if (distC > 1.2) {
          moveX = (dxC / distC) * maxSpeed * 1.05;
          moveZ = (dzC / distC) * maxSpeed * 1.05;
          const lookX = enemyPos ? enemyPos.x : bot.coverTarget.peekX;
          const lookZ = enemyPos ? enemyPos.z : bot.coverTarget.peekZ;
          turnToward(bot, Math.atan2(lookX - bot.x, -(lookZ - bot.z)), diff.aimSpeed, dt);
        } else {
          bot.coverHideTimer -= dt;
          turnToward(bot, Math.atan2(bot.coverTarget.peekX - bot.x, -(bot.coverTarget.peekZ - bot.z)), diff.aimSpeed, dt);
          if (bot.coverHideTimer <= 0 && bot.reloadTimer <= 0) {
            bot.lastSeenX = bot.coverTarget.peekX;
            bot.lastSeenZ = bot.coverTarget.peekZ;
            bot.lastSeenTimer = 1.2;
            bot.coverTarget = null;
          }
        }
      }
      // STATE 2: Active CS2 Engagement (Counter-Strafe Bursts + Hard/Expert Crouch Spray)
      else if (enemy && enemyPos) {
        bot.lastSeenX = enemyPos.x;
        bot.lastSeenZ = enemyPos.z;
        bot.lastSeenTimer = 2.4;
        bot.alertTimer = 0;
        bot.holdAngleTimer = 0;

        const targetYaw = Math.atan2(enemyPos.x - bot.x, -(enemyPos.z - bot.z));
        const deltaYaw = turnToward(bot, targetYaw, diff.aimSpeed, dt);

        bot.spotTimer += dt;
        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeDir = Math.random() < diff.strafeChance ? (Math.random() > 0.5 ? 1 : -1) : 0;
          bot.strafeTimer = 0.34 + Math.random() * 0.50;
        }

        const enemyDistXZ = Math.hypot(enemyPos.x - bot.x, enemyPos.z - bot.z);
        const firingNow = bot.burstLeft > 0;

        // Hard & Expert: crouch-commit during mid-range bursts for tighter recoil control!
        if (diff.canCrouchShoot && firingNow && enemyDistXZ > 8.5 && enemyDistXZ < 28.0) {
          bot.crouching = true;
        } else if ((!firingNow || enemyDistXZ < 7.5) && bot.strafeDir !== 0) {
          const rx = Math.cos(bot.yaw), rz = Math.sin(bot.yaw);
          const strafeSpd = firingNow ? maxSpeed * 0.44 : maxSpeed * 0.80;
          moveX = rx * bot.strafeDir * strafeSpd;
          moveZ = rz * bot.strafeDir * strafeSpd;
        }

        bot.fireCooldown -= dt;
        bot.burstPause -= dt;
        if (bot.reloadTimer <= 0 && bot.spotTimer >= bot.currentReactDelay && Math.abs(deltaYaw) < 0.28) {
          if (bot.burstLeft <= 0 && bot.burstPause <= 0) {
            const span = Math.max(1, diff.burstMax - diff.burstMin + 1);
            bot.burstLeft = diff.burstMin + Math.floor(Math.random() * span);
            bot.burstPause = diff.burstCooldown + Math.random() * 0.35;
          }
          if (bot.burstLeft > 0 && bot.fireCooldown <= 0) {
            bot.burstLeft--;
            bot.ammo--;
            bot.fireCooldown = bot.weaponId === 'mp9' ? Math.max(0.08, diff.shotInterval * 0.75) : diff.shotInterval;
            fireBotShot(bot, enemy, enemyPos, diff, game);
            if (bot.ammo <= 0) {
              bot.reloadTimer = 1.75;
              bot.burstLeft = 0;
            }
          }
        }
      }
      // STATE 3: Last-Known Enemy Corner Hold & Tactical Push
      else if (bot.lastSeenTimer > 0 && bot.smokeRotateTimer <= 0) {
        bot.burstLeft = 0;
        const dxL = bot.lastSeenX - bot.x;
        const dzL = bot.lastSeenZ - bot.z;
        const distL = Math.hypot(dxL, dzL);
        turnToward(bot, Math.atan2(dxL, -dzL), diff.aimSpeed, dt);
        if (distL > 4.5 && bot.lastSeenTimer < 1.35) {
          navOut.x = 0; navOut.z = 0;
          navigateToward(map, bot, bot.lastSeenX, bot.lastSeenZ, maxSpeed * 0.68, dt, navOut, smokes, { x: bot.lastSeenX, z: bot.lastSeenZ });
          moveX = navOut.x; moveZ = navOut.z;
        }
      }
      // STATE 4: Holding a Tactical Chokepoint Angle (Normal / Hard / Expert)
      else if (diff.canHoldAngles && bot.holdAngleTimer > 0) {
        bot.holdAngleTimer -= dt;
        bot.holdScanPhase += dt * 1.4;
        const baseYaw = Math.atan2(-bot.x, bot.z);
        const desiredYaw = baseYaw + Math.sin(bot.holdScanPhase) * 0.42;
        turnToward(bot, desiredYaw, 3.8, dt);
      }
      // STATE 5: Multi-Area BFS Patrol / Alert Investigation / Flanking
      else {
        bot.spotTimer = Math.max(0, bot.spotTimer - dt * 2);
        bot.burstLeft = 0;

        // Hard & Expert bots actively investigate gunshot/callout alerts using BFS pathfinding!
        if (diff.canPreAim && bot.alertTimer > 0.3 && bot.smokeRotateTimer <= 0) {
          navOut.x = 0; navOut.z = 0;
          navigateToward(map, bot, bot.alertX, bot.alertZ, maxSpeed * 0.94, dt, navOut, smokes, { x: bot.alertX, z: bot.alertZ });
          moveX = navOut.x; moveZ = navOut.z;
        } else {
          if (!bot.targetWp) bot.targetWp = pickClosestWaypoint(map, bot.x, bot.z);

          const dx = bot.targetWp.x - bot.x;
          const dz = bot.targetWp.z - bot.z;
          const dist = Math.hypot(dx, dz);

          // Anti-stuck detector
          bot.stuckTimer += dt;
          if (bot.stuckTimer >= 0.55) {
            const moved = Math.hypot(bot.x - bot.lastCheckX, bot.z - bot.lastCheckZ);
            bot.lastCheckX = bot.x;
            bot.lastCheckZ = bot.z;
            bot.stuckTimer = 0;
            if (moved < 0.35 && bot.targetWp) {
              bot.targetWp = pickNextSmartWaypoint(map, bot, null, diff.canReactSmoke ? smokes : null);
            }
          }

          if (dist < 2.0) {
            if (diff.canHoldAngles && Math.random() < diff.holdChance * 0.55 && Math.abs(bot.z) < 22) {
              bot.holdAngleTimer = 1.8 + Math.random() * 1.8;
            }
            const focus = (mode === 'competitive' && game.bomb && game.bomb.planted)
              ? { x: game.bomb.x, z: game.bomb.z }
              : (bot.alertTimer > 0 ? { x: bot.alertX, z: bot.alertZ } : (game.player.alive ? game.player.pos : null));
            bot.targetWp = pickNextSmartWaypoint(map, bot, focus, diff.canReactSmoke ? smokes : null);
            if (Math.random() < 0.25) bot.role = bot.role === 'flank' ? 'push' : 'flank';
          } else {
            const nx = dx / dist, nz = dz / dist;
            moveX = nx * maxSpeed;
            moveZ = nz * maxSpeed;
            let desiredYaw = Math.atan2(nx, -nz);
            if (bot.alertTimer > 0) {
              desiredYaw = Math.atan2(bot.alertX - bot.x, -(bot.alertZ - bot.z));
            }
            turnToward(bot, desiredYaw, 7.5, dt);
          }
        }
      }

      stepBotPhysics(map, bot, moveX, moveZ, maxSpeed, dt);
    }

    // Trigger next wave in Aim Lab Wave Mode once every bot in the wave is eliminated!
    if (mode === 'practice' && game.aimLab && game.aimLab.category === 'bots' &&
        game.aimLab.botMode === 'wave' && bots.length > 0 && aliveCount === 0) {
      if (game.onAimWaveCleared) game.onAimWaveCleared();
    }
  }

  function fireBotShot(bot, enemy, targetPos, diff, game) {
    bot.muzzleFlash = 0.06;
    bot.shootKick = 1.0;
    bot.radarRevealTimer = 2.4;

    const muzzle = {
      x: bot.x + Math.sin(bot.yaw) * 0.65,
      y: bot.y + (bot.crouching ? 1.05 : 1.32),
      z: bot.z - Math.cos(bot.yaw) * 0.65
    };

    const distToPlayer = Vec3.dist(muzzle, game.player.pos);
    const atten = clamp(1.0 - distToPlayer / 64, 0.05, 0.68);
    game.audio.playShot(bot.weaponId, atten);

    const aimPoint = { x: targetPos.x, y: targetPos.y - 0.16, z: targetPos.z };
    const rawDir = Vec3.normalize(Vec3.sub(aimPoint, muzzle));
    const crouchSpreadScale = bot.crouching ? 0.72 : 1.0;
    const spreadRad = diff.spreadDeg * crouchSpreadScale * global.Math3D.DEG2RAD;
    const sp = global.Math3D.randSpread();
    const dir = Vec3.normalize({
      x: rawDir.x + sp.x * spreadRad,
      y: rawDir.y + sp.y * spreadRad * 0.85,
      z: rawDir.z + (Math.random() - 0.5) * spreadRad * 0.6
    });

    const wallHit = game.map.raycast(muzzle, dir, 75);
    const maxT = wallHit ? wallHit.t : 75;

    if (enemy.type === 'player' && game.player.alive) {
      const pEye = game.getPlayerEyePos();
      const pHit = global.Math3D.rayAABB(
        muzzle, dir,
        game.player.pos.x - 0.36, game.player.pos.y, game.player.pos.z - 0.36,
        game.player.pos.x + 0.36, pEye.y + 0.16, game.player.pos.z + 0.36,
        maxT
      );
      if (pHit) {
        const isHS = pHit.point.y > pEye.y - 0.14;
        const baseDmg = isHS ? 46 : 20;
        game.damagePlayer(Math.round(baseDmg * diff.dmgScale), bot, isHS);
        game.renderer.addTracer(muzzle, pHit.point, [1.0, 0.55, 0.25, 0.85]);
        return;
      }
    } else if (enemy.type === 'bot' && enemy.ref.alive) {
      const bHit = enemy.ref.raycastHitbox(muzzle, dir, maxT);
      if (bHit) {
        const dmg = global.Weapons.computeDamage(bot.weaponId, bHit.zone, enemy.ref.armor > 0, bHit.t);
        const killed = enemy.ref.takeDamage(Math.round(dmg.hpDmg * diff.dmgScale), dmg.armorDmg, bot);
        game.renderer.spawnImpactSparks(bHit.point, bHit.normal, bHit.zone === 'head' ? 'headshot' : 'blood');
        game.renderer.addTracer(muzzle, bHit.point, [1.0, 0.72, 0.32, 0.8]);
        if (killed) {
          bot.kills++;
          if (bHit.zone === 'head') bot.headshots++;
          if (game.onBotKilledDropBomb) game.onBotKilledDropBomb(enemy.ref);
          game.pushKillFeed(bot.name, bot.team, enemy.ref.name, enemy.ref.team, bot.weaponId, bHit.zone === 'head', false, false);
        }
        return;
      }
    }

    const endPt = wallHit ? wallHit.point : Vec3.add(muzzle, Vec3.scale(dir, 55));
    game.renderer.addTracer(muzzle, endPt, [1.0, 0.72, 0.34, 0.75]);
    if (wallHit) {
      game.renderer.addDecal(wallHit.point, wallHit.normal, wallHit.material === 'target');
    }
  }

  global.Bots = { Bot, BOT_NAMES_CT, BOT_NAMES_T, DIFFICULTY, normalizeDifficulty, getDifficultyConfig, updateBots };
})(window);
