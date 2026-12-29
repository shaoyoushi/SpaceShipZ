/* ============================================================
   SpaceShipZ — Deployable Planetary Scout Vehicles
   1. FlightCapsule: nimble low-altitude hover/scout pod
   2. PlanetaryRover: 4-wheeled all-terrain surface car
   Local space for both: +Y up, -Z forward.
   ============================================================ */

class FlightCapsule {
  constructor(textures) {
    this.textures = textures;
    this.group = new THREE.Group();
    this.exterior = new THREE.Group();
    this.cockpit = new THREE.Group();
    this.group.add(this.exterior);
    this.group.add(this.cockpit);

    const hullMaps = textures.getHullMaps('#e2e8f0', '#94a3b8', '#0ea5e9');
    const darkMaps = textures.getHullMaps('#1e293b', '#0f172a', '#38bdf8');

    const hullMat = new THREE.MeshStandardMaterial({
      map: hullMaps.map,
      bumpMap: hullMaps.bumpMap,
      bumpScale: 0.03,
      roughness: 0.34,
      metalness: 0.65,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      map: darkMaps.map,
      bumpMap: darkMaps.bumpMap,
      bumpScale: 0.03,
      roughness: 0.45,
      metalness: 0.8,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b2540,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.28,
      roughness: 0.06,
      metalness: 0.8,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // Rounded egg-like scout capsule hull
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.15, 22, 16), hullMat);
    body.scale.set(0.95, 0.72, 1.45);
    body.position.set(0, 0.95, 0);
    this.exterior.add(body);

    // Lower armored skid frame
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.26, 2.2), darkMat);
    belly.position.set(0, 0.32, 0.05);
    this.exterior.add(belly);

    // Twin short landing skids
    [-0.78, 0.78].forEach((sx) => {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 2.15), darkMat);
      skid.position.set(sx, 0.04, 0.05);
      this.exterior.add(skid);
      [-0.65, 0.65].forEach((sz) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.36, 8), darkMat);
        strut.position.set(sx * 0.9, 0.2, sz);
        strut.rotation.z = sx > 0 ? 0.28 : -0.28;
        this.exterior.add(strut);
      });
    });

    // Panoramic front glass bubble canopy
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.86, 20, 14), glassMat);
    canopy.scale.set(0.92, 0.68, 1.05);
    canopy.position.set(0, 1.18, -0.58);
    this.exterior.add(canopy);

    // Side vectored hover-thruster nacelles
    const nacGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.1, 12);
    nacGeo.rotateX(Math.PI / 2);
    const plumeGeo = new THREE.ConeGeometry(0.2, 1.15, 10, 1, true);
    plumeGeo.rotateX(Math.PI / 2);
    plumeGeo.translate(0, 0, 0.58);
    this.plumeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.plumes = [];
    [-1.22, 1.22].forEach((nx) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.42), darkMat);
      arm.position.set(nx * 0.78, 0.82, 0.15);
      this.exterior.add(arm);

      const nac = new THREE.Mesh(nacGeo, darkMat);
      nac.position.set(nx, 0.82, 0.15);
      this.exterior.add(nac);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 16), trimMat);
      ring.position.set(nx, 0.82, 0.7);
      this.exterior.add(ring);

      const plume = new THREE.Mesh(plumeGeo, this.plumeMat);
      plume.position.set(nx, 0.82, 0.72);
      this.exterior.add(plume);
      this.plumes.push(plume);
    });

    // Ventral hover pads & glow cones
    const hoverGeo = new THREE.ConeGeometry(0.16, 1.0, 10, 1, true);
    hoverGeo.rotateX(Math.PI);
    hoverGeo.translate(0, -0.5, 0);
    this.hoverMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hoverJets = [];
    [
      [-0.55, 0.22, -0.65],
      [0.55, 0.22, -0.65],
      [-0.55, 0.22, 0.75],
      [0.55, 0.22, 0.75],
    ].forEach(([hx, hy, hz]) => {
      const jet = new THREE.Mesh(hoverGeo, this.hoverMat);
      jet.position.set(hx, hy, hz);
      this.exterior.add(jet);
      this.hoverJets.push(jet);
    });

    // Top nav beacon + soft headlight
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), trimMat);
    beacon.position.set(0, 1.78, 0.55);
    this.exterior.add(beacon);

    this.headlight = new THREE.PointLight(0xe0f2fe, 1.4, 24);
    this.headlight.position.set(0, 0.9, -2.0);
    this.group.add(this.headlight);

    // Compact first-person bubble canopy frame
    const fpDash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.45), darkMat);
    fpDash.position.set(0, 0.78, -0.95);
    fpDash.rotation.x = 0.25;
    this.cockpit.add(fpDash);

    const fpStrip = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.02, 0.03), trimMat);
    fpStrip.position.set(0, 0.89, -0.78);
    this.cockpit.add(fpStrip);

    [-0.78, 0.78].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.05, 0.065), darkMat);
      pillar.position.set(px, 1.25, -0.78);
      pillar.rotation.z = px > 0 ? 0.28 : -0.28;
      pillar.rotation.x = 0.24;
      this.cockpit.add(pillar);
    });

    const fpArch = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.065, 0.08), darkMat);
    fpArch.position.set(0, 1.66, -0.62);
    this.cockpit.add(fpArch);

    this.cockpit.visible = false;
    this.group.traverse((o) => {
      if (o.isMesh) o.frustumCulled = false;
    });
  }

  setFirstPerson(isFP) {
    this.exterior.visible = !isFP;
    this.cockpit.visible = isFP;
  }

  update(dt, active, speedRatio, turbo, time) {
    const flicker = 0.88 + Math.sin(time * 52) * 0.14;
    this.plumeMat.color.setHex(turbo ? 0xfbbf24 : 0x38bdf8);
    for (const p of this.plumes) {
      p.visible = active;
      p.scale.set(1, 1, (0.35 + speedRatio * 1.15 + (turbo ? 0.8 : 0)) * flicker);
    }
    for (const j of this.hoverJets) {
      j.visible = active;
      j.scale.set(1, (0.65 + (turbo ? 0.35 : 0)) * flicker, 1);
    }
  }
}

