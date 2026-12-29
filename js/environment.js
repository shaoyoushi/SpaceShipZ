/* ============================================================
   SpaceShipZ — Infinite Open-Space 3D Environment & Skybox
   Zero walls, zero tunnel frames — seamless 360° deep space.
   ============================================================ */

class SpaceEnvironment {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;

    // Apply procedural PMREM space environment reflection map
    this.scene.environment = this.textures.getSpaceEnvMap();

    this.sectors = [
      {
        name: 'SECTOR 1 · KEPLER EXPANSE',
        fogColor: new THREE.Color(0x03060f),
        accentLight: new THREE.Color(0x60a5fa),
      },
      {
        name: 'SECTOR 2 · ORBITAL GRAVEYARD',
        fogColor: new THREE.Color(0x070614),
        accentLight: new THREE.Color(0x818cf8),
      },
      {
        name: 'SECTOR 3 · HELIOS FRONTIER',
        fogColor: new THREE.Color(0x100807),
        accentLight: new THREE.Color(0xfbbf24),
      },
      {
        name: 'SECTOR 4 · HYPERION RIFT',
        fogColor: new THREE.Color(0x0f040d),
        accentLight: new THREE.Color(0xfb7185),
      },
    ];

    this.currentFogColor = this.sectors[0].fogColor.clone();
    this.scene.background = this.currentFogColor.clone();
    this.scene.fog = new THREE.FogExp2(this.currentFogColor.getHex(), 0.00052);

    this.starCount = 2400;
    this.starBoxSize = 360;
    this.dustCount = 220;
    this.dustBoxSize = 110;

