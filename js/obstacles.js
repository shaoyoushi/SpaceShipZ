/* ============================================================
   SpaceShipZ — Open-Space 3D Procedural Obstacles & Pickups
   Streams dynamically ahead of any 3D heading with zero walls.
   ============================================================ */

class ObstacleManager {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.obstacles = [];
    this.pickups = [];
    this.spawnTimer = 0;
    this.pickupTimer = 2.4;

    this._tmpLocal = new THREE.Vector3();
    this._tmpPrevLocal = new THREE.Vector3();
    this._tmpToObs = new THREE.Vector3();

    this._initSharedAssets();
  }

  _initSharedAssets() {
    // High-detail sculpted rocky asteroid geometries (smooth-shaded with crater bump maps)
    this.asteroidGeos = [];
    for (let v = 0; v < 5; v++) {
      const geo = new THREE.IcosahedronGeometry(1, 2);
      const pos = geo.attributes.position;
      const seed = v * 19.7 + 4.3;
      const squashY = 0.78 + (v % 3) * 0.14;
      const squashZ = 0.82 + ((v + 1) % 3) * 0.12;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n =
          1 +
          0.19 * Math.sin(vx * 3.2 + seed) * Math.cos(vy * 2.9 + seed) +
          0.11 * Math.cos(vz * 4.6 - seed) +
          0.06 * Math.sin((vx + vy + vz) * 6.5 + seed);
        pos.setXYZ(i, vx * n, vy * n * squashY, vz * n * squashZ);
      }
      geo.computeVertexNormals();
      this.asteroidGeos.push(geo);
    }

    this.asteroidMats = [0, 1, 2].map((v) => {
      const maps = this.textures.getAsteroidMaps(v);
      return new THREE.MeshStandardMaterial({
        map: maps.map,
        bumpMap: maps.bumpMap,
        bumpScale: 0.14,
        roughness: 0.92,
        metalness: v === 1 ? 0.34 : 0.12,
      });
    });

    const indMaps = this.textures.getIndustrialMaps();
    this.pillarMat = new THREE.MeshStandardMaterial({
      map: indMaps.map,
      bumpMap: indMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.52,
      metalness: 0.78,
    });
    this.hazardMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    this.amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

    this.laserBeamMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.laserCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff1f2 });

    const darkMaps = this.textures.getHullMaps('#273244', '#17202e', '#f43f5e');
    this.emitterMat = new THREE.MeshStandardMaterial({
      map: darkMaps.map,
      bumpMap: darkMaps.bumpMap,
      bumpScale: 0.05,
      roughness: 0.4,
      metalness: 0.85,
    });

    this.ringMetalMat = new THREE.MeshStandardMaterial({
      map: indMaps.map,
      bumpMap: indMaps.bumpMap,
      bumpScale: 0.07,
      roughness: 0.38,
      metalness: 0.84,
    });

    this.mineCoreMat = new THREE.MeshStandardMaterial({
      map: darkMaps.map,
      bumpMap: darkMaps.bumpMap,
      bumpScale: 0.05,
      color: 0xb91c1c,
      emissive: 0x9f1239,
      emissiveIntensity: 0.65,
      roughness: 0.38,
      metalness: 0.72,
    });
    this.mineSpikeMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.85,
    });

    this.mineGlowMat = new THREE.SpriteMaterial({
      map: this.textures.getSoftGlowTexture(
        'rgba(255,160,180,0.85)',
        'rgba(244,63,94,0.35)',
        'rgba(0,0,0,0)'
      ),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.energyMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.12,
      metalness: 0.3,
      clearcoat: 1.0,
    });
    this.shieldPickupMat = new THREE.MeshPhysicalMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.9,
      roughness: 0.12,
      metalness: 0.3,
      clearcoat: 1.0,
    });
  }

  clear() {
    for (const o of this.obstacles) this.scene.remove(o.mesh);
    for (const p of this.pickups) this.scene.remove(p.mesh);
    this.obstacles = [];
    this.pickups = [];
    this.spawnTimer = 0.4;
    this.pickupTimer = 2.6;
  }

  seedInitialField(shipPos, forward, right, up, shipQuat) {
    // Populate scattered open-space asteroids ahead so deep space feels alive from second 1
    for (let i = 0; i < 16; i++) {
      const dist = 65 + Math.random() * 165;
      const rx = this._randRange(-38, 38);
      const ry = this._randRange(-26, 26);
      if (Math.hypot(rx, ry) < 6.5 && dist < 110) continue;
      const pos = shipPos
        .clone()
        .addScaledVector(forward, dist)
        .addScaledVector(right, rx)
        .addScaledVector(up, ry);
      this._spawnAsteroid(pos, this._randRange(1.5, 3.8));
    }
    // Place an inviting bonus Ring Gate ahead
    const gatePos = shipPos
      .clone()
      .addScaledVector(forward, 130)
      .addScaledVector(right, this._randRange(-6, 6))
      .addScaledVector(up, this._randRange(-4, 4));
    this._spawnRingGate(gatePos, shipQuat);
  }

  _randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  _spawnAsteroid(worldPos, radius) {
    const geo = this.asteroidGeos[Math.floor(Math.random() * this.asteroidGeos.length)];
    const mat = this.asteroidMats[Math.floor(Math.random() * this.asteroidMats.length)];
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(radius);
    mesh.position.copy(worldPos);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.scene.add(mesh);

    this.obstacles.push({
      type: 'asteroid',
      mesh,
      radius,
      hp: radius > 2.5 ? 3 : 2,
      drift: new THREE.Vector3(
        this._randRange(-2.5, 2.5),
        this._randRange(-2.5, 2.5),
        this._randRange(-2.5, 2.5)
      ),
      rotSpeed: new THREE.Vector3(
        this._randRange(-1.1, 1.1),
        this._randRange(-1.1, 1.1),
        this._randRange(-0.9, 0.9)
      ),
      hit: false,
      nearMissed: false,
    });
  }

  _spawnPillar(worldPos, quat, width, height) {
    const group = new THREE.Group();
    const depth = 2.8;

    const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), this.pillarMat);
    group.add(body);

    const isTall = height > width;
    const stripGeo = isTall
      ? new THREE.BoxGeometry(0.18, height * 0.88, 0.14)
      : new THREE.BoxGeometry(width * 0.88, 0.18, 0.14);
    const stripF = new THREE.Mesh(stripGeo, this.hazardMat);
    stripF.position.z = depth * 0.5 + 0.04;
    group.add(stripF);

    const stripB = stripF.clone();
    stripB.position.z = -depth * 0.5 - 0.04;
    group.add(stripB);

    const beaconGeo = new THREE.SphereGeometry(0.28, 8, 8);
    if (isTall) {
      [-height * 0.45, height * 0.45].forEach((by) => {
        const b = new THREE.Mesh(beaconGeo, this.amberGlowMat);
        b.position.set(0, by, depth * 0.5 + 0.12);
        group.add(b);
      });
    } else {
      [-width * 0.45, width * 0.45].forEach((bx) => {
        const b = new THREE.Mesh(beaconGeo, this.amberGlowMat);
        b.position.set(bx, 0, depth * 0.5 + 0.12);
        group.add(b);
      });
    }

    group.position.copy(worldPos);
    group.quaternion.copy(quat);
    group.rotateZ(this._randRange(-0.5, 0.5));
    this.scene.add(group);

    this.obstacles.push({
      type: 'pillar',
      mesh: group,
      halfW: width * 0.5,
      halfH: height * 0.5,
      halfD: depth * 0.5,
      hit: false,
      nearMissed: false,
    });
  }

  _spawnLaserGate(worldPos, quat) {
    const group = new THREE.Group();
    const span = 26;
    const ax = -span * 0.5;
    const bx = span * 0.5;
    const ay = 0;
    const by = 0;

    const beamGeo = new THREE.CylinderGeometry(0.32, 0.32, span, 8);
    beamGeo.rotateZ(Math.PI / 2);
    group.add(new THREE.Mesh(beamGeo, this.laserBeamMat));

    const coreGeo = new THREE.CylinderGeometry(0.11, 0.11, span, 6);
    coreGeo.rotateZ(Math.PI / 2);
    group.add(new THREE.Mesh(coreGeo, this.laserCoreMat));

    const podGeo = new THREE.CylinderGeometry(0.75, 0.9, 1.5, 8);
    [ax, bx].forEach((px) => {
      const pod = new THREE.Mesh(podGeo, this.emitterMat);
      pod.position.set(px, 0, 0);
      pod.rotation.z = Math.PI / 2;
      group.add(pod);
    });

    group.position.copy(worldPos);
    group.quaternion.copy(quat);
    // Random orientation (horizontal, vertical, or diagonal in the approach plane)
    group.rotateZ(Math.random() * Math.PI);
    this.scene.add(group);

    this.obstacles.push({
      type: 'laser',
      mesh: group,
      ax,
      ay,
      bx,
      by,
      beamRadius: 0.45,
      hit: false,
      nearMissed: false,
    });
  }

  _spawnRingGate(worldPos, quat) {
    const group = new THREE.Group();
    const majorR = 5.6;
    const tubeR = 0.72;

    group.add(new THREE.Mesh(new THREE.TorusGeometry(majorR, tubeR, 12, 32), this.ringMetalMat));

    const accentMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    group.add(new THREE.Mesh(new THREE.TorusGeometry(majorR - tubeR * 0.85, 0.1, 8, 32), accentMat));

    const portalMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    group.add(new THREE.Mesh(new THREE.CircleGeometry(majorR - tubeR, 28), portalMat));

    group.position.copy(worldPos);
    group.quaternion.copy(quat);
    this.scene.add(group);

    this.obstacles.push({
      type: 'ring',
      mesh: group,
      accentMat,
      portalMat,
      majorR,
      tubeR,
      rotZ: (Math.random() < 0.5 ? 1 : -1) * 0.65,
      hit: false,
      passedBonus: false,
      nearMissed: false,
    });
  }

  _spawnMine(worldPos, oscAxis) {
    const group = new THREE.Group();
    const radius = 1.55;

    group.add(new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.85, 1), this.mineCoreMat));

    const glow = new THREE.Sprite(this.mineGlowMat);
    glow.scale.set(4.5, 4.5, 1);
    group.add(glow);

    const spikeGeo = new THREE.ConeGeometry(0.24, 1.05, 5);
    const spikeSpecs = [
      { pos: [1, 0, 0], rot: [0, 0, -Math.PI / 2] },
      { pos: [-1, 0, 0], rot: [0, 0, Math.PI / 2] },
      { pos: [0, 1, 0], rot: [0, 0, 0] },
      { pos: [0, -1, 0], rot: [Math.PI, 0, 0] },
      { pos: [0, 0, 1], rot: [Math.PI / 2, 0, 0] },
      { pos: [0, 0, -1], rot: [-Math.PI / 2, 0, 0] },
    ];
    spikeSpecs.forEach(({ pos, rot }) => {
      const spike = new THREE.Mesh(spikeGeo, this.mineSpikeMat);
      spike.position.set(pos[0] * radius * 0.85, pos[1] * radius * 0.85, pos[2] * radius * 0.85);
      spike.rotation.set(rot[0], rot[1], rot[2]);
      group.add(spike);
    });

    group.position.copy(worldPos);
    this.scene.add(group);

    this.obstacles.push({
      type: 'mine',
      mesh: group,
      radius,
      hp: 1,
      origin: worldPos.clone(),
      oscAxis: oscAxis.clone().normalize(),
      amp: this._randRange(3.5, 6.5),
      freq: this._randRange(1.4, 2.2),
      phase: Math.random() * Math.PI * 2,
      hit: false,
      nearMissed: false,
    });
  }

  spawnPickupAt(pos, needShield) {
    const isShield = needShield && Math.random() < 0.45;
    const type = isShield ? 'shield' : 'energy';
    const group = new THREE.Group();

    const coreGeo = new THREE.OctahedronGeometry(isShield ? 0.9 : 0.78, 0);
    group.add(new THREE.Mesh(coreGeo, isShield ? this.shieldPickupMat : this.energyMat));

    const haloMat = new THREE.MeshBasicMaterial({
      color: isShield ? 0x6ee7b7 : 0x7dd3fc,
      transparent: true,
      opacity: 0.78,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 8, 24), haloMat);
    group.add(halo);

    group.position.copy(pos);
    this.scene.add(group);

    this.pickups.push({
      type,
      mesh: group,
      halo,
      radius: 1.75,
      collected: false,
    });
  }

  checkBulletHit(boltPos) {
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.hit) continue;

      if (o.type === 'asteroid' || o.type === 'mine') {
        const dist = boltPos.distanceTo(o.mesh.position);
        if (dist < o.radius + 0.95) {
          o.hp = (o.hp || 1) - 1;
          if (o.hp <= 0) {
            const pos = o.mesh.position.clone();
            const kind = o.type;
            this.scene.remove(o.mesh);
            this.obstacles.splice(i, 1);
            return { destroyed: true, type: kind, pos };
          }
          if (o.type === 'asteroid') {
            o.radius *= 0.88;
            o.mesh.scale.setScalar(o.radius);
          }
          return { destroyed: false, type: o.type, pos: boltPos.clone() };
        }
      } else if (o.type === 'pillar') {
        this._tmpLocal.copy(boltPos);
        o.mesh.worldToLocal(this._tmpLocal);
        if (
          Math.abs(this._tmpLocal.z) < o.halfD + 0.7 &&
          Math.abs(this._tmpLocal.x) < o.halfW + 0.5 &&
          Math.abs(this._tmpLocal.y) < o.halfH + 0.5
        ) {
          return { destroyed: false, deflected: true, type: 'pillar', pos: boltPos.clone() };
        }
      }
    }
    return null;
  }

  _spawnWaveAhead(shipPos, forward, right, up, shipQuat, sectorIndex, difficulty, planetManager) {
    const aceMul = difficulty === 'ace' ? 1.2 : 1.0;
    const baseDist = this._randRange(165, 215);
    const waveCenter = shipPos.clone().addScaledVector(forward, baseDist);

    // Don't spawn space obstacles inside a planet's body or immediate atmosphere!
    if (planetManager && planetManager.isInsideAnyPlanet(waveCenter, 28)) {
      return;
    }

    // Guarantee a safe navigable pocket near the player's current trajectory
    const safeRx = this._randRange(-10, 10);
    const safeRy = this._randRange(-7, 7);
    const safeRadius = 6.0;

    const roll = Math.random();

    if (roll < 0.44) {
      // Open-space asteroid cluster (wide 3D spread around your path + distant flanking boulders)
      const count = Math.min(9, Math.floor((4 + sectorIndex * 0.8) * aceMul));
      for (let i = 0; i < count; i++) {
        const radius = this._randRange(1.6, 4.2);
        const rx = this._randRange(-32, 32);
        const ry = this._randRange(-22, 22);
        if (Math.hypot(rx - safeRx, ry - safeRy) < safeRadius + radius) continue;
        const pos = waveCenter
          .clone()
          .addScaledVector(forward, this._randRange(-24, 24))
          .addScaledVector(right, rx)
          .addScaledVector(up, ry);
        this._spawnAsteroid(pos, radius);
      }
    } else if (roll < 0.62) {
      // Drifting Laser Barrier across the flight path
      const pos = waveCenter
        .clone()
        .addScaledVector(right, this._randRange(-9, 9))
        .addScaledVector(up, this._randRange(-6, 6));
      this._spawnLaserGate(pos, shipQuat);
    } else if (roll < 0.77) {
      // Derelict Space Station Monoliths / Girders floating in space
      const pos = waveCenter
        .clone()
        .addScaledVector(right, this._randRange(-14, 14))
        .addScaledVector(up, this._randRange(-9, 9));
      const vertical = Math.random() < 0.55;
      this._spawnPillar(
        pos,
        shipQuat,
        vertical ? this._randRange(2.6, 3.8) : this._randRange(18, 26),
        vertical ? this._randRange(16, 24) : this._randRange(2.6, 3.6)
      );
    } else if (roll < 0.89) {
      // Fly-Through Bonus Ring Gate
      const pos = waveCenter
        .clone()
        .addScaledVector(right, this._randRange(-10, 10))
        .addScaledVector(up, this._randRange(-7, 7));
      this._spawnRingGate(pos, shipQuat);
    } else {
      // Drifting Plasma Mines
      const count = sectorIndex >= 2 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const pos = waveCenter
          .clone()
          .addScaledVector(forward, -i * 15)
          .addScaledVector(right, this._randRange(-15, 15))
          .addScaledVector(up, this._randRange(-10, 10));
        const axis = i % 2 === 0 ? right : up;
        this._spawnMine(pos, axis);
      }
    }
  }

  _pointToSegmentDist(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq === 0) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq));
    return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
  }

  update(dt, speed, ship, sectorIndex, difficulty, needShield, time, callbacks, planetManager = null) {
    const shipPos = ship.root.position;
    const prevPos = ship.prevPosition;
    const shipRadius = ship.hitRadius;
    const forward = ship.getForward();
    const right = ship.getRight();
    const up = ship.getUp();
    const shipQuat = ship.root.quaternion;

    // Stream waves ahead along the player's current 3D heading
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.obstacles.length < 48) {
      this._spawnWaveAhead(shipPos, forward, right, up, shipQuat, sectorIndex, difficulty, planetManager);
      const baseInterval = difficulty === 'ace' ? 0.56 : 0.72;
      const speedFactor = 68 / Math.max(68, speed);
      this.spawnTimer = Math.max(0.28, baseInterval * speedFactor * this._randRange(0.82, 1.12));
    }

    // Stream energy / shield pickups ahead in open space
    this.pickupTimer -= dt;
    if (this.pickupTimer <= 0 && this.pickups.length < 6) {
      const pPos = shipPos
        .clone()
        .addScaledVector(forward, this._randRange(145, 195))
        .addScaledVector(right, this._randRange(-14, 14))
        .addScaledVector(up, this._randRange(-10, 10));
      this.spawnPickupAt(pPos, needShield);
      this.pickupTimer = this._randRange(3.2, 5.2);
    }

    // Update obstacles & check true 3D collisions
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];

      if (o.type === 'asteroid') {
        o.mesh.position.addScaledVector(o.drift, dt);
        o.mesh.rotation.x += o.rotSpeed.x * dt;
        o.mesh.rotation.y += o.rotSpeed.y * dt;
        o.mesh.rotation.z += o.rotSpeed.z * dt;
      } else if (o.type === 'ring') {
        o.mesh.rotateZ(o.rotZ * dt);
      } else if (o.type === 'mine') {
        o.mesh.rotation.x += 1.4 * dt;
        o.mesh.rotation.y += 1.8 * dt;
        const offset = Math.sin(time * o.freq + o.phase) * o.amp;
        o.mesh.position.copy(o.origin).addScaledVector(o.oscAxis, offset);
      }

      const distToShip = o.mesh.position.distanceTo(shipPos);

      // Broad-phase check before detailed 3D collision
      if (!o.hit && distToShip < 34) {
        if (o.type === 'asteroid' || o.type === 'mine') {
          const hitThreshold = o.radius * 0.84 + shipRadius * 0.82;
          if (distToShip < hitThreshold) {
            o.hit = true;
            callbacks.onHit(o.mesh.position.clone());
          } else if (!o.nearMissed && distToShip < hitThreshold + 2.2) {
            this._tmpToObs.subVectors(o.mesh.position, shipPos);
            if (this._tmpToObs.dot(forward) < 0.5) {
              o.nearMissed = true;
              callbacks.onNearMiss(o.mesh.position.clone());
            }
          }
        } else if (o.type === 'pillar') {
          o.mesh.updateMatrixWorld();
          this._tmpLocal.copy(shipPos);
          o.mesh.worldToLocal(this._tmpLocal);
          if (Math.abs(this._tmpLocal.z) < o.halfD + shipRadius * 0.85) {
            const dx = Math.max(0, Math.abs(this._tmpLocal.x) - o.halfW);
            const dy = Math.max(0, Math.abs(this._tmpLocal.y) - o.halfH);
            const dist2D = Math.hypot(dx, dy);
            if (dist2D < shipRadius * 0.82) {
              o.hit = true;
              callbacks.onHit(shipPos.clone());
            } else if (!o.nearMissed && dist2D < shipRadius + 2.0) {
              o.nearMissed = true;
              callbacks.onNearMiss(shipPos.clone());
            }
          }
        } else if (o.type === 'laser') {
          o.mesh.updateMatrixWorld();
          this._tmpLocal.copy(shipPos);
          o.mesh.worldToLocal(this._tmpLocal);
          if (Math.abs(this._tmpLocal.z) < 1.4) {
            const dist = this._pointToSegmentDist(
              this._tmpLocal.x,
              this._tmpLocal.y,
              o.ax,
              o.ay,
              o.bx,
              o.by
            );
            if (dist < o.beamRadius + shipRadius * 0.72) {
              o.hit = true;
              callbacks.onHit(shipPos.clone());
            } else if (!o.nearMissed && dist < o.beamRadius + shipRadius + 1.9) {
              o.nearMissed = true;
              callbacks.onNearMiss(shipPos.clone());
            }
          }
        } else if (o.type === 'ring') {
          o.mesh.updateMatrixWorld();
          this._tmpLocal.copy(shipPos);
          o.mesh.worldToLocal(this._tmpLocal);
          this._tmpPrevLocal.copy(prevPos);
          o.mesh.worldToLocal(this._tmpPrevLocal);

          const radialDist = Math.hypot(this._tmpLocal.x, this._tmpLocal.y);
          if (Math.abs(this._tmpLocal.z) < o.tubeR + shipRadius * 0.85) {
            if (Math.abs(radialDist - o.majorR) < o.tubeR * 0.88 + shipRadius * 0.65) {
              o.hit = true;
              callbacks.onHit(shipPos.clone());
            }
          }

          // Bonus fly-through in either direction across the ring plane!
          const crossedPlane =
            (this._tmpPrevLocal.z >= 0 && this._tmpLocal.z < 0) ||
            (this._tmpPrevLocal.z <= 0 && this._tmpLocal.z > 0);
          if (!o.hit && !o.passedBonus && crossedPlane && radialDist < o.majorR - o.tubeR - 0.15) {
            o.passedBonus = true;
            o.accentMat.color.setHex(0x34d399);
            o.portalMat.color.setHex(0x34d399);
            o.portalMat.opacity = 0.28;
            callbacks.onGateBonus(o.mesh.position.clone());
          }
        }
      }

      // Despawn obstacles that are far away or well behind the ship
      this._tmpToObs.subVectors(o.mesh.position, shipPos);
      const behindDist = this._tmpToObs.dot(forward);
      if (distToShip > 295 || (behindDist < -62 && distToShip > 65)) {
        this.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    // Update pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.mesh.rotation.y += 2.6 * dt;
      p.halo.rotation.x += 3.2 * dt;

      const dist = p.mesh.position.distanceTo(shipPos);
      if (!p.collected && dist < p.radius + shipRadius + 0.65) {
        p.collected = true;
        callbacks.onPickup(p.type, p.mesh.position.clone());
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
        continue;
      }

      this._tmpToObs.subVectors(p.mesh.position, shipPos);
      if (dist > 280 || this._tmpToObs.dot(forward) < -55) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }
}
