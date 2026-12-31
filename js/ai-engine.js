/**
 * Mini DJ AI Analyzer
 * Runs client-side using Web Audio API to inspect each song:
 * - Estimates BPM (tempo)
 * - Detects active intro start (skips dead silence)
 * - Detects peak DROP / CHORUS & multiple high-energy HOT CUE entry points
 * - Detects best mix-out cue point (energy drop near end)
 * - Generates waveform peaks for instant visualization
 */
class MiniDJAI {
  constructor() {
    this.offlineCtx = null;
  }

  async analyzeFile(file) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const buffer = await ctx.decodeAudioData(arrayBuffer);
      ctx.close();

      const channel = buffer.getChannelData(0);
      const sampleRate = buffer.sampleRate;
      const duration = buffer.duration;

      // 1. Waveform peaks (160 bars)
      const bars = 160;
      const blockSize = Math.floor(channel.length / bars);
      const peaks = [];
      for (let i = 0; i < bars; i++) {
        let sum = 0;
        const start = i * blockSize;
        const step = Math.max(1, Math.floor(blockSize / 64));
        for (let j = 0; j < blockSize; j += step) {
          sum += Math.abs(channel[start + j] || 0);
        }
        peaks.push(Math.min(1, (sum / (blockSize / step)) * 2.2));
      }

      // 2. Skip leading silence for clean intro start
      let cueIn = 0;
      for (let i = 0; i < channel.length; i += 256) {
        if (Math.abs(channel[i]) > 0.04) {
          cueIn = Math.max(0, i / sampleRate - 0.05);
          break;
        }
      }

      // 3. Detect BIGGEST DROP / CHORUS (highest sustained energy jump in 10%-72% of song)
      let dropBar = Math.floor(bars * 0.25);
      let bestScore = -1;
      for (let i = Math.floor(bars * 0.12); i < Math.floor(bars * 0.72); i++) {
        const before = (peaks[i - 2] + peaks[i - 1]) / 2;
        const current = (peaks[i] + (peaks[i + 1] || peaks[i]) + (peaks[i + 2] || peaks[i])) / 3;
        const jump = current - before;
        const score = current * 0.7 + Math.max(0, jump) * 1.4;
        if (score > bestScore) {
          bestScore = score;
          dropBar = i;
        }
      }
      const dropTime = Number(((dropBar / bars) * duration).toFixed(2));

      // 4. Build multiple HOT CUES anywhere across the song (Intro, Build, Drop/Peak, Mid, Bridge)
      const hotCues = [];
      const segments = [
        { label: "INTRO", start: 0.0, end: 0.14 },
        { label: "BUILD", start: 0.15, end: 0.34 },
        { label: "PEAK",  start: 0.35, end: 0.56 },
        { label: "MID",   start: 0.57, end: 0.76 }
      ];
      for (const seg of segments) {
        let bestIdx = Math.floor(seg.start * bars);
        let maxP = -1;
        for (let i = Math.floor(seg.start * bars); i <= Math.floor(seg.end * bars) && i < bars; i++) {
          if (peaks[i] > maxP) {
            maxP = peaks[i];
            bestIdx = i;
          }
        }
        const t = Number(Math.max(cueIn, (bestIdx / bars) * duration).toFixed(2));
        hotCues.push({ label: seg.label, time: t, energy: Number(maxP.toFixed(2)) });
      }

      // 5. Find optimal mix-out point (last 20% energy drop or 6s before end)
      let cueOut = Math.max(cueIn + 5, duration - 6);
      const tailStart = Math.floor(bars * 0.78);
      for (let i = bars - 2; i >= tailStart; i--) {
        if (peaks[i] < 0.22) {
          cueOut = Math.max(cueIn + 5, (i / bars) * duration);
        } else {
          break;
        }
      }

      // 6. Lightweight BPM estimation via peak energy intervals
      const bpm = this.estimateBPM(channel, sampleRate);

      return {
        duration,
        bpm,
        cueIn: Number(cueIn.toFixed(2)),
        dropTime,
        hotCues,
        cueOut: Number(cueOut.toFixed(2)),
        peaks,
        analyzed: true
      };
    } catch (err) {
      return {
        duration: 0,
        bpm: 120,
        cueIn: 0,
        dropTime: 0,
        hotCues: [{ label: "START", time: 0, energy: 0.5 }],
        cueOut: 0,
        peaks: Array.from({ length: 160 }, () => Math.random() * 0.5 + 0.15),
        analyzed: false
      };
    }
  }

  /**
   * Pick WHERE in the song the AI should start playing.
   * Modes: "smart" (drop/best hook), "drop", "random", "mid", "intro"
   */
  pickEntryPoint(analysis, mode = "smart") {
    if (!analysis || !analysis.duration) return { time: 0, label: "START" };

    switch (mode) {
      case "intro":
        return { time: analysis.cueIn || 0, label: "INTRO" };
      case "drop":
        return { time: analysis.dropTime || analysis.cueIn || 0, label: "DROP" };
      case "mid": {
        const midCue = analysis.hotCues?.find(c => c.label === "PEAK" || c.label === "MID");
        return midCue
          ? { time: midCue.time, label: midCue.label }
          : { time: Number((analysis.duration * 0.4).toFixed(2)), label: "MID" };
      }
      case "random": {
        if (analysis.hotCues && analysis.hotCues.length > 0) {
          const pick = analysis.hotCues[Math.floor(Math.random() * analysis.hotCues.length)];
          return { time: pick.time, label: pick.label };
        }
        const t = Math.random() * Math.max(0, analysis.duration - 25);
        return { time: Number(t.toFixed(2)), label: "RANDOM" };
      }
      case "smart":
      default: {
        // Choose between the detected DROP or one of the top high-energy hot cues
        const highCues = (analysis.hotCues || []).filter(c => c.energy >= 0.45 && c.time < analysis.duration - 18);
        if (Math.random() < 0.65 || highCues.length === 0) {
          return { time: analysis.dropTime || analysis.cueIn || 0, label: "AI DROP" };
        }
        const pick = highCues[Math.floor(Math.random() * highCues.length)];
        return { time: pick.time, label: `AI ${pick.label}` };
      }
    }
  }

  estimateBPM(data, sampleRate) {
    const windowSize = Math.floor(sampleRate * 0.05);
    const len = Math.min(data.length, sampleRate * 45);
    const env = [];
    for (let i = 0; i < len; i += windowSize) {
      let energy = 0;
      for (let j = 0; j < windowSize && i + j < len; j += 8) {
        const v = data[i + j];
        energy += v * v;
      }
      env.push(energy);
    }

    const avg = env.reduce((a, b) => a + b, 0) / (env.length || 1);
    const threshold = avg * 1.45;

    const peaks = [];
    for (let i = 1; i < env.length - 1; i++) {
      if (env[i] > threshold && env[i] > env[i - 1] && env[i] > env[i + 1]) {
        if (peaks.length === 0 || i - peaks[peaks.length - 1] > 4) {
          peaks.push(i);
        }
      }
    }

    if (peaks.length < 4) return 120;
    const intervals = [];
    for (let i = 1; i < peaks.length; i++) {
      const sec = (peaks[i] - peaks[i - 1]) * 0.05;
      if (sec >= 0.33 && sec <= 0.95) intervals.push(sec);
    }
    if (intervals.length === 0) return 120;
    intervals.sort((a, b) => a - b);
    const median = intervals[Math.floor(intervals.length / 2)];
    let bpm = Math.round(60 / median);
    while (bpm < 82) bpm *= 2;
    while (bpm > 175) bpm /= 2;
    return bpm;
  }
}