    this._buildLights();
    this._buildStarfield();
    this._buildSpaceDust();
    this._buildInfiniteSkyBackdrop();
  }

  _buildLights() {
    this.hemiLight = new THREE.HemisphereLight(0x7aa7d9, 0x060914, 0.5);
    this.scene.add(this.hemiLight);

    // Primary distant star directional sunlight (aligned with the sun in the skybox)
    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 1.9);
    this.sunLight.position.set(-135, 78, -390).normalize().multiplyScalar(100);
    this.scene.add(this.sunLight);

    // Cool planetary/nebula bounce rim light
    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.78);
    this.rimLight.position.set(105, -35, 120);
    this.scene.add(this.rimLight);
  }

  _buildStarfield() {
    const positions = new Float32Array(this.starCount * 3);
    const colors = new Float32Array(this.starCount * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xdbeafe),
      new THREE.Color(0xbfdbfe),
      new THREE.Color(0xfef3c7),
      new THREE.Color(0xfed7aa),
    ];

    const half = this.starBoxSize * 0.5;
    for (let i = 0; i < this.starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * this.starBoxSize;
      positions[i * 3 + 1] = (Math.random() - 0.5) * this.starBoxSize;
      positions[i * 3 + 2] = (Math.random() - 0.5) * this.starBoxSize;

      // Avoid stars right on top of initial spawn
      if (Math.hypot(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]) < 18) {
        positions[i * 3 + 2] -= half * 0.6;
      }

      const c = palette[Math.floor(Math.random() * palette.length)];
      const brightness = 0.35 + Math.pow(Math.random(), 1.4) * 0.65;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starSprite = this.textures.getSoftGlowTexture(
      'rgba(255,255,255,1)',
      'rgba(215,235,255,0.55)',
      'rgba(0,0,0,0)'
    );

    const mat = new THREE.PointsMaterial({
      size: 1.5,
      map: starSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.starMat = mat;

    this.starPoints = new THREE.Points(geom, mat);
    this.starPoints.frustumCulled = false;
    this.scene.add(this.starPoints);
  }

  _buildSpaceDust() {
    // 3D wrapping micro-dust streaks that elongate dynamically along the ship's true 3D velocity vector
    const positions = new Float32Array(this.dustCount * 6);
    this.dustPoints = [];

    for (let i = 0; i < this.dustCount; i++) {
      const p = new THREE.Vector3(
        (Math.random() - 0.5) * this.dustBoxSize,
        (Math.random() - 0.5) * this.dustBoxSize,
        (Math.random() - 0.5) * this.dustBoxSize
      );
      this.dustPoints.push(p);
      const idx = i * 6;
      positions[idx] = p.x;
      positions[idx + 1] = p.y;
      positions[idx + 2] = p.z;
      positions[idx + 3] = p.x;
      positions[idx + 4] = p.y;
      positions[idx + 5] = p.z;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.dustMat = new THREE.LineBasicMaterial({
      color: 0xbfe6ff,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.dustLines = new THREE.LineSegments(geom, this.dustMat);
    this.dustLines.frustumCulled = false;
    this.scene.add(this.dustLines);
  }

  _buildInfiniteSkyBackdrop() {
    // Sky backdrop holds only infinite stars' blazing sun + nebulae.
    // Every planet you see in space is now a REAL massive landable 3D planet from PlanetManager!
    this.skyGroup = new THREE.Group();

    // Distant blazing star / sun + cinema anamorphic lens flare
    const sunPos = new THREE.Vector3(-850, 490, -2400);
    const sunCoreTex = this.textures.getSoftGlowTexture(
      'rgba(255, 252, 240, 1)',
      'rgba(253, 224, 171, 0.48)',
      'rgba(0, 0, 0, 0)'
    );
    const sunSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunCoreTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    sunSprite.position.copy(sunPos);
    sunSprite.scale.set(580, 580, 1);
    this.skyGroup.add(sunSprite);

    const flareTex = this.textures.getSoftGlowTexture(
      'rgba(219, 234, 254, 0.55)',
      'rgba(96, 165, 250, 0.16)',
      'rgba(0, 0, 0, 0)'
    );
    const flareSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flareTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    flareSprite.position.copy(sunPos);
    flareSprite.scale.set(1750, 82, 1);
    this.skyGroup.add(flareSprite);

    // 360° surrounding cosmic nebula clouds at deep infinity
    const nebulaSpecs = [
      { pos: [-520, 180, -2200], scale: 1650, c1: 'rgba(30, 64, 130, 0.17)', c2: 'rgba(14, 116, 144, 0.06)' },
      { pos: [840, -320, -2100], scale: 1750, c1: 'rgba(67, 56, 130, 0.14)', c2: 'rgba(49, 46, 129, 0.04)' },
      { pos: [1750, 520, 960], scale: 1950, c1: 'rgba(15, 76, 129, 0.16)', c2: 'rgba(8, 47, 73, 0.04)' },
      { pos: [-1550, 240, 1320], scale: 1850, c1: 'rgba(120, 40, 90, 0.14)', c2: 'rgba(55, 20, 70, 0.04)' },
      { pos: [0, 2000, 0], scale: 2100, c1: 'rgba(20, 60, 115, 0.13)', c2: 'rgba(10, 30, 65, 0.04)' },
    ];

    nebulaSpecs.forEach((n) => {
      const tex = this.textures.getSoftGlowTexture(n.c1, n.c2, 'rgba(0,0,0,0)');
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(n.pos[0], n.pos[1], n.pos[2]);
      sprite.scale.set(n.scale, n.scale * 0.65, 1);
      this.skyGroup.add(sprite);
    });

    this.scene.add(this.skyGroup);
  }

  getSectorInfo(sectorIndex) {
    return this.sectors[sectorIndex % this.sectors.length];
  }

  update(dt, shipPos, shipVelocity, boosting, sectorIndex, time, nearestPlanet = null, reentryIntensity = 0) {
    const targetSector = this.getSectorInfo(sectorIndex);

    // Full atmospheric skybox transition as you physically penetrate a planet's atmosphere!
    const targetFog = targetSector.fogColor.clone();
    let targetDensity = 0.00052;
    let targetStarOpacity = 0.96;

    if (nearestPlanet && nearestPlanet.inAtmosphere) {
      const depth = nearestPlanet.atmoDepth; // 0 at outer edge -> 1 at surface
      const skyCol = new THREE.Color(nearestPlanet.planet.skyColor || nearestPlanet.planet.atmoColor);
      targetFog.lerp(skyCol, Math.pow(depth, 0.85) * 0.82);
      targetDensity = THREE.MathUtils.lerp(0.00065, 0.0024, depth);
      // Daylight atmosphere dims stars overhead naturally!
      targetStarOpacity = THREE.MathUtils.lerp(0.92, 0.14, depth);
    }

    this.currentFogColor.lerp(targetFog, dt * 2.2);
    this.scene.background.copy(this.currentFogColor);
    this.scene.fog.color.copy(this.currentFogColor);
    this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, targetDensity, dt * 2.4);
    this.starMat.opacity = THREE.MathUtils.lerp(this.starMat.opacity, targetStarOpacity, dt * 2.4);
    this.rimLight.color.lerp(
      nearestPlanet && nearestPlanet.inAtmosphere
        ? new THREE.Color(nearestPlanet.planet.atmoColor)
        : targetSector.accentLight,
      dt * 1.8
    );

    // Anchor celestial skybox to ship position so distant planets/sun sit at true infinity
    this.skyGroup.position.copy(shipPos);

    // Wrap 3D starfield infinitely around the ship in every axis (X, Y, Z)
    const starPos = this.starPoints.geometry.attributes.position.array;
    const sBox = this.starBoxSize;
    const sHalf = sBox * 0.5;
    const sx = shipPos.x;
    const sy = shipPos.y;
    const sz = shipPos.z;

    for (let i = 0; i < this.starCount; i++) {
      const ix = i * 3;
      let dx = starPos[ix] - sx;
      let dy = starPos[ix + 1] - sy;
      let dz = starPos[ix + 2] - sz;

      if (dx > sHalf) starPos[ix] -= sBox;
      else if (dx < -sHalf) starPos[ix] += sBox;

      if (dy > sHalf) starPos[ix + 1] -= sBox;
      else if (dy < -sHalf) starPos[ix + 1] += sBox;

      if (dz > sHalf) starPos[ix + 2] -= sBox;
      else if (dz < -sHalf) starPos[ix + 2] += sBox;
    }
    this.starPoints.geometry.attributes.position.needsUpdate = true;

    // Wrap 3D micro-dust streaks around the ship & elongate along true 3D flight velocity
    const dustArr = this.dustLines.geometry.attributes.position.array;
    const dBox = this.dustBoxSize;
    const dHalf = dBox * 0.5;
    const speed = shipVelocity.length();
    const isReentry = reentryIntensity > 0.15;
    const streakScale = isReentry ? 0.19 : boosting ? 0.14 : 0.055;
    const trailX = -shipVelocity.x * streakScale;
    const trailY = -shipVelocity.y * streakScale;
    const trailZ = -shipVelocity.z * streakScale;

    this.dustMat.opacity = isReentry
      ? 0.45 + reentryIntensity * 0.45
      : boosting
      ? 0.52
      : Math.min(0.28, 0.1 + speed * 0.002);
    this.dustMat.color.setHex(
      isReentry
        ? 0xfb923c
        : nearestPlanet && nearestPlanet.inAtmosphere
        ? 0xe2f1ff
        : boosting
        ? 0xe0f2fe
        : 0x94a3b8
    );

    for (let i = 0; i < this.dustCount; i++) {
      const p = this.dustPoints[i];
      if (p.x - sx > dHalf) p.x -= dBox;
      else if (p.x - sx < -dHalf) p.x += dBox;

      if (p.y - sy > dHalf) p.y -= dBox;
      else if (p.y - sy < -dHalf) p.y += dBox;

      if (p.z - sz > dHalf) p.z -= dBox;
      else if (p.z - sz < -dHalf) p.z += dBox;

      const idx = i * 6;
      dustArr[idx] = p.x;
      dustArr[idx + 1] = p.y;
      dustArr[idx + 2] = p.z;
      dustArr[idx + 3] = p.x + trailX;
      dustArr[idx + 4] = p.y + trailY;
      dustArr[idx + 5] = p.z + trailZ;
    }
    this.dustLines.geometry.attributes.position.needsUpdate = true;
  }
}
