/**
 * NeuroDJ 3D — Main Studio Controller
 * Connects dual decks, Mini AI analyzer, Auto-DJ smooth mixer,
 * YouTube/Spotify stream deck, and automatic 3D background switching.
 */
(function () {
  const visuals = new Visuals3DEngine("bg-3d-canvas");
  const ai = new MiniDJAI();
  const engine = new DJAudioEngine();

  let queue = [];
  let currentIndex = -1;
  let activeDeck = "a"; // "a" or "b"
  let autoDJ = true;
  let isTransitioning = false;
  let jogAngleA = 0;
  let jogAngleB = 0;

  // DOM helpers
  const $ = id => document.getElementById(id);
  const aiLog = msg => { $("ai-log").textContent = msg; };

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  // Parse YouTube or Spotify URL into embed URL
  function parseStreamURL(url) {
    url = url.trim();
    if (!url) return null;

    // YouTube playlist or video
    if (url.includes("youtube.com") || url.includes("youtu.be")) {
      let listMatch = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
      let vidMatch = url.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
      if (listMatch) {
        return {
          type: "youtube",
          title: `YouTube Playlist (${listMatch[1].slice(0, 8)}...)`,
          embedUrl: `https://www.youtube.com/embed/videoseries?list=${listMatch[1]}&autoplay=1`,
          rawUrl: url
        };
      }
      if (vidMatch) {
        return {
          type: "youtube",
          title: `YouTube Track (${vidMatch[1]})`,
          embedUrl: `https://www.youtube.com/embed/${vidMatch[1]}?autoplay=1`,
          rawUrl: url
        };
      }
    }

    // Spotify playlist / album / track
    if (url.includes("spotify.com")) {
      const m = url.match(/spotify\.com\/(track|playlist|album)\/([a-zA-Z0-9]+)/);
      if (m) {
        return {
          type: "spotify",
          title: `Spotify ${m[1].toUpperCase()} (${m[2].slice(0, 8)}...)`,
          embedUrl: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator&theme=0`,
          rawUrl: url
        };
      }
    }
    return null;
  }

  // Add local audio files
  async function addLocalFiles(fileList) {
    const audioFiles = Array.from(fileList).filter(f =>
      f.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(f.name)
    );
    if (!audioFiles.length) {
      aiLog("No supported audio files found in selection.");
      return;
    }

    const startIdx = queue.length;
    for (const file of audioFiles) {
      const cleanName = file.name.replace(/\.[^/.]+$/, "");
      queue.push({
        id: crypto.randomUUID(),
        title: cleanName,
        type: "local",
        file,
        analysis: null
      });
    }
    renderQueue();
    aiLog(`Added ${audioFiles.length} local tracks. Running Mini AI scan...`);

    // Auto-load first track if idle
    if (currentIndex === -1 && queue.length > 0) {
      await analyzeTrack(0);
      loadTrackToDeck(0, "a", true);
    }

    // Analyze remaining in background
    for (let i = startIdx; i < queue.length; i++) {
      if (!queue[i].analysis) {
        await analyzeTrack(i);
      }
    }
    aiLog(`Mini AI ready! ${queue.length} tracks scanned for smooth mixing.`);
  }

  async function analyzeTrack(idx) {
    const track = queue[idx];
    if (!track || track.type !== "local" || track.analysis) return;
    track.analysis = await ai.analyzeFile(track.file);
    renderQueue();
    if (engine.deckA.track?.id === track.id) updateDeckUI("a", track);
    if (engine.deckB.track?.id === track.id) updateDeckUI("b", track);
  }

  function loadTrackToDeck(idx, deckId, autoPlay = false) {
    const track = queue[idx];
    if (!track) return;
    currentIndex = idx;
    activeDeck = deckId;

    // Switch 3D background automatically on new song!
    visuals.nextScene();

    if (track.type !== "local") {
      // Open YouTube / Spotify stream deck
      $("stream-deck").classList.remove("hidden");
      $("stream-label").textContent = `${track.type.toUpperCase()} STREAM — ${track.title}`;
      $("stream-embed-wrap").innerHTML = `<iframe src="${track.embedUrl}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`;
      aiLog(`Loaded ${track.type.toUpperCase()} stream & switched 3D scene.`);
      renderQueue();
      return;
    }

    const deck = deckId === "a" ? engine.deckA : engine.deckB;
    const entryMode = $("ai-entry-mode") ? $("ai-entry-mode").value : "smart";
    const entry = track.analysis ? ai.pickEntryPoint(track.analysis, entryMode) : { time: 0, label: "START" };
    deck.load(track, entry.time);
    aiLog(`Loaded "${track.title}" at ${entry.label} (${formatTime(entry.time)})!`);
    updateDeckUI(deckId, track);
    drawWaveform(deckId, track.analysis?.peaks || []);

    if (autoPlay) {
      deck.play().catch(() => {});
      engine.setCrossfader(deckId === "a" ? -1 : 1);
      $("crossfader").value = deckId === "a" ? -1 : 1;
    }
    renderQueue();
  }

  function updateDeckUI(deckId, track) {
    $(`title-${deckId}`).textContent = track.title;
    if (track.analysis) {
      $(`bpm-${deckId}`).textContent = `${track.analysis.bpm} BPM`;
      $(`cue-tag-${deckId}`).textContent = `AI Cue: ${formatTime(track.analysis.cueIn)} → ${formatTime(track.analysis.cueOut)}`;
      $(`meta-${deckId}`).textContent = `AI Analyzed • Ready for smooth mix`;
      $(`time-dur-${deckId}`).textContent = formatTime(track.analysis.duration);
    } else {
      $(`bpm-${deckId}`).textContent = `-- BPM`;
      $(`meta-${deckId}`).textContent = `Scanning...`;
    }
  }

  function drawWaveform(deckId, peaks) {
    const canvas = $(`wave-${deckId}`);
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!peaks.length) return;
    const color = deckId === "a" ? "#00f0ff" : "#ff2e97";
    const barW = w / peaks.length;
    ctx.fillStyle = color;
    peaks.forEach((p, i) => {
      const bh = Math.max(4, p * (h - 10));
      ctx.globalAlpha = 0.72;
      ctx.fillRect(i * barW, (h - bh) / 2, Math.max(1.5, barW - 1), bh);
    });
    ctx.globalAlpha = 1;
  }

  // Smooth AI Transition to next song from ANY point
  async function smoothMixNext(targetIndex = null) {
    if (isTransitioning || queue.length === 0) return;

    const nextIdx = targetIndex !== null ? targetIndex : (currentIndex + 1) % queue.length;
    const nextTrack = queue[nextIdx];
    if (!nextTrack) return;

    // Stream track shortcut
    if (nextTrack.type !== "local") {
      engine.deckA.pause();
      engine.deckB.pause();
      loadTrackToDeck(nextIdx, activeDeck, false);
      return;
    }

    isTransitioning = true;
    const fromId = activeDeck;
    const toId = fromId === "a" ? "b" : "a";
    const fromDeck = fromId === "a" ? engine.deckA : engine.deckB;
    const toDeck = toId === "a" ? engine.deckA : engine.deckB;

    if (!nextTrack.analysis) await analyzeTrack(nextIdx);

    // Load next track onto standby deck from ANY AI-selected entry point (not just start!)
    const entryMode = $("ai-entry-mode") ? $("ai-entry-mode").value : "smart";
    const entry = ai.pickEntryPoint(nextTrack.analysis, entryMode);
    toDeck.load(nextTrack, entry.time);
    updateDeckUI(toId, nextTrack);
    drawWaveform(toId, nextTrack.analysis?.peaks || []);

    // Smart BPM tempo match
    const style = $("mix-style").value;
    if (style === "smart" && fromDeck.track?.analysis?.bpm && nextTrack.analysis?.bpm) {
      const ratio = Math.min(1.12, Math.max(0.88, fromDeck.track.analysis.bpm / nextTrack.analysis.bpm));
      toDeck.audio.playbackRate = ratio;
      $(`rate-${toId}`).value = ratio.toFixed(2);
      $(`rate-val-${toId}`).textContent = `${ratio.toFixed(2)}x`;
    }

    await toDeck.play().catch(() => {});

    // Trigger NEW 3D background right as the transition begins!
    visuals.nextScene();

    const durationSec = style === "fast" ? 0.65 : parseFloat($("mix-duration").value);
    aiLog(`AI Mixing → "${nextTrack.title}" @ ${entry.label} (${formatTime(entry.time)}) • ${durationSec.toFixed(1)}s ${style} + New 3D Scene!`);

    const steps = 32;
    const stepMs = (durationSec * 1000) / steps;
    const startCf = fromId === "a" ? -1 : 1;
    const endCf = toId === "a" ? -1 : 1;

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const cf = startCf + (endCf - startCf) * t;
      engine.setCrossfader(cf);
      $("crossfader").value = cf.toFixed(2);

      // Bass swap / filter sweep on outgoing deck
      if (style === "smart" || style === "filter") {
        fromDeck.low.gain.value = -16 * t;
        fromDeck.filter.frequency.value = 20000 - t * 18500;
      }
      await new Promise(r => setTimeout(r, stepMs));
    }

    // Reset outgoing deck cleanly
    fromDeck.pause();
    fromDeck.low.gain.value = 0;
    fromDeck.filter.frequency.value = 20000;

    // Gradually relax incoming track playbackRate back to 1.0x
    toDeck.audio.playbackRate = 1.0;
    $(`rate-${toId}`).value = 1;
    $(`rate-val-${toId}`).textContent = "1.00x";

    currentIndex = nextIdx;
    activeDeck = toId;
    isTransitioning = false;
    renderQueue();
  }

  // Render Playlist Queue
  function renderQueue() {
    const list = $("queue-list");
    $("queue-count").textContent = queue.length;
    if (!queue.length) {
      list.innerHTML = `<div class="queue-empty">Drop audio files/folders here or click <strong>Add Local Folder</strong> / paste a YouTube or Spotify URL.</div>`;
      return;
    }

    list.innerHTML = queue.map((t, i) => `
      <div class="queue-item ${i === currentIndex ? "active" : ""}">
        <div class="q-info">
          <div class="q-title">${t.title}</div>
          <div class="q-meta">
            ${t.type === "local"
              ? (t.analysis ? `${t.analysis.bpm} BPM • ${formatTime(t.analysis.duration)}` : "AI Scanning...")
              : "External Stream Deck"}
          </div>
        </div>
        <span class="q-badge ${t.type}">${t.type}</span>
        <div class="q-btns">
          <button class="btn-mini" onclick="window._djMixTo(${i})">MIX</button>
          <button class="btn-mini" onclick="window._djLoad(${i}, 'a')">A</button>
          <button class="btn-mini" onclick="window._djLoad(${i}, 'b')">B</button>
        </div>
      </div>
    `).join("");
  }

  window._djMixTo = idx => smoothMixNext(idx);
  window._djLoad = (idx, deckId) => loadTrackToDeck(idx, deckId, true);

  // Event Listeners
  $("folder-input").addEventListener("change", e => addLocalFiles(e.target.files));
  $("files-input").addEventListener("change", e => addLocalFiles(e.target.files));

  $("btn-add-url").addEventListener("click", () => {
    const parsed = parseStreamURL($("stream-url").value);
    if (!parsed) {
      aiLog("Please paste a valid YouTube or Spotify track/playlist URL.");
      return;
    }
    queue.push({ id: crypto.randomUUID(), ...parsed });
    $("stream-url").value = "";
    renderQueue();
    loadTrackToDeck(queue.length - 1, activeDeck, false);
  });

  $("btn-close-stream").addEventListener("click", () => {
    $("stream-deck").classList.add("hidden");
    $("stream-embed-wrap").innerHTML = "";
  });

  $("btn-next-scene").addEventListener("click", () => visuals.nextScene());
  $("btn-smart-next").addEventListener("click", () => smoothMixNext());

  $("btn-auto-dj").addEventListener("click", () => {
    autoDJ = !autoDJ;
    const btn = $("btn-auto-dj");
    btn.classList.toggle("active", autoDJ);
    btn.innerHTML = `<span class="dot"></span> AUTO-DJ AI: ${autoDJ ? "ON" : "OFF"}`;
  });

  $("btn-analyze-all").addEventListener("click", async () => {
    aiLog("Scanning all queued local songs with Mini AI...");
    for (let i = 0; i < queue.length; i++) await analyzeTrack(i);
    aiLog("All local tracks analyzed and ready.");
  });

  $("btn-shuffle").addEventListener("click", () => {
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    renderQueue();
  });

  $("btn-clear").addEventListener("click", () => {
    engine.deckA.pause();
    engine.deckB.pause();
    queue = [];
    currentIndex = -1;
    renderQueue();
  });

  $("crossfader").addEventListener("input", e => engine.setCrossfader(parseFloat(e.target.value)));
  $("mix-duration").addEventListener("input", e => $("mix-dur-val").textContent = `${parseFloat(e.target.value).toFixed(1)}s`);
  $("master-vol").addEventListener("input", e => {
    const v = parseFloat(e.target.value);
    engine.masterGain.gain.value = v;
    $("master-vol-val").textContent = `${Math.round(v * 100)}%`;
  });

  // Wire Deck A & B Controls
  ["a", "b"].forEach(id => {
    const deck = id === "a" ? engine.deckA : engine.deckB;
    $(`play-${id}`).addEventListener("click", () => {
      if (deck.isPlaying()) deck.pause();
      else deck.play().catch(() => {});
    });
    $(`cue-${id}`).addEventListener("click", () => {
      if (deck.track?.analysis) {
        const entry = ai.pickEntryPoint(deck.track.analysis, "random");
        deck.audio.currentTime = entry.time;
        aiLog(`Deck ${id.toUpperCase()} jumped to ${entry.label} (${formatTime(entry.time)})`);
      } else {
        deck.audio.currentTime = 0;
      }
    });
    $(`sync-${id}`).addEventListener("click", () => {
      const other = id === "a" ? engine.deckB : engine.deckA;
      if (deck.track?.analysis?.bpm && other.track?.analysis?.bpm) {
        const r = Math.min(1.25, Math.max(0.75, other.track.analysis.bpm / deck.track.analysis.bpm));
        deck.audio.playbackRate = r;
        $(`rate-${id}`).value = r.toFixed(2);
        $(`rate-val-${id}`).textContent = `${r.toFixed(2)}x`;
        aiLog(`Synced Deck ${id.toUpperCase()} to ${other.track.analysis.bpm} BPM.`);
      }
    });
    $(`rate-${id}`).addEventListener("input", e => {
      const v = parseFloat(e.target.value);
      deck.audio.playbackRate = v;
      $(`rate-val-${id}`).textContent = `${v.toFixed(2)}x`;
    });
    $(`eq-low-${id}`).addEventListener("input", e => deck.low.gain.value = parseFloat(e.target.value));
    $(`eq-mid-${id}`).addEventListener("input", e => deck.mid.gain.value = parseFloat(e.target.value));
    $(`eq-high-${id}`).addEventListener("input", e => deck.high.gain.value = parseFloat(e.target.value));
    $(`vol-${id}`).addEventListener("input", e => deck.userGain.gain.value = parseFloat(e.target.value));
    $(`seek-${id}`).addEventListener("input", e => {
      if (deck.audio.duration) deck.audio.currentTime = (parseFloat(e.target.value) / 100) * deck.audio.duration;
    });
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", e => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
    if (e.code === "KeyN" || e.code === "Space") {
      e.preventDefault();
      smoothMixNext();
    } else if (e.code === "KeyV") {
      visuals.nextScene();
    } else if (e.code === "KeyA") {
      engine.deckA.isPlaying() ? engine.deckA.pause() : engine.deckA.play();
    } else if (e.code === "KeyB") {
      engine.deckB.isPlaying() ? engine.deckB.pause() : engine.deckB.play();
    }
  });

  // Drag & Drop support on window
  window.addEventListener("dragover", e => e.preventDefault());
  window.addEventListener("drop", e => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) addLocalFiles(e.dataTransfer.files);
  });

  // Master Spectrum Visualizer + Deck Progress + Auto-DJ Monitor Loop
  const specCanvas = $("master-spectrum");
  const specCtx = specCanvas.getContext("2d");

  function uiLoop() {
    requestAnimationFrame(uiLoop);

    // Audio metrics -> 3D Background
    const { energy, bass, data } = engine.getEnergyMetrics();
    visuals.setAudioEnergy(energy, bass);

    // Draw master spectrum
    const w = specCanvas.width, h = specCanvas.height;
    specCtx.clearRect(0, 0, w, h);
    const bars = 28;
    const bw = w / bars;
    for (let i = 0; i < bars; i++) {
      const val = data[i * 2] / 255;
      const bh = Math.max(3, val * h);
      const grad = specCtx.createLinearGradient(0, h, 0, h - bh);
      grad.addColorStop(0, "#00f0ff");
      grad.addColorStop(0.55, "#9b5cff");
      grad.addColorStop(1, "#ff2e97");
      specCtx.fillStyle = grad;
      specCtx.fillRect(i * bw + 1, h - bh, bw - 2, bh);
    }

    // Update deck timers & jog wheels
    [["a", engine.deckA], ["b", engine.deckB]].forEach(([id, deck]) => {
      const playing = deck.isPlaying();
      const st = $(`status-${id}`);
      st.textContent = playing ? "PLAYING" : "IDLE";
      st.classList.toggle("playing", playing);
      $(`play-${id}`).textContent = playing ? "❚❚ PAUSE" : "▶ PLAY";

      if (playing) {
        if (id === "a") {
          jogAngleA += 1.6 + bass * 2;
          $(`jog-a`).style.transform = `rotate(${jogAngleA}deg)`;
        } else {
          jogAngleB += 1.6 + bass * 2;
          $(`jog-b`).style.transform = `rotate(${jogAngleB}deg)`;
        }
      }

      if (deck.audio.duration) {
        const curr = deck.audio.currentTime;
        const dur = deck.audio.duration;
        $(`time-curr-${id}`).textContent = formatTime(curr);
        $(`time-dur-${id}`).textContent = formatTime(dur);
        $(`seek-${id}`).value = ((curr / dur) * 100).toFixed(1);

        // Auto-DJ trigger at AI Cue-Out point
        if (
          autoDJ &&
          !isTransitioning &&
          playing &&
          id === activeDeck &&
          queue.length > 1
        ) {
          const cueOut = deck.track?.analysis?.cueOut || (dur - 5);
          if (curr >= cueOut) {
            smoothMixNext();
          }
        }
      }
    });
  }

  uiLoop();
})();
