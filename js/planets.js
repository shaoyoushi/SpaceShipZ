/* ============================================================
   SpaceShipZ — High-Detail Infinite Massive 3D Planets
   Features: 3D displaced continental terrain, reflective oceans
   & magma seas, rotating cloud decks, volumetric cloud puffs,
   multi-layer atmosphere envelopes, biome-specific 3D geology &
   flora, and multi-building illuminated surface colony outposts.
   ============================================================ */

class PlanetManager {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.cellSize = 4200;
    this.loadedCells = new Map();
    this.discoveredIds = new Set();
    this.lockedPlanetId = null;
    this._tmpGround = new THREE.Vector3();
    this._tmpB1 = new THREE.Vector3();
    this._tmpB2 = new THREE.Vector3();
    this._tmpB3 = new THREE.Vector3();
    this.frameId = 0;
    this.blockSize = 1.6;
    this.edits = new Map(); // persistent per-planet terraforming (mined rock, placed stone)

    this.biomes = [
      {
        id: 'terran',
        label: 'TERRAN OCEAN WORLD',
        atmoColor: 0x38bdf8,
        skyColor: 0x1e5c99,
        atmoHex: 'rgba(56,189,248,0.36)',
        atmoMid: 'rgba(14,165,233,0.14)',
        atmoDesc: 'Nitrogen-Oxygen (Breathable)',
        terrainColor: 0x3b6948,
        accentColor: 0x1d4d32,
        seaColor: 0x0c4a7a,
        hasSea: true,
        hasClouds: true,
        tempRange: [12, 26],
      },
      {
        id: 'desert',
        label: 'ARID CANYON WORLD',
        atmoColor: 0xf59e0b,
        skyColor: 0x85421c,
        atmoHex: 'rgba(245,158,11,0.34)',
        atmoMid: 'rgba(217,119,6,0.12)',
        atmoDesc: 'Thin CO2 & Iron Dust',
        terrainColor: 0xa64d2b,
        accentColor: 0xc97648,
        seaColor: null,
        hasSea: false,
        hasClouds: true,
        tempRange: [38, 84],
      },
      {
        id: 'ice',
        label: 'GLACIAL CRYO WORLD',
        atmoColor: 0xbae6fd,
        skyColor: 0x346b94,
        atmoHex: 'rgba(186,230,253,0.36)',
        atmoMid: 'rgba(125,211,252,0.14)',
        atmoDesc: 'Sub-Zero Nitrogen Mist',
        terrainColor: 0x9ecae6,
        accentColor: 0x38bdf8,
        seaColor: 0x1c4e75,
        hasSea: true,
        hasClouds: true,
        tempRange: [-145, -62],
      },
      {
        id: 'volcanic',
        label: 'VOLCANIC MAGMA WORLD',
        atmoColor: 0xf97316,
        skyColor: 0x6b2214,
        atmoHex: 'rgba(249,115,22,0.40)',
        atmoMid: 'rgba(220,38,38,0.16)',
        atmoDesc: 'Sulfur Dioxide & Ash Plumes',
        terrainColor: 0x2f2426,
        accentColor: 0xff5a1f,
        seaColor: 0xd9380b,
        hasSea: true,
        hasClouds: true,
        tempRange: [240, 520],
      },
      {
        id: 'alien',
        label: 'BIOLUMINESCENT EXOPLANET',
        atmoColor: 0x34d399,
        skyColor: 0x135952,
        atmoHex: 'rgba(52,211,153,0.36)',
        atmoMid: 'rgba(16,185,129,0.15)',
        atmoDesc: 'Exotic Neon-Methane Haze',
        terrainColor: 0x22786a,
        accentColor: 0xa78bfa,
        seaColor: 0x0f515c,
        hasSea: true,
        hasClouds: true,
        tempRange: [18, 42],
      },
      {
        id: 'rocky',
        label: 'BARREN CRATERED WORLD',
        atmoColor: 0x94a3b8,
        skyColor: 0x242c3b,
        atmoHex: 'rgba(148,163,184,0.24)',
        atmoMid: 'rgba(100,116,139,0.09)',
        atmoDesc: 'Trace Dust Exosphere',
        terrainColor: 0x66605a,
        accentColor: 0x94a3b8,
        seaColor: null,
        hasSea: false,
        hasClouds: false,
        tempRange: [-95, 45],
      },
    ];

    this.namePrefixes = [
      'Kepler', 'Valkyr', 'Cygnus', 'Aether', 'Nyx', 'Solara', 'Orpheus',
      'Thalassa', 'Draconis', 'Helios', 'Elysium', 'Vega', 'Lyra', 'Altair',
      'Calypso', 'Zephyr', 'Hyperion', 'Orion', 'Kestrel', 'Nova', 'Tarsis',
      'Vespera', 'Chronos', 'Borealis',
    ];
    this.nameSuffixes = [
      'Prime', 'II', 'III', 'IV', 'V', 'VII', 'IX', '-4b', '-7c', '-12',
      'Minor', 'Major', 'Alpha', 'Beta', 'Delta', '-88', 'Reach', 'Outpost',
    ];

