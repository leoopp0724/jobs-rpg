// Web Audio API 混音引擎：同步輸出到教室喇叭與 MediaRecorder 錄影音軌

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterMix = null;
    this.speakerGain = null;
    this.recDest = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.bgmTimer = null;
    this.currentAct = 1;
    this.mutedSpeakers = false;
    this.bgmEnabled = true;
    this.stepIdx = 0;
  }

  ensureInit() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterMix = this.ctx.createGain();
    this.masterMix.gain.value = 0.85;

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.16;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.42;

    this.bgmGain.connect(this.masterMix);
    this.sfxGain.connect(this.masterMix);

    // 分成兩路：喇叭輸出（可靜音）＆ 錄影混音輸出（確保錄影檔永保有聲）
    this.speakerGain = this.ctx.createGain();
    this.speakerGain.gain.value = this.mutedSpeakers ? 0 : 1;
    this.masterMix.connect(this.speakerGain);
    this.speakerGain.connect(this.ctx.destination);

    this.recDest = this.ctx.createMediaStreamDestination();
    this.masterMix.connect(this.recDest);

    // 輕微靜音底噪脈衝，確保 MediaRecorder 音軌在無音期間也不中斷
    const keepAliveOsc = this.ctx.createOscillator();
    const keepAliveGain = this.ctx.createGain();
    keepAliveOsc.frequency.value = 40;
    keepAliveGain.gain.value = 0.0001;
    keepAliveOsc.connect(keepAliveGain);
    keepAliveGain.connect(this.masterMix);
    keepAliveOsc.start();
  }

  getRecordStream() {
    this.ensureInit();
    return this.recDest ? this.recDest.stream : null;
  }

  setSpeakerMute(muted) {
    this.mutedSpeakers = Boolean(muted);
    if (this.speakerGain && this.ctx) {
      this.speakerGain.gain.setTargetAtTime(this.mutedSpeakers ? 0 : 1, this.ctx.currentTime, 0.05);
    }
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = Boolean(enabled);
    if (!this.bgmEnabled) {
      this.stopBgm();
    } else {
      this.startBgm(this.currentAct);
    }
  }

  playTone(freq, duration = 0.25, type = 'triangle', target = 'sfx', vol = 0.3, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(target === 'bgm' ? this.bgmGain : this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  startBgm(actNum = 1) {
    this.currentAct = actNum;
    if (!this.bgmEnabled) return;
    this.ensureInit();
    this.stopBgm();
    if (!this.ctx) return;

    // 依據三幕情緒切換和弦進行
    const progressions = {
      1: [ // 1976 矽谷車庫：明亮溫暖大調五聲
        [261.63, 329.63, 392.0],
        [293.66, 369.99, 440.0],
        [220.0, 261.63, 329.63],
        [196.0, 246.94, 392.0],
      ],
      2: [ // 1986-97 流亡與談判：帶張力的電影感小調
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [196.0, 246.94, 293.66],
        [164.81, 207.65, 246.94],
      ],
      3: [ // 1998-2011 Keynote 舞台：開闊科技感進行
        [261.63, 329.63, 392.0, 493.88],
        [246.94, 293.66, 392.0, 440.0],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 349.23],
      ],
    };

    const chords = progressions[actNum] || progressions[1];
    this.stepIdx = 0;

    this.bgmTimer = setInterval(() => {
      if (!this.ctx || !this.bgmEnabled) return;
      const chord = chords[Math.floor(this.stepIdx / 4) % chords.length];
      const note = chord[this.stepIdx % chord.length];
      this.playTone(note, 0.65, 'sine', 'bgm', 0.25, 0);
      if (this.stepIdx % 4 === 0) {
        this.playTone(chord[0] / 2, 1.2, 'triangle', 'bgm', 0.22, 0);
      }
      this.stepIdx++;
    }, 520);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  playSfx(kind) {
    this.ensureInit();
    if (!this.ctx) return;
    if (kind === 'startup') {
      // 致敬經典開機和弦
      [261.63, 329.63, 392.0, 523.25].forEach((f) => this.playTone(f, 0.9, 'triangle', 'sfx', 0.22, 0));
    } else if (kind === 'pickup') {
      this.playTone(523.25, 0.14, 'sine', 'sfx', 0.26, 0);
      this.playTone(659.25, 0.2, 'sine', 'sfx', 0.28, 0.08);
    } else if (kind === 'unlock' || kind === 'act') {
      [392.0, 493.88, 587.33, 783.99].forEach((f, idx) =>
        this.playTone(f, 0.35, 'triangle', 'sfx', 0.26, idx * 0.09)
      );
    } else if (kind === 'egg') {
      [587.33, 739.99, 880.0, 1174.66].forEach((f, idx) =>
        this.playTone(f, 0.28, 'sine', 'sfx', 0.24, idx * 0.07)
      );
    } else if (kind === 'vote') {
      this.playTone(440, 0.18, 'triangle', 'sfx', 0.26, 0);
      this.playTone(554.37, 0.25, 'triangle', 'sfx', 0.26, 0.12);
    } else if (kind === 'warn') {
      this.playTone(220, 0.22, 'sawtooth', 'sfx', 0.15, 0);
      this.playTone(185, 0.25, 'sawtooth', 'sfx', 0.15, 0.14);
    } else if (kind === 'ending') {
      [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, idx) =>
        this.playTone(f, 1.1, 'sine', 'sfx', 0.24, idx * 0.12)
      );
    } else if (kind === 'talk') {
      const pitch = 720 + Math.floor(Math.random() * 140);
      this.playTone(pitch, 0.045, 'triangle', 'sfx', 0.11, 0);
    } else if (kind === 'battle') {
      [196.0, 233.08, 293.66, 392.0].forEach((f, idx) =>
        this.playTone(f, 0.48, idx === 0 ? 'sawtooth' : 'triangle', 'sfx', 0.19, idx * 0.04)
      );
    } else if (kind === 'hit') {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, t0);
      osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.16);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.32, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.2);
      this.playTone(520, 0.06, 'square', 'sfx', 0.16, 0);
    } else if (kind === 'seal') {
      this.playTone(130, 0.28, 'sawtooth', 'sfx', 0.22, 0);
      this.playTone(92, 0.35, 'triangle', 'sfx', 0.26, 0.06);
      this.playTone(260, 0.09, 'square', 'sfx', 0.16, 0.14);
    } else if (kind === 'pose') {
      this.playTone(659.25, 0.08, 'sine', 'sfx', 0.15, 0);
      this.playTone(880.0, 0.1, 'sine', 'sfx', 0.14, 0.05);
    }
  }
}
