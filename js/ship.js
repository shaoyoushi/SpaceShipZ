/* ============================================================
   SpaceShipZ — Realistic PBR Starfighter & Armored Cockpit
   4 Selectable Ship Classes: Interceptor, Striker, Titan, Phantom
   ============================================================ */

const SHIP_CLASSES = {
  interceptor: {
    id: 'interceptor',
    name: 'VX-9 INTERCEPTOR',
    role: 'BALANCED',
    hull: '#cfd9e6',
    trim: '#94a3b8',
    accent: '#0284c7',
    glow: 0x38bdf8,
    speedMult: 1.0,
    turnMult: 1.0,
    boostCap: 100,
    shields: 3,
    weaponRate: 1.0,
    wingSpan: 2.55,
    wingScale: 1.0,
    bodyScale: [1, 1, 1],
    finStyle: 'twin',
    canards: false,
  },
  striker: {
    id: 'striker',
    name: 'XR-4 STRIKER',
    role: 'FAST SCOUT',
    hull: '#d1fae5',
    trim: '#6ee7b7',
    accent: '#059669',
    glow: 0x34d399,
    speedMult: 1.24,
    turnMult: 1.28,
    boostCap: 120,
    shields: 2,
    weaponRate: 1.18,
    wingSpan: 1.95,
    wingScale: 0.78,
    bodyScale: [0.84, 0.86, 1.16],
    finStyle: 'single',
    canards: true,
  },
  titan: {
    id: 'titan',
    name: 'TITAN HEAVY',
    role: 'ARMORED',
    hull: '#cbd5e1',
    trim: '#94a3b8',
    accent: '#d97706',
    glow: 0xfb923c,
    speedMult: 0.86,
    turnMult: 0.82,
    boostCap: 90,
    shields: 5,
    weaponRate: 0.9,
    wingSpan: 2.85,
    wingScale: 1.28,
    bodyScale: [1.34, 1.24, 1.04],
    finStyle: 'twin',
    canards: false,
    heavyPods: true,
  },
  phantom: {
    id: 'phantom',
    name: 'PHANTOM STEALTH',
    role: 'STEALTH',
    hull: '#334155',
    trim: '#1e293b',
    accent: '#7c3aed',
    glow: 0xc084fc,
    speedMult: 1.12,
    turnMult: 1.14,
    boostCap: 145,
    shields: 3,
    weaponRate: 1.06,
    wingSpan: 3.15,
    wingScale: 1.08,
    bodyScale: [1.08, 0.74, 1.1],
    finStyle: 'vtail',
    canards: false,
  },
};

class Spaceship {
  constructor(scene, textures, shipClassId = 'interceptor') {
    this.scene = scene;
    this.textures = textures;
    this.shipClassId = SHIP_CLASSES[shipClassId] ? shipClassId : 'interceptor';
    this.spec = SHIP_CLASSES[this.shipClassId];

    // Root transform for the ship
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Visual banking/rolling sub-group
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    // Separate exterior & first-person cockpit hierarchies
    this.exteriorGroup = new THREE.Group();
    this.cockpitPivot = new THREE.Group();
    this.cockpitGroup = new THREE.Group();
    this.bodyPivot.add(this.exteriorGroup);
    this.cockpitPivot.position.set(0, 0.34, -0.42);
    this.cockpitPivot.add(this.cockpitGroup);
    this.root.add(this.cockpitPivot);

    // Free 3D flight state (no bounding box — fly anywhere in 3D space!)
    this.worldVelocity = new THREE.Vector3(0, 0, -68);
    this.prevPosition = new THREE.Vector3(0, 0, 0);
    this.yawVel = 0;
    this.pitchVel = 0;
    this.rollVel = 0;
    this.visualBank = 0;
    this.roll = 0;
    this.pitch = 0;
    this.invulnTimer = 0;
    this.shieldFlashTimer = 0;
    this.muzzleFlashTimer = 0;
    this.recoilOffset = 0;
    this.hitRadius = 1.12;
    this._mfdTimer = 0;
    this._throttlePos = 0.35;

    // Reusable axes & temp vectors
    this._axisX = new THREE.Vector3(1, 0, 0);
    this._axisY = new THREE.Vector3(0, 1, 0);
    this._axisZ = new THREE.Vector3(0, 0, 1);
    this._tmpQuat = new THREE.Quaternion();
    this._tmpForward = new THREE.Vector3();

    this._buildExterior();
    this._buildCockpit();
    this._buildTrajectorySight();

    this.setFirstPersonVisibility(false);
  }

  setShipClass(classId) {
    const id = SHIP_CLASSES[classId] ? classId : 'interceptor';
    if (id === this.shipClassId) return this.spec;
    this.shipClassId = id;
    this.spec = SHIP_CLASSES[id];

    // Clear and rebuild exterior geometry cleanly for the new ship silhouette & colors
    while (this.exteriorGroup.children.length > 0) {
      this.exteriorGroup.remove(this.exteriorGroup.children[0]);
    }
    if (this.muzzleLight && this.muzzleLight.parent) {
      this.root.remove(this.muzzleLight);
    }
    this._buildExterior();
    this.setFirstPersonVisibility(this.cockpitPivot.visible);
    return this.spec;
  }

