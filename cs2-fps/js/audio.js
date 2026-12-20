/* =========================================================
   STRIKE 2 — Procedural CS2 Web Audio Synthesizer
   Weapons, Helmet Dink, Multi-Kill Chimes, Footsteps,
   + HE Explosion, Flashbang Pop/Tinnitus, Smoke Hiss & Bounces
   ========================================================= */
(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuf = null;
      this.volume = 0.75;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.002;
      comp.release.value = 0.12;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      const sr = this.ctx.sampleRate;
      const len = sr * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.masterGain) this.masterGain.gain.value = this.volume;
    }

    playNoise(startTime, dur, filterType, freq, q, gainPeak, gainEnd) {
      if (!this.ctx || !this.noiseBuf) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = filterType;
      filt.frequency.setValueAtTime(freq, startTime);
      filt.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.0001, gainPeak), startTime);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainEnd || 0.001), startTime + dur);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      src.start(startTime, Math.random() * 0.8, dur + 0.02);
    }

    playTone(startTime, dur, type, freqStart, freqEnd, gainPeak) {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, startTime);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + dur);
      }
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.0001, gainPeak), startTime);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.01);
    }

    // ---------- Weapon Gunshots ----------
    playShot(weaponId, distScale) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const s = distScale !== undefined ? distScale : 1.0;
      if (s < 0.04) return;

      if (weaponId === 'ak47') {
        this.playTone(t, 0.12, 'triangle', 155, 42, 0.72 * s);
        this.playNoise(t, 0.075, 'bandpass', 1150, 1.0, 0.85 * s);
        this.playNoise(t, 0.035, 'highpass', 2600, 0.7, 0.52 * s);
        this.playNoise(t + 0.03, 0.22, 'lowpass', 720, 0.8, 0.30 * s);
        this.playTone(t + 0.02, 0.03, 'square', 820, 480, 0.10 * s);
      } else if (weaponId === 'm4a1s') {
        this.playTone(t, 0.055, 'sine', 210, 88, 0.28 * s);
        this.playNoise(t, 0.048, 'bandpass', 2900, 1.5, 0.42 * s);
        this.playNoise(t, 0.07, 'highpass', 4200, 0.9, 0.24 * s);
        this.playTone(t + 0.012, 0.024, 'triangle', 1350, 750, 0.12 * s);
      } else if (weaponId === 'm4a4') {
        this.playTone(t, 0.095, 'triangle', 195, 58, 0.56 * s);
        this.playNoise(t, 0.065, 'bandpass', 1680, 1.1, 0.72 * s);
        this.playNoise(t, 0.03, 'highpass', 3200, 0.8, 0.45 * s);
        this.playNoise(t + 0.025, 0.17, 'lowpass', 880, 0.7, 0.22 * s);
      } else if (weaponId === 'mp9') {
        // High-rate CS2 MP9 SMG snappy metallic pop!
        this.playTone(t, 0.052, 'triangle', 270, 95, 0.42 * s);
        this.playNoise(t, 0.042, 'bandpass', 2250, 1.35, 0.62 * s);
        this.playNoise(t, 0.022, 'highpass', 3800, 0.8, 0.34 * s);
      } else if (weaponId === 'awp') {
        this.playTone(t, 0.28, 'sine', 120, 26, 0.95 * s);
        this.playTone(t, 0.16, 'sawtooth', 95, 34, 0.48 * s);
        this.playNoise(t, 0.16, 'bandpass', 850, 0.65, 0.95 * s);
        this.playNoise(t, 0.06, 'highpass', 2200, 0.7, 0.65 * s);
        this.playNoise(t + 0.05, 0.48, 'lowpass', 620, 0.6, 0.45 * s);
        if (s > 0.7) {
          this.playNoise(t + 0.42, 0.05, 'bandpass', 3200, 3.0, 0.24);
          this.playTone(t + 0.43, 0.04, 'square', 980, 1280, 0.09);
          this.playNoise(t + 0.62, 0.055, 'bandpass', 2600, 2.5, 0.26);
          this.playTone(t + 0.63, 0.045, 'square', 1120, 740, 0.11);
        }
      } else if (weaponId === 'deagle') {
        this.playTone(t, 0.15, 'triangle', 180, 44, 0.82 * s);
        this.playNoise(t, 0.09, 'bandpass', 1420, 0.95, 0.88 * s);
        this.playNoise(t, 0.045, 'highpass', 3100, 0.8, 0.56 * s);
        this.playNoise(t + 0.03, 0.26, 'lowpass', 760, 0.7, 0.34 * s);
      } else if (weaponId === 'usps') {
        this.playTone(t, 0.045, 'sine', 260, 110, 0.22 * s);
        this.playNoise(t, 0.04, 'bandpass', 3400, 1.8, 0.36 * s);
        this.playTone(t + 0.008, 0.02, 'triangle', 1650, 920, 0.10 * s);
      } else if (weaponId === 'knife') {
        this.playNoise(t, 0.11, 'bandpass', 1900, 2.2, 0.32 * s);
        this.playTone(t, 0.09, 'sine', 620, 280, 0.14 * s);
      }
    }

    // ---------- CS2 Grenade Audio ----------
    playGrenadePin() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.07, 'sine', 2800, 3600, 0.14);
      this.playNoise(t, 0.045, 'highpass', 3600, 2.0, 0.18);
    }

    playGrenadeThrow() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playNoise(t, 0.13, 'bandpass', 950, 1.4, 0.28);
      this.playTone(t, 0.11, 'sine', 420, 170, 0.12);
    }

    playGrenadeBounce(atten) {
      this.init();
      if (!this.ctx) return;
      const s = atten !== undefined ? atten : 0.7;
      if (s < 0.05) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.065, 'triangle', 1750 + Math.random() * 350, 1280, 0.22 * s);
      this.playNoise(t, 0.035, 'bandpass', 2400, 2.8, 0.18 * s);
    }

    playHEExplosion(atten) {
      this.init();
      if (!this.ctx) return;
      const s = atten !== undefined ? atten : 1.0;
      const t = this.ctx.currentTime;
      // Concussive sub-bass shockwave + gritty debris roar
      this.playTone(t, 0.52, 'sine', 92, 20, 1.0 * s);
      this.playTone(t, 0.30, 'sawtooth', 75, 24, 0.55 * s);
      this.playNoise(t, 0.28, 'lowpass', 1200, 0.6, 0.98 * s);
      this.playNoise(t + 0.04, 0.85, 'lowpass', 520, 0.5, 0.62 * s);
      this.playNoise(t, 0.12, 'bandpass', 2200, 0.9, 0.65 * s);
    }

    playFlashbang(blindStrength, atten) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const s = atten !== undefined ? atten : 1.0;
      // Sharp crisp CS2 Flashbang *POP-CRACK*
      this.playNoise(t, 0.16, 'highpass', 1750, 0.7, 0.95 * s);
      this.playTone(t, 0.12, 'triangle', 340, 82, 0.72 * s);
      // Prolonged authentic CS2 ear-ringing tinnitus proportional to flash duration!
      if (blindStrength > 0.2) {
        const ringStr = Math.min(1.0, blindStrength);
        const ringDur = 1.6 + Math.min(1.85, blindStrength) * 1.9;
        this.playTone(t + 0.03, ringDur, 'sine', 3450, 3390, 0.25 * ringStr);
      }
    }

    playSmokePop(atten) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const s = atten !== undefined ? atten : 0.8;
      // Canister pop + pressurized hiss
      this.playTone(t, 0.09, 'sine', 220, 65, 0.42 * s);
      this.playNoise(t + 0.02, 1.35, 'bandpass', 1650, 0.85, 0.45 * s, 0.005);
      this.playNoise(t + 0.02, 1.10, 'highpass', 3200, 0.7, 0.22 * s, 0.002);
    }

    // ---------- Feedback & Utility Audio ----------
    playHeadshot(isKill) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.14, 'triangle', 2740, 2580, 0.42);
      this.playTone(t, 0.11, 'sine', 3920, 3680, 0.30);
      this.playNoise(t, 0.075, 'bandpass', 1450, 1.3, 0.46);
      if (isKill) this.playTone(t + 0.02, 0.16, 'sine', 520, 220, 0.28);
    }

    playBodyHit() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.055, 'sine', 180, 75, 0.26);
      this.playNoise(t, 0.035, 'bandpass', 950, 1.4, 0.20);
    }

    playKillChime(streakCount, isHeadshot) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
      const idx = Math.min(notes.length - 1, Math.max(0, streakCount - 1));
      const base = notes[idx];
      this.playTone(t, 0.24, 'triangle', base, base * 1.005, 0.24);
      this.playTone(t + 0.025, 0.28, 'sine', base * 1.5, base * 1.5, isHeadshot ? 0.22 : 0.14);
      if (streakCount >= 5) {
        this.playTone(t + 0.09, 0.42, 'triangle', base * 2.0, base * 2.0, 0.22);
      }
    }

    playReload(phase) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (phase === 'out') {
        this.playNoise(t, 0.055, 'bandpass', 2200, 2.5, 0.24);
        this.playTone(t, 0.05, 'square', 520, 320, 0.09);
      } else if (phase === 'in') {
        this.playTone(t, 0.06, 'triangle', 260, 140, 0.28);
        this.playNoise(t + 0.015, 0.045, 'bandpass', 1800, 2.0, 0.22);
      } else if (phase === 'bolt') {
        this.playNoise(t, 0.045, 'bandpass', 3200, 2.8, 0.26);
        this.playNoise(t + 0.085, 0.05, 'bandpass', 2500, 2.2, 0.28);
        this.playTone(t + 0.085, 0.04, 'square', 960, 620, 0.11);
      }
    }

    playDraw(isKnife) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (isKnife) {
        this.playTone(t, 0.19, 'sine', 2400, 4100, 0.16);
        this.playNoise(t, 0.09, 'highpass', 5200, 1.5, 0.22);
      } else {
        this.playNoise(t, 0.055, 'bandpass', 1700, 1.6, 0.18);
        this.playNoise(t + 0.08, 0.04, 'bandpass', 2900, 2.4, 0.16);
      }
    }

    playScope() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.04, 'sine', 1420, 980, 0.18);
      this.playNoise(t, 0.025, 'highpass', 4000, 2.0, 0.14);
    }

    playEmptyClick() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.025, 'square', 1350, 820, 0.14);
    }

    playFootstep(isMetal) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (isMetal) {
        this.playTone(t, 0.045, 'triangle', 420, 240, 0.12);
        this.playNoise(t, 0.04, 'bandpass', 2100, 2.5, 0.12);
      } else {
        this.playNoise(t, 0.055, 'bandpass', 620 + Math.random() * 180, 1.1, 0.16);
        this.playTone(t, 0.04, 'sine', 110, 58, 0.12);
      }
    }

    playJump() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playNoise(t, 0.06, 'bandpass', 900, 1.4, 0.11);
      this.playTone(t, 0.05, 'sine', 95, 135, 0.08);
    }

    playLand(impactStrength) {
      this.init();
      if (!this.ctx) return;
      const s = Math.max(0.25, Math.min(1.0, impactStrength || 0.6));
      const t = this.ctx.currentTime;
      this.playTone(t, 0.09, 'sine', 120, 42, 0.28 * s);
      this.playNoise(t, 0.08, 'lowpass', 680, 0.9, 0.26 * s);
    }

    playBuy() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.07, 'triangle', 740, 980, 0.18);
      this.playTone(t + 0.05, 0.09, 'triangle', 980, 1320, 0.16);
    }

    playRoundBanner(isWin) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (isWin) {
        this.playTone(t, 0.25, 'triangle', 440, 440, 0.22);
        this.playTone(t + 0.14, 0.28, 'triangle', 554.37, 554.37, 0.22);
        this.playTone(t + 0.28, 0.45, 'triangle', 659.25, 659.25, 0.26);
      } else {
        this.playTone(t, 0.28, 'sawtooth', 311, 293, 0.18);
        this.playTone(t + 0.22, 0.45, 'sawtooth', 261, 220, 0.20);
      }
    }

    // ---------- CS2 Competitive C4 Bomb & Low-HP Audio ----------
    playC4Keypad() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.045, 'square', 1750 + Math.random() * 450, 1750, 0.12);
    }

    playC4Beep(atten, urgency) {
      this.init();
      if (!this.ctx) return;
      const s = atten !== undefined ? atten : 0.9;
      if (s < 0.04) return;
      const t = this.ctx.currentTime;
      const freq = 2600 + (urgency || 0) * 520;
      this.playTone(t, 0.095, 'sine', freq, freq, 0.34 * s);
      this.playTone(t, 0.06, 'triangle', freq * 0.5, freq * 0.5, 0.12 * s);
    }

    playC4DefuseStart() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.06, 'triangle', 920, 1320, 0.18);
      this.playTone(t + 0.07, 0.08, 'triangle', 1320, 1680, 0.16);
    }

    playC4Detonate() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      // Massive cinematic CS2 C4 explosion!
      this.playTone(t, 1.35, 'sine', 74, 16, 1.0);
      this.playTone(t, 0.85, 'sawtooth', 58, 18, 0.62);
      this.playNoise(t, 0.55, 'lowpass', 950, 0.5, 1.0);
      this.playNoise(t + 0.08, 1.80, 'lowpass', 380, 0.45, 0.78);
    }

    playHeartbeat() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.08, 'sine', 64, 42, 0.22);
      this.playTone(t + 0.16, 0.09, 'sine', 56, 38, 0.16);
    }

    // Crisp Aim Training Target Hit & Session Complete Audio
    playTargetHit(isBullseye) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (isBullseye) {
        this.playTone(t, 0.14, 'triangle', 1560, 1620, 0.34);
        this.playTone(t + 0.015, 0.18, 'sine', 2340, 2400, 0.24);
      } else {
        this.playTone(t, 0.09, 'triangle', 880, 720, 0.28);
        this.playNoise(t, 0.03, 'bandpass', 2200, 1.8, 0.16);
      }
    }

    playWaveClear() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.playTone(t, 0.18, 'triangle', 523.25, 523.25, 0.22);
      this.playTone(t + 0.09, 0.20, 'triangle', 659.25, 659.25, 0.24);
      this.playTone(t + 0.18, 0.32, 'triangle', 783.99, 783.99, 0.26);
    }
  }

  global.SoundEngine = SoundEngine;
})(window);
