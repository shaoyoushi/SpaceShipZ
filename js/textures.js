/* ============================================================
   SpaceShipZ — Procedural PBR Textures & Environment Map
   Generates brushed aerospace metal, cratered rock, gas giant
   clouds, planetary rings, hazard plating, MFD cockpit screens,
   and volumetric particle sprites with zero external assets.
   ============================================================ */

class TextureFactory {
  constructor(renderer) {
    this.renderer = renderer;
    this.cache = {};
  }

  _createCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return { canvas: c, ctx: c.getContext('2d') };
  }

  _hash2D(x, y, seed = 1) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  // Procedural space reflection environment map for metallic & glass PBR materials
  getSpaceEnvMap() {
    if (this.cache.envMap) return this.cache.envMap;

    const faces = [];
    for (let f = 0; f < 6; f++) {
      const { canvas, ctx } = this._createCanvas(256, 256);
      // Deep space gradient
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      if (f === 2) {
        grad.addColorStop(0, '#0a1628');
        grad.addColorStop(1, '#1a2f4d');
      } else if (f === 3) {
        grad.addColorStop(0, '#040711');
        grad.addColorStop(1, '#091224');
      } else {
        grad.addColorStop(0, '#060c1a');
        grad.addColorStop(0.5, '#0f213d');
        grad.addColorStop(1, '#050814');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // Sun specular hotspot on +X/+Y/+Z faces
      if (f === 0 || f === 2 || f === 4) {
        const sunG = ctx.createRadialGradient(180, 72, 2, 180, 72, 110);
        sunG.addColorStop(0, 'rgba(255, 248, 232, 0.95)');
        sunG.addColorStop(0.2, 'rgba(186, 230, 253, 0.45)');
        sunG.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sunG;
        ctx.fillRect(0, 0, 256, 256);
      }

      // Cool blue nebula reflection band
      const nebG = ctx.createRadialGradient(80, 170, 10, 80, 170, 140);
      nebG.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
      nebG.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = nebG;
      ctx.fillRect(0, 0, 256, 256);

      // Crisp stars in reflection
      for (let i = 0; i < 65; i++) {
        const sx = this._hash2D(i, f, 11) * 256;
        const sy = this._hash2D(i, f, 29) * 256;
        const r = 0.6 + this._hash2D(i, f, 43) * 1.4;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      faces.push(canvas);
    }

    const cubeTex = new THREE.CubeTexture(faces);
    cubeTex.needsUpdate = true;

    let envTexture = cubeTex;
    if (this.renderer && typeof THREE.PMREMGenerator === 'function') {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileCubemapShader();
      envTexture = pmrem.fromCubemap(cubeTex).texture;
      cubeTex.dispose();
      pmrem.dispose();
    }

    this.cache.envMap = envTexture;
    return envTexture;
  }

  // Aerospace brushed titanium hull panels (albedo + bump)
  getHullMaps(baseHex = '#cbd5e1', panelHex = '#94a3b8', accentHex = '#0284c7') {
    const key = `hull_${baseHex}_${panelHex}_${accentHex}`;
    if (this.cache[key]) return this.cache[key];

    const size = 512;
    const col = this._createCanvas(size, size);
    const bump = this._createCanvas(size, size);

    // Base fill
    col.ctx.fillStyle = baseHex;
    col.ctx.fillRect(0, 0, size, size);
    bump.ctx.fillStyle = '#808080';
    bump.ctx.fillRect(0, 0, size, size);

    // Brushed metal horizontal micro-streaks
    for (let y = 0; y < size; y += 2) {
      const v = this._hash2D(y, 1, 7);
      col.ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
      col.ctx.fillRect(0, y, size, 1.5);
      bump.ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
      bump.ctx.fillRect(0, y, size, 1.5);
    }

    // Sub-panel tonal variation
    const panels = [
      [16, 16, 224, 150],
      [256, 16, 240, 210],
      [16, 182, 160, 145],
      [192, 182, 304, 145],
      [16, 342, 280, 152],
      [312, 342, 184, 152],
    ];

    panels.forEach(([x, y, w, h], idx) => {
      col.ctx.fillStyle = idx % 2 === 0 ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.05)';
      col.ctx.fillRect(x, y, w, h);

      // Recessed panel seam lines
      col.ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      col.ctx.lineWidth = 2.5;
      col.ctx.strokeRect(x, y, w, h);

      // Subtle beveled highlight on seam
      col.ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      col.ctx.lineWidth = 1;
      col.ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

      bump.ctx.strokeStyle = '#202020';
      bump.ctx.lineWidth = 3;
      bump.ctx.strokeRect(x, y, w, h);

      // Corner rivets
      const rivets = [
        [x + 8, y + 8],
        [x + w - 8, y + 8],
        [x + 8, y + h - 8],
        [x + w - 8, y + h - 8],
      ];
      rivets.forEach(([rx, ry]) => {
        col.ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
        col.ctx.beginPath();
        col.ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
        col.ctx.fill();

        bump.ctx.fillStyle = '#c8c8c8';
        bump.ctx.beginPath();
        bump.ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
        bump.ctx.fill();
      });
    });

    // Subtle accent racing/squadron stripe & radiator vent slits
    col.ctx.fillStyle = accentHex;
    col.ctx.globalAlpha = 0.72;
    col.ctx.fillRect(0, 240, size, 16);
    col.ctx.globalAlpha = 1;

    for (let i = 0; i < 6; i++) {
      col.ctx.fillStyle = 'rgba(10, 15, 28, 0.65)';
      col.ctx.fillRect(36 + i * 16, 40, 8, 36);
      bump.ctx.fillStyle = '#151515';
      bump.ctx.fillRect(36 + i * 16, 40, 8, 36);
    }

    // Subtle battle weathering / grit
    for (let i = 0; i < 420; i++) {
      const gx = this._hash2D(i, 3, 19) * size;
      const gy = this._hash2D(i, 7, 23) * size;
      const gw = 1 + this._hash2D(i, 9, 31) * 8;
      col.ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
      col.ctx.fillRect(gx, gy, gw, 1.5);
    }

    const map = new THREE.CanvasTexture(col.canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bump.canvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

    const result = { map, bumpMap };
    this.cache[key] = result;
    return result;
  }

  // Cratered rocky asteroid texture + bump map
  getAsteroidMaps(variant = 0) {
    const key = `asteroid_${variant}`;
    if (this.cache[key]) return this.cache[key];

    const size = 512;
    const col = this._createCanvas(size, size);
    const bump = this._createCanvas(size, size);

    const palettes = [
      { base: '#595652', dark: '#2d2b28', light: '#8a857e' }, // Silicate rock
      { base: '#4a4f57', dark: '#23272e', light: '#7b828e' }, // Iron-nickel
      { base: '#635347', dark: '#30261f', light: '#917d6e' }, // Dusty regolith
    ];
    const pal = palettes[variant % palettes.length];

    col.ctx.fillStyle = pal.base;
    col.ctx.fillRect(0, 0, size, size);
    bump.ctx.fillStyle = '#808080';
    bump.ctx.fillRect(0, 0, size, size);

    // Layered mineral patches & rocky grain
    for (let i = 0; i < 950; i++) {
      const x = this._hash2D(i, variant, 3) * size;
      const y = this._hash2D(i, variant, 7) * size;
      const r = 2 + this._hash2D(i, variant, 13) * 24;
      const isLight = this._hash2D(i, variant, 17) > 0.5;
      col.ctx.fillStyle = isLight ? pal.light : pal.dark;
      col.ctx.globalAlpha = 0.09 + this._hash2D(i, variant, 21) * 0.14;
      col.ctx.beginPath();
      col.ctx.arc(x, y, r, 0, Math.PI * 2);
      col.ctx.fill();

      bump.ctx.fillStyle = isLight ? '#b4b4b4' : '#4a4a4a';
      bump.ctx.globalAlpha = 0.16;
      bump.ctx.beginPath();
      bump.ctx.arc(x, y, r, 0, Math.PI * 2);
      bump.ctx.fill();
    }
    col.ctx.globalAlpha = 1;
    bump.ctx.globalAlpha = 1;

    // Impact craters with bright raised rims and dark bowls
    const craterCount = 26;
    for (let i = 0; i < craterCount; i++) {
      const cx = this._hash2D(i, variant + 5, 41) * size;
      const cy = this._hash2D(i, variant + 5, 53) * size;
      const cr = 10 + this._hash2D(i, variant + 5, 67) * 34;

      // Crater bowl
      const cg = col.ctx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr);
      cg.addColorStop(0, 'rgba(18, 16, 15, 0.58)');
      cg.addColorStop(0.72, 'rgba(28, 26, 24, 0.35)');
      cg.addColorStop(0.92, 'rgba(215, 205, 195, 0.28)');
      cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      col.ctx.fillStyle = cg;
      col.ctx.beginPath();
      col.ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      col.ctx.fill();

      const bg = bump.ctx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr);
      bg.addColorStop(0, 'rgba(20, 20, 20, 0.85)');
      bg.addColorStop(0.7, 'rgba(55, 55, 55, 0.55)');
      bg.addColorStop(0.9, 'rgba(235, 235, 235, 0.72)');
      bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
      bump.ctx.fillStyle = bg;
      bump.ctx.beginPath();
      bump.ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      bump.ctx.fill();
    }

    const map = new THREE.CanvasTexture(col.canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bump.canvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

    const result = { map, bumpMap };
    this.cache[key] = result;
    return result;
  }

  // Industrial weathered space station steel + hazard chevron stripes
  getIndustrialMaps() {
    if (this.cache.industrial) return this.cache.industrial;

    const size = 512;
    const col = this._createCanvas(size, size);
    const bump = this._createCanvas(size, size);

    col.ctx.fillStyle = '#252f3f';
    col.ctx.fillRect(0, 0, size, size);
    bump.ctx.fillStyle = '#808080';
    bump.ctx.fillRect(0, 0, size, size);

    // Ribbed armored girder segments
    for (let y = 0; y < size; y += 64) {
      col.ctx.fillStyle = y % 128 === 0 ? '#1e293b' : '#2b3749';
      col.ctx.fillRect(0, y, size, 60);
      col.ctx.fillStyle = '#0f172a';
      col.ctx.fillRect(0, y + 60, size, 4);

      bump.ctx.fillStyle = '#242424';
      bump.ctx.fillRect(0, y + 60, size, 4);
      bump.ctx.fillStyle = '#a8a8a8';
      bump.ctx.fillRect(0, y + 4, size, 2);
    }

    // Diagonal yellow/charcoal hazard stripe band at top and bottom
    const drawHazardBand = (yStart, h) => {
      col.ctx.save();
      col.ctx.beginPath();
      col.ctx.rect(0, yStart, size, h);
      col.ctx.clip();
      col.ctx.fillStyle = '#d97706';
      col.ctx.fillRect(0, yStart, size, h);
      col.ctx.fillStyle = '#111827';
      for (let x = -h; x < size + h; x += 48) {
        col.ctx.beginPath();
        col.ctx.moveTo(x, yStart + h);
        col.ctx.lineTo(x + 24, yStart + h);
        col.ctx.lineTo(x + 24 + h, yStart);
        col.ctx.lineTo(x + h, yStart);
        col.ctx.closePath();
        col.ctx.fill();
      }
      col.ctx.restore();
    };
    drawHazardBand(12, 34);
    drawHazardBand(size - 46, 34);

    // Weathering scratches
    for (let i = 0; i < 360; i++) {
      const x = this._hash2D(i, 2, 13) * size;
      const y = this._hash2D(i, 5, 19) * size;
      col.ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
      col.ctx.fillRect(x, y, 2 + this._hash2D(i, 8, 29) * 14, 1.5);
    }

    const map = new THREE.CanvasTexture(col.canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bump.canvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

    const result = { map, bumpMap };
    this.cache.industrial = result;
    return result;
  }

  // Realistic banded gas giant planet texture
  getPlanetTexture() {
    if (this.cache.planet) return this.cache.planet;

    const w = 1024;
    const h = 512;
    const { canvas, ctx } = this._createCanvas(w, h);

    // Atmospheric latitude bands
    const bandColors = [
      '#0b1b36', '#142f54', '#1d446e', '#2f5e87', '#1a385c',
      '#28517a', '#4a7ba3', '#234469', '#162f4f', '#2f5b82',
      '#132947', '#0a172e',
    ];
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    bandColors.forEach((c, idx) => grad.addColorStop(idx / (bandColors.length - 1), c));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Swirling cloud turbulence streaks
    for (let i = 0; i < 320; i++) {
      const y = this._hash2D(i, 1, 17) * h;
      const x = this._hash2D(i, 2, 23) * w;
      const bw = 60 + this._hash2D(i, 3, 31) * 260;
      const bh = 2 + this._hash2D(i, 4, 37) * 11;
      const light = this._hash2D(i, 5, 41) > 0.45;
      ctx.fillStyle = light ? 'rgba(186, 230, 253, 0.11)' : 'rgba(6, 15, 32, 0.16)';
      ctx.beginPath();
      ctx.ellipse(x, y, bw * 0.5, bh * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Great atmospheric storm oval
    const storm = ctx.createRadialGradient(w * 0.36, h * 0.58, 4, w * 0.36, h * 0.58, 52);
    storm.addColorStop(0, 'rgba(224, 242, 254, 0.42)');
    storm.addColorStop(0.5, 'rgba(56, 189, 248, 0.25)');
    storm.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = storm;
    ctx.save();
    ctx.scale(1.6, 0.72);
    ctx.beginPath();
    ctx.arc((w * 0.36) / 1.6, (h * 0.58) / 0.72, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    this.cache.planet = tex;
    return tex;
  }

  // Multi-band planetary ring texture (radial U or radial circle texture)
  getPlanetaryRingTexture() {
    if (this.cache.planetRing) return this.cache.planetRing;

    const size = 512;
    const { canvas, ctx } = this._createCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    // Draw concentric icy/dusty rings with realistic gaps
    for (let r = 138; r < 252; r += 1.5) {
      const t = (r - 138) / (252 - 138);
      // Cassini-style division gap
      if (t > 0.58 && t < 0.65) continue;
      if (t > 0.22 && t < 0.25) continue;

      const density =
        (0.14 + 0.24 * Math.sin(t * 28) * Math.sin(t * 28)) *
        Math.sin(t * Math.PI);
      const warm = Math.sin(t * 15) > 0;
      ctx.strokeStyle = warm
        ? `rgba(186, 218, 244, ${density.toFixed(3)})`
        : `rgba(125, 175, 220, ${(density * 0.85).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    this.cache.planetRing = tex;
    return tex;
  }

  // Soft circular star / glow / explosion sprite
  getSoftGlowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(186,230,253,0.45)', outer = 'rgba(0,0,0,0)') {
    const key = `glow_${inner}_${mid}_${outer}`;
    if (this.cache[key]) return this.cache[key];

    const size = 128;
    const { canvas, ctx } = this._createCanvas(size, size);
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.32, mid);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    this.cache[key] = tex;
    return tex;
  }

  // Crisp 3D Cockpit MFD (Multi-Function Display) tactical screen texture
  getCockpitMFDTexture() {
    if (this.cache.mfd) return this.cache.mfd;

    const { canvas, ctx } = this._createCanvas(512, 160);
    ctx.fillStyle = '#040a16';
    ctx.fillRect(0, 0, 512, 160);

    // Subtle radar grid left
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1.5;
    [22, 44, 64].forEach((r) => {
      ctx.beginPath();
      ctx.arc(88, 82, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(20, 82);
    ctx.lineTo(156, 82);
    ctx.moveTo(88, 14);
    ctx.lineTo(88, 150);
    ctx.stroke();

    // Radar sweep cone
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.beginPath();
    ctx.moveTo(88, 82);
    ctx.arc(88, 82, 64, -1.9, -1.1);
    ctx.closePath();
    ctx.fill();

    // Center telemetry waveforms
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 185; x < 330; x += 6) {
      const y = 78 + Math.sin(x * 0.11) * 18 + Math.cos(x * 0.27) * 8;
      if (x === 185) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Right system status bars & text
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('NAV-RADAR', 48, 18);
    ctx.fillText('ION DRIVE NOMINAL', 190, 24);
    ctx.fillText('WPN BUS: ONLINE', 360, 24);

    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < 4 ? 'rgba(52, 211, 153, 0.6)' : 'rgba(251, 191, 36, 0.7)';
      ctx.fillRect(360, 42 + i * 20, 70 + (i % 3) * 24, 10);
    }

    // Subtle scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < 160; y += 4) {
      ctx.fillRect(0, y, 512, 1.5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    this.cache.mfd = tex;
    return tex;
  }

  // Procedural swirling planetary cloud-layer alpha texture
  getCloudLayerTexture(seed = 1) {
    const key = `clouds_${seed % 3}`;
    if (this.cache[key]) return this.cache[key];

    const s = (seed % 3) * 41.3 + 9.7;
    const w = 1024;
    const h = 512;
    const { canvas, ctx } = this._createCanvas(w, h);
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < 240; i++) {
      const cx = this._hash2D(i, 1, s) * w;
      const cy = 24 + this._hash2D(i, 2, s) * (h - 48);
      const rx = 28 + this._hash2D(i, 3, s) * 115;
      const ry = 6 + this._hash2D(i, 4, s) * 26;
      const alpha = 0.08 + this._hash2D(i, 5, s) * 0.24;

      const grad = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.6, `rgba(235, 245, 255, ${(alpha * 0.55).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      const stamp = (ox) => {
        ctx.save();
        ctx.translate(ox, cy);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      stamp(cx);
      if (cx + rx > w) stamp(cx - w);
      if (cx - rx < 0) stamp(cx + w);
    }

    for (let k = 0; k < 5; k++) {
      const sx = this._hash2D(k, 21, s) * w;
      const sy = 70 + this._hash2D(k, 22, s) * (h - 140);
      const sr = 26 + this._hash2D(k, 23, s) * 32;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 3.5; a += 0.2) {
        const r = (a / (Math.PI * 3.5)) * sr;
        const px = sx + Math.cos(a) * r * 1.4;
        const py = sy + Math.sin(a) * r * 0.8;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    this.cache[key] = tex;
    return tex;
  }

  // Procedural high-res biome textures for massive landable 3D planets (albedo + bump + emissive)
  getPlanetBiomeMaps(biome, seed = 1) {
    const key = `biome_v2_${biome}_${seed % 4}`;
    if (this.cache[key]) return this.cache[key];

    const s = (seed % 4) * 31.7 + 5.3;
    const w = 1024;
    const h = 512;
    const col = this._createCanvas(w, h);
    const bump = this._createCanvas(w, h);
    let emissiveCanvas = null;
    let ectx = null;

    if (biome === 'volcanic' || biome === 'alien' || biome === 'terran') {
      const em = this._createCanvas(w, h);
      emissiveCanvas = em.canvas;
      ectx = em.ctx;
      ectx.fillStyle = '#000000';
      ectx.fillRect(0, 0, w, h);
    }

    const configs = {
      terran: {
        base: '#123e6b',
        mid: '#1f6e5c',
        high: '#3d8c52',
        peak: '#b8b09c',
        polar: '#e2eef8',
        clouds: true,
      },
      desert: {
        base: '#7a331d',
        mid: '#a84c2a',
        high: '#cf7444',
        peak: '#e3a678',
        polar: '#d6bca8',
        clouds: false,
      },
      ice: {
        base: '#1b3f5e',
        mid: '#4d82a8',
        high: '#9ecae6',
        peak: '#e8f5ff',
        polar: '#ffffff',
        clouds: true,
      },
      volcanic: {
        base: '#181416',
        mid: '#2b2224',
        high: '#403435',
        peak: '#574645',
        polar: '#241e20',
        clouds: false,
      },
      alien: {
        base: '#123d4d',
        mid: '#196f6b',
        high: '#34a889',
        peak: '#8b5cf6',
        polar: '#a7f3d0',
        clouds: true,
      },
      rocky: {
        base: '#3d3c3b',
        mid: '#595550',
        high: '#78726a',
        peak: '#a39c92',
        polar: '#858078',
        clouds: false,
      },
    };
    const cfg = configs[biome] || configs.rocky;

    col.ctx.fillStyle = cfg.base;
    col.ctx.fillRect(0, 0, w, h);
    bump.ctx.fillStyle = '#505050';
    bump.ctx.fillRect(0, 0, w, h);

    // Continents / plateaus / terrain blobs
    const blobCount = biome === 'terran' || biome === 'alien' ? 52 : 70;
    for (let i = 0; i < blobCount; i++) {
      const cx = this._hash2D(i, 1, s) * w;
      const cy = 24 + this._hash2D(i, 2, s) * (h - 48);
      const rx = 20 + this._hash2D(i, 3, s) * 68;
      const ry = 12 + this._hash2D(i, 4, s) * 38;
      const tier = this._hash2D(i, 5, s);
      const color = tier > 0.72 ? cfg.peak : tier > 0.36 ? cfg.high : cfg.mid;

      col.ctx.fillStyle = color;
      col.ctx.globalAlpha = 0.55 + tier * 0.35;
      col.ctx.beginPath();
      col.ctx.ellipse(cx, cy, rx, ry, this._hash2D(i, 6, s) * Math.PI, 0, Math.PI * 2);
      col.ctx.fill();

      // Seamless horizontal wrap
      if (cx + rx > w) {
        col.ctx.beginPath();
        col.ctx.ellipse(cx - w, cy, rx, ry, 0, 0, Math.PI * 2);
        col.ctx.fill();
      }

      bump.ctx.fillStyle = tier > 0.65 ? '#d8d8d8' : '#9c9c9c';
      bump.ctx.globalAlpha = 0.45;
      bump.ctx.beginPath();
      bump.ctx.ellipse(cx, cy, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
      bump.ctx.fill();
    }
    col.ctx.globalAlpha = 1;
    bump.ctx.globalAlpha = 1;

    // Fine terrain noise & impact craters
    const craterCount = biome === 'rocky' || biome === 'desert' ? 42 : 16;
    for (let i = 0; i < craterCount; i++) {
      const cx = this._hash2D(i, 11, s) * w;
      const cy = 16 + this._hash2D(i, 12, s) * (h - 32);
      const cr = 4 + this._hash2D(i, 13, s) * 16;

      const cg = col.ctx.createRadialGradient(cx, cy, cr * 0.15, cx, cy, cr);
      cg.addColorStop(0, 'rgba(10,10,12,0.45)');
      cg.addColorStop(0.75, 'rgba(20,18,18,0.22)');
      cg.addColorStop(0.92, 'rgba(225,220,210,0.26)');
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      col.ctx.fillStyle = cg;
      col.ctx.beginPath();
      col.ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      col.ctx.fill();

      const bg = bump.ctx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr);
      bg.addColorStop(0, 'rgba(15,15,15,0.85)');
      bg.addColorStop(0.88, 'rgba(235,235,235,0.75)');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      bump.ctx.fillStyle = bg;
      bump.ctx.beginPath();
      bump.ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      bump.ctx.fill();
    }

    // Glowing magma fissures for volcanic worlds
    if (biome === 'volcanic' && ectx) {
      for (let i = 0; i < 24; i++) {
        let px = this._hash2D(i, 21, s) * w;
        let py = 28 + this._hash2D(i, 22, s) * (h - 56);
        col.ctx.strokeStyle = '#fb923c';
        col.ctx.lineWidth = 2.4;
        ectx.strokeStyle = '#ff6b1a';
        ectx.lineWidth = 3.2;

        col.ctx.beginPath();
        ectx.beginPath();
        col.ctx.moveTo(px, py);
        ectx.moveTo(px, py);
        for (let step = 0; step < 6; step++) {
          px += (this._hash2D(i * 7 + step, 23, s) - 0.5) * 44;
          py += (this._hash2D(i * 7 + step, 24, s) - 0.5) * 28;
          col.ctx.lineTo(px, py);
          ectx.lineTo(px, py);
        }
        col.ctx.stroke();
        ectx.stroke();
      }
    }

    // Ice cracks for ice worlds
    if (biome === 'ice') {
      col.ctx.strokeStyle = 'rgba(14, 116, 144, 0.55)';
      col.ctx.lineWidth = 1.6;
      for (let i = 0; i < 32; i++) {
        const x1 = this._hash2D(i, 31, s) * w;
        const y1 = this._hash2D(i, 32, s) * h;
        const x2 = x1 + (this._hash2D(i, 33, s) - 0.5) * 90;
        const y2 = y1 + (this._hash2D(i, 34, s) - 0.5) * 45;
        col.ctx.beginPath();
        col.ctx.moveTo(x1, y1);
        col.ctx.lineTo(x2, y2);
        col.ctx.stroke();
      }
    }

    // Polar ice caps
    const capH = biome === 'ice' ? 36 : 22;
    const topGrad = col.ctx.createLinearGradient(0, 0, 0, capH);
    topGrad.addColorStop(0, cfg.polar);
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    col.ctx.fillStyle = topGrad;
    col.ctx.fillRect(0, 0, w, capH);

    const botGrad = col.ctx.createLinearGradient(0, h - capH, 0, h);
    botGrad.addColorStop(0, 'rgba(0,0,0,0)');
    botGrad.addColorStop(1, cfg.polar);
    col.ctx.fillStyle = botGrad;
    col.ctx.fillRect(0, h - capH, w, capH);

    // Fine micro-grain terrain strata & mineral speckles
    for (let i = 0; i < 1400; i++) {
      const gx = this._hash2D(i, 71, s) * w;
      const gy = this._hash2D(i, 72, s) * h;
      const gr = 1.5 + this._hash2D(i, 73, s) * 6;
      const bright = this._hash2D(i, 74, s) > 0.5;
      col.ctx.fillStyle = bright ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
      col.ctx.beginPath();
      col.ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      col.ctx.fill();

      bump.ctx.fillStyle = bright ? 'rgba(240,240,240,0.18)' : 'rgba(20,20,20,0.18)';
      bump.ctx.beginPath();
      bump.ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      bump.ctx.fill();
    }

    // Winding canyons / river networks / glacial rifts
    for (let r = 0; r < 26; r++) {
      let px = this._hash2D(r, 81, s) * w;
      let py = 44 + this._hash2D(r, 82, s) * (h - 88);
      col.ctx.strokeStyle =
        biome === 'terran'
          ? 'rgba(18, 92, 130, 0.52)'
          : biome === 'ice'
          ? 'rgba(14, 116, 144, 0.65)'
          : 'rgba(15, 10, 10, 0.42)';
      col.ctx.lineWidth = 1.6 + this._hash2D(r, 83, s) * 2.4;
      bump.ctx.strokeStyle = 'rgba(20, 20, 20, 0.72)';
      bump.ctx.lineWidth = col.ctx.lineWidth + 1;

      col.ctx.beginPath();
      bump.ctx.beginPath();
      col.ctx.moveTo(px, py);
      bump.ctx.moveTo(px, py);
      for (let st = 0; st < 8; st++) {
        px += (this._hash2D(r * 9 + st, 84, s) - 0.5) * 42;
        py += (this._hash2D(r * 9 + st, 85, s) - 0.5) * 24;
        col.ctx.lineTo(px, py);
        bump.ctx.lineTo(px, py);
      }
      col.ctx.stroke();
      bump.ctx.stroke();
    }

    // Emissive surface features (alien bioluminescence / colony city lights!)
    if (ectx && biome === 'alien') {
      for (let i = 0; i < 55; i++) {
        const bx = this._hash2D(i, 31, s) * w;
        const by = 40 + this._hash2D(i, 32, s) * (h - 80);
        const br = 4 + this._hash2D(i, 33, s) * 14;
        const g = ectx.createRadialGradient(bx, by, 1, bx, by, br);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(52,211,153,0.85)' : 'rgba(167,139,250,0.85)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ectx.fillStyle = g;
        ectx.beginPath();
        ectx.arc(bx, by, br, 0, Math.PI * 2);
        ectx.fill();
      }
    } else if (ectx && biome === 'terran') {
      for (let c = 0; c < 18; c++) {
        const cx = this._hash2D(c, 51, s) * w;
        const cy = 60 + this._hash2D(c, 52, s) * (h - 120);
        for (let d = 0; d < 14; d++) {
          const dx = cx + (this._hash2D(c * 19 + d, 53, s) - 0.5) * 28;
          const dy = cy + (this._hash2D(c * 19 + d, 54, s) - 0.5) * 16;
          ectx.fillStyle = 'rgba(254, 215, 130, 0.78)';
          ectx.fillRect(dx, dy, 2.2, 2.2);
        }
      }
    }

    const map = new THREE.CanvasTexture(col.canvas);
    map.wrapS = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bump.canvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    const emissiveMap = emissiveCanvas ? new THREE.CanvasTexture(emissiveCanvas) : null;
    if (emissiveMap) emissiveMap.wrapS = THREE.RepeatWrapping;

    const result = { map, bumpMap, emissiveMap };
    this.cache[key] = result;
    return result;
  }
}