    this._initSharedAssets();
    this._initBuildAssets();
  }

  _initBuildAssets() {
    const S = this.blockSize;
    this.blockGeo = new THREE.BoxGeometry(S, S, S);
    const maps = this.textures.getAsteroidMaps(0);
    this.blockMat = new THREE.MeshStandardMaterial({
      map: maps.map,
      bumpMap: maps.bumpMap,
      bumpScale: 0.5,
      color: 0xd8d2c8,
      roughness: 0.96,
      metalness: 0.04,
    });
    this.boulderGeo = new THREE.DodecahedronGeometry(1, 0);
    this.boulderMat = new THREE.MeshStandardMaterial({
      map: maps.map,
      bumpMap: maps.bumpMap,
      bumpScale: 0.6,
      color: 0xb4ada3,
      roughness: 0.95,
      metalness: 0.05,
      flatShading: true,
    });
    this.carveGeo = new THREE.CircleGeometry(1.15, 14);
    this.carveGeo.rotateX(-Math.PI / 2);
    this.carveMat = new THREE.MeshStandardMaterial({
      color: 0x26211c,
      roughness: 0.98,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }

  _elev(x, y, z, s) {
    const h1 = Math.sin(x * 4.5 + s) * Math.cos(y * 4.1 - s) * Math.sin(z * 4.7 + s);
    const h2 = Math.cos((x + y) * 9.5 + s) * Math.sin((z - y) * 8.8 - s) * 0.42;
    return 1 + (h1 + h2) * 0.014;
  }

  _getEdits(id) {
    let ed = this.edits.get(id);
    if (!ed) {
      ed = { hp: {}, carves: [], build: null, blocks: new Set() };
      this.edits.set(id, ed);
    }
    return ed;
  }

  _initSharedAssets() {
    // 3 cached 3D displaced continental terrain spheres (real 3D elevation & valleys!)
    this.terrainGeos = [];
    for (let v = 0; v < 3; v++) {
      const geo = new THREE.SphereGeometry(1, 68, 50);
      const pos = geo.attributes.position;
      const seed = v * 13.7 + 2.5;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        // Smooth multi-octave planetary elevation (subtle ~±1.5% radius = real ±5m hills & basins)
        const h1 = Math.sin(x * 4.5 + seed) * Math.cos(y * 4.1 - seed) * Math.sin(z * 4.7 + seed);
        const h2 = Math.cos((x + y) * 9.5 + seed) * Math.sin((z - y) * 8.8 - seed) * 0.42;
        const elev = 1.0 + (h1 + h2) * 0.014;
        pos.setXYZ(i, x * elev, y * elev, z * elev);
      }
      geo.computeVertexNormals();
      this.terrainGeos.push(geo);
    }

    this.seaSphereGeo = new THREE.SphereGeometry(1.0, 48, 36);
    this.cloudSphereGeo = new THREE.SphereGeometry(1.055, 48, 36);
    this.atmoInnerGeo = new THREE.SphereGeometry(1.09, 40, 32);
    this.atmoOuterGeo = new THREE.SphereGeometry(1.22, 40, 32);
    this.ringGeo = new THREE.PlaneGeometry(4.3, 4.3);

    // Biome 3D surface feature geometries
    this.mountainGeo = new THREE.ConeGeometry(1, 1, 7);
    this.mesaGeo = new THREE.CylinderGeometry(0.68, 1.0, 1, 7);
    this.spireGeo3D = new THREE.OctahedronGeometry(0.65, 0);
    this.treeGeo = new THREE.ConeGeometry(0.65, 2.2, 6);
    this.volcanoGeo = new THREE.CylinderGeometry(0.28, 1.0, 1, 8);
    this.calderaGeo = new THREE.CircleGeometry(0.27, 8);
    this.calderaGeo.rotateX(-Math.PI / 2);

    // Detailed Multi-Building Colony Outpost geometries
    this.padGeo = new THREE.CylinderGeometry(9.5, 11.0, 1.0, 8);
    this.padRingGeo = new THREE.RingGeometry(6.8, 7.9, 24);
    this.padRingGeo.rotateX(-Math.PI / 2);
    this.domeGeo = new THREE.SphereGeometry(4.0, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.habBlockGeo = new THREE.BoxGeometry(5.5, 2.6, 3.6);
    this.solarWingGeo = new THREE.BoxGeometry(7.2, 0.14, 2.2);
    this.towerGeo = new THREE.CylinderGeometry(0.32, 0.65, 11.5, 8);
    this.dishGeo = new THREE.ConeGeometry(1.8, 0.9, 10, 1, true);
    this.beaconTipGeo = new THREE.SphereGeometry(0.75, 8, 8);

    const indMaps = this.textures.getIndustrialMaps();
    this.outpostMetalMat = new THREE.MeshStandardMaterial({
      map: indMaps.map,
      bumpMap: indMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.44,
      metalness: 0.82,
    });
    this.solarPanelMat = new THREE.MeshStandardMaterial({
      color: 0x0c2d57,
      emissive: 0x082040,
      emissiveIntensity: 0.4,
      roughness: 0.18,
      metalness: 0.9,
    });
    this.domeGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.48,
      roughness: 0.1,
      metalness: 0.35,
      clearcoat: 1.0,
    });
    this.beaconLightMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    this.padGlowMat = new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide });
    this.lavaGlowMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    this.ringTex = this.textures.getPlanetaryRingTexture();
    this.cloudPuffTex = this.textures.getSoftGlowTexture(
      'rgba(255,255,255,0.48)',
      'rgba(220,238,255,0.22)',
      'rgba(0,0,0,0)'
    );
  }

  _hashCell(gx, gy, gz, salt = 0) {
    const n = Math.sin(gx * 127.1 + gy * 311.7 + gz * 74.7 + salt * 19.19) * 43758.5453123;
    return n - Math.floor(n);
  }

  _createPlanetForCell(gx, gy, gz) {
    const id = `${gx},${gy},${gz}`;
    const isStarter = gx === 0 && gy === 0 && gz === 0;

    const biomeIdx = isStarter
      ? 0
      : Math.floor(this._hashCell(gx, gy, gz, 1) * this.biomes.length);
    const biome = this.biomes[biomeIdx];

    const seed = Math.floor(this._hashCell(gx, gy, gz, 2) * 9999) + 1;
    const radius = isStarter ? 320 : 255 + this._hashCell(gx, gy, gz, 3) * 165;
    // Real physical atmosphere thickness (must be entered before VTOL landing unlocks!)
    const atmoHeight = Math.round(radius * 0.27); // ~70M to 113M thick atmospheric envelope
    const hasRings = isStarter ? true : this._hashCell(gx, gy, gz, 4) < 0.4;

    const pIdx = Math.floor(this._hashCell(gx, gy, gz, 5) * this.namePrefixes.length);
    const sIdx = Math.floor(this._hashCell(gx, gy, gz, 6) * this.nameSuffixes.length);
    const name = isStarter
      ? 'AETHER PRIME'
      : `${this.namePrefixes[pIdx]} ${this.nameSuffixes[sIdx]}`.toUpperCase();

    const gravity = (0.55 + (radius - 250) / 140).toFixed(2);
    const temp = Math.round(
      biome.tempRange[0] +
        this._hashCell(gx, gy, gz, 7) * (biome.tempRange[1] - biome.tempRange[0])
    );

    const pos = new THREE.Vector3();
    if (isStarter) {
      pos.set(175, -55, -620);
    } else {
      const margin = radius + 900;
      const span = Math.max(120, this.cellSize - margin * 2);
      pos.set(
        gx * this.cellSize + (this._hashCell(gx, gy, gz, 8) - 0.5) * span,
        gy * this.cellSize + (this._hashCell(gx, gy, gz, 9) - 0.5) * span,
        gz * this.cellSize + (this._hashCell(gx, gy, gz, 10) - 0.5) * span
      );
      if (pos.length() < radius + 380) {
        pos.normalize().multiplyScalar(radius + 450);
      }
    }

    const group = new THREE.Group();
    group.position.copy(pos);
    const disposables = [];

    // 1. 3D Displaced Continental Terrain Sphere
    const maps = this.textures.getPlanetBiomeMaps(biome.id, seed);
    const matOpts = {
      map: maps.map,
      bumpMap: maps.bumpMap,
      bumpScale: 1.8,
      roughness: biome.id === 'ice' ? 0.48 : biome.id === 'terran' ? 0.78 : 0.9,
      metalness: biome.id === 'ice' ? 0.2 : 0.08,
      fog: false,
    };
    if (maps.emissiveMap) {
      matOpts.emissive = new THREE.Color(
        biome.id === 'volcanic' ? 0xff5511 : biome.id === 'alien' ? 0x34d399 : 0xffd580
      );
      matOpts.emissiveMap = maps.emissiveMap;
      matOpts.emissiveIntensity = biome.id === 'volcanic' ? 1.55 : 0.85;
    }

    const bodyMat = new THREE.MeshStandardMaterial(matOpts);
    disposables.push(bodyMat);
    const terrainIdx = seed % this.terrainGeos.length;
    const terrainSeedVal = terrainIdx * 13.7 + 2.5;
    const terrainGeo = this.terrainGeos[terrainIdx];
    const body = new THREE.Mesh(terrainGeo, bodyMat);
    body.scale.setScalar(radius);
    group.add(body);

    // 2. Reflective Ocean / Glacial / Molten Magma Sea Sphere
    if (biome.hasSea) {
      const isLava = biome.id === 'volcanic';
      const seaMat = new THREE.MeshPhysicalMaterial({
        color: biome.seaColor,
        emissive: isLava ? 0xff4500 : 0x051b33,
        emissiveIntensity: isLava ? 1.2 : 0.25,
        roughness: isLava ? 0.4 : 0.14,
        metalness: isLava ? 0.1 : 0.45,
        clearcoat: isLava ? 0.0 : 0.9,
        clearcoatRoughness: 0.12,
        fog: false,
      });
      disposables.push(seaMat);
      const sea = new THREE.Mesh(this.seaSphereGeo, seaMat);
      sea.scale.setScalar(radius * 0.999);
      group.add(sea);
    }

    // 3. Separate Rotating 3D Cloud Shell + Volumetric Floating Cloud Puffs inside the Atmosphere!
    let cloudShell = null;
    if (biome.hasClouds) {
      const cloudMat = new THREE.MeshStandardMaterial({
        map: this.textures.getCloudLayerTexture(seed),
        color: biome.id === 'volcanic' ? 0x6b5652 : biome.id === 'desert' ? 0xf3cfb0 : 0xffffff,
        transparent: true,
        opacity: biome.id === 'desert' ? 0.42 : 0.72,
        depthWrite: false,
        side: THREE.DoubleSide,
        roughness: 0.95,
        metalness: 0.0,
        fog: false,
      });
      disposables.push(cloudMat);
      cloudShell = new THREE.Mesh(this.cloudSphereGeo, cloudMat);
      cloudShell.scale.setScalar(radius);
      group.add(cloudShell);

      // Volumetric drifting 3D cloud puffs inside the lower atmosphere (fly right through them!)
      const puffMat = new THREE.SpriteMaterial({
        map: this.cloudPuffTex,
        color: biome.id === 'volcanic' ? 0x8a6458 : biome.id === 'desert' ? 0xf5c89e : 0xffffff,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        fog: false,
      });
      disposables.push(puffMat);
      const puffCount = 34;
      for (let c = 0; c < puffCount; c++) {
        const theta = this._hashCell(gx, gy, gz, 210 + c) * Math.PI * 2;
        const phi = 0.25 + this._hashCell(gx, gy, gz, 260 + c) * (Math.PI - 0.5);
        const normal = new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta)
        );
        const puff = new THREE.Sprite(puffMat);
        const puffAlt = radius + atmoHeight * (0.28 + this._hashCell(gx, gy, gz, 310 + c) * 0.28);
        puff.position.copy(normal).multiplyScalar(puffAlt);
        const ps = 44 + this._hashCell(gx, gy, gz, 360 + c) * 42;
        puff.scale.set(ps, ps * 0.55, 1);
        cloudShell.add(puff);
        puff.position.divideScalar(radius);
        puff.scale.divideScalar(radius);
      }
    }

    // 4. Dual-Layer Atmospheric Scattering Envelope (visible boundary you literally fly into!)
    const innerAtmoMat = new THREE.MeshBasicMaterial({
      color: biome.atmoColor,
      transparent: true,
      opacity: biome.id === 'rocky' ? 0.05 : 0.14,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    disposables.push(innerAtmoMat);
    const innerAtmo = new THREE.Mesh(this.atmoInnerGeo, innerAtmoMat);
    innerAtmo.scale.setScalar(radius);
    group.add(innerAtmo);

    const outerAtmoMat = new THREE.MeshBasicMaterial({
      color: biome.atmoColor,
      transparent: true,
      opacity: biome.id === 'rocky' ? 0.03 : 0.08,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    disposables.push(outerAtmoMat);
    const outerAtmo = new THREE.Mesh(this.atmoOuterGeo, outerAtmoMat);
    outerAtmo.scale.setScalar(radius);
    group.add(outerAtmo);

    // Soft atmospheric limb glow sprite
    const glowTex = this.textures.getSoftGlowTexture(biome.atmoHex, biome.atmoMid, 'rgba(0,0,0,0)');
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    disposables.push(glowMat);
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(radius * 2.8, radius * 2.8, 1);
    group.add(glow);

    // 5. Optional Multi-Band Planetary Rings
    if (hasRings) {
      const ringMat = new THREE.MeshBasicMaterial({
        map: this.ringTex,
        color: biome.atmoColor,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      });
      disposables.push(ringMat);
      const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
      ringMesh.scale.setScalar(radius);
      ringMesh.rotation.x = Math.PI * (0.36 + this._hashCell(gx, gy, gz, 11) * 0.25);
      ringMesh.rotation.y = this._hashCell(gx, gy, gz, 12) * 0.8;
      group.add(ringMesh);
    }

    // 6. Rich Biome-Specific 3D Geology & Flora Landmarks (~52 clustered surface formations!)
    const upVec = new THREE.Vector3(0, 1, 0);
    const terrainMat = new THREE.MeshStandardMaterial({
      color: biome.terrainColor,
      roughness: biome.id === 'ice' ? 0.38 : 0.88,
      metalness: biome.id === 'ice' ? 0.35 : 0.1,
      flatShading: true,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: biome.accentColor,
      emissive: biome.id === 'alien' ? 0x6d28d9 : biome.id === 'volcanic' ? 0xd9380b : 0x000000,
      emissiveIntensity: biome.id === 'alien' || biome.id === 'volcanic' ? 0.75 : 0,
      roughness: biome.id === 'ice' ? 0.2 : 0.8,
      metalness: biome.id === 'ice' ? 0.45 : 0.12,
      flatShading: true,
    });
    disposables.push(terrainMat, accentMat);

    const features = [];
    const edits = this._getEdits(id);
    const landmarkCount = 46;
    for (let m = 0; m < landmarkCount; m++) {
      const theta = this._hashCell(gx, gy, gz, 50 + m) * Math.PI * 2;
      const phi = 0.22 + this._hashCell(gx, gy, gz, 100 + m) * (Math.PI - 0.44);
      const normal = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      ).normalize();

      const feature = new THREE.Group();
      feature.quaternion.setFromUnitVectors(upVec, normal);

      const hScale = 9 + this._hashCell(gx, gy, gz, 150 + m) * 24;
      const wScale = 10 + this._hashCell(gx, gy, gz, 200 + m) * 18;

      if (biome.id === 'desert') {
        // Layered flat-topped canyon mesas
        const mesa = new THREE.Mesh(this.mesaGeo, terrainMat);
        mesa.scale.set(wScale, hScale * 0.75, wScale);
        mesa.position.y = hScale * 0.34;
        feature.add(mesa);
        const cap = new THREE.Mesh(this.mesaGeo, accentMat);
        cap.scale.set(wScale * 0.65, hScale * 0.45, wScale * 0.65);
        cap.position.y = hScale * 0.85;
        feature.add(cap);
      } else if (biome.id === 'volcanic') {
        // Volcano cones with glowing magma summit calderas
        const cone = new THREE.Mesh(this.volcanoGeo, terrainMat);
        cone.scale.set(wScale * 1.1, hScale, wScale * 1.1);
        cone.position.y = hScale * 0.45;
        feature.add(cone);
        const caldera = new THREE.Mesh(this.calderaGeo, this.lavaGlowMat);
        caldera.scale.setScalar(wScale * 1.1);
        caldera.position.y = hScale * 0.96;
        feature.add(caldera);
      } else if (biome.id === 'ice' || biome.id === 'alien') {
        // Crystalline ice glaciers / glowing bioluminescent alien spire clusters
        const mainSpire = new THREE.Mesh(this.spireGeo3D, biome.id === 'alien' ? accentMat : terrainMat);
        mainSpire.scale.set(wScale * 0.45, hScale * 1.15, wScale * 0.45);
        mainSpire.position.y = hScale * 0.42;
        feature.add(mainSpire);
        for (let sp = 0; sp < 2; sp++) {
          const sub = new THREE.Mesh(this.spireGeo3D, biome.id === 'alien' ? terrainMat : accentMat);
          sub.scale.set(wScale * 0.28, hScale * 0.65, wScale * 0.28);
          sub.position.set(sp === 0 ? wScale * 0.35 : -wScale * 0.32, hScale * 0.24, wScale * 0.2);
          sub.rotation.z = sp === 0 ? -0.25 : 0.28;
          feature.add(sub);
        }
      } else {
        // Terran / Rocky alpine massifs + pine groves on Terran worlds
        const peak = new THREE.Mesh(this.mountainGeo, terrainMat);
        peak.scale.set(wScale, hScale, wScale);
        peak.position.y = hScale * 0.45;
        feature.add(peak);
        const ridge = new THREE.Mesh(this.mountainGeo, terrainMat);
        ridge.scale.set(wScale * 0.65, hScale * 0.62, wScale * 0.65);
        ridge.position.set(wScale * 0.48, hScale * 0.26, -wScale * 0.2);
        feature.add(ridge);
        if (biome.id === 'terran' && m % 2 === 0) {
          for (let t = 0; t < 4; t++) {
            const tree = new THREE.Mesh(this.treeGeo, accentMat);
            const ang = t * 1.57;
            tree.scale.setScalar(2.4);
            tree.position.set(Math.cos(ang) * (wScale * 0.85), 2.0, Math.sin(ang) * (wScale * 0.85));
            feature.add(tree);
          }
        }
      }

      // Sit the formation on the true displaced terrain; skip anything that would be underwater
      const elev = this._elev(normal.x, normal.y, normal.z, terrainSeedVal);
      if (biome.hasSea && elev < 0.9996) continue;

      // Physical footprint (cone collider) per formation type
      let coneR = wScale;
      let coneH = hScale;
      if (biome.id === 'desert') {
        coneR = wScale * 0.95;
        coneH = hScale * 0.8;
      } else if (biome.id === 'volcanic') {
        coneR = wScale * 1.1;
        coneH = hScale;
      } else if (biome.id === 'ice' || biome.id === 'alien') {
        coneR = wScale * 0.5;
        coneH = hScale * 1.15;
      }

      feature.scale.setScalar(1 / radius);
      feature.position.copy(normal).multiplyScalar(elev);
      const rec = {
        edKey: m,
        kind: 'mountain',
        group: feature,
        n: normal.clone(),
        w: coneR,
        h: coneH,
        hp: 6,
        maxHp: 6,
        yield: 3,
        alive: true,
      };
      if (edits.hp[m] !== undefined) rec.hp = edits.hp[m];
      feature.userData.rec = rec;
      if (rec.hp > 0) {
        if (rec.hp < rec.maxHp) {
          feature.scale.setScalar((1 / radius) * (0.38 + 0.62 * (rec.hp / rec.maxHp)));
        }
        body.add(feature);
      } else {
        rec.alive = false;
      }
      features.push(rec);
    }

    // 7. Detailed Multi-Building Colony Outposts & Illuminated Landing Pads
    const outpostCount = 6;
    for (let k = 0; k < outpostCount; k++) {
      const theta = this._hashCell(gx, gy, gz, 20 + k) * Math.PI * 2;
      const phi = 0.42 + this._hashCell(gx, gy, gz, 30 + k) * (Math.PI - 0.84);
      const normal = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      ).normalize();

      const outpost = new THREE.Group();
      outpost.quaternion.setFromUnitVectors(upVec, normal);

      // Hexagonal armored landing pad + glowing emerald landing ring
      const pad = new THREE.Mesh(this.padGeo, this.outpostMetalMat);
      outpost.add(pad);
      const padRing = new THREE.Mesh(this.padRingGeo, this.padGlowMat);
      padRing.position.y = 0.56;
      outpost.add(padRing);

      // Main illuminated habitat biodome
      const dome = new THREE.Mesh(this.domeGeo, this.domeGlassMat);
      dome.position.set(13.5, 0.3, 0);
      outpost.add(dome);

      // Pressurized habitat module + twin solar array wings
      const hab = new THREE.Mesh(this.habBlockGeo, this.outpostMetalMat);
      hab.position.set(13.5, 1.3, 7.5);
      outpost.add(hab);
      const solarL = new THREE.Mesh(this.solarWingGeo, this.solarPanelMat);
      solarL.position.set(20.5, 1.6, 7.5);
      solarL.rotation.x = 0.32;
      outpost.add(solarL);

      // Tall orbital comms tower + radar dish + glowing cyan approach beacon
      const spire = new THREE.Mesh(this.towerGeo, this.outpostMetalMat);
      spire.position.set(-12, 5.5, 3);
      outpost.add(spire);
      const dish = new THREE.Mesh(this.dishGeo, this.outpostMetalMat);
      dish.position.set(-12, 9.2, 4.1);
      dish.rotation.x = 0.9;
      outpost.add(dish);
      const tip = new THREE.Mesh(this.beaconTipGeo, this.beaconLightMat);
      tip.position.set(-12, 11.6, 3);
      outpost.add(tip);

      body.add(outpost);
      outpost.scale.setScalar(1 / radius);
      outpost.position.copy(normal).multiplyScalar(1.005);
    }

    this.scene.add(group);

    const planetObj = {
      id,
      name,
      biome: biome.id,
      biomeLabel: biome.label,
      atmosphere: biome.atmoDesc,
      atmoColor: biome.atmoColor,
      skyColor: biome.skyColor,
      atmoHeight,
      terrainSeedVal,
      seaRadius: biome.hasSea ? radius * 0.999 : 0,
      gravityNum: parseFloat(gravity),
      gravity: `${gravity} G`,
      temperature: `${temp > 0 ? '+' : ''}${temp}°C`,
      radius,
      hasRings,
      group,
      body,
      cloudShell,
      pos,
      rotSpeed: (0.004 + this._hashCell(gx, gy, gz, 15) * 0.005) * (seed % 2 === 0 ? 1 : -1),
      disposables,
      features,
      blocks: new Map(),
      build: { ready: false },
      frameRoot: null,
      frame: null,
      _mwFrame: -1,
    };
    this._setupBuild(planetObj);
    this._restoreEdits(planetObj);
    return planetObj;
  }

  // ---------------- Terraforming: frame, blocks, mining ----------------
  _setupBuild(planet) {
    const frameRoot = new THREE.Group();
    frameRoot.scale.setScalar(1 / planet.radius);
    planet.body.add(frameRoot);
    const frame = new THREE.Group();
    frameRoot.add(frame);
    planet.frameRoot = frameRoot;
    planet.frame = frame;
  }

  _applyBuildFrame(planet, b) {
    const U = new THREE.Vector3().fromArray(b.U);
    const A = new THREE.Vector3().fromArray(b.A);
    const B = new THREE.Vector3().fromArray(b.B);
    const O = new THREE.Vector3().fromArray(b.O);
    const m = new THREE.Matrix4().makeBasis(A, U, B);
    m.setPosition(O);
    planet.frame.matrixAutoUpdate = false;
    planet.frame.matrix.copy(m);
    planet.frame.matrixWorldNeedsUpdate = true;
    planet.build = { ready: true, U, A, B, O };
  }

  ensureBuildFrame(planet, worldPos) {
    const ed = this._getEdits(planet.id);
    if (!ed.build) {
      this._ensureMatrices(planet);
      const nW = this._tmpB1.copy(worldPos).sub(planet.pos).normalize();
      const invQ = planet.body.quaternion.clone().invert();
      const U = nW.clone().applyQuaternion(invQ).normalize();
      let A = new THREE.Vector3().crossVectors(U, new THREE.Vector3(0, 0, 1));
      if (A.lengthSq() < 0.01) A = new THREE.Vector3().crossVectors(U, new THREE.Vector3(1, 0, 0));
      A.normalize();
      const B = new THREE.Vector3().crossVectors(A, U).normalize();
      const O = U.clone().multiplyScalar(planet.radius);
      ed.build = { U: U.toArray(), A: A.toArray(), B: B.toArray(), O: O.toArray() };
      this._applyBuildFrame(planet, ed.build);
      planet._mwFrame = -1;
    }
  }

  _restoreEdits(planet) {
    const ed = this._getEdits(planet.id);
    // Restore mined excavation craters on the planet surface
    if (Array.isArray(ed.carves)) {
      for (const c of ed.carves) {
        this._spawnCarveMesh(planet, new THREE.Vector3().fromArray(c.n), c.depth);
      }
    }
    // Placed stone blocks
    if (ed.build) {
      this._applyBuildFrame(planet, ed.build);
      ed.blocks.forEach((key) => {
        const [i, j, k] = key.split(',').map(Number);
        this._spawnBlockMesh(planet, i, j, k);
      });
    }
  }

  _spawnCarveMesh(planet, nLocal, depth) {
    const n = nLocal.clone().normalize();
    const elev = this._elev(n.x, n.y, n.z, planet.terrainSeedVal);
    const mesh = new THREE.Mesh(this.carveGeo, this.carveMat);
    const scale = (0.75 + Math.min(1.5, depth) * 0.45) / planet.radius;
    mesh.scale.setScalar(scale);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    mesh.position.copy(n).multiplyScalar(elev + 0.04 / planet.radius);
    planet.body.add(mesh);
    return mesh;
  }

  // Mine directly into the planet surface terrain, carving a shallow pit and returning materials
  mineTerrain(planet, worldPoint) {
    this._ensureMatrices(planet);
    const n = planet.body.worldToLocal(worldPoint.clone()).normalize();
    const ed = this._getEdits(planet.id);
    const maxDepth = 1.65;
    const minCos = Math.cos(Math.min(1.0, 2.1 / planet.radius));

    let existing = null;
    for (const c of ed.carves) {
      const dot = n.x * c.n[0] + n.y * c.n[1] + n.z * c.n[2];
      if (dot > minCos) {
        existing = c;
        break;
      }
    }

    if (existing) {
      if (existing.depth >= maxDepth) {
        return { mined: false, yield: 0, depleted: true };
      }
      existing.depth = Math.min(maxDepth, existing.depth + 0.55);
      if (existing.mesh) {
        const s = (0.75 + existing.depth * 0.45) / planet.radius;
        existing.mesh.scale.setScalar(s);
      } else {
        existing.mesh = this._spawnCarveMesh(planet, new THREE.Vector3().fromArray(existing.n), existing.depth);
      }
      return { mined: true, yield: 1, depleted: existing.depth >= maxDepth };
    }

    const rec = { n: n.toArray(), depth: 0.55, mesh: null };
    rec.mesh = this._spawnCarveMesh(planet, n, rec.depth);
    ed.carves.push(rec);
    return { mined: true, yield: 1, depleted: false };
  }

  // Surface stone boulders are disabled: players must mine the planet terrain or mountains for materials
  seedBoulders() {}

  _ensureMatrices(planet) {
    if (planet._mwFrame !== this.frameId) {
      planet.group.updateMatrixWorld(true);
      planet._mwFrame = this.frameId;
    }
  }

  mineFeature(planet, rec) {
    const ed = this._getEdits(planet.id);
    rec.hp -= 1;
    ed.hp[rec.edKey] = rec.hp;
    if (rec.hp <= 0) {
      rec.alive = false;
      planet.body.remove(rec.group);
    } else {
      rec.group.scale.setScalar((1 / planet.radius) * (0.38 + 0.62 * (rec.hp / rec.maxHp)));
      rec.group.updateMatrixWorld(true);
    }
    return { destroyed: rec.hp <= 0, yield: rec.yield, kind: rec.kind };
  }

  getMineGroups(planet) {
    const out = [];
    for (const f of planet.features) if (f.alive) out.push(f.group);
    if (planet.build.ready) for (const c of planet.frame.children) out.push(c);
    return out;
  }

  _spawnBlockMesh(planet, i, j, k) {
    const S = this.blockSize;
    const mesh = new THREE.Mesh(this.blockGeo, this.blockMat);
    mesh.position.set(i * S, j * S, k * S);
    mesh.userData.cell = [i, j, k];
    planet.frame.add(mesh);
    planet.blocks.set(`${i},${j},${k}`, mesh);
    return mesh;
  }

  hasBlock(planet, i, j, k) {
    return planet.blocks.has(`${i},${j},${k}`);
  }

  addBlock(planet, i, j, k) {
    const key = `${i},${j},${k}`;
    if (planet.blocks.has(key)) return false;
    const mesh = this._spawnBlockMesh(planet, i, j, k);
    mesh.updateMatrixWorld(true);
    this._getEdits(planet.id).blocks.add(key);
    return true;
  }

  removeBlock(planet, i, j, k) {
    const key = `${i},${j},${k}`;
    const mesh = planet.blocks.get(key);
    if (!mesh) return false;
    planet.frame.remove(mesh);
    planet.blocks.delete(key);
    this._getEdits(planet.id).blocks.delete(key);
    return true;
  }

  // Radius (from planet centre) of the highest placed-stone top face that can support a body
  // standing at direction nWorld with feet at footR. -Infinity when none.
  blockSupportRadius(planet, nWorld, footR) {
    if (planet.blocks.size === 0 || !planet.build.ready) return -Infinity;
    this._ensureMatrices(planet);
    const S = this.blockSize;
    const fr = planet.frame;
    const P = fr.worldToLocal(this._tmpB1.copy(planet.pos).addScaledVector(nWorld, footR));
    const C = fr.worldToLocal(this._tmpB2.copy(planet.pos));
    const nF = this._tmpB3.subVectors(P, C).normalize();
    if (nF.y < 0.2) return -Infinity;
    const rad = 0.42;
    const i0 = Math.round((P.x - rad) / S);
    const i1 = Math.round((P.x + rad) / S);
    const k0 = Math.round((P.z - rad) / S);
    const k1 = Math.round((P.z + rad) / S);
    const jc = Math.round(P.y / S);
    let best = -Infinity;
    for (let i = i0; i <= i1; i++) {
      for (let k = k0; k <= k1; k++) {
        for (let j = jc - 4; j <= jc + 3; j++) {
          if (!planet.blocks.has(`${i},${j},${k}`)) continue;
          const topR = (j * S + S / 2 - C.y) / nF.y;
          const botR = (j * S - S / 2 - C.y) / nF.y;
          if (botR > footR + 1.85) continue;
          if (topR > best) best = topR;
        }
      }
    }
    return best;
  }

  // Height of mountain / boulder cone colliders above terrain at a body-local unit direction
  _featureHeight(planet, v) {
    let best = 0;
    const feats = planet.features;
    for (let q = 0; q < feats.length; q++) {
      const f = feats[q];
      if (!f.alive) continue;
      const dot = v.x * f.n.x + v.y * f.n.y + v.z * f.n.z;
      const sc = 0.38 + 0.62 * (f.hp / f.maxHp);
      const R = f.w * sc;
      const cosR = Math.cos(Math.min(1.2, R / planet.radius));
      if (dot < cosR) continue;
      const d = Math.acos(Math.min(1, dot)) * planet.radius;
      if (d >= R) continue;
      const h = f.h * sc * (1 - d / R);
      if (h > best) best = h;
    }
    return best;
  }

  _disposePlanet(planet) {
    this.scene.remove(planet.group);
    for (const mat of planet.disposables) {
      mat.dispose();
    }
  }

  reset() {
    this.lockedPlanetId = null;
    this.discoveredIds.clear();
    this.edits.clear();
    for (const planet of this.loadedCells.values()) this._disposePlanet(planet);
    this.loadedCells.clear();
  }

  setLockedPlanet(planetId) {
    this.lockedPlanetId = planetId;
  }

  markDiscovered(planet) {
    if (this.discoveredIds.has(planet.id)) return false;
    this.discoveredIds.add(planet.id);
    return true;
  }

  // Depth carved into planet terrain by mining (in world meters)
  _carveDepthAt(planet, v) {
    const ed = this.edits.get(planet.id);
    if (!ed || !ed.carves || ed.carves.length === 0) return 0;
    const R = 1.9;
    const cosR = Math.cos(Math.min(1.0, R / planet.radius));
    let best = 0;
    for (let i = 0; i < ed.carves.length; i++) {
      const c = ed.carves[i];
      const dot = v.x * c.n[0] + v.y * c.n[1] + v.z * c.n[2];
      if (dot < cosR) continue;
      const d = Math.acos(Math.min(1, dot)) * planet.radius;
      if (d >= R) continue;
      const h = c.depth * (1 - d / R);
      if (h > best) best = h;
    }
    return best;
  }

  // Radius of the ground beneath a world-space point.
  // solidOnly: ignore the liquid surface (water/lava). includeFeatures: add mountain colliders.
  groundRadiusAt(planet, worldPos, solidOnly = false, includeFeatures = true) {
    this._ensureMatrices(planet);
    const v = planet.body.worldToLocal(this._tmpGround.copy(worldPos));
    v.normalize();
    let r = planet.radius * this._elev(v.x, v.y, v.z, planet.terrainSeedVal);
    r -= this._carveDepthAt(planet, v);
    if (includeFeatures) r += this._featureHeight(planet, v);
    if (!solidOnly && planet.seaRadius) r = Math.max(r, planet.seaRadius);
    return r;
  }

  getActivePlanets() {
    return Array.from(this.loadedCells.values());
  }

  getNearestPlanet(pos) {
    let best = null;
    let bestAlt = Infinity;
    let bestDist = Infinity;

    for (const planet of this.loadedCells.values()) {
      const dist = pos.distanceTo(planet.pos);
      const alt = dist - planet.radius;
      if (alt < bestAlt) {
        bestAlt = alt;
        bestDist = dist;
        best = planet;
      }
    }
    if (!best) return null;
    const inAtmosphere = bestAlt <= best.atmoHeight;
    const atmoDepth = inAtmosphere
      ? THREE.MathUtils.clamp(1 - bestAlt / best.atmoHeight, 0, 1)
      : 0;
    return { planet: best, distance: bestDist, altitude: bestAlt, inAtmosphere, atmoDepth };
  }

  isInsideAnyPlanet(pos, extraMargin = 48) {
    for (const planet of this.loadedCells.values()) {
      if (pos.distanceTo(planet.pos) < planet.radius + planet.atmoHeight + extraMargin) {
        return true;
      }
    }
    return false;
  }

  update(dt, shipPos) {
    this.frameId++;
    const cx = Math.round(shipPos.x / this.cellSize);
    const cy = Math.round(shipPos.y / this.cellSize);
    const cz = Math.round(shipPos.z / this.cellSize);

    const needed = new Set();
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const gx = cx + dx;
          const gy = cy + dy;
          const gz = cz + dz;
          const key = `${gx},${gy},${gz}`;
          needed.add(key);
          if (!this.loadedCells.has(key)) {
            this.loadedCells.set(key, this._createPlanetForCell(gx, gy, gz));
          }
        }
      }
    }

    for (const [key, planet] of this.loadedCells.entries()) {
      if (!needed.has(key) && planet.id !== this.lockedPlanetId) {
        this._disposePlanet(planet);
        this.loadedCells.delete(key);
      }
    }

    for (const planet of this.loadedCells.values()) {
      if (planet.id !== this.lockedPlanetId) {
        planet.body.rotation.y += planet.rotSpeed * dt;
      }
      // Cloud deck always drifts gently across the planet sky even while landed!
      if (planet.cloudShell) {
        planet.cloudShell.rotation.y += planet.rotSpeed * 1.45 * dt;
      }
    }
  }
}
