/**
 * Dual-Deck Web Audio Engine
 * Independent 3-band EQ, low-pass filter, gain, crossfader & live spectrum analyser.
 * Supports jumping directly to ANY start timestamp cleanly.
 */
class DeckChannel {
  constructor(ctx, masterGain, id) {
    this.ctx = ctx;
    this.id = id;
    this.audio = new Audio();
    this.audio.crossOrigin = "anonymous";
    this.audio.preload = "auto";

    this.source = ctx.createMediaElementSource(this.audio);
    this.low = ctx.createBiquadFilter();
    this.low.type = "lowshelf";
    this.low.frequency.value = 320;

    this.mid = ctx.createBiquadFilter();
    this.mid.type = "peaking";
    this.mid.frequency.value = 1000;
    this.mid.Q.value = 0.8;

    this.high = ctx.createBiquadFilter();
    this.high.type = "highshelf";
    this.high.frequency.value = 3200;

    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 20000;

    this.userGain = ctx.createGain();
    this.userGain.gain.value = 0.9;

    this.crossGain = ctx.createGain();
    this.crossGain.gain.value = id === "a" ? 1 : 0;

    this.source
      .connect(this.low)
      .connect(this.mid)
      .connect(this.high)
      .connect(this.filter)
      .connect(this.userGain)
      .connect(this.crossGain)
      .connect(masterGain);

    this.track = null;
    this.objectUrl = null;
  }

  load(track, startTime = null) {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.track = track;
    if (track.file) {
      this.objectUrl = URL.createObjectURL(track.file);
      this.audio.src = this.objectUrl;
    }
    this.audio.load();
    this.filter.frequency.value = 20000;

    const target = startTime !== null ? startTime : (track.analysis?.cueIn || 0);
    if (target > 0) {
      const seekNow = () => {
        try {
          if (isFinite(this.audio.duration)) {
            this.audio.currentTime = Math.min(target, Math.max(0, this.audio.duration - 2));
          } else {
            this.audio.currentTime = target;
          }
        } catch (e) {}
      };
      if (this.audio.readyState >= 1) {
        seekNow();
      } else {
        this.audio.addEventListener("loadedmetadata", seekNow, { once: true });
      }
    }
  }

  async play() {
    if (this.ctx.state === "suspended") await this.ctx.resume();
    return this.audio.play();
  }

  pause() {
    this.audio.pause();
  }

  isPlaying() {
    return !this.audio.paused && !this.audio.ended;
  }
}

class DJAudioEngine {
  constructor() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.9;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    this.deckA = new DeckChannel(this.ctx, this.masterGain, "a");
    this.deckB = new DeckChannel(this.ctx, this.masterGain, "b");
  }

  setCrossfader(val) {
    const x = (val + 1) / 2;
    this.deckA.crossGain.gain.setTargetAtTime(Math.cos(x * 0.5 * Math.PI), this.ctx.currentTime, 0.02);
    this.deckB.crossGain.gain.setTargetAtTime(Math.sin(x * 0.5 * Math.PI), this.ctx.currentTime, 0.02);
  }

  getEnergyMetrics() {
    this.analyser.getByteFrequencyData(this.freqData);
    let total = 0, bass = 0;
    const len = this.freqData.length;
    for (let i = 0; i < len; i++) {
      total += this.freqData[i];
      if (i < 12) bass += this.freqData[i];
    }
    return {
      energy: total / (len * 255),
      bass: bass / (12 * 255),
      data: this.freqData
    };
  }
}
