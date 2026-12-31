# NeuroDJ 3D — Smart AI Dual-Deck DJ Website

A sleek, browser-based DJ studio built with **HTML, CSS, JavaScript, Web Audio API, and Three.js**.

## Features
- **Local Folder / Multi-File Loader**: Add an entire music folder or drag-and-drop MP3/WAV/OGG/M4A/FLAC files.
- **YouTube & Spotify Playlist/Track Support**: Paste any YouTube or Spotify track/playlist URL to load it directly into the integrated stream deck.
- **Dual-Deck DJ Mixer (Deck A & Deck B)**: Play/pause, cue, BPM sync, pitch/speed control, 3-band EQ (Low/Mid/High), crossfader, and live master spectrum visualizer.
- **Mini Client-Side AI Analyzer**: Automatically scans each local song to detect:
  - Estimated **BPM**
  - Optimal **Cue-In** point (skips leading silence)
  - Optimal **Cue-Out** mix point (for smooth Auto-DJ transitions)
  - Full waveform visualization
- **Smooth & Fast Next-Song Transitions**: Hit **Smooth Next** (or press `Space` / `N`) at *any* point in a song for an instant beat/tempo-matched EQ-swap or filter-sweep mix into the next track.
- **6 Audio-Reactive 3D Backgrounds**: Automatically switches to a brand-new 3D environment whenever the next song plays!
  1. Neon Warp Tunnel
  2. Cyber Grid Horizon
  3. Quantum Particle Sphere
  4. Starfield Hyperdrive
  5. Liquid Wave Mesh
  6. Geometric Vortex Rings

## How to Run
1. Extract the ZIP file.
2. Open `index.html` in Google Chrome, Edge, Firefox, or Safari.
3. Click **Add Local Folder** to load your songs (or paste a YouTube/Spotify URL).
4. Press **N** or **Space** anytime to trigger a smooth AI DJ mix + new 3D background!

*(Note: An internet connection is only required to load Three.js from CDN and YouTube/Spotify embeds; if offline, a built-in 2D reactive visual fallback kicks in automatically.)*
