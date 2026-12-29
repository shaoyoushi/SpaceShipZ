/* ============================================================
   SpaceShipZ — EVA Astronaut (walkable pilot in a pressure suit)
   Local space: +Y up, -Z forward (matches the starfighter rig).
   ============================================================ */

class Astronaut {
  constructor(textures) {
    this.textures = textures;
    this.group = new THREE.Group();
    this.walkPhase = 0;
    this.moveBlend = 0;
    this.swing = 0;

    const hullMaps = textures.getHullMaps('#e5eaf1', '#b8c2d1', '#f97316');
    const suitMat = new THREE.MeshStandardMaterial({
      map: hullMaps.map,
      bumpMap: hullMaps.bumpMap,
      bumpScale: 0.02,
      roughness: 0.62,
      metalness: 0.12,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, metalness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.55, metalness: 0.6 });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9a441,
      emissive: 0x3b2a08,
      emissiveIntensity: 0.35,
      roughness: 0.05,
      metalness: 0.95,
      clearcoat: 1.0,
    });
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

    // Torso + chest control box
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.3), suitMat);
    torso.position.set(0, 1.2, 0);
    this.group.add(torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.06), darkMat);
    chest.position.set(0, 1.28, -0.17);
    this.group.add(chest);
    const chestLed = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.02), this.glowMat);
    chestLed.position.set(0, 1.3, -0.205);
    this.group.add(chestLed);

    // Waist / belt
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.32), trimMat);
    belt.position.set(0, 0.9, 0);
    this.group.add(belt);

    // Life-support backpack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.22), suitMat);
    pack.position.set(0, 1.22, 0.26);
    this.group.add(pack);
    const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.24), trimMat);
    packTrim.position.set(0, 1.4, 0.26);
    this.group.add(packTrim);

    // Helmet + gold visor + neck ring
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.08, 12), darkMat);
    neck.position.set(0, 1.55, 0);
    this.group.add(neck);

    this.head = new THREE.Group();
    this.head.position.set(0, 1.74, 0);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 16), suitMat);
    this.head.add(helmet);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), visorMat);
    visor.scale.set(1.0, 0.82, 0.7);
    visor.position.set(0, 0.01, -0.12);
    this.head.add(visor);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), darkMat);
    antenna.position.set(0.15, 0.3, 0.1);
    this.head.add(antenna);
    this.group.add(this.head);

    // Arms (pivot at shoulder so they can swing)
    const armGeo = new THREE.BoxGeometry(0.15, 0.56, 0.16);
    const gloveGeo = new THREE.BoxGeometry(0.17, 0.14, 0.18);
    this.arms = [];
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.35, 1.44, 0);
      const arm = new THREE.Mesh(armGeo, suitMat);
      arm.position.y = -0.27;
      pivot.add(arm);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.18), trimMat);
      cuff.position.y = -0.5;
      pivot.add(cuff);
      const glove = new THREE.Mesh(gloveGeo, darkMat);
      glove.position.y = -0.6;
      pivot.add(glove);
      this.group.add(pivot);
      this.arms.push(pivot);
    });

    // Legs (pivot at hip)
    const legGeo = new THREE.BoxGeometry(0.19, 0.62, 0.21);
    const bootGeo = new THREE.BoxGeometry(0.21, 0.16, 0.34);
    this.legs = [];
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.14, 0.86, 0);
      const leg = new THREE.Mesh(legGeo, suitMat);
      leg.position.y = -0.31;
      pivot.add(leg);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.22), trimMat);
      knee.position.y = -0.34;
      pivot.add(knee);
      const boot = new THREE.Mesh(bootGeo, darkMat);
      boot.position.set(0, -0.7, -0.06);
      pivot.add(boot);
      this.group.add(pivot);
      this.legs.push(pivot);
    });

    // Helmet lamp light
    this.lamp = new THREE.PointLight(0xdff6ff, 0.9, 16);
    this.lamp.position.set(0, 1.9, -0.4);
    this.group.add(this.lamp);

    this.group.traverse((o) => {
      if (o.isMesh) o.frustumCulled = false;
    });
  }

  // moveAmount: 0..1 (walk intensity), airborne: bool
  update(dt, moveAmount, airborne, time) {
    this.moveBlend = THREE.MathUtils.lerp(this.moveBlend, airborne ? 0 : moveAmount, Math.min(1, dt * 10));
    this.walkPhase += dt * (4.2 + moveAmount * 5.8);

    const swing = Math.sin(this.walkPhase) * 0.78 * this.moveBlend;
    const idleBreath = Math.sin(time * 1.8) * 0.02;

    if (airborne) {
      this.legs[0].rotation.x = THREE.MathUtils.lerp(this.legs[0].rotation.x, -0.5, dt * 10);
      this.legs[1].rotation.x = THREE.MathUtils.lerp(this.legs[1].rotation.x, 0.35, dt * 10);
      this.arms[0].rotation.x = THREE.MathUtils.lerp(this.arms[0].rotation.x, -0.9, dt * 10);
      this.arms[1].rotation.x = THREE.MathUtils.lerp(this.arms[1].rotation.x, -0.9, dt * 10);
    } else {
      this.legs[0].rotation.x = swing;
      this.legs[1].rotation.x = -swing;
      this.arms[0].rotation.x = -swing * 0.8 + idleBreath;
      this.arms[1].rotation.x = swing * 0.8 + idleBreath;
    }
    this.group.children[0].position.y = 1.2 + Math.abs(Math.sin(this.walkPhase)) * 0.035 * this.moveBlend;
    if (this.swing > 0) {
      // Pickaxe-style swing with the right arm while mining / placing
      this.arms[1].rotation.x = -1.5 + Math.sin(this.swing * 26) * 0.7;
    }
    this.glowMat.color.setHex(Math.sin(time * 3.2) > 0 ? 0x67e8f9 : 0x38bdf8);
  }
}
