/**
 * scene-3d.js
 * Sân chơi Vật lý 3D WebGL (Three.js r147):
 *  - Phong cảnh thiên nhiên 3D hữu tình (núi non, hồ nước, rừng cây, trăng & mây trôi)
 *  - 3 Boss 3D chi tiết cao: Khủng Long Bạo Chúa, Voi Siêu To, Sư Tử Chúa Tể
 *  - Hiệu ứng chiến đấu 3D: Chùm hồ quang đa tia, sóng xung kích, mưa tia lửa, rung camera
 *  - Chống leak GPU triệt để (dispose geometry/material + tách riêng Boss & Scenic)
 */

(function () {
  'use strict';

  class LabAudio {
    constructor() {
      this.enabled = true;
      this.ctx = null;
      this.master = null;
      this._bossClips = {};
    }

    _playBeastClip(kind, volume = 0.82) {
      if (!this.enabled) return false;
      const assetKey = kind === 'mammoth' ? 'audio_mammoth' : kind === 'lion' ? 'audio_lion' : 'audio_trex';
      const fallbackPath =
        kind === 'mammoth'
          ? 'assets/audio/boss2_mammoth_1200ms.mp3'
          : kind === 'lion'
            ? 'assets/audio/boss3_lion_1200ms.mp3'
            : 'assets/audio/boss1_trex_1200ms.mp3';
      const src = (window.BOSS_ASSETS && window.BOSS_ASSETS[assetKey]) || fallbackPath;
      try {
        let au = this._bossClips[kind];
        if (!au) {
          au = new Audio(src);
          au.preload = 'auto';
          this._bossClips[kind] = au;
        }
        au.volume = volume;
        au.currentTime = 0;
        const p = au.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        return true;
      } catch (_) {
        return false;
      }
    }

    playBossIntro(dungeonIdx) {
      if (!this._ensure()) return;
      const kind = dungeonIdx === 1 ? 'mammoth' : dungeonIdx === 2 ? 'lion' : 'trex';
      this._playBeastClip(kind, 0.85);
    }

    _ensure() {
      if (!this.enabled) return false;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          this.ctx = new AC();
          const comp = this.ctx.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.knee.value = 12;
          comp.ratio.value = 4.5;
          comp.attack.value = 0.003;
          comp.release.value = 0.16;
          comp.connect(this.ctx.destination);
          this.master = comp;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return !!this.ctx;
    }

    _out() {
      return this.master || (this.ctx && this.ctx.destination);
    }

    playSwitch() {
      if (!this._ensure()) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(190, t + 0.045);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      o.connect(g).connect(this.ctx.destination);
      o.start(t);
      o.stop(t + 0.055);
    }

    playHit() {
      if (!this._ensure()) return;
      const t = this.ctx.currentTime;
      const out = this._out();
      // Hợp âm điện tử gọn (440 Hz -> 660 Hz, 0.22s): cảm giác nạp xong năng lượng vào vũ khí
      [
        { f: 440, dt: 0, type: 'triangle', peak: 0.14 },
        { f: 660, dt: 0.06, type: 'sine', peak: 0.16 }
      ].forEach(({ f, dt, type, peak }) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, t + dt);
        g.gain.setValueAtTime(0.001, t + dt);
        g.gain.linearRampToValueAtTime(peak, t + dt + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.16);
        o.connect(g).connect(out);
        o.start(t + dt);
        o.stop(t + dt + 0.17);
      });
    }

    playDamage() {
      if (!this._ensure()) return;
      const t = this.ctx.currentTime;
      const out = this._out();
      // Tiếng ngắt mạch trầm ngắn (150 Hz -> 95 Hz, 0.18s): báo hiệu mạch chưa thông, không gây giật mình
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(95, t + 0.16);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.19);
    }

    playSliderTick(dangerRatio = 0) {
      if (!this._ensure()) return;
      const nowMs = performance.now();
      if (this._lastTickMs && nowMs - this._lastTickMs < 80) return; // Throttle tối thiểu 80ms
      this._lastTickMs = nowMs;

      const t = this.ctx.currentTime;
      const out = this._out();
      const r = Math.max(0, Math.min(1.2, dangerRatio));
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = r >= 0.78 ? 'square' : 'sine';
      // Tiến sát ngưỡng đánh thủng -> cao độ tăng dần như máy đo Geiger
      const freq = 420 + r * 920;
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.025);
      g.gain.setValueAtTime(Math.min(0.08, 0.038 + r * 0.035), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.032);
    }

    playHeroHurt() {
      if (!this._ensure()) return;
      const t = this.ctx.currentTime;

      // 1. Âm báo mất máu trầm nặng + cú đập vào ngực giáp (khác hoàn toàn tiếng đánh Boss)
      const thud = this.ctx.createOscillator();
      const thudG = this.ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(140, t);
      thud.frequency.exponentialRampToValueAtTime(36, t + 0.16);
      thudG.gain.setValueAtTime(0.45, t);
      thudG.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      thud.connect(thudG).connect(this.ctx.destination);
      thud.start(t);
      thud.stop(t + 0.2);

      // 2. Tiếng người bị đánh thốt ra "ỰA!" (rõ, ngắn gọn, dứt khoát)
      const dur = 0.30;
      const t0 = t + 0.03;
      const glottal = this.ctx.createOscillator();
      glottal.type = 'sawtooth';
      glottal.frequency.setValueAtTime(178, t0);
      glottal.frequency.exponentialRampToValueAtTime(118, t0 + 0.11);
      glottal.frequency.exponentialRampToValueAtTime(66, t0 + dur);

      const rasp = this.ctx.createOscillator();
      const raspG = this.ctx.createGain();
      rasp.frequency.value = 34;
      raspG.gain.value = 14;
      rasp.connect(raspG).connect(glottal.frequency);

      // 3 bộ lọc nguyên âm thanh quản tiếng "ựa!" (F1, F2, F3)
      const f1 = this.ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(490, t0);
      f1.frequency.exponentialRampToValueAtTime(330, t0 + dur);
      f1.Q.value = 4.5;

      const f2 = this.ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.frequency.setValueAtTime(1320, t0);
      f2.frequency.exponentialRampToValueAtTime(920, t0 + dur);
      f2.Q.value = 5.2;

      const f3 = this.ctx.createBiquadFilter();
      f3.type = 'bandpass';
      f3.frequency.setValueAtTime(2450, t0);
      f3.Q.value = 6.0;

      const v1 = this.ctx.createGain();
      const v2 = this.ctx.createGain();
      const v3 = this.ctx.createGain();
      [
        [v1, 0.56],
        [v2, 0.36],
        [v3, 0.18]
      ].forEach(([vg, peak]) => {
        vg.gain.setValueAtTime(0.001, t0);
        vg.gain.linearRampToValueAtTime(peak, t0 + 0.035);
        vg.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      });

      glottal.connect(f1).connect(v1).connect(this.ctx.destination);
      glottal.connect(f2).connect(v2).connect(this.ctx.destination);
      glottal.connect(f3).connect(v3).connect(this.ctx.destination);

      // Hơi thở bật ra đột ngột ("hự!")
      const breath = this.ctx.createBufferSource();
      breath.buffer = this._createNoiseBuffer(0.20);
      const bFlt = this.ctx.createBiquadFilter();
      bFlt.type = 'bandpass';
      bFlt.frequency.setValueAtTime(920, t0);
      bFlt.Q.value = 1.6;
      const bG = this.ctx.createGain();
      bG.gain.setValueAtTime(0.28, t0);
      bG.gain.exponentialRampToValueAtTime(0.001, t0 + 0.20);
      breath.connect(bFlt).connect(bG).connect(this.ctx.destination);

      glottal.start(t0);
      rasp.start(t0);
      breath.start(t0);
      glottal.stop(t0 + dur + 0.03);
      rasp.stop(t0 + dur + 0.03);
    }

    playFireworks() {
      if (!this._ensure()) return;
      const t = this.ctx.currentTime;

      // Nhạc kèn chiến thắng nhẹ mở màn
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t + i * 0.11);
        g.gain.setValueAtTime(0.001, t + i * 0.11);
        g.gain.linearRampToValueAtTime(0.14, t + i * 0.11 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.11 + 0.55);
        o.connect(g).connect(this.ctx.destination);
        o.start(t + i * 0.11);
        o.stop(t + i * 0.11 + 0.6);
      });

      // 6 loạt pháo hoa bắn rít + nổ bùng + tiếng lách tách lấp lánh
      [0.2, 0.75, 1.35, 2.0, 2.75, 3.45].forEach((dt) => {
        // 1) Tiếng rít bay lên
        const wh = this.ctx.createOscillator();
        const whG = this.ctx.createGain();
        wh.type = 'sine';
        wh.frequency.setValueAtTime(480, t + dt);
        wh.frequency.exponentialRampToValueAtTime(1680, t + dt + 0.28);
        whG.gain.setValueAtTime(0.055, t + dt);
        whG.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.30);
        wh.connect(whG).connect(this.ctx.destination);
        wh.start(t + dt);
        wh.stop(t + dt + 0.32);

        // 2) Tiếng nổ bùng trên bầu trời
        const boomT = t + dt + 0.28;
        const boom = this.ctx.createOscillator();
        const boomG = this.ctx.createGain();
        boom.type = 'sine';
        boom.frequency.setValueAtTime(135, boomT);
        boom.frequency.exponentialRampToValueAtTime(32, boomT + 0.28);
        boomG.gain.setValueAtTime(0.28, boomT);
        boomG.gain.exponentialRampToValueAtTime(0.001, boomT + 0.32);
        boom.connect(boomG).connect(this.ctx.destination);
        boom.start(boomT);
        boom.stop(boomT + 0.34);

        const burst = this.ctx.createBufferSource();
        burst.buffer = this._createNoiseBuffer(0.42);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'bandpass';
        lp.frequency.setValueAtTime(1100, boomT);
        lp.frequency.exponentialRampToValueAtTime(240, boomT + 0.40);
        lp.Q.value = 0.9;
        const bg = this.ctx.createGain();
        bg.gain.setValueAtTime(0.26, boomT);
        bg.gain.exponentialRampToValueAtTime(0.001, boomT + 0.42);
        burst.connect(lp).connect(bg).connect(this.ctx.destination);
        burst.start(boomT);

        // 3) Tiếng lách tách lấp lánh sau vụ nổ
        for (let k = 0; k < 5; k++) {
          const ct = boomT + 0.10 + k * 0.055 + Math.random() * 0.03;
          const pop = this.ctx.createBufferSource();
          pop.buffer = this._createNoiseBuffer(0.035);
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 2600;
          const pg = this.ctx.createGain();
          pg.gain.setValueAtTime(0.11, ct);
          pg.gain.exponentialRampToValueAtTime(0.001, ct + 0.035);
          pop.connect(hp).connect(pg).connect(this.ctx.destination);
          pop.start(ct);
        }
      });
    }

    playWaterPump(durSec = 2.0) {
      if (!this._ensure()) return;
      const t = this.ctx.currentTime;

      // 1. Tiếng động cơ máy bơm êm nhẹ (95 Hz)
      const hum = this.ctx.createOscillator();
      const humG = this.ctx.createGain();
      hum.type = 'triangle';
      hum.frequency.setValueAtTime(95, t);
      humG.gain.setValueAtTime(0.001, t);
      humG.gain.linearRampToValueAtTime(0.055, t + 0.12);
      humG.gain.setValueAtTime(0.055, t + durSec - 0.18);
      humG.gain.exponentialRampToValueAtTime(0.001, t + durSec);
      hum.connect(humG).connect(this.ctx.destination);
      hum.start(t);
      hum.stop(t + durSec + 0.04);

      // 2. Tiếng nước chảy dâng dần trong bể kính (tần số cộng hưởng tăng dần khi bể đầy)
      const flow = this.ctx.createBufferSource();
      flow.buffer = this._createNoiseBuffer(durSec + 0.05);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, t);
      bp.frequency.exponentialRampToValueAtTime(1550, t + durSec);
      bp.Q.value = 2.2;
      const fg = this.ctx.createGain();
      fg.gain.setValueAtTime(0.001, t);
      fg.gain.linearRampToValueAtTime(0.22, t + 0.15);
      fg.gain.setValueAtTime(0.20, t + durSec - 0.2);
      fg.gain.exponentialRampToValueAtTime(0.001, t + durSec);
      flow.connect(bp).connect(fg).connect(this.ctx.destination);
      flow.start(t);

      // 3. Tiếng bọt nước "lục bục" nổi lên trong suốt quá trình bơm
      for (let i = 0; i < 14; i++) {
        const bt = t + 0.1 + (i / 14) * (durSec - 0.25) + Math.random() * 0.06;
        const bOsc = this.ctx.createOscillator();
        const bG = this.ctx.createGain();
        const baseF = 320 + (i / 14) * 340 + Math.random() * 120;
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(baseF, bt);
        bOsc.frequency.exponentialRampToValueAtTime(baseF * 1.9, bt + 0.055);
        bG.gain.setValueAtTime(0.001, bt);
        bG.gain.linearRampToValueAtTime(0.08, bt + 0.012);
        bG.gain.exponentialRampToValueAtTime(0.001, bt + 0.06);
        bOsc.connect(bG).connect(this.ctx.destination);
        bOsc.start(bt);
        bOsc.stop(bt + 0.065);
      }
    }

    _createNoiseBuffer(durSec) {
      const len = Math.floor(this.ctx.sampleRate * durSec);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      return buf;
    }

    playGallopStrike(stage = 1, skillType = 'normal') {
      if (!this._ensure()) return;
      const t = this.ctx.currentTime;
      const out = this._out();
      if (skillType === 'evade_counter') return;

      // Tiếng lướt khí lực Ultra Instinct gọn nhẹ (0.06) để không lấn âm thanh 5 chiêu thức
      const dash = this.ctx.createBufferSource();
      dash.buffer = this._createNoiseBuffer(0.16);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, t);
      bp.frequency.exponentialRampToValueAtTime(1650, t + 0.14);
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      dash.connect(bp).connect(g).connect(out);
      dash.start(t);
    }

    playBossRoar(monsterId) {
      // Tiếng gầm thú 1.2s chỉ phát lúc mở đầu màn (playBossIntro); khi đánh trúng chỉ phát tiếng tia điện va chạm gọn
      if (!this._ensure()) return;
      const t = this.ctx.currentTime;
      const out = this._out();
      const crackle = this.ctx.createBufferSource();
      crackle.buffer = this._createNoiseBuffer(0.22);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, t);
      bp.frequency.exponentialRampToValueAtTime(480, t + 0.20);
      bp.Q.value = 1.4;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.001, t);
      cg.gain.linearRampToValueAtTime(0.16, t + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      crackle.connect(bp).connect(cg).connect(out);
      crackle.start(t);
      return;
      const kind =
        monsterId === 'superposition_knight' || monsterId === 'trajectory_gunner'
          ? 'mammoth'
          : monsterId === 'sophos_capacitor'
            ? 'lion'
            : 'trex';

      if (kind === 'trex') {
        // Màn 1: Khủng Long Bạo Chúa — Rít điện áp cao + Gầm T-Rex trầm rền pha méo điện tử
        const shriek = this.ctx.createOscillator();
        const shG = this.ctx.createGain();
        shriek.type = 'sawtooth';
        shriek.frequency.setValueAtTime(480, t);
        shriek.frequency.exponentialRampToValueAtTime(920, t + 0.10);
        shriek.frequency.exponentialRampToValueAtTime(210, t + 0.26);
        shG.gain.setValueAtTime(0.001, t);
        shG.gain.linearRampToValueAtTime(0.20, t + 0.04);
        shG.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        shriek.connect(shG).connect(out);
        shriek.start(t);
        shriek.stop(t + 0.30);

        const dur = 1.15;
        const osc = this.ctx.createOscillator();
        const sub = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(165, t + 0.08);
        osc.frequency.exponentialRampToValueAtTime(96, t + 0.42);
        osc.frequency.exponentialRampToValueAtTime(40, t + dur);

        sub.type = 'sine';
        sub.frequency.setValueAtTime(66, t + 0.08);
        sub.frequency.exponentialRampToValueAtTime(28, t + dur);

        lfo.frequency.value = 32; // rung méo điện tử
        lfoGain.gain.value = 26;
        lfo.connect(lfoGain).connect(osc.frequency);

        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(720, t + 0.08);
        flt.frequency.exponentialRampToValueAtTime(175, t + dur);
        flt.Q.value = 2.4;

        g.gain.setValueAtTime(0.001, t + 0.08);
        g.gain.linearRampToValueAtTime(0.36, t + 0.16);
        g.gain.setValueAtTime(0.28, t + 0.56);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);

        osc.connect(flt).connect(g).connect(out);
        sub.connect(g);

        const noise = this.ctx.createBufferSource();
        noise.buffer = this._createNoiseBuffer(dur);
        const nFlt = this.ctx.createBiquadFilter();
        nFlt.type = 'bandpass';
        nFlt.frequency.setValueAtTime(620, t + 0.08);
        nFlt.frequency.exponentialRampToValueAtTime(150, t + dur);
        nFlt.Q.value = 2.0;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.28, t + 0.08);
        ng.gain.exponentialRampToValueAtTime(0.001, t + dur);
        noise.connect(nFlt).connect(ng).connect(out);

        osc.start(t + 0.08); sub.start(t + 0.08); lfo.start(t + 0.08); noise.start(t + 0.08);
        osc.stop(t + dur + 0.05); sub.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
      } else if (kind === 'mammoth') {
        // Màn 2: Voi Ma Mút — Dậm đất băng đá ("RẦM!") + Voi rống vang xa có đuôi vọng (Doppler pitch drop)
        const stomp = this.ctx.createOscillator();
        const stompG = this.ctx.createGain();
        stomp.type = 'sine';
        stomp.frequency.setValueAtTime(124, t);
        stomp.frequency.exponentialRampToValueAtTime(24, t + 0.34);
        stompG.gain.setValueAtTime(0.46, t);
        stompG.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        stomp.connect(stompG).connect(out);
        stomp.start(t);
        stomp.stop(t + 0.4);

        const crash = this.ctx.createBufferSource();
        crash.buffer = this._createNoiseBuffer(0.28);
        const cFlt = this.ctx.createBiquadFilter();
        cFlt.type = 'lowpass';
        cFlt.frequency.setValueAtTime(860, t);
        cFlt.frequency.exponentialRampToValueAtTime(140, t + 0.26);
        const cG = this.ctx.createGain();
        cG.gain.setValueAtTime(0.32, t);
        cG.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        crash.connect(cFlt).connect(cG).connect(out);
        crash.start(t);

        const dur = 1.05;
        const t0 = t + 0.08;
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const growl = this.ctx.createOscillator();
        const vib = this.ctx.createOscillator();
        const vibGain = this.ctx.createGain();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();

        // Tạo hiệu ứng vang rộng bằng delay phản hồi ngắn
        const echo = this.ctx.createDelay();
        echo.delayTime.value = 0.14;
        const echoG = this.ctx.createGain();
        echoG.gain.value = 0.28;
        echo.connect(echoG).connect(out);

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(260, t0);
        osc1.frequency.exponentialRampToValueAtTime(860, t0 + 0.20);
        osc1.frequency.exponentialRampToValueAtTime(590, t0 + 0.56);
        osc1.frequency.exponentialRampToValueAtTime(240, t0 + dur);

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(520, t0);
        osc2.frequency.exponentialRampToValueAtTime(1280, t0 + 0.22);
        osc2.frequency.exponentialRampToValueAtTime(380, t0 + dur);

        growl.type = 'sawtooth';
        growl.frequency.setValueAtTime(88, t0);
        growl.frequency.exponentialRampToValueAtTime(42, t0 + dur);

        vib.frequency.value = 20;
        vibGain.gain.value = 32;
        vib.connect(vibGain).connect(osc1.frequency);

        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(1020, t0);
        flt.frequency.linearRampToValueAtTime(1450, t0 + 0.25);
        flt.frequency.exponentialRampToValueAtTime(480, t0 + dur);
        flt.Q.value = 3.6;

        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.32, t0 + 0.09);
        g.gain.setValueAtTime(0.26, t0 + 0.58);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        const gg = this.ctx.createGain();
        gg.gain.setValueAtTime(0.18, t0);
        gg.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        osc1.connect(flt).connect(g).connect(out);
        g.connect(echo);
        osc2.connect(flt);
        growl.connect(gg).connect(out);

        osc1.start(t0); osc2.start(t0); growl.start(t0); vib.start(t0);
        osc1.stop(t0 + dur + 0.05); osc2.stop(t0 + dur + 0.05); growl.stop(t0 + dur + 0.05); vib.stop(t0 + dur + 0.05);
      } else {
        // Màn 3: Chúa Tể Sư Tử — Gầm ngắn, gắt, đanh kèm tia phóng điện tụ + nhịp trống múa lân!
        const drumHits = [
          { dt: 0.00, type: 'drum' },
          { dt: 0.14, type: 'drum' },
          { dt: 0.26, type: 'rim' },
          { dt: 0.38, type: 'cymbal' }
        ];
        drumHits.forEach(({ dt, type }) => {
          const st = t + dt;
          if (type === 'drum') {
            const d = this.ctx.createOscillator();
            const dg = this.ctx.createGain();
            d.type = 'triangle';
            d.frequency.setValueAtTime(138, st);
            d.frequency.exponentialRampToValueAtTime(52, st + 0.12);
            dg.gain.setValueAtTime(0.32, st);
            dg.gain.exponentialRampToValueAtTime(0.001, st + 0.14);
            d.connect(dg).connect(out);
            d.start(st);
            d.stop(st + 0.15);
          } else if (type === 'rim') {
            const r = this.ctx.createOscillator();
            const rg = this.ctx.createGain();
            r.type = 'square';
            r.frequency.setValueAtTime(760, st);
            r.frequency.exponentialRampToValueAtTime(420, st + 0.05);
            rg.gain.setValueAtTime(0.16, st);
            rg.gain.exponentialRampToValueAtTime(0.001, st + 0.06);
            r.connect(rg).connect(out);
            r.start(st);
            r.stop(st + 0.07);
          } else {
            const cym = this.ctx.createBufferSource();
            cym.buffer = this._createNoiseBuffer(0.36);
            const hp = this.ctx.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.value = 3400;
            const cg = this.ctx.createGain();
            cg.gain.setValueAtTime(0.22, st);
            cg.gain.exponentialRampToValueAtTime(0.001, st + 0.36);
            cym.connect(hp).connect(cg).connect(out);
            cym.start(st);
          }
        });

        // 2 nhịp gầm Sư Tử ngắn, gắt và đanh
        [0.06, 0.42].forEach((dt, idx) => {
          const dur = idx === 0 ? 0.32 : 0.54;
          const osc = this.ctx.createOscillator();
          const rasp = this.ctx.createOscillator();
          const raspGain = this.ctx.createGain();
          const flt = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(idx === 0 ? 225 : 195, t + dt);
          osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 105 : 68, t + dt + dur);

          rasp.type = 'square';
          rasp.frequency.value = 44;
          raspGain.gain.value = 32;
          rasp.connect(raspGain).connect(osc.frequency);

          flt.type = 'bandpass';
          flt.frequency.setValueAtTime(540, t + dt);
          flt.frequency.exponentialRampToValueAtTime(190, t + dt + dur);
          flt.Q.value = 2.6;

          g.gain.setValueAtTime(0.001, t + dt);
          g.gain.linearRampToValueAtTime(0.34, t + dt + 0.04);
          g.gain.exponentialRampToValueAtTime(0.001, t + dt + dur);

          osc.connect(flt).connect(g).connect(out);

          const snarl = this.ctx.createBufferSource();
          snarl.buffer = this._createNoiseBuffer(dur);
          const sFlt = this.ctx.createBiquadFilter();
          sFlt.type = 'bandpass';
          sFlt.frequency.setValueAtTime(880, t + dt);
          sFlt.frequency.exponentialRampToValueAtTime(280, t + dt + dur);
          sFlt.Q.value = 2.1;
          const sg = this.ctx.createGain();
          sg.gain.setValueAtTime(0.24, t + dt);
          sg.gain.exponentialRampToValueAtTime(0.001, t + dt + dur);
          snarl.connect(sFlt).connect(sg).connect(out);

          osc.start(t + dt); rasp.start(t + dt); snarl.start(t + dt);
          osc.stop(t + dt + dur + 0.04); rasp.stop(t + dt + dur + 0.04);
        });
      }
    }
  }

  /* ==================== BỘ TỔNG HỢP ÂM THANH VẬT LÝ 5 CHIÊU (MP3 PRELOAD + WEB AUDIO API FALLBACK) ==================== */
  class GokuAudioSynth {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
      this.enabled = true;
      this.clips = {};
      this._clipsLoading = false;
    }

    ensureContext() {
      if (!this.enabled) return false;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.ratio.value = 6;
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.68;
        this.masterGain.connect(compressor);
        compressor.connect(this.ctx.destination);

        const bufferSize = this.ctx.sampleRate * 2;
        this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (!this._clipsLoading) this.loadSkillClips('assets/audio/');
      return true;
    }

    loadSkillClips(basePath = 'assets/audio/') {
      if (!this.ctx || this._clipsLoading) return;
      this._clipsLoading = true;
      const manifest = {
        solar_slash: { file: 'sfx_solar_slash.mp3', assetKey: 'sfx_solar_slash' },
        instant_transmission: { file: 'sfx_instant_transmission.mp3', assetKey: 'sfx_instant_transmission' },
        ki_blast: { file: 'sfx_ki_blast.mp3', assetKey: 'sfx_ki_blast' },
        charge_long: { file: 'sfx_charge_long.mp3', assetKey: 'sfx_charge_long' },
        kame_fire: { file: 'sfx_kame_fire.mp3', assetKey: 'sfx_kame_fire' }
      };
      Object.entries(manifest).forEach(([key, cfg]) => {
        const dataUri = window.BOSS_ASSETS && window.BOSS_ASSETS[cfg.assetKey];
        if (dataUri && dataUri.startsWith('data:audio')) {
          try {
            const b64 = dataUri.split(',')[1];
            const bin = atob(b64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            this.ctx.decodeAudioData(bytes.buffer.slice(0))
              .then((audioBuf) => { this.clips[key] = audioBuf; })
              .catch(() => {});
            return;
          } catch (_) {}
        }
        fetch(basePath + cfg.file)
          .then((res) => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.arrayBuffer();
          })
          .then((arr) => this.ctx.decodeAudioData(arr))
          .then((audioBuf) => {
            this.clips[key] = audioBuf;
          })
          .catch(() => {});
      });
    }

    _playClip(key, { when = 0, offset = 0, duration = null, volume = 0.8, playbackRate = 1.0, fadeOut = 0.08 } = {}) {
      const buf = this.clips[key];
      if (!buf || !this.ctx || !this.masterGain) return false;
      const startTime = Math.max(this.ctx.currentTime, when || this.ctx.currentTime);
      const safeOffset = buf.duration > offset + 0.05 ? offset : 0;
      const availDur = Math.max(0.05, (buf.duration - safeOffset) / Math.max(0.25, playbackRate));
      const playDur = duration != null ? Math.min(duration, availDur) : availDur;

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.setValueAtTime(playbackRate, startTime);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(volume, startTime);
      if (fadeOut > 0 && playDur > fadeOut) {
        g.gain.setValueAtTime(volume, startTime + playDur - fadeOut);
        g.gain.exponentialRampToValueAtTime(0.001, startTime + playDur);
      } else {
        g.gain.exponentialRampToValueAtTime(0.001, startTime + playDur);
      }

      src.connect(g);
      g.connect(this.masterGain);
      src.start(startTime, safeOffset, playDur * playbackRate);
      return true;
    }

    createNoise(type, freq, q = 1) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      src.connect(filter);
      return { src, filter };
    }

    playGenkiDama(chargeDur = 0.95, flyDur = 0.55, qAbs = 5) {
      if (!this.ensureContext()) return;
      const now = this.ctx.currentTime;
      const totalDur = chargeDur + flyDur;
      const played = this._playClip('charge_long', {
        when: now,
        offset: 1.4,
        duration: totalDur,
        volume: 0.86,
        playbackRate: 1.0,
        fadeOut: 0.14
      });

      if (!played) {
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const tremoloGain = this.ctx.createGain();
        const gain = this.ctx.createGain();
        const lfo = this.ctx.createOscillator();
        const lfoDepth = this.ctx.createGain();
        lfo.frequency.value = 10;
        lfoDepth.gain.value = 0.38;
        tremoloGain.gain.value = 0.68;
        lfo.connect(lfoDepth).connect(tremoloGain.gain);

        osc1.type = 'sine';
        osc2.type = 'triangle';
        const baseFreq = 120 + qAbs * 12;
        osc1.frequency.setValueAtTime(baseFreq, now);
        osc1.frequency.exponentialRampToValueAtTime(baseFreq * 2.8, now + chargeDur);
        osc2.frequency.setValueAtTime(baseFreq * 1.5, now);
        osc2.frequency.exponentialRampToValueAtTime(baseFreq * 4.2, now + chargeDur);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.28, now + chargeDur * 0.85);
        gain.gain.exponentialRampToValueAtTime(0.001, now + totalDur);

        osc1.connect(tremoloGain);
        osc2.connect(tremoloGain);
        tremoloGain.connect(gain);
        gain.connect(this.masterGain);
        osc1.start(now);
        osc2.start(now);
        lfo.start(now);
        osc1.stop(now + totalDur);
        osc2.stop(now + totalDur);
        lfo.stop(now + totalDur);
      }

      this.playExplosion(now + totalDur, 0.55, 110);
    }

    playKiBlast(flyDur = 0.72, totalDur = 1.10, q = 4, E = 5) {
      if (!this.ensureContext()) return;
      const now = this.ctx.currentTime;
      const played = this._playClip('ki_blast', {
        when: now,
        offset: 0,
        duration: totalDur,
        volume: 0.88,
        playbackRate: q >= 0 ? 1.06 : 0.94,
        fadeOut: 0.12
      });

      if (!played) {
        const oscA = this.ctx.createOscillator();
        const oscB = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        oscA.type = 'sawtooth';
        oscB.type = 'triangle';

        const startFreq = 420;
        const midFreq = q >= 0 ? 460 + E * 65 : Math.max(170, 420 - E * 28);
        oscA.frequency.setValueAtTime(startFreq, now);
        oscA.frequency.exponentialRampToValueAtTime(midFreq, now + flyDur * 0.5);
        oscA.frequency.exponentialRampToValueAtTime(210, now + flyDur);

        oscB.frequency.setValueAtTime(startFreq * 1.015, now);
        oscB.frequency.exponentialRampToValueAtTime(midFreq * 0.99, now + flyDur * 0.5);
        oscB.frequency.exponentialRampToValueAtTime(206, now + flyDur);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(900, now);
        filter.frequency.exponentialRampToValueAtTime(1900, now + flyDur * 0.45);
        filter.frequency.exponentialRampToValueAtTime(520, now + flyDur);
        filter.Q.value = 1.6;

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + flyDur);

        oscA.connect(filter);
        oscB.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        oscA.start(now);
        oscB.start(now);
        oscA.stop(now + flyDur);
        oscB.stop(now + flyDur);
      }
      this.playExplosion(now + flyDur, 0.34, 180);
    }

    playKamehameha(chargeDur = 0.90, fireDur = 1.00, C = 50, U = 60, isBreakdown = false) {
      if (!this.ensureContext()) return;
      const now = this.ctx.currentTime;

      // PHA 1 (0 -> chargeDur): Gồng Kamehameha bằng đúng đoạn cao trào của kame_charge
      const chargePlayed = this._playClip('kame_fire', {
        when: now,
        offset: 14.0,
        duration: chargeDur,
        volume: 0.85,
        playbackRate: isBreakdown ? 1.25 : 1.0,
        fadeOut: 0.06
      });

      if (!chargePlayed) {
        const chargeOsc = this.ctx.createOscillator();
        const subOsc = this.ctx.createOscillator();
        const chargeGain = this.ctx.createGain();
        chargeOsc.type = 'sawtooth';
        subOsc.type = 'sine';

        const startHz = 90 + (100 - Math.min(100, C)) * 0.6;
        const peakHz = isBreakdown ? 1400 : 420 + U * 6;
        chargeOsc.frequency.setValueAtTime(startHz, now);
        chargeOsc.frequency.exponentialRampToValueAtTime(peakHz, now + chargeDur);
        subOsc.frequency.setValueAtTime(60, now);
        subOsc.frequency.linearRampToValueAtTime(140, now + chargeDur);

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(600, now);
        lp.frequency.exponentialRampToValueAtTime(3200, now + chargeDur);

        chargeGain.gain.setValueAtTime(0.001, now);
        chargeGain.gain.exponentialRampToValueAtTime(0.32, now + chargeDur * 0.92);
        chargeGain.gain.exponentialRampToValueAtTime(0.001, now + chargeDur + 0.05);

        chargeOsc.connect(lp);
        subOsc.connect(lp);
        lp.connect(chargeGain);
        chargeGain.connect(this.masterGain);
        chargeOsc.start(now);
        subOsc.start(now);
        chargeOsc.stop(now + chargeDur + 0.06);
        subOsc.stop(now + chargeDur + 0.06);
      }

      // PHA 2A: Quá áp -> Đánh thủng điện môi nổ ngược đúng tại now + chargeDur
      if (isBreakdown) {
        const boomTime = now + chargeDur;
        const zap = this.createNoise('highpass', 1800, 3);
        const zapGain = this.ctx.createGain();
        zapGain.gain.setValueAtTime(0.55, boomTime);
        zapGain.gain.exponentialRampToValueAtTime(0.001, boomTime + 0.18);
        zap.filter.connect(zapGain);
        zapGain.connect(this.masterGain);
        zap.src.start(boomTime);
        zap.src.stop(boomTime + 0.2);
        this.playExplosion(boomTime, 0.85, 65);
        return;
      }

      // PHA 2B (chargeDur -> chargeDur + fireDur): Phóng chùm tia Kamehameha khớp 100% thời lượng
      const fireTime = now + chargeDur;
      const firePlayed = this._playClip('kame_fire', {
        when: fireTime,
        offset: 16.5,
        duration: fireDur,
        volume: 0.90,
        playbackRate: 1.0,
        fadeOut: 0.18
      });
      this._playClip('ki_blast', {
        when: fireTime,
        offset: 0,
        duration: Math.min(fireDur, 0.95),
        volume: 0.50,
        playbackRate: 0.88,
        fadeOut: 0.16
      });

      if (!firePlayed) {
        const beamNoise = this.createNoise('bandpass', 650 + U * 4, 1.2);
        const beamSub = this.ctx.createOscillator();
        const beamGain = this.ctx.createGain();
        beamSub.type = 'sawtooth';
        beamSub.frequency.setValueAtTime(110, fireTime);
        beamSub.frequency.linearRampToValueAtTime(75, fireTime + fireDur);

        beamGain.gain.setValueAtTime(0.001, fireTime);
        beamGain.gain.linearRampToValueAtTime(0.5, fireTime + 0.06);
        beamGain.gain.setValueAtTime(0.42, fireTime + fireDur - 0.28);
        beamGain.gain.exponentialRampToValueAtTime(0.001, fireTime + fireDur);

        beamNoise.filter.connect(beamGain);
        beamSub.connect(beamGain);
        beamGain.connect(this.masterGain);
        beamNoise.src.start(fireTime);
        beamSub.start(fireTime);
        beamNoise.src.stop(fireTime + fireDur);
        beamSub.stop(fireTime + fireDur);
      }
      this.playExplosion(fireTime + fireDur * 0.22, 0.45, 95);
    }

    playInstantTransmission(dur = 0.90) {
      if (!this.ensureContext()) return;
      const now = this.ctx.currentTime;
      const played = this._playClip('instant_transmission', {
        when: now,
        offset: 0,
        duration: dur,
        volume: 0.88,
        fadeOut: 0.10
      });
      if (played) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1800, now);
      osc.frequency.exponentialRampToValueAtTime(3200, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    playSolarFlare(dur = 0.95) {
      if (!this.ensureContext()) return;
      const now = this.ctx.currentTime;
      const played = this._playClip('solar_slash', {
        when: now,
        offset: 0,
        duration: dur,
        volume: 0.88,
        fadeOut: 0.12
      });
      if (!played) {
        const flash = this.createNoise('bandpass', 1300, 1.8);
        flash.filter.frequency.setValueAtTime(1300, now);
        flash.filter.frequency.exponentialRampToValueAtTime(900, now + 0.28);
        const fGain = this.ctx.createGain();
        fGain.gain.setValueAtTime(0.001, now);
        fGain.gain.linearRampToValueAtTime(0.32, now + 0.03);
        fGain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
        flash.filter.connect(fGain);
        fGain.connect(this.masterGain);
        flash.src.start(now);
        flash.src.stop(now + 0.32);
      }

      // Trộn thêm lớp tiếng vỡ lá chắn nhẹ trễ 0.05s
      const shatter = this.createNoise('highpass', 1800, 1.4);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.20, now + 0.05);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      shatter.filter.connect(sGain);
      sGain.connect(this.masterGain);
      shatter.src.start(now + 0.05);
      shatter.src.stop(now + 0.32);
    }

    playExplosion(startTime, volume = 0.6, lowFreq = 90) {
      const noise = this.createNoise('lowpass', 700, 0.8);
      const gain = this.ctx.createGain();
      noise.filter.frequency.setValueAtTime(900, startTime);
      noise.filter.frequency.exponentialRampToValueAtTime(lowFreq, startTime + 0.45);
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.5);
      noise.filter.connect(gain);
      gain.connect(this.masterGain);
      noise.src.start(startTime);
      noise.src.stop(startTime + 0.55);
    }
  }

  /* ==================== 5 CHIÊU THỨC VẬT LÝ 3D (GENKI DAMA · KI PARABOL · KAMEHAMEHA · DỊCH CHUYỂN · THÁI DƯƠNG HẠ SAN) ==================== */
  class PhysicsVFXEngine {
    constructor(fxGroup, arena) {
      this.fxGroup = fxGroup;
      this.arena = arena;
      this.audio = new GokuAudioSynth();
      this.activeEffects = [];
      this._glowTexCache = {};
    }

    _getGlowTex(colorStr) {
      if (this._glowTexCache[colorStr]) return this._glowTexCache[colorStr];
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, colorStr);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      this._glowTexCache[colorStr] = tex;
      return tex;
    }

    _disposeGroup(obj) {
      this.fxGroup.remove(obj);
      obj.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
      });
    }

    _spawnBurst(pos, colorHex, scale = 1.4) {
      const grp = new THREE.Group();
      grp.position.copy(pos);

      // Lõi cầu nổ trắng sáng + vỏ plasma + 2 vòng sóng xung kích chéo 3D + mưa tia lửa điện ảnh
      const coreFlash = new THREE.Mesh(
        new THREE.SphereGeometry(0.42 * scale, 18, 18),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.62 * scale, 20, 20),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const ringA = new THREE.Mesh(
        new THREE.TorusGeometry(0.65 * scale, 0.065, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const ringB = new THREE.Mesh(
        new THREE.TorusGeometry(0.8 * scale, 0.055, 8, 28),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      ringA.rotation.set(Math.PI * 0.42, 0.35, 0);
      ringB.rotation.set(-Math.PI * 0.36, -0.45, 0.4);
      const flashLight = new THREE.PointLight(colorHex, 3.6, 14);

      const sparkCount = this.arena && this.arena.isMobilePerf ? 10 : 20;
      const sparks = [];
      for (let i = 0; i < sparkCount; i++) {
        const sp = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.10 * scale, 0),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xffffff : colorHex,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI;
        const spd = (3.2 + Math.random() * 4.8) * scale;
        sparks.push({
          mesh: sp,
          vx: Math.sin(phi) * Math.cos(theta) * spd,
          vy: Math.cos(phi) * spd * 0.75 + 1.2,
          vz: Math.sin(phi) * Math.sin(theta) * spd
        });
        grp.add(sp);
      }

      grp.add(coreFlash, sphere, ringA, ringB, flashLight);
      this.fxGroup.add(grp);
      if (this.arena) this.arena.camShakeTimer = Math.max(this.arena.camShakeTimer || 0, Math.round(14 * scale));

      let t = 0;
      const dur = 0.52;
      this.activeEffects.push({
        update: (dt) => {
          t += dt;
          const p = t / dur;
          if (p < 1) {
            const ease = 1 - Math.pow(1 - p, 3);
            coreFlash.scale.setScalar(1 + ease * 1.9);
            coreFlash.material.opacity = Math.max(0, 1 - p * 1.6);
            sphere.scale.setScalar(1 + ease * 3.1);
            sphere.material.opacity = 0.85 * (1 - p);
            ringA.scale.setScalar(1 + ease * 4.2);
            ringA.material.opacity = 0.92 * (1 - p);
            ringB.scale.setScalar(1 + ease * 3.6);
            ringB.rotation.z += dt * 4;
            ringB.material.opacity = 0.86 * (1 - p);
            flashLight.intensity = 3.6 * (1 - p);
            sparks.forEach((s) => {
              s.mesh.position.x += s.vx * dt;
              s.mesh.position.y += s.vy * dt;
              s.mesh.position.z += s.vz * dt;
              s.vy -= 9.5 * dt;
              s.mesh.rotation.x += dt * 7;
              s.mesh.material.opacity = Math.max(0, 1 - p * 1.1);
            });
            return true;
          }
          this._disposeGroup(grp);
          return false;
        }
      });
    }

    // 1. QUẢ CẦU KÊNH KHI ĐIỆN ẢNH 3D (Xoáy hạt xoắn ốc + 3 vòng plasma quay 3 trục + đèn chiếu động)
    castGenkiDama(startPos, targetPos, qAbs = 5, rDist = 2.0, epsilon = 1) {
      const group = new THREE.Group();
      const origin = startPos.clone().add(new THREE.Vector3(0.4, 2.55, 0));
      group.position.copy(origin);

      const fRatio = Math.min(1.6, 4 / (Math.max(1, epsilon) * Math.max(0.5, rDist * rDist)));
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      const innerAura = new THREE.Mesh(
        new THREE.SphereGeometry(0.44, 24, 24),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const outerAura = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 24, 24),
        new THREE.MeshBasicMaterial({
          color: 0x00e5ff,
          transparent: true,
          opacity: Math.min(0.65, 0.25 + fRatio * 0.35),
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );

      // 3 vòng năng lượng quỹ đạo quay 3 trục quanh quả cầu
      const orbitRings = [];
      for (let r = 0; r < 3; r++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.75 + r * 0.16, 0.032, 8, 32),
          new THREE.MeshBasicMaterial({
            color: r === 0 ? 0xffffff : 0x7dd3fc,
            transparent: true,
            opacity: 0.82,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        ring.rotation.set(r * 1.1, r * 0.85, 0);
        group.add(ring);
        orbitRings.push(ring);
      }

      const dynLight = new THREE.PointLight(0x38bdf8, 2.8, 12);
      group.add(core, innerAura, outerAura, dynLight);

      // Xoáy hạt điện tích tụ theo đường xoắn ốc 3D về tâm
      const maxPts = this.arena && this.arena.isMobilePerf ? 65 : 160;
      const count = Math.min(maxPts, Math.max(40, Math.round(qAbs * 22)));
      const positions = new Float32Array(count * 3);
      const seedData = [];
      for (let i = 0; i < count; i++) {
        const rad = 2.4 + Math.random() * 4.2;
        const ang = Math.random() * Math.PI * 2;
        const yOff = (Math.random() - 0.5) * 4.6;
        seedData.push({ rad, ang, yOff, spin: (Math.random() > 0.5 ? 1 : -1) * (2.6 + Math.random() * 2.5) });
        positions[i * 3] = Math.cos(ang) * rad;
        positions[i * 3 + 1] = yOff;
        positions[i * 3 + 2] = Math.sin(ang) * rad;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        size: 0.34,
        map: this._getGlowTex('#7dd3fc'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const particles = new THREE.Points(pGeo, pMat);
      group.add(particles);
      this.fxGroup.add(group);

      let t = 0;
      const chargeDur = 0.95;
      const flyDur = 0.55;
      const maxScale = 0.95 + Math.min(1.55, fRatio * 0.9);
      this.audio.playGenkiDama(chargeDur, flyDur, qAbs);

      this.activeEffects.push({
        update: (dt) => {
          t += dt;
          orbitRings.forEach((rg, idx) => {
            rg.rotation.x += dt * (3.2 + idx * 1.4);
            rg.rotation.y += dt * (2.5 - idx * 0.9);
          });
          if (t < chargeDur) {
            const p = t / chargeDur;
            const easeP = 1 - Math.pow(1 - p, 2);
            const s = 0.22 + easeP * maxScale;
            core.scale.setScalar(s);
            innerAura.scale.setScalar(s * (1.08 + Math.sin(t * 28) * 0.08));
            outerAura.scale.setScalar(s * (1.18 + Math.cos(t * 22) * 0.10));
            orbitRings.forEach((rg) => rg.scale.setScalar(s));
            dynLight.intensity = 1.2 + easeP * 3.2;

            const posAttr = pGeo.attributes.position;
            const factor = Math.pow(1 - p, 1.35);
            for (let i = 0; i < count; i++) {
              const sd = seedData[i];
              const a = sd.ang + t * sd.spin;
              posAttr.setXYZ(i, Math.cos(a) * sd.rad * factor, sd.yOff * factor, Math.sin(a) * sd.rad * factor);
            }
            posAttr.needsUpdate = true;
            return true;
          } else if (t < chargeDur + flyDur) {
            particles.visible = false;
            const fp = (t - chargeDur) / flyDur;
            const easeFly = fp * fp * (3 - 2 * fp);
            // Đường bay hơi vồng lên rồi đập mạnh xuống Boss
            group.position.lerpVectors(origin, targetPos, easeFly);
            group.position.y += Math.sin(fp * Math.PI) * 0.95;
            const fade = Math.max(0.28, 1 - fp * (0.20 + (1 - Math.min(1, fRatio)) * 0.42));
            outerAura.material.opacity = 0.65 * fade;
            return true;
          }
          this._spawnBurst(targetPos, 0x00e5ff, 1.75);
          this._disposeGroup(group);
          return false;
        }
      });
    }

    // 2. CHƯỞNG KI BẺ CONG PARABOL 3D (Vệt khối phát sáng 3D volumetric + vòng năng lượng xoay quanh hạt)
    castKiBlast(startPos, targetPos, qSign = 1, E = 5) {
      const group = new THREE.Group();
      const sign = qSign >= 0 ? 1 : -1;
      const color = sign >= 0 ? 0xfacc15 : 0xf43f5e;

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 18, 18),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      const orbGlow = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 18, 18),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const spinRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.58, 0.045, 8, 22),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const orbLight = new THREE.PointLight(color, 2.6, 10);
      orb.add(orbGlow, spinRing, orbLight);
      group.add(orb);

      // Chuỗi cầu đuôi volumetric tạo vệt sáng parabol 3D dày, sắc nét
      const trailOrbs = [];
      const trailCount = this.arena && this.arena.isMobilePerf ? 14 : 24;
      for (let i = 0; i < trailCount; i++) {
        const frac = 1 - i / trailCount;
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.10 + frac * 0.24, 10, 10),
          new THREE.MeshBasicMaterial({
            color: i < 4 ? 0xffffff : color,
            transparent: true,
            opacity: frac * 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        m.visible = false;
        group.add(m);
        trailOrbs.push(m);
      }
      const trailHistory = [];
      this.fxGroup.add(group);

      const curveHeight = sign * Math.min(3.5, Math.max(1.1, E * 0.44));
      let t = 0;
      const dur = 0.72;
      const trailFade = 0.38;
      this.audio.playKiBlast(dur, dur + trailFade, sign, E);

      this.activeEffects.push({
        update: (dt) => {
          t += dt;
          const p = Math.min(t / dur, 1);
          const pos = new THREE.Vector3().lerpVectors(startPos, targetPos, p);
          pos.y += 4 * curveHeight * p * (1 - p);
          pos.z += Math.sin(p * Math.PI) * 0.7;
          orb.position.copy(pos);
          spinRing.rotation.x += dt * 14;
          spinRing.rotation.y += dt * 10;

          if (p < 1) {
            trailHistory.unshift(pos.clone());
            if (trailHistory.length > trailCount) trailHistory.pop();
            for (let i = 0; i < trailHistory.length; i++) {
              trailOrbs[i].position.copy(trailHistory[i]);
              trailOrbs[i].visible = true;
            }
            return true;
          }
          if (t < dur + trailFade) {
            orb.visible = false;
            const fade = Math.max(0, 1 - (t - dur) / trailFade);
            trailOrbs.forEach((m, idx) => {
              m.material.opacity = (1 - idx / trailCount) * 0.72 * fade;
              m.scale.setScalar(0.6 + fade * 0.4);
            });
            return true;
          }
          this._spawnBurst(targetPos, color, 1.45);
          this._disposeGroup(group);
          return false;
        }
      });
    }

    // 3. KAMEHAMEHA ĐIỆN ẢNH 3D (Gồng xoáy hạt 0.85s + Chùm tia 4 lớp + Xoắn kép năng lượng + Nổ ngược khi U > Ugh)
    castKamehameha(startPos, targetPos, C = 50, U = 60, Ugh = 80) {
      const isBreakdown = U > Ugh;
      const group = new THREE.Group();
      const uRatio = Math.min(U / Math.max(1, Ugh), 1.3);
      const beamColor = new THREE.Color();
      if (isBreakdown) beamColor.setHex(0xff2a2a);
      else beamColor.setHSL(0.56 - uRatio * 0.14, 1.0, 0.56);

      const chargeRadius = 0.36 + (Math.min(100, C) / 100) * 0.55;
      const W = 0.5 * (Math.min(100, C) / 100) * Math.pow(U / 50, 2);
      const beamRadius = Math.min(1.05, 0.24 + W * 0.28);

      const chargeOrigin = startPos.clone().add(new THREE.Vector3(0.85, 0.15, 0));
      const coreBall = new THREE.Mesh(
        new THREE.SphereGeometry(chargeRadius * 0.65, 22, 22),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      const outerBall = new THREE.Mesh(
        new THREE.SphereGeometry(chargeRadius * 1.15, 22, 22),
        new THREE.MeshBasicMaterial({
          color: beamColor,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const chargeRing = new THREE.Mesh(
        new THREE.TorusGeometry(chargeRadius * 1.5, 0.04, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const chargeLight = new THREE.PointLight(beamColor, 3.0, 14);
      coreBall.position.copy(chargeOrigin);
      outerBall.position.copy(chargeOrigin);
      chargeRing.position.copy(chargeOrigin);
      chargeLight.position.copy(chargeOrigin);
      group.add(coreBall, outerBall, chargeRing, chargeLight);

      // Hạt hút tụ khi gồng Kamehameha
      const pCount = this.arena && this.arena.isMobilePerf ? 36 : 80;
      const pPos = new Float32Array(pCount * 3);
      const pSeeds = [];
      for (let i = 0; i < pCount; i++) {
        const v = new THREE.Vector3((Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 3.5, (Math.random() - 0.5) * 3.5);
        pSeeds.push(v);
        pPos[i * 3] = chargeOrigin.x + v.x;
        pPos[i * 3 + 1] = chargeOrigin.y + v.y;
        pPos[i * 3 + 2] = chargeOrigin.z + v.z;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const chargePts = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({
          size: 0.26,
          map: this._getGlowTex(isBreakdown ? '#ff4444' : '#38bdf8'),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      group.add(chargePts);

      const dist = new THREE.Vector3().subVectors(targetPos, chargeOrigin).length();
      const beamGroup = new THREE.Group();
      beamGroup.position.copy(chargeOrigin);
      beamGroup.lookAt(targetPos);

      const makeCylinder = (r, color, opacity) => {
        const geo = new THREE.CylinderGeometry(r, r * 0.88, 1, 20, 1, true);
        geo.rotateX(Math.PI / 2);
        geo.translate(0, 0, 0.5);
        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        return new THREE.Mesh(geo, mat);
      };

      const innerBeam = makeCylinder(beamRadius * 0.45, 0xffffff, 0.98);
      const midBeam = makeCylinder(beamRadius * 0.85, beamColor, 0.72);
      const outerBeam = makeCylinder(beamRadius * 1.25, beamColor, 0.34);
      beamGroup.add(innerBeam, midBeam, outerBeam);

      // 2 dải xoắn kép năng lượng bao quanh thân chùm tia Kamehameha
      const helixGroup = new THREE.Group();
      for (let h = 0; h < 2; h++) {
        const hPts = [];
        for (let s = 0; s <= 28; s++) {
          const frac = s / 28;
          const ang = frac * Math.PI * 6 + h * Math.PI;
          hPts.push(new THREE.Vector3(Math.cos(ang) * beamRadius * 1.15, Math.sin(ang) * beamRadius * 1.15, frac * dist));
        }
        const hMesh = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hPts), 32, 0.045, 6, false),
          new THREE.MeshBasicMaterial({ color: h === 0 ? 0xffffff : beamColor, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        helixGroup.add(hMesh);
      }
      beamGroup.add(helixGroup);

      // 5 vòng sóng xung kích trượt cực nhanh dọc chùm tia
      const rings = [];
      for (let i = 0; i < 5; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(beamRadius * 1.45, 0.055, 8, 24),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xffffff : beamColor,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        ring.position.z = i * 2.0;
        beamGroup.add(ring);
        rings.push(ring);
      }

      // Cầu va chạm bùng sáng ngay tại điểm trúng Boss
      const impactHead = new THREE.Mesh(
        new THREE.SphereGeometry(beamRadius * 1.55, 18, 18),
        new THREE.MeshBasicMaterial({ color: beamColor, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      impactHead.position.z = dist;
      beamGroup.add(impactHead);

      beamGroup.visible = false;
      group.add(beamGroup);
      this.fxGroup.add(group);

      let t = 0;
      const chargeDur = 0.90;
      const fireDur = 1.00;
      this.audio.playKamehameha(chargeDur, fireDur, C, U, isBreakdown);

      this.activeEffects.push({
        update: (dt) => {
          t += dt;
          if (t < chargeDur) {
            const p = t / chargeDur;
            const jitter = isBreakdown ? (Math.random() - 0.5) * 0.30 : (Math.random() - 0.5) * 0.04;
            coreBall.scale.setScalar(0.18 + p * 0.95);
            outerBall.scale.setScalar((0.18 + p * 1.1) * (1 + Math.sin(t * 36) * 0.09));
            chargeRing.scale.setScalar(1.3 - p * 0.45);
            chargeRing.rotation.x += dt * 7;
            chargeRing.rotation.y += dt * 9;
            coreBall.position.set(chargeOrigin.x + jitter, chargeOrigin.y + jitter, chargeOrigin.z);
            outerBall.position.copy(coreBall.position);

            const posAttr = pGeo.attributes.position;
            const f = Math.pow(1 - p, 1.3);
            for (let i = 0; i < pCount; i++) {
              posAttr.setXYZ(i, chargeOrigin.x + pSeeds[i].x * f, chargeOrigin.y + pSeeds[i].y * f, chargeOrigin.z + pSeeds[i].z * f);
            }
            posAttr.needsUpdate = true;
            return true;
          }
          if (isBreakdown) {
            this._spawnBurst(chargeOrigin, 0xff2a2a, 2.2);
            if (this.arena) this.arena.camShakeTimer = 28;
            this._disposeGroup(group);
            return false;
          }
          chargePts.visible = false;
          chargeRing.visible = false;
          const ft = t - chargeDur;
          if (ft < fireDur) {
            beamGroup.visible = true;
            const extend = Math.min(1, ft / 0.14);
            const fade = ft > fireDur - 0.28 ? (fireDur - ft) / 0.28 : 1;
            const pulse = 1 + Math.sin(t * 48) * 0.10;
            innerBeam.scale.set(fade, fade, dist * extend);
            midBeam.scale.set(fade * pulse, fade * pulse, dist * extend);
            outerBeam.scale.set(fade * (1.05 + Math.cos(t * 38) * 0.12), fade * (1.05 + Math.cos(t * 38) * 0.12), dist * extend);
            helixGroup.scale.set(fade, fade, extend);
            helixGroup.rotation.z += dt * 16;
            impactHead.position.z = dist * extend;
            impactHead.scale.setScalar(fade * (0.95 + Math.sin(t * 42) * 0.18));
            outerBall.scale.setScalar(fade * 1.28);
            coreBall.scale.setScalar(fade * 1.05);
            chargeLight.intensity = 4.2 * fade;
            rings.forEach((r, idx) => {
              r.position.z = ((ft * 20 + idx * 2.4) % Math.max(1, dist)) * extend;
              r.scale.setScalar(fade * (0.9 + (idx % 2) * 0.2));
            });
            if (extend >= 1 && this.arena) this.arena.camShakeTimer = Math.max(this.arena.camShakeTimer || 0, 6);
            return true;
          }
          this._spawnBurst(targetPos, beamColor.getHex(), 1.9);
          this._disposeGroup(group);
          return false;
        }
      });
      return isBreakdown;
    }

    // 4. DỊCH CHUYỂN TỨC THỜI ĐIỆN ẢNH 3D (0.90s khớp 100% sfx_instant_transmission.mp3)
    castInstantTransmission(fromPos, toPos) {
      const dur = 0.90;
      this.audio.playInstantTransmission(dur);
      const group = new THREE.Group();

      // Tia liên kết volumetric giữa 2 điểm đầu - cuối (A = qEd)
      const beamDist = fromPos.distanceTo(toPos);
      const linkTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, beamDist, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.95, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      linkTube.position.copy(fromPos).lerp(toPos, 0.5);
      linkTube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(toPos, fromPos).normalize());
      group.add(linkTube);

      const makeWarpNode = (pos) => {
        const node = new THREE.Group();
        node.position.copy(pos);
        const oct = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.85, 0),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.58, 5.2, 14, 1, true),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.15, 0.055, 8, 28),
          new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        ring.rotation.x = Math.PI / 2;
        node.add(oct, pillar, ring);
        return { node, oct, pillar, ring };
      };
      const nodeA = makeWarpNode(fromPos);
      const nodeB = makeWarpNode(toPos);
      group.add(nodeA.node, nodeB.node);
      this.fxGroup.add(group);

      let t = 0;
      this.activeEffects.push({
        update: (dt) => {
          t += dt;
          const p = t / dur;
          if (p < 1) {
            const ease = 1 - Math.pow(1 - p, 2);
            [nodeA, nodeB].forEach((n) => {
              n.oct.scale.set(1 - ease * 0.85, 1 + ease * 2.8, 1 - ease * 0.85);
              n.oct.rotation.y += dt * 12;
              n.oct.material.opacity = 1 - p;
              n.pillar.scale.set(1 - ease * 0.7, 1 + ease * 0.8, 1 - ease * 0.7);
              n.pillar.material.opacity = 0.65 * (1 - p);
              n.ring.scale.setScalar(0.6 + ease * 2.2);
              n.ring.material.opacity = 0.9 * (1 - p);
            });
            linkTube.scale.set(1 - p * 0.85, 1, 1 - p * 0.85);
            linkTube.material.opacity = 1 - p;
            return true;
          }
          this._disposeGroup(group);
          return false;
        }
      });
    }

    // 5. THÁI DƯƠNG HẠ SAN ĐIỆN ẢNH 3D (0.95s khớp 100% sfx_solar_slash.mp3)
    castSolarFlare(originPos) {
      const dur = 0.95;
      this.audio.playSolarFlare(dur);
      const group = new THREE.Group();
      group.position.copy(originPos);

      const coreSun = new THREE.Mesh(
        new THREE.SphereGeometry(0.65, 22, 22),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const wave = new THREE.Mesh(
        new THREE.SphereGeometry(0.6, 26, 26),
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.85,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const flareLight = new THREE.PointLight(0xfef08a, 4.5, 20);
      group.add(coreSun, wave, flareLight);

      // 6 tia hào quang 3D xuyên tâm + mảnh vỡ lá chắn bay tung
      const rays = [];
      for (let i = 0; i < 6; i++) {
        const ray = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 5.5, 8, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.75, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        ray.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, (Math.PI * 2 * i) / 6);
        group.add(ray);
        rays.push(ray);
      }

      const shards = [];
      const shardCount = this.arena && this.arena.isMobilePerf ? 8 : 14;
      for (let i = 0; i < shardCount; i++) {
        const sh = new THREE.Mesh(
          new THREE.TetrahedronGeometry(0.22, 0),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        sh.position.set(5.8, 0, 0); // Vị trí Lá chắn Boss phía trước
        const ang = Math.random() * Math.PI * 2;
        shards.push({ mesh: sh, vx: Math.cos(ang) * 4.2, vy: (Math.random() - 0.3) * 4.5, vz: Math.sin(ang) * 3.5 });
        group.add(sh);
      }

      this.fxGroup.add(group);
      if (this.arena) this.arena.camShakeTimer = 22;

      let t = 0;
      this.activeEffects.push({
        update: (dt) => {
          t += dt;
          const p = t / dur;
          if (p < 1) {
            const ease = 1 - Math.pow(1 - p, 3);
            coreSun.scale.setScalar(1 + ease * 3.2);
            coreSun.material.opacity = Math.max(0, 1 - p * 1.4);
            wave.scale.setScalar(1 + ease * 19);
            wave.material.opacity = (1 - p) * 0.78;
            flareLight.intensity = 4.5 * (1 - p);
            rays.forEach((r) => {
              r.scale.set(1 + ease * 1.5, 1 + ease * 2.2, 1 + ease * 1.5);
              r.rotation.z += dt * 1.8;
              r.material.opacity = 0.75 * (1 - p);
            });
            shards.forEach((s) => {
              s.mesh.position.x += s.vx * dt;
              s.mesh.position.y += s.vy * dt;
              s.mesh.position.z += s.vz * dt;
              s.vy -= 8.0 * dt;
              s.mesh.rotation.x += dt * 9;
              s.mesh.rotation.y += dt * 7;
              s.mesh.material.opacity = 0.92 * (1 - p);
            });
            return true;
          }
          this._disposeGroup(group);
          return false;
        }
      });
    }

    update(dt) {
      for (let i = this.activeEffects.length - 1; i >= 0; i--) {
        if (!this.activeEffects[i].update(dt)) {
          this.activeEffects.splice(i, 1);
        }
      }
    }
  }

  class Arena3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.scene = new THREE.Scene();
      this.scene.background = null;
      this.scene.fog = null;

      this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 140);
      this.camSpherical = { theta: 0.0, phi: 1.42, radius: 14.4 };
      this.camTarget = new THREE.Vector3(0.0, 1.9, -1.35);
      this.camShakeTimer = 0;
      this._updateCameraPos();

      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
      if (THREE.ACESFilmicToneMapping) {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.18;
      }
      this._mats = {
        standRod: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.45, roughness: 0.3 }),
        standBase: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.45 }),
        psuBody: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.35 }),
        termPos: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.4 }),
        termNeg: new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1e3a8a, emissiveIntensity: 0.4 }),
        wireOn: new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.55 }),
        wireOff: new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.4 }),
        wireRed: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 }),
        wireBlue: new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.45 })
      };

      this.scenicGroup = new THREE.Group();
      this.heroRootGroup = new THREE.Group();
      this.enemyRootGroup = new THREE.Group();
      this.simGroup = new THREE.Group();
      this.simGroup.position.set(-0.75, -0.14, 2.3);
      this.simView = { rotY: 0, rotX: 0, zoom: 0.74 };
      this.fxGroup = new THREE.Group();
      this.scene.add(this.scenicGroup, this.heroRootGroup, this.enemyRootGroup, this.simGroup, this.fxGroup);

      this.currentEnemyKey = '';
      this.enemyGroup = null;
      this.enemyHitTimer = 0;
      this.enemyAttackTimer = 0;
      this.enemyDefeatTimer = 0;
      this.heroAttackTimer = 0;
      this.heroAttackStyle = 0;
      this.heroSkillType = 'normal';
      this.heroStageTheme = 1;
      this.hitStopTimer = 0;
      this.isMobilePerf = false;
      this._nextAttackStyle = 0;
      this.heroHitTimer = 0;
      this.isEnraged = false;
      this.autoRotate = true;
      this.fxObjects = [];
      this.vfx = new PhysicsVFXEngine(this.fxGroup, this);
      this.fireflies = [];
      this.clouds = [];
      this.boats = [];

      this._initProceduralTextures();
      this._setupLightsAndScenicBackdrop();
      this.heroGroup = this._buildHeroArtMesh() || this._buildHeroCavalryMesh();
      this.heroRootGroup.add(this.heroGroup);
      this._bindCameraControls();
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    /* ==================== NỀN ĐẤU TRƯỜNG PHẾ TÍCH CỔ ĐẠI MAX SETTING (AAA PHOTO-REAL + 3D SHADOW CATCHER) ==================== */
    _setupLightsAndScenicBackdrop() {
      // Gắn trực tiếp bối cảnh 3D Đấu trường Giải Đấu Sức Mạnh (World of Void) 16:9 vào khung sân khấu
      const wrap = this.canvas && this.canvas.parentElement;
      if (wrap && window.BOSS_ASSETS && window.BOSS_ASSETS.arenaBg) {
        wrap.style.backgroundImage = `url("${window.BOSS_ASSETS.arenaBg}")`;
        wrap.style.backgroundSize = 'cover';
        wrap.style.backgroundPosition = 'center bottom';
        wrap.style.backgroundRepeat = 'no-repeat';
      }

      const hemi = new THREE.HemisphereLight(0xe0e7ff, 0x1e1b4b, 1.15);
      this.scene.add(hemi);

      const dir = new THREE.DirectionalLight(0xfef9c3, 1.85);
      dir.position.set(-12, 16, 9);
      dir.castShadow = true;
      dir.shadow.mapSize.set(512, 512);
      this.scene.add(dir);

      this.rimLight = new THREE.DirectionalLight(0xa855f7, 1.35);
      this.rimLight.position.set(11, 9, -13);
      this.scene.add(this.rimLight);

      this.arenaLight = new THREE.PointLight(0x38bdf8, 1.25, 26);
      this.arenaLight.position.set(0, 4.8, 2);
      this.scene.add(this.arenaLight);

      this.chargeGlowLight = new THREE.PointLight(0x38bdf8, 1.75, 11);
      this.chargeGlowLight.position.set(0, 1.4, 0.75);
      this.scene.add(this.chargeGlowLight);

      this.combatLight = new THREE.PointLight(0xc4b5fd, 1.55, 22);
      this.combatLight.position.set(-0.5, 7.0, -4.6);
      this.scene.add(this.combatLight);

      // Sàn hứng bóng trong suốt để Goku, Boss và thiết bị thí nghiệm đổ bóng trực tiếp lên mặt đá sàn đấu
      const shadowFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(40, 40),
        new THREE.ShadowMaterial({ opacity: 0.40 })
      );
      shadowFloor.rotation.x = -Math.PI / 2;
      shadowFloor.position.y = 0.02;
      shadowFloor.receiveShadow = true;
      this.scenicGroup.add(shadowFloor);
      this.pedRim = null;

      // Hạt bụi tinh vân tím-lam & tia sao vũ trụ bay lơ lửng 3D siêu nhẹ (60 FPS)
      const nebulaMat = new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false });
      const starMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      const goldMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
      const cosmicGeo = new THREE.SphereGeometry(0.052, 6, 6);
      for (let i = 0; i < 20; i++) {
        const mat = i % 3 === 0 ? starMat : (i % 3 === 1 ? nebulaMat : goldMat);
        const ff = new THREE.Mesh(cosmicGeo, mat);
        const bx = (i % 2 === 0 ? -1 : 1) * (3.0 + (i % 6) * 1.65);
        const by = 0.7 + (i % 5) * 0.95;
        const bz = -1.5 - (i % 7) * 1.2;
        ff.position.set(bx, by, bz);
        this.scenicGroup.add(ff);
        this.fireflies.push({ mesh: ff, bx, by, bz, phase: i * 0.75 });
      }
    }

    _bindCameraControls() {
      let dragging = false;
      let prevX = 0;
      let prevY = 0;

      const hideCamHint = () => {
        const hint = document.getElementById('camHint');
        if (hint && !hint.classList.contains('is-hidden')) hint.classList.add('is-hidden');
      };

      // Chỉ xoay và thu phóng riêng khối Thí nghiệm 3D lơ lửng; Hiệp sĩ & Boss luôn đứng cố định trên sàn đấu
      this.canvas.addEventListener('mousedown', (e) => {
        dragging = true;
        prevX = e.clientX;
        prevY = e.clientY;
        hideCamHint();
      });
      window.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        prevX = e.clientX;
        prevY = e.clientY;
        this.simView.rotY += dx * 0.008;
        this.simView.rotX = 0;
      });
      window.addEventListener('mouseup', () => {
        dragging = false;
      });

      this.canvas.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          hideCamHint();
          const delta = -e.deltaY * 0.0012;
          this.simView.zoom = Math.max(0.55, Math.min(1.65, this.simView.zoom + delta));
        },
        { passive: false }
      );

      this.canvas.addEventListener('dblclick', () => {
        this.resetCamera();
      });
    }

    resetCamera() {
      this.simView = { rotY: 0, rotX: 0, zoom: 0.74 };
      this.camSpherical = { theta: 0.0, phi: 1.42, radius: 14.4 };
      this._updateCameraPos();
    }

    _updateCameraPos(shakeX = 0, shakeY = 0) {
      const { theta, phi, radius } = this.camSpherical;
      this.camera.position.set(
        this.camTarget.x + radius * Math.sin(phi) * Math.sin(theta) + shakeX,
        this.camTarget.y + radius * Math.cos(phi) + shakeY,
        this.camTarget.z + radius * Math.sin(phi) * Math.cos(theta)
      );
      this.camera.lookAt(this.camTarget);
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const w = Math.max(320, parent.clientWidth);
      const h = Math.max(260, parent.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    }

    _clearGroup(grp) {
      while (grp.children.length > 0) {
        const obj = grp.children[0];
        grp.remove(obj);
        obj.traverse((child) => {
          if (child.geometry) child.geometry.dispose();
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach((m) => m && m.dispose());
            } else {
              child.material.dispose();
            }
          }
        });
      }
    }

    /* ---------- Helper tạo ký hiệu + / - 3D rõ nét, tương phản cao ---------- */
    _createPolaritySign(sign, x, y, z, rotY, scale = 1) {
      const grp = new THREE.Group();
      const outlineMat = new THREE.MeshBasicMaterial({ color: 0x090d16 });
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });

      const outH = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.04), outlineMat);
      outH.position.z = -0.016;
      outH.renderOrder = 7;
      grp.add(outH);

      const barH = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.05), mat);
      barH.renderOrder = 8;
      grp.add(barH);

      if (sign > 0) {
        const outV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.04), outlineMat);
        outV.position.z = -0.016;
        outV.renderOrder = 7;
        grp.add(outV);

        const barV = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.38, 0.05), mat);
        barV.renderOrder = 8;
        grp.add(barV);
      }
      grp.position.set(x, y, z);
      if (rotY) grp.rotation.y = rotY;
      if (scale !== 1) grp.scale.setScalar(scale);
      return grp;
    }

    /* ---------- Helper tạo nhãn ký hiệu 3D sắc nét (q₁, q₂, M, F⃗₁₂, F⃗₂₁, E⃗₁, E⃗₂, E⃗) ---------- */
    _createLabelSprite(mainText, subText, colorHex, withArrow, pos, scale = 1) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 256, 128);

      const hexStr = '#' + colorHex.toString(16).padStart(6, '0');
      // Nền pill tối tương phản cao
      ctx.fillStyle = 'rgba(10, 16, 26, 0.88)';
      ctx.strokeStyle = hexStr;
      ctx.lineWidth = 4;
      const rx = 28, ry = 18, rw = 200, rh = 92, rad = 22;
      ctx.beginPath();
      ctx.moveTo(rx + rad, ry);
      ctx.lineTo(rx + rw - rad, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
      ctx.lineTo(rx + rw, ry + rh - rad);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
      ctx.lineTo(rx + rad, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
      ctx.lineTo(rx, ry + rad);
      ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = hexStr;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 54px "Be Vietnam Pro", Arial, sans-serif';
      const mainW = ctx.measureText(mainText).width;
      ctx.font = 'bold 34px "Be Vietnam Pro", Arial, sans-serif';
      const subW = subText ? ctx.measureText(subText).width : 0;
      const totalW = mainW + subW;
      const startX = 128 - totalW / 2;
      const baseY = withArrow ? 74 : 66;

      ctx.font = 'bold 54px "Be Vietnam Pro", Arial, sans-serif';
      ctx.fillText(mainText, startX, baseY);
      if (subText) {
        ctx.font = 'bold 34px "Be Vietnam Pro", Arial, sans-serif';
        ctx.fillText(subText, startX + mainW + 2, baseY + 14);
      }

      if (withArrow) {
        const ax1 = startX - 4;
        const ax2 = startX + mainW + 8;
        const ay = 34;
        ctx.strokeStyle = hexStr;
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax1, ay);
        ctx.lineTo(ax2, ay);
        ctx.moveTo(ax2 - 11, ay - 7);
        ctx.lineTo(ax2, ay);
        ctx.lineTo(ax2 - 11, ay + 7);
        ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos);
      sp.scale.set(1.05 * scale, 0.525 * scale, 1);
      sp.renderOrder = 15;
      return sp;
    }

    _createArrow3D(origin, dirVec, length, hexColor, opts = {}) {
      const grp = new THREE.Group();
      const dir = dirVec.clone().normalize();
      const rScale = opts.radiusScale != null ? opts.radiusScale : 1;
      const glow = opts.glow != null ? opts.glow : 0.92;
      const headLen = Math.min(0.40 * rScale, Math.max(0.11, length * 0.40));
      const headRad = Math.min(0.22 * rScale, Math.max(0.065, headLen * 0.56));
      const shaftLen = Math.max(0.08, length - headLen * 0.88);
      const shaftRad = 0.082 * rScale;

      const mat = new THREE.MeshStandardMaterial({
        color: hexColor,
        emissive: hexColor,
        emissiveIntensity: Math.max(glow, 1.05),
        roughness: 0.18,
        metalness: 0.08
      });
      const outlineMat = new THREE.MeshBasicMaterial({ color: 0x030712, side: THREE.BackSide });

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftRad, shaftRad, shaftLen, 14), mat);
      shaft.position.y = shaftLen / 2;
      const shaftOut = new THREE.Mesh(new THREE.CylinderGeometry(shaftRad + 0.022, shaftRad + 0.022, shaftLen + 0.02, 12), outlineMat);
      shaftOut.position.y = shaftLen / 2;
      grp.add(shaftOut, shaft);

      const head = new THREE.Mesh(new THREE.ConeGeometry(headRad, headLen, 16), mat);
      head.position.y = shaftLen + headLen * 0.45;
      const headOut = new THREE.Mesh(new THREE.ConeGeometry(headRad + 0.026, headLen + 0.04, 14), outlineMat);
      headOut.position.y = shaftLen + headLen * 0.45;
      grp.add(headOut, head);

      grp.position.copy(origin);
      grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      return grp;
    }

    /* ==================== 3 BOSS 3D CHI TIẾT CAO ==================== */
    _initProceduralTextures() {
      const makeTex = (drawFn) => {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        drawFn(ctx, 128, 128);
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
      };

      this._textures = {
        trexSkin: makeTex((ctx, w, h) => {
          ctx.fillStyle = '#3b4f33';
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 240; i++) {
            const x = (i * 37) % w;
            const y = (i * 53) % h;
            ctx.fillStyle = i % 3 === 0 ? 'rgba(180,155,90,0.28)' : 'rgba(22,34,20,0.34)';
            ctx.beginPath();
            ctx.arc(x, y, 2.2 + (i % 4), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = 'rgba(20, 28, 16, 0.25)';
          for (let x = 8; x < w; x += 24) ctx.fillRect(x, 0, 7, h);
        }),
        elephantSkin: makeTex((ctx, w, h) => {
          ctx.fillStyle = '#64748b';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
          ctx.lineWidth = 1.5;
          for (let y = 6; y < h; y += 9) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.bezierCurveTo(40, y + 3, 88, y - 3, w, y);
            ctx.stroke();
          }
        }),
        lionFur: makeTex((ctx, w, h) => {
          ctx.fillStyle = '#d97706';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
          ctx.lineWidth = 2;
          for (let i = 0; i < 160; i++) {
            const x = (i * 29) % w;
            const y = (i * 41) % h;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + 2, y + 10);
            ctx.stroke();
          }
        }),
        chainmail: makeTex((ctx, w, h) => {
          ctx.fillStyle = '#475569';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.4;
          for (let y = 4; y < h; y += 8) {
            for (let x = 4; x < w; x += 8) {
              ctx.beginPath();
              ctx.arc(x + ((y / 8) % 2) * 4, y, 3.2, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        })
      };
    }

    /* ---------- CHIẾN SĨ CƯỠI CHIẾN MÃ CẦM ĐINH BA VÀNG ---------- */
    _buildHeroCavalryMesh() {
      const hero = new THREE.Group();
      const horseMat = new THREE.MeshStandardMaterial({ color: 0x4b3325, roughness: 0.58 });
      const mailMat = new THREE.MeshStandardMaterial({ map: this._textures.chainmail, metalness: 0.72, roughness: 0.32 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.85, roughness: 0.24 });
      const crimsonMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 });
      const plumeMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6 });
      const hornMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25 });
      const glowGold = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.9, metalness: 0.7, roughness: 0.2 });

      // 1. Chiến mã bọc giáp vàng & giáp vảy
      const horseBody = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 14), horseMat);
      horseBody.scale.set(0.88, 0.85, 1.55);
      horseBody.position.set(0, 1.35, 0);
      horseBody.castShadow = true;
      hero.add(horseBody);

      const barding = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.64, 1.25, 14), crimsonMat);
      barding.rotation.x = Math.PI / 2;
      barding.position.set(0, 1.32, -0.05);
      hero.add(barding);

      const chestArmor = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), goldMat);
      chestArmor.scale.set(0.95, 0.9, 0.75);
      chestArmor.position.set(0, 1.42, 0.78);
      hero.add(chestArmor);

      // Cổ & Đầu chiến mã có giáp mặt + ngà giáp mũi
      const horseNeckPivot = new THREE.Group();
      horseNeckPivot.position.set(0, 1.65, 0.78);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.95, 12), mailMat);
      neck.position.set(0, 0.38, 0.22);
      neck.rotation.x = 0.45;
      horseNeckPivot.add(neck);

      const horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.82), goldMat);
      horseHead.position.set(0, 0.82, 0.56);
      horseHead.rotation.x = 0.42;
      horseNeckPivot.add(horseHead);

      [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), glowGold);
        eye.position.set(side * 0.2, 0.88, 0.54);
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), horseMat);
        ear.position.set(side * 0.14, 1.08, 0.32);
        const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.35, 6), hornMat);
        tusk.position.set(side * 0.12, 0.66, 0.96);
        tusk.rotation.x = 1.25;
        horseNeckPivot.add(eye, ear, tusk);
      });
      hero.add(horseNeckPivot);

      // 4 Chân chiến mã bọc giáp
      const legPivots = [];
      [
        [-0.36, 0.68],
        [0.36, 0.68],
        [-0.34, -0.68],
        [0.34, -0.68]
      ].forEach(([lx, lz]) => {
        const lp = new THREE.Group();
        lp.position.set(lx, 1.05, lz);
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.55, 8), horseMat);
        upper.position.y = -0.25;
        const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.52, 8), goldMat);
        greave.position.y = -0.74;
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 8), hornMat);
        hoof.position.y = -1.0;
        lp.add(upper, greave, hoof);
        hero.add(lp);
        legPivots.push(lp);
      });

      const horseTail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.85, 8), horseMat);
      horseTail.position.set(0, 1.25, -1.15);
      horseTail.rotation.x = -0.55;
      hero.add(horseTail);

      // 2. Chiến sĩ giáp vàng + khăn choàng đỏ + lông vai xanh + Đinh ba vàng
      const riderGroup = new THREE.Group();
      riderGroup.position.set(0, 1.98, -0.05);

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.86, 12), goldMat);
      torso.position.y = 0.38;
      torso.castShadow = true;
      const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.22, 12), crimsonMat);
      sash.position.y = 0.06;
      const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), plumeMat);
      pauldronL.position.set(-0.44, 0.7, 0);
      const pauldronR = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), goldMat);
      pauldronR.position.set(0.44, 0.7, 0);
      riderGroup.add(torso, sash, pauldronL, pauldronR);

      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), goldMat);
      helm.position.set(0, 0.98, 0.02);
      const headband = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 8, 16), crimsonMat);
      bandheadRot(bandhead => { bandhead.rotation.x = Math.PI / 2; });
      function bandheadRot(fn) { fn(headband); }
      headband.position.set(0, 1.0, 0.02);
      const helmPeak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 8), goldMat);
      helmPeak.position.set(0, 1.28, 0.02);
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 8), hornMat);
      beard.position.set(0, 0.78, 0.22);
      beard.rotation.x = 2.8;
      riderGroup.add(helm, headband, helmPeak, beard);

      // Tay phải cầm Đinh Ba Vàng phát sáng
      const weaponArm = new THREE.Group();
      weaponArm.position.set(0.48, 0.68, 0.06);
      const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.65, 8), mailMat);
      armMesh.position.set(0.06, -0.15, 0.22);
      armMesh.rotation.x = 1.05;
      weaponArm.add(armMesh);

      const tridentGroup = new THREE.Group();
      tridentGroup.position.set(0.12, -0.25, 0.45);
      tridentGroup.rotation.x = 0.22;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.1, 10), goldMat);
      shaft.position.y = 0.85;
      const cross = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 16, Math.PI), glowGold);
      cross.rotation.z = Math.PI;
      cross.position.y = 2.48;
      const midProng = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.62, 8), glowGold);
      midProng.position.y = 2.7;
      const leftProng = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.48, 8), glowGold);
      leftProng.position.set(-0.32, 2.66, 0);
      const rightProng = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.48, 8), glowGold);
      rightProng.position.set(0.32, 2.66, 0);
      tridentGroup.add(shaft, cross, midProng, leftProng, rightProng);
      weaponArm.add(tridentGroup);
      riderGroup.add(weaponArm);

      hero.add(riderGroup);
      hero.scale.setScalar(1.62);
      hero.position.set(-3.85, 0.36, -5.5);
      hero.rotation.y = Math.PI * 0.48;
      hero.userData = {
        baseX: -3.85,
        baseZ: -5.5,
        horseNeckPivot,
        legPivots,
        horseTail,
        riderGroup,
        weaponArm,
        tridentTip: midProng
      };
      return hero;
    }

    _getBossArtTexture(bossKey) {
      if (!this._bossArtCache) this._bossArtCache = {};
      if (this._bossArtCache[bossKey]) return this._bossArtCache[bossKey];
      const src = window.BOSS_ASSETS && window.BOSS_ASSETS[bossKey];
      if (!src) return null;

      const entry = { texture: null, aspect: 1.0, ready: false, onReady: [] };
      const img = new Image();
      img.onload = () => {
        const maxDim = 768;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const tmp = document.createElement('canvas');
        tmp.width = w;
        tmp.height = h;
        const ctx = tmp.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        // BFS border flood-fill xóa nền trắng bên ngoài, giữ nguyên răng trắng / ngà voi bên trong
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0, tail = 0;
        const isBg = (idx) => {
          const r = d[idx], g = d[idx + 1], b = d[idx + 2];
          const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
          const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
          return r >= 224 && g >= 224 && b >= 224 && (mx - mn) <= 30;
        };
        const push = (x, y) => {
          const p = y * w + x;
          if (!visited[p] && isBg(p * 4)) {
            visited[p] = 1;
            queue[tail++] = p;
          }
        };
        for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
        for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
        while (head < tail) {
          const p = queue[head++];
          d[p * 4 + 3] = 0;
          const x = p % w, y = (p - x) / w;
          if (x + 1 < w) push(x + 1, y);
          if (x > 0) push(x - 1, y);
          if (y + 1 < h) push(x, y + 1);
          if (y > 0) push(x, y - 1);
        }
        // Khử viền sáng mảnh 1px tiếp giáp vùng trong suốt
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const p = y * w + x;
            const i = p * 4;
            if (d[i + 3] > 0 && d[i] > 190 && d[i + 1] > 190 && d[i + 2] > 190) {
              if (d[(p + 1) * 4 + 3] === 0 || d[(p - 1) * 4 + 3] === 0 || d[(p + w) * 4 + 3] === 0 || d[(p - w) * 4 + 3] === 0) {
                d[i + 3] = 0;
              }
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);

        let minX = w, minY = h, maxX = 0, maxY = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 20) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        const cw = Math.max(1, maxX - minX + 1);
        const ch = Math.max(1, maxY - minY + 1);
        const outCanvas = document.createElement('canvas');
        outCanvas.width = cw;
        outCanvas.height = ch;
        const outCtx = outCanvas.getContext('2d');
        outCtx.clearRect(0, 0, cw, ch);
        outCtx.drawImage(tmp, minX, minY, cw, ch, 0, 0, cw, ch);

        const tex = new THREE.CanvasTexture(outCanvas);
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;

        entry.texture = tex;
        entry.aspect = cw / ch;
        entry.ready = true;
        entry.onReady.forEach((fn) => fn(tex, entry.aspect));
        entry.onReady = [];
      };
      img.src = src;
      this._bossArtCache[bossKey] = entry;
      return entry;
    }

    _buildHeroArtMesh() {
      const entry = this._getBossArtTexture('hero');
      if (!entry) return null;

      const grp = new THREE.Group();
      const heroH = 4.45;

      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(1.55, 24),
        new THREE.MeshBasicMaterial({ color: 0x05080d, transparent: true, opacity: 0.65, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.scale.set(1.15, 0.65, 1);
      shadow.position.y = 0.02;
      grp.add(shadow);

      // Vòng khí lực mảnh dưới chân Goku (không che mặt hay thân nhân vật)
      const auraRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.38, 0.045, 8, 32),
        new THREE.MeshBasicMaterial({
          color: 0x93c5fd,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      auraRing.rotation.x = Math.PI / 2;
      auraRing.position.y = 0.06;
      grp.add(auraRing);

      // Hào quang Ultra Instinct đặt PHÍA SAU lưng Goku (z = -0.22) để mặt & cơ bắp Goku sắc nét 100%
      const ac = document.createElement('canvas');
      ac.width = 192;
      ac.height = 192;
      const actx = ac.getContext('2d');
      const agrad = actx.createRadialGradient(96, 96, 18, 96, 96, 94);
      agrad.addColorStop(0.0, 'rgba(147, 197, 253, 0.52)');
      agrad.addColorStop(0.48, 'rgba(99, 102, 241, 0.28)');
      agrad.addColorStop(1.0, 'rgba(99, 102, 241, 0.0)');
      actx.fillStyle = agrad;
      actx.fillRect(0, 0, 192, 192);
      const auraTex = new THREE.CanvasTexture(ac);

      const auraShell = new THREE.Mesh(
        new THREE.PlaneGeometry(heroH * 1.25, heroH * 1.18),
        new THREE.MeshBasicMaterial({
          map: auraTex,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      auraShell.position.set(0, heroH * 0.50, -0.22);
      grp.add(auraShell);

      const uiLight = new THREE.PointLight(0x93c5fd, 1.35, 9);
      uiLight.position.set(0, 2.0, -0.8);
      grp.add(uiLight);

      const artMat = new THREE.MeshBasicMaterial({
        map: entry.texture,
        transparent: true,
        opacity: entry.ready ? 1 : 0,
        alphaTest: 0.05,
        side: THREE.DoubleSide
      });
      const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(heroH * entry.aspect, heroH), artMat);
      artPlane.position.y = heroH * 0.49;
      artPlane.renderOrder = 2;
      grp.add(artPlane);

      const tipMarker = new THREE.Object3D();
      tipMarker.position.set(1.65, 2.55, 0.2);
      grp.add(tipMarker);

      const applyTex = (tex, asp) => {
        artMat.map = tex;
        artMat.opacity = 1;
        artMat.needsUpdate = true;
        artPlane.geometry.dispose();
        artPlane.geometry = new THREE.PlaneGeometry(heroH * asp, heroH);
      };
      if (entry.ready) applyTex(entry.texture, entry.aspect);
      else entry.onReady.push(applyTex);

      // Nâng tầng nhân vật lên cao (+0.38) tách bạch hẳn với vùng thí nghiệm Hologram phía dưới
      grp.position.set(-5.3, 0.38, -6.2);
      grp.userData = {
        baseX: -5.3,
        baseZ: -6.2,
        baseY: 0.38,
        isArtHero: true,
        artPlane,
        artMat,
        auraRing,
        auraShell,
        auraTex: null,
        uiLight,
        baseH: heroH,
        tridentTip: tipMarker
      };
      return grp;
    }

    _buildBossArtMesh(bossKey, isEnraged) {
      const entry = this._getBossArtTexture(bossKey);
      if (!entry) return null;

      const grp = new THREE.Group();
      const auraColor = isEnraged ? 0xef4444 : bossKey === 'trex' ? 0xf97316 : bossKey === 'mammoth' ? 0x38bdf8 : 0xf59e0b;
      const bossH = bossKey === 'trex' ? 5.75 : bossKey === 'mammoth' ? 5.6 : 5.15;

      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(2.55, 24),
        new THREE.MeshBasicMaterial({ color: 0x05080d, transparent: true, opacity: 0.70, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.scale.set(1.25, 0.65, 1);
      shadow.position.y = 0.02;
      grp.add(shadow);

      const auraRing = null;

      const artMat = new THREE.MeshBasicMaterial({
        map: entry.texture,
        transparent: true,
        opacity: entry.ready ? 1 : 0,
        alphaTest: 0.05,
        side: THREE.DoubleSide
      });
      const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(bossH * entry.aspect, bossH), artMat);
      artPlane.position.y = bossH * 0.48;
      grp.add(artPlane);

      const applyTex = (tex, asp) => {
        artMat.map = tex;
        artMat.opacity = 1;
        artMat.needsUpdate = true;
        artPlane.geometry.dispose();
        artPlane.geometry = new THREE.PlaneGeometry(bossH * asp, bossH);
      };
      if (entry.ready) applyTex(entry.texture, entry.aspect);
      else entry.onReady.push(applyTex);

      grp.position.set(3.7, 0.35, -6.2);
      grp.userData = {
        baseX: 3.7,
        baseY: 0.35,
        isArtBoss: true,
        artPlane,
        artMat,
        auraRing,
        baseH: bossH
      };
      return grp;
    }

    triggerBossDefeat() {
      this.enemyDefeated = true;
      this.enemyDefeatTimer = 82;
      this.enemyHitTimer = 0;
      this.enemyAttackTimer = 0;
      this.camShakeTimer = 30;
      const bossPos = new THREE.Vector3(3.8, 2.4, -6.2);
      this._spawnSkyLightning(bossPos);
      this._spawnRuneNova(new THREE.Vector3(3.8, -0.25, -6.2));
      // Bùng nổ 36 hạt năng lượng vàng-xanh khi Boss gục ngã
      for (let i = 0; i < 36; i++) {
        const col = i % 2 === 0 ? 0x38bdf8 : 0xfde047;
        const p = new THREE.Mesh(
          new THREE.SphereGeometry(0.11 + (i % 3) * 0.04, 8, 8),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 })
        );
        p.position.copy(bossPos);
        this.fxGroup.add(p);
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.08 + Math.random() * 0.22;
        this.fxObjects.push({
          kind: 'particle',
          mesh: p,
          vx: Math.cos(ang) * spd,
          vy: 0.06 + Math.random() * 0.22,
          vz: Math.sin(ang) * spd,
          life: 1.0,
          decay: 0.018
        });
      }
    }

    triggerHeroVictoryCenter() {
      this.heroVictoryRide = true;
      this.heroVictoryProgress = 0;
      this.heroAttackTimer = 0;
      this.heroHitTimer = 0;
      if (this.simGroup) this.simGroup.visible = false;
      this._spawnRuneNova(new THREE.Vector3(0, -0.25, -5.8));
    }

    resetBattleVisuals() {
      this.enemyDefeated = false;
      this.enemyDefeatTimer = 0;
      this.enemyHitTimer = 0;
      this.enemyAttackTimer = 0;
      this.heroVictoryRide = false;
      this.heroVictoryProgress = 0;
      if (this.simGroup) this.simGroup.visible = true;
      if (this.enemyGroup) {
        this.enemyGroup.visible = true;
        const ud = this.enemyGroup.userData;
        if (ud && ud.artMat) {
          ud.artMat.opacity = 1;
          ud.artMat.color.setHex(0xffffff);
        }
      }
    }

    _buildEnemyMesh(monsterId, isEnraged) {
      if (window.BOSS_ASSETS) {
        const key =
          monsterId === 'superposition_knight' || monsterId === 'trajectory_gunner'
            ? 'mammoth'
            : monsterId === 'sophos_capacitor'
              ? 'lion'
              : 'trex';
        const artBoss = this._buildBossArtMesh(key, isEnraged);
        if (artBoss) return artBoss;
      }
      if (monsterId === 'superposition_knight' || monsterId === 'trajectory_gunner') {
        return this._buildElephantMesh(monsterId, isEnraged);
      }
      if (monsterId === 'sophos_capacitor') {
        return this._buildLionMesh(monsterId, isEnraged);
      }
      return this._buildTRexMesh(monsterId, isEnraged);
    }

    /* ---------- MÀN 1: KHỦNG LONG BẠO CHÚA T-REX CHI TIẾT ---------- */
    _buildTRexMesh(monsterId, isEnraged) {
      const grp = new THREE.Group();
      const skinHex = monsterId === 'field_phantom' ? 0x263547 : 0x1d4034;
      const bellyHex = 0x8da399;
      const glowHex = monsterId === 'field_phantom' ? 0x38bdf8 : 0xf59e0b;

      const skinMat = new THREE.MeshStandardMaterial({
        map: this._textures.trexSkin,
        bumpMap: this._textures.trexSkin,
        bumpScale: 0.04,
        color: skinHex,
        roughness: 0.48,
        metalness: 0.12
      });
      const bellyMat = new THREE.MeshStandardMaterial({ color: bellyHex, roughness: 0.55 });
      const glowMat = new THREE.MeshStandardMaterial({ color: glowHex, emissive: glowHex, emissiveIntensity: 1.0, roughness: 0.2 });
      const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090d16 });
      const toothMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 });
      const clawMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.5 });

      const torsoGroup = new THREE.Group();

      // Thân hình bầu dục cơ bắp thuôn mượt
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 22, 18), skinMat);
      body.scale.set(0.92, 0.88, 1.48);
      body.castShadow = true;
      torsoGroup.add(body);

      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 14), bellyMat);
      belly.position.set(0, -0.22, 0.15);
      belly.scale.set(0.82, 0.7, 1.32);
      torsoGroup.add(belly);

      // Cổ chữ S thuôn mượt
      const neckGroup = new THREE.Group();
      neckGroup.position.set(0, 0.42, 0.98);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.54, 1.15, 16), skinMat);
      neck.position.set(0, 0.48, 0.22);
      neck.rotation.x = 0.35;
      neck.castShadow = true;
      neckGroup.add(neck);

      // Đầu T-Rex chi tiết
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.02, 0.52);

      const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 16), skinMat);
      cranium.scale.set(0.92, 0.78, 1.05);
      cranium.castShadow = true;
      headGroup.add(cranium);

      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.05, 14), skinMat);
      snout.rotation.x = Math.PI / 2;
      snout.scale.set(1, 1, 0.78);
      snout.position.set(0, -0.02, 0.72);
      snout.castShadow = true;
      headGroup.add(snout);

      // Mắt vàng sắc + đồng tử đen + sừng nhỏ sau gờ mắt
      [-1, 1].forEach((side) => {
        const brow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), skinMat);
        brow.scale.set(0.8, 0.55, 1.5);
        brow.position.set(side * 0.38, 0.26, 0.34);
        headGroup.add(brow);

        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), eyeWhiteMat);
        eye.position.set(side * 0.44, 0.16, 0.36);
        headGroup.add(eye);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), pupilMat);
        pupil.position.set(side * 0.49, 0.16, 0.41);
        headGroup.add(pupil);

        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.38, 8), glowMat);
        horn.position.set(side * 0.3, 0.42, -0.18);
        horn.rotation.x = -0.5;
        headGroup.add(horn);
      });

      // Răng nanh trên
      for (let i = 0; i < 5; i++) {
        const zp = 0.36 + i * 0.2;
        [-0.23, 0.23].forEach((xp) => {
          const t = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 6), toothMat);
          t.position.set(xp, -0.26, zp);
          t.rotation.x = Math.PI;
          headGroup.add(t);
        });
      }

      // Hàm dưới khớp động
      const jawGroup = new THREE.Group();
      jawGroup.position.set(0, -0.24, 0.08);
      const lowerJaw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.15, 12), bellyMat);
      lowerJaw.rotation.x = Math.PI / 2;
      lowerJaw.scale.set(1, 1, 0.55);
      lowerJaw.position.set(0, -0.06, 0.58);
      jawGroup.add(lowerJaw);

      for (let i = 0; i < 4; i++) {
        const zp = 0.32 + i * 0.2;
        [-0.2, 0.2].forEach((xp) => {
          const t = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 6), toothMat);
          t.position.set(xp, 0.06, zp);
          jawGroup.add(t);
        });
      }
      headGroup.add(jawGroup);
      neckGroup.add(headGroup);
      torsoGroup.add(neckGroup);

      // Hàng gai tinh thể dọc sống lưng
      for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42 - i * 0.03, 6), glowMat);
        sp.position.set(0, 0.78 - i * 0.05, 0.75 - i * 0.38);
        sp.rotation.x = -0.35;
        torsoGroup.add(sp);
      }

      // Đuôi 5 đốt thuôn tròn uốn cong
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.05, -1.25);
      let pTail = tailPivot;
      for (let i = 0; i < 5; i++) {
        const r1 = 0.42 - i * 0.068;
        const r2 = Math.max(0.05, r1 - 0.068);
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, 0.7, 12), skinMat);
        seg.rotation.x = Math.PI / 2;
        seg.position.set(0, 0, -0.32);
        seg.castShadow = true;

        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 6), glowMat);
        sp.position.set(0, r1 * 0.9, -0.32);
        sp.rotation.x = -0.4;

        const nxt = new THREE.Group();
        nxt.position.set(0, 0, -0.62);
        pTail.add(seg, sp, nxt);
        pTail = nxt;
      }
      torsoGroup.add(tailPivot);

      // Chân sau 3 khúc tròn cơ bắp + tay trước
      [-1, 1].forEach((side) => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.52, 10), skinMat);
        arm.position.set(side * 0.68, -0.18, 0.85);
        arm.rotation.x = -0.6;
        torsoGroup.add(arm);

        const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 14), skinMat);
        thigh.scale.set(0.75, 1.35, 0.95);
        thigh.position.set(side * 0.75, -0.45, -0.2);
        thigh.castShadow = true;

        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.82, 12), bellyMat);
        shin.position.set(side * 0.75, -1.15, -0.32);
        shin.rotation.x = 0.2;

        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), skinMat);
        foot.scale.set(1, 0.45, 1.45);
        foot.position.set(side * 0.75, -1.55, -0.1);
        torsoGroup.add(thigh, shin, foot);

        [-0.12, 0, 0.12].forEach((cx) => {
          const toe = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 6), clawMat);
          toe.position.set(side * 0.75 + cx, -1.58, 0.28);
          toe.rotation.x = Math.PI / 2;
          torsoGroup.add(toe);
        });
      });

      grp.add(torsoGroup);
      grp.scale.set(1.72, 1.72, 1.72);
      grp.position.set(1.95, 3.45, -5.5);
      grp.rotation.y = -0.68;
      grp.userData = { kind: 'trex', baseX: 1.95, baseY: 3.45, baseZ: -5.5, torsoGroup, headGroup, jawGroup, tailPivot };
      return grp;
    }

    /* ---------- MÀN 2: VOI SIÊU TO 3D CHI TIẾT ---------- */
    _buildElephantMesh(monsterId, isEnraged) {
      const grp = new THREE.Group();
      const skinMat = new THREE.MeshStandardMaterial({
        map: this._textures.elephantSkin,
        bumpMap: this._textures.elephantSkin,
        bumpScale: 0.035,
        color: 0x64748b,
        roughness: 0.62,
        metalness: 0.1
      });
      const earInnerMat = new THREE.MeshStandardMaterial({ color: 0x9b7e82, roughness: 0.65 });
      const tuskMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.22 });
      const nailMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 });
      const glowHex = monsterId === 'trajectory_gunner' ? 0xf59e0b : 0x38bdf8;
      const glowMat = new THREE.MeshStandardMaterial({ color: glowHex, emissive: glowHex, emissiveIntensity: 0.95 });

      const torsoGroup = new THREE.Group();

      // Thân voi tròn trịa đồ sộ
      const body = new THREE.Mesh(new THREE.SphereGeometry(1.28, 24, 18), skinMat);
      body.scale.set(0.95, 0.88, 1.32);
      body.castShadow = true;
      torsoGroup.add(body);

      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), glowMat);
      crest.position.set(0, 1.25, 0.1);
      torsoGroup.add(crest);

      // 4 Chân cột trụ tròn + ngón móng
      [
        [-0.72, 0.85],
        [0.72, 0.85],
        [-0.72, -0.88],
        [0.72, -0.88]
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.35, 1.55, 16), skinMat);
        leg.position.set(lx, -1.08, lz);
        leg.castShadow = true;
        torsoGroup.add(leg);

        [-0.15, 0, 0.15].forEach((nx) => {
          const nail = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), nailMat);
          nail.position.set(lx + nx, -1.78, lz + 0.3);
          torsoGroup.add(nail);
        });
      });

      // Đầu voi tròn vòm trán cao
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.56, 1.48);

      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.95, 22, 18), skinMat);
      skull.scale.set(0.96, 1.04, 0.92);
      skull.castShadow = true;
      headGroup.add(skull);

      [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        eye.position.set(side * 0.68, 0.2, 0.68);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), new THREE.MeshBasicMaterial({ color: 0x090d16 }));
        pupil.position.set(side * 0.72, 0.2, 0.75);
        headGroup.add(eye, pupil);
      });

      // Hai tai voi vát tròn mềm mại
      const leftEarPivot = new THREE.Group();
      leftEarPivot.position.set(-0.78, 0.15, 0.05);
      const earGeo = new THREE.CylinderGeometry(0.85, 0.68, 0.12, 18);
      const earInGeo = new THREE.CylinderGeometry(0.62, 0.48, 0.14, 16);

      const leftEar = new THREE.Mesh(earGeo, skinMat);
      leftEar.rotation.x = Math.PI / 2;
      leftEar.position.set(-0.62, 0, -0.05);
      const leftEarIn = new THREE.Mesh(earInGeo, earInnerMat);
      leftEarIn.rotation.x = Math.PI / 2;
      leftEarIn.position.set(-0.58, 0, -0.02);
      leftEarPivot.add(leftEar, leftEarIn);

      const rightEarPivot = new THREE.Group();
      rightEarPivot.position.set(0.78, 0.15, 0.05);
      const rightEar = new THREE.Mesh(earGeo, skinMat);
      rightEar.rotation.x = Math.PI / 2;
      rightEar.position.set(0.62, 0, -0.05);
      const rightEarIn = new THREE.Mesh(earInGeo, earInnerMat);
      rightEarIn.rotation.x = Math.PI / 2;
      rightEarIn.position.set(0.58, 0, -0.02);
      rightEarPivot.add(rightEar, rightEarIn);
      headGroup.add(leftEarPivot, rightEarPivot);

      // Ngà voi cong vút
      [-1, 1].forEach((side) => {
        const tuskPts = [
          new THREE.Vector3(side * 0.42, -0.35, 0.62),
          new THREE.Vector3(side * 0.56, -0.55, 1.32),
          new THREE.Vector3(side * 0.48, -0.05, 1.98)
        ];
        const tusk = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tuskPts), 18, 0.12, 12, false),
          tuskMat
        );
        tusk.castShadow = true;
        headGroup.add(tusk);
      });

      // Vòi voi liền mạch thuôn mượt từ gốc đến ngọn (không đứt khúc)
      const trunkPivot = new THREE.Group();
      trunkPivot.position.set(0, -0.2, 0.72);
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.52, 0.22),
        new THREE.Vector3(0, -1.18, 0.34),
        new THREE.Vector3(0, -1.58, 0.62)
      ]);
      const trunkGeo = new THREE.TubeGeometry(trunkCurve, 24, 0.26, 14, false);
      const posAttr = trunkGeo.attributes.position;
      const radialSegs = 15; // 14 + 1
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const center = trunkCurve.getPointAt(t);
        const scale = 1.0 - t * 0.62;
        for (let j = 0; j < radialSegs; j++) {
          const idx = i * radialSegs + j;
          if (idx < posAttr.count) {
            posAttr.setXYZ(
              idx,
              center.x + (posAttr.getX(idx) - center.x) * scale,
              center.y + (posAttr.getY(idx) - center.y) * scale,
              center.z + (posAttr.getZ(idx) - center.z) * scale
            );
          }
        }
      }
      trunkGeo.computeVertexNormals();
      const trunkMesh = new THREE.Mesh(trunkGeo, skinMat);
      trunkMesh.castShadow = true;
      const trunkTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), skinMat);
      trunkTip.position.set(0, -1.58, 0.62);
      trunkPivot.add(trunkMesh, trunkTip);
      headGroup.add(trunkPivot);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.1, -1.62);
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.95, 8), skinMat);
      tail.position.set(0, -0.4, -0.18);
      tail.rotation.x = 0.42;
      tailPivot.add(tail);
      torsoGroup.add(tailPivot, headGroup);

      grp.add(torsoGroup);
      grp.scale.set(1.78, 1.78, 1.78);
      grp.position.set(2.0, 3.5, -5.55);
      grp.rotation.y = -0.68;
      grp.userData = { kind: 'elephant', baseX: 2.0, baseY: 3.5, baseZ: -5.55, torsoGroup, headGroup, leftEarPivot, rightEarPivot, trunkPivot, tailPivot, coreCrystal: crest };
      return grp;
    }

    /* ---------- MÀN 3: SƯ TỬ CHÚA TỂ 3D CHI TIẾT ---------- */
    _buildLionMesh(monsterId, isEnraged) {
      const grp = new THREE.Group();
      const furHex = isEnraged ? 0xb91c1c : 0xd97706;
      const maneHex = isEnraged ? 0x7f1d1d : 0x78350f;
      const glowHex = isEnraged ? 0xff2e2e : 0xfbbf24;

      const furMat = new THREE.MeshStandardMaterial({
        map: this._textures.lionFur,
        bumpMap: this._textures.lionFur,
        bumpScale: 0.03,
        color: furHex,
        roughness: 0.52
      });
      const maneMat = new THREE.MeshStandardMaterial({
        map: this._textures.lionFur,
        color: maneHex,
        roughness: 0.72
      });
      const glowMat = new THREE.MeshStandardMaterial({
        color: glowHex,
        emissive: glowHex,
        emissiveIntensity: isEnraged ? 1.55 : 0.95
      });
      const toothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15 });

      const torsoGroup = new THREE.Group();

      // Thân sư tử dẻo dai cơ bắp (ngực nở + eo thon)
      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.88, 20, 16), furMat);
      chest.scale.set(0.92, 0.88, 1.15);
      chest.position.set(0, 0.08, 0.55);
      chest.castShadow = true;

      const waist = new THREE.Mesh(new THREE.SphereGeometry(0.72, 18, 14), furMat);
      waist.scale.set(0.85, 0.8, 1.25);
      waist.position.set(0, 0.0, -0.68);
      waist.castShadow = true;
      torsoGroup.add(chest, waist);

      // 4 Chân sư tử cơ bắp + bàn chân
      [
        [-0.56, 0.82],
        [0.56, 0.82],
        [-0.48, -1.02],
        [0.48, -1.02]
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 1.38, 14), furMat);
        leg.position.set(lx, -0.92, lz);
        leg.castShadow = true;
        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), furMat);
        paw.scale.set(1, 0.5, 1.35);
        paw.position.set(lx, -1.58, lz + 0.08);
        torsoGroup.add(leg, paw);
      });

      // Đầu & Bờm lông xù 2 tầng tự nhiên (nâu sẫm + vàng óng)
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.64, 1.35);

      const maneRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.36, 12, 22), maneMat);
      maneRing.position.z = 0.02;
      headGroup.add(maneRing);

      for (let i = 0; i < 18; i++) {
        const ang = (Math.PI * 2 * i) / 18;
        const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), i % 3 === 0 ? furMat : maneMat);
        tuft.scale.set(0.95, 1.35, 0.85);
        tuft.position.set(Math.cos(ang) * 1.02, Math.sin(ang) * 1.02, -0.02 + (i % 2) * 0.12);
        tuft.rotation.z = ang - Math.PI / 2;
        headGroup.add(tuft);
      }

      const face = new THREE.Mesh(new THREE.SphereGeometry(0.64, 20, 16), furMat);
      face.position.set(0, -0.02, 0.35);
      face.castShadow = true;
      headGroup.add(face);

      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), furMat);
      muzzle.scale.set(1.05, 0.75, 1.25);
      muzzle.position.set(0, -0.16, 0.78);
      headGroup.add(muzzle);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), maneMat);
      nose.scale.set(1.3, 0.85, 0.8);
      nose.position.set(0, -0.04, 1.18);
      headGroup.add(nose);

      [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), glowMat);
        eye.position.set(side * 0.28, 0.18, 0.84);
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), furMat);
        ear.position.set(side * 0.54, 0.56, 0.25);
        headGroup.add(eye, ear);
      });

      const jawGroup = new THREE.Group();
      jawGroup.position.set(0, -0.34, 0.42);
      const lowerJaw = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.65, 12), furMat);
      lowerJaw.rotation.x = Math.PI / 2;
      lowerJaw.scale.set(1, 1, 0.55);
      lowerJaw.position.set(0, -0.05, 0.3);
      jawGroup.add(lowerJaw);

      [-0.18, 0.18].forEach((tx) => {
        const fangUp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 6), toothMat);
        fangUp.position.set(tx, -0.34, 0.98);
        fangUp.rotation.x = Math.PI;
        headGroup.add(fangUp);
      });
      headGroup.add(jawGroup);
      torsoGroup.add(headGroup);

      // Đuôi dài có chùm lông phát sáng
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.12, -1.4);
      const tailPts = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.48, -0.75),
        new THREE.Vector3(0, 0.98, -1.25)
      ];
      const tailCurve = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tailPts), 16, 0.065, 10, false),
        furMat
      );
      const tailTuft = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), glowMat);
      tailTuft.position.set(0, 0.98, -1.25);
      tailPivot.add(tailCurve, tailTuft);
      torsoGroup.add(tailPivot);

      const aura = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.06, 12, 48), glowMat);
      aura.rotation.x = Math.PI / 2;
      aura.position.y = -1.68;
      torsoGroup.add(aura);

      grp.add(torsoGroup);
      grp.scale.set(1.72, 1.72, 1.72);
      grp.position.set(1.95, 3.4, -5.5);
      grp.rotation.y = -0.68;
      grp.userData = { kind: 'lion', baseX: 1.95, baseY: 3.4, baseZ: -5.5, torsoGroup, headGroup, jawGroup, tailPivot };
      return grp;
    }

    /* ==================== BÀN CHIẾU HOLOGRAM TÁCH NỀN CHO THÍ NGHIỆM 3D ==================== */
    _createTextPillSprite(text, colorHex, pos, scale = 0.72) {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 96;
      const ctx = c.getContext('2d');
      const hexStr = '#' + colorHex.toString(16).padStart(6, '0');
      ctx.fillStyle = 'rgba(4, 9, 20, 0.92)';
      ctx.strokeStyle = hexStr;
      ctx.lineWidth = 3.5;
      const rx = 14, ry = 14, rw = 292, rh = 68, rad = 18;
      ctx.beginPath();
      ctx.moveTo(rx + rad, ry);
      ctx.lineTo(rx + rw - rad, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
      ctx.lineTo(rx + rw, ry + rh - rad);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
      ctx.lineTo(rx + rad, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
      ctx.lineTo(rx, ry + rad);
      ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 36px "JetBrains Mono", "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 160, 49);

      const tex = new THREE.CanvasTexture(c);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sp.position.copy(pos);
      sp.scale.set(2.15 * scale, 0.65 * scale, 1);
      sp.renderOrder = 15;
      return sp;
    }

    _createDashedRuler(x1, x2, y, z, labelText, colorHex = 0x38bdf8) {
      const grp = new THREE.Group();
      const pts = [new THREE.Vector3(x1, y, z), new THREE.Vector3(x2, y, z)];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineDashedMaterial({
        color: colorHex,
        dashSize: 0.22,
        gapSize: 0.14,
        transparent: true,
        opacity: 0.9
      });
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      grp.add(line);

      // 2 vạch chặn đứng ở hai đầu đoạn đo r
      [x1, x2].forEach((tx) => {
        const tick = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, 0.24, 0.04),
          new THREE.MeshBasicMaterial({ color: colorHex })
        );
        tick.position.set(tx, y, z);
        grp.add(tick);
      });

      grp.add(this._createTextPillSprite(labelText, colorHex, new THREE.Vector3((x1 + x2) / 2, y - 0.34, z + 0.08), 0.68));
      return grp;
    }

    _addHologramLabStage(themeHex = 0x00e5ff) {
      const holoW = 9.8;
      const holoH = 3.45;
      const holoY = 1.48;
      const holoZ = -0.35;

      // Tấm nền Hologram xanh đen đậm bán trong suốt tách hoàn toàn thí nghiệm khỏi nền đá sáng/tối
      const bgPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(holoW, holoH),
        new THREE.MeshBasicMaterial({
          color: 0x060c1a,
          transparent: true,
          opacity: 0.80,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      bgPlane.position.set(0, holoY, holoZ);
      bgPlane.renderOrder = 1;
      this.simGroup.add(bgPlane);

      // Viền phát sáng mảnh màu cyan / theo màn quanh bàn thí nghiệm Hologram
      const borderPts = [
        new THREE.Vector3(-holoW / 2, holoY - holoH / 2, holoZ + 0.02),
        new THREE.Vector3(holoW / 2, holoY - holoH / 2, holoZ + 0.02),
        new THREE.Vector3(holoW / 2, holoY + holoH / 2, holoZ + 0.02),
        new THREE.Vector3(-holoW / 2, holoY + holoH / 2, holoZ + 0.02),
        new THREE.Vector3(-holoW / 2, holoY - holoH / 2, holoZ + 0.02)
      ];
      const border = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(borderPts),
        new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.55 })
      );
      this.simGroup.add(border);

      // Lưới tọa độ Hologram mảnh bên trong
      const gridPts = [];
      for (let gx = -4; gx <= 4; gx++) {
        gridPts.push(new THREE.Vector3(gx, holoY - holoH / 2 + 0.08, holoZ + 0.01), new THREE.Vector3(gx, holoY + holoH / 2 - 0.08, holoZ + 0.01));
      }
      for (let gy = 0; gy <= 3; gy++) {
        const yPos = holoY - holoH / 2 + 0.4 + gy * 0.85;
        gridPts.push(new THREE.Vector3(-holoW / 2 + 0.1, yPos, holoZ + 0.01), new THREE.Vector3(holoW / 2 - 0.1, yPos, holoZ + 0.01));
      }
      const gridLines = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(gridPts),
        new THREE.LineBasicMaterial({ color: themeHex, transparent: true, opacity: 0.18 })
      );
      this.simGroup.add(gridLines);
    }

    /* ==================== DỰNG CẢNH MÔ PHỎNG 3D ==================== */
    updateExperimentScene(monsterId, simParams, isEnraged) {
      this.isEnraged = !!isEnraged;
      this._clearGroup(this.simGroup);

      const enemyKey = `${monsterId}_${this.isEnraged ? '1' : '0'}`;
      if (this.currentEnemyKey !== enemyKey) {
        this.currentEnemyKey = enemyKey;
        this.enemyDefeated = false;
        this.enemyDefeatTimer = 0;
        this.heroVictoryRide = false;
        this.heroVictoryProgress = 0;
        this.simView = { rotY: 0, rotX: 0, zoom: 0.74 };
        this._clearGroup(this.enemyRootGroup);
        this.enemyGroup = this._buildEnemyMesh(monsterId, this.isEnraged);
        this.enemyRootGroup.add(this.enemyGroup);
        this.renderer.shadowMap.needsUpdate = true;
      }

      const themeHex = (monsterId === 'superposition_knight' || monsterId === 'trajectory_gunner')
        ? 0xf59e0b
        : monsterId === 'sophos_capacitor'
          ? 0xa855f7
          : 0x38bdf8;
      this.arenaLight.color.setHex(this.isEnraged ? 0xef4444 : themeHex);
      if (this.chargeGlowLight) this.chargeGlowLight.color.setHex(this.isEnraged ? 0xef4444 : themeHex);
      if (this.rimLight) this.rimLight.color.setHex(this.isEnraged ? 0xf43f5e : themeHex);
      if (this.pedRim) this.pedRim.material.color.setHex(this.isEnraged ? 0xf43f5e : themeHex);

      this._addHologramLabStage(themeHex);

      if (monsterId === 'coulomb_mirror') this._buildCoulombScene3D(simParams);
      else if (monsterId === 'field_phantom') this._buildFieldPhantomScene3D(simParams);
      else if (monsterId === 'superposition_knight') this._buildSuperpositionScene3D(simParams);
      else if (monsterId === 'trajectory_gunner') this._buildTrajectoryScene3D(simParams);
      else if (monsterId === 'sophos_capacitor') this._buildCapacitorBossScene3D(simParams);
    }

    _addInsulatorStand(x, topY, z) {
      const h = Math.max(0.2, topY - 0.2);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, h, 10), this._mats.standRod);
      rod.position.set(x, 0.2 + h / 2, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 14), this._mats.standBase);
      base.position.set(x, 0.24, z);
      this.simGroup.add(rod, base);
    }

    _addWirePath(points, mat) {
      const curve = new THREE.CatmullRomCurve3(points);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.036, 7, false), mat);
      this.simGroup.add(wire);
    }

    _buildCoulombScene3D(p) {
      // Bể kính trong suốt (kiểu bể cá) luôn bao quanh 2 điện tích với khung kim loại & vòi bơm nước
      const tankW = 7.6;
      const tankMaxH = 2.35;
      const tankD = 3.2;
      const tankY = 0.21 + tankMaxH / 2;
      const tankZ = 0.4;

      const glassBox = new THREE.Mesh(
        new THREE.BoxGeometry(tankW, tankMaxH, tankD),
        new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.08,
          roughness: 0.1,
          metalness: 0.1,
          depthWrite: false
        })
      );
      glassBox.position.set(0, tankY, tankZ);
      const glassEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(tankW, tankMaxH, tankD)),
        new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 })
      );
      glassEdges.position.copy(glassBox.position);
      this.simGroup.add(glassBox, glassEdges);

      // 4 trụ góc & viền đáy bể kính
      const frameMat = this._mats.standBase;
      [
        [-tankW / 2, tankZ - tankD / 2],
        [tankW / 2, tankZ - tankD / 2],
        [-tankW / 2, tankZ + tankD / 2],
        [tankW / 2, tankZ + tankD / 2]
      ].forEach(([cx, cz]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, tankMaxH, 0.08), frameMat);
        post.position.set(cx, tankY, cz);
        this.simGroup.add(post);
      });

      // Vòi bơm nước cất gắn ở mép trên bên phải bể
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 10), this._mats.standRod);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(tankW / 2 + 0.15, 0.21 + tankMaxH - 0.15, tankZ);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.25, 10), this._mats.standRod);
      nozzle.position.set(tankW / 2 - 0.2, 0.21 + tankMaxH - 0.25, tankZ);
      this.simGroup.add(pipe, nozzle);

      if (p.epsilon > 1) {
        const liqLvl = typeof p._liquidLevel === 'number' ? p._liquidLevel : 1;
        if (liqLvl > 0.01) {
          const waterH = Math.max(0.06, (tankMaxH - 0.18) * liqLvl);
          const water = new THREE.Mesh(
            new THREE.BoxGeometry(tankW - 0.12, waterH, tankD - 0.12),
            new THREE.MeshStandardMaterial({
              color: 0x0ea5e9,
              emissive: 0x0284c7,
              emissiveIntensity: 0.28,
              transparent: true,
              opacity: 0.5,
              roughness: 0.1,
              depthWrite: false
            })
          );
          water.position.set(0, 0.22 + waterH / 2, tankZ);
          water.renderOrder = 4;
          this.simGroup.add(water);

          const surface = new THREE.Mesh(
            new THREE.PlaneGeometry(tankW - 0.14, tankD - 0.14),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.62, side: THREE.DoubleSide })
          );
          surface.rotation.x = -Math.PI / 2;
          surface.position.set(0, 0.22 + waterH, tankZ);
          surface.renderOrder = 4;
          this.simGroup.add(surface);

          if (liqLvl < 0.96) {
            const streamH = Math.max(0.15, tankMaxH - 0.25 - waterH);
            const stream = new THREE.Mesh(
              new THREE.CylinderGeometry(0.05, 0.05, streamH, 8),
              new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 })
            );
            stream.position.set(tankW / 2 - 0.2, 0.22 + waterH + streamH / 2, tankZ);
            this.simGroup.add(stream);
          }
        }
      }

      const halfDist = p.r * 0.72;
      const pos1 = new THREE.Vector3(-halfDist, 1.25, 0.4);
      const pos2 = new THREE.Vector3(halfDist, 1.25, 0.4);

      const s1 = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 26, 26),
        new THREE.MeshStandardMaterial({ color: 0xe5483b, emissive: 0x991b1b, emissiveIntensity: 0.65 })
      );
      s1.position.copy(pos1);
      s1.castShadow = true;

      const s2 = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 26, 26),
        new THREE.MeshStandardMaterial({ color: 0x2b7fff, emissive: 0x1e3a8a, emissiveIntensity: 0.65 })
      );
      s2.position.copy(pos2);
      s2.castShadow = true;
      this.simGroup.add(s1, s2);
      this.simGroup.add(this._createPolaritySign(1, pos1.x, pos1.y, pos1.z + 0.48, 0));
      this.simGroup.add(this._createPolaritySign(-1, pos2.x, pos2.y, pos2.z + 0.64, 0));

      const fRatio = 4 / (p.epsilon * p.r * p.r);
      const sqrtRatio = Math.sqrt(Math.max(0.002, fRatio));
      // Thang căn bậc hai + độ dày & phát sáng co giãn theo fRatio giúp phân biệt rõ ε = 81 (nước cất) với r = 4 m
      const forceLen = Math.min(2.35, Math.max(0.22, sqrtRatio * 1.72));
      const arrowStyle = {
        radiusScale: Math.min(1.12, Math.max(0.46, 0.36 + sqrtRatio * 0.64)),
        glow: Math.min(1.05, Math.max(0.32, 0.22 + sqrtRatio * 0.72))
      };
      const f1Origin = new THREE.Vector3(pos1.x + 0.42, pos1.y + 0.13, pos1.z);
      const f2Origin = new THREE.Vector3(pos2.x - 0.58, pos2.y - 0.13, pos2.z);
      this.simGroup.add(this._createArrow3D(f1Origin, new THREE.Vector3(1, 0, 0), forceLen, 0xffd600, arrowStyle));
      this.simGroup.add(this._createArrow3D(f2Origin, new THREE.Vector3(-1, 0, 0), forceLen, 0x00e5ff, arrowStyle));

      // Thước đo nét đứt thể hiện khoảng cách r giữa q₁ và q₂
      const rTxt = `r = ${Number(p.r).toFixed(1).replace('.', ',')} m`;
      this.simGroup.add(this._createDashedRuler(pos1.x, pos2.x, 0.48, pos1.z + 0.08, rTxt, 0x38bdf8));

      // Nhãn điện tích q₁, q₂ và hai vectơ lực trực đối F⃗₂₁, F⃗₁₂
      this.simGroup.add(this._createLabelSprite('q', '1', 0xfca5a5, false, new THREE.Vector3(pos1.x, pos1.y + 0.82, pos1.z), 0.78));
      this.simGroup.add(this._createLabelSprite('q', '2', 0x93c5fd, false, new THREE.Vector3(pos2.x, pos2.y + 0.96, pos2.z), 0.78));
      this.simGroup.add(this._createLabelSprite('F', '21', 0xffd600, true, new THREE.Vector3(f1Origin.x + Math.max(0.38, forceLen * 0.55), f1Origin.y + 0.42, f1Origin.z + 0.12), 0.86));
      this.simGroup.add(this._createLabelSprite('F', '12', 0x00e5ff, true, new THREE.Vector3(f2Origin.x - Math.max(0.38, forceLen * 0.55), f2Origin.y - 0.46, f2Origin.z + 0.12), 0.86));
    }

    _buildFieldPhantomScene3D(p) {
      const srcPos = new THREE.Vector3(-2.6, 1.45, 0.4);
      const src = new THREE.Mesh(
        new THREE.SphereGeometry(0.58, 26, 26),
        new THREE.MeshStandardMaterial({ color: 0xe5483b, emissive: 0xb91c1c, emissiveIntensity: 0.72 })
      );
      src.position.copy(srcPos);
      this.simGroup.add(src);
      this.simGroup.add(this._createPolaritySign(1, srcPos.x, srcPos.y, srcPos.z + 0.60, 0));

      // Các vòng tròn đồng tâm Hologram đánh dấu mốc khoảng cách 1r₀, 2r₀, 3r₀ quanh điện tích Q
      [1, 2, 3].forEach((stepR) => {
        const rad = stepR * 1.65;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(rad - 0.025, rad + 0.025, 48),
          new THREE.MeshBasicMaterial({
            color: 0x00e5ff,
            transparent: true,
            opacity: stepR === Math.round(p.r) ? 0.52 : 0.22,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        ring.position.set(srcPos.x, srcPos.y, srcPos.z - 0.35);
        this.simGroup.add(ring);
        // Nhãn mốc khoảng cách 1r₀, 2r₀, 3r₀ ngay trên trục ngang
        this.simGroup.add(this._createTextPillSprite(`${stepR}r₀`, 0x38bdf8, new THREE.Vector3(srcPos.x + rad, srcPos.y + 1.18, srcPos.z - 0.1), 0.42));
      });

      // 8 đường sức điện trường vàng sáng rực nổi bật trên nền Hologram tối
      const rayMat = new THREE.MeshBasicMaterial({ color: 0xffd600, transparent: true, opacity: 0.90 });
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI * 2 * i) / 8;
        const dx = Math.cos(ang), dy = Math.sin(ang);
        const rayGrp = new THREE.Group();
        const rLen = 1.32;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, rLen, 8), rayMat);
        shaft.position.y = 0.62 + rLen / 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.23, 10), rayMat);
        tip.position.y = 0.62 + rLen + 0.08;
        rayGrp.add(shaft, tip);
        rayGrp.position.copy(srcPos);
        rayGrp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, 0).normalize());
        this.simGroup.add(rayGrp);
      }

      const probePos = new THREE.Vector3(-2.6 + p.r * 1.65, 1.45, 0.4);
      // Đường nét đứt đo khoảng cách r nối tâm Q và q kèm nhãn số trực tiếp
      const rTxt = `r = ${Number(p.r).toFixed(1).replace('.', ',')} r₀`;
      this.simGroup.add(this._createDashedRuler(srcPos.x, probePos.x, 0.56, srcPos.z + 0.10, rTxt, 0x38bdf8));

      const eLen = Math.min(2.6, Math.max(1.05, 5.2 / (p.r * p.r)));
      if (p.qProbe !== 0) {
        const probeColor = p.qProbe > 0 ? 0xe5483b : 0x2b7fff;
        const probe = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 22, 22),
          new THREE.MeshStandardMaterial({ color: probeColor, emissive: probeColor, emissiveIntensity: 0.65 })
        );
        probe.position.copy(probePos);
        this.simGroup.add(probe);
        this.simGroup.add(this._createPolaritySign(p.qProbe > 0 ? 1 : -1, probePos.x, probePos.y, probePos.z + 0.34, 0, 0.72));

        const fDir = p.qProbe > 0 ? 1 : -1;
        const fLen = eLen * 0.92;
        this.simGroup.add(this._createArrow3D(probePos.clone().add(new THREE.Vector3(0.26, 0.16, 0.08)), new THREE.Vector3(1, 0, 0), eLen, 0xffd600));
        this.simGroup.add(this._createArrow3D(probePos.clone().add(new THREE.Vector3(fDir * 0.26, -0.16, 0.08)), new THREE.Vector3(fDir, 0, 0), fLen, 0x00e5ff));
        this.simGroup.add(this._createLabelSprite('q', '', 0x93c5fd, false, new THREE.Vector3(probePos.x, probePos.y - 0.68, probePos.z + 0.12), 0.74));
        this.simGroup.add(this._createLabelSprite('E', '', 0xffd600, true, new THREE.Vector3(probePos.x + 0.32 + eLen * 0.65, probePos.y + 0.62, probePos.z + 0.18), 0.84));
        this.simGroup.add(this._createLabelSprite('F', '', 0x00e5ff, true, new THREE.Vector3(probePos.x + fDir * (0.32 + fLen * 0.65), probePos.y - 0.56, probePos.z + 0.18), 0.84));
      } else {
        const marker = new THREE.Mesh(
          new THREE.RingGeometry(0.24, 0.35, 24),
          new THREE.MeshBasicMaterial({ color: 0xffd600, side: THREE.DoubleSide })
        );
        marker.position.copy(probePos);
        this.simGroup.add(marker);
        this.simGroup.add(this._createArrow3D(probePos.clone().add(new THREE.Vector3(0.16, 0, 0.08)), new THREE.Vector3(1, 0, 0), eLen, 0xffd600));
        this.simGroup.add(this._createLabelSprite('M', '', 0xffd600, false, new THREE.Vector3(probePos.x, probePos.y - 0.66, probePos.z + 0.12), 0.74));
        this.simGroup.add(this._createLabelSprite('E', '', 0xffd600, true, new THREE.Vector3(probePos.x + 0.25 + eLen * 0.65, probePos.y + 0.54, probePos.z + 0.18), 0.84));
      }
      this.simGroup.add(this._createLabelSprite('Q', '', 0xfca5a5, false, new THREE.Vector3(srcPos.x, srcPos.y + 0.96, srcPos.z), 0.82));
    }

    _buildSuperpositionScene3D(p) {
      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 9.6, 12),
        new THREE.MeshStandardMaterial({ color: 0x64748b })
      );
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 1.1, 0.5);
      this.simGroup.add(rail);

      const pos1 = new THREE.Vector3(-2.4, 1.1, 0.5);
      const pos2 = new THREE.Vector3(2.4, 1.1, 0.5);
      const q1Mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xe5483b, emissive: 0x991b1b, emissiveIntensity: 0.65 })
      );
      q1Mesh.position.copy(pos1);

      const q2Mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0x2b7fff, emissive: 0x1e3a8a, emissiveIntensity: 0.65 })
      );
      q2Mesh.position.copy(pos2);
      this.simGroup.add(q1Mesh, q2Mesh);
      this.simGroup.add(this._createPolaritySign(1, pos1.x, pos1.y, pos1.z + 0.48, 0));
      this.simGroup.add(this._createPolaritySign(-1, pos2.x, pos2.y, pos2.z + 0.48, 0));

      const safeCm = Math.abs(Math.abs(p.probeX) - 4) < 0.3 ? (p.probeX >= 0 ? 4.5 : -4.5) : p.probeX;
      const mx = Math.max(-4.2, Math.min(4.2, safeCm * 0.6));
      const mPos = new THREE.Vector3(mx, 1.1, 0.5);
      const probe = new THREE.Mesh(
        new THREE.SphereGeometry(0.30, 18, 18),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.8 })
      );
      probe.position.copy(mPos);
      this.simGroup.add(probe);

      const r1Cm = Math.max(1.0, Math.abs(safeCm - -4));
      const r2Cm = Math.max(1.0, Math.abs(safeCm - 4));
      const len1 = Math.min(2.55, Math.max(0.88, (1 / (r1Cm * r1Cm)) * 20));
      const len2 = Math.min(2.55, Math.max(0.88, (1 / (r2Cm * r2Cm)) * 20));

      const g1 = typeof p._e1Grow === 'number' ? p._e1Grow : 1;
      const g2 = typeof p._e2Grow === 'number' ? p._e2Grow : 1;
      const d1 = Math.sign(mx - pos1.x) || 1;
      const d2 = -Math.sign(mx - pos2.x) || 1;
      if (g1 > 0.05) {
        const l1 = len1 * g1;
        this.simGroup.add(this._createArrow3D(mPos.clone().add(new THREE.Vector3(d1 * 0.22, 0.16, 0.08)), new THREE.Vector3(d1, 0, 0), l1, 0xff2d46));
        this.simGroup.add(this._createLabelSprite('E', '1', 0xff6b81, true, new THREE.Vector3(mPos.x + d1 * (0.28 + l1 * 0.55), mPos.y + 0.54, mPos.z + 0.16), 0.78));
      }
      if (g2 > 0.05) {
        const l2 = len2 * g2;
        this.simGroup.add(this._createArrow3D(mPos.clone().add(new THREE.Vector3(d2 * 0.22, -0.16, 0.08)), new THREE.Vector3(d2, 0, 0), l2, 0x00d4ff));
        this.simGroup.add(this._createLabelSprite('E', '2', 0x38bdf8, true, new THREE.Vector3(mPos.x + d2 * (0.28 + l2 * 0.55), mPos.y - 0.54, mPos.z + 0.16), 0.78));
      }

      // Biểu diễn vectơ tổng hợp E⃗ = E⃗₁ + E⃗₂ màu vàng kim nổi bật đặt ngay tại M
      if (g1 > 0.5 && g2 > 0.5) {
        const netSigned = d1 * len1 + d2 * len2;
        if (Math.abs(netSigned) > 0.08) {
          const netDir = Math.sign(netSigned);
          const netLen = Math.min(3.15, Math.max(0.65, Math.abs(netSigned)));
          this.simGroup.add(this._createArrow3D(mPos.clone().add(new THREE.Vector3(netDir * 0.22, 0.0, 0.24)), new THREE.Vector3(netDir, 0, 0), netLen, 0xfacc15));
          this.simGroup.add(this._createLabelSprite('E', '', 0xfde047, true, new THREE.Vector3(mPos.x + netDir * (0.35 + netLen), mPos.y + 0.06, mPos.z + 0.34), 0.85));
        }
      }

      // Nhãn đánh số 2 điện tích nguồn q₁, q₂ và điểm đầu dò M
      this.simGroup.add(this._createLabelSprite('q', '1', 0xfca5a5, false, new THREE.Vector3(pos1.x, pos1.y + 0.82, pos1.z), 0.78));
      this.simGroup.add(this._createLabelSprite('q', '2', 0x93c5fd, false, new THREE.Vector3(pos2.x, pos2.y + 0.82, pos2.z), 0.78));
      this.simGroup.add(this._createLabelSprite('M', '', 0xfde047, false, new THREE.Vector3(mPos.x, mPos.y - 0.62, mPos.z + 0.12), 0.72));
    }

    _buildTrajectoryScene3D(p) {
      const plateGeo = new THREE.BoxGeometry(5.2, 0.16, 2.4);
      const topSign = p.topSign || 1;
      const topMat = new THREE.MeshStandardMaterial({ color: topSign > 0 ? 0x991b1b : 0x1e3a8a, emissive: topSign > 0 ? 0x7f1d1d : 0x1e3a8a, emissiveIntensity: 0.45 });
      const botMat = new THREE.MeshStandardMaterial({ color: topSign > 0 ? 0x1e3a8a : 0x991b1b, emissive: topSign > 0 ? 0x1e3a8a : 0x7f1d1d, emissiveIntensity: 0.45 });

      const topPlate = new THREE.Mesh(plateGeo, topMat);
      topPlate.position.set(0, 2.35, 0.5);
      const botPlate = new THREE.Mesh(plateGeo, botMat);
      botPlate.position.set(0, 0.55, 0.5);
      this.simGroup.add(topPlate, botPlate);

      // Gắn ký hiệu + / - trực tiếp lên mép trước 2 bản tụ phẳng
      [-1.6, 0, 1.6].forEach((sx) => {
        this.simGroup.add(this._createPolaritySign(topSign, sx, 2.35, 1.73, 0));
        this.simGroup.add(this._createPolaritySign(-topSign, sx, 0.55, 1.73, 0));
      });

      const eDirY = topSign > 0 ? -1 : 1;
      const eStartY = topSign > 0 ? 2.15 : 0.75;
      [-1.4, 0, 1.4].forEach((ex) => {
        this.simGroup.add(this._createArrow3D(new THREE.Vector3(ex, eStartY, 0.5), new THREE.Vector3(0, eDirY, 0), 1.35, 0xf59e0b));
      });

      // Trụ đỡ cách điện và nguồn điện nối dây vào hai bản lái tia
      this._addInsulatorStand(2.2, 2.35, -0.45);
      this._addInsulatorStand(-2.2, 0.55, -0.45);
      const psu = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.75), this._mats.psuBody);
      psu.position.set(-3.2, 0.41, 2.25);
      const tPos = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), this._mats.termPos);
      tPos.position.set(-3.45, 0.66, 2.25);
      const tNeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), this._mats.termNeg);
      tNeg.position.set(-2.95, 0.66, 2.25);
      this.simGroup.add(psu, tPos, tNeg);
      const topWireMat = topSign > 0 ? this._mats.wireRed : this._mats.wireBlue;
      const botWireMat = topSign > 0 ? this._mats.wireBlue : this._mats.wireRed;
      this._addWirePath([
        new THREE.Vector3(topSign > 0 ? -3.45 : -2.95, 0.7, 2.25),
        new THREE.Vector3(-2.8, 1.4, 1.9),
        new THREE.Vector3(-2.2, 2.35, 1.5)
      ], topWireMat);
      this._addWirePath([
        new THREE.Vector3(topSign > 0 ? -2.95 : -3.45, 0.7, 2.25),
        new THREE.Vector3(-2.6, 0.45, 1.85),
        new THREE.Vector3(-2.2, 0.55, 1.5)
      ], botWireMat);

      const gun = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 1.1, 16),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 })
      );
      gun.rotation.z = Math.PI / 2;
      gun.position.set(-3.6, 1.45, 0.5);
      this.simGroup.add(gun);

      const targetRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.07, 12, 28),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.85 })
      );
      targetRing.rotation.y = Math.PI / 2;
      targetRing.position.set(3.8, 2.05, 0.5);
      this.simGroup.add(targetRing);

      const prog = typeof p._beamProgress === 'number' ? p._beamProgress : 1;
      const deflectY = (p.U / 200) * (topSign > 0 ? 0.41 : -0.41);
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const t = (i / 28) * prog;
        const x = -2.6 + t * 6.4;
        const tPlate = Math.min(1, (x + 2.6) / 5.2);
        const y = x <= 2.6 ? 1.45 + deflectY * tPlate * tPlate : 1.45 + deflectY + 2 * (deflectY / 5.2) * (x - 2.6);
        if (x <= 2.6 && (y >= 2.24 || y <= 0.66)) {
          pts.push(new THREE.Vector3(x, Math.max(0.66, Math.min(2.24, y)), 0.5));
          break;
        }
        pts.push(new THREE.Vector3(x, y, 0.5));
      }

      if (pts.length >= 2 && prog > 0.03) {
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.055, 8, false),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 })
        );
        this.simGroup.add(tube);

        const electron = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        electron.position.copy(pts[pts.length - 1]);
        this.simGroup.add(electron);
      }
    }

    _buildCapacitorBossScene3D(p) {
      const gap = 1.2 + (p.dScale || 1) * 1.1;
      const leftPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 2.4, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x7f1d1d, emissiveIntensity: 0.5 })
      );
      leftPlate.position.set(-gap / 2, 1.35, 0.6);

      const rightPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 2.4, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x1e3a8a, emissive: 0x1e3a8a, emissiveIntensity: 0.5 })
      );
      rightPlate.position.set(gap / 2, 1.35, 0.6);
      this.simGroup.add(leftPlate, rightPlate);

      // Gắn dấu + (bản trái) và - (bản phải) trực tiếp lên mặt trước 2 bản tụ
      [0.8, 1.9].forEach((sy) => {
        this.simGroup.add(this._createPolaritySign(1, -gap / 2, sy, 1.83, 0));
        this.simGroup.add(this._createPolaritySign(-1, gap / 2, sy, 1.83, 0));
      });

      if (p.epsilon > 1) {
        const dropT = typeof p._dielDrop === 'number' ? p._dielDrop : 1;
        const diel = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 2.15, 2.15),
          new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.36 })
        );
        diel.position.set(0, THREE.MathUtils.lerp(3.9, 1.35, dropT), 0.6);
        this.simGroup.add(diel);
      }

      [-0.6, 0.6].forEach((ey) => {
        this.simGroup.add(
          this._createArrow3D(new THREE.Vector3(-gap / 2 + 0.25, 1.35 + ey, 0.6), new THREE.Vector3(1, 0, 0), gap - 0.5, 0xf59e0b)
        );
      });

      // Giá đỡ cách điện, khóa K, nguồn điện DC & dây dẫn nối kín vào hai bản tụ
      this._addInsulatorStand(-gap / 2, 0.35, 0.6);
      this._addInsulatorStand(gap / 2, 0.35, 0.6);

      const wireMat = p.kClosed ? this._mats.wireOn : this._mats.wireOff;
      const kColor = p.kClosed ? 0x10b981 : 0xf59e0b;
      const switchBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.2, 0.65), this._mats.psuBody);
      switchBase.position.set(0, 0.3, 2.35);
      const lever = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.1, 0.14),
        new THREE.MeshStandardMaterial({ color: kColor, emissive: kColor, emissiveIntensity: 0.7 })
      );
      lever.position.set(0, p.kClosed ? 0.45 : 0.74, 2.35);
      lever.rotation.z = p.kClosed ? 0 : 0.62;
      this.simGroup.add(switchBase, lever);

      // Nguồn điện 1 chiều DC ở phía trước mạch
      const psu = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.44, 0.75), this._mats.psuBody);
      psu.position.set(0, 0.42, 3.45);
      const pPost = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 10), this._mats.termPos);
      pPost.position.set(-0.42, 0.68, 3.45);
      const nPost = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 10), this._mats.termNeg);
      nPost.position.set(0.42, 0.68, 3.45);
      this.simGroup.add(psu, pPost, nPost);

      // Dây dẫn từ Bản trái (+) -> Khóa K -> Cực (+) Nguồn -> Cực (−) Nguồn -> Bản phải (−)
      this._addWirePath([
        new THREE.Vector3(-gap / 2, 0.42, 1.72),
        new THREE.Vector3(-gap / 2, 0.32, 2.15),
        new THREE.Vector3(-0.45, 0.38, 2.35)
      ], wireMat);
      this._addWirePath([
        new THREE.Vector3(0.45, 0.38, 2.35),
        new THREE.Vector3(0.15, 0.36, 2.95),
        new THREE.Vector3(-0.42, 0.72, 3.45)
      ], wireMat);
      this._addWirePath([
        new THREE.Vector3(0.42, 0.72, 3.45),
        new THREE.Vector3(gap / 2 + 0.15, 0.34, 2.85),
        new THREE.Vector3(gap / 2, 0.42, 1.72)
      ], wireMat);
    }

    animateWaterFill(simParams, isEnraged, onComplete) {
      const duration = 1550;
      const startTime = performance.now();
      const step = (now) => {
        const rawT = Math.min(1, (now - startTime) / duration);
        simParams._liquidLevel = rawT;
        this.updateExperimentScene('coulomb_mirror', simParams, isEnraged);
        if (rawT < 1) {
          requestAnimationFrame(step);
        } else {
          simParams._liquidLevel = 1;
          this.updateExperimentScene('coulomb_mirror', simParams, isEnraged);
          if (onComplete) onComplete();
        }
      };
      requestAnimationFrame(step);
    }

    /* ==================== HOẠT ẢNH THỰC NGHIỆM TỪNG BƯỚC (2.4 GIÂY) ==================== */
    runStepAnimation(monsterId, fromParams, toParams, isEnraged, onTick, onComplete) {
      const duration = 2400;
      const startTime = performance.now();
      const arcHex = (monsterId === 'superposition_knight' || monsterId === 'trajectory_gunner')
        ? 0xf59e0b
        : monsterId === 'sophos_capacitor'
          ? 0xc084fc
          : 0x38bdf8;
      this.spawnSimArc(arcHex);

      const step = (now) => {
        const rawT = Math.min(1, (now - startTime) / duration);
        const t = rawT * rawT * (3 - 2 * rawT);
        const cur = { ...toParams };

        if (monsterId === 'coulomb_mirror') {
          cur.r = THREE.MathUtils.lerp(fromParams.r ?? toParams.r, toParams.r, t);
          cur.epsilon = THREE.MathUtils.lerp(fromParams.epsilon ?? toParams.epsilon, toParams.epsilon, t);
          cur._liquidLevel = toParams.epsilon > 1 ? (typeof toParams._liquidLevel === 'number' ? toParams._liquidLevel : 1) : 0;
        } else if (monsterId === 'field_phantom') {
          cur.r = THREE.MathUtils.lerp(fromParams.r ?? toParams.r, toParams.r, t);
          cur.qProbe = rawT < 0.55 ? (fromParams.qProbe ?? 2) : toParams.qProbe;
        } else if (monsterId === 'superposition_knight') {
          const moveT = Math.min(1, rawT / 0.45);
          const smoothMove = moveT * moveT * (3 - 2 * moveT);
          cur.probeX = THREE.MathUtils.lerp(fromParams.probeX ?? -2, toParams.probeX, smoothMove);
          cur._e1Grow = rawT < 0.42 ? 0.01 : Math.min(1, (rawT - 0.42) / 0.28);
          cur._e2Grow = rawT < 0.7 ? 0.01 : Math.min(1, (rawT - 0.7) / 0.28);
        } else if (monsterId === 'trajectory_gunner') {
          cur._beamProgress = Math.max(0.03, t);
        } else if (monsterId === 'sophos_capacitor') {
          cur.dScale = THREE.MathUtils.lerp(fromParams.dScale ?? toParams.dScale, toParams.dScale, t);
          cur.epsilon = rawT < 0.25 ? (fromParams.epsilon ?? 1) : toParams.epsilon;
          cur._dielDrop = toParams.epsilon > 1 ? Math.min(1, Math.max(0, (rawT - 0.25) / 0.65)) : 0;
        }

        this.updateExperimentScene(monsterId, cur, isEnraged);
        if (onTick) onTick(cur, rawT);

        if (rawT < 1) {
          requestAnimationFrame(step);
        } else {
          this.updateExperimentScene(monsterId, toParams, isEnraged);
          if (onComplete) onComplete();
        }
      };

      requestAnimationFrame(step);
    }

    setPerformanceMode(isMobile) {
      this.isMobilePerf = !!isMobile;
    }

    _stageColors(stage) {
      if (stage === 2) return { core: 0xffffff, primary: 0xfacc15, secondary: 0x38bdf8 };
      if (stage === 3) return { core: 0xffffff, primary: 0xa855f7, secondary: 0xfde047 };
      return { core: 0xffffff, primary: 0x00e5ff, secondary: 0xff4500 };
    }

    /* ==================== HIỆU ỨNG CHIẾN ĐẤU 3D GẮN VỚI 4 LỚP KỸ NĂNG & 5 CHIÊU VẬT LÝ ==================== */
    spawnAttackBeam(isHitEnemy, opts = {}) {
      if (isHitEnemy) {
        this.heroSkillType = opts.skillType || 'normal';
        this.heroStageTheme = opts.stage || 1;
        const sp = opts.simParams || {};
        // Ánh xạ skillType -> kiểu chuyển động chiến mã phù hợp
        if (this.heroSkillType === 'armor_break') {
          this.heroAttackStyle = 4; // Bá Vương Trảm × Trọng Lực: giáng đòn diện rộng + Thái Dương Hạ San
        } else if (this.heroSkillType === 'evade_counter') {
          this.heroAttackStyle = 2; // Ảnh Trảo Tốc Biến: Dịch chuyển tức thời phản đòn
        } else if (this.heroSkillType === 'ultimate') {
          this.heroAttackStyle = 5; // Chiêu cuối: Kết liễu theo quy luật từng màn
        } else {
          this.heroAttackStyle = this._nextAttackStyle % 2 === 0 ? 0 : 3;
          this._nextAttackStyle += 1;
        }
        this.heroAttackTotal = 54;
        this.heroAttackTimer = 54;
        this.heroImpactFrame = 30;
        this.heroHitTimer = 0;

        if (this.vfx) {
          const heroPos = new THREE.Vector3(-2.6, 2.2, -4.6);
          const bossPos = new THREE.Vector3(3.25, 2.0, -4.4);
          this._skillCycleIdx = (this._skillCycleIdx || 0) + 1;

          // Đánh 1 Boss đan xen 5 chiêu thức, mỗi chiêu khóa chuẩn 1-1 thời lượng chuyển động Goku <-> VFX <-> Âm thanh!
          if (this.heroSkillType === 'evade_counter') {
            // Dịch Chuyển Tức Thời: 0.90s = 54 frames
            this.heroAttackTotal = 54;
            this.heroAttackTimer = 54;
            this.heroImpactFrame = 30;
            this._spawnAfterimages(this.heroStageTheme);
            this.vfx.castInstantTransmission(heroPos, new THREE.Vector3(1.1, 2.3, -4.5));
          } else if (this.heroSkillType === 'armor_break') {
            // Thái Dương Hạ San: 0.95s = 57 frames
            this.heroAttackTotal = 57;
            this.heroAttackTimer = 57;
            this.heroImpactFrame = 34;
            this.vfx.castSolarFlare(heroPos);
          } else if (this.heroSkillType === 'ultimate') {
            if (this._lastMainSkill === 'kamehameha') {
              // Quả Cầu Kênh Khi: 1.50s = 90 frames (chạm Boss ở 1.50s)
              this._lastMainSkill = 'genki';
              this.heroAttackTotal = 90;
              this.heroAttackTimer = 90;
              this.heroImpactFrame = 12;
              const qAbs = sp.qProbe !== undefined ? Math.max(4, Math.abs(sp.qProbe) * 3) : 8;
              this.vfx.castGenkiDama(heroPos, bossPos, qAbs, sp.r || 1.5, 1);
            } else {
              // Kamehameha: 1.90s = 114 frames (phóng tia chạm Boss ở 0.90s -> frame 60)
              this._lastMainSkill = 'kamehameha';
              this.heroAttackTotal = 114;
              this.heroAttackTimer = 114;
              this.heroImpactFrame = 56;
              const eps = sp.epsilon || 1;
              const dScale = sp.dScale || 1;
              const C = Math.min(100, Math.round((eps * 35) / Math.max(0.5, dScale)));
              const U = sp.kClosed === false ? Math.round(100 / Math.max(0.5, eps / dScale)) : 100;
              this.vfx.castKamehameha(heroPos, bossPos, C, U, 120);
            }
          } else {
            const pick = this._skillCycleIdx % 3;
            if (pick === 1) {
              // Chưởng Ki Parabol: 1.10s = 66 frames (chạm Boss ở 0.72s -> frame 23)
              this._lastMainSkill = 'kiblast';
              this.heroAttackTotal = 66;
              this.heroAttackTimer = 66;
              this.heroImpactFrame = 23;
              const qSign = sp.topSign !== undefined ? sp.topSign : (sp.qProbe !== undefined && sp.qProbe < 0 ? -1 : (this._skillCycleIdx % 2 === 0 ? 1 : -1));
              const eMag = sp.U ? Math.max(3, sp.U / 22) : 5;
              this.vfx.castKiBlast(heroPos, bossPos, qSign, eMag);
            } else if (pick === 2) {
              // Quả Cầu Kênh Khi: 1.50s = 90 frames
              this._lastMainSkill = 'genki';
              this.heroAttackTotal = 90;
              this.heroAttackTimer = 90;
              this.heroImpactFrame = 12;
              const qAbs = sp.qProbe !== undefined ? Math.max(3, Math.abs(sp.qProbe) * 2.5) : 6;
              this.vfx.castGenkiDama(heroPos, bossPos, qAbs, sp.r || 2.0, sp.epsilon || 1);
            } else {
              // Kamehameha: 1.90s = 114 frames
              this._lastMainSkill = 'kamehameha';
              this.heroAttackTotal = 114;
              this.heroAttackTimer = 114;
              this.heroImpactFrame = 56;
              this.vfx.castKamehameha(heroPos, bossPos, 55, 70, 120);
            }
          }
        }
        return;
      }
      this.enemyHitTimer = 0;
      this.enemyAttackTimer = 30;
    }

    spawnExperimentPulse(stage = 1) {
      const pal = this._stageColors(stage);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.6, 0.055, 8, 28),
        new THREE.MeshBasicMaterial({
          color: pal.primary,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(-0.75, 0.45, 2.3);
      this.fxGroup.add(ring);
      this.fxObjects.push({ kind: 'shock', mesh: ring, life: 1.0, decay: 0.036 });
    }

    _spawnGroundCrack(targetPos, colorHex) {
      const rays = this.isMobilePerf ? 5 : 7;
      for (let i = 0; i < rays; i++) {
        const ang = (Math.PI * 2 * i) / rays + (Math.random() - 0.5) * 0.35;
        const len = 1.6 + Math.random() * 1.4;
        const crack = new THREE.Mesh(
          new THREE.PlaneGeometry(0.11, len),
          new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        crack.rotation.x = -Math.PI / 2;
        crack.rotation.z = ang;
        crack.position.set(targetPos.x + Math.sin(ang) * (len * 0.45), -0.22, targetPos.z + Math.cos(ang) * (len * 0.45));
        this.fxGroup.add(crack);
        this.fxObjects.push({ kind: 'fade', mesh: crack, life: 1.0, decay: 0.026 });
      }
    }

    _spawnAfterimages(stage = 1) {
      if (!this.heroGroup || !this.heroGroup.userData) return;
      const hud = this.heroGroup.userData;
      const pal = this._stageColors(stage);
      const count = this.isMobilePerf ? 2 : 3;
      for (let i = 0; i < count; i++) {
        let ghost;
        if (hud.isArtHero && hud.artMat && hud.artMat.map) {
          const gMat = new THREE.MeshBasicMaterial({
            map: hud.artMat.map,
            color: pal.primary,
            transparent: true,
            opacity: 0.55 - i * 0.14,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide
          });
          ghost = new THREE.Mesh(new THREE.PlaneGeometry(hud.baseH * 1.2, hud.baseH), gMat);
          ghost.position.set(hud.baseX + i * 1.35, (hud.baseY || 0.2) + hud.baseH * 0.48, hud.baseZ - 0.15);
        } else {
          ghost = new THREE.Mesh(
            new THREE.SphereGeometry(0.7, 8, 8),
            new THREE.MeshBasicMaterial({
              color: pal.primary,
              transparent: true,
              opacity: 0.5,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            })
          );
          ghost.position.set(hud.baseX + i * 1.35, 1.8, hud.baseZ);
        }
        this.fxGroup.add(ghost);
        this.fxObjects.push({ kind: 'fade', mesh: ghost, life: 1.0, decay: 0.042 });
      }
    }

    _spawnStageSlashVfx(endPos, skillType, stage) {
      const pal = this._stageColors(stage);
      const makeSlash = (radius, tube, rotX, rotY, rotZ, col) => {
        const s = new THREE.Mesh(
          new THREE.TorusGeometry(radius, tube, 8, 22, Math.PI * 0.92),
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 1,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        s.position.copy(endPos);
        s.rotation.set(rotX, rotY, rotZ);
        this.fxGroup.add(s);
        this.fxObjects.push({ kind: 'shock', mesh: s, life: 1.0, decay: 0.046 });
      };

      if (skillType === 'ultimate') {
        // Chiêu cuối: chém giao nhau (X-slash) sắc nét + bùng nổ
        makeSlash(1.65, 0.15, 0.35, 0.2, -0.78, pal.core);
        makeSlash(1.65, 0.13, -0.35, -0.2, 0.78, pal.primary);
        makeSlash(1.25, 0.09, 0.1, 0.5, 0.0, pal.secondary);
      } else if (skillType === 'armor_break') {
        // Chiêu 1: cú bổ diện rộng + vết nứt sàn đấu
        makeSlash(1.7, 0.16, 0.5, 0.1, -0.5, pal.primary);
        makeSlash(1.3, 0.1, 0.5, 0.1, -0.5, pal.core);
        this._spawnGroundCrack(new THREE.Vector3(3.25, -0.22, -4.3), pal.secondary);
      } else if (skillType === 'evade_counter') {
        // Chiêu 2: vệt sáng lướt qua né sát thương & phản đòn
        makeSlash(1.35, 0.11, 0.15, 0.65, -0.35, pal.primary);
        makeSlash(1.1, 0.07, -0.15, 0.65, 0.35, pal.core);
      } else {
        // Đòn thường: vệt chém sáng trắng -> xanh điện / cam lửa
        makeSlash(1.35, 0.12, 0.4, 0.3, -0.7, pal.core);
        makeSlash(1.2, 0.08, 0.4, 0.3, -0.62, pal.primary);
      }
    }

    _spawnRuneNova(targetPos) {
      const pal = this._stageColors(this.heroStageTheme || 1);
      const runeRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.2, 0.12, 8, 36),
        new THREE.MeshBasicMaterial({
          color: pal.primary,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      runeRing.rotation.x = Math.PI / 2;
      runeRing.position.set(targetPos.x, 0.45, targetPos.z);
      this.fxGroup.add(runeRing);
      this.fxObjects.push({ kind: 'shock', mesh: runeRing, life: 1.0, decay: 0.028 });

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.35, 10, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: pal.secondary,
          transparent: true,
          opacity: 0.68,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      pillar.position.set(targetPos.x, 5.2, targetPos.z);
      this.fxGroup.add(pillar);
      this.fxObjects.push({ kind: 'fade', mesh: pillar, life: 1.0, decay: 0.032 });
    }

    _spawnSkyLightning(targetPos) {
      for (let b = 0; b < 3; b++) {
        const start = new THREE.Vector3(targetPos.x + (Math.random() - 0.5) * 0.9, 9.5, targetPos.z + (Math.random() - 0.5) * 0.6);
        const pts = [start];
        for (let i = 1; i < 8; i++) {
          const t = i / 8;
          pts.push(new THREE.Vector3(
            THREE.MathUtils.lerp(start.x, targetPos.x, t) + (Math.random() - 0.5) * 0.55,
            THREE.MathUtils.lerp(start.y, targetPos.y, t),
            THREE.MathUtils.lerp(start.z, targetPos.z, t) + (Math.random() - 0.5) * 0.45
          ));
        }
        pts.push(targetPos);
        const bolt = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, b === 0 ? 0.13 : 0.055, 7, false),
          new THREE.MeshBasicMaterial({ color: b === 0 ? 0xffffff : 0xfbbf24, transparent: true, opacity: 1 })
        );
        this.fxGroup.add(bolt);
        this.fxObjects.push({ kind: 'fade', mesh: bolt, life: 1.0, decay: 0.032 });
      }
    }

    _spawnImpactBurst(start, end, isHitEnemy) {
      const pal = this._stageColors(this.heroStageTheme || 1);
      const mainColor = isHitEnemy ? pal.primary : 0xef4444;
      const secColor = isHitEnemy ? pal.secondary : 0xfbbf24;

      // 1. Chùm tia hồ quang điện đa nhánh (AdditiveBlending mượt & sáng rực)
      const arcCount = this.isMobilePerf ? 2 : 4;
      for (let b = 0; b < arcCount; b++) {
        const pts = [start];
        for (let i = 1; i < 9; i++) {
          const t = i / 9;
          pts.push(
            new THREE.Vector3(
              THREE.MathUtils.lerp(start.x, end.x, t) + (Math.random() - 0.5) * (0.42 + b * 0.22),
              THREE.MathUtils.lerp(start.y, end.y, t) + (Math.random() - 0.5) * (0.42 + b * 0.2),
              THREE.MathUtils.lerp(start.z, end.z, t) + (Math.random() - 0.5) * 0.32
            )
          );
        }
        pts.push(end);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, b === 0 ? 0.11 : 0.048, 7, false),
          new THREE.MeshBasicMaterial({
            color: b === 0 ? 0xffffff : (b === 1 ? secColor : mainColor),
            transparent: true,
            opacity: 1,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        this.fxGroup.add(tube);
        this.fxObjects.push({ kind: 'fade', mesh: tube, life: 1.0, decay: 0.034 });
      }

      // 2. Vệt chém 4 lớp kỹ năng theo Màn 1/2/3
      if (isHitEnemy) {
        this._spawnStageSlashVfx(end, this.heroSkillType || 'normal', this.heroStageTheme || 1);
      }

      // 3. Sóng xung kích vòng tròn 3D lan tỏa tại điểm nổ
      const shockRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.08, 10, 28),
        new THREE.MeshBasicMaterial({
          color: isHitEnemy ? secColor : 0xef4444,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      shockRing.position.copy(end);
      this.fxGroup.add(shockRing);
      this.fxObjects.push({ kind: 'shock', mesh: shockRing, life: 1.0, decay: 0.032 });

      // 4. Hạt tia lửa nổ văng 3D (tối ưu mật độ theo máy tính vs điện thoại)
      const pCount = this.isMobilePerf ? 9 : 18;
      for (let p = 0; p < pCount; p++) {
        const spark = new THREE.Mesh(
          new THREE.SphereGeometry(0.085, 6, 6),
          new THREE.MeshBasicMaterial({
            color: p % 2 === 0 ? 0xffffff : mainColor,
            transparent: true,
            opacity: 1,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        spark.position.copy(end);
        const vx = (Math.random() - 0.5) * 0.24;
        const vy = (Math.random() - 0.2) * 0.22;
        const vz = (Math.random() - 0.5) * 0.24;
        this.fxGroup.add(spark);
        this.fxObjects.push({ kind: 'particle', mesh: spark, vx, vy, vz, life: 1.0, decay: 0.03 });
      }
    }

    /* ==================== HỒ QUANG ĐIỆN KHI CHẠY THÍ NGHIỆM ==================== */
    spawnSimArc(colorHex = 0x38bdf8) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        pts.push(new THREE.Vector3(
          THREE.MathUtils.lerp(-2.2, 2.2, t),
          1.25 + (i === 0 || i === 10 ? 0 : (Math.random() - 0.5) * 0.65),
          0.4 + (i === 0 || i === 10 ? 0 : (Math.random() - 0.5) * 0.55)
        ));
      }
      const arc = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.035, 6, false),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 })
      );
      this.fxGroup.add(arc);
      this.fxObjects.push({ kind: 'fade', mesh: arc, life: 1.0, decay: 0.035 });

      for (let i = 0; i < 10; i++) {
        const p = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 6, 6),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffffff : colorHex, transparent: true, opacity: 0.95 })
        );
        p.position.set((Math.random() - 0.5) * 3.2, 1.15 + Math.random() * 0.5, 0.4);
        this.fxGroup.add(p);
        this.fxObjects.push({
          kind: 'particle',
          mesh: p,
          vx: (Math.random() - 0.5) * 0.09,
          vy: 0.03 + Math.random() * 0.08,
          vz: (Math.random() - 0.5) * 0.09,
          life: 1.0,
          decay: 0.03
        });
      }
    }

    renderFrame(nowSec) {
      const dt = Math.min(0.05, Math.max(0.001, nowSec - (this._lastNowSec || nowSec)));
      this._lastNowSec = nowSec;
      if (this.vfx) this.vfx.update(dt);

      // Khối Thí nghiệm 3D đặt gọn ở tầng dưới, tách biệt rõ với Goku & Boss ở tầng trên
      if (this.simGroup) {
        this.simGroup.position.x = -0.75;
        this.simGroup.position.y = -0.34 + Math.sin(nowSec * 1.8) * 0.02;
        this.simGroup.position.z = 2.3;
        this.simGroup.rotation.set(
          0,
          this.autoRotate ? Math.sin(nowSec * 0.45) * 0.16 : this.simView.rotY,
          0
        );
        this.simGroup.scale.setScalar(this.simView.zoom);
      }
      // Rung camera khi va chạm đòn
      if (this.camShakeTimer > 0) {
        this.camShakeTimer--;
        const mag = (this.camShakeTimer / 22) * 0.22;
        this._updateCameraPos((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      } else if (this.camShakeTimer === 0) {
        this._updateCameraPos(0, 0);
      }

      // Mây trôi & đom đóm bay nhẹ nhàng trong phong cảnh
      for (const cl of this.clouds) {
        cl.mesh.position.x = cl.baseX + Math.sin(nowSec * cl.speed) * 2.2;
      }
      for (const bt of this.boats) {
        bt.mesh.position.y = bt.baseY + Math.sin(nowSec * 1.4 + bt.phase) * 0.04;
        bt.mesh.rotation.z = Math.sin(nowSec * 1.1 + bt.phase) * 0.04;
      }
      for (const ff of this.fireflies) {
        ff.mesh.position.y = ff.by + Math.sin(nowSec * 1.8 + ff.phase) * 0.35;
        ff.mesh.position.x = ff.bx + Math.cos(nowSec * 1.1 + ff.phase) * 0.45;
      }

      // Hoạt ảnh Chiến sĩ cưỡi ngựa (có hit-stop khựng nhịp khi chém trúng điểm cốt lõi)
      if (this.hitStopTimer > 0) {
        this.hitStopTimer--;
      } else if (this.heroGroup) {
        const hud = this.heroGroup.userData;
        const hBaseY = typeof hud.baseY === 'number' ? hud.baseY : 0.2;
        const bossHitPos = new THREE.Vector3(3.25, 1.85, -4.3);
        if (this.heroAttackTimer > 0) {
          this.heroAttackTimer--;
          const style = this.heroAttackStyle;
          const totalF = this.heroAttackTotal || 54;
          const impF = this.heroImpactFrame || 30;
          const prog = this.heroAttackTimer >= impF
            ? (totalF - this.heroAttackTimer) / Math.max(1, totalF - impF)
            : this.heroAttackTimer / Math.max(1, impF);
          const ease = prog * prog * (3 - 2 * prog);

          const baseRotY = hud.isArtHero ? 0 : Math.PI * 0.48;
          if (style === 0) {
            // Kiểu 0: Phi ngựa xung kích toàn tốc độ đâm Kiếm Sét thẳng vào Boss
            this.heroGroup.position.x = THREE.MathUtils.lerp(hud.baseX, 1.45, ease);
            this.heroGroup.position.z = hud.baseZ;
            this.heroGroup.position.y = hBaseY + Math.abs(Math.sin(prog * Math.PI * 3)) * 0.42;
            this.heroGroup.rotation.set(0, baseRotY, hud.isArtHero ? -ease * 0.16 : 0);
            if (hud.weaponArm) hud.weaponArm.rotation.x = -ease * 1.15;
          } else if (style === 1) {
            // Kiểu 1: Phi ngựa nhảy vọt lên cao không kích giáng Sét Thiên Lôi
            this.heroGroup.position.x = THREE.MathUtils.lerp(hud.baseX, 1.15, ease);
            this.heroGroup.position.z = hud.baseZ;
            this.heroGroup.position.y = hBaseY + Math.sin(prog * Math.PI * 0.5) * 2.5;
            this.heroGroup.rotation.set(0, baseRotY, (1 - ease) * -0.18);
            if (hud.weaponArm) hud.weaponArm.rotation.x = -ease * 1.45;
          } else if (style === 2) {
            // Kiểu 2: Xung kích cuồng phong quét Kiếm Sét
            this.heroGroup.position.x = THREE.MathUtils.lerp(hud.baseX, 1.35, ease);
            this.heroGroup.position.z = hud.baseZ;
            this.heroGroup.position.y = hBaseY + ease * 0.55;
            this.heroGroup.rotation.set(0, baseRotY + (hud.isArtHero ? 0 : ((54 - this.heroAttackTimer) / 54) * Math.PI * 2), hud.isArtHero ? Math.sin(prog * Math.PI * 2) * 0.22 : 0);
            if (hud.weaponArm) hud.weaponArm.rotation.x = -1.25;
          } else if (style === 3) {
            // Kiểu 3: Phi ngựa áp sát rồi tung vó bắn liên hoàn tia sét
            const rear = Math.sin(((54 - this.heroAttackTimer) / 54) * Math.PI);
            this.heroGroup.position.x = THREE.MathUtils.lerp(hud.baseX, 0.35, ease);
            this.heroGroup.position.z = hud.baseZ;
            this.heroGroup.position.y = hBaseY + rear * 0.75;
            this.heroGroup.rotation.set(0, baseRotY, rear * 0.26);
            if (hud.weaponArm) hud.weaponArm.rotation.x = -0.95;
            if (this.heroAttackTimer % 8 === 0 && this.heroAttackTimer >= 16) {
              const tipPos = new THREE.Vector3(-1.5, 2.2, -4.3);
              if (hud.tridentTip) hud.tridentTip.getWorldPosition(tipPos);
              this._spawnImpactBurst(tipPos, bossHitPos, true);
              this.enemyHitTimer = 18;
              this.camShakeTimer = 10;
            }
          } else if (style === 4) {
            // Kiểu 4: Phi ngựa lao tới triệu hồi Thánh Quang Ma Pháp Trận dưới chân Boss
            const lift = Math.sin(((54 - this.heroAttackTimer) / 54) * Math.PI);
            this.heroGroup.position.x = THREE.MathUtils.lerp(hud.baseX, 0.65, ease);
            this.heroGroup.position.z = hud.baseZ;
            this.heroGroup.position.y = hBaseY + lift * 0.8;
            this.heroGroup.rotation.set(0, baseRotY, lift * 0.14);
            if (hud.weaponArm) hud.weaponArm.rotation.x = -lift * 1.55;
            if (this.heroAttackTimer === 30) this._spawnRuneNova(new THREE.Vector3(3.25, -1.15, -4.3));
          } else {
            // Kiểu 5: Phi thân thiên thạch lao xiên từ trên cao xuống đánh thẳng vào Boss
            this.heroGroup.position.x = THREE.MathUtils.lerp(hud.baseX, 1.55, ease);
            this.heroGroup.position.z = hud.baseZ;
            this.heroGroup.position.y = hBaseY + Math.sin(prog * Math.PI) * 3.0;
            this.heroGroup.rotation.set(0, baseRotY, -Math.sin(prog * Math.PI) * 0.32);
            if (hud.weaponArm) hud.weaponArm.rotation.x = -1.35;
          }

          if (hud.horseNeckPivot) hud.horseNeckPivot.rotation.x = -ease * 0.32;

          // Rắc bụi tia lửa dưới vó ngựa khi phi nước đại
          if (this.heroAttackTimer % 4 === 0) {
            const dust = new THREE.Mesh(
              new THREE.SphereGeometry(0.08, 6, 6),
              new THREE.MeshBasicMaterial({ color: style === 2 ? 0x38bdf8 : 0xfde047, transparent: true, opacity: 0.85 })
            );
            dust.position.set(this.heroGroup.position.x, 0.35, this.heroGroup.position.z);
            this.fxGroup.add(dust);
            this.fxObjects.push({ kind: 'particle', mesh: dust, vx: -0.04, vy: 0.06, vz: 0.03, life: 1.0, decay: 0.06 });
          }

          // Đúng khoảnh khắc chạm Boss (timer === impF) -> Nổ đòn trực diện + hit-stop!
          if (this.heroAttackTimer === impF && style !== 3) {
            this.enemyHitTimer = 34;
            this.camShakeTimer = this.heroSkillType === 'armor_break' || this.heroSkillType === 'ultimate' ? 28 : 16;
            this.hitStopTimer = this.heroSkillType === 'normal' ? 3 : 5;
            const tipPos = new THREE.Vector3(0.5, 2.8, -3.3);
            if (hud.tridentTip) hud.tridentTip.getWorldPosition(tipPos);
            this._spawnImpactBurst(tipPos, bossHitPos, true);
            if (style === 1 || this.heroSkillType === 'ultimate') this._spawnSkyLightning(bossHitPos);
          }
        } else if (this.heroHitTimer > 0) {
          this.heroHitTimer--;
          const recoil = Math.sin((this.heroHitTimer / 30) * Math.PI);
          this.heroGroup.position.x = hud.baseX - recoil * 0.95 + (Math.random() - 0.5) * 0.25;
          this.heroGroup.position.z = hud.baseZ;
          this.heroGroup.position.y = hBaseY + recoil * 0.22;
          this.heroGroup.rotation.set(0, hud.isArtHero ? 0 : Math.PI * 0.48, hud.isArtHero ? recoil * 0.24 : 0);
          if (hud.artMat) {
            hud.artMat.color.setHex(this.heroHitTimer % 4 < 2 ? 0xff5a5a : 0xffb3b3);
          }
        } else if (this.heroVictoryRide) {
          // Goku Bản Năng Vô Cực bay lơ lửng tiến ra chính giữa sân đài ăn mừng chiến thắng!
          this.heroVictoryProgress = Math.min(1, (this.heroVictoryProgress || 0) + 0.018);
          const vp = this.heroVictoryProgress;
          const easeV = 1 - Math.pow(1 - vp, 3);
          this.heroGroup.position.x = THREE.MathUtils.lerp(hud.baseX, 0.0, easeV);
          this.heroGroup.position.z = THREE.MathUtils.lerp(hud.baseZ, hud.baseZ + 0.5, easeV);
          const hoverY = 0.42 + Math.sin(nowSec * 3.2) * 0.12;
          this.heroGroup.position.y = hBaseY + hoverY * easeV;
          this.heroGroup.rotation.set(0, hud.isArtHero ? 0 : Math.PI * 0.48, vp < 0.92 ? -0.10 : 0);
          if (hud.artMat) hud.artMat.color.setHex(0xffffff);
          if (hud.auraRing) {
            hud.auraRing.scale.setScalar(1.32 + Math.sin(nowSec * 5.0) * 0.10);
          }
          if (hud.auraShell) {
            hud.auraShell.scale.set(1.22, 1.15 + Math.sin(nowSec * 6.5) * 0.06, 1.22);
            hud.auraShell.material.opacity = 0.85;
          }
          if (vp < 0.95 && Math.floor(vp * 100) % 6 === 0) {
            const spark = new THREE.Mesh(
              new THREE.SphereGeometry(0.08, 6, 6),
              new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
            );
            spark.position.set(this.heroGroup.position.x, 0.65, this.heroGroup.position.z);
            this.fxGroup.add(spark);
            this.fxObjects.push({ kind: 'particle', mesh: spark, vx: -0.04, vy: 0.09, vz: 0.02, life: 1.0, decay: 0.045 });
          }
        } else {
          // Trạng thái chiến đấu Goku Bản Năng Vô Cực: hơi thở năng lượng + hào quang rực sáng
          this.heroGroup.position.x = hud.baseX;
          this.heroGroup.position.z = hud.baseZ;
          this.heroGroup.position.y = hBaseY + Math.sin(nowSec * 2.8) * 0.055;
          this.heroGroup.rotation.set(0, hud.isArtHero ? 0 : Math.PI * 0.48, 0);
          if (hud.artMat) hud.artMat.color.setHex(0xffffff);
          if (hud.auraShell) {
            hud.auraShell.scale.set(1 + Math.sin(nowSec * 5.2) * 0.045, 1 + Math.cos(nowSec * 4.4) * 0.04, 1 + Math.sin(nowSec * 5.2) * 0.045);
            hud.auraShell.material.opacity = 0.56 + Math.sin(nowSec * 6.0) * 0.10;
          }
          if (hud.auraRing) {
            hud.auraRing.scale.setScalar(1 + Math.sin(nowSec * 3.8) * 0.06);
          }
          if (hud.weaponArm) hud.weaponArm.rotation.x = Math.sin(nowSec * 2.2) * 0.07;
          if (hud.horseNeckPivot) hud.horseNeckPivot.rotation.x = Math.sin(nowSec * 2.0) * 0.08;
        }
        if (hud.isArtHero) {
          if (hud.artPlane) {
            hud.artPlane.lookAt(this.camera.position.x, this.heroGroup.position.y + hud.baseH * 0.5, this.camera.position.z);
          }
          if (hud.auraRing) hud.auraRing.rotation.z = -nowSec * 1.4;
          if (hud.auraTex) hud.auraTex.offset.x = (nowSec * 0.35) % 1;
          if (hud.uiLight) hud.uiLight.intensity = (this.heroAttackTimer > 0 ? 3.2 : 1.55) + Math.sin(nowSec * 7.5) * 0.28;
        }
        if (hud.horseTail) hud.horseTail.rotation.y = Math.sin(nowSec * 3.1) * 0.22;
        if (hud.legPivots) {
          hud.legPivots.forEach((lp, idx) => {
            lp.rotation.x = Math.sin(nowSec * 3.2 + idx * 1.4) * (this.heroAttackTimer > 0 ? 0.45 : 0.08);
          });
        }
      }

      // Hoạt ảnh Boss sống động + Hiệu ứng gục ngã khi bị hạ gục
      if (this.enemyGroup) {
        const ud = this.enemyGroup.userData;
        if (ud.isArtBoss) {
          const baseX = typeof ud.baseX === 'number' ? ud.baseX : 1.85;
          if (this.enemyDefeatTimer > 0) {
            this.enemyDefeatTimer--;
            const p = 1 - this.enemyDefeatTimer / 82;
            const easeOut = 1 - Math.pow(1 - p, 2);
            this.enemyGroup.position.x = baseX + (p < 0.28 ? (Math.random() - 0.5) * 0.55 : easeOut * 0.85);
            this.enemyGroup.position.y = ud.baseY - easeOut * 1.25;
            this.enemyGroup.rotation.set(0, 0, -easeOut * 1.38);
            this.enemyGroup.scale.set(1, Math.max(0.25, 1 - easeOut * 0.35), 1);
            if (ud.artMat) {
              ud.artMat.color.setHex(this.enemyDefeatTimer % 6 < 3 ? 0x99f6e4 : 0xffffff);
              ud.artMat.opacity = Math.max(0, 1 - Math.max(0, p - 0.32) * 1.55);
            }
            if (ud.auraRing) {
              ud.auraRing.scale.setScalar(1 + easeOut * 1.4);
              ud.auraRing.material.opacity = Math.max(0, 0.72 * (1 - p));
            }
            if (this.enemyDefeatTimer === 0) {
              this.enemyGroup.visible = false;
            }
          } else if (this.enemyDefeated) {
            this.enemyGroup.visible = false;
          } else if (this.enemyAttackTimer > 0) {
            // Boss lao vọt cực nhanh sang trái húc thẳng vào Hiệp sĩ!
            this.enemyAttackTimer--;
            const prog = this.enemyAttackTimer >= 17
              ? (30 - this.enemyAttackTimer) / 13
              : this.enemyAttackTimer / 17;
            const ease = prog * prog * (3 - 2 * prog);
            this.enemyGroup.position.x = THREE.MathUtils.lerp(baseX, -2.6, ease);
            this.enemyGroup.position.y = ud.baseY + Math.sin(prog * Math.PI) * 0.65;
            this.enemyGroup.rotation.set(0, 0, ease * 0.18);
            this.enemyGroup.scale.set(1 + ease * 0.08, 1 + ease * 0.08, 1);
            if (ud.artPlane) {
              ud.artPlane.lookAt(this.camera.position.x, this.enemyGroup.position.y + ud.baseH * 0.5, this.camera.position.z);
            }
            if (ud.artMat) ud.artMat.color.setHex(0xffc2b3);
            if (this.enemyAttackTimer === 17) {
              this.heroHitTimer = 26;
              this.camShakeTimer = 24;
              this._spawnImpactBurst(new THREE.Vector3(-1.8, 2.2, -6.2), new THREE.Vector3(-5.6, 2.0, -6.2), false);
            }
          } else {
            this.enemyGroup.rotation.set(0, 0, 0);
            this.enemyGroup.position.y = ud.baseY;
            this.enemyGroup.scale.set(1, 1 + Math.sin(nowSec * 2.4) * 0.024, 1);
            if (ud.artPlane) {
              ud.artPlane.lookAt(this.camera.position.x, ud.baseY + ud.baseH * 0.5, this.camera.position.z);
            }
            if (ud.auraRing) ud.auraRing.rotation.z = nowSec * 0.7;
            const isFlashing = this.enemyHitTimer > 0 && this.enemyHitTimer % 4 < 2;
            if (ud.artMat) {
              ud.artMat.color.setHex(isFlashing ? 0xff9e9e : 0xffffff);
              if (ud.artMat.map) ud.artMat.opacity = 1;
            }
            if (this.enemyHitTimer > 0) {
              this.enemyHitTimer--;
              this.enemyGroup.position.x = baseX + (Math.random() - 0.5) * 0.42;
            } else {
              this.enemyGroup.position.x = baseX;
            }
          }
        } else {
        const baseY = typeof ud.baseY === 'number' ? ud.baseY : (ud.kind === 'elephant' ? 3.5 : ud.kind === 'lion' ? 3.4 : 3.45);
        this.enemyGroup.position.y = baseY + Math.sin(nowSec * 2.4) * 0.06;
        this.enemyGroup.scale.y = (ud.kind === 'elephant' ? 1.78 : 1.72) * (1 + Math.sin(nowSec * 2.4) * 0.018);

        const isFlashing = this.enemyHitTimer > 0 && this.enemyHitTimer % 4 < 2;
        if (this.enemyHitTimer > 0 || ud._wasFlashing) {
          this.enemyGroup.traverse((child) => {
            if (child.isMesh && child.material && child.material.emissive) {
              child.material.emissive.setHex(isFlashing ? 0xffffff : 0x000000);
              child.material.emissiveIntensity = isFlashing ? 0.45 : 0;
            }
          });
          ud._wasFlashing = this.enemyHitTimer > 0;
        }

        const baseX = typeof ud.baseX === 'number' ? ud.baseX : 1.35;
        if (this.enemyHitTimer > 0) {
          this.enemyHitTimer--;
          this.enemyGroup.position.x = baseX + (Math.random() - 0.5) * 0.4;
          if (ud.jawGroup) ud.jawGroup.rotation.x = 0.62;
        } else {
          this.enemyGroup.position.x = baseX;
          if (ud.jawGroup) {
            ud.jawGroup.rotation.x = (this.isEnraged ? 0.36 : 0.14) + Math.abs(Math.sin(nowSec * 2.1)) * 0.18;
          }
        }

        if (ud.headGroup) {
          ud.headGroup.rotation.y = Math.sin(nowSec * 1.1) * 0.15;
          ud.headGroup.rotation.x = Math.sin(nowSec * 1.7) * 0.05;
        }
        if (ud.tailPivot) ud.tailPivot.rotation.y = Math.sin(nowSec * 2.4) * 0.24;
        if (ud.kind === 'elephant') {
          if (ud.leftEarPivot) ud.leftEarPivot.rotation.y = 0.18 + Math.sin(nowSec * 2.8) * 0.22;
          if (ud.rightEarPivot) ud.rightEarPivot.rotation.y = -0.18 - Math.sin(nowSec * 2.8) * 0.22;
          if (ud.trunkPivot) ud.trunkPivot.rotation.x = Math.sin(nowSec * 2.2) * 0.18;
          if (ud.coreCrystal) ud.coreCrystal.rotation.y += 0.025;
        }
        }
      }

      // Cập nhật VFX chiến đấu 3D & giải phóng bộ nhớ sau khi tắt
      for (let i = this.fxObjects.length - 1; i >= 0; i--) {
        const fx = this.fxObjects[i];
        fx.life -= fx.decay;
        if (fx.kind === 'shock') {
          const s = 1 + (1 - fx.life) * 5.2;
          fx.mesh.scale.set(s, s, s);
          fx.mesh.material.opacity = Math.max(0, fx.life);
        } else if (fx.kind === 'particle') {
          fx.mesh.position.x += fx.vx;
          fx.mesh.position.y += fx.vy;
          fx.mesh.position.z += fx.vz;
          fx.vy -= 0.008;
          fx.mesh.material.opacity = Math.max(0, fx.life);
        } else {
          fx.mesh.material.opacity = Math.max(0, fx.life);
        }

        if (fx.life <= 0) {
          this.fxGroup.remove(fx.mesh);
          if (fx.mesh.geometry) fx.mesh.geometry.dispose();
          if (fx.mesh.material) fx.mesh.material.dispose();
          this.fxObjects.splice(i, 1);
        }
      }

      this.renderer.render(this.scene, this.camera);
    }
  }

  window.LabAudio = LabAudio;
  window.Arena3D = Arena3D;
})();
