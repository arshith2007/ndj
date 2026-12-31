/**
 * NeuroDJ 3D Background Engine
 * Uses Three.js to render 6 distinct audio-reactive 3D club environments.
 * Automatically switches to a new 3D scene whenever the next song plays!
 */
class Visuals3DEngine {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.sceneIndex = 0;
    this.energy = 0;
    this.bass = 0;
    this.clock = 0;
    this.sceneNames = [
      "Neon Warp Tunnel",
      "Cyber Grid Horizon",
      "Quantum Particle Sphere",
      "Starfield Hyperdrive",
      "Liquid Wave Mesh",
      "Geometric Vortex Rings"
    ];

    this.hasThree = typeof THREE !== "undefined";
    if (this.hasThree) {
      this.initThree();
    } else {
      this.initFallback2D();
    }
    this.animate();
  }

  initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      70,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    this.camera.position.z = 26;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.buildScene(this.sceneIndex);

    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  clearGroup() {
    while (this.group.children.length > 0) {
      const obj = this.group.children[0];
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
      this.group.remove(obj);
    }
  }

  buildScene(index) {
    this.sceneIndex = index % this.sceneNames.length;
    const label = document.getElementById("current-scene-name");
    if (label) label.textContent = this.sceneNames[this.sceneIndex];

    if (!this.hasThree) return;
    this.clearGroup();
    this.scene.fog = new THREE.FogExp2(0x060712, 0.018);

    const palettes = [
      [0x00f0ff, 0xff2e97],
      [0x9b5cff, 0x22ffa8],
      [0xff9900, 0xff00aa],
      [0x00ccff, 0x6644ff],
      [0x22ffa8, 0x00b8ff],
      [0xff2e97, 0xffea00]
    ];
    const [c1, c2] = palettes[this.sceneIndex];

    switch (this.sceneIndex) {
      case 0: {
        // Neon Warp Tunnel
        this.camera.position.set(0, 0, 28);
        for (let i = 0; i < 24; i++) {
          const geo = new THREE.TorusGeometry(10 + (i % 3) * 0.6, 0.14, 12, 64);
          const mat = new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? c1 : c2,
            transparent: true,
            opacity: 0.78
          });
          const ring = new THREE.Mesh(geo, mat);
          ring.position.z = -i * 6;
          this.group.add(ring);
        }
        break;
      }
      case 1: {
        // Cyber Grid Horizon
        this.camera.position.set(0, 7, 26);
        const grid = new THREE.GridHelper(160, 48, c1, c2);
        grid.position.y = -6;
        this.group.add(grid);

        const sunGeo = new THREE.SphereGeometry(7.5, 32, 32);
        const sunMat = new THREE.MeshBasicMaterial({ color: c2, wireframe: true });
        const sun = new THREE.Mesh(sunGeo, sunMat);
        sun.position.set(0, 6, -38);
        this.group.add(sun);
        break;
      }
      case 2: {
        // Quantum Particle Sphere
        this.camera.position.set(0, 0, 26);
        const count = 1800;
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const r = 10 + Math.random() * 5;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
          pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
          pos[i * 3 + 2] = r * Math.cos(phi);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ color: c1, size: 0.24 });
        this.group.add(new THREE.Points(geo, mat));

        const inner = new THREE.Mesh(
          new THREE.IcosahedronGeometry(5.5, 1),
          new THREE.MeshBasicMaterial({ color: c2, wireframe: true })
        );
        this.group.add(inner);
        break;
      }
      case 3: {
        // Starfield Hyperdrive
        this.camera.position.set(0, 0, 30);
        const count = 2200;
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          pos[i * 3] = (Math.random() - 0.5) * 90;
          pos[i * 3 + 1] = (Math.random() - 0.5) * 90;
          pos[i * 3 + 2] = (Math.random() - 0.5) * 140;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ color: c1, size: 0.28 });
        this.group.add(new THREE.Points(geo, mat));
        break;
      }
      case 4: {
        // Liquid Wave Mesh
        this.camera.position.set(0, 11, 28);
        const geo = new THREE.PlaneGeometry(75, 75, 42, 42);
        const mat = new THREE.MeshBasicMaterial({
          color: c1,
          wireframe: true,
          transparent: true,
          opacity: 0.72
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2.3;
        mesh.position.y = -4;
        mesh.userData.basePos = geo.attributes.position.array.slice();
        this.group.add(mesh);
        break;
      }
      case 5: {
        // Geometric Vortex Rings
        this.camera.position.set(0, 0, 28);
        for (let i = 0; i < 16; i++) {
          const geo = new THREE.OctahedronGeometry(2.5 + i * 0.9, 0);
          const mat = new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? c1 : c2,
            wireframe: true,
            transparent: true,
            opacity: 0.55
          });
          const obj = new THREE.Mesh(geo, mat);
          obj.rotation.set(i * 0.2, i * 0.3, 0);
          this.group.add(obj);
        }
        break;
      }
    }
  }

  nextScene() {
    const next = (this.sceneIndex + 1) % this.sceneNames.length;
    this.buildScene(next);
  }

  setAudioEnergy(energy, bass) {
    this.energy = energy;
    this.bass = bass;
  }

  initFallback2D() {
    this.ctx = this.canvas.getContext("2d");
    const resize = () => {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    this.clock += 0.016 + this.energy * 0.03;

    if (!this.hasThree) {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.fillStyle = "rgba(6, 7, 18, 0.22)";
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      const r = 80 + this.bass * 120;
      ctx.strokeStyle = this.sceneIndex % 2 === 0 ? "#00f0ff" : "#ff2e97";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    const pulse = 1 + this.bass * 0.28;

    switch (this.sceneIndex) {
      case 0: // Tunnel
        this.group.children.forEach((ring, i) => {
          ring.position.z += 0.45 + this.energy * 1.4;
          if (ring.position.z > 28) ring.position.z = -116;
          ring.rotation.z += 0.008 * (i % 2 === 0 ? 1 : -1);
          ring.scale.setScalar(pulse);
        });
        break;
      case 1: // Grid
        this.group.children[0].position.z = (this.clock * 12) % 3.33;
        this.group.children[1].rotation.y += 0.01 + this.energy * 0.03;
        this.group.children[1].scale.setScalar(pulse);
        break;
      case 2: // Particle Sphere
        this.group.rotation.y += 0.006 + this.energy * 0.02;
        this.group.rotation.x += 0.003;
        this.group.scale.setScalar(0.95 + this.bass * 0.32);
        break;
      case 3: { // Starfield
        const pts = this.group.children[0];
        const arr = pts.geometry.attributes.position.array;
        for (let i = 2; i < arr.length; i += 3) {
          arr[i] += 0.6 + this.energy * 2.8;
          if (arr[i] > 35) arr[i] = -105;
        }
        pts.geometry.attributes.position.needsUpdate = true;
        this.group.rotation.z += 0.002 + this.bass * 0.01;
        break;
      }
      case 4: { // Wave Mesh
        const mesh = this.group.children[0];
        const pos = mesh.geometry.attributes.position;
        const base = mesh.userData.basePos;
        for (let i = 0; i < pos.count; i++) {
          const x = base[i * 3];
          const y = base[i * 3 + 1];
          const wave = Math.sin(x * 0.22 + this.clock * 2.5) * Math.cos(y * 0.22 + this.clock * 2.2);
          pos.setZ(i, wave * (2.2 + this.bass * 4.5));
        }
        pos.needsUpdate = true;
        break;
      }
      case 5: // Vortex
        this.group.children.forEach((obj, i) => {
          obj.rotation.x += 0.005 + (i % 3) * 0.002 + this.energy * 0.015;
          obj.rotation.y += 0.008;
          obj.scale.setScalar(0.95 + this.bass * 0.25);
        });
        break;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