  _buildExterior() {
    const spec = this.spec || SHIP_CLASSES.interceptor;
    const glowHex = spec.glow || 0x38bdf8;
    const glowCss = '#' + glowHex.toString(16).padStart(6, '0');
    const hullMaps = this.textures.getHullMaps(spec.hull, spec.trim, spec.accent);
    const darkMaps = this.textures.getHullMaps('#222c3d', '#161f2e', glowCss);

    const hullMat = new THREE.MeshStandardMaterial({
      map: hullMaps.map,
      bumpMap: hullMaps.bumpMap,
      bumpScale: 0.045,
      roughness: 0.36,
      metalness: 0.78,
    });
    const darkArmorMat = new THREE.MeshStandardMaterial({
      map: darkMaps.map,
      bumpMap: darkMaps.bumpMap,
      bumpScale: 0.04,
      roughness: 0.48,
      metalness: 0.82,
    });
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.32,
      metalness: 0.9,
    });
    const canopyMat = new THREE.MeshPhysicalMaterial({
      color: 0x071a2f,
      emissive: 0x082f49,
      emissiveIntensity: 0.25,
      roughness: 0.08,
      metalness: 0.85,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.92,
    });

    // Breakable 3D ship part groups & structural integrity
    this.partGroups = {
      nose: new THREE.Group(),
      leftWing: new THREE.Group(),
      rightWing: new THREE.Group(),
      leftFin: new THREE.Group(),
      rightFin: new THREE.Group(),
    };
    Object.values(this.partGroups).forEach((g) => this.exteriorGroup.add(g));
    this.parts = {
      leftWing: { hp: 2, maxHp: 2, broken: false, label: 'LEFT WING' },
      rightWing: { hp: 2, maxHp: 2, broken: false, label: 'RIGHT WING' },
      leftFin: { hp: 1, maxHp: 1, broken: false, label: 'LEFT TAIL FIN' },
      rightFin: { hp: 1, maxHp: 1, broken: false, label: 'RIGHT TAIL FIN' },
      nose: { hp: 2, maxHp: 2, broken: false, label: 'NOSE CONE' },
      hull: { hp: 3, maxHp: 3, broken: false, label: 'CORE HULL' },
    };

    // Sculpted forward nose cone + sensor radome tip (breakable: nose)
    const noseGeo = new THREE.ConeGeometry(0.56, 2.55, 8);
    noseGeo.rotateX(-Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, hullMat);
    nose.position.set(0, 0, -2.4);
    nose.scale.set(1.18, 0.68, 1);
    this.partGroups.nose.add(nose);

    const radomeGeo = new THREE.ConeGeometry(0.16, 0.55, 8);
    radomeGeo.rotateX(-Math.PI / 2);
    const radome = new THREE.Mesh(radomeGeo, darkArmorMat);
    radome.position.set(0, -0.02, -3.72);
    this.partGroups.nose.add(radome);

    // Main fuselage body + chined side cowlings (scaled per ship class)
    const [bx, by, bz] = spec.bodyScale || [1, 1, 1];
    const fuselageGeo = new THREE.BoxGeometry(1.18 * bx, 0.64 * by, 2.55 * bz);
    const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
    fuselage.position.set(0, 0, -0.08);
    this.exteriorGroup.add(fuselage);

    // Optional forward canards for agile scout (XR-4 Striker)
    if (spec.canards) {
      const canardGeo = new THREE.BoxGeometry(1.6, 0.06, 0.55);
      const canard = new THREE.Mesh(canardGeo, darkArmorMat);
      canard.position.set(0, -0.02, -1.7);
      this.partGroups.nose.add(canard);
    }

    // Optional heavy shoulder weapon pods (Titan Heavy)
    if (spec.heavyPods) {
      const podGeo = new THREE.BoxGeometry(0.55, 0.52, 2.1);
      [-1.08, 1.08].forEach((px) => {
        const pod = new THREE.Mesh(podGeo, darkArmorMat);
        pod.position.set(px, 0.12, 0.15);
        this.exteriorGroup.add(pod);
      });
    }

    // Side air/radiator intake housings
    const intakeGeo = new THREE.BoxGeometry(0.42, 0.44, 1.85);
    [-0.76, 0.76].forEach((ix) => {
      const intake = new THREE.Mesh(intakeGeo, darkArmorMat);
      intake.position.set(ix, -0.06, -0.18);
      intake.rotation.z = ix > 0 ? -0.18 : 0.18;
      this.exteriorGroup.add(intake);
    });

    // Dorsal armored spine + tactical comms fin
    const spineGeo = new THREE.BoxGeometry(0.48, 0.26, 2.25);
    const spine = new THREE.Mesh(spineGeo, darkArmorMat);
    spine.position.set(0, 0.35, 0.12);
    this.exteriorGroup.add(spine);

    // Reflective smoked-glass cockpit canopy
    const canopyGeo = new THREE.SphereGeometry(0.47, 24, 16);
    canopyGeo.scale(0.96, 0.56, 2.2);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 0.34, -0.82);
    this.exteriorGroup.add(canopy);

    // Canopy armored bow frame
    const canopyArch = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 8, 18, Math.PI), darkArmorMat);
    canopyArch.position.set(0, 0.28, -0.58);
    canopyArch.scale.set(0.98, 0.65, 1);
    this.exteriorGroup.add(canopyArch);

    // Swept-back delta wings (left & right) scaled per ship class
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -0.88 * spec.wingScale);
    wingShape.lineTo(spec.wingSpan, 0.58 * spec.wingScale);
    wingShape.lineTo(spec.wingSpan * 0.92, 1.1 * spec.wingScale);
    wingShape.lineTo(0, 0.96 * spec.wingScale);
    wingShape.closePath();

    const wingExtrude = { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 };
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, wingExtrude);
    wingGeo.rotateX(Math.PI / 2);

    const rightWing = new THREE.Mesh(wingGeo, hullMat);
    rightWing.position.set(0.42, 0.04, 0.05);
    rightWing.rotation.z = -0.07;
    this.partGroups.rightWing.add(rightWing);

    const leftWing = rightWing.clone();
    leftWing.scale.x = -1;
    leftWing.position.x = -0.42;
    leftWing.rotation.z = 0.07;
    this.partGroups.leftWing.add(leftWing);

    // Subtle dark-metallic wing leading-edge armor plates
    const edgeGeo = new THREE.BoxGeometry(1.9, 0.04, 0.16);
    const edgeR = new THREE.Mesh(edgeGeo, darkArmorMat);
    edgeR.position.set(1.52, 0.05, 0.22);
    edgeR.rotation.y = -0.5;
    edgeR.rotation.z = -0.07;
    this.partGroups.rightWing.add(edgeR);

    const edgeL = edgeR.clone();
    edgeL.position.x = -1.52;
    edgeL.rotation.y = 0.5;
    edgeL.rotation.z = 0.07;
    this.partGroups.leftWing.add(edgeL);

    // Vertical stabilizers (twin, single dorsal, or stealth V-tail)
    const finGeo = new THREE.BoxGeometry(0.08, spec.finStyle === 'single' ? 1.08 : 0.85, 1.15);
    if (spec.finStyle === 'single') {
      const centerFin = new THREE.Mesh(finGeo, darkArmorMat);
      centerFin.position.set(0, 0.62, 0.88);
      this.partGroups.rightFin.add(centerFin);
      const stub = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.25, 0.7), darkArmorMat);
      stub.position.set(-0.62, 0.28, 0.85);
      this.partGroups.leftFin.add(stub);
    } else if (spec.finStyle === 'vtail') {
      const finR = new THREE.Mesh(finGeo, darkArmorMat);
      finR.position.set(0.92, 0.36, 0.96);
      finR.rotation.z = -0.95;
      this.partGroups.rightFin.add(finR);
      const finL = finR.clone();
      finL.position.x = -0.92;
      finL.rotation.z = 0.95;
      this.partGroups.leftFin.add(finL);
    } else {
      const finR = new THREE.Mesh(finGeo, darkArmorMat);
      finR.position.set(0.72 * bx, 0.44 * by, 0.88);
      finR.rotation.z = -0.42;
      this.partGroups.rightFin.add(finR);
      const finL = finR.clone();
      finL.position.x = -0.72 * bx;
      finL.rotation.z = 0.42;
      this.partGroups.leftFin.add(finL);
    }

    // Realistic aviation wingtip navigation beacons + soft glow halos
    const navGeo = new THREE.SphereGeometry(0.08, 8, 8);
    const portNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
    portNav.position.set(-2.86, -0.18, 0.86);
    this.partGroups.leftWing.add(portNav);

    const starNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0x34d399 }));
    starNav.position.set(2.86, -0.18, 0.86);
    this.partGroups.rightWing.add(starNav);

    // Twin under-wing plasma autocannons with recoil barrels & soft glow muzzle flares
    const housingGeo = new THREE.BoxGeometry(0.22, 0.18, 0.9);
    const barrelGeo = new THREE.CylinderGeometry(0.045, 0.065, 1.35, 10);
    barrelGeo.rotateX(Math.PI / 2);

    const flashTex = this.textures.getSoftGlowTexture(
      'rgba(255,255,255,1)',
      'rgba(103,232,249,0.75)',
      'rgba(0,0,0,0)'
    );
    this.extMuzzleMat = new THREE.SpriteMaterial({
      map: flashTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.extBarrels = [];
    this.extMuzzles = [];
    [-1.44, 1.44].forEach((cx) => {
      const targetWing = cx < 0 ? this.partGroups.leftWing : this.partGroups.rightWing;
      const housing = new THREE.Mesh(housingGeo, darkArmorMat);
      housing.position.set(cx, -0.14, 0.0);
      targetWing.add(housing);

      const barrel = new THREE.Mesh(barrelGeo, gunmetalMat);
      barrel.position.set(cx, -0.14, -0.68);
      targetWing.add(barrel);
      this.extBarrels.push(barrel);

      const muzzle = new THREE.Sprite(this.extMuzzleMat);
      muzzle.position.set(cx, -0.14, -1.42);
      muzzle.scale.set(1.15, 1.15, 1);
      targetWing.add(muzzle);
      this.extMuzzles.push(muzzle);
    });

    // Twin sculpted thruster nozzle bells + volumetric layered plasma exhaust
    const nozzleOuterGeo = new THREE.CylinderGeometry(0.24, 0.31, 1.25, 16);
    nozzleOuterGeo.rotateX(Math.PI / 2);
    const nozzleCoreGeo = new THREE.CircleGeometry(0.22, 16);

    const flameOuterGeo = new THREE.ConeGeometry(0.25, 2.2, 14, 1, true);
    flameOuterGeo.rotateX(Math.PI / 2);
    flameOuterGeo.translate(0, 0, 1.1);

    const flameInnerGeo = new THREE.ConeGeometry(0.13, 1.45, 12, 1, true);
    flameInnerGeo.rotateX(Math.PI / 2);
    flameInnerGeo.translate(0, 0, 0.72);

    const exhaustHaloTex = this.textures.getSoftGlowTexture(
      'rgba(224,242,254,0.95)',
      'rgba(56,189,248,0.45)',
      'rgba(0,0,0,0)'
    );
    this.exhaustHaloMat = new THREE.SpriteMaterial({
      map: exhaustHaloTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.flameOuterMat = new THREE.MeshBasicMaterial({
      color: glowHex,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.flameInnerMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.nozzleGlowMat = new THREE.MeshBasicMaterial({ color: glowHex });

    this.flames = [];
    this.exhaustHalos = [];
    [-0.42, 0.42].forEach((ex) => {
      const nozzle = new THREE.Mesh(nozzleOuterGeo, gunmetalMat);
      nozzle.position.set(ex, -0.04, 0.92);
      this.exteriorGroup.add(nozzle);

      const core = new THREE.Mesh(nozzleCoreGeo, this.nozzleGlowMat);
      core.position.set(ex, -0.04, 1.56);
      this.exteriorGroup.add(core);

      const flameGroup = new THREE.Group();
      flameGroup.position.set(ex, -0.04, 1.54);
      flameGroup.add(new THREE.Mesh(flameOuterGeo, this.flameOuterMat));
      flameGroup.add(new THREE.Mesh(flameInnerGeo, this.flameInnerMat));
      this.exteriorGroup.add(flameGroup);
      this.flames.push(flameGroup);

      const halo = new THREE.Sprite(this.exhaustHaloMat);
      halo.position.set(ex, -0.04, 1.72);
      halo.scale.set(1.5, 1.5, 1);
      this.exteriorGroup.add(halo);
      this.exhaustHalos.push(halo);
    });

    // Dynamic engine light & weapon muzzle flash light (illuminates hull/cockpit when firing!)
    this.engineLight = new THREE.PointLight(0x38bdf8, 2.2, 12);
    this.engineLight.position.set(0, 0, 2.3);
    this.exteriorGroup.add(this.engineLight);

    this.muzzleLight = new THREE.PointLight(0x67e8f9, 0, 14);
    this.muzzleLight.position.set(0, 0.1, -2.2);
    this.root.add(this.muzzleLight);

    // Translucent hexagonal energy shield bubble (visible on impact or recharge)
    const shieldGeo = new THREE.IcosahedronGeometry(2.4, 2);
    shieldGeo.scale(1.22, 0.65, 1.15);
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shieldMesh = new THREE.Mesh(shieldGeo, this.shieldMat);
    this.exteriorGroup.add(this.shieldMesh);

    // Retractable landing skids underneath the hull (visible when landing/landed in 3rd-person)
    this.landingGearGroup = new THREE.Group();
    const strutGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.72, 8);
    const padGeo = new THREE.BoxGeometry(0.28, 0.08, 0.85);
    [
      [-0.78, -0.58, -0.65],
      [0.78, -0.58, -0.65],
      [-0.68, -0.58, 0.95],
      [0.68, -0.58, 0.95],
    ].forEach(([lx, ly, lz]) => {
      const strut = new THREE.Mesh(strutGeo, gunmetalMat);
      strut.position.set(lx, ly + 0.28, lz);
      this.landingGearGroup.add(strut);

      const pad = new THREE.Mesh(padGeo, darkArmorMat);
      pad.position.set(lx, ly - 0.06, lz);
      this.landingGearGroup.add(pad);
    });
    this.landingGearGroup.visible = false;
    this.exteriorGroup.add(this.landingGearGroup);

    // 4 Ventral VTOL hover/landing thruster plumes underneath wings & hull
    this.vtolJetsGroup = new THREE.Group();
    const vtolConeGeo = new THREE.ConeGeometry(0.18, 1.85, 10, 1, true);
    vtolConeGeo.rotateX(Math.PI); // Point downward (-Y)
    vtolConeGeo.translate(0, -0.92, 0);
    this.vtolMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.vtolPlumes = [];
    [
      [-1.05, -0.22, -0.4],
      [1.05, -0.22, -0.4],
      [-0.85, -0.22, 0.75],
      [0.85, -0.22, 0.75],
    ].forEach(([vx, vy, vz]) => {
      const jet = new THREE.Mesh(vtolConeGeo, this.vtolMat);
      jet.position.set(vx, vy, vz);
      this.vtolJetsGroup.add(jet);
      this.vtolPlumes.push(jet);
    });
    this.vtolLight = new THREE.PointLight(0x38bdf8, 0, 16);
    this.vtolLight.position.set(0, -1.6, 0.1);
    this.vtolJetsGroup.add(this.vtolLight);
    this.vtolJetsGroup.visible = false;
    this.exteriorGroup.add(this.vtolJetsGroup);
  }

  _buildCockpit() {
    // High-detail armored aerospace cockpit anchored at pilot's eye (0, 0.34, -0.42)
    // Features: live dynamic 3-panel MFD avionics (real-time 3D tactical radar, diagnostics,
    // planetary scanner), animated HOTAS flight stick, sliding throttle lever, warning lamps,
    // overhead avionics switch panel, double-ribbed canopy struts, and subtle glass canopy.
    const cockpitMaps = this.textures.getHullMaps('#172030', '#0e1522', '#0ea5e9');
    const bezelMaps = this.textures.getHullMaps('#0d1320', '#090e18', '#38bdf8');
    const frameMat = new THREE.MeshStandardMaterial({
      map: cockpitMaps.map,
      bumpMap: cockpitMaps.bumpMap,
      bumpScale: 0.032,
      roughness: 0.44,
      metalness: 0.84,
    });
    const darkBezelMat = new THREE.MeshStandardMaterial({
      map: bezelMaps.map,
      roughness: 0.5,
      metalness: 0.88,
    });
    const rubberGripMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.82,
      metalness: 0.18,
    });
    const trimMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
    });

    // Subtle internal cyan cockpit instrument glow light
    this.cockpitInteriorLight = new THREE.PointLight(0x38bdf8, 1.15, 3.8);
    this.cockpitInteriorLight.position.set(0, -0.25, -0.78);
    this.cockpitGroup.add(this.cockpitInteriorLight);

    // Lower armored glare-shield cowling & angled main console (framed cleanly above bottom HUD)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.42, 0.92), frameMat);
    dash.position.set(0, -0.66, -1.34);
    dash.rotation.x = 0.24;
    this.cockpitGroup.add(dash);

    // Sculpted upper glare-shield lip casting shadow over MFDs
    const glareLip = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.05, 0.22), darkBezelMat);
    glareLip.position.set(0, -0.39, -1.12);
    glareLip.rotation.x = 0.1;
    this.cockpitGroup.add(glareLip);

    // Glowing cyan instrument eyebrow trim
    const dashStrip = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.014, 0.025), trimMat);
    dashStrip.position.set(0, -0.415, -1.03);
    this.cockpitGroup.add(dashStrip);

    // ---------- Live Dynamic 3-Panel MFD Avionics Canvas ----------
    this.mfdCanvas = document.createElement('canvas');
    this.mfdCanvas.width = 640;
    this.mfdCanvas.height = 180;
    this.mfdCtx = this.mfdCanvas.getContext('2d');
    this.mfdTexture = new THREE.CanvasTexture(this.mfdCanvas);
    this.mfdTexture.minFilter = THREE.LinearFilter;

    const mfdMat = new THREE.MeshBasicMaterial({
      map: this.mfdTexture,
      transparent: true,
      opacity: 0.96,
    });
    // Center wide tactical MFD bezel + screen (positioned so all 3 panels are 100% visible!)
    const mfdBezel = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.38, 0.04), darkBezelMat);
    mfdBezel.position.set(0, -0.53, -1.04);
    mfdBezel.rotation.x = -0.26;
    this.cockpitGroup.add(mfdBezel);

    const mfdScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.34), mfdMat);
    mfdScreen.position.set(0, -0.525, -1.016);
    mfdScreen.rotation.x = -0.26;
    this.cockpitGroup.add(mfdScreen);

    // Physical 3D MFD bezel buttons along bottom edge
    const btnGeo = new THREE.BoxGeometry(0.055, 0.016, 0.02);
    const btnMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = -5; i <= 5; i++) {
      const btn = new THREE.Mesh(btnGeo, i % 3 === 0 ? btnMat : darkBezelMat);
      btn.position.set(i * 0.105, -0.7, -0.97);
      btn.rotation.x = -0.26;
      this.cockpitGroup.add(btn);
    }

    // ---------- Glare-Shield Warning & Status Annunciator Lamps ----------
    this.masterCautionMat = new THREE.MeshBasicMaterial({ color: 0x3f121b });
    const cautionLamp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.028, 0.025), this.masterCautionMat);
    cautionLamp.position.set(-0.68, -0.375, -1.03);
    this.cockpitGroup.add(cautionLamp);

    this.targetLockLedMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    const lockLamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.026, 0.025), this.targetLockLedMat);
    lockLamp.position.set(0, -0.368, -1.03);
    this.cockpitGroup.add(lockLamp);

    this.landReadyMat = new THREE.MeshBasicMaterial({ color: 0x0f2e24 });
    const landLamp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.028, 0.025), this.landReadyMat);
    landLamp.position.set(0.68, -0.375, -1.03);
    this.cockpitGroup.add(landLamp);

    // 3D cockpit boost & shield LED bars recessed on upper dash corners
    const gaugeBgMat = new THREE.MeshBasicMaterial({ color: 0x0b1220 });
    const gaugeBg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.028, 0.025), gaugeBgMat);
    gaugeBg.position.set(-0.42, -0.375, -1.035);
    this.cockpitGroup.add(gaugeBg);

    this.cockpitBoostMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.cockpitBoostBar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.03), this.cockpitBoostMat);
    this.cockpitBoostBar.position.set(-0.42, -0.375, -1.03);
    this.cockpitGroup.add(this.cockpitBoostBar);

    this.cockpitShieldPips = [];
    for (let i = 0; i < 3; i++) {
      const pipMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
      const pip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.03), pipMat);
      pip.position.set(0.28 + i * 0.115, -0.375, -1.03);
      this.cockpitGroup.add(pip);
      this.cockpitShieldPips.push(pip);
    }

    // ---------- Left Side Console + Animated 3D Throttle Lever ----------
    const leftSideConsole = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.85), darkBezelMat);
    leftSideConsole.position.set(-0.92, -0.66, -0.92);
    leftSideConsole.rotation.z = -0.18;
    this.cockpitGroup.add(leftSideConsole);

    // Throttle rail track + illuminated detent pips
    const railSlot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.42), rubberGripMat);
    railSlot.position.set(-0.84, -0.54, -0.92);
    this.cockpitGroup.add(railSlot);

    for (let i = 0; i < 5; i++) {
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.012, 0.015),
        new THREE.MeshBasicMaterial({ color: i === 4 ? 0xfbbf24 : 0x38bdf8 })
      );
      tick.position.set(-0.77, -0.535, -0.76 - i * 0.08);
      this.cockpitGroup.add(tick);
    }

    this.throttleGrip = new THREE.Group();
    this.throttleGrip.position.set(-0.84, -0.52, -0.92);
    const tArm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.055), frameMat);
    tArm.position.set(0, 0.06, 0);
    tArm.rotation.x = -0.22;
    this.throttleGrip.add(tArm);
    const tHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.18, 10), rubberGripMat);
    tHandle.rotation.z = Math.PI / 2;
    tHandle.position.set(0.02, 0.13, -0.02);
    this.throttleGrip.add(tHandle);
    const tLed = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.015, 0.018), trimMat);
    tLed.position.set(0.02, 0.165, -0.03);
    this.throttleGrip.add(tLed);
    this.cockpitGroup.add(this.throttleGrip);

    // ---------- Right Side Console + Animated 3D HOTAS Flight Stick ----------
    const rightSideConsole = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.85), darkBezelMat);
    rightSideConsole.position.set(0.92, -0.66, -0.92);
    rightSideConsole.rotation.z = 0.18;
    this.cockpitGroup.add(rightSideConsole);

    const stickBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 0.08, 12), rubberGripMat);
    stickBoot.position.set(0.82, -0.54, -0.92);
    this.cockpitGroup.add(stickBoot);

    this.flightStickPivot = new THREE.Group();
    this.flightStickPivot.position.set(0.82, -0.53, -0.92);
    const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.22, 10), rubberGripMat);
    stickShaft.position.set(0, 0.11, 0);
    this.flightStickPivot.add(stickShaft);
    const stickHead = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.085), frameMat);
    stickHead.position.set(0, 0.22, -0.01);
    this.flightStickPivot.add(stickHead);
    const fireCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    fireCap.position.set(0.01, 0.27, -0.01);
    this.flightStickPivot.add(fireCap);
    this.cockpitGroup.add(this.flightStickPivot);

    // ---------- Double-Ribbed Armored Canopy Pillars & Overhead Switch Panel ----------
    const strutGeo = new THREE.BoxGeometry(0.085, 1.62, 0.12);
    const subStrutGeo = new THREE.BoxGeometry(0.04, 1.48, 0.06);
    const strutGlowGeo = new THREE.BoxGeometry(0.012, 1.25, 0.02);

    [-1, 1].forEach((side) => {
      const mainStrut = new THREE.Mesh(strutGeo, frameMat);
      mainStrut.position.set(side * 1.14, 0.05, -1.04);
      mainStrut.rotation.z = side * 0.26;
      mainStrut.rotation.x = 0.22;
      this.cockpitGroup.add(mainStrut);

      // Secondary outer reinforcement rib
      const outerRib = new THREE.Mesh(subStrutGeo, darkBezelMat);
      outerRib.position.set(side * 1.28, 0.02, -0.88);
      outerRib.rotation.z = side * 0.22;
      outerRib.rotation.x = 0.18;
      this.cockpitGroup.add(outerRib);

      const innerGlow = new THREE.Mesh(strutGlowGeo, trimMat);
      innerGlow.position.set(side * 1.08, 0.04, -0.99);
      innerGlow.rotation.z = side * 0.26;
      innerGlow.rotation.x = 0.22;
      this.cockpitGroup.add(innerGlow);
    });

    // Upper armored canopy brow + Overhead Avionics Switch Panel (clearly visible at top edge)
    const brow = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.14, 0.24), frameMat);
    brow.position.set(0, 0.67, -0.96);
    brow.rotation.x = -0.15;
    this.cockpitGroup.add(brow);

    // Overhead miniature illuminated toggle switches
    const switchColors = [0x34d399, 0x38bdf8, 0x38bdf8, 0xfbbf24, 0x34d399, 0x38bdf8, 0x34d399, 0xf43f5e];
    switchColors.forEach((col, i) => {
      const sw = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.02, 0.02),
        new THREE.MeshBasicMaterial({ color: col })
      );
      sw.position.set(-0.56 + i * 0.16, 0.615, -0.88);
      this.cockpitGroup.add(sw);
    });

    // Overhead canopy grab handle
    const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.02), darkBezelMat);
    handleBar.position.set(0, 0.58, -0.88);
    this.cockpitGroup.add(handleBar);

    // Subtle curved holographic HUD combiner brackets above center glare shield
    const combinerGeo = new THREE.BoxGeometry(0.014, 0.14, 0.014);
    [-0.24, 0.24].forEach((cx) => {
      const bracket = new THREE.Mesh(combinerGeo, trimMat);
      bracket.position.set(cx, -0.29, -1.06);
      bracket.rotation.z = cx > 0 ? 0.14 : -0.14;
      this.cockpitGroup.add(bracket);
    });

    // Very subtle reflective armored canopy glass tint
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.04,
      depthWrite: false,
    });
    const canopyGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 1.38), glassMat);
    canopyGlass.position.set(0, 0.1, -1.06);
    this.cockpitGroup.add(canopyGlass);

    // Forward weathered nose hull visible over the glare shield
    const hullMaps = this.textures.getHullMaps('#94a3b8', '#64748b', '#0284c7');
    const noseTipGeo = new THREE.ConeGeometry(0.3, 1.9, 6);
    noseTipGeo.rotateX(-Math.PI / 2);
    noseTipGeo.scale(1.25, 0.42, 1);
    const noseTipMat = new THREE.MeshStandardMaterial({
      map: hullMaps.map,
      bumpMap: hullMaps.bumpMap,
      bumpScale: 0.03,
      roughness: 0.38,
      metalness: 0.75,
    });
    const noseTip = new THREE.Mesh(noseTipGeo, noseTipMat);
    noseTip.position.set(0, -0.78, -2.35);
    this.cockpitGroup.add(noseTip);

    // Wing-mounted cannon barrels peeking into lower periphery + soft glow flashes
    const podGeo = new THREE.CylinderGeometry(0.055, 0.08, 1.35, 10);
    podGeo.rotateX(Math.PI / 2);
    const podL = new THREE.Mesh(podGeo, frameMat);
    podL.position.set(-1.66, -0.76, -1.85);
    this.cockpitGroup.add(podL);

    const podR = podL.clone();
    podR.position.x = 1.66;
    this.cockpitGroup.add(podR);
    this.fpBarrels = [podL, podR];

    const fpFlashTex = this.textures.getSoftGlowTexture(
      'rgba(255,255,255,1)',
      'rgba(103,232,249,0.72)',
      'rgba(0,0,0,0)'
    );
    this.cockpitMuzzleMat = new THREE.SpriteMaterial({
      map: fpFlashTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    [-1.66, 1.66].forEach((mx) => {
      const m = new THREE.Sprite(this.cockpitMuzzleMat);
      m.position.set(mx, -0.76, -2.55);
      m.scale.set(1.25, 1.25, 1);
      this.cockpitGroup.add(m);
    });

    // Initial MFD render
    this._renderCockpitMFD({
      speedKms: 120,
      shields: 3,
      maxShields: 3,
      weaponEnergy: 100,
      kills: 0,
      locked: false,
      nearestPlanet: null,
      landed: false,
      radarBlips: [],
      time: 0,
    });
  }

  _renderCockpitMFD(data) {
    const ctx = this.mfdCtx;
    if (!ctx) return;
    const w = this.mfdCanvas.width;
    const h = this.mfdCanvas.height;

    ctx.fillStyle = '#030914';
    ctx.fillRect(0, 0, w, h);

    // Panel dividers
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.beginPath();
    ctx.moveTo(205, 8);
    ctx.lineTo(205, h - 8);
    ctx.moveTo(435, 8);
    ctx.lineTo(435, h - 8);
    ctx.stroke();

    // ---------- LEFT PANEL: LIVE 3D TACTICAL RADAR ----------
    const rx = 104;
    const ry = 96;
    const rr = 66;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 1.2;
    [22, 44, rr].forEach((r) => {
      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(rx - rr, ry);
    ctx.lineTo(rx + rr, ry);
    ctx.moveTo(rx, ry - rr);
    ctx.lineTo(rx, ry + rr);
    ctx.stroke();

    // Rotating sweep wedge
    const sweepAngle = (data.time * 2.1) % (Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.arc(rx, ry, rr, sweepAngle - 0.55, sweepAngle);
    ctx.closePath();
    ctx.fill();

    // Center player chevron
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.moveTo(rx, ry - 5);
    ctx.lineTo(rx - 4, ry + 4);
    ctx.lineTo(rx + 4, ry + 4);
    ctx.closePath();
    ctx.fill();

    // Plot live planets (emerald/cyan rings) & enemies (red triangles)
    if (data.radarBlips) {
      for (const b of data.radarBlips) {
        const bx = rx + b.x * rr;
        const by = ry + b.y * rr;
        if (b.kind === 'planet') {
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bx, by, 5, 0, Math.PI * 2);
          ctx.stroke();
        } else if (b.kind === 'enemy') {
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
          ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
        }
      }
    }

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('TAC-RADAR 360', 14, 20);

    // ---------- CENTER PANEL: SHIP SYSTEMS & ATTITUDE ----------
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('FLIGHT TELEMETRY', 220, 20);

    // Wireframe ship silhouette + shield status ring
    const sx = 320;
    const sy = 88;
    const shieldColor =
      data.shields <= 1 ? '#f43f5e' : data.shields === 2 ? '#fbbf24' : '#34d399';
    ctx.strokeStyle = shieldColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 36, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 22);
    ctx.lineTo(sx + 20, sy + 12);
    ctx.lineTo(sx + 6, sy + 10);
    ctx.lineTo(sx, sy + 18);
    ctx.lineTo(sx - 6, sy + 10);
    ctx.lineTo(sx - 20, sy + 12);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`SPD ${data.speedKms} KM/S`, 218, 152);
    ctx.fillStyle = data.landed ? '#34d399' : '#94a3b8';
    ctx.font = 'bold 11px monospace';
    const altLabel = data.landed
      ? 'SURFACE LOCKED'
      : data.vtol
      ? `VTOL ALT ${Math.max(0, Math.round(data.nearestPlanet ? data.nearestPlanet.altitude : 0))}M`
      : data.nearestPlanet && data.nearestPlanet.altitude < 600
      ? `ALT ${Math.max(0, Math.round(data.nearestPlanet.altitude))}M`
      : 'DEEP SPACE';
    ctx.fillText(altLabel, 218, 168);

    // ---------- RIGHT PANEL: WEAPONS & PLANETARY SCANNER ----------
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('WPN / PLANET SCAN', 448, 20);

    ctx.fillStyle = data.locked ? '#f43f5e' : '#34d399';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(data.locked ? '● TARGET LOCKED' : '○ WEAPONS FREE', 448, 44);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`CAPACITOR ${Math.round(data.weaponEnergy)}%`, 448, 66);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(448, 72, 174, 10);
    ctx.fillStyle = data.weaponEnergy < 25 ? '#f43f5e' : '#38bdf8';
    ctx.fillRect(448, 72, (174 * Math.max(0, Math.min(100, data.weaponEnergy))) / 100, 10);

    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('NEAREST WORLD:', 448, 108);
    if (data.nearestPlanet) {
      const np = data.nearestPlanet;
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(np.planet.name.slice(0, 16), 448, 128);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px monospace';
      ctx.fillText(`DIST: ${Math.max(0, Math.round(np.altitude))} M`, 448, 146);
      if (np.inAtmosphere && np.atmoDepth >= 0.38) {
        ctx.fillStyle = '#34d399';
        ctx.fillText('[L] VTOL READY', 448, 164);
      } else if (np.inAtmosphere) {
        ctx.fillStyle = '#fb923c';
        ctx.fillText('RE-ENTRY HEAT SHIELD', 448, 164);
      } else {
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(`ENTER ATMO < ${np.planet.atmoHeight}M`, 448, 164);
      }
    } else {
      ctx.fillStyle = '#64748b';
      ctx.fillText('SCANNING...', 448, 128);
    }

    // Subtle CRT scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1.5);
    }

    this.mfdTexture.needsUpdate = true;
  }

  _buildTrajectorySight() {
    this.sightGroup = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.75, 0.84, 32);
    this.sightMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, this.sightMat);
    this.sightGroup.add(ring);
    this.sightGroup.position.set(0, 0, -18);
    this.root.add(this.sightGroup);
  }

  setFirstPersonVisibility(isFirstPerson) {
    this.exteriorGroup.visible = !isFirstPerson;
    this.cockpitGroup.visible = isFirstPerson;
    this.sightMat.opacity = isFirstPerson ? 0.14 : 0.26;
  }

  reset() {
    this.root.position.set(0, 0, 0);
    this.root.quaternion.identity();
    this.prevPosition.set(0, 0, 0);
    this.worldVelocity.set(0, 0, -68);
    this.yawVel = 0;
    this.pitchVel = 0;
    this.rollVel = 0;
    this.visualBank = 0;
    this.roll = 0;
    this.pitch = 0;
    this.invulnTimer = 0;
    this.shieldFlashTimer = 0;
    this.muzzleFlashTimer = 0;
    this.recoilOffset = 0;
    this.muzzleLight.intensity = 0;
    this.bodyPivot.rotation.set(0, 0, 0);
    this.cockpitPivot.quaternion.identity();
    this.cockpitGroup.rotation.set(0, 0, 0);
    this.cockpitGroup.position.set(0, 0, 0);
    this.shieldMat.opacity = 0;
    this.resetParts();
  }

  resetParts() {
    for (const key of Object.keys(this.parts)) {
      this.parts[key].hp = this.parts[key].maxHp;
      this.parts[key].broken = false;
    }
    for (const key of Object.keys(this.partGroups)) {
      this.partGroups[key].visible = true;
    }
    if (this.fpBarrels) {
      this.fpBarrels[0].visible = true;
      this.fpBarrels[1].visible = true;
    }
  }

  // Decide which physical part of the starfighter was struck from a world-space hit point
  getHitPart(worldHitPos) {
    if (!worldHitPos) return 'hull';
    this.root.updateMatrixWorld(true);
    const local = this.bodyPivot.worldToLocal(worldHitPos.clone());
    if (local.x < -0.95 && !this.parts.leftWing.broken) return 'leftWing';
    if (local.x > 0.95 && !this.parts.rightWing.broken) return 'rightWing';
    if (local.z < -1.1 && !this.parts.nose.broken) return 'nose';
    if (local.z > 0.35 && local.x < -0.25 && !this.parts.leftFin.broken) return 'leftFin';
    if (local.z > 0.35 && local.x > 0.25 && !this.parts.rightFin.broken) return 'rightFin';
    return 'hull';
  }

  // Apply localized damage to a part; detaches & returns a tumbling 3D clone when it breaks off!
  damagePart(partKey, amount = 1) {
    const p = this.parts[partKey] || this.parts.hull;
    if (partKey !== 'hull' && p.broken) {
      // Already broken off -> strike goes straight through to the core hull
      return this.damagePart('hull', amount);
    }

    p.hp = Math.max(0, p.hp - amount);
    if (p.hp <= 0 && partKey !== 'hull') {
      p.broken = true;
      const grp = this.partGroups[partKey];
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      this.root.updateMatrixWorld(true);
      grp.getWorldPosition(worldPos);
      grp.getWorldQuaternion(worldQuat);
      const clone = grp.clone(true);
      grp.visible = false;

      // Also hide corresponding cockpit wingtip gun barrel when a wing shears off
      if (partKey === 'leftWing' && this.fpBarrels) this.fpBarrels[0].visible = false;
      if (partKey === 'rightWing' && this.fpBarrels) this.fpBarrels[1].visible = false;

      return {
        partKey,
        label: p.label,
        detached: true,
        hullBroken: false,
        worldPos,
        worldQuat,
        clone,
      };
    }

    if (partKey === 'hull' && p.hp <= 0) {
      p.broken = true;
      return { partKey: 'hull', label: p.label, detached: false, hullBroken: true };
    }

    return { partKey, label: p.label, detached: false, hullBroken: false };
  }

  // Returns detached clones of all remaining attached parts for final ship breakup
  detachAllRemainingParts() {
    const out = [];
    this.root.updateMatrixWorld(true);
    for (const key of Object.keys(this.partGroups)) {
      if (this.parts[key].broken) continue;
      this.parts[key].broken = true;
      const grp = this.partGroups[key];
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      grp.getWorldPosition(worldPos);
      grp.getWorldQuaternion(worldQuat);
      out.push({ partKey: key, worldPos, worldQuat, clone: grp.clone(true) });
      grp.visible = false;
    }
    return out;
  }

  getBrokenPartSockets() {
    const sockets = [];
    const map = {
      leftWing: new THREE.Vector3(-0.7, 0.0, 0.1),
      rightWing: new THREE.Vector3(0.7, 0.0, 0.1),
      leftFin: new THREE.Vector3(-0.65, 0.35, 0.85),
      rightFin: new THREE.Vector3(0.65, 0.35, 0.85),
      nose: new THREE.Vector3(0, 0, -1.35),
    };
    this.root.updateMatrixWorld(true);
    for (const [key, offset] of Object.entries(map)) {
      if (this.parts[key] && this.parts[key].broken) {
        sockets.push(offset.clone().applyMatrix4(this.bodyPivot.matrixWorld));
      }
    }
    return sockets;
  }

  getForward(out = new THREE.Vector3()) {
    return out.set(0, 0, -1).applyQuaternion(this.root.quaternion).normalize();
  }

  getUp(out = new THREE.Vector3()) {
    return out.set(0, 1, 0).applyQuaternion(this.root.quaternion).normalize();
  }

  getRight(out = new THREE.Vector3()) {
    return out.set(1, 0, 0).applyQuaternion(this.root.quaternion).normalize();
  }

  triggerShieldFlash(colorHex, duration = 0.5) {
    this.shieldMat.color.setHex(colorHex);
    this.shieldFlashTimer = duration;
  }

  triggerMuzzleFlash() {
    this.muzzleFlashTimer = 0.085;
    this.recoilOffset = 0.22;
  }

  setSightLocked(locked) {
    this.sightMat.color.setHex(locked ? 0xf43f5e : 0x67e8f9);
    this.sightGroup.scale.setScalar(locked ? 1.18 : 1.0);
  }

  getCannonWorldPositions() {
    this.root.updateMatrixWorld(true);
    const out = [];
    if (!this.parts.leftWing.broken) {
      out.push(new THREE.Vector3(-1.44, -0.14, -1.42).applyMatrix4(this.bodyPivot.matrixWorld));
    }
    if (!this.parts.rightWing.broken) {
      out.push(new THREE.Vector3(1.44, -0.14, -1.42).applyMatrix4(this.bodyPivot.matrixWorld));
    }
    return out;
  }

  setLandingGearDeployed(deployed) {
    this.landingGearGroup.visible = deployed;
  }

  setVtolJetsActive(active, intensity = 1.0, time = 0) {
    this.vtolJetsGroup.visible = active;
    if (active) {
      const flicker = 0.85 + Math.sin(time * 62) * 0.16;
      const scaleY = (0.65 + intensity * 0.85) * flicker;
      for (const jet of this.vtolPlumes) {
        jet.scale.set(0.9 + intensity * 0.25, scaleY, 0.9 + intensity * 0.25);
      }
      this.vtolMat.color.setHex(intensity > 1.0 ? 0xfbbf24 : 0x38bdf8);
      this.vtolLight.intensity = 2.4 * intensity;
    } else {
      this.vtolLight.intensity = 0;
    }
  }

  setThrustersIdle(idle) {
    for (let i = 0; i < this.flames.length; i++) {
      this.flames[i].visible = !idle;
      this.exhaustHalos[i].visible = !idle;
    }
    this.engineLight.intensity = idle ? 0.35 : 1.8;
  }

  updateCockpitTelemetry(boostRatio, shields, maxShields, boosting, dt = 0.016, telemetry = null) {
    if (!this.cockpitGroup.visible) return;
    const clampedBoost = Math.max(0.02, Math.min(1, boostRatio));
    this.cockpitBoostBar.scale.x = clampedBoost;
    this.cockpitBoostBar.position.x = -0.42 - (1 - clampedBoost) * 0.18;
    this.cockpitBoostMat.color.setHex(boosting ? 0xfbbf24 : 0x38bdf8);

    for (let i = 0; i < this.cockpitShieldPips.length; i++) {
      const pip = this.cockpitShieldPips[i];
      if (i < shields) {
        pip.material.color.setHex(shields === 1 ? 0xf43f5e : 0x34d399);
      } else {
        pip.material.color.setHex(0x1e293b);
      }
    }

    // Animate 3D HOTAS flight stick & throttle lever!
    const landed = telemetry && telemetry.landed;
    const targetThrottle = landed ? 0.0 : boosting ? 1.0 : telemetry && telemetry.vtol ? 0.25 : 0.48;
    this._throttlePos = THREE.MathUtils.lerp(this._throttlePos, targetThrottle, Math.min(1, dt * 7));
    this.throttleGrip.position.z = -0.76 - this._throttlePos * 0.3;

    const targetStickX = landed ? 0 : THREE.MathUtils.clamp(-this.pitchVel * 0.24, -0.35, 0.35);
    const targetStickZ = landed ? 0 : THREE.MathUtils.clamp(this.yawVel * 0.24 + this.rollVel * 0.14, -0.38, 0.38);
    this.flightStickPivot.rotation.x = THREE.MathUtils.lerp(this.flightStickPivot.rotation.x, targetStickX, Math.min(1, dt * 12));
    this.flightStickPivot.rotation.z = THREE.MathUtils.lerp(this.flightStickPivot.rotation.z, targetStickZ, Math.min(1, dt * 12));

    // Annunciator warning & status lamps
    if (telemetry) {
      const warnBlink = Math.sin(telemetry.time * 12) > 0;
      this.masterCautionMat.color.setHex(shields <= 1 && warnBlink ? 0xf43f5e : 0x3f121b);
      this.targetLockLedMat.color.setHex(telemetry.locked ? 0xf43f5e : 0x1e293b);
      const canLand =
        telemetry.landed ||
        telemetry.vtol ||
        (telemetry.nearestPlanet &&
          telemetry.nearestPlanet.inAtmosphere &&
          telemetry.nearestPlanet.atmoDepth >= 0.38);
      this.landReadyMat.color.setHex(canLand ? 0x34d399 : 0x0f2e24);

      // Refresh live 3-panel MFD canvas at ~15 FPS
      this._mfdTimer -= dt;
      if (this._mfdTimer <= 0) {
        this._mfdTimer = 0.065;
        this._renderCockpitMFD(telemetry);
      }
    }
  }

  update(dt, yawInput, pitchInput, rollInput, forwardSpeed, boosting, isFirstPerson, time) {
    this.prevPosition.copy(this.root.position);

    // Damage-induced slight roll/yaw drift when wings or tail fins are torn off
    let rollDrift = 0;
    if (this.parts.leftWing.broken && !this.parts.rightWing.broken) rollDrift = 0.22;
    else if (this.parts.rightWing.broken && !this.parts.leftWing.broken) rollDrift = -0.22;
    let yawDrift = 0;
    if (this.parts.leftFin.broken && !this.parts.rightFin.broken) yawDrift = -0.1;
    else if (this.parts.rightFin.broken && !this.parts.leftFin.broken) yawDrift = 0.1;

    // Smooth responsive 6-DOF starfighter angular velocities
    const targetYaw = -(yawInput + yawDrift) * (boosting ? 1.45 : 1.75);
    const targetPitch = pitchInput * (boosting ? 1.3 : 1.55);
    const targetRoll = -(rollInput + rollDrift) * 2.55;

    const rotSmooth = Math.min(1, dt * 8.5);
    this.yawVel = THREE.MathUtils.lerp(this.yawVel, targetYaw, rotSmooth);
    this.pitchVel = THREE.MathUtils.lerp(this.pitchVel, targetPitch, rotSmooth);
    this.rollVel = THREE.MathUtils.lerp(this.rollVel, targetRoll, rotSmooth);

    // Apply local quaternion rotations (zero gimbal lock — full 360° loops, turns & rolls!)
    if (Math.abs(this.yawVel) > 0.0001) {
      this._tmpQuat.setFromAxisAngle(this._axisY, this.yawVel * dt);
      this.root.quaternion.multiply(this._tmpQuat);
    }
    if (Math.abs(this.pitchVel) > 0.0001) {
      this._tmpQuat.setFromAxisAngle(this._axisX, this.pitchVel * dt);
      this.root.quaternion.multiply(this._tmpQuat);
    }
    if (Math.abs(this.rollVel) > 0.0001) {
      this._tmpQuat.setFromAxisAngle(this._axisZ, this.rollVel * dt);
      this.root.quaternion.multiply(this._tmpQuat);
    }
    this.root.quaternion.normalize();

    // Move freely forward in true 3D space — zero invisible walls or boundaries!
    this.getForward(this._tmpForward);
    this.worldVelocity.copy(this._tmpForward).multiplyScalar(forwardSpeed);
    this.root.position.addScaledVector(this.worldVelocity, dt);

    // Expressive visual aerodynamic banking into turns & subtle cockpit inertia
    const targetBank = THREE.MathUtils.clamp(this.yawVel * 0.34, -0.68, 0.68);
    this.visualBank = THREE.MathUtils.lerp(this.visualBank, targetBank, Math.min(1, dt * 7.5));
    this.bodyPivot.rotation.z = this.visualBank;
    this.bodyPivot.rotation.x = THREE.MathUtils.clamp(this.pitchVel * 0.1, -0.22, 0.22);
    this.bodyPivot.rotation.y = THREE.MathUtils.clamp(this.yawVel * 0.07, -0.18, 0.18);

    // Subtle cockpit frame G-force sway
    this.cockpitGroup.rotation.z = this.visualBank * 0.16;
    this.cockpitGroup.rotation.x = -this.pitchVel * 0.055;
    this.cockpitGroup.position.x = this.yawVel * 0.018;
    this.cockpitGroup.position.y = -this.pitchVel * 0.015;

    // Extract real world pitch & roll for cockpit HUD readouts
    const euler = new THREE.Euler().setFromQuaternion(this.root.quaternion, 'YXZ');
    this.pitch = euler.x;
    this.roll = euler.z;

    // Thruster flame + volumetric glow animation
    const flicker = 0.88 + Math.sin(time * 54) * 0.14;
    const flameScaleZ = (boosting ? 2.25 : 1.0) * flicker;
    const flameScaleXY = boosting ? 1.28 : 0.94;
    const flameHex = boosting ? 0xf59e0b : 0x38bdf8;
    this.flameOuterMat.color.setHex(flameHex);
    this.nozzleGlowMat.color.setHex(boosting ? 0xfef08a : 0x7dd3fc);
    this.exhaustHaloMat.color.setHex(flameHex);
    this.engineLight.color.setHex(flameHex);
    this.engineLight.intensity = boosting ? 3.8 : 1.8;

    for (let i = 0; i < this.flames.length; i++) {
      this.flames[i].scale.set(flameScaleXY, flameScaleXY, flameScaleZ);
      const hScale = (boosting ? 2.15 : 1.35) * flicker;
      this.exhaustHalos[i].scale.set(hScale, hScale, 1);
    }

    // Invulnerability blink & shield shimmer
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (!isFirstPerson) {
        this.exteriorGroup.visible = Math.floor(this.invulnTimer * 18) % 2 === 0;
      }
    } else if (!isFirstPerson) {
      this.exteriorGroup.visible = true;
    }

    if (this.shieldFlashTimer > 0) {
      this.shieldFlashTimer = Math.max(0, this.shieldFlashTimer - dt);
      this.shieldMat.opacity = Math.min(0.58, this.shieldFlashTimer * 1.1);
      this.shieldMesh.rotation.y += dt * 3;
    } else {
      this.shieldMat.opacity = 0;
    }

    // Cannon barrel recoil recovery & dynamic muzzle flash lighting
    if (this.recoilOffset > 0.001) {
      this.recoilOffset = THREE.MathUtils.lerp(this.recoilOffset, 0, Math.min(1, dt * 18));
      for (const b of this.extBarrels) b.position.z = -0.68 + this.recoilOffset;
      for (const b of this.fpBarrels) b.position.z = -1.85 + this.recoilOffset * 0.7;
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const alpha = Math.min(1, this.muzzleFlashTimer / 0.085);
      this.extMuzzleMat.opacity = alpha * 0.95;
      this.cockpitMuzzleMat.opacity = alpha * 0.85;
      this.muzzleLight.intensity = alpha * 3.2;
    } else {
      this.extMuzzleMat.opacity = 0;
      this.cockpitMuzzleMat.opacity = 0;
      this.muzzleLight.intensity = 0;
    }
  }
}
