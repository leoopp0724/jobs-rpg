// Web Audio API 多軌劇院級配樂＋自訂音樂檔案混音引擎：同步輸出到教室喇叭與 MediaRecorder 錄影音軌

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
    this.currentMood = 'explore'; // explore | cutscene | battle | ending
    this.bgmStyle = 'cinema'; // cinema | minimal | off
    this.mutedSpeakers = false;
    this.bgmEnabled = true;
    this.stepIdx = 0;

    // 支援主持人自訂本地音樂檔（如 MP3/WAV），直接掛入 masterMix 錄進影片且不觸發 CORS
    this.customAudioEl = null;
    this.customAudioSource = null;
    this.customAudioUrl = null;
    this.customAudioActive = false;
    this.customTrackName = '';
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
    this.masterMix.gain.value = 0.88;

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.24;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.44;

    this.bgmGain.connect(this.masterMix);
    this.sfxGain.connect(this.masterMix);

    // 喇叭（可單獨靜音）＋ 錄影流（確保輸出紀錄片永遠保有多層音樂與音效）
    this.speakerGain = this.ctx.createGain();
    this.speakerGain.gain.value = this.mutedSpeakers ? 0 : 1;
    this.masterMix.connect(this.speakerGain);
    this.speakerGain.connect(this.ctx.destination);

    this.recDest = this.ctx.createMediaStreamDestination();
    this.masterMix.connect(this.recDest);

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
      if (this.customAudioEl) this.customAudioEl.pause();
    } else {
      if (this.customAudioActive && this.customAudioEl) {
        this.customAudioEl.play().catch(() => {});
      } else {
        this.startBgm(this.currentAct, this.currentMood);
      }
    }
  }

  setBgmStyle(style) {
    this.bgmStyle = style || 'cinema';
    if (this.bgmStyle === 'off') {
      this.setBgmEnabled(false);
    } else {
      this.bgmEnabled = true;
      if (this.customAudioActive) this.clearCustomMusic();
      this.startBgm(this.currentAct, this.currentMood);
    }
  }

  loadCustomMusicFile(file) {
    if (!file) return '';
    this.ensureInit();
    if (!this.ctx) return '';
    this.clearCustomMusic();
    this.stopBgm();

    const url = URL.createObjectURL(file);
    this.customAudioUrl = url;
    this.customTrackName = file.name || '自訂音樂';
    const el = new Audio(url);
    el.loop = true;
    el.crossOrigin = 'anonymous';
    this.customAudioEl = el;
    try {
      this.customAudioSource = this.ctx.createMediaElementSource(el);
      this.customAudioSource.connect(this.bgmGain);
      this.customAudioActive = true;
      if (this.bgmEnabled) el.play().catch(() => {});
    } catch {
      this.customAudioActive = false;
    }
    return this.customTrackName;
  }

  clearCustomMusic() {
    this.customAudioActive = false;
    this.customTrackName = '';
    if (this.customAudioEl) {
      try {
        this.customAudioEl.pause();
        this.customAudioEl.src = '';
      } catch {
        // ignore
      }
    }
    if (this.customAudioSource) {
      try {
        this.customAudioSource.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.customAudioUrl) {
      URL.revokeObjectURL(this.customAudioUrl);
      this.customAudioUrl = null;
    }
    this.customAudioEl = null;
    this.customAudioSource = null;
  }

  playTone(freq, duration = 0.25, type = 'triangle', target = 'sfx', vol = 0.3, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t0 + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(target === 'bgm' ? this.bgmGain : this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  // 溫暖劇院弦樂墊底音（雙振盪器輕微失諧經過低通濾波，模擬紀錄片感動底噪）
  playWarmPad(freqs, duration = 2.0, vol = 0.14) {
    if (!this.ctx || !Array.isArray(freqs)) return;
    const t0 = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, t0);
    filter.frequency.linearRampToValueAtTime(1450, t0 + duration * 0.45);
    filter.frequency.linearRampToValueAtTime(760, t0 + duration);
    filter.connect(this.bgmGain);

    for (const f of freqs.slice(0, 3)) {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(f, t0);
      oscB.frequency.setValueAtTime(f * 1.004, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol / 3, t0 + 0.35);
      g.gain.linearRampToValueAtTime(vol / 3.4, t0 + duration * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      oscA.connect(g);
      oscB.connect(g);
      g.connect(filter);
      oscA.start(t0);
      oscB.start(t0);
      oscA.stop(t0 + duration + 0.05);
      oscB.stop(t0 + duration + 0.05);
    }
  }

  // 輕量紀錄片／對戰節拍鼓組（白噪音刷鈸 + 低頻 Kick 脈衝）
  playPercussion(isAccent = false, intense = false) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    if (isAccent) {
      const kick = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(intense ? 128 : 98, t0);
      kick.frequency.exponentialRampToValueAtTime(38, t0 + 0.14);
      kg.gain.setValueAtTime(intense ? 0.34 : 0.2, t0);
      kg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      kick.connect(kg);
      kg.connect(this.bgmGain);
      kick.start(t0);
      kick.stop(t0 + 0.2);
    }
    if (intense || !isAccent) {
      const len = Math.floor(this.ctx.sampleRate * 0.04);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5200;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(intense ? 0.08 : 0.035, t0);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04);
      noise.connect(hp);
      hp.connect(ng);
      ng.connect(this.bgmGain);
      noise.start(t0);
    }
  }

  startBgm(actNum = 1, mood = this.currentMood) {
    this.currentAct = actNum || 1;
    this.currentMood = mood || 'explore';
    if (!this.bgmEnabled || this.bgmStyle === 'off') return;
    if (this.customAudioActive && this.customAudioEl) {
      if (this.customAudioEl.paused) this.customAudioEl.play().catch(() => {});
      return;
    }
    this.ensureInit();
    this.stopBgm();
    if (!this.ctx) return;

    // 紀錄片感三幕配樂和弦與主旋律進行（D 大調車庫希望 -> D 小調流亡轉折 -> F/C 史詩 Keynote）
    const packs = {
      1: {
        tempoMs: 420,
        chords: [
          [293.66, 369.99, 440.0, 587.33], // Dmaj
          [220.0, 277.18, 329.63, 440.0],  // Amaj
          [246.94, 293.66, 369.99, 493.88], // Bm7
          [196.0, 246.94, 293.66, 392.0],   // Gmaj
        ],
        lead: [587.33, 659.25, 739.99, 659.25, 587.33, 493.88, 440.0, 587.33],
      },
      2: {
        tempoMs: 400,
        chords: [
          [220.0, 261.63, 329.63, 440.0], // Am
          [174.61, 220.0, 261.63, 349.23], // Fmaj7
          [196.0, 246.94, 293.66, 392.0],  // G
          [164.81, 207.65, 246.94, 329.63], // Em -> tension
        ],
        lead: [440.0, 523.25, 493.88, 392.0, 349.23, 392.0, 440.0, 329.63],
      },
      3: {
        tempoMs: 390,
        chords: [
          [261.63, 329.63, 392.0, 493.88], // Cmaj7
          [246.94, 293.66, 392.0, 440.0],  // G/B
          [220.0, 261.63, 329.63, 392.0],  // Am7
          [174.61, 220.0, 261.63, 349.23], // Fmaj7
        ],
        lead: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 659.25],
      },
    };

    const chosen = packs[this.currentAct] || packs[1];
    const isCutscene = this.currentMood === 'cutscene';
    const isBattle = this.currentMood === 'battle';
    const isEnding = this.currentMood === 'ending';
    const intervalMs = isBattle ? Math.round(chosen.tempoMs * 0.72) : isCutscene ? Math.round(chosen.tempoMs * 1.15) : chosen.tempoMs;
    this.stepIdx = 0;

    this.bgmTimer = setInterval(() => {
      if (!this.ctx || !this.bgmEnabled) return;
      const bar = Math.floor(this.stepIdx / 8) % chosen.chords.length;
      const stepInBar = this.stepIdx % 8;
      const chord = chosen.chords[bar];

      // 1. 每個小節起音鋪上電影弦樂 Pad
      if (stepInBar === 0 && this.bgmStyle === 'cinema') {
        this.playWarmPad(chord, (intervalMs * 8) / 1000, isCutscene ? 0.2 : isEnding ? 0.22 : 0.14);
      }

      // 2. 低音貝斯鋪底
      if (stepInBar === 0 || stepInBar === 4 || (isBattle && stepInBar % 2 === 0)) {
        this.playTone(chord[0] / 2, isBattle ? 0.24 : 0.62, isBattle ? 'sawtooth' : 'triangle', 'bgm', isBattle ? 0.2 : 0.22, 0);
      }

      // 3. 溫暖鋼琴／豎琴分解和弦
      const arpNote = chord[this.stepIdx % chord.length];
      this.playTone(arpNote, isBattle ? 0.22 : 0.48, 'sine', 'bgm', isCutscene ? 0.18 : 0.15, 0);

      // 4. 敘事鋼琴主旋律（Cutscene 與 Ending 最鮮明）
      if ((isCutscene || isEnding || stepInBar % 2 === 0) && this.bgmStyle === 'cinema') {
        const melNote = chosen.lead[(bar * 2 + Math.floor(stepInBar / 2)) % chosen.lead.length];
        if (stepInBar % 2 === 0) {
          this.playTone(melNote, isCutscene ? 0.72 : 0.44, 'triangle', 'bgm', isCutscene ? 0.22 : 0.13, 0.02);
        }
      }

      // 5. 輕量鼓點脈動（對戰緊湊感 / 探索律動）
      if (isBattle) {
        this.playPercussion(stepInBar % 2 === 0, true);
      } else if (!isCutscene && this.bgmStyle === 'cinema' && stepInBar % 2 === 0) {
        this.playPercussion(stepInBar === 0 || stepInBar === 4, false);
      }

      this.stepIdx++;
    }, intervalMs);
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
