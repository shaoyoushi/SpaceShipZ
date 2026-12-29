/* ============================================================
   SpaceShipZ — Open-Space 3D Enemy Dogfight AI & Plasma Guns
   ============================================================ */

class CombatManager {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;

    this.enemies = [];
    this.playerBolts = [];
    this.enemyBolts = [];

    this.enemySpawnTimer = 2.4;
    this.lockedTarget = null;

    this._tmpVec = new THREE.Vector3();
    this._tmpTarget = new THREE.Vector3();

    this._initSharedAssets();
  }

  _initSharedAssets() {
    this.playerBoltGeo = new THREE.CylinderGeometry(0.085, 0.085, 3.2, 6);
    this.playerBoltGeo.rotateX(Math.PI / 2);
    this.playerBoltMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.playerBoltCoreGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.9, 5);
    this.playerBoltCoreGeo.rotateX(Math.PI / 2);
    this.playerBoltCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.enemyBoltGeo = new THREE.SphereGeometry(0.32, 10, 8);
    this.enemyBoltGeo.scale(0.82, 0.82, 2.9);
    this.enemyBoltMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.enemyBoltCoreGeo = new THREE.SphereGeometry(0.16, 8, 6);
    this.enemyBoltCoreGeo.scale(0.8, 0.8, 2.2);
    this.enemyBoltCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

    this.enemyBoltHaloMat = new THREE.SpriteMaterial({
      map: this.textures.getSoftGlowTexture(
        'rgba(255,220,160,0.9)',
        'rgba(244,63,94,0.45)',
        'rgba(0,0,0,0)'
      ),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const darkHullMaps = this.textures.getHullMaps('#222634', '#141722', '#e11d48');
    const crimsonMaps = this.textures.getHullMaps('#881337', '#4c0519', '#fb7185');
    const amberMaps = this.textures.getHullMaps('#92400e', '#451a03', '#fbbf24');

    this.darkHullMat = new THREE.MeshStandardMaterial({
      map: darkHullMaps.map,
      bumpMap: darkHullMaps.bumpMap,
      bumpScale: 0.05,
      roughness: 0.38,
      metalness: 0.85,
    });
    this.crimsonArmorMat = new THREE.MeshStandardMaterial({
      map: crimsonMaps.map,
      bumpMap: crimsonMaps.bumpMap,
      bumpScale: 0.05,
      emissive: 0x4c0519,
      emissiveIntensity: 0.35,
      roughness: 0.34,
      metalness: 0.78,
    });
    this.amberArmorMat = new THREE.MeshStandardMaterial({
      map: amberMaps.map,
      bumpMap: amberMaps.bumpMap,
      bumpScale: 0.05,
      emissive: 0x451a03,
      emissiveIntensity: 0.32,
      roughness: 0.36,
      metalness: 0.8,
    });
    this.visorGlowMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
    this.chargeGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  }

  clear() {
    for (const e of this.enemies) this.scene.remove(e.mesh);
    for (const b of this.playerBolts) this.scene.remove(b.mesh);
    for (const b of this.enemyBolts) this.scene.remove(b.mesh);
    this.enemies = [];
    this.playerBolts = [];
    this.enemyBolts = [];
    this.enemySpawnTimer = 7.5;
    this.lockedTarget = null;
  }

  _randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  _buildInterceptorMesh() {
    const group = new THREE.Group();

    // Nose points along local +Z so Three.js mesh.lookAt(shipPos) aims nose straight at player!
    const bodyGeo = new THREE.ConeGeometry(0.68, 2.8, 5);
    bodyGeo.rotateX(Math.PI / 2);
    bodyGeo.scale(1.15, 0.65, 1);
    group.add(new THREE.Mesh(bodyGeo, this.darkHullMat));

    const wings = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 1.05), this.crimsonArmorMat);
    wings.position.set(0, 0, -0.3);
    group.add(wings);

    const tipGeo = new THREE.BoxGeometry(0.14, 0.9, 1.15);
    [-1.72, 1.72].forEach((tx) => {
      const tip = new THREE.Mesh(tipGeo, this.darkHullMat);
      tip.position.set(tx, 0.08, -0.15);
      tip.rotation.z = tx > 0 ? 0.25 : -0.25;
      group.add(tip);
    });

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), this.visorGlowMat);
    eye.position.set(0, 0.1, 0.95);
    group.add(eye);

    return { group, eye };
  }

  _buildGunshipMesh() {
    const group = new THREE.Group();

    group.add(new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.05, 2.6), this.darkHullMat));

    const sponsonGeo = new THREE.BoxGeometry(0.85, 0.72, 3.1);
    [-1.75, 1.75].forEach((sx) => {
      const sp = new THREE.Mesh(sponsonGeo, this.amberArmorMat);
      sp.position.set(sx, 0, 0.15);
      group.add(sp);

      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), this.visorGlowMat);
      muzzle.position.set(sx, 0, 1.75);
      group.add(muzzle);
    });

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 0.4), this.visorGlowMat);
    visor.position.set(0, 0.28, 1.25);
    group.add(visor);

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 1.4, 0);
    group.add(hpBg);

    const hpBar = new THREE.Mesh(
      new THREE.PlaneGeometry(2.48, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
    );
    hpBar.position.set(0, 1.4, 0.02);
    group.add(hpBar);

    return { group, eye: visor, hpBar };
  }

  _buildSwarmerMesh() {
    const group = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), this.crimsonArmorMat);
    core.scale.set(1.3, 0.55, 1.35);
    group.add(core);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), this.chargeGlowMat);
    eye.position.set(0, 0, 0.95);
    group.add(eye);

    return { group, eye };
  }

  _spawnEnemyWave(shipPos, forward, right, up, sectorIndex, difficulty) {
    if (difficulty === 'peaceful') return;
    const ace = difficulty === 'ace';
    const roll = Math.random();

    if (roll < 0.42) {
      const count = sectorIndex >= 2 || ace ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const { group, eye } = this._buildInterceptorMesh();
        const pos = shipPos
          .clone()
          .addScaledVector(forward, 165 + i * 20)
          .addScaledVector(right, this._randRange(-18, 18))
          .addScaledVector(up, this._randRange(-12, 12));
        group.position.copy(pos);
        group.lookAt(shipPos);
        this.scene.add(group);

        this.enemies.push({
          kind: 'interceptor',
          name: 'INTERCEPTOR',
          mesh: group,
          eye,
          hp: 2,
          maxHp: 2,
          radius: 1.8,
          scoreValue: 300,
          engageDist: this._randRange(46, 68),
          engageTimer: this._randRange(6.5, 9.0),
          state: 'engage',
          strafeAmpX: this._randRange(7, 13),
          strafeAmpY: this._randRange(3.5, 7),
          strafeFreq: this._randRange(1.0, 1.6),
          phase: Math.random() * Math.PI * 2,
          fireCooldown: this._randRange(1.0, 1.8),
          retreatDir: right.clone().multiplyScalar(Math.random() < 0.5 ? 1 : -1),
          hitFlashTimer: 0,
        });
      }
    } else if (roll < 0.72) {
      // Swarmer Squadron diving in formation from ahead
      const count = sectorIndex >= 1 || ace ? 3 : 2;
      const baseRx = this._randRange(-12, 12);
      const baseRy = this._randRange(-8, 8);
      for (let i = 0; i < count; i++) {
        const { group, eye } = this._buildSwarmerMesh();
        const pos = shipPos
          .clone()
          .addScaledVector(forward, 150 + i * 16)
          .addScaledVector(right, baseRx + (i - 1) * 4.8)
          .addScaledVector(up, baseRy + (i % 2 === 0 ? 2 : -2));
        group.position.copy(pos);
        group.lookAt(shipPos);
        this.scene.add(group);

        this.enemies.push({
          kind: 'swarmer',
          name: 'SWARMER',
          mesh: group,
          eye,
          hp: 1,
          maxHp: 1,
          radius: 1.5,
          scoreValue: 200,
          state: 'charge',
          weaveAxis: right.clone(),
          weaveAmp: this._randRange(3.5, 6.0),
          weaveFreq: this._randRange(2.4, 3.4),
          phase: Math.random() * Math.PI * 2,
          fireCooldown: this._randRange(1.1, 1.9),
          hitFlashTimer: 0,
        });
      }
    } else {
      const { group, eye, hpBar } = this._buildGunshipMesh();
      const pos = shipPos
        .clone()
        .addScaledVector(forward, 175)
        .addScaledVector(right, this._randRange(-14, 14))
        .addScaledVector(up, this._randRange(-10, 10));
      group.position.copy(pos);
      group.lookAt(shipPos);
      this.scene.add(group);

      this.enemies.push({
        kind: 'gunship',
        name: 'HEAVY GUNSHIP',
        mesh: group,
        eye,
        hpBar,
        hp: ace ? 5 : 4,
        maxHp: ace ? 5 : 4,
        radius: 2.4,
        scoreValue: 550,
        engageDist: this._randRange(52, 74),
        engageTimer: this._randRange(8.5, 11.5),
        state: 'engage',
        strafeAmpX: this._randRange(8, 14),
        strafeAmpY: this._randRange(4, 7.5),
        strafeFreq: this._randRange(0.75, 1.15),
        phase: Math.random() * Math.PI * 2,
        fireCooldown: this._randRange(1.2, 1.8),
        retreatDir: up.clone().multiplyScalar(Math.random() < 0.5 ? 1 : -1),
        hitFlashTimer: 0,
      });
    }
  }

  findLockTarget(shipPos, shipForward, obstacles) {
    let bestPos = null;
    let bestScore = Infinity;

    // 3D forward ray-cone lock onto enemies
    for (const e of this.enemies) {
      this._tmpVec.subVectors(e.mesh.position, shipPos);
      const along = this._tmpVec.dot(shipForward);
      if (along < 6 || along > 185) continue;
      // Perpendicular distance from forward ray
      const perpSq = Math.max(0, this._tmpVec.lengthSq() - along * along);
      const perp = Math.sqrt(perpSq);
      const coneRadius = e.radius + 2.4 + along * 0.035;
      if (perp < coneRadius) {
        const score = perp * 3.2 + along * 0.1;
        if (score < bestScore) {
          bestScore = score;
          bestPos = e.mesh.position;
        }
      }
    }

    // Fallback: lock onto destructible asteroids / mines straight ahead
    if (!bestPos && obstacles) {
      for (const o of obstacles) {
        if (o.hit || (o.type !== 'asteroid' && o.type !== 'mine')) continue;
        this._tmpVec.subVectors(o.mesh.position, shipPos);
        const along = this._tmpVec.dot(shipForward);
        if (along < 6 || along > 155) continue;
        const perp = Math.sqrt(Math.max(0, this._tmpVec.lengthSq() - along * along));
        if (perp < o.radius + 1.5 + along * 0.02) {
          const score = perp * 3.2 + along * 0.12;
          if (score < bestScore) {
            bestScore = score;
            bestPos = o.mesh.position;
          }
        }
      }
    }

    this.lockedTarget = bestPos;
    return bestPos;
  }

  firePlayerWeapons(cannonPositions, shipPos, shipForward, shipSpeed) {
    const aimPoint = this.lockedTarget
      ? this.lockedTarget.clone()
      : shipPos.clone().addScaledVector(shipForward, 64);

    const boltSpeed = shipSpeed + 230;

    cannonPositions.forEach((origin) => {
      const boltGroup = new THREE.Group();
      boltGroup.add(new THREE.Mesh(this.playerBoltGeo, this.playerBoltMat));
      boltGroup.add(new THREE.Mesh(this.playerBoltCoreGeo, this.playerBoltCoreMat));
      boltGroup.position.copy(origin);

      const dir = aimPoint.clone().sub(origin).normalize();
      boltGroup.lookAt(origin.clone().add(dir));

      this.scene.add(boltGroup);
      this.playerBolts.push({
        mesh: boltGroup,
        vel: dir.multiplyScalar(boltSpeed),
        life: 1.05,
      });
    });
  }

  _fireEnemyBolt(origin, shipPos, shipVelocity, speed, spreadVec = null) {
    const boltGroup = new THREE.Group();
    boltGroup.add(new THREE.Mesh(this.enemyBoltGeo, this.enemyBoltMat));
    boltGroup.add(new THREE.Mesh(this.enemyBoltCoreGeo, this.enemyBoltCoreMat));
    const halo = new THREE.Sprite(this.enemyBoltHaloMat);
    halo.scale.set(2.3, 2.3, 1);
    boltGroup.add(halo);
    boltGroup.position.copy(origin);

    // Lightly lead the player so shots fly cleanly across open 3D space while remaining dodgeable
    const dist = origin.distanceTo(shipPos);
    const boltSpeed = Math.min(145, speed * 0.6 + 56);
    const leadTime = Math.min(0.45, dist / (boltSpeed + speed));
    const target = shipPos.clone().addScaledVector(shipVelocity, leadTime * 0.55);
    if (spreadVec) target.add(spreadVec);

    const dir = target.sub(origin).normalize();
    boltGroup.lookAt(origin.clone().add(dir));

    this.scene.add(boltGroup);
    this.enemyBolts.push({
      mesh: boltGroup,
      vel: dir.multiplyScalar(boltSpeed),
      radius: 0.58,
      nearMissed: false,
      life: 3.2,
    });
  }

  update(dt, speed, ship, sectorIndex, difficulty, time, obstacleManager, callbacks) {
    const shipPos = ship.root.position;
    const shipRadius = ship.hitRadius;
    const forward = ship.getForward();
    const right = ship.getRight();
    const up = ship.getUp();

    if (difficulty === 'peaceful') {
      // No enemies in Peaceful mode
      if (this.enemies.length > 0) {
        for (const e of this.enemies) this.scene.remove(e.mesh);
        this.enemies = [];
      }
      if (this.enemyBolts.length > 0) {
        for (const b of this.enemyBolts) this.scene.remove(b.mesh);
        this.enemyBolts = [];
      }
    } else {
      this.enemySpawnTimer -= dt;
      const maxEnemies = difficulty === 'ace' ? 3 : 2;
      if (this.enemySpawnTimer <= 0 && this.enemies.length < maxEnemies) {
        this._spawnEnemyWave(shipPos, forward, right, up, sectorIndex, difficulty);
        const baseWait = difficulty === 'ace' ? 8.0 : 11.5;
        const sectorReduction =
          difficulty === 'ace'
            ? Math.min(2.5, sectorIndex * 0.55)
            : Math.min(3.5, sectorIndex * 0.7);
        const minWait = difficulty === 'ace' ? 4.5 : 6.5;
        this.enemySpawnTimer = Math.max(
          minWait,
          baseWait - sectorReduction + this._randRange(-0.5, 1.5)
        );
      }
    }

    // ---------- Update Player Bolts ----------
    for (let i = this.playerBolts.length - 1; i >= 0; i--) {
      const b = this.playerBolts[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);

      let consumed = false;

      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (b.mesh.position.distanceTo(e.mesh.position) < e.radius + 1.05) {
          consumed = true;
          e.hp -= 1;
          e.hitFlashTimer = 0.09;

          if (e.hpBar) {
            const ratio = Math.max(0, e.hp / e.maxHp);
            e.hpBar.scale.x = Math.max(0.01, ratio);
            e.hpBar.position.x = -(1 - ratio) * 1.24;
          }

          if (e.hp <= 0) {
            const killInfo = {
              kind: e.kind,
              name: e.name,
              scoreValue: e.scoreValue,
              pos: e.mesh.position.clone(),
            };
            this.scene.remove(e.mesh);
            this.enemies.splice(j, 1);
            callbacks.onEnemyKill(killInfo);
          } else {
            callbacks.onEnemyHit(b.mesh.position.clone());
          }
          break;
        }
      }

      if (!consumed && obstacleManager) {
        const obsResult = obstacleManager.checkBulletHit(b.mesh.position);
        if (obsResult) {
          consumed = true;
          callbacks.onObstacleShot(obsResult);
        }
      }

      if (consumed || b.life <= 0 || b.mesh.position.distanceTo(shipPos) > 280) {
        this.scene.remove(b.mesh);
        this.playerBolts.splice(i, 1);
      }
    }

    // ---------- Update Enemies (True 3D Dogfight AI) ----------
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        e.mesh.scale.setScalar(1.08);
      } else {
        e.mesh.scale.setScalar(1.0);
      }

      if (e.hp < e.maxHp && Math.random() < dt * 16 && callbacks.onDamageSmoke) {
        callbacks.onDamageSmoke(e.mesh.position);
      }

      if (e.kind === 'swarmer') {
        // Dive toward the player in 3D while weaving laterally
        const toPlayer = this._tmpVec.subVectors(shipPos, e.mesh.position);
        const dist = toPlayer.length();
        if (dist > 1) toPlayer.divideScalar(dist);

        const weave = Math.cos(time * e.weaveFreq + e.phase) * e.weaveAmp;
        const moveVel = toPlayer.multiplyScalar(speed * 0.45 + 32).addScaledVector(e.weaveAxis, weave * 2.2);
        e.mesh.position.addScaledVector(moveVel, dt);
        e.mesh.lookAt(shipPos);

        e.fireCooldown -= dt;
        if (e.fireCooldown <= 0 && dist < 115 && dist > 26) {
          this._fireEnemyBolt(e.mesh.position.clone().addScaledVector(toPlayer, 1.2), shipPos, ship.worldVelocity, speed);
          callbacks.onEnemyFire();
          e.fireCooldown = 99;
        }
      } else {
        // Interceptor & Gunship dynamically pace & strafe ahead of your 3D flight path!
        if (e.state === 'engage') {
          e.engageTimer -= dt;

          const strafeX = Math.sin(time * e.strafeFreq + e.phase) * e.strafeAmpX;
          const strafeY = Math.cos(time * e.strafeFreq * 0.82 + e.phase) * e.strafeAmpY;

          this._tmpTarget
            .copy(shipPos)
            .addScaledVector(forward, e.engageDist)
            .addScaledVector(right, strafeX)
            .addScaledVector(up, strafeY);

          // Move smoothly toward the combat anchor in 3D world space
          const toAnchor = this._tmpVec.subVectors(this._tmpTarget, e.mesh.position);
          const maxPace = speed * 1.48 + 42;
          const desiredSpeed = Math.min(maxPace, toAnchor.length() * 2.6);
          if (toAnchor.lengthSq() > 0.01) {
            toAnchor.normalize().multiplyScalar(desiredSpeed);
            e.mesh.position.addScaledVector(toAnchor, dt);
          }

          e.mesh.lookAt(shipPos);

          // Fire plasma salvos once within engagement range
          const distToPlayer = e.mesh.position.distanceTo(shipPos);
          if (distToPlayer < 125) {
            e.fireCooldown -= dt;
            if (e.eye) {
              e.eye.material = e.fireCooldown < 0.28 ? this.chargeGlowMat : this.visorGlowMat;
            }
            if (e.fireCooldown <= 0) {
              const aimDir = this._tmpVec.subVectors(shipPos, e.mesh.position).normalize();
              if (e.kind === 'gunship') {
                const sideOffset = right.clone().multiplyScalar(1.7);
                this._fireEnemyBolt(
                  e.mesh.position.clone().sub(sideOffset).addScaledVector(aimDir, 1.8),
                  shipPos,
                  ship.worldVelocity,
                  speed,
                  right.clone().multiplyScalar(-0.9)
                );
                this._fireEnemyBolt(
                  e.mesh.position.clone().add(sideOffset).addScaledVector(aimDir, 1.8),
                  shipPos,
                  ship.worldVelocity,
                  speed,
                  right.clone().multiplyScalar(0.9)
                );
                e.fireCooldown = difficulty === 'ace' ? 1.55 : 2.15;
              } else {
                this._fireEnemyBolt(
                  e.mesh.position.clone().addScaledVector(aimDir, 1.4),
                  shipPos,
                  ship.worldVelocity,
                  speed
                );
                e.fireCooldown = difficulty === 'ace' ? 1.35 : 1.9;
              }
              callbacks.onEnemyFire();
            }
          }

          if (e.engageTimer <= 0) {
            e.state = 'retreat';
          }
        } else {
          // Break off cleanly in 3D space
          const peelVel = forward
            .clone()
            .multiplyScalar(-24)
            .addScaledVector(e.retreatDir, 45);
          e.mesh.position.addScaledVector(peelVel, dt);
          e.mesh.lookAt(e.mesh.position.clone().add(peelVel));
        }
      }

      // Direct collision with player ship
      const distToShip = e.mesh.position.distanceTo(shipPos);
      if (distToShip < e.radius + shipRadius * 0.85) {
        const crashPos = e.mesh.position.clone();
        this.scene.remove(e.mesh);
        this.enemies.splice(i, 1);
        callbacks.onPlayerHit(crashPos);
        continue;
      }

      if (distToShip > 290) {
        this.scene.remove(e.mesh);
        this.enemies.splice(i, 1);
      }
    }

    // ---------- Update Enemy Bolts ----------
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const b = this.enemyBolts[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);

      const distToShip = b.mesh.position.distanceTo(shipPos);
      if (distToShip < b.radius + shipRadius * 0.82) {
        const hitPos = b.mesh.position.clone();
        this.scene.remove(b.mesh);
        this.enemyBolts.splice(i, 1);
        callbacks.onPlayerHit(hitPos);
        continue;
      } else if (!b.nearMissed && distToShip < b.radius + shipRadius + 1.6) {
        this._tmpVec.subVectors(b.mesh.position, shipPos);
        if (this._tmpVec.dot(forward) < 0.5) {
          b.nearMissed = true;
          callbacks.onNearMiss(b.mesh.position.clone());
        }
      }

      if (b.life <= 0 || distToShip > 260) {
        this.scene.remove(b.mesh);
        this.enemyBolts.splice(i, 1);
      }
    }
  }
}