class PlanetaryRover {
  constructor(textures) {
    this.textures = textures;
    this.group = new THREE.Group();
    this.exterior = new THREE.Group();
    this.cockpit = new THREE.Group();
    this.group.add(this.exterior);
    this.group.add(this.cockpit);
    this.wheels = [];
    this.frontSteerPivots = [];

    const hullMaps = textures.getHullMaps('#f1f5f9', '#cbd5e1', '#f97316');
    const bodyMat = new THREE.MeshStandardMaterial({
      map: hullMaps.map,
      bumpMap: hullMaps.bumpMap,
      bumpScale: 0.03,
      roughness: 0.42,
      metalness: 0.52,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.52,
      metalness: 0.78,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.92,
      metalness: 0.08,
    });
    const hubMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.38,
      metalness: 0.65,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b2540,
      emissive: 0x082f49,
      emissiveIntensity: 0.2,
      roughness: 0.08,
      metalness: 0.75,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.78,
    });
    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });

    // Low armored chassis bed
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 3.85), frameMat);
    chassis.position.set(0, 0.66, 0);
    this.exterior.add(chassis);

    // Sculpted rover cab + hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 1.3), bodyMat);
    hood.position.set(0, 1.0, -1.2);
    hood.rotation.x = 0.08;
    this.exterior.add(hood);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.78, 1.65), bodyMat);
    cabin.position.set(0, 1.28, 0.15);
    this.exterior.add(cabin);

    // Sloped windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.62, 0.12), glassMat);
    windshield.position.set(0, 1.34, -0.68);
    windshield.rotation.x = -0.35;
    this.exterior.add(windshield);

    // Rear cargo rack + orange spare canister + comms whip antenna
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, 0.95), frameMat);
    rack.position.set(0, 1.0, 1.42);
    this.exterior.add(rack);

    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.85, 10), hubMat);
    canister.rotation.z = Math.PI / 2;
    canister.position.set(0, 1.26, 1.45);
    this.exterior.add(canister);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.25, 6), frameMat);
    antenna.position.set(-0.72, 2.15, 0.85);
    this.exterior.add(antenna);

    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    tip.position.set(-0.72, 2.8, 0.85);
    this.exterior.add(tip);

    // Roof LED light bar
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.09, 0.12), headLightMat);
    lightBar.position.set(0, 1.72, -0.45);
    this.exterior.add(lightBar);

    // Front bumper headlights & rear brake lights
    [-0.68, 0.68].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headLightMat);
      hl.position.set(lx, 0.88, -1.94);
      this.exterior.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), tailLightMat);
      tl.position.set(lx, 0.88, 1.94);
      this.exterior.add(tl);
    });

    // 4 Oversized chunky off-road wheels with suspension arms & orange hubs
    const wheelGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.46, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.5, 8);
    hubGeo.rotateZ(Math.PI / 2);

    const wheelSpecs = [
      { x: -1.32, z: -1.22, front: true },
      { x: 1.32, z: -1.22, front: true },
      { x: -1.32, z: 1.22, front: false },
      { x: 1.32, z: 1.22, front: false },
    ];
    wheelSpecs.forEach(({ x, z, front }) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.18), frameMat);
      arm.position.set(x * 0.78, 0.58, z);
      this.exterior.add(arm);

      const steerPivot = new THREE.Group();
      steerPivot.position.set(x, 0.56, z);
      const wheelGroup = new THREE.Group();
      wheelGroup.add(new THREE.Mesh(wheelGeo, tireMat));
      wheelGroup.add(new THREE.Mesh(hubGeo, hubMat));
      // Spoke bar so wheel rotation reads crisply
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.75, 0.08), frameMat);
      wheelGroup.add(spoke);

      steerPivot.add(wheelGroup);
      this.exterior.add(steerPivot);
      this.wheels.push(wheelGroup);
      if (front) this.frontSteerPivots.push(steerPivot);
    });

    // Rover headlights point light
    this.headlight = new THREE.PointLight(0xfef3c7, 1.5, 26);
    this.headlight.position.set(0, 1.2, -2.9);
    this.group.add(this.headlight);

    // First-person rover windshield / hood / dash view
    const fpHood = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.18, 1.15), bodyMat);
    fpHood.position.set(0, 0.96, -1.25);
    this.cockpit.add(fpHood);

    const fpDash = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 0.42), frameMat);
    fpDash.position.set(0, 1.06, -0.68);
    this.cockpit.add(fpDash);

    const fpBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.02, 0.03),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    fpBar.position.set(0, 1.185, -0.52);
    this.cockpit.add(fpBar);

    [-0.84, 0.84].forEach((px) => {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.07), frameMat);
      aPillar.position.set(px, 1.44, -0.58);
      aPillar.rotation.x = 0.3;
      this.cockpit.add(aPillar);
    });

    this.cockpit.visible = false;
    this.group.traverse((o) => {
      if (o.isMesh) o.frustumCulled = false;
    });
  }

  setFirstPerson(isFP) {
    this.exterior.visible = !isFP;
    this.cockpit.visible = isFP;
  }

  update(dt, forwardSpeed, steerInput) {
    // Spin wheels proportionally to ground speed (circumference = 2π * 0.56)
    const wheelSpin = -(forwardSpeed / 0.56) * dt;
    for (const w of this.wheels) {
      w.rotation.x += wheelSpin;
    }
    const targetSteer = -steerInput * 0.38;
    for (const p of this.frontSteerPivots) {
      p.rotation.y = THREE.MathUtils.lerp(p.rotation.y, targetSteer, Math.min(1, dt * 10));
    }
  }
}
