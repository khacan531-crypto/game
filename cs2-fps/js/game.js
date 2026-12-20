/* =========================================================
   STRIKE 2 — Core CS2 FPS Engine
   - Full CS2 Economy (Pistol Round $800, Loss Streak $1400-$3400, Kill Rewards, $16k Cap)
   - Complete Competitive 5v5 (CT/T Side Select, Buy Window, C4 Plant/Defuse, Spectate)
   - Categorized CS2 Armory with SVG Weapon Art & 3-State Status Badges
   - Raw Mouse Input, CS2 Aim-Punch Recoil, A-02 Wood Wallbang, Safe Respawn & Low-HP Alert
   ========================================================= */
(function (global) {
  'use strict';

  const { Math3D, Weapons, GameMap, Bots, Renderer3D, SoundEngine } = global;
  const { Vec3, clamp, lerp, DEG2RAD, RAD2DEG } = Math3D;

  const UNITS_PER_METER = 40.0;
  const GRAVITY = 19.6;
  const JUMP_VEL = 6.85;
  const EYE_STAND = 1.66;
  const EYE_CROUCH = 1.18;
  const PLAYER_RADIUS = 0.42;
  const SPAWN_PROT_DURATION = 2.5;
  const SPAWN_PROT_MOVE_GRACE = 0.8;
  const MAX_MONEY = 16000;
  const LOSS_BONUS_TABLE = [1400, 1900, 2400, 2900, 3400];
  const COMP_WIN_ROUNDS = 7;

  class Strike2Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.xhairCanvas = document.getElementById('crosshair-canvas');
      this.xhairCtx = this.xhairCanvas.getContext('2d');
      this.radarCanvas = document.getElementById('radar-canvas');
      this.radarCtx = this.radarCanvas.getContext('2d');

      this.renderer = new Renderer3D(this.canvas);
      this.audio = new SoundEngine();
      this.map = GameMap.createDustArena();
      this.renderer.buildWorldGeometry(this.map.boxes);

      // Game State
      this.started = false;
      this.paused = true;
      this.buyOpen = false;
      this.aimConfigOpen = false;
      this.aimSummaryOpen = false;
      this.mode = 'deathmatch';
      this.compSide = 'CT'; // 'CT' | 'T'
      this.practiceBehavior = 'strafe';

      // Professional Aim & Spray Lab Configuration & Live Session State
      this.aimLab = {
        category: 'targets',   // 'targets' | 'bots' | 'spray'
        targetMode: 'static',  // 'static' | 'moving' | 'random'
        targetCount: 4,
        targetSpeed: 1.0,
        botMode: 'patrol',     // 'static' | 'patrol' | 'random' | 'wave'
        botCount: 4,
        botSpeed: 1.0,
        speed: 1.0,
        botPeaceful: true,
        duration: 60           // 30 | 60 | 0 (Free)
      };
      this.aimTargets = [];
      this.aimSession = {
        active: false,
        startedAt: 0,
        lastHitAt: 0,
        elapsed: 0,
        duration: 60,
        timeLeft: 60,
        score: 0,
        shotsFired: 0,
        shotsHit: 0,
        shotsMissed: 0,
        kills: 0,
        crits: 0,
        reactionTimes: [],
        wave: 1
      };
      this._wavePending = false;
      this._waveTimer = null;
      this.inFreezeTime = false;
      this.freezeTimer = 0;
      this.buyWindowTimer = 0;
      this.roundOverTimer = 0;
      this.roundTimer = 115;
      this.roundNumber = 1;
      this.scoreCT = 0;
      this.scoreT = 0;
      this.lossStreakCT = 0;
      this.lossStreakT = 0;

      // Competitive C4 Bomb State
      this.bomb = {
        planted: false,
        dropped: false,
        site: null,
        x: 0, y: 0, z: 0,
        timer: 40.0,
        beepAccum: 0,
        ledOn: false,
        ledTimer: 0,
        wasPlantedThisRound: false
      };
      this.playerPlanting = false;
      this.playerPlantProgress = 0;
      this.playerDefusing = false;
      this.playerDefuseProgress = 0;
      this.c4BeepTick = 0;
      this.spectateBotId = null;

      // Settings
      this.settings = {
        quality: 'medium',
        sens: 1.0,
        fov: 90,
        volume: 0.75,
        xhairMode: 'follow',
        xhairColor: '#2eff6b',
        difficulty: 'normal',
        showTelemetry: true,
        showHints: true,
        showSprayGuide: true
      };

      // Input State
      this.keys = {};
      this.mouseDown = false;
      this.pointerLocked = false;
      this.draggingFallback = false;
      this.pendingMouseX = 0;
      this.pendingMouseY = 0;

      // Player State
      this.player = {
        name: 'YOU',
        team: 'CT',
        pos: { x: 0, y: 0, z: -41 },
        vel: { x: 0, y: 0, z: 0 },
        yaw: Math.PI,
        pitch: 0,
        eyeHeight: EYE_STAND,
        stepSmoothY: 0,
        landingDip: 0,
        wasOnGround: true,
        fovDynamicOffset: 0,
        onGround: true,
        crouching: false,
        walking: false,
        hp: 100,
        armor: 100,
        hasHelmet: true,
        hasDefuseKit: false,
        hasBomb: false,
        money: 16000,
        alive: true,
        survivedLastRound: false,
        spawnProtTimer: 0,
        spawnProtMoved: false,
        spawnProtMoveLeft: 0,
        respawnTimer: 0,
        kills: 0,
        deaths: 0,
        headshots: 0,
        roundKills: 0,
        roundKillHS: [],
        footstepDist: 0,
        heartbeatTimer: 0,

        // Weapons & Utility Inventory (Slots 1..7)
        slots: { 1: 'ak47', 2: 'deagle', 3: 'knife', 4: 'hegrenade', 5: 'flashbang', 6: 'smokegrenade', 7: 'c4' },
        activeSlot: 1,
        lastSlot: 2,
        lastGunSlot: 1,
        ammo: {},
        reserve: {},
        grenades: { he: 1, flash: 2, smoke: 1 },

        // CS2 Recoil & Animation State
        fireCooldown: 0,
        shotIndex: 0,
        timeSinceShot: 10,
        fireBloom: 0,
        recoilPitchDeg: 0,
        recoilYawDeg: 0,
        aimPunchPitch: 0,
        aimPunchYaw: 0,
        kickSnapPitch: 0,
        damagePunchPitch: 0,
        screenShake: 0,
        flashBlind: 0,
        scopeLevel: 0,
        pendingScope: false,

        reloading: false,
        reloadElapsed: 0,
        reloadSoundStage: 0,
        drawTimer: 0,
        inspectTimer: 0,
        muzzleFlash: 0,
        kickZ: 0,
        kickPitch: 0,
        boltSlide: 0,
        slashSwing: 0,
        swayX: 0, swayY: 0, swayYaw: 0,
        bobPhase: 0,
        hitConfirmTimer: 0,
        hitConfirmHS: false,
        _eye: { x: 0, y: 0, z: 0 }
      };

      this.bots = [];
      this.grenades = [];
      this.smokes = [];

      this.radarBgCanvas = null;
      this.radarScale = 1.55;
      this.radarTimer = 0;
      this._uiCache = {
        vel: '', stance: '', acc: '', accCls: '', zone: '', timer: '',
        aliveCT: '', aliveT: '', flashOp: '', spText: '', spSub: '',
        reloadStage: '', buyPill: '', bombText: '', c4Label: '', specTxt: '',
        aimScore: '', aimHits: '', aimAcc: '', aimRt: '', aimWave: '', aimTime: ''
      };
      this.menuOrbitAngle = 0;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.fpsDisplay = 60;
      this.lastTime = performance.now();

      this.cacheDOM();
      this.buildStaticRadarCache();
      this.bindEvents();
      this.buildBuyMenu();
      this.resetInventory('ak47', 'deagle');

      requestAnimationFrame((t) => this.loop(t));
    }

    cacheDOM() {
      this.dom = {
        hud: document.getElementById('hud'),
        menuOverlay: document.getElementById('menu-overlay'),
        buyOverlay: document.getElementById('buy-overlay'),
        scoreboardOverlay: document.getElementById('scoreboard-overlay'),
        scopeOverlay: document.getElementById('scope-overlay'),
        scopeLens: document.querySelector('.scope-lens'),
        flashOverlay: document.getElementById('flash-overlay'),
        spawnProtAura: document.getElementById('spawn-prot-aura'),
        lowHpWarning: document.getElementById('low-hp-warning'),
        spawnProtPill: document.getElementById('spawn-prot-pill'),
        spText: document.getElementById('sp-text'),
        spSub: document.getElementById('sp-sub'),
        spFill: document.getElementById('sp-fill'),
        damageVignette: document.getElementById('damage-vignette'),
        hitDirContainer: document.getElementById('hit-direction-container'),
        deathOverlay: document.getElementById('death-overlay'),
        deathKiller: document.getElementById('death-killer'),
        deathRespawn: document.getElementById('death-respawn'),
        roundBanner: document.getElementById('round-banner'),
        roundBannerTitle: document.getElementById('round-banner-title'),
        roundBannerSub: document.getElementById('round-banner-sub'),
        reloadBarWrap: document.getElementById('reload-bar-wrap'),
        reloadLabel: document.getElementById('reload-label'),
        reloadFill: document.getElementById('reload-fill'),
        hitFeedback: document.getElementById('hit-feedback'),
        c4ActionWrap: document.getElementById('c4-action-wrap'),
        c4ActionLabel: document.getElementById('c4-action-label'),
        c4ProgressTrack: document.getElementById('c4-progress-track'),
        c4ProgressFill: document.getElementById('c4-progress-fill'),
        bombAlertBar: document.getElementById('bomb-alert-bar'),
        bombAlertText: document.getElementById('bomb-alert-text'),
        buyTimePill: document.getElementById('buy-time-pill'),
        spectatePill: document.getElementById('spectate-pill'),
        econToast: document.getElementById('econ-toast'),
        practiceToolbar: document.getElementById('practice-toolbar'),
        aimStatsHud: document.getElementById('aim-stats-hud'),
        aimStatScore: document.getElementById('aim-stat-score'),
        aimStatHits: document.getElementById('aim-stat-hits'),
        aimStatAcc: document.getElementById('aim-stat-acc'),
        aimStatRt: document.getElementById('aim-stat-rt'),
        aimStatWave: document.getElementById('aim-stat-wave'),
        aimStatTime: document.getElementById('aim-stat-time'),
        aimConfigOverlay: document.getElementById('aim-config-overlay'),
        aimSummaryOverlay: document.getElementById('aim-summary-overlay'),
        aimPanelTargets: document.getElementById('aim-panel-targets'),
        aimPanelBots: document.getElementById('aim-panel-bots'),
        aimPanelSpray: document.getElementById('aim-panel-spray'),
        sumModeDesc: document.getElementById('sum-mode-desc'),
        sumGrade: document.getElementById('sum-grade'),
        sumScore: document.getElementById('sum-score'),
        sumKills: document.getElementById('sum-kills'),
        sumHitMiss: document.getElementById('sum-hit-miss'),
        sumAcc: document.getElementById('sum-acc'),
        sumCrit: document.getElementById('sum-crit'),
        sumRtAvg: document.getElementById('sum-rt-avg'),
        sumRtBest: document.getElementById('sum-rt-best'),
        sumDuration: document.getElementById('sum-duration'),
        aliveStrip: document.getElementById('alive-strip'),
        aliveCT: document.getElementById('alive-ct'),
        aliveT: document.getElementById('alive-t'),
        roundNumPill: document.getElementById('round-num-pill'),
        scoreCT: document.getElementById('score-ct'),
        scoreT: document.getElementById('score-t'),
        timerBox: document.getElementById('timer-box'),
        roundTimer: document.getElementById('round-timer'),
        modeBadge: document.getElementById('mode-badge'),
        zoneLabel: document.getElementById('zone-label'),
        killFeed: document.getElementById('kill-feed'),
        killCards: Array.from(document.querySelectorAll('.kill-card')),
        vitalCard: document.getElementById('vital-card'),
        hp: document.getElementById('hud-hp'),
        hpBar: document.getElementById('hud-hp-bar'),
        armor: document.getElementById('hud-armor'),
        armorBar: document.getElementById('hud-armor-bar'),
        badgeHelmet: document.getElementById('badge-helmet'),
        badgeKit: document.getElementById('badge-kit'),
        badgeC4: document.getElementById('badge-c4'),
        money: document.getElementById('hud-money'),
        lossBadge: document.getElementById('hud-loss-badge'),
        buyMoney: document.getElementById('buy-money'),
        buyEconSub: document.getElementById('buy-econ-sub'),
        buyWindowBadge: document.getElementById('buy-window-badge'),
        buyCatPistols: document.getElementById('buy-cat-pistols'),
        buyCatMidtier: document.getElementById('buy-cat-midtier'),
        buyCatRifles: document.getElementById('buy-cat-rifles'),
        buyCatGear: document.getElementById('buy-cat-gear'),
        nadeHeCount: document.getElementById('nade-he-count'),
        nadeFlashCount: document.getElementById('nade-flash-count'),
        nadeSmokeCount: document.getElementById('nade-smoke-count'),
        weaponName: document.getElementById('hud-weapon-name'),
        ammo: document.getElementById('hud-ammo'),
        reserve: document.getElementById('hud-reserve'),
        slot1Name: document.getElementById('slot-1-name'),
        slot2Name: document.getElementById('slot-2-name'),
        slot3Name: document.getElementById('slot-3-name'),
        slot7El: document.getElementById('slot-7-el'),
        slotEls: Array.from(document.querySelectorAll('.wslot')),
        telemetryPill: document.getElementById('telemetry-pill'),
        telStance: document.getElementById('tel-stance'),
        telVel: document.getElementById('tel-vel'),
        telAcc: document.getElementById('tel-acc'),
        telFps: document.getElementById('tel-fps'),
        hintStrip: document.getElementById('hint-strip'),
        compSideWrap: document.getElementById('comp-side-wrap'),
        btnPlay: document.getElementById('btn-play'),
        btnResume: document.getElementById('btn-resume'),
        btnRestart: document.getElementById('btn-restart'),
        sbCT: document.getElementById('sb-ct'),
        sbT: document.getElementById('sb-t'),
        sbCTBody: document.getElementById('sb-ct-body'),
        sbTBody: document.getElementById('sb-t-body'),
        sbModeInfo: document.getElementById('sb-mode-info')
      };
    }

    buildStaticRadarCache() {
      const sc = this.radarScale;
      const w = Math.ceil(this.map.halfW * 2 * sc) + 24;
      const h = Math.ceil(this.map.halfL * 2 * sc) + 24;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      const ox = w * 0.5, oy = h * 0.5;

      ctx.fillStyle = 'rgba(212, 188, 150, 0.14)';
      ctx.fillRect(ox - this.map.halfW * sc, oy - this.map.halfL * sc, this.map.halfW * 2 * sc, this.map.halfL * 2 * sc);

      for (let i = 0; i < this.map.boxes.length; i++) {
        const b = this.map.boxes[i];
        if (!b.radar) continue;
        if (b.tex === 'concrete') ctx.fillStyle = 'rgba(155, 168, 184, 0.36)';
        else if (b.tex === 'canalWater') ctx.fillStyle = 'rgba(46, 148, 156, 0.65)';
        else if (b.tex === 'crate') ctx.fillStyle = 'rgba(205, 146, 76, 0.82)';
        else if (b.tex === 'metalDoor') ctx.fillStyle = 'rgba(95, 138, 118, 0.92)';
        else ctx.fillStyle = 'rgba(214, 194, 160, 0.68)';
        ctx.fillRect(ox + b.minX * sc, oy + b.minZ * sc, (b.maxX - b.minX) * sc, (b.maxZ - b.minZ) * sc);
      }

      this.radarBgCanvas = c;
    }

    bindEvents() {
      window.addEventListener('resize', () => this.renderer.resize());

      document.querySelectorAll('.mode-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.mode-card').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
          this.mode = btn.dataset.mode;
          this.dom.compSideWrap.classList.toggle('hidden', this.mode !== 'competitive');
        });
      });

      document.querySelectorAll('.side-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.side-btn').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
          this.compSide = btn.dataset.side;
        });
      });

      this.dom.btnPlay.addEventListener('click', () => { this.audio.init(); this.startNewMatch(this.mode); });
      this.dom.btnResume.addEventListener('click', () => { this.audio.init(); this.resumeGame(); });
      this.dom.btnRestart.addEventListener('click', () => { this.audio.init(); this.startNewMatch(this.mode); });
      document.getElementById('btn-close-buy').addEventListener('click', () => this.toggleBuyMenu(false));

      document.querySelectorAll('.pt-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.handlePracticeCommand(btn.dataset.practice);
        });
      });

      // Aim & Spray Lab Configuration Modal Controls
      document.querySelectorAll('.aim-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          this.selectAimConfigTab(tab.dataset.aimCat);
        });
      });

      const bindAimSlider = (id, labelId, suffix, fmt) => {
        const el = document.getElementById(id);
        const lbl = document.getElementById(labelId);
        if (!el || !lbl) return;
        el.addEventListener('input', () => {
          lbl.textContent = fmt ? fmt(parseFloat(el.value)) : `${el.value}${suffix}`;
        });
      };
      bindAimSlider('aim-target-count', 'val-aim-count', ' bia');
      bindAimSlider('aim-target-speed', 'val-aim-speed', 'x', (v) => `${v.toFixed(1)}x`);
      bindAimSlider('aim-bot-count', 'val-bot-count', ' bot');
      bindAimSlider('aim-bot-speed', 'val-bot-speed', 'x', (v) => `${v.toFixed(1)}x`);

      const durT = document.getElementById('aim-duration-t');
      const durB = document.getElementById('aim-duration-b');
      if (durT && durB) {
        durT.addEventListener('change', () => { durB.value = durT.value; });
        durB.addEventListener('change', () => { durT.value = durB.value; });
      }

      document.getElementById('btn-aim-start').addEventListener('click', () => {
        this.audio.init();
        this.applyAimConfigFromUI();
        this.toggleAimConfig(false);
        this.startAimSession(true);
      });
      document.getElementById('btn-aim-finish-now').addEventListener('click', () => {
        this.toggleAimConfig(false, true);
        this.finishAimSession();
      });
      document.getElementById('btn-aim-close').addEventListener('click', () => this.toggleAimConfig(false));

      document.getElementById('btn-sum-retry').addEventListener('click', () => {
        this.audio.init();
        this.closeAimSummary(false);
        this.startAimSession(true);
      });
      document.getElementById('btn-sum-config').addEventListener('click', () => {
        this.closeAimSummary(true);
        this.toggleAimConfig(true);
      });
      document.getElementById('btn-sum-close').addEventListener('click', () => {
        this.closeAimSummary(false);
      });

      document.getElementById('set-quality').addEventListener('change', (e) => {
        this.settings.quality = e.target.value;
        this.renderer.setQuality(e.target.value);
      });

      const bindRange = (id, labelId, fmt, key, mult) => {
        const el = document.getElementById(id);
        const lbl = document.getElementById(labelId);
        el.addEventListener('input', () => {
          const val = parseFloat(el.value);
          lbl.textContent = fmt(val);
          this.settings[key] = mult ? val * mult : val;
          if (key === 'volume') this.audio.setVolume(this.settings.volume);
        });
      };
      bindRange('set-sens', 'val-sens', (v) => v.toFixed(2), 'sens');
      bindRange('set-fov', 'val-fov', (v) => `${Math.round(v)}°`, 'fov');
      bindRange('set-vol', 'val-vol', (v) => `${Math.round(v)}%`, 'volume', 0.01);

      document.getElementById('set-xhair-mode').addEventListener('change', (e) => { this.settings.xhairMode = e.target.value; });
      document.getElementById('set-xhair-color').addEventListener('change', (e) => { this.settings.xhairColor = e.target.value; });
      document.getElementById('set-difficulty').addEventListener('change', (e) => {
        this.settings.difficulty = Bots.normalizeDifficulty(e.target.value);
      });
      document.getElementById('set-telemetry').addEventListener('change', (e) => {
        this.settings.showTelemetry = e.target.checked;
        this.dom.telemetryPill.classList.toggle('hidden', !e.target.checked);
      });
      document.getElementById('set-hints').addEventListener('change', (e) => {
        this.settings.showHints = e.target.checked;
        this.dom.hintStrip.classList.toggle('hidden', !e.target.checked);
      });
      document.getElementById('set-spray-guide').addEventListener('change', (e) => { this.settings.showSprayGuide = e.target.checked; });

      document.addEventListener('pointerlockchange', () => {
        this.pointerLocked = (document.pointerLockElement === this.canvas);
        if (!this.pointerLocked && this.started && !this.isOverlayOpen()) {
          this.pauseGame();
        }
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (!this.started || this.isOverlayOpen()) return;
        this.audio.init();
        if (!this.pointerLocked) {
          this.requestLock();
          this.draggingFallback = true;
        }
        if (!this.player.alive && this.mode === 'competitive') {
          this.cycleSpectateTarget();
          return;
        }
        if (e.button === 0) {
          this.mouseDown = true;
          this.tryFire(false);
        } else if (e.button === 2) {
          this.handleSecondaryAction();
        }
      });

      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) {
          this.mouseDown = false;
          this.draggingFallback = false;
        }
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('mousemove', (e) => {
        if (!this.started || this.isOverlayOpen()) return;
        if (!this.pointerLocked && !this.draggingFallback) return;
        const dx = e.movementX || 0;
        const dy = e.movementY || 0;
        if (Math.abs(dx) > 260 || Math.abs(dy) > 260) return;
        this.pendingMouseX += dx;
        this.pendingMouseY += dy;
      }, { passive: true });

      window.addEventListener('wheel', (e) => {
        if (!this.started || this.isOverlayOpen() || !this.player.alive) return;
        const dir = e.deltaY > 0 ? 1 : -1;
        let next = this.player.activeSlot + dir;
        if (next > 3) next = 1;
        if (next < 1) next = 3;
        if (next === 1 && !this.player.slots[1]) next = dir > 0 ? 2 : 3;
        this.switchSlot(next);
      }, { passive: true });

      window.addEventListener('keydown', (e) => {
        const code = e.code;
        this.keys[code] = true;

        if (code === 'Tab' && this.started) {
          e.preventDefault();
          this.renderScoreboard();
          this.dom.scoreboardOverlay.classList.remove('hidden');
          return;
        }

        if (!this.started) return;

        if (code === 'Escape' || code === 'KeyP') {
          if (this.aimSummaryOpen) this.closeAimSummary(false);
          else if (this.aimConfigOpen) this.toggleAimConfig(false);
          else if (this.buyOpen) this.toggleBuyMenu(false);
          else if (this.paused) this.resumeGame();
          else this.pauseGame();
          return;
        }

        if (code === 'KeyB' && !this.paused && !this.aimConfigOpen && !this.aimSummaryOpen) {
          this.toggleBuyMenu(!this.buyOpen);
          return;
        }

        // Open/close Aim Lab Configuration Modal with [U] in Practice Mode
        if (code === 'KeyU' && this.mode === 'practice' && !this.paused && !this.buyOpen && !this.aimSummaryOpen) {
          this.toggleAimConfig(!this.aimConfigOpen);
          return;
        }

        // Toggle Keybind Hints Strip with [H]
        if (code === 'KeyH' && !this.isOverlayOpen()) {
          this.settings.showHints = !this.settings.showHints;
          const cb = document.getElementById('set-hints');
          if (cb) cb.checked = this.settings.showHints;
          this.dom.hintStrip.classList.toggle('hidden', !this.settings.showHints);
          return;
        }

        if (this.isOverlayOpen()) return;

        if (!this.player.alive && this.mode === 'competitive' && code === 'Space') {
          this.cycleSpectateTarget();
          return;
        }

        if (code === 'Digit1') this.switchSlot(1);
        else if (code === 'Digit2') this.switchSlot(2);
        else if (code === 'Digit3') this.switchSlot(3);
        else if (code === 'Digit4') this.switchSlot(4);
        else if (code === 'Digit5') this.switchSlot(5);
        else if (code === 'Digit6') this.switchSlot(6);
        else if (code === 'Digit7' && this.player.hasBomb) this.switchSlot(7);
        else if (code === 'KeyG') this.cycleGrenadeSlot();
        else if (code === 'KeyQ') this.switchSlot(this.player.lastSlot);
        else if (code === 'KeyR') this.startReload();
        else if (code === 'KeyF') this.startInspect();
        else if (this.mode === 'practice') {
          if (code === 'KeyV') this.handlePracticeCommand('cat-targets');
          else if (code === 'KeyN') this.handlePracticeCommand('cat-bots');
          else if (code === 'KeyX') this.handlePracticeCommand('clear');
          else if (code === 'KeyT') this.handlePracticeCommand('wall');
          else if (code === 'KeyK') this.handlePracticeCommand('finish');
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
        if (e.code === 'Tab') this.dom.scoreboardOverlay.classList.add('hidden');
      });
    }

    requestLock() {
      try {
        if (!this.canvas.requestPointerLock) return;
        const res = this.canvas.requestPointerLock({ unadjustedMovement: true });
        if (res && res.catch) {
          res.catch(() => {
            try { const fb = this.canvas.requestPointerLock(); if (fb && fb.catch) fb.catch(() => {}); } catch (_) {}
          });
        }
      } catch (_) {
        try { this.canvas.requestPointerLock(); } catch (__) {}
      }
    }

    exitLock() {
      try { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); } catch (_) {}
    }

    consumeMouseInput() {
      if (this.pendingMouseX === 0 && this.pendingMouseY === 0) return;
      const dx = this.pendingMouseX;
      const dy = this.pendingMouseY;
      this.pendingMouseX = 0;
      this.pendingMouseY = 0;

      const p = this.player;
      const zoomScale = p.scopeLevel === 2 ? 0.22 : (p.scopeLevel === 1 ? 0.50 : 1.0);
      const sensRad = 0.0020 * this.settings.sens * zoomScale;

      p.yaw += dx * sensRad;
      p.pitch = clamp(p.pitch - dy * sensRad, -1.48, 1.48);

      p.swayX = clamp(p.swayX - dx * 0.00014, -0.022, 0.022);
      p.swayY = clamp(p.swayY + dy * 0.00012, -0.020, 0.020);
      p.swayYaw = clamp(p.swayYaw - dx * 0.00038, -0.052, 0.052);
    }

    // ---------- Economy Helpers ----------
    getLossBonus(team) {
      const streak = team === 'CT' ? this.lossStreakCT : this.lossStreakT;
      return LOSS_BONUS_TABLE[clamp(streak, 0, LOSS_BONUS_TABLE.length - 1)];
    }

    awardPlayerMoney(amount, reason) {
      if (amount <= 0) return;
      this.player.money = Math.min(MAX_MONEY, this.player.money + amount);
      if (reason) {
        this.dom.econToast.textContent = `+$${amount.toLocaleString()} ${reason}`;
        this.dom.econToast.classList.remove('hidden');
        clearTimeout(this._econTimer);
        this._econTimer = setTimeout(() => this.dom.econToast.classList.add('hidden'), 2600);
      }
      this.updateHUD();
    }

    canBuyNow() {
      if (this.mode !== 'competitive') return { ok: true, reason: 'MUA TỰ DO' };
      if (!this.player.alive) return { ok: false, reason: 'ĐÃ BỊ HẠ GỤC' };
      if (this.buyWindowTimer <= 0) return { ok: false, reason: 'HẾT THỜI GIAN MUA' };
      if (!this.map.isInBuyZone(this.player.team, this.player.pos.x, this.player.pos.z)) {
        return { ok: false, reason: 'NGOÀI VÙNG SPAWN' };
      }
      return { ok: true, reason: `CÒN ${Math.ceil(this.buyWindowTimer)}s MUA SÚNG` };
    }

    isOverlayOpen() {
      return !!(this.paused || this.buyOpen || this.aimConfigOpen || this.aimSummaryOpen);
    }

    // ---------- Match Lifecycle ----------
    startNewMatch(mode) {
      this.mode = mode;
      this.started = true;
      this.paused = false;
      this.buyOpen = false;
      this.aimConfigOpen = false;
      this.aimSummaryOpen = false;
      clearTimeout(this._waveTimer);
      this._wavePending = false;
      this.aimTargets.length = 0;
      this.scoreCT = 0;
      this.scoreT = 0;
      this.roundNumber = 1;
      this.lossStreakCT = 0;
      this.lossStreakT = 0;
      this.player.team = (mode === 'competitive') ? this.compSide : 'CT';
      this.player.kills = 0;
      this.player.deaths = 0;
      this.player.headshots = 0;
      this.player.survivedLastRound = false;
      this.player.hasDefuseKit = false;
      this.player.hasBomb = false;
      // CS2 Competitive Round 1 Pistol Round starts at $800!
      this.player.money = (mode === 'competitive') ? 800 : MAX_MONEY;
      this.renderer.clearDecals();
      this.grenades.length = 0;
      this.smokes.length = 0;
      this.resetBombState();
      this.dom.killFeed.innerHTML = '';

      this.dom.btnPlay.classList.add('hidden');
      this.dom.btnResume.classList.remove('hidden');
      this.dom.btnRestart.classList.remove('hidden');
      document.getElementById('menu-action-title').textContent = 'TẠM DỪNG — ĐỔI CHẾ ĐỘ HOẶC CÀI ĐẶT';

      this.dom.menuOverlay.classList.add('hidden');
      this.dom.buyOverlay.classList.add('hidden');
      this.dom.aimConfigOverlay.classList.add('hidden');
      this.dom.aimSummaryOverlay.classList.add('hidden');
      this.dom.hud.classList.remove('hidden');
      this.dom.practiceToolbar.classList.toggle('hidden', mode !== 'practice');
      this.dom.aimStatsHud.classList.toggle('hidden', mode !== 'practice');
      this.dom.aliveStrip.classList.toggle('hidden', mode !== 'competitive');
      this.dom.lossBadge.classList.toggle('hidden', mode !== 'competitive');
      this.dom.telemetryPill.classList.toggle('hidden', !this.settings.showTelemetry);
      this.dom.hintStrip.classList.toggle('hidden', !this.settings.showHints);

      if (mode === 'deathmatch') {
        this.dom.modeBadge.textContent = 'DEATHMATCH';
        this.resetInventory('ak47', 'deagle', true);
        this.setupDeathmatch();
      } else if (mode === 'competitive') {
        this.dom.modeBadge.textContent = `COMPETITIVE (${this.player.team})`;
        // Pistol Round: USP-S + Knife (no primary rifle yet, must buy tactically!)
        this.resetInventory(null, 'usps', false);
        this.setupCompetitiveRound();
      } else {
        this.dom.modeBadge.textContent = 'AIM & SPRAY LAB';
        this.resetInventory('ak47', 'deagle', true);
        this.setupPractice();
      }

      this.updateHUD();
      this.requestLock();
    }

    resetBombState() {
      this.bomb.planted = false;
      this.bomb.dropped = false;
      this.bomb.site = null;
      this.bomb.timer = 40.0;
      this.bomb.beepAccum = 0;
      this.bomb.ledOn = false;
      this.bomb.ledTimer = 0;
      this.bomb.wasPlantedThisRound = false;
      this.playerPlanting = false;
      this.playerPlantProgress = 0;
      this.playerDefusing = false;
      this.playerDefuseProgress = 0;
      this.dom.bombAlertBar.classList.add('hidden');
      this.dom.timerBox.classList.remove('bomb-planted');
      this.dom.c4ActionWrap.classList.add('hidden');
    }

    pauseGame() {
      this.paused = true;
      this.mouseDown = false;
      this.pendingMouseX = 0;
      this.pendingMouseY = 0;
      this.keys = {};
      this.setScope(0);
      this.dom.menuOverlay.classList.remove('hidden');
      this.exitLock();
    }

    resumeGame() {
      this.paused = false;
      this.buyOpen = false;
      this.aimConfigOpen = false;
      this.aimSummaryOpen = false;
      this.pendingMouseX = 0;
      this.pendingMouseY = 0;
      this.dom.menuOverlay.classList.add('hidden');
      this.dom.buyOverlay.classList.add('hidden');
      this.dom.aimConfigOverlay.classList.add('hidden');
      this.dom.aimSummaryOverlay.classList.add('hidden');
      this.requestLock();
    }

    toggleBuyMenu(open) {
      this.buyOpen = open;
      this.mouseDown = false;
      this.pendingMouseX = 0;
      this.pendingMouseY = 0;
      if (open) {
        this.setScope(0);
        this.refreshBuyMenuState();
        this.dom.buyOverlay.classList.remove('hidden');
        this.exitLock();
      } else {
        this.dom.buyOverlay.classList.add('hidden');
        if (!this.paused) this.requestLock();
      }
    }

    resetInventory(primaryId, secondaryId, withFullGear) {
      const p = this.player;
      p.slots = { 1: primaryId || null, 2: secondaryId || 'usps', 3: 'knife', 4: 'hegrenade', 5: 'flashbang', 6: 'smokegrenade', 7: 'c4' };
      p.activeSlot = primaryId ? 1 : 2;
      p.lastSlot = primaryId ? 2 : 3;
      p.lastGunSlot = p.activeSlot;
      p.grenades = withFullGear ? { he: 1, flash: 2, smoke: 1 } : { he: 0, flash: 0, smoke: 0 };
      p.armor = withFullGear ? 100 : 0;
      p.hasHelmet = !!withFullGear;
      p.hasDefuseKit = false;
      for (const id of Weapons.ORDER) {
        const def = Weapons.DEFS[id];
        p.ammo[id] = def.magSize;
        p.reserve[id] = def.reserveMax;
      }
      this.switchSlot(p.activeSlot, true);
    }

    spawnPlayerAt(sp, keepCompetitiveGear) {
      const p = this.player;
      p.pos.x = sp.x; p.pos.y = sp.y || 0; p.pos.z = sp.z;
      p.vel.x = 0; p.vel.y = 0; p.vel.z = 0;
      p.yaw = sp.yaw !== undefined ? sp.yaw : (p.team === 'CT' ? Math.PI : 0);
      p.pitch = 0;
      p.eyeHeight = EYE_STAND;
      p.stepSmoothY = 0;
      p.landingDip = 0;
      p.wasOnGround = true;
      p.fovDynamicOffset = 0;
      p.hp = 100;
      if (!keepCompetitiveGear) {
        p.armor = (this.mode === 'competitive') ? 0 : 100;
        p.hasHelmet = (this.mode !== 'competitive');
        p.hasDefuseKit = false;
        if (this.mode === 'competitive') {
          p.slots[1] = null;
          p.slots[2] = 'usps';
          p.grenades = { he: 0, flash: 0, smoke: 0 };
        }
      }
      p.alive = true;
      p.spawnProtTimer = (this.mode === 'deathmatch') ? SPAWN_PROT_DURATION : 0;
      p.spawnProtMoved = false;
      p.spawnProtMoveLeft = SPAWN_PROT_MOVE_GRACE;
      p.respawnTimer = 0;
      p.roundKills = 0;
      p.roundKillHS = [];
      p.shotIndex = 0;
      p.fireBloom = 0;
      p.recoilPitchDeg = 0;
      p.recoilYawDeg = 0;
      p.aimPunchPitch = 0;
      p.aimPunchYaw = 0;
      p.kickSnapPitch = 0;
      p.damagePunchPitch = 0;
      p.screenShake = 0;
      p.flashBlind = 0;
      p.reloading = false;
      p.reloadElapsed = 0;
      this.spectateBotId = null;
      this.dom.spectatePill.classList.add('hidden');
      this.dom.reloadBarWrap.classList.add('hidden');

      // Reset FULL magazine & reserve ammo for all equipped weapons on every respawn!
      for (const s of [1, 2]) {
        const wid = p.slots[s];
        if (wid && Weapons.DEFS[wid]) {
          p.ammo[wid] = Weapons.DEFS[wid].magSize;
          p.reserve[wid] = Weapons.DEFS[wid].reserveMax;
        }
      }
      if (this.mode !== 'competitive') {
        p.grenades = { he: 1, flash: 2, smoke: 1 };
      }

      const startSlot = p.slots[1] ? 1 : 2;
      this.switchSlot(startSlot, true);
      this.setScope(0);
      this.dom.deathOverlay.classList.add('hidden');
      this.updateSpawnProtectionUI();
      this.updateLowHpVisuals();
      this.updateKillCards();
    }

    clearSpawnProtection() {
      if (this.player.spawnProtTimer > 0) {
        this.player.spawnProtTimer = 0;
        this.player.spawnProtMoved = false;
        this.updateSpawnProtectionUI();
      }
    }

    updateSpawnProtectionUI() {
      const p = this.player;
      const t = p.spawnProtTimer;
      const active = t > 0 && p.alive && this.mode === 'deathmatch';
      this.dom.spawnProtPill.classList.toggle('hidden', !active);
      this.dom.spawnProtAura.classList.toggle('active', active);
      if (active) {
        const effLeft = p.spawnProtMoved ? Math.min(t, p.spawnProtMoveLeft) : t;
        const txt = `BẤT TỬ HỒI SINH: ${effLeft.toFixed(1)}s`;
        const sub = p.spawnProtMoved
          ? `Đang di chuyển — tắt bất tử sau ${effLeft.toFixed(1)}s`
          : 'Hủy ngay khi bắn • Hoặc sau 0.8s khi bắt đầu di chuyển';
        if (this._uiCache.spText !== txt) { this._uiCache.spText = txt; this.dom.spText.textContent = txt; }
        if (this._uiCache.spSub !== sub) { this._uiCache.spSub = sub; this.dom.spSub.textContent = sub; }
        const denom = p.spawnProtMoved ? SPAWN_PROT_MOVE_GRACE : SPAWN_PROT_DURATION;
        this.dom.spFill.style.width = `${clamp((effLeft / denom) * 100, 0, 100).toFixed(1)}%`;
      }
    }

    updateLowHpVisuals() {
      const isLow = this.player.alive && this.player.hp <= 25;
      this.dom.lowHpWarning.classList.toggle('active', isLow);
      this.dom.vitalCard.classList.toggle('low-hp', isLow);
    }

    pickSafeRespawn() {
      const candidates = this.map.dmSpawns;
      let bestSpawn = candidates[0];
      let bestScore = -Infinity;
      for (let i = 0; i < candidates.length; i++) {
        const sp = candidates[i];
        const spEye = { x: sp.x, y: (sp.y || 0) + EYE_STAND, z: sp.z };
        let minBotDist = Infinity;
        let losCount = 0;
        for (let j = 0; j < this.bots.length; j++) {
          const b = this.bots[j];
          if (!b.alive || b.team === this.player.team) continue;
          const d = Vec3.distXZ(sp, b);
          if (d < minBotDist) minBotDist = d;
          if (d < 62 && this.map.hasLineOfSight(spEye, b.getEyePos(), this.smokes)) losCount++;
        }
        if (minBotDist === Infinity) minBotDist = 50;
        const score = (losCount === 0 ? 1000 : -losCount * 500) + minBotDist;
        if (score > bestScore) { bestScore = score; bestSpawn = sp; }
      }
      return bestSpawn;
    }

    setupDeathmatch() {
      this.roundTimer = 300;
      this.inFreezeTime = false;
      this.buyWindowTimer = 999;
      this.spawnPlayerAt(this.map.ctSpawns[0], false);
      this.bots = [];
      const weapons = ['ak47', 'm4a4', 'mp9', 'm4a1s', 'ak47', 'deagle'];
      for (let i = 0; i < 6; i++) {
        const sp = this.map.dmSpawns[(i + 1) % this.map.dmSpawns.length];
        this.bots.push(new Bots.Bot('T', Bots.BOT_NAMES_T[i], sp, weapons[i]));
      }
      this.showBanner('DEATHMATCH', '[B] Kho vũ khí CS2 • Bắn xuyên thùng gỗ A-02 • Hồi sinh an toàn!', '');
    }

    setupCompetitiveRound() {
      this.roundTimer = 115;
      this.roundOverTimer = 0;
      this.inFreezeTime = true;
      this.freezeTimer = 4.2;
      this.buyWindowTimer = 18.0; // Freeze 4.2s + ~14s in Spawn Buy Zone!
      this.renderer.clearDecals();
      this.grenades.length = 0;
      this.smokes.length = 0;
      this.resetBombState();

      const pTeam = this.player.team;
      const keepGear = this.roundNumber > 1 && this.player.survivedLastRound;
      const playerSpawn = pTeam === 'CT' ? this.map.ctSpawns[0] : this.map.tSpawns[0];
      this.spawnPlayerAt(playerSpawn, keepGear);
      this.player.survivedLastRound = false;
      this.player.hasBomb = (pTeam === 'T'); // Player carries C4 when playing Terrorists!

      // Bot weapons scale with Round Number (Pistol Round on R1, Eco/Full Buy R2+!)
      const isPistol = this.roundNumber === 1;
      const ctWeaps = isPistol ? ['usps', 'usps', 'deagle', 'usps', 'usps'] : ['m4a1s', 'm4a4', 'mp9', 'm4a1s', 'm4a4'];
      const tWeaps  = isPistol ? ['usps', 'deagle', 'usps', 'usps', 'usps'] : ['ak47', 'ak47', 'mp9', 'ak47', 'deagle'];

      if (this.bots.length !== 9) {
        this.bots = [];
        let ctCount = pTeam === 'CT' ? 4 : 5;
        let tCount  = pTeam === 'T' ? 4 : 5;
        for (let i = 0; i < ctCount; i++) {
          const spIdx = pTeam === 'CT' ? i + 1 : i;
          this.bots.push(new Bots.Bot('CT', Bots.BOT_NAMES_CT[i], this.map.ctSpawns[spIdx], ctWeaps[i]));
        }
        for (let i = 0; i < tCount; i++) {
          const spIdx = pTeam === 'T' ? i + 1 : i;
          const b = new Bots.Bot('T', Bots.BOT_NAMES_T[i], this.map.tSpawns[spIdx], tWeaps[i]);
          if (pTeam === 'CT' && i === 0) b.hasBomb = true; // T Bot 0 carries C4 when player is CT!
          this.bots.push(b);
        }
      } else {
        let ctIdx = pTeam === 'CT' ? 1 : 0;
        let tIdx  = pTeam === 'T' ? 1 : 0;
        let bombAssigned = this.player.hasBomb;
        for (let i = 0; i < this.bots.length; i++) {
          const b = this.bots[i];
          if (b.team === 'CT') {
            b.weaponId = ctWeaps[ctIdx % ctWeaps.length];
            b.respawnAt(this.map.ctSpawns[ctIdx++]);
          } else {
            b.weaponId = tWeaps[tIdx % tWeaps.length];
            b.respawnAt(this.map.tSpawns[tIdx++]);
            if (!bombAssigned) { b.hasBomb = true; bombAssigned = true; }
          }
          if (isPistol) b.armor = 50;
        }
      }

      this.dom.roundNumPill.textContent = `ROUND ${this.roundNumber}`;
      const sideHint = pTeam === 'T'
        ? (isPistol ? 'PISTOL ROUND ($800) • Vào SITE A/B giữ [E] đặt bom C4!' : 'Vào SITE A hoặc SITE B giữ [E] để đặt bom C4!')
        : (isPistol ? 'PISTOL ROUND ($800) • Bảo vệ SITE A/B hoặc gỡ bom C4 [E]!' : 'Nhấn [B] mua súng/Defuse Kit • Bảo vệ SITE A & B!');
      this.showBanner(`ROUND ${this.roundNumber}${isPistol ? ' — PISTOL ROUND' : ''}`, sideHint, '');
      this.updateHUD();
    }

    setupPractice() {
      this.roundTimer = 999;
      this.inFreezeTime = false;
      this.buyWindowTimer = 999;
      this.syncAimConfigUI();
      this.startAimSession(false);
    }

    // ---------- Professional Aim & Spray Lab Engine ----------
    selectAimConfigTab(cat) {
      this._pendingAimCat = cat;
      document.querySelectorAll('.aim-tab').forEach((t) => {
        t.classList.toggle('active', t.dataset.aimCat === cat);
      });
      this.dom.aimPanelTargets.classList.toggle('hidden', cat !== 'targets');
      this.dom.aimPanelBots.classList.toggle('hidden', cat !== 'bots');
      this.dom.aimPanelSpray.classList.toggle('hidden', cat !== 'spray');
    }

    syncAimConfigUI() {
      const c = this.aimLab;
      this.selectAimConfigTab(c.category);
      const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
      setVal('aim-target-mode', c.targetMode);
      setVal('aim-target-count', c.targetCount);
      setVal('aim-target-speed', c.targetSpeed);
      setVal('aim-bot-mode', c.botMode);
      setVal('aim-bot-count', c.botCount);
      setVal('aim-bot-speed', c.botSpeed);
      setVal('aim-duration-t', String(c.duration));
      setVal('aim-duration-b', String(c.duration));
      const peaceEl = document.getElementById('aim-bot-peaceful');
      if (peaceEl) peaceEl.checked = c.botPeaceful;
      const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
      setTxt('val-aim-count', `${c.targetCount} bia`);
      setTxt('val-aim-speed', `${c.targetSpeed.toFixed(1)}x`);
      setTxt('val-bot-count', `${c.botCount} bot`);
      setTxt('val-bot-speed', `${c.botSpeed.toFixed(1)}x`);
    }

    applyAimConfigFromUI() {
      const c = this.aimLab;
      c.category = this._pendingAimCat || c.category;
      c.targetMode = document.getElementById('aim-target-mode').value;
      c.targetCount = clamp(parseInt(document.getElementById('aim-target-count').value, 10) || 4, 1, 8);
      c.targetSpeed = clamp(parseFloat(document.getElementById('aim-target-speed').value) || 1.0, 0.5, 2.5);
      c.botMode = document.getElementById('aim-bot-mode').value;
      c.botCount = clamp(parseInt(document.getElementById('aim-bot-count').value, 10) || 4, 1, 8);
      c.botSpeed = clamp(parseFloat(document.getElementById('aim-bot-speed').value) || 1.0, 0.5, 2.0);
      c.speed = c.botSpeed;
      c.botPeaceful = !!document.getElementById('aim-bot-peaceful').checked;
      const durSel = c.category === 'bots'
        ? document.getElementById('aim-duration-b').value
        : document.getElementById('aim-duration-t').value;
      c.duration = Math.max(0, parseInt(durSel, 10) || 0);
    }

    toggleAimConfig(open, skipLock) {
      this.aimConfigOpen = open;
      this.mouseDown = false;
      this.pendingMouseX = 0;
      this.pendingMouseY = 0;
      if (open) {
        this.setScope(0);
        this.syncAimConfigUI();
        this.dom.aimConfigOverlay.classList.remove('hidden');
        this.exitLock();
      } else {
        this.dom.aimConfigOverlay.classList.add('hidden');
        if (!skipLock && !this.isOverlayOpen()) this.requestLock();
      }
    }

    closeAimSummary(skipLock) {
      this.aimSummaryOpen = false;
      this.dom.aimSummaryOverlay.classList.add('hidden');
      if (!skipLock && !this.isOverlayOpen()) this.requestLock();
    }

    getAimExerciseTitle() {
      const c = this.aimLab;
      if (c.category === 'spray') return 'TƯỜNG SPRAY';
      if (c.category === 'targets') {
        if (c.targetMode === 'moving') return 'BIA ĐA HƯỚNG';
        if (c.targetMode === 'random') return 'BIA NGẪU NHIÊN';
        return 'BIA ĐỨNG YÊN';
      }
      if (c.botMode === 'static') return 'BOT TĨNH';
      if (c.botMode === 'random') return 'BOT NGẪU NHIÊN';
      if (c.botMode === 'wave') return `ĐỢT ${this.aimSession.wave}`;
      return 'BOT ĐI TUẦN';
    }

    startAimSession(lockPointer) {
      const c = this.aimLab;
      c.speed = c.botSpeed;
      clearTimeout(this._waveTimer);
      this._wavePending = false;
      this.renderer.clearDecals();
      this.smokes.length = 0;
      this.grenades.length = 0;

      const now = performance.now();
      this.aimSession = {
        active: c.category !== 'spray',
        startedAt: now,
        lastHitAt: now,
        elapsed: 0,
        duration: c.duration,
        timeLeft: c.duration,
        score: 0,
        shotsFired: 0,
        shotsHit: 0,
        shotsMissed: 0,
        kills: 0,
        crits: 0,
        reactionTimes: [],
        wave: 1
      };

      this.aimTargets.length = 0;
      this.bots = [];

      if (c.category === 'spray') {
        const st = this.map.sprayWallStation;
        this.spawnPlayerAt(st, false);
        this.player.pitch = 0.04;
        this.highlightPracticeBtn('wall');
        this.showBanner('TƯỜNG SPRAY CONTROL', 'Giữ Chuột Trái và kéo tâm theo đường mẫu CS2 • [X] Xóa vết đạn • [U] Đổi bài tập', '');
      } else {
        this.spawnPlayerAt(this.map.aimRange.playerSpawn, false);
        if (c.category === 'targets') {
          for (let i = 0; i < c.targetCount; i++) {
            this.aimTargets.push(this.createAimTarget(i, c.targetCount, null));
          }
          this.highlightPracticeBtn('cat-targets');
          const sub = `${c.targetCount} bia • Tốc độ ${c.targetSpeed.toFixed(1)}x • ${c.duration > 0 ? c.duration + 's' : 'Tự do'} • [U] Cấu hình • [K] Tổng kết`;
          this.showBanner(`AIM LAB — ${this.getAimExerciseTitle()}`, sub, '');
        } else {
          for (let i = 0; i < c.botCount; i++) {
            const sp = this.getAimLabBotSpawn(i, 1);
            this.bots.push(new Bots.Bot('T', `TARGET_${i + 1}`, sp, 'ak47'));
          }
          this.highlightPracticeBtn('cat-bots');
          const modeTxt = c.botPeaceful ? 'Không tấn công (Luyện ngắm)' : `Chiến đấu (${Bots.getDifficultyConfig(this.settings.difficulty).label})`;
          const sub = `${c.botCount} bot • ${modeTxt} • [U] Cấu hình • [K] Tổng kết`;
          this.showBanner(`BOT AIM LAB — ${this.getAimExerciseTitle()}`, sub, '');
        }
      }

      this.updateAimStatsHUD();
      this.updateHUD();
      if (lockPointer) this.requestLock();
    }

    createAimTarget(slotIdx, totalCount, prevPos) {
      const r = this.map.aimRange;
      const tMode = this.aimLab.targetMode;
      const spd = this.aimLab.targetSpeed || 1.0;
      const now = performance.now();

      // Static & Moving grid candidates inside clean obstacle-free firing range
      let x = 0, y = 2.0, z = -17.0;
      let vx = 0, vy = 0, vz = 0;
      let grounded = (tMode === 'static');

      const isTooClose = (cx, cy, cz) => {
        if (prevPos && Math.hypot(cx - prevPos.x, cy - prevPos.y, cz - prevPos.z) < 2.2) return true;
        for (let i = 0; i < this.aimTargets.length; i++) {
          const other = this.aimTargets[i];
          if (!other) continue;
          if (Math.hypot(cx - other.x, cy - other.y, cz - other.z) < 1.95) return true;
        }
        return false;
      };

      if (tMode === 'static') {
        const cols = Math.max(4, totalCount + 2);
        let placed = false;
        for (let attempt = 0; attempt < 28; attempt++) {
          const ci = (prevPos ? Math.floor(Math.random() * cols) : slotIdx) % cols;
          const frac = cols === 1 ? 0.5 : ci / (cols - 1);
          const tx = lerp(r.minX + 1.4, r.maxX - 1.4, frac) + (Math.random() - 0.5) * 0.55;
          const row = prevPos ? (Math.random() < 0.5 ? 0 : 1) : (slotIdx % 2);
          const tz = row === 0 ? lerp(r.minZ, r.maxZ, 0.22) : lerp(r.minZ, r.maxZ, 0.78);
          const ty = row === 0 ? (1.72 + (slotIdx % 3) * 0.28) : (2.05 + (slotIdx % 3) * 0.32);
          if (!isTooClose(tx, ty, tz)) {
            x = tx; y = ty; z = tz; placed = true; break;
          }
        }
        if (!placed) {
          x = lerp(r.minX + 1.5, r.maxX - 1.5, (slotIdx + 0.5) / Math.max(1, totalCount));
          y = 1.85 + (slotIdx % 2) * 0.45;
          z = lerp(r.minZ, r.maxZ, 0.5);
        }
      } else if (tMode === 'moving') {
        const frac = totalCount === 1 ? 0.5 : slotIdx / (totalCount - 1);
        x = lerp(r.minX + 1.6, r.maxX - 1.6, frac);
        y = lerp(r.minY + 0.45, r.maxY - 0.55, (slotIdx * 0.37) % 1);
        z = lerp(r.minZ + 0.8, r.maxZ - 0.8, (slotIdx % 3) / 2);
        const dirX = (slotIdx % 2 === 0 ? 1 : -1) * (2.6 + Math.random() * 1.5);
        const dirY = (Math.random() > 0.5 ? 1 : -1) * (0.9 + Math.random() * 0.85);
        const dirZ = (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.65);
        vx = dirX * spd;
        vy = dirY * spd;
        vz = dirZ * spd;
      } else {
        // 'random': unpredictable 3D flick pop-up anywhere in the firing gallery
        for (let attempt = 0; attempt < 32; attempt++) {
          const tx = r.minX + 1.2 + Math.random() * (r.maxX - r.minX - 2.4);
          const ty = r.minY + 0.25 + Math.random() * (r.maxY - r.minY - 0.6);
          const tz = r.minZ + 0.6 + Math.random() * (r.maxZ - r.minZ - 1.2);
          if (!isTooClose(tx, ty, tz)) { x = tx; y = ty; z = tz; break; }
        }
      }

      return {
        id: Math.random(),
        alive: true,
        x, y, z,
        vx, vy, vz,
        radius: 0.46,
        bullseyeRadius: 0.17,
        grounded,
        popAnim: 0.01,
        spawnTime: now
      };
    }

    updateAimTargets(dt) {
      if (this.mode !== 'practice' || this.aimTargets.length === 0) return;
      const r = this.map.aimRange;
      const isMoving = this.aimLab.targetMode === 'moving';

      for (let i = 0; i < this.aimTargets.length; i++) {
        const tg = this.aimTargets[i];
        if (tg.popAnim < 1.0) tg.popAnim = Math.min(1.0, tg.popAnim + dt * 7.5);
        if (!isMoving) continue;

        tg.x += tg.vx * dt;
        tg.y += tg.vy * dt;
        tg.z += tg.vz * dt;

        const pad = tg.radius + 0.35;
        if (tg.x < r.minX + pad) { tg.x = r.minX + pad; tg.vx = Math.abs(tg.vx); }
        else if (tg.x > r.maxX - pad) { tg.x = r.maxX - pad; tg.vx = -Math.abs(tg.vx); }

        if (tg.y < r.minY + 0.15) { tg.y = r.minY + 0.15; tg.vy = Math.abs(tg.vy); }
        else if (tg.y > r.maxY - 0.25) { tg.y = r.maxY - 0.25; tg.vy = -Math.abs(tg.vy); }

        if (tg.z < r.minZ + 0.5) { tg.z = r.minZ + 0.5; tg.vz = Math.abs(tg.vz); }
        else if (tg.z > r.maxZ - 0.5) { tg.z = r.maxZ - 0.5; tg.vz = -Math.abs(tg.vz); }
      }
    }

    raycastAimTargets(origin, dir, maxDist) {
      let bestIdx = -1;
      let bestHit = null;
      let bestT = maxDist;
      let bestDistCenter = Infinity;

      for (let i = 0; i < this.aimTargets.length; i++) {
        const tg = this.aimTargets[i];
        const rad = tg.radius * Math.max(0.45, tg.popAnim);
        const h = Math3D.rayAABB(
          origin, dir,
          tg.x - rad, tg.y - rad, tg.z - 0.14,
          tg.x + rad, tg.y + rad, tg.z + 0.14,
          bestT
        );
        if (!h) continue;
        const distCenter = Math.hypot(h.point.x - tg.x, h.point.y - tg.y);
        if (distCenter <= rad && h.t < bestT) {
          bestT = h.t;
          bestIdx = i;
          bestHit = h;
          bestDistCenter = distCenter;
        }
      }

      if (bestIdx === -1) return null;
      const tg = this.aimTargets[bestIdx];
      return {
        index: bestIdx,
        target: tg,
        hit: bestHit,
        isBullseye: bestDistCenter <= tg.bullseyeRadius
      };
    }

    getAimLabBotSpawn(idx, waveNum) {
      const r = this.map.aimRange;
      const count = Math.max(1, this.aimLab.botCount);
      const frac = count === 1 ? 0.5 : idx / (count - 1);
      let x = lerp(r.minX + 1.2, r.maxX - 1.2, frac);
      let z = (idx % 2 === 0) ? lerp(r.minZ, r.maxZ, 0.25) : lerp(r.minZ, r.maxZ, 0.75);

      if (this.aimLab.botMode === 'random' || this.aimLab.botMode === 'wave') {
        for (let attempt = 0; attempt < 24; attempt++) {
          const tx = r.minX + 1.0 + Math.random() * (r.maxX - r.minX - 2.0);
          const tz = r.minZ + 0.5 + Math.random() * (r.maxZ - r.minZ - 1.0);
          const distP = Math.hypot(tx - this.player.pos.x, tz - this.player.pos.z);
          if (distP < 6.0) continue;
          let clash = false;
          for (let j = 0; j < this.bots.length; j++) {
            const b = this.bots[j];
            if (b.alive && Math.hypot(tx - b.x, tz - b.z) < 2.0) { clash = true; break; }
          }
          if (!clash) { x = tx; z = tz; break; }
        }
      }

      const span = clamp(3.6 + (idx % 3) * 1.4, 3.0, 5.8);
      const pAx = clamp(x - span, r.minX + 0.8, r.maxX - 0.8);
      const pBx = clamp(x + span, r.minX + 0.8, r.maxX - 0.8);
      const wNum = waveNum || this.aimSession.wave || 1;
      const waveStyles = ['static', 'patrol', 'random'];
      const waveStyle = wNum === 1 ? 'patrol' : (wNum === 2 ? (idx % 2 === 0 ? 'patrol' : 'random') : waveStyles[(idx + wNum) % 3]);

      return {
        x, y: 0, z,
        yaw: Math.atan2(this.player.pos.x - x, -(this.player.pos.z - z)),
        patrolAx: pAx, patrolAz: z,
        patrolBx: pBx, patrolBz: z,
        waveStyle
      };
    }

    onAimWaveCleared() {
      if (this._wavePending || !this.aimSession.active) return;
      this._wavePending = true;
      const clearedWave = this.aimSession.wave;
      this.aimSession.wave++;
      this.aimSession.score += 250;
      this.audio.playWaveClear();
      this.showBanner(`ĐỢT ${clearedWave} HOÀN THÀNH! (+250)`, `Chuẩn bị Đợt ${this.aimSession.wave} — ${this.aimLab.botCount} mục tiêu mới!`, 'ct-win');
      this.updateAimStatsHUD();

      clearTimeout(this._waveTimer);
      this._waveTimer = setTimeout(() => {
        this._wavePending = false;
        if (this.mode !== 'practice' || this.aimLab.category !== 'bots' || this.aimLab.botMode !== 'wave') return;
        for (let i = 0; i < this.bots.length; i++) {
          const sp = this.getAimLabBotSpawn(i, this.aimSession.wave);
          this.bots[i].respawnAt(sp);
        }
        this.aimSession.lastHitAt = performance.now();
        this.updateAimStatsHUD();
      }, 650);
    }

    updateAimLab(dt) {
      if (this.mode !== 'practice') return;
      this.updateAimTargets(dt);

      const s = this.aimSession;
      if (s.active && this.aimLab.category !== 'spray') {
        s.elapsed += dt;
        if (s.duration > 0) {
          s.timeLeft = Math.max(0, s.timeLeft - dt);
          if (s.timeLeft <= 0) {
            this.finishAimSession();
            return;
          }
        }
      }
      this.updateAimStatsHUD();
    }

    updateAimStatsHUD() {
      if (this.mode !== 'practice') return;
      const s = this.aimSession;
      const c = this.aimLab;

      const scoreStr = s.score.toLocaleString();
      const hitsStr = `${s.shotsHit} / ${s.shotsMissed}`;
      const accPct = s.shotsFired > 0 ? Math.round((s.shotsHit / s.shotsFired) * 100) : 0;
      const accStr = `${accPct}%`;
      let rtStr = '-- ms';
      if (s.reactionTimes.length > 0) {
        let sum = 0;
        for (let i = 0; i < s.reactionTimes.length; i++) sum += s.reactionTimes[i];
        rtStr = `${Math.round(sum / s.reactionTimes.length)} ms`;
      }
      const waveStr = this.getAimExerciseTitle();
      let timeStr = 'TỰ DO';
      if (c.category === 'spray') {
        timeStr = 'SPRAY';
      } else if (s.duration > 0) {
        const secs = Math.max(0, Math.ceil(s.timeLeft));
        timeStr = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
      } else {
        const secs = Math.floor(s.elapsed);
        timeStr = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
      }

      if (this._uiCache.aimScore !== scoreStr) { this._uiCache.aimScore = scoreStr; this.dom.aimStatScore.textContent = scoreStr; }
      if (this._uiCache.aimHits !== hitsStr) { this._uiCache.aimHits = hitsStr; this.dom.aimStatHits.textContent = hitsStr; }
      if (this._uiCache.aimAcc !== accStr) { this._uiCache.aimAcc = accStr; this.dom.aimStatAcc.textContent = accStr; }
      if (this._uiCache.aimRt !== rtStr) { this._uiCache.aimRt = rtStr; this.dom.aimStatRt.textContent = rtStr; }
      if (this._uiCache.aimWave !== waveStr) { this._uiCache.aimWave = waveStr; this.dom.aimStatWave.textContent = waveStr; }
      if (this._uiCache.aimTime !== timeStr) { this._uiCache.aimTime = timeStr; this.dom.aimStatTime.textContent = timeStr; }
    }

    finishAimSession() {
      const s = this.aimSession;
      const c = this.aimLab;
      s.active = false;
      this.aimSummaryOpen = true;
      this.mouseDown = false;
      this.pendingMouseX = 0;
      this.pendingMouseY = 0;
      this.setScope(0);
      this.exitLock();
      this.audio.playWaveClear();

      const accPct = s.shotsFired > 0 ? (s.shotsHit / s.shotsFired) * 100 : 0;
      const critPct = s.kills > 0 ? Math.round((s.crits / s.kills) * 100) : 0;
      let avgRt = 0, bestRt = 0;
      if (s.reactionTimes.length > 0) {
        bestRt = Infinity;
        let sum = 0;
        for (let i = 0; i < s.reactionTimes.length; i++) {
          const v = s.reactionTimes[i];
          sum += v;
          if (v < bestRt) bestRt = v;
        }
        avgRt = Math.round(sum / s.reactionTimes.length);
      }

      // Honest performance grade computed solely from real session performance!
      let grade = '-', gradeCls = 'grade-b';
      if (s.shotsFired > 0) {
        const effTime = Math.max(5, s.elapsed);
        const kpm = (s.kills / effTime) * 60;
        const composite = accPct * 0.55 + Math.min(100, kpm * 1.45) * 0.30 + (avgRt > 0 ? clamp((1100 - avgRt) / 8, 0, 100) * 0.15 : 0);
        if (composite >= 82 && s.kills >= 12) { grade = 'S+'; gradeCls = 'grade-s'; }
        else if (composite >= 72 && s.kills >= 8) { grade = 'S'; gradeCls = 'grade-s'; }
        else if (composite >= 58) { grade = 'A'; gradeCls = 'grade-a'; }
        else if (composite >= 42) { grade = 'B'; gradeCls = 'grade-b'; }
        else { grade = 'C'; gradeCls = 'grade-c'; }
      }

      const modeLabel = c.category === 'targets'
        ? `${this.getAimExerciseTitle()} (${c.targetCount} bia • ${c.targetSpeed.toFixed(1)}x)`
        : (c.category === 'bots'
          ? `${this.getAimExerciseTitle()} (${c.botCount} bot • ${c.botPeaceful ? 'Không tấn công' : 'Chiến đấu'})`
          : 'Tường Spray Control');

      this.dom.sumModeDesc.textContent = `${modeLabel} • Thời gian thực tế: ${s.elapsed.toFixed(1)}s`;
      this.dom.sumGrade.textContent = grade;
      this.dom.sumGrade.className = `sum-grade ${gradeCls}`;
      this.dom.sumScore.textContent = s.score.toLocaleString();
      this.dom.sumKills.textContent = String(s.kills);
      this.dom.sumHitMiss.textContent = `${s.shotsHit} / ${s.shotsMissed}`;
      this.dom.sumAcc.textContent = `${accPct.toFixed(1)}%`;
      this.dom.sumCrit.textContent = `${s.crits} (${critPct}%)`;
      this.dom.sumRtAvg.textContent = avgRt > 0 ? `${avgRt} ms` : '-- ms';
      this.dom.sumRtBest.textContent = bestRt > 0 ? `${bestRt} ms` : '-- ms';
      this.dom.sumDuration.textContent = (c.category === 'bots' && c.botMode === 'wave')
        ? `Đợt ${s.wave} • ${s.elapsed.toFixed(0)}s`
        : `${s.elapsed.toFixed(1)}s`;

      this.dom.aimSummaryOverlay.classList.remove('hidden');
    }

    handlePracticeCommand(cmd) {
      if (cmd === 'config') {
        this.toggleAimConfig(true);
      } else if (cmd === 'cat-targets') {
        this.aimLab.category = 'targets';
        this.startAimSession(true);
      } else if (cmd === 'cat-bots') {
        this.aimLab.category = 'bots';
        this.startAimSession(true);
      } else if (cmd === 'wall') {
        this.aimLab.category = 'spray';
        this.startAimSession(true);
      } else if (cmd === 'clear') {
        this.renderer.clearDecals();
        this.smokes.length = 0;
      } else if (cmd === 'finish') {
        this.finishAimSession();
      }
    }

    highlightPracticeBtn(activeKey) {
      document.querySelectorAll('.pt-btn').forEach((b) => {
        if (b.dataset.practice === 'cat-targets' || b.dataset.practice === 'cat-bots' || b.dataset.practice === 'wall') {
          b.classList.toggle('active', b.dataset.practice === activeKey);
        }
      });
    }

    // ---------- Categorized CS2 Armory (Pillar 2) ----------
    buildBuyMenu() {
      const catMap = {
        pistols: this.dom.buyCatPistols,
        midtier: this.dom.buyCatMidtier,
        rifles: this.dom.buyCatRifles
      };
      Object.values(catMap).forEach((el) => { el.innerHTML = ''; });
      this.dom.buyCatGear.innerHTML = '';

      for (const id of Weapons.ORDER) {
        if (id === 'knife') continue;
        const w = Weapons.DEFS[id];
        const container = catMap[w.buyGroup];
        if (!container) continue;

        const dmgPct = clamp((w.damage / 115) * 100, 12, 100);
        const rpmPct = clamp((w.rpm / 860) * 100, 8, 100);
        const penPct = Math.round(w.armorPen * 100);

        const btn = document.createElement('button');
        btn.className = 'buy-item';
        btn.dataset.weapon = id;
        btn.innerHTML = `
          <div class="buy-item-head">
            <span class="buy-item-name">${w.name}</span>
            <span class="buy-item-price">$${w.price.toLocaleString()}</span>
          </div>
          <div class="buy-art">${Weapons.SVG[id] || ''}</div>
          <div class="buy-stats-grid">
            <div class="stat-cell">DMG <b>${w.damage}</b><div class="stat-bar"><i style="width:${dmgPct}%"></i></div></div>
            <div class="stat-cell">RPM <b>${w.rpm}</b><div class="stat-bar"><i style="width:${rpmPct}%"></i></div></div>
            <div class="stat-cell">XUYÊN <b>${penPct}%</b></div>
            <div class="stat-cell">ĐẠN <b>${w.magSize}/${w.reserveMax}</b></div>
          </div>
          <div class="buy-status-row">
            <span class="buy-kill-reward">Hạ địch: +$${w.killReward || 300}</span>
            <span class="status-pill pill-avail" data-status-pill>CHƯA MUA</span>
          </div>
        `;
        btn.addEventListener('click', () => this.buyWeapon(id));
        container.appendChild(btn);
      }

      // Column 4: Gear & Tactical Utility
      const gearItems = [
        { id: 'kevlar', name: 'Áo Giáp Kevlar', price: 650, svg: 'armor', desc: '100 Giáp thân, giảm sát thương & aim-punch.' },
        { id: 'helmet', name: 'Giáp + Mũ Bảo Hộ', price: 1000, svg: 'armor', desc: '100 Giáp + Mũ chống 1-tap M4/SMG/Lục.' },
        { id: 'kit',    name: 'Defuse Kit (CT)', price: 400, svg: 'kit', desc: 'Giảm thời gian gỡ bom C4 từ 10s xuống 5s!' },
        { id: 'he',     name: 'HE Grenade', price: 300, svg: 'he', desc: 'Lựu đạn nổ rộng 15.5m (Tối đa 1).' },
        { id: 'flash',  name: 'Flashbang', price: 200, svg: 'flash', desc: 'Làm mù địch tới 7s (Tối đa 2).' },
        { id: 'smoke',  name: 'Smoke Grenade', price: 300, svg: 'smoke', desc: 'Khói rộng 13.6m chặn tầm nhìn (Tối đa 1).' }
      ];

      for (const g of gearItems) {
        const btn = document.createElement('button');
        btn.className = 'buy-item gear-item';
        btn.dataset.gear = g.id;
        btn.innerHTML = `
          <div class="gear-art">${Weapons.SVG[g.svg] || ''}</div>
          <div class="gear-info">
            <div class="buy-item-head">
              <span class="buy-item-name" style="font-size:13.5px">${g.name}</span>
              <span class="buy-item-price" style="font-size:13.5px" data-gear-price>$${g.price.toLocaleString()}</span>
            </div>
            <div class="gear-desc">${g.desc}</div>
            <div class="buy-status-row">
              <span class="buy-kill-reward" data-gear-qty></span>
              <span class="status-pill pill-avail" data-status-pill>CHƯA MUA</span>
            </div>
          </div>
        `;
        btn.addEventListener('click', () => this.buyGear(g.id));
        this.dom.buyCatGear.appendChild(btn);
      }
    }

    refreshBuyMenuState() {
      const p = this.player;
      const buyState = this.canBuyNow();
      const freeMode = this.mode !== 'competitive';

      this.dom.buyMoney.textContent = `$${p.money.toLocaleString()}`;
      this.dom.buyWindowBadge.textContent = buyState.reason;
      this.dom.buyWindowBadge.style.color = buyState.ok ? '#4ade80' : '#ff6b7a';

      if (this.mode === 'competitive') {
        const nextLoss = this.getLossBonus(p.team);
        const streak = p.team === 'CT' ? this.lossStreakCT : this.lossStreakT;
        this.dom.buyEconSub.textContent = `Phe ${p.team} • Giới hạn $16,000 • Thưởng thua vòng sau: +$${nextLoss.toLocaleString()} (Chuỗi ${streak}/4) • Thắng vòng: +$3,250–$3,500`;
      } else {
        this.dom.buyEconSub.textContent = 'Chế độ tự do — Chọn mọi vũ khí, giáp & tiện ích CS2 miễn phí!';
      }

      // Update firearm cards
      this.dom.buyOverlay.querySelectorAll('[data-weapon]').forEach((el) => {
        const id = el.dataset.weapon;
        const w = Weapons.DEFS[id];
        const owned = p.slots[w.slot] === id;
        const canAfford = freeMode || p.money >= w.price;
        const pill = el.querySelector('[data-status-pill]');

        el.classList.remove('status-owned', 'status-locked');
        pill.className = 'status-pill';
        if (owned) {
          el.classList.add('status-owned');
          pill.classList.add('pill-owned');
          pill.textContent = '✓ ĐÃ TRANG BỊ';
        } else if (!buyState.ok) {
          el.classList.add('status-locked');
          pill.classList.add('pill-locked');
          pill.textContent = 'KHÓA MUA';
        } else if (!canAfford) {
          el.classList.add('status-locked');
          pill.classList.add('pill-locked');
          pill.textContent = `THIẾU $${(w.price - p.money).toLocaleString()}`;
        } else {
          pill.classList.add('pill-avail');
          pill.textContent = 'CHƯA MUA';
        }
      });

      // Update gear & utility cards
      this.dom.buyOverlay.querySelectorAll('[data-gear]').forEach((el) => {
        const gid = el.dataset.gear;
        const pill = el.querySelector('[data-status-pill]');
        const qtyEl = el.querySelector('[data-gear-qty]');
        const priceEl = el.querySelector('[data-gear-price]');

        let owned = false, cost = 0, qtyTxt = '', hidden = false;
        if (gid === 'kevlar') {
          cost = 650;
          owned = p.armor >= 100;
          qtyTxt = `Giáp: ${p.armor}/100`;
        } else if (gid === 'helmet') {
          cost = (p.armor >= 100 && !p.hasHelmet) ? 350 : 1000;
          owned = p.armor >= 100 && p.hasHelmet;
          qtyTxt = p.hasHelmet ? 'Đã có Mũ' : 'Chưa có Mũ';
        } else if (gid === 'kit') {
          cost = 400;
          hidden = (this.mode !== 'competitive' || p.team !== 'CT');
          owned = p.hasDefuseKit;
          qtyTxt = p.hasDefuseKit ? 'Gỡ C4: 5.0s' : 'Mặc định: 10.0s';
        } else if (gid === 'he') {
          cost = 300; owned = p.grenades.he >= 1; qtyTxt = `${p.grenades.he}/1`;
        } else if (gid === 'flash') {
          cost = 200; owned = p.grenades.flash >= 2; qtyTxt = `${p.grenades.flash}/2`;
        } else if (gid === 'smoke') {
          cost = 300; owned = p.grenades.smoke >= 1; qtyTxt = `${p.grenades.smoke}/1`;
        }

        el.classList.toggle('hidden', hidden);
        if (hidden) return;
        priceEl.textContent = `$${cost.toLocaleString()}`;
        qtyEl.textContent = qtyTxt;
        el.classList.remove('status-owned', 'status-locked');
        pill.className = 'status-pill';

        const canAfford = freeMode || p.money >= cost;
        if (owned) {
          el.classList.add('status-owned');
          pill.classList.add('pill-owned');
          pill.textContent = '✓ ĐÃ MUA';
        } else if (!buyState.ok) {
          el.classList.add('status-locked');
          pill.classList.add('pill-locked');
          pill.textContent = 'KHÓA MUA';
        } else if (!canAfford) {
          el.classList.add('status-locked');
          pill.classList.add('pill-locked');
          pill.textContent = `THIẾU $${(cost - p.money).toLocaleString()}`;
        } else {
          pill.classList.add('pill-avail');
          pill.textContent = 'CHƯA MUA';
        }
      });
    }

    buyWeapon(id) {
      const w = Weapons.DEFS[id];
      const p = this.player;
      const buyState = this.canBuyNow();
      if (!buyState.ok) return;
      const freeMode = this.mode !== 'competitive';
      const alreadyOwned = p.slots[w.slot] === id;
      if (alreadyOwned) {
        this.switchSlot(w.slot, true);
        this.toggleBuyMenu(false);
        return;
      }
      if (!freeMode) {
        if (p.money < w.price) return;
        p.money -= w.price;
      }
      p.slots[w.slot] = id;
      p.ammo[id] = w.magSize;
      p.reserve[id] = w.reserveMax;
      this.audio.playBuy();
      this.switchSlot(w.slot, true);
      this.updateHUD();
      this.refreshBuyMenuState();
      if (this.mode !== 'competitive') this.toggleBuyMenu(false);
    }

    buyGear(gid) {
      const p = this.player;
      const buyState = this.canBuyNow();
      if (!buyState.ok) return;
      const freeMode = this.mode !== 'competitive';

      if (gid === 'kevlar') {
        if (p.armor >= 100) return;
        if (!freeMode && p.money < 650) return;
        if (!freeMode) p.money -= 650;
        p.armor = 100;
      } else if (gid === 'helmet') {
        if (p.armor >= 100 && p.hasHelmet) return;
        const cost = (p.armor >= 100 && !p.hasHelmet) ? 350 : 1000;
        if (!freeMode && p.money < cost) return;
        if (!freeMode) p.money -= cost;
        p.armor = 100;
        p.hasHelmet = true;
      } else if (gid === 'kit') {
        if (p.hasDefuseKit || p.team !== 'CT') return;
        if (!freeMode && p.money < 400) return;
        if (!freeMode) p.money -= 400;
        p.hasDefuseKit = true;
      } else if (gid === 'he') {
        if (p.grenades.he >= 1) return;
        if (!freeMode && p.money < 300) return;
        if (!freeMode) p.money -= 300;
        p.grenades.he++;
      } else if (gid === 'flash') {
        if (p.grenades.flash >= 2) return;
        if (!freeMode && p.money < 200) return;
        if (!freeMode) p.money -= 200;
        p.grenades.flash++;
      } else if (gid === 'smoke') {
        if (p.grenades.smoke >= 1) return;
        if (!freeMode && p.money < 300) return;
        if (!freeMode) p.money -= 300;
        p.grenades.smoke++;
      }

      this.audio.playBuy();
      this.updateHUD();
      this.refreshBuyMenuState();
    }

    // ---------- Weapon & Grenade Slot Handling ----------
    getActiveWeapon() {
      const id = this.player.slots[this.player.activeSlot] || this.player.slots[2] || 'knife';
      return Weapons.DEFS[id];
    }

    cycleGrenadeSlot() {
      const p = this.player;
      const order = [4, 5, 6];
      const keys = { 4: 'he', 5: 'flash', 6: 'smoke' };
      const curIdx = order.indexOf(p.activeSlot);
      for (let step = 1; step <= 3; step++) {
        const slot = order[(curIdx + step) % 3];
        if (this.mode === 'practice' || p.grenades[keys[slot]] > 0) {
          this.switchSlot(slot);
          return;
        }
      }
    }

    switchSlot(slot, force) {
      const p = this.player;
      if (slot === 7 && !p.hasBomb) return;
      if (!p.slots[slot]) return;
      if (slot >= 4 && slot <= 6 && this.mode !== 'practice') {
        const gKey = slot === 4 ? 'he' : (slot === 5 ? 'flash' : 'smoke');
        if (p.grenades[gKey] <= 0) return;
      }
      if (slot === p.activeSlot && !force) return;
      if (slot !== p.activeSlot) {
        p.lastSlot = p.activeSlot;
        if (p.activeSlot <= 3 && p.slots[p.activeSlot]) p.lastGunSlot = p.activeSlot;
      }
      p.activeSlot = slot;
      const def = this.getActiveWeapon();
      p.reloading = false;
      p.reloadElapsed = 0;
      p.drawTimer = def.drawTime;
      p.inspectTimer = 0;
      p.shotIndex = 0;
      p.fireBloom = 0;
      p.recoilPitchDeg = 0;
      p.recoilYawDeg = 0;
      p.aimPunchPitch = 0;
      p.aimPunchYaw = 0;
      p.kickSnapPitch = 0;
      this.setScope(0);
      this.dom.reloadBarWrap.classList.add('hidden');

      if (def.isGrenade) this.audio.playGrenadePin();
      else if (def.isBomb) this.audio.playC4Keypad();
      else this.audio.playDraw(!!def.isMelee);
      this.updateHUD();
    }

    setScope(level) {
      const p = this.player;
      if (p.scopeLevel === level) return;
      p.scopeLevel = level;
      if (level > 0) {
        // Ensure zero residual recoil/punch drift and zero post-scope fire delay
        p.recoilPitchDeg = 0;
        p.recoilYawDeg = 0;
        p.aimPunchPitch = 0;
        p.aimPunchYaw = 0;
        p.kickSnapPitch = 0;
        p.fireCooldown = 0;
        p.pendingScope = false;
      }
      this.dom.scopeOverlay.classList.toggle('hidden', level === 0);
    }

    handleSecondaryAction() {
      const p = this.player;
      if (!p.alive || p.drawTimer > 0.1) return;
      const def = this.getActiveWeapon();
      if (def.hasScope && !p.reloading) {
        if (p.scopeLevel === 0 && p.fireCooldown > 0.35) {
          // Still in immediate post-shot recoil kick: queue scope so it opens cleanly & fires immediately
          p.pendingScope = true;
          return;
        }
        p.pendingScope = false;
        this.setScope((p.scopeLevel + 1) % 3);
        this.audio.playScope();
      } else if (def.isMelee) {
        this.tryFire(true);
      } else if (def.isGrenade) {
        this.throwGrenade(def, true);
      }
    }

    startInspect() {
      const p = this.player;
      if (!p.alive || p.reloading || p.scopeLevel > 0) return;
      p.inspectTimer = 2.0;
    }

    startReload() {
      const p = this.player;
      const def = this.getActiveWeapon();
      if (!p.alive || def.isMelee || def.isGrenade || def.isBomb || p.reloading) return;
      if (p.ammo[def.id] >= def.magSize || p.reserve[def.id] <= 0) return;
      p.reloading = true;
      p.reloadElapsed = 0;
      p.reloadSoundStage = 0;
      p.inspectTimer = 0;
      this.setScope(0);
      this.dom.reloadBarWrap.classList.remove('hidden');
    }

    getPlayerEyePos() {
      this.player._eye.x = this.player.pos.x;
      this.player._eye.y = this.player.pos.y + this.player.eyeHeight + this.player.stepSmoothY + this.player.landingDip;
      this.player._eye.z = this.player.pos.z;
      return this.player._eye;
    }

    showHitFeedback(text, styleClass) {
      const el = this.dom.hitFeedback;
      el.textContent = text;
      el.className = styleClass || '';
      clearTimeout(this._hitFbTimer);
      this._hitFbTimer = setTimeout(() => el.classList.add('hidden'), 650);
    }

    computeCurrentInaccuracyDeg() {
      const p = this.player;
      const def = this.getActiveWeapon();
      if (def.isMelee || def.isGrenade || def.isBomb) return 0;

      const horizSpeed = Math.hypot(p.vel.x, p.vel.z);
      const speedUnits = horizSpeed * UNITS_PER_METER;
      const maxSpeedUnits = (def.hasScope && p.scopeLevel > 0) ? def.scopedMoveSpeed : def.moveSpeed;

      let base = p.crouching ? def.inaccuracyCrouch : def.inaccuracyStand;
      if (def.hasScope && p.scopeLevel > 0) base = def.inaccuracyScoped;

      let movePenalty = 0;
      const speedRatio = speedUnits / Math.max(1, maxSpeedUnits);
      if (speedRatio > 0.34) {
        const excess = (speedRatio - 0.34) / 0.66;
        movePenalty = def.inaccuracyMove * excess * excess;
      } else if (speedRatio > 0.12) {
        movePenalty = def.inaccuracyMove * 0.04 * speedRatio;
      }

      const jumpPenalty = p.onGround ? 0 : def.inaccuracyJump;
      return base + movePenalty + jumpPenalty + p.fireBloom;
    }

    // ---------- Competitive C4 Plant, Defuse & Detonation (Pillar 6) ----------
    plantC4At(x, y, z, siteId, planterBot) {
      if (this.bomb.planted) return;
      this.bomb.planted = true;
      this.bomb.dropped = false;
      this.bomb.wasPlantedThisRound = true;
      this.bomb.site = siteId || 'A';
      this.bomb.x = x;
      this.bomb.y = y;
      this.bomb.z = z;
      this.bomb.timer = 40.0;
      this.bomb.beepAccum = 0;
      this.bomb.ledOn = true;
      this.bomb.ledTimer = 0.15;

      this.dom.bombAlertBar.classList.remove('hidden');
      this.dom.timerBox.classList.add('bomb-planted');
      this.audio.playC4Beep(1.0, 0.2);

      if (!planterBot) {
        this.player.hasBomb = false;
        this.awardPlayerMoney(300, 'ĐẶT BOM C4');
        this.switchSlot(this.player.slots[1] ? 1 : 2, true);
      }

      this.showBanner(`BOM C4 ĐÃ ĐẶT TẠI SITE ${this.bomb.site}!`, '40 giây trước khi phát nổ — CT cần tới gỡ bom [Giữ E]!', 't-win');
      // Alert all CT bots to immediately rotate toward the planted bombsite!
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (b.alive && b.team === 'CT') b.alertTo(x, z, 6.0);
      }
      this.updateHUD();
    }

    completeC4Defuse(defuserBot) {
      if (!this.bomb.planted || this.roundOverTimer > 0) return;
      this.bomb.planted = false;
      this.dom.bombAlertBar.classList.add('hidden');
      this.dom.timerBox.classList.remove('bomb-planted');
      this.dom.c4ActionWrap.classList.add('hidden');
      if (!defuserBot) this.awardPlayerMoney(300, 'GỠ BOM C4');
      this.endCompetitiveRound('CT', 'Bom C4 đã được gỡ an toàn!', 'defuse');
    }

    detonateC4() {
      if (!this.bomb.planted || this.roundOverTimer > 0) return;
      const bx = this.bomb.x, by = this.bomb.y, bz = this.bomb.z;
      this.bomb.planted = false;
      this.dom.bombAlertBar.classList.add('hidden');
      this.dom.timerBox.classList.remove('bomb-planted');
      this.dom.c4ActionWrap.classList.add('hidden');

      this.audio.playC4Detonate();
      this.renderer.spawnExplosion(bx, by + 0.5, bz, 'he');
      this.renderer.spawnExplosion(bx + 2.2, by + 1.0, bz - 1.5, 'he');
      this.renderer.spawnExplosion(bx - 2.0, by + 0.8, bz + 1.8, 'he');
      this.player.screenShake = 0.14;

      // Damage nearby survivors
      const distP = Vec3.dist({ x: bx, y: by, z: bz }, this.player.pos);
      if (this.player.alive && distP < 24) {
        this.damagePlayer(Math.round(140 * (1 - distP / 24)), null, false);
      }
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (b.alive && Vec3.distXZ({ x: bx, z: bz }, b) < 24) b.takeDamage(150, 50);
      }

      this.endCompetitiveRound('T', `Mục tiêu SITE ${this.bomb.site} đã bị phá hủy!`, 'detonate');
    }

    updateCompetitiveBomb(dt) {
      if (this.mode !== 'competitive') return;
      const p = this.player;
      const bomb = this.bomb;

      // Pick up dropped C4 if player is T and walks over it
      if (bomb.dropped && !bomb.planted && p.alive && p.team === 'T') {
        if (Vec3.distXZ(p.pos, bomb) < 2.2) {
          bomb.dropped = false;
          p.hasBomb = true;
          this.audio.playDraw(false);
          this.showBanner('ĐÃ NHẶT BOM C4', 'Tiến vào SITE A hoặc SITE B và giữ [E] để đặt bom!', '');
          this.updateHUD();
        }
      }

      // Tick planted C4 timer & accelerating CS2 beeps!
      if (bomb.planted && this.roundOverTimer <= 0) {
        bomb.timer = Math.max(0, bomb.timer - dt);
        if (bomb.ledTimer > 0) {
          bomb.ledTimer -= dt;
          if (bomb.ledTimer <= 0) bomb.ledOn = false;
        }
        const beepInterval = bomb.timer > 20 ? 0.95 : (bomb.timer > 10 ? 0.48 : (bomb.timer > 5 ? 0.24 : 0.13));
        bomb.beepAccum += dt;
        if (bomb.beepAccum >= beepInterval) {
          bomb.beepAccum = 0;
          bomb.ledOn = true;
          bomb.ledTimer = Math.min(0.11, beepInterval * 0.45);
          const distP = Vec3.distXZ(p.pos, bomb);
          const atten = clamp(1 - distP / 78, 0.12, 1.0);
          const urgency = clamp(1 - bomb.timer / 40, 0, 1);
          this.audio.playC4Beep(atten, urgency);
        }

        const bTxt = `BOM C4 TẠI SITE ${bomb.site} — ${bomb.timer.toFixed(1)}s`;
        if (this._uiCache.bombText !== bTxt) {
          this._uiCache.bombText = bTxt;
          this.dom.bombAlertText.textContent = bTxt;
        }

        if (bomb.timer <= 0) {
          this.detonateC4();
          return;
        }
      }

      // Player Hold-[E] Planting (T in Site A/B) or Defusing (CT near planted C4)
      let showPrompt = false;
      let promptLabel = '';
      let progressPct = -1;

      if (p.alive && !this.inFreezeTime && this.roundOverTimer <= 0) {
        const holdingE = !!this.keys['KeyE'];
        const horizSpd = Math.hypot(p.vel.x, p.vel.z);

        // T Planting C4 inside Site A or B
        if (p.team === 'T' && p.hasBomb && !bomb.planted) {
          const site = this.map.getBombSiteAt(p.pos.x, p.pos.z);
          if (site) {
            showPrompt = true;
            if (holdingE && p.onGround && horizSpd < 1.2) {
              if (!this.playerPlanting) {
                this.playerPlanting = true;
                this.playerPlantProgress = 0;
                this.switchSlot(7, true);
              }
              this.playerPlantProgress += dt;
              if (Math.floor(this.playerPlantProgress * 3.5) !== Math.floor((this.playerPlantProgress - dt) * 3.5)) {
                this.audio.playC4Keypad();
              }
              progressPct = clamp((this.playerPlantProgress / 3.2) * 100, 0, 100);
              promptLabel = `ĐANG ĐẶT BOM C4 TẠI SITE ${site}... (${Math.max(0, 3.2 - this.playerPlantProgress).toFixed(1)}s)`;
              if (this.playerPlantProgress >= 3.2) {
                this.playerPlanting = false;
                this.playerPlantProgress = 0;
                this.plantC4At(p.pos.x, p.pos.y, p.pos.z, site, null);
              }
            } else {
              this.playerPlanting = false;
              this.playerPlantProgress = 0;
              promptLabel = `[Giữ E] Đặt bom C4 tại SITE ${site} (3.2s)`;
            }
          } else {
            this.playerPlanting = false;
            this.playerPlantProgress = 0;
          }
        }
        // CT Defusing planted C4 within 2.8m
        else if (p.team === 'CT' && bomb.planted) {
          const distB = Vec3.distXZ(p.pos, bomb);
          if (distB < 2.8 && Math.abs(p.pos.y - bomb.y) < 1.4) {
            showPrompt = true;
            const defuseTime = p.hasDefuseKit ? 5.0 : 10.0;
            if (holdingE && p.onGround && horizSpd < 1.2) {
              if (!this.playerDefusing) {
                this.playerDefusing = true;
                this.playerDefuseProgress = 0;
                this.audio.playC4DefuseStart();
              }
              this.playerDefuseProgress += dt;
              progressPct = clamp((this.playerDefuseProgress / defuseTime) * 100, 0, 100);
              promptLabel = `ĐANG GỠ BOM C4${p.hasDefuseKit ? ' (KIT)' : ''}... (${Math.max(0, defuseTime - this.playerDefuseProgress).toFixed(1)}s)`;
              if (this.playerDefuseProgress >= defuseTime) {
                this.playerDefusing = false;
                this.playerDefuseProgress = 0;
                this.completeC4Defuse(null);
              }
            } else {
              this.playerDefusing = false;
              this.playerDefuseProgress = 0;
              promptLabel = `[Giữ E] Gỡ bom C4 (${defuseTime.toFixed(0)}s${p.hasDefuseKit ? ' — Có Kit' : ''})`;
            }
          } else {
            this.playerDefusing = false;
            this.playerDefuseProgress = 0;
          }
        }
      } else {
        this.playerPlanting = false;
        this.playerDefusing = false;
      }

      this.dom.c4ActionWrap.classList.toggle('hidden', !showPrompt);
      if (showPrompt) {
        if (this._uiCache.c4Label !== promptLabel) {
          this._uiCache.c4Label = promptLabel;
          this.dom.c4ActionLabel.textContent = promptLabel;
        }
        this.dom.c4ProgressTrack.classList.toggle('hidden', progressPct < 0);
        if (progressPct >= 0) this.dom.c4ProgressFill.style.width = `${progressPct.toFixed(1)}%`;
      }
    }

    cycleSpectateTarget() {
      const mates = this.bots.filter((b) => b.alive && b.team === this.player.team);
      if (!mates.length) { this.spectateBotId = null; return; }
      const idx = mates.findIndex((b) => b.id === this.spectateBotId);
      const next = mates[(idx + 1) % mates.length];
      this.spectateBotId = next.id;
    }

    // ---------- Grenade Throwing & Physics ----------
    throwGrenade(def, isUnderhand) {
      const p = this.player;
      if (p.fireCooldown > 0 || p.drawTimer > 0.08) return;
      const gKey = def.grenadeType;
      if (this.mode !== 'practice' && p.grenades[gKey] <= 0) return;

      this.clearSpawnProtection();
      if (this.mode !== 'practice') p.grenades[gKey]--;
      p.fireCooldown = 0.45;
      p.slashSwing = 1.0;
      this.audio.playGrenadeThrow();

      const eye = this.getPlayerEyePos();
      const dir = Math3D.dirFromAngles(p.yaw, clamp(p.pitch + 0.12, -1.4, 1.4));
      const speed = isUnderhand ? 9.2 : 18.8;

      this.grenades.push({
        type: gKey,
        ownerTeam: p.team,
        ownerName: p.name,
        x: eye.x + dir.x * 0.55,
        y: eye.y + dir.y * 0.35 - 0.06,
        z: eye.z + dir.z * 0.55,
        vx: dir.x * speed + p.vel.x * 0.38,
        vy: dir.y * speed + (isUnderhand ? 1.8 : 2.6) + p.vel.y * 0.25,
        vz: dir.z * speed + p.vel.z * 0.38,
        spin: 0,
        fuse: def.fuseTime,
        bounceCooldown: 0
      });

      this.updateHUD();
      if (this.mode !== 'practice' && p.grenades[gKey] <= 0) {
        setTimeout(() => {
          if (this.player.activeSlot === def.slot) {
            this.switchSlot(this.player.slots[this.player.lastGunSlot] ? this.player.lastGunSlot : 2);
          }
        }, 220);
      }
    }

    updateGrenadesAndSmokes(dt) {
      for (let i = this.grenades.length - 1; i >= 0; i--) {
        const g = this.grenades[i];
        g.fuse -= dt;
        g.bounceCooldown = Math.max(0, g.bounceCooldown - dt);
        g.vy -= 17.5 * dt;
        g.spin += dt * 11;

        const bounced = this.map.moveGrenade(g, dt);
        if (bounced && g.bounceCooldown <= 0) {
          g.bounceCooldown = 0.10;
          const dist = Vec3.dist(g, this.player.pos);
          this.audio.playGrenadeBounce(clamp(1.0 - dist / 45, 0.05, 0.85));
        }

        const speedSq = g.vx * g.vx + g.vy * g.vy + g.vz * g.vz;
        const smokeSettled = g.type === 'smoke' && g.fuse < 1.10 && Math.abs(g.vy) < 0.35 && speedSq < 1.4;
        if (g.fuse <= 0 || smokeSettled) {
          this.detonateGrenade(g);
          this.grenades.splice(i, 1);
        }
      }

      for (let i = this.smokes.length - 1; i >= 0; i--) {
        const sm = this.smokes[i];
        sm.age += dt;
        sm.life -= dt;
        if (sm.life <= 0) this.smokes.splice(i, 1);
      }
    }

    detonateGrenade(g) {
      const p = this.player;
      const pEye = this.getPlayerEyePos();
      const gPos = { x: g.x, y: g.y + 0.25, z: g.z };
      const distP = Vec3.dist(gPos, pEye);
      const atten = clamp(1.0 - distP / 65, 0.12, 1.0);

      if (g.type === 'he') {
        this.audio.playHEExplosion(atten);
        this.renderer.spawnExplosion(g.x, g.y, g.z, 'he');
        if (distP < 26) p.screenShake = Math.max(p.screenShake, (1 - distP / 26) * 0.072);

        const RADIUS = 15.5;
        for (let i = 0; i < this.bots.length; i++) {
          const bot = this.bots[i];
          if (!bot.alive || bot.team === g.ownerTeam) continue;
          const bCenter = { x: bot.x, y: bot.y + 1.1, z: bot.z };
          const d = Vec3.dist(gPos, bCenter);
          if (d < RADIUS && this.map.hasLineOfSight(gPos, bCenter)) {
            const raw = 125 * (1 - (d / RADIUS) * 0.72);
            const hpDmg = Math.max(15, Math.round(bot.armor > 0 ? raw * 0.75 : raw));
            const killed = bot.takeDamage(hpDmg, Math.round(raw * 0.34));
            this.renderer.spawnImpactSparks(bCenter, { x: 0, y: 1, z: 0 }, 'blood');
            p.hitConfirmTimer = 0.24;
            p.hitConfirmHS = false;
            this.showHitFeedback(killed ? `HE KILL (-${hpDmg})` : `HE -${hpDmg}`, killed ? 'hf-kill' : '');
            if (killed) this.onPlayerKill(bot, 'hegrenade', false, false);
          }
        }

        if (p.alive && distP < RADIUS * 0.80 && this.map.hasLineOfSight(gPos, pEye)) {
          const raw = 82 * (1 - distP / (RADIUS * 0.80));
          const scale = this.mode === 'practice' ? 0.25 : 0.72;
          if (raw * scale > 4) this.damagePlayer(Math.round(raw * scale), null, false);
        }
      } else if (g.type === 'flash') {
        this.renderer.spawnExplosion(g.x, g.y, g.z, 'flash');
        for (let i = 0; i < this.bots.length; i++) {
          const bot = this.bots[i];
          if (!bot.alive) continue;
          const bEye = bot.getEyePos();
          const d = Vec3.dist(gPos, bEye);
          if (d < 42 && this.map.hasLineOfSight(gPos, bEye, this.smokes)) {
            const botFwd = Math3D.forwardXZFromYaw(bot.yaw);
            const toFlash = Vec3.normalize({ x: gPos.x - bEye.x, y: 0, z: gPos.z - bEye.z });
            const facing = botFwd.x * toFlash.x + botFwd.z * toFlash.z;
            const dur = facing > 0.12 ? (5.0 + (1 - d / 42) * 2.2) : 2.6;
            bot.blindTimer = Math.max(bot.blindTimer, dur);
          }
        }

        let playerBlind = 0;
        if (p.alive && distP < 44 && this.map.hasLineOfSight(gPos, pEye, this.smokes)) {
          const camFwd = Math3D.dirFromAngles(p.yaw, p.pitch);
          const toFlash = Vec3.normalize(Vec3.sub(gPos, pEye));
          const dot = Vec3.dot(camFwd, toFlash);
          const distFactor = clamp(1 - distP / 48, 0.40, 1.0);
          if (dot > 0.20) playerBlind = clamp(2.10 * distFactor, 1.05, 2.10);
          else if (dot > -0.18) playerBlind = clamp(1.35 * distFactor, 0.55, 1.35);
          else playerBlind = clamp(0.50 * distFactor, 0.22, 0.55);
          p.flashBlind = Math.max(p.flashBlind, playerBlind);
        }
        this.audio.playFlashbang(playerBlind, atten);
      } else if (g.type === 'smoke') {
        this.audio.playSmokePop(atten);
        this.smokes.push({ x: g.x, y: Math.max(0, g.y - 0.1), z: g.z, radius: 6.8, age: 0, life: 18.0 });
      }
    }

    // ---------- Authentic CS2 Shooting, Aim-Punch & A-02 Wood Wallbang ----------
    tryFire(isHeavyMelee) {
      const p = this.player;
      if (!p.alive || this.isOverlayOpen() || this.inFreezeTime) return;
      if (p.fireCooldown > 0 || p.drawTimer > 0.05 || p.reloading) return;

      const def = this.getActiveWeapon();
      if (def.isBomb) return; // C4 uses [Hold E] inside Site A/B!
      p.inspectTimer = 0;
      this.clearSpawnProtection();

      if (def.isGrenade) { this.throwGrenade(def, false); return; }

      if (def.isMelee) {
        p.fireCooldown = isHeavyMelee ? def.heavyCycleTime : def.cycleTime;
        p.slashSwing = 1.0;
        this.audio.playShot('knife', 1.0);
        this.performKnifeHit(isHeavyMelee);
        return;
      }

      if (p.ammo[def.id] <= 0) {
        this.audio.playEmptyClick();
        p.fireCooldown = 0.25;
        this.startReload();
        return;
      }

      p.ammo[def.id]--;
      p.fireCooldown = def.cycleTime;
      p.timeSinceShot = 0;
      p.muzzleFlash = def.suppressed ? 0.30 : 1.0;
      p.kickZ = def.kickBack;
      p.kickPitch = def.kickPitch;
      p.boltSlide = 1.0;

      const crouchScale = p.crouching ? 0.82 : 1.0;
      const pat = Weapons.samplePattern(def.id, p.shotIndex, crouchScale);
      const inaccDeg = this.computeCurrentInaccuracyDeg();
      const spreadRand = Math3D.randSpread();

      const totalPitchRad = p.pitch + (pat.pitch + spreadRand.y * inaccDeg) * DEG2RAD;
      const totalYawRad = p.yaw + (pat.yaw + spreadRand.x * inaccDeg) * DEG2RAD;
      const bulletDir = Math3D.dirFromAngles(totalYawRad, totalPitchRad);

      const vpRatio = def.viewPunchRatio || 0.45;
      if (def.hasScope) {
        // Bolt-action sniper: instant crisp kickSnapPitch only, no delayed spray-pattern recoil carryover into next scope-in
        p.shotIndex = 0;
        p.recoilPitchDeg = 0;
        p.recoilYawDeg = 0;
        p.aimPunchPitch = 0;
        p.aimPunchYaw = 0;
      } else {
        p.shotIndex = Math.min(def.pattern.length - 1, p.shotIndex + 1);
        p.recoilPitchDeg = pat.pitch;
        p.recoilYawDeg = pat.yaw;
        p.aimPunchPitch = pat.pitch * vpRatio * DEG2RAD;
        p.aimPunchYaw = pat.yaw * (vpRatio * 0.88) * DEG2RAD;
      }
      const bloomCap = (def.maxFireBloom || 1.2) * (p.crouching ? 0.72 : 1.0);
      p.fireBloom = Math.min(bloomCap, p.fireBloom + def.inaccuracyFire);
      p.kickSnapPitch = Math.min(0.08, p.kickSnapPitch * 0.35 + (def.kickImpulseDeg || 0.4) * DEG2RAD);

      this.audio.playShot(def.id, 1.0);
      if (!def.suppressed) {
        for (let i = 0; i < this.bots.length; i++) {
          const b = this.bots[i];
          if (b.alive && b.team !== p.team && Vec3.distXZ(b, p.pos) < 28) b.alertTo(p.pos.x, p.pos.z, 1.6);
        }
      }

      const eye = this.getPlayerEyePos();
      const camFwd = Math3D.dirFromAngles(p.yaw, p.pitch);
      const camRight = Vec3.normalize(Vec3.cross(camFwd, { x: 0, y: 1, z: 0 }));
      const camUp = Vec3.cross(camRight, camFwd);
      if (def.id !== 'awp') this.renderer.spawnShell(eye, camRight, camUp, camFwd);

      const tracerStart = p.scopeLevel > 0
        ? Vec3.add(eye, Vec3.scale(camFwd, 0.8))
        : {
            x: eye.x + camRight.x * 0.17 - camUp.x * 0.11 + camFwd.x * 0.72,
            y: eye.y + camRight.y * 0.17 - camUp.y * 0.11 + camFwd.y * 0.72,
            z: eye.z + camRight.z * 0.17 - camUp.z * 0.11 + camFwd.z * 0.72
          };
      const showTracer = !def.suppressed || (p.shotIndex % 2 === 1);

      if (def.hasScope && p.scopeLevel > 0) this.setScope(0);

      const wallHit = this.map.raycast(eye, bulletDir, 135);
      let bestDist = wallHit ? wallHit.t : 135;
      let hitBot = null, botHitInfo = null;
      let targetHit = null;

      // Track real Aim Lab shot statistics whenever in active Aim Training session!
      const trackAimShot = (this.mode === 'practice' && this.aimSession.active && this.aimLab.category !== 'spray');
      if (trackAimShot) this.aimSession.shotsFired++;

      if (this.mode === 'practice' && this.aimTargets.length > 0) {
        const th = this.raycastAimTargets(eye, bulletDir, bestDist);
        if (th && th.hit.t < bestDist) {
          bestDist = th.hit.t;
          targetHit = th;
        }
      }

      for (let i = 0; i < this.bots.length; i++) {
        const bot = this.bots[i];
        if (!bot.alive || bot.team === p.team) continue;
        const bh = bot.raycastHitbox(eye, bulletDir, bestDist);
        if (bh && bh.t < bestDist) { bestDist = bh.t; hitBot = bot; botHitInfo = bh; targetHit = null; }
      }

      if (targetHit) {
        const tg = targetHit.target;
        const nowMs = performance.now();
        const refMs = Math.max(tg.spawnTime, this.aimSession.lastHitAt || this.aimSession.startedAt);
        const rtMs = Math.max(45, Math.round(nowMs - refMs));
        const speedBonus = clamp(Math.round((900 - rtMs) / 14), 0, 50);
        const pts = (targetHit.isBullseye ? 150 : 100) + speedBonus;

        if (trackAimShot) {
          this.aimSession.shotsHit++;
          this.aimSession.kills++;
          if (targetHit.isBullseye) this.aimSession.crits++;
          this.aimSession.score += pts;
          this.aimSession.reactionTimes.push(rtMs);
          this.aimSession.lastHitAt = nowMs;
        }

        this.audio.playTargetHit(targetHit.isBullseye);
        this.renderer.spawnImpactSparks(targetHit.hit.point, targetHit.hit.normal, targetHit.isBullseye ? 'headshot' : 'metal');
        if (showTracer) this.renderer.addTracer(tracerStart, targetHit.hit.point, def.tracerColor, def.suppressed);
        p.hitConfirmTimer = 0.16;
        p.hitConfirmHS = targetHit.isBullseye;
        this.showHitFeedback(
          targetHit.isBullseye ? `TÂM ĐỎ +${pts} • ${rtMs}ms` : `TRÚNG +${pts} • ${rtMs}ms`,
          targetHit.isBullseye ? 'hf-hs' : 'hf-kill'
        );

        // Immediately spawn a replacement target cleanly away from hit position!
        const prevPos = { x: tg.x, y: tg.y, z: tg.z };
        this.aimTargets[targetHit.index] = null;
        this.aimTargets[targetHit.index] = this.createAimTarget(targetHit.index, this.aimTargets.length, prevPos);
        this.updateAimStatsHUD();
      } else if (hitBot && botHitInfo) {
        if (trackAimShot) this.aimSession.shotsHit++;
        const dmg = Weapons.computeDamage(def.id, botHitInfo.zone, hitBot.armor > 0, botHitInfo.t);
        const isHS = botHitInfo.zone === 'head';
        const killed = hitBot.takeDamage(dmg.hpDmg, dmg.armorDmg, p.pos);
        this.renderer.spawnImpactSparks(botHitInfo.point, botHitInfo.normal, isHS ? 'headshot' : 'blood');
        if (showTracer) this.renderer.addTracer(tracerStart, botHitInfo.point, def.tracerColor, def.suppressed);
        p.hitConfirmTimer = 0.16;
        p.hitConfirmHS = isHS;
        if (isHS) {
          this.audio.playHeadshot(killed);
          this.showHitFeedback(killed ? `HEADSHOT KILL (-${dmg.hpDmg})` : `HEADSHOT (-${dmg.hpDmg})`, 'hf-hs');
        } else {
          this.audio.playBodyHit();
          this.showHitFeedback(killed ? `KILL (-${dmg.hpDmg})` : `-${dmg.hpDmg}`, killed ? 'hf-kill' : '');
        }
        if (killed) this.onPlayerKill(hitBot, def.id, isHS, false);
        if (trackAimShot) this.updateAimStatsHUD();
      } else if (wallHit) {
        if (showTracer) this.renderer.addTracer(tracerStart, wallHit.point, def.tracerColor, def.suppressed);
        this.renderer.addDecal(wallHit.point, wallHit.normal, wallHit.material === 'target');
        const sparkKind = wallHit.material === 'wood' ? 'wood' : (wallHit.material === 'metal' ? 'metal' : 'stone');
        this.renderer.spawnImpactSparks(wallHit.point, wallHit.normal, sparkKind);

        let wallbangHitBot = false;
        // A-02 Wooden Crate Wallbang Penetration!
        if (wallHit.material === 'wood' && def.woodPen && def.woodPen > 0 && wallHit.box) {
          const exit = this.map.rayBoxExit(eye, bulletDir, wallHit.box, wallHit.t);
          if (exit) {
            this.renderer.addDecal(exit.point, exit.normal, false);
            this.renderer.spawnImpactSparks(exit.point, exit.normal, 'wood');
            const penOrigin = {
              x: exit.point.x + bulletDir.x * 0.025,
              y: exit.point.y + bulletDir.y * 0.025,
              z: exit.point.z + bulletDir.z * 0.025
            };
            const remDist = Math.max(5, 125 - exit.t);
            const wbWall = this.map.raycast(penOrigin, bulletDir, remDist, wallHit.box.id);
            let wbBestT = wbWall ? wbWall.t : remDist;
            let wbBot = null, wbInfo = null;
            for (let i = 0; i < this.bots.length; i++) {
              const bot = this.bots[i];
              if (!bot.alive || bot.team === p.team) continue;
              const bh = bot.raycastHitbox(penOrigin, bulletDir, wbBestT);
              if (bh && bh.t < wbBestT) { wbBestT = bh.t; wbBot = bot; wbInfo = bh; }
            }
            const thickFactor = clamp(1.0 - (exit.thickness - 0.5) * 0.14, 0.45, 1.0);
            const penScale = def.woodPen * thickFactor;
            if (wbBot && wbInfo) {
              wallbangHitBot = true;
              if (trackAimShot) this.aimSession.shotsHit++;
              const rawDmg = Weapons.computeDamage(def.id, wbInfo.zone, wbBot.armor > 0, exit.t + wbInfo.t);
              const wbHp = Math.max(4, Math.round(rawDmg.hpDmg * penScale));
              const isHS = wbInfo.zone === 'head';
              const killed = wbBot.takeDamage(wbHp, Math.round(rawDmg.armorDmg * penScale), p.pos);
              this.renderer.spawnImpactSparks(wbInfo.point, wbInfo.normal, isHS ? 'headshot' : 'blood');
              this.renderer.addTracer(penOrigin, wbInfo.point, [1.0, 0.78, 0.35, 0.85], false);
              p.hitConfirmTimer = 0.18;
              p.hitConfirmHS = isHS;
              if (isHS) {
                this.audio.playHeadshot(killed);
                this.showHitFeedback(`WALLBANG HS (-${wbHp})`, 'hf-hs');
              } else {
                this.audio.playBodyHit();
                this.showHitFeedback(killed ? `WALLBANG KILL (-${wbHp})` : `WALLBANG -${wbHp}`, killed ? 'hf-kill' : '');
              }
              if (killed) this.onPlayerKill(wbBot, def.id, isHS, true);
            } else if (wbWall) {
              this.renderer.addTracer(penOrigin, wbWall.point, [1.0, 0.78, 0.35, 0.68], false);
              this.renderer.addDecal(wbWall.point, wbWall.normal, wbWall.material === 'target');
              this.renderer.spawnImpactSparks(wbWall.point, wbWall.normal, wbWall.material === 'wood' ? 'wood' : 'stone');
            } else {
              this.renderer.addTracer(penOrigin, Vec3.add(penOrigin, Vec3.scale(bulletDir, 45)), [1.0, 0.78, 0.35, 0.55], false);
            }
          }
        }
        if (trackAimShot && !wallbangHitBot) {
          this.aimSession.shotsMissed++;
          this.updateAimStatsHUD();
        }
      } else {
        if (showTracer) this.renderer.addTracer(tracerStart, Vec3.add(eye, Vec3.scale(bulletDir, 90)), def.tracerColor, def.suppressed);
        if (trackAimShot) {
          this.aimSession.shotsMissed++;
          this.updateAimStatsHUD();
        }
      }

      this.updateHUD();
    }

    performKnifeHit(isHeavy) {
      const p = this.player;
      const def = Weapons.DEFS.knife;
      const eye = this.getPlayerEyePos();
      const dir = Math3D.dirFromAngles(p.yaw, p.pitch);
      const range = isHeavy ? 2.15 : 2.45;
      let bestDist = range, hitBot = null, hitInfo = null;
      for (let i = 0; i < this.bots.length; i++) {
        const bot = this.bots[i];
        if (!bot.alive || bot.team === p.team) continue;
        const bh = bot.raycastHitbox(eye, dir, bestDist);
        if (bh && bh.t < bestDist) { bestDist = bh.t; hitBot = bot; hitInfo = bh; }
      }
      if (hitBot && hitInfo) {
        const botFwd = Math3D.forwardXZFromYaw(hitBot.yaw);
        const dotFwd = dir.x * botFwd.x + dir.z * botFwd.z;
        const isBackstab = isHeavy && dotFwd > 0.45;
        const dmg = isBackstab ? def.backstabDamage : (isHeavy ? def.heavyDamage : def.damage);
        const killed = hitBot.takeDamage(dmg, 10, p.pos);
        this.renderer.spawnImpactSparks(hitInfo.point, hitInfo.normal, isBackstab ? 'headshot' : 'blood');
        this.audio.playBodyHit();
        p.hitConfirmTimer = 0.18;
        p.hitConfirmHS = isBackstab;
        this.showHitFeedback(isBackstab ? `BACKSTAB (-${dmg})` : (killed ? `KNIFE KILL (-${dmg})` : `-${dmg}`), isBackstab ? 'hf-hs' : (killed ? 'hf-kill' : ''));
        if (killed) this.onPlayerKill(hitBot, 'knife', isBackstab, false);
      }
    }

    onBotKilledDropBomb(bot) {
      if (this.mode === 'competitive' && bot.hasBomb && !this.bomb.planted) {
        bot.hasBomb = false;
        this.bomb.dropped = true;
        this.bomb.x = bot.x;
        this.bomb.y = bot.y;
        this.bomb.z = bot.z;
      }
    }

    onPlayerKill(bot, weaponId, isHS, isWallbang) {
      const p = this.player;
      p.kills++;
      if (isHS) p.headshots++;
      p.roundKills++;
      p.roundKillHS.push(isHS);
      if (this.mode === 'deathmatch') this.scoreCT++;
      if (this.mode === 'practice' && this.aimSession.active && this.aimLab.category === 'bots') {
        const nowMs = performance.now();
        const refMs = Math.max(bot.spawnTime || this.aimSession.startedAt, this.aimSession.lastHitAt || this.aimSession.startedAt);
        const rtMs = Math.max(60, Math.round(nowMs - refMs));
        const speedBonus = clamp(Math.round((1100 - rtMs) / 18), 0, 50);
        this.aimSession.kills++;
        if (isHS) this.aimSession.crits++;
        this.aimSession.score += (isHS ? 150 : 100) + speedBonus;
        this.aimSession.reactionTimes.push(rtMs);
        this.aimSession.lastHitAt = nowMs;
        this.updateAimStatsHUD();
      }
      this.onBotKilledDropBomb(bot);

      const def = Weapons.DEFS[weaponId];
      const reward = (def && def.killReward) ? def.killReward : 300;
      const wLabel = def ? def.name : 'KILL';
      this.awardPlayerMoney(reward, `${wLabel} KILL`);

      this.audio.playKillChime(p.roundKills, isHS);
      this.pushKillFeed(p.name, p.team, bot.name, bot.team, weaponId, isHS, true, !!isWallbang);
      this.updateKillCards();
      this.updateHUD();
    }

    damagePlayer(dmg, attackerBot, isHS) {
      const p = this.player;
      if (!p.alive) return;
      if (p.spawnProtTimer > 0) return;

      // Helmet reduces headshot damage if player bought Kevlar + Helmet!
      let hpDmg = dmg;
      if (p.armor > 0) {
        const absorb = (isHS && !p.hasHelmet) ? 1.0 : 0.72;
        hpDmg = Math.max(1, Math.round(dmg * absorb));
        p.armor = Math.max(0, p.armor - Math.round(dmg * 0.34));
        if (p.armor === 0) p.hasHelmet = false;
      }
      p.hp = Math.max(0, p.hp - hpDmg);

      p.damagePunchPitch = Math.min(0.08, p.damagePunchPitch + (isHS ? 0.05 : 0.02));
      this.dom.damageVignette.style.opacity = '0.88';
      clearTimeout(this._dmgVigTimer);
      this._dmgVigTimer = setTimeout(() => { this.dom.damageVignette.style.opacity = '0'; }, 160);

      if (attackerBot) {
        const angleToAttacker = Math.atan2(attackerBot.x - p.pos.x, -(attackerBot.z - p.pos.z));
        this.spawnHitDirectionArc(angleToAttacker - p.yaw);
      }

      if (isHS) this.audio.playHeadshot(p.hp <= 0);
      else this.audio.playBodyHit();

      if (p.hp <= 0) {
        p.alive = false;
        p.deaths++;
        this.setScope(0);
        this.mouseDown = false;
        this.playerPlanting = false;
        this.playerDefusing = false;
        if (this.mode === 'competitive' && p.hasBomb && !this.bomb.planted) {
          p.hasBomb = false;
          this.bomb.dropped = true;
          this.bomb.x = p.pos.x;
          this.bomb.y = p.pos.y;
          this.bomb.z = p.pos.z;
        }
        if (this.mode === 'deathmatch') this.scoreT++;
        this.pushKillFeed(
          attackerBot ? attackerBot.name : 'BOM',
          attackerBot ? attackerBot.team : (p.team === 'CT' ? 'T' : 'CT'),
          p.name, p.team,
          attackerBot ? attackerBot.weaponId : 'hegrenade',
          isHS, true, false
        );
        p.respawnTimer = 2.8;
        this.dom.deathKiller.textContent = attackerBot
          ? `Bởi ${attackerBot.name} (${Weapons.DEFS[attackerBot.weaponId].name})${isHS ? ' • HEADSHOT!' : ''}`
          : 'Bởi vụ nổ bom!';
        if (this.mode === 'competitive') {
          this.cycleSpectateTarget();
        } else {
          this.dom.deathOverlay.classList.remove('hidden');
        }
      }

      this.updateLowHpVisuals();
      this.updateHUD();
    }

    spawnHitDirectionArc(relRad) {
      const el = document.createElement('div');
      el.className = 'hit-arc';
      el.style.transform = `rotate(${relRad * RAD2DEG}deg)`;
      this.dom.hitDirContainer.appendChild(el);
      setTimeout(() => el.remove(), 520);
    }

    // ---------- Player Physics & Low-HP Heartbeat ----------
    updatePlayer(dt) {
      const p = this.player;
      const def = this.getActiveWeapon();

      if (p.flashBlind > 0) p.flashBlind = Math.max(0, p.flashBlind - dt * 0.36);
      const flashStr = p.flashBlind > 0.005 ? Math.min(1, p.flashBlind).toFixed(2) : '0';
      if (this._uiCache.flashOp !== flashStr) {
        this._uiCache.flashOp = flashStr;
        this.dom.flashOverlay.style.opacity = flashStr;
      }

      // Subtle low-HP heartbeat cue when HP <= 25!
      if (p.alive && p.hp <= 25) {
        p.heartbeatTimer -= dt;
        if (p.heartbeatTimer <= 0) {
          p.heartbeatTimer = 1.08;
          this.audio.playHeartbeat();
        }
      } else {
        p.heartbeatTimer = 0.2;
      }

      if (!p.alive) {
        if (this.mode === 'deathmatch' || this.mode === 'practice') {
          p.respawnTimer -= dt;
          const txt = `Hồi sinh sau ${Math.max(0, p.respawnTimer).toFixed(1)}s...`;
          if (this._uiCache.respawn !== txt) { this._uiCache.respawn = txt; this.dom.deathRespawn.textContent = txt; }
          if (p.respawnTimer <= 0) {
            const sp = this.mode === 'practice' ? this.map.aimRange.playerSpawn : this.pickSafeRespawn();
            this.spawnPlayerAt(sp, false);
            this.updateHUD();
          }
        }
        return;
      }

      let fwdIn = 0, sideIn = 0;
      if (!this.inFreezeTime && !this.playerPlanting && !this.playerDefusing) {
        if (this.keys['KeyW']) fwdIn += 1;
        if (this.keys['KeyS']) fwdIn -= 1;
        if (this.keys['KeyD']) sideIn += 1;
        if (this.keys['KeyA']) sideIn -= 1;
      }

      // Deathmatch 2.5s Spawn Protection with 0.8s movement grace!
      if (p.spawnProtTimer > 0) {
        p.spawnProtTimer = Math.max(0, p.spawnProtTimer - dt);
        if (!p.spawnProtMoved && (fwdIn !== 0 || sideIn !== 0 || this.keys['Space'])) {
          p.spawnProtMoved = true;
          p.spawnProtMoveLeft = Math.min(p.spawnProtTimer, SPAWN_PROT_MOVE_GRACE);
        }
        if (p.spawnProtMoved) {
          p.spawnProtMoveLeft = Math.max(0, p.spawnProtMoveLeft - dt);
          if (p.spawnProtMoveLeft <= 0) p.spawnProtTimer = 0;
        }
        this.updateSpawnProtectionUI();
      }

      const wantCrouch = !!(this.keys['ControlLeft'] || this.keys['ControlRight'] || this.keys['KeyC'] || this.playerPlanting || this.playerDefusing);
      if (wantCrouch) p.crouching = true;
      else if (p.crouching && this.map.canStandAt(p.pos, PLAYER_RADIUS, 1.82)) p.crouching = false;

      p.walking = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
      p.eyeHeight = lerp(p.eyeHeight, p.crouching ? EYE_CROUCH : EYE_STAND, Math.min(1, dt * 15));

      const maxUnits = (def.hasScope && p.scopeLevel > 0) ? def.scopedMoveSpeed : def.moveSpeed;
      let maxSpeed = maxUnits / UNITS_PER_METER;
      if (p.crouching) maxSpeed *= 0.34;
      else if (p.walking) maxSpeed *= 0.52;

      const fwd = Math3D.forwardXZFromYaw(p.yaw);
      const right = Math3D.rightFromYaw(p.yaw);
      let wishX = fwd.x * fwdIn + right.x * sideIn;
      let wishZ = fwd.z * fwdIn + right.z * sideIn;
      const wishLen = Math.hypot(wishX, wishZ);
      if (wishLen > 1e-4) { wishX /= wishLen; wishZ /= wishLen; }

      if (p.onGround) {
        const speed = Math.hypot(p.vel.x, p.vel.z);
        if (speed > 0.001) {
          const control = speed < 2.0 ? 2.0 : speed;
          const scale = Math.max(0, speed - control * 5.4 * dt) / speed;
          p.vel.x *= scale; p.vel.z *= scale;
        }
        if (wishLen > 0) {
          const currentProj = p.vel.x * wishX + p.vel.z * wishZ;
          const addSpeed = maxSpeed - currentProj;
          if (addSpeed > 0) {
            const accel = currentProj < -0.25 ? 14.5 : 8.5;
            const accelSpeed = Math.min(addSpeed, accel * maxSpeed * dt);
            p.vel.x += accelSpeed * wishX;
            p.vel.z += accelSpeed * wishZ;
          }
        }
        if (this.keys['Space'] && !this.inFreezeTime && !this.playerPlanting && !this.playerDefusing) {
          p.vel.y = JUMP_VEL;
          p.onGround = false;
          this.audio.playJump();
        }
      } else if (wishLen > 0) {
        const airWish = Math.min(maxSpeed, 0.95);
        const currentProj = p.vel.x * wishX + p.vel.z * wishZ;
        const addSpeed = airWish - currentProj;
        if (addSpeed > 0) {
          const accelSpeed = Math.min(addSpeed, 12.0 * maxSpeed * dt);
          p.vel.x += accelSpeed * wishX;
          p.vel.z += accelSpeed * wishZ;
        }
      }

      const prevVelY = p.vel.y;
      p.vel.y -= GRAVITY * dt;
      const beforeY = p.pos.y;
      p.onGround = this.map.moveAndCollide(p.pos, p.vel, PLAYER_RADIUS, p.crouching ? 1.38 : 1.82, dt, 0.46);

      if (p.onGround && !p.wasOnGround && prevVelY < -2.6) {
        const impact = clamp((-prevVelY - 2.4) / 7.5, 0.25, 1.0);
        p.landingDip = -0.095 * impact;
        this.audio.playLand(impact);
      }
      p.wasOnGround = p.onGround;
      p.landingDip = lerp(p.landingDip, 0, Math.min(1, dt * 14));
      if (Math.abs(p.landingDip) < 0.001) p.landingDip = 0;

      const stepDelta = p.pos.y - beforeY;
      if (p.onGround && stepDelta > 0.08 && stepDelta <= 0.50) {
        p.stepSmoothY = clamp(p.stepSmoothY - stepDelta, -0.45, 0);
      }
      p.stepSmoothY = lerp(p.stepSmoothY, 0, Math.min(1, dt * 18));
      if (Math.abs(p.stepSmoothY) < 0.001) p.stepSmoothY = 0;

      const horizSpeed = Math.hypot(p.vel.x, p.vel.z);
      const targetFovOff = p.crouching ? -1.4 : ((def.isMelee && horizSpeed > 3.5) ? 1.8 : (horizSpeed > 4.2 && !p.walking ? 0.8 : 0));
      p.fovDynamicOffset = lerp(p.fovDynamicOffset, targetFovOff, Math.min(1, dt * 8));

      if (p.onGround && horizSpeed > 1.5 && !p.walking && !p.crouching) {
        p.footstepDist += horizSpeed * dt;
        if (p.footstepDist >= 2.25) {
          p.footstepDist = 0;
          this.audio.playFootstep(p.pos.y > 0.5);
          for (let i = 0; i < this.bots.length; i++) {
            const b = this.bots[i];
            if (b.alive && b.team !== p.team && Vec3.distXZ(b, p.pos) < 12.5) b.alertTo(p.pos.x, p.pos.z, 1.1);
          }
        }
      }

      if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);
      if (p.drawTimer > 0) p.drawTimer = Math.max(0, p.drawTimer - dt);
      if (p.inspectTimer > 0) p.inspectTimer = Math.max(0, p.inspectTimer - dt);
      if (p.muzzleFlash > 0) p.muzzleFlash = Math.max(0, p.muzzleFlash - dt * 16);
      if (p.hitConfirmTimer > 0) p.hitConfirmTimer = Math.max(0, p.hitConfirmTimer - dt);
      if (p.screenShake > 0) p.screenShake = Math.max(0, p.screenShake - dt * 0.14);
      p.timeSinceShot += dt;

      if (p.reloading) {
        p.reloadElapsed += dt;
        const pct = clamp(p.reloadElapsed / def.reloadTime, 0, 1);
        this.dom.reloadFill.style.width = `${(pct * 100).toFixed(1)}%`;
        let stageTxt = 'THÁO BĂNG ĐẠN...';
        if (pct > 0.78) stageTxt = 'LÊN ĐẠN...';
        else if (pct > 0.36) stageTxt = 'LẮP BĂNG ĐẠN...';
        if (this._uiCache.reloadStage !== stageTxt) { this._uiCache.reloadStage = stageTxt; this.dom.reloadLabel.textContent = stageTxt; }
        if (pct > 0.14 && p.reloadSoundStage === 0) { p.reloadSoundStage = 1; this.audio.playReload('out'); }
        if (pct > 0.58 && p.reloadSoundStage === 1) { p.reloadSoundStage = 2; this.audio.playReload('in'); }
        if (pct > 0.84 && p.reloadSoundStage === 2) { p.reloadSoundStage = 3; p.boltSlide = 1.0; this.audio.playReload('bolt'); }
        if (p.reloadElapsed >= def.reloadTime) {
          const take = Math.min(def.magSize - p.ammo[def.id], p.reserve[def.id]);
          p.ammo[def.id] += take;
          if (this.mode !== 'practice') p.reserve[def.id] -= take;
          p.reloading = false;
          this.dom.reloadBarWrap.classList.add('hidden');
          this.updateHUD();
        }
      }

      if (p.pendingScope && def.hasScope && !p.reloading && p.scopeLevel === 0 && p.fireCooldown <= 0.35) {
        p.pendingScope = false;
        this.setScope(1);
        this.audio.playScope();
      }
      if (!def.isMelee && !def.isGrenade && !def.isBomb && !p.reloading && p.fireCooldown <= 0 && p.ammo[def.id] === 0 && p.reserve[def.id] > 0) {
        this.startReload();
      }
      if (this.mouseDown && def.auto && p.fireCooldown <= 0 && !p.reloading && p.drawTimer <= 0.05) {
        this.tryFire(false);
      }

      const resetDelay = Math.min(0.28, (def.cycleTime || 0.1) + 0.045);
      if (p.timeSinceShot > resetDelay) {
        const recSpeed = 1.0 / Math.max(0.14, def.recoveryTime || 0.35);
        p.shotIndex = Math.max(0, p.shotIndex - dt * recSpeed * 24);
        const crouchScale = p.crouching ? 0.82 : 1.0;
        const pat = Weapons.samplePattern(def.id, p.shotIndex, crouchScale);
        const settle = Math.min(1, dt * recSpeed * 4.5);
        p.recoilPitchDeg = lerp(p.recoilPitchDeg, p.shotIndex > 0.1 ? pat.pitch : 0, settle);
        p.recoilYawDeg = lerp(p.recoilYawDeg, p.shotIndex > 0.1 ? pat.yaw : 0, settle);
        const vpRatio = def.viewPunchRatio || 0.45;
        p.aimPunchPitch = lerp(p.aimPunchPitch, p.recoilPitchDeg * vpRatio * DEG2RAD, settle);
        p.aimPunchYaw = lerp(p.aimPunchYaw, p.recoilYawDeg * (vpRatio * 0.88) * DEG2RAD, settle);
      }

      p.kickSnapPitch = lerp(p.kickSnapPitch, 0, Math.min(1, dt * 24));
      p.damagePunchPitch = lerp(p.damagePunchPitch, 0, Math.min(1, dt * 12));
      p.fireBloom = Math.max(0, p.fireBloom - dt * ((def.inaccuracyFire || 0.2) / Math.max(0.15, def.recoveryTime || 0.35)) * 2.5);

      p.kickZ = lerp(p.kickZ, 0, Math.min(1, dt * 18));
      p.kickPitch = lerp(p.kickPitch, 0, Math.min(1, dt * 16));
      p.boltSlide = Math.max(0, p.boltSlide - dt * 9);
      p.slashSwing = Math.max(0, p.slashSwing - dt * 4.5);
      p.swayX = lerp(p.swayX, 0, Math.min(1, dt * 12));
      p.swayY = lerp(p.swayY, 0, Math.min(1, dt * 12));
      p.swayYaw = lerp(p.swayYaw, 0, Math.min(1, dt * 12));

      if (p.onGround && horizSpeed > 0.3) p.bobPhase += dt * (4.5 + horizSpeed * 1.4);

      if (p.scopeLevel > 0) {
        const blurPx = clamp((horizSpeed * UNITS_PER_METER - 28) * 0.045, 0, 5.5).toFixed(1) + 'px';
        if (this._uiCache.scopeBlur !== blurPx) { this._uiCache.scopeBlur = blurPx; this.dom.scopeLens.style.setProperty('--scope-blur', blurPx); }
      }

      if (this.settings.showTelemetry) {
        const spdU = Math.round(horizSpeed * UNITS_PER_METER);
        let stanceTxt = 'ĐỨNG YÊN';
        if (!p.onGround) stanceTxt = 'NHẢY';
        else if (p.crouching) stanceTxt = spdU > 8 ? 'NGỒI DI CHUYỂN' : 'NGỒI [CTRL]';
        else if (p.walking && spdU > 8) stanceTxt = 'ĐI ÊM [SHIFT]';
        else if (spdU > 12) stanceTxt = 'CHẠY';
        if (this._uiCache.stance !== stanceTxt) { this._uiCache.stance = stanceTxt; this.dom.telStance.textContent = stanceTxt; }
        const velStr = `SPD ${spdU}`;
        if (this._uiCache.vel !== velStr) { this._uiCache.vel = velStr; this.dom.telVel.textContent = velStr; }
        const acc = this.computeCurrentInaccuracyDeg();
        let accTxt, accCls;
        if (!p.onGround) { accTxt = 'AIRBORNE'; accCls = 'acc-bad'; }
        else if (spdU <= maxUnits * 0.34) { accTxt = p.crouching ? 'CROUCH ACCURATE' : 'COUNTER-STRAFED ✓'; accCls = 'acc-good'; }
        else if (acc < 1.6) { accTxt = 'WALK ACCURATE'; accCls = 'acc-warn'; }
        else { accTxt = 'MOVING (INACCURATE)'; accCls = 'acc-bad'; }
        if (this._uiCache.acc !== accTxt) { this._uiCache.acc = accTxt; this.dom.telAcc.textContent = accTxt; }
        if (this._uiCache.accCls !== accCls) { this._uiCache.accCls = accCls; this.dom.telAcc.className = accCls; }
      }

      const zone = this.map.getZoneName(p.pos.x, p.pos.z);
      if (this._uiCache.zone !== zone) { this._uiCache.zone = zone; this.dom.zoneLabel.textContent = zone; }
    }

    // ---------- Round & Competitive Economy Rules ----------
    updateMatchRules(dt) {
      if (this.inFreezeTime) {
        this.freezeTimer -= dt;
        if (this.freezeTimer <= 0) this.inFreezeTime = false;
      }

      if (this.mode === 'competitive') {
        if (this.buyWindowTimer > 0) this.buyWindowTimer = Math.max(0, this.buyWindowTimer - dt);
        const buyOk = this.canBuyNow();
        const showBuyPill = this.player.alive && buyOk.ok && !this.bomb.planted;
        this.dom.buyTimePill.classList.toggle('hidden', !showBuyPill);
        if (showBuyPill) {
          const txt = this.inFreezeTime
            ? `[B] MUA SÚNG — BẮT ĐẦU SAU ${Math.ceil(this.freezeTimer)}s`
            : `[B] KHO VŨ KHÍ ĐANG MỞ — ${Math.ceil(this.buyWindowTimer)}s`;
          if (this._uiCache.buyPill !== txt) { this._uiCache.buyPill = txt; this.dom.buyTimePill.textContent = txt; }
        }

        if (this.roundOverTimer > 0) {
          this.roundOverTimer -= dt;
          if (this.roundOverTimer <= 0) {
            if (this.scoreCT >= COMP_WIN_ROUNDS || this.scoreT >= COMP_WIN_ROUNDS) {
              this.scoreCT = 0; this.scoreT = 0; this.roundNumber = 1;
              this.lossStreakCT = 0; this.lossStreakT = 0;
              this.player.money = 800;
              this.player.survivedLastRound = false;
            } else {
              this.roundNumber++;
            }
            this.setupCompetitiveRound();
          }
          return;
        }

        let ctAlive = (this.player.alive && this.player.team === 'CT') ? 1 : 0;
        let tAlive  = (this.player.alive && this.player.team === 'T') ? 1 : 0;
        for (let i = 0; i < this.bots.length; i++) {
          if (this.bots[i].alive) {
            if (this.bots[i].team === 'CT') ctAlive++;
            else tAlive++;
          }
        }
        const ctStr = `${ctAlive} CT`, tStr = `${tAlive} T`;
        if (this._uiCache.aliveCT !== ctStr) { this._uiCache.aliveCT = ctStr; this.dom.aliveCT.textContent = ctStr; }
        if (this._uiCache.aliveT !== tStr) { this._uiCache.aliveT = tStr; this.dom.aliveT.textContent = tStr; }

        if (!this.inFreezeTime) {
          if (!this.bomb.planted) {
            this.roundTimer -= dt;
            if (tAlive === 0) this.endCompetitiveRound('CT', 'Toàn bộ Terrorists đã bị tiêu diệt!', 'elim');
            else if (ctAlive === 0) this.endCompetitiveRound('T', 'Toàn bộ Counter-Terrorists đã bị tiêu diệt!', 'elim');
            else if (this.roundTimer <= 0) this.endCompetitiveRound('CT', 'Hết giờ — Phe CT bảo vệ thành công!', 'time');
          } else {
            // Once C4 is planted, T wins if all CTs die; CT MUST defuse even if all Ts die!
            if (ctAlive === 0) this.endCompetitiveRound('T', 'Phe CT bị tiêu diệt khi bom C4 đang kích hoạt!', 'elim');
          }
        }
      } else if (this.mode === 'deathmatch') {
        this.dom.buyTimePill.classList.add('hidden');
        this.roundTimer = Math.max(0, this.roundTimer - dt);
        if (this.roundTimer <= 0) {
          this.roundTimer = 300;
          this.showBanner('MATCH RESET', `Tổng kết: ${this.player.kills} Kills (${this.getHSPercent()}% HS)`, '');
        }
      } else {
        this.dom.buyTimePill.classList.add('hidden');
      }

      // Format top timer (red C4 countdown if planted!)
      const secs = this.bomb.planted ? Math.max(0, Math.ceil(this.bomb.timer)) : Math.max(0, Math.ceil(this.roundTimer));
      const timerStr = this.bomb.planted
        ? `C4 00:${String(secs).padStart(2, '0')}`
        : `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
      if (this._uiCache.timer !== timerStr) { this._uiCache.timer = timerStr; this.dom.roundTimer.textContent = timerStr; }
    }

    endCompetitiveRound(winner, reason, endType) {
      if (this.roundOverTimer > 0) return;
      this.player.survivedLastRound = this.player.alive;
      const pTeam = this.player.team;
      const playerWon = (winner === pTeam);

      if (winner === 'CT') {
        this.scoreCT++;
        this.lossStreakCT = Math.max(0, this.lossStreakCT - 1);
        this.lossStreakT = Math.min(4, this.lossStreakT + 1);
      } else {
        this.scoreT++;
        this.lossStreakT = Math.max(0, this.lossStreakT - 1);
        this.lossStreakCT = Math.min(4, this.lossStreakCT + 1);
      }

      // Authentic CS2 Round-End Economy Calculation!
      let reward = 0;
      let rewardTag = '';
      if (playerWon) {
        reward = (endType === 'defuse' || endType === 'detonate') ? 3500 : 3250;
        rewardTag = (endType === 'defuse') ? 'GỠ BOM THẮNG' : (endType === 'detonate' ? 'NỔ C4 THẮNG' : 'THẮNG ROUND');
      } else {
        const lossIdx = Math.max(0, (pTeam === 'CT' ? this.lossStreakCT : this.lossStreakT) - 1);
        const baseLoss = LOSS_BONUS_TABLE[clamp(lossIdx, 0, 4)];
        if (pTeam === 'T' && endType === 'time' && this.player.alive) {
          // Authentic CS2: T surviving time-out without planting gets $0!
          reward = 0;
          rewardTag = 'HẾT GIỜ ($0)';
        } else {
          reward = baseLoss;
          rewardTag = `THƯỞNG THUA (LV.${lossIdx + 1})`;
          if (pTeam === 'T' && this.bomb.wasPlantedThisRound) {
            reward += 800;
            rewardTag += ' + $800 ĐẶT C4';
          }
        }
      }

      if (reward > 0) this.awardPlayerMoney(reward, rewardTag);

      this.roundOverTimer = 4.2;
      this.audio.playRoundBanner(playerWon);

      const matchDone = this.scoreCT >= COMP_WIN_ROUNDS || this.scoreT >= COMP_WIN_ROUNDS;
      const title = matchDone
        ? (this.scoreCT >= COMP_WIN_ROUNDS ? 'CT CHIẾN THẮNG CHUNG CUỘC!' : 'T CHIẾN THẮNG CHUNG CUỘC!')
        : (winner === 'CT' ? 'COUNTER-TERRORISTS WIN' : 'TERRORISTS WIN');
      this.showBanner(title, `${reason}${reward > 0 ? ` • +$${reward.toLocaleString()}` : ''}`, winner === 'CT' ? 'ct-win' : 't-win');
      this.updateHUD();
    }

    // ---------- HUD, Crosshair & Minimap ----------
    getHSPercent() {
      return this.player.kills > 0 ? Math.round((this.player.headshots / this.player.kills) * 100) : 0;
    }

    updateHUD() {
      const p = this.player;
      const def = this.getActiveWeapon();

      this.dom.hp.textContent = p.hp;
      this.dom.hpBar.style.width = `${p.hp}%`;
      this.dom.armor.textContent = p.armor;
      this.dom.armorBar.style.width = `${p.armor}%`;
      this.dom.badgeHelmet.classList.toggle('hidden', !p.hasHelmet || p.armor <= 0);
      this.dom.badgeKit.classList.toggle('hidden', !p.hasDefuseKit);
      this.dom.badgeC4.classList.toggle('hidden', !p.hasBomb);
      this.dom.slot7El.classList.toggle('hidden', !p.hasBomb);

      this.dom.money.textContent = `$${p.money.toLocaleString()}`;
      if (this.mode === 'competitive') {
        this.dom.lossBadge.textContent = `THUA +$${this.getLossBonus(p.team).toLocaleString()}`;
      }
      this.dom.scoreCT.textContent = this.scoreCT;
      this.dom.scoreT.textContent = this.scoreT;

      this.dom.nadeHeCount.textContent = this.mode === 'practice' ? '∞' : p.grenades.he;
      this.dom.nadeFlashCount.textContent = this.mode === 'practice' ? '∞' : p.grenades.flash;
      this.dom.nadeSmokeCount.textContent = this.mode === 'practice' ? '∞' : p.grenades.smoke;

      this.dom.weaponName.textContent = def.name;
      if (def.isMelee) {
        this.dom.ammo.textContent = '∞';
        this.dom.ammo.classList.remove('low');
        this.dom.reserve.textContent = 'MELEE';
      } else if (def.isBomb) {
        this.dom.ammo.textContent = 'C4';
        this.dom.ammo.classList.remove('low');
        this.dom.reserve.textContent = 'GIỮ [E]';
      } else if (def.isGrenade) {
        this.dom.ammo.textContent = this.mode === 'practice' ? '∞' : p.grenades[def.grenadeType];
        this.dom.ammo.classList.remove('low');
        this.dom.reserve.textContent = 'LMB/RMB';
      } else {
        const cur = p.ammo[def.id] || 0;
        this.dom.ammo.textContent = cur;
        this.dom.ammo.classList.toggle('low', cur <= Math.max(2, Math.floor(def.magSize * 0.25)));
        this.dom.reserve.textContent = this.mode === 'practice' ? '∞' : (p.reserve[def.id] || 0);
      }

      this.dom.slot1Name.textContent = p.slots[1] ? Weapons.DEFS[p.slots[1]].name : '— TRỐNG —';
      this.dom.slot2Name.textContent = Weapons.DEFS[p.slots[2]].name;
      this.dom.slot3Name.textContent = Weapons.DEFS[p.slots[3]].name;
      this.dom.slotEls.forEach((el) => {
        const s = parseInt(el.dataset.slot, 10);
        el.classList.toggle('active', s === p.activeSlot);
        if (s === 1) el.classList.toggle('empty', !p.slots[1]);
        else if (s >= 4 && s <= 6 && this.mode !== 'practice') {
          const gk = s === 4 ? 'he' : (s === 5 ? 'flash' : 'smoke');
          el.classList.toggle('empty', p.grenades[gk] <= 0);
        } else {
          el.classList.remove('empty');
        }
      });
    }

    updateKillCards() {
      const p = this.player;
      const shown = Math.min(5, p.roundKills);
      this.dom.killCards.forEach((el, i) => {
        const active = i < shown;
        el.classList.toggle('active', active);
        el.classList.toggle('hs', active && !!p.roundKillHS[p.roundKillHS.length - shown + i]);
      });
    }

    pushKillFeed(killer, killerTeam, victim, victimTeam, weaponId, isHS, isOwn, isWallbang) {
      const el = document.createElement('div');
      el.className = 'kf-item' + (isOwn ? ' kf-own' : '');
      const wName = (Weapons.DEFS[weaponId] && Weapons.DEFS[weaponId].name) || weaponId.toUpperCase();
      el.innerHTML = `
        <span class="${killerTeam === 'CT' ? 'kf-ct' : 'kf-t'}">${killer}</span>
        <span class="kf-weap">${wName}</span>
        ${isWallbang ? '<span class="kf-weap" title="Wallbang">WB</span>' : ''}
        ${isHS ? '<span class="kf-hs" title="Headshot">⌖</span>' : ''}
        <span class="${victimTeam === 'CT' ? 'kf-ct' : 'kf-t'}">${victim}</span>
      `;
      this.dom.killFeed.prepend(el);
      while (this.dom.killFeed.children.length > 5) this.dom.killFeed.lastChild.remove();
      setTimeout(() => el.remove(), 5500);
    }

    showBanner(title, sub, cls) {
      this.dom.roundBannerTitle.textContent = title;
      this.dom.roundBannerSub.textContent = sub;
      this.dom.roundBanner.className = cls || '';
      clearTimeout(this._bannerTimer);
      this._bannerTimer = setTimeout(() => this.dom.roundBanner.classList.add('hidden'), 3400);
    }

    renderScoreboard() {
      const pRow = {
        name: `${this.player.name} (Bạn)${this.player.hasBomb ? ' [C4]' : ''}`,
        kills: this.player.kills,
        deaths: this.player.deaths,
        hs: this.getHSPercent(),
        extra: this.mode === 'competitive' ? `$${this.player.money.toLocaleString()}` : `${this.player.kills * 2}`,
        alive: this.player.alive,
        isPlayer: true
      };
      const ctList = this.player.team === 'CT' ? [pRow] : [];
      const tList  = this.player.team === 'T' ? [pRow] : [];
      for (const b of this.bots) {
        const row = {
          name: `${b.name}${b.hasBomb && b.team === this.player.team ? ' [C4]' : ''}`,
          kills: b.kills,
          deaths: b.deaths,
          hs: b.kills > 0 ? Math.round((b.headshots / b.kills) * 100) : 0,
          extra: `${b.kills * 2}`,
          alive: b.alive,
          isPlayer: false
        };
        if (b.team === 'CT') ctList.push(row);
        else tList.push(row);
      }
      ctList.sort((a, b) => b.kills - a.kills);
      tList.sort((a, b) => b.kills - a.kills);
      const renderRows = (list) => list.map((r) => `
        <tr class="${r.isPlayer ? 'is-player' : ''} ${r.alive ? '' : 'is-dead'}">
          <td>${r.name}</td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.hs}%</td><td>${r.extra}</td>
        </tr>
      `).join('');
      this.dom.sbCT.textContent = this.scoreCT;
      this.dom.sbT.textContent = this.scoreT;
      this.dom.sbCTBody.innerHTML = renderRows(ctList);
      this.dom.sbTBody.innerHTML = renderRows(tList);
      this.dom.sbModeInfo.textContent = `${this.dom.modeBadge.textContent} — ROUND ${this.roundNumber} (CHẠM ${COMP_WIN_ROUNDS} THẮNG)`;
    }

    drawCrosshair() {
      const ctx = this.xhairCtx;
      const S = 360, half = 180;
      ctx.clearRect(0, 0, S, S);
      if (!this.started || this.isOverlayOpen() || !this.player.alive) return;
      if (this.player.scopeLevel > 0) return;

      const p = this.player;
      const def = this.getActiveWeapon();
      const mode = this.settings.xhairMode;
      const color = this.settings.xhairColor;

      let cx = half, cy = half;
      const fovRad = this.settings.fov * DEG2RAD;
      const focalPx = (window.innerHeight * 0.5) / Math.tan(fovRad * 0.5);

      if (mode === 'follow' && !def.isMelee && !def.isGrenade && !def.isBomb) {
        const remPitchRad = p.recoilPitchDeg * DEG2RAD - p.aimPunchPitch;
        const remYawRad = p.recoilYawDeg * DEG2RAD - p.aimPunchYaw;
        cx = clamp(half + Math.tan(remYawRad) * focalPx, 24, S - 24);
        cy = clamp(half - Math.tan(remPitchRad) * focalPx, 24, S - 24);
      }

      if (this.mode === 'practice' && this.settings.showSprayGuide && !def.isMelee && !def.isGrenade && !def.isBomb && def.pattern.length > 3) {
        const nearWall = p.pos.x > 18 && p.pos.x < 31 && p.pos.z < -42 && Math.cos(p.yaw) > 0.5;
        if (nearWall) {
          const curIdx = Math.floor(p.shotIndex);
          for (let i = 0; i < def.pattern.length; i++) {
            const pt = def.pattern[i];
            const gx = half - Math.tan(pt[1] * DEG2RAD) * focalPx * 0.52;
            const gy = half + Math.tan(pt[0] * DEG2RAD) * focalPx * 0.52;
            ctx.beginPath();
            ctx.arc(gx, gy, i === curIdx ? 4.5 : 2.2, 0, Math.PI * 2);
            ctx.fillStyle = i === curIdx ? '#f5a623' : (i < curIdx ? 'rgba(46,255,107,0.45)' : 'rgba(255,255,255,0.35)');
            ctx.fill();
          }
        }
      }

      if (def.isGrenade || def.isBomb) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(half, half, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#f5a623';
        ctx.beginPath(); ctx.arc(half, half, 2, 0, Math.PI * 2); ctx.fill();
        return;
      }

      const inaccDeg = this.computeCurrentInaccuracyDeg();
      let gap = 4.5;
      if (mode === 'dynamic' || mode === 'follow') gap = 3.5 + clamp(inaccDeg * 6.5, 0, 38);
      const len = 8.5, thick = 2;

      if (mode === 'dot') {
        ctx.fillStyle = 'rgba(0,0,0,0.85)';
        ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(cx, cy, 2.0, 0, Math.PI * 2); ctx.fill();
      } else {
        const drawBar = (x, y, w, h) => {
          ctx.fillStyle = 'rgba(0,0,0,0.85)';
          ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
          ctx.fillStyle = color;
          ctx.fillRect(x, y, w, h);
        };
        drawBar(cx - gap - len, cy - 1, len, thick);
        drawBar(cx + gap,       cy - 1, len, thick);
        drawBar(cx - 1, cy - gap - len, thick, len);
        drawBar(cx - 1, cy + gap,       thick, len);
      }

      if (p.hitConfirmTimer > 0) {
        const a = p.hitConfirmTimer / 0.16;
        ctx.strokeStyle = p.hitConfirmHS ? `rgba(255, 65, 85, ${a})` : `rgba(255, 255, 255, ${a * 0.75})`;
        ctx.lineWidth = p.hitConfirmHS ? 2.4 : 1.6;
        const d1 = 5, d2 = p.hitConfirmHS ? 13 : 10;
        ctx.beginPath();
        ctx.moveTo(half - d2, half - d2); ctx.lineTo(half - d1, half - d1);
        ctx.moveTo(half + d2, half - d2); ctx.lineTo(half + d1, half - d1);
        ctx.moveTo(half - d2, half + d2); ctx.lineTo(half - d1, half + d1);
        ctx.moveTo(half + d2, half + d2); ctx.lineTo(half + d1, half + d1);
        ctx.stroke();
      }
    }

    drawRadar() {
      const ctx = this.radarCtx;
      const S = this.radarCanvas.width;
      const half = S * 0.5;
      const sc = this.radarScale;

      ctx.fillStyle = '#0c131d';
      ctx.fillRect(0, 0, S, S);

      // Use spectated teammate position if dead in Competitive!
      let refX = this.player.pos.x, refZ = this.player.pos.z, refYaw = this.player.yaw;
      if (!this.player.alive && this.mode === 'competitive' && this.spectateBotId) {
        const sb = this.bots.find((b) => b.id === this.spectateBotId && b.alive);
        if (sb) { refX = sb.x; refZ = sb.z; refYaw = sb.yaw; }
      }

      const cosY = Math.cos(refYaw);
      const sinY = Math.sin(refYaw);

      ctx.save();
      ctx.translate(half, half);
      ctx.rotate(-refYaw);
      ctx.drawImage(
        this.radarBgCanvas,
        -this.radarBgCanvas.width * 0.5 - refX * sc,
        -this.radarBgCanvas.height * 0.5 - refZ * sc
      );
      ctx.restore();

      const toRadar = (wx, wz) => {
        const dx = wx - refX, dz = wz - refZ;
        return {
          x: half + (dx * cosY + dz * sinY) * sc,
          y: half + (-dx * sinY + dz * cosY) * sc
        };
      };

      // Upright Gold Bombsite A & B Labels on Radar (Cát Vàng Diagonal Corners!)
      const siteAPt = toRadar(41.5, -42.5);
      const siteBPt = toRadar(-41.5, 42.5);
      ctx.font = '900 14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(245, 166, 35, 0.95)';
      if (siteAPt.x > 10 && siteAPt.x < S - 10 && siteAPt.y > 10 && siteAPt.y < S - 10) ctx.fillText('A', siteAPt.x, siteAPt.y);
      if (siteBPt.x > 10 && siteBPt.x < S - 10 && siteBPt.y > 10 && siteBPt.y < S - 10) ctx.fillText('B', siteBPt.x, siteBPt.y);

      // Active Smoke Clouds
      for (let i = 0; i < this.smokes.length; i++) {
        const sm = this.smokes[i];
        const pt = toRadar(sm.x, sm.z);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, sm.radius * sc, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(215, 224, 232, 0.58)';
        ctx.fill();
      }

      // Planted or Dropped C4 Bomb Icon on Radar!
      if (this.mode === 'competitive' && (this.bomb.planted || this.bomb.dropped)) {
        const bpt = toRadar(this.bomb.x, this.bomb.z);
        const bx = clamp(bpt.x, 10, S - 10), by = clamp(bpt.y, 10, S - 10);
        ctx.beginPath();
        ctx.arc(bx, by, this.bomb.planted && this.bomb.ledOn ? 7.5 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = this.bomb.planted ? 'rgba(255, 55, 70, 0.95)' : 'rgba(245, 166, 35, 0.95)';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // FOV Cone
      ctx.fillStyle = 'rgba(93, 156, 236, 0.18)';
      ctx.beginPath();
      ctx.moveTo(half, half);
      ctx.arc(half, half, 54, -Math.PI * 0.5 - 0.55, -Math.PI * 0.5 + 0.55);
      ctx.closePath();
      ctx.fill();

      // Bots on Radar
      const pEye = this.getPlayerEyePos();
      for (let i = 0; i < this.bots.length; i++) {
        const bot = this.bots[i];
        if (!bot.alive) continue;
        const isAlly = bot.team === this.player.team;
        const dist = Vec3.distXZ(bot, { x: refX, z: refZ });
        const visible = isAlly || this.mode === 'practice' || bot.radarRevealTimer > 0 ||
                        dist < 16 || (dist < 48 && this.map.hasLineOfSight(pEye, bot.getEyePos(), this.smokes));
        if (!visible) continue;

        const pt = toRadar(bot.x, bot.z);
        ctx.beginPath();
        ctx.arc(clamp(pt.x, 7, S - 7), clamp(pt.y, 7, S - 7), 4.4, 0, Math.PI * 2);
        ctx.fillStyle = isAlly ? '#5d9cec' : '#ff4757';
        ctx.fill();
        ctx.strokeStyle = '#0b1018';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Aim Training Targets on Radar (Practice Mode)
      if (this.mode === 'practice' && this.aimTargets.length > 0) {
        for (let i = 0; i < this.aimTargets.length; i++) {
          const tg = this.aimTargets[i];
          if (!tg || !tg.alive) continue;
          const pt = toRadar(tg.x, tg.z);
          ctx.beginPath();
          ctx.arc(clamp(pt.x, 7, S - 7), clamp(pt.y, 7, S - 7), 4.0, 0, Math.PI * 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fill();
          ctx.strokeStyle = '#ff3b5c';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }

      // Player Chevron
      ctx.fillStyle = '#2eff6b';
      ctx.beginPath();
      ctx.moveTo(half, half - 6.5);
      ctx.lineTo(half + 5, half + 5.5);
      ctx.lineTo(half, half + 2.8);
      ctx.lineTo(half - 5, half + 5.5);
      ctx.closePath();
      ctx.fill();
    }

    // ---------- Main Loop ----------
    loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      this.fpsAccum += dt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.45) {
        this.fpsDisplay = Math.round(this.fpsFrames / this.fpsAccum);
        this.dom.telFps.textContent = `${this.fpsDisplay} FPS`;
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      if (!this.started) {
        this.menuOrbitAngle += dt * 0.14;
        const camX = Math.sin(this.menuOrbitAngle) * 24.5;
        const camZ = Math.cos(this.menuOrbitAngle) * 24.5;
        this.renderer.render({
          camPos: { x: camX, y: 10.2, z: camZ },
          camYaw: Math.atan2(-camX, camZ),
          camPitch: -0.35,
          fovDeg: 72,
          playerTeam: this.player.team,
          bots: this.bots,
          aimTargets: this.mode === 'practice' ? this.aimTargets : null,
          grenades: this.grenades,
          smokes: this.smokes,
          bomb: null,
          viewmodelState: { hideModel: true },
          muzzleFlash: 0
        });
      } else {
        if (!this.isOverlayOpen()) {
          this.consumeMouseInput();
          this.updatePlayer(dt);
          this.updateGrenadesAndSmokes(dt);
          this.updateCompetitiveBomb(dt);
          this.updateAimLab(dt);
          Bots.updateBots(this.bots, this, dt);
          this.updateMatchRules(dt);
          this.renderer.updateVFX(dt);
        }

        const p = this.player;
        const def = this.getActiveWeapon();
        let camPos = this.getPlayerEyePos();
        let camYaw = p.yaw + p.aimPunchYaw;
        let camPitch = clamp(p.pitch + p.aimPunchPitch + p.kickSnapPitch + p.damagePunchPitch, -1.5, 1.5);
        let hideVM = !p.alive || p.scopeLevel > 0;

        // Competitive Teammate Spectator Camera when player died mid-round!
        if (!p.alive && this.mode === 'competitive') {
          let specBot = this.bots.find((b) => b.id === this.spectateBotId && b.alive);
          if (!specBot) { this.cycleSpectateTarget(); specBot = this.bots.find((b) => b.id === this.spectateBotId && b.alive); }
          if (specBot) {
            const backX = -Math.sin(specBot.yaw) * 2.2;
            const backZ = Math.cos(specBot.yaw) * 2.2;
            camPos = { x: specBot.x + backX, y: specBot.y + 2.1, z: specBot.z + backZ };
            camYaw = specBot.yaw;
            camPitch = -0.14;
            const stxt = `ĐANG QUAN SÁT: ${specBot.name} (${specBot.hp} HP) • [Space] Đổi đồng đội`;
            if (this._uiCache.specTxt !== stxt) { this._uiCache.specTxt = stxt; this.dom.spectatePill.textContent = stxt; }
            this.dom.spectatePill.classList.remove('hidden');
          } else {
            this.dom.spectatePill.classList.add('hidden');
          }
        }

        const activeFov = p.scopeLevel === 2 ? 15 : (p.scopeLevel === 1 ? 40 : (this.settings.fov + p.fovDynamicOffset));
        const horizSpeed = Math.hypot(p.vel.x, p.vel.z);
        const bobScale = p.onGround ? clamp(horizSpeed / 5.5, 0, 1) * (p.walking ? 0.25 : (p.crouching ? 0.45 : 1.15)) : 0;

        let inspectYaw = 0, inspectRoll = 0, inspectPitch = 0;
        if (p.inspectTimer > 0) {
          const env = Math.sin((1 - p.inspectTimer / 2.0) * Math.PI);
          inspectYaw = env * (def.isMelee ? 1.4 : 0.72);
          inspectRoll = env * (def.isMelee ? 0.85 : 0.38);
          inspectPitch = env * 0.18;
        }

        let reloadDip = 0, reloadRoll = 0, magDrop = 0;
        if (p.reloading) {
          const prog = clamp(p.reloadElapsed / def.reloadTime, 0, 1);
          reloadDip = Math.sin(prog * Math.PI);
          reloadRoll = Math.sin(prog * Math.PI) * 0.32;
          magDrop = (prog > 0.14 && prog < 0.65) ? Math.sin(((prog - 0.14) / 0.51) * Math.PI) : 0;
        }

        const shakeX = p.screenShake > 0 ? (Math.random() - 0.5) * p.screenShake : 0;
        const shakeY = p.screenShake > 0 ? (Math.random() - 0.5) * p.screenShake : 0;

        this.renderer.render({
          camPos,
          camYaw: camYaw + shakeX,
          camPitch: clamp(camPitch + shakeY, -1.5, 1.5),
          fovDeg: activeFov,
          playerTeam: this.player.team,
          bots: this.bots,
          aimTargets: this.mode === 'practice' ? this.aimTargets : null,
          grenades: this.grenades,
          smokes: this.smokes,
          bomb: this.mode === 'competitive' ? this.bomb : null,
          muzzleFlash: p.muzzleFlash,
          viewmodelState: {
            hideModel: hideVM,
            weaponId: def.id,
            muzzleTip: def.muzzleTip,
            kickZ: p.kickZ,
            kickPitch: p.kickPitch,
            boltSlide: p.boltSlide,
            slashSwing: p.slashSwing,
            magDrop,
            drawOffset: def.drawTime > 0 ? clamp(p.drawTimer / def.drawTime, 0, 1) : 0,
            reloadDip,
            reloadRoll,
            inspectYaw,
            inspectRoll,
            inspectPitch,
            swayX: p.swayX,
            swayY: p.swayY,
            swayYaw: p.swayYaw,
            swayRoll: -(this.keys['KeyD'] ? 0.025 : 0) + (this.keys['KeyA'] ? 0.025 : 0) + (p.crouching ? 0.045 : 0),
            bobX: Math.cos(p.bobPhase) * 0.012 * bobScale,
            bobY: Math.abs(Math.sin(p.bobPhase)) * 0.013 * bobScale + clamp(-p.vel.y * 0.004, -0.025, 0.025) + p.landingDip * 0.35
          }
        });

        this.drawCrosshair();

        this.radarTimer -= dt;
        if (this.radarTimer <= 0) {
          this.radarTimer = 0.06;
          this.drawRadar();
        }
      }

      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    global.strike2 = new Strike2Game();
  });
})(window);
