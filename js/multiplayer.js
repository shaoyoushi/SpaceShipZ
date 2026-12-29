/* ============================================================
   SpaceShipZ — Online Multiplayer Client (WebSocket + 3D Sync)
   Syncs remote starfighters, EVA astronauts, capsules, rovers,
   broken ship parts, plasma shots, and live room chat.
   ============================================================ */

class MultiplayerManager {
  constructor(scene, textures, callbacks = {}) {
    this.scene = scene;
    this.textures = textures;
    this.callbacks = callbacks;

    this.ws = null;
    this.connected = false;
    this.myId = null;
    this.myName = localStorage.getItem('spaceshipz_callsign') || `PILOT-${Math.floor(100 + Math.random() * 899)}`;
    this.room = (localStorage.getItem('spaceshipz_room') || 'GLOBAL').toUpperCase();

    this.remotePlayers = new Map(); // id -> entry
    this.remoteBolts = [];
    this.sendTimer = 0;
    this.reconnectTimer = 0;
    this.allowReconnect = true;

    this.boltGeo = new THREE.CylinderGeometry(0.085, 0.085, 3.1, 6);
    this.boltGeo.rotateX(Math.PI / 2);

    this.connect();
  }

  getWsUrl() {
    if (location.protocol === 'file:' || !location.host) return null;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  connect() {
    const url = this.getWsUrl();
    if (!url) {
      this._notifyStatus('OFFLINE', 1);
      return;
    }

    if (this.ws) {
      try {
        this.ws.close();
      } catch (e) {}
    }

    this._notifyStatus('CONNECTING', 1);
    try {
      this.ws = new WebSocket(url);
    } catch (e) {
      this._notifyStatus('OFFLINE', 1);
      return;
    }

    this.ws.addEventListener('open', () => {
      this.connected = true;
      this.ws.send(JSON.stringify({ type: 'join', name: this.myName, room: this.room }));
      this._notifyStatus('ONLINE', this.remotePlayers.size + 1);
    });

    this.ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      this._handleMessage(msg);
    });

    this.ws.addEventListener('close', () => {
      this.connected = false;
      this._clearAllRemote();
      this._notifyStatus('OFFLINE', 1);
      if (this.allowReconnect) {
        this.reconnectTimer = 4.0;
      }
    });

    this.ws.addEventListener('error', () => {
      this.connected = false;
      this._notifyStatus('OFFLINE', 1);
    });
  }

  setProfile(name, room) {
    this.myName = (name || '').trim().slice(0, 18) || this.myName;
    this.room = (room || '').trim().toUpperCase().slice(0, 16) || 'GLOBAL';
    localStorage.setItem('spaceshipz_callsign', this.myName);
    localStorage.setItem('spaceshipz_room', this.room);
    if (this.connected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this._clearAllRemote();
      this.ws.send(JSON.stringify({ type: 'join', name: this.myName, room: this.room }));
    } else {
      this.connect();
    }
  }

  sendChat(text) {
    const clean = (text || '').trim().slice(0, 160);
    if (!clean || !this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ type: 'chat', text: clean }));
    return true;
  }

  sendFire(origins, dirVec, speed) {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN || !origins.length) return;
    this.ws.send(
      JSON.stringify({
        type: 'fire',
        o: origins.map((v) => [Number(v.x.toFixed(2)), Number(v.y.toFixed(2)), Number(v.z.toFixed(2))]),
        d: [Number(dirVec.x.toFixed(4)), Number(dirVec.y.toFixed(4)), Number(dirVec.z.toFixed(4))],
        spd: Math.round(speed),
      })
    );
  }

  _notifyStatus(label, count) {
    if (this.callbacks.onStatus) this.callbacks.onStatus(label, count, this.room);
  }

  _makeNameSprite(name, colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(6, 12, 26, 0.72)';
    ctx.strokeStyle = '#' + colorHex.toString(16).padStart(6, '0');
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(12, 10, 232, 44, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 14), 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(7.5, 1.85, 1);
    sprite.position.set(0, 3.2, 0);
    return sprite;
  }

  _createRemotePlayerMesh(colorHex, name) {
    const root = new THREE.Group();

    // --- Remote Starfighter Mesh ---
    const ship = new THREE.Group();
    const hexStr = '#' + colorHex.toString(16).padStart(6, '0');
    const hullMaps = this.textures.getHullMaps('#cbd5e1', '#94a3b8', hexStr);
    const hullMat = new THREE.MeshStandardMaterial({
      map: hullMaps.map,
      bumpMap: hullMaps.bumpMap,
      bumpScale: 0.035,
      roughness: 0.36,
      metalness: 0.72,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.8,
    });
    const accentMat = new THREE.MeshBasicMaterial({ color: colorHex });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.6, 2.5), hullMat);
    ship.add(body);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 8).rotateX(-Math.PI / 2), hullMat);
    nose.position.set(0, 0, -2.35);
    nose.scale.set(1.12, 0.68, 1);
    ship.add(nose);

    const wingGeo = new THREE.BoxGeometry(2.2, 0.1, 1.15);
    const leftWing = new THREE.Mesh(wingGeo, hullMat);
    leftWing.position.set(-1.55, 0, 0.2);
    leftWing.rotation.y = 0.28;
    ship.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, hullMat);
    rightWing.position.set(1.55, 0, 0.2);
    rightWing.rotation.y = -0.28;
    ship.add(rightWing);

    const finGeo = new THREE.BoxGeometry(0.08, 0.8, 1.05);
    const leftFin = new THREE.Mesh(finGeo, darkMat);
    leftFin.position.set(-0.68, 0.42, 0.85);
    leftFin.rotation.z = 0.4;
    ship.add(leftFin);

    const rightFin = new THREE.Mesh(finGeo, darkMat);
    rightFin.position.set(0.68, 0.42, 0.85);
    rightFin.rotation.z = -0.4;
    ship.add(rightFin);

    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 16, 12).scale(0.95, 0.56, 2.1),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72 })
    );
    canopy.position.set(0, 0.34, -0.78);
    ship.add(canopy);

    const flameGeo = new THREE.ConeGeometry(0.24, 1.9, 10, 1, true).rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.95);
    const flameMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const flames = [];
    [-0.4, 0.4].forEach((ex) => {
      const f = new THREE.Mesh(flameGeo, flameMat);
      f.position.set(ex, -0.04, 1.35);
      ship.add(f);
      flames.push(f);
    });

    root.add(ship);

    // --- Compact Remote Astronaut (shown when player is on foot) ---
    const astro = new THREE.Group();
    const suit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.32), hullMat);
    suit.position.y = 0.95;
    astro.add(suit);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), accentMat);
    helm.position.y = 1.65;
    astro.add(helm);
    astro.visible = false;
    root.add(astro);

    // --- Compact Remote Scout Capsule / Rover ---
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 10).scale(1, 0.72, 1.4), accentMat);
    pod.position.y = 0.9;
    pod.visible = false;
    root.add(pod);

    const label = this._makeNameSprite(name, colorHex);
    root.add(label);

    return {
      root,
      ship,
      parts: { leftWing, rightWing, leftFin, rightFin, nose },
      flames,
      flameMat,
      astro,
      pod,
      label,
    };
  }

  _ensureRemotePlayer(id, name, color) {
    let entry = this.remotePlayers.get(id);
    if (entry) {
      if (name && entry.name !== name) {
        entry.name = name;
        entry.visual.root.remove(entry.visual.label);
        entry.visual.label = this._makeNameSprite(name, entry.color);
        entry.visual.root.add(entry.visual.label);
      }
      return entry;
    }

    const col = typeof color === 'number' ? color : 0x38bdf8;
    const visual = this._createRemotePlayerMesh(col, name || id);
    this.scene.add(visual.root);

    entry = {
      id,
      name: name || id,
      color: col,
      visual,
      targetPos: new THREE.Vector3(),
      targetQuat: new THREE.Quaternion(),
      mode: 'playing',
      boosting: false,
      brokenParts: [],
      initialized: false,
    };
    this.remotePlayers.set(id, entry);
    this._notifyStatus(this.connected ? 'ONLINE' : 'OFFLINE', this.remotePlayers.size + 1);
    return entry;
  }

  _applyRemoteState(entry, st) {
    if (!st) return;
    const p = st.p || [0, 0, 0];
    const q = st.q || [0, 0, 0, 1];
    entry.targetPos.set(p[0], p[1], p[2]);
    entry.targetQuat.set(q[0], q[1], q[2], q[3]).normalize();
    entry.mode = st.m || 'playing';
    entry.boosting = !!st.b;
    entry.brokenParts = Array.isArray(st.bp) ? st.bp : [];

    if (!entry.initialized) {
      entry.visual.root.position.copy(entry.targetPos);
      entry.visual.root.quaternion.copy(entry.targetQuat);
      entry.initialized = true;
    }
  }

  _removeRemotePlayer(id) {
    const entry = this.remotePlayers.get(id);
    if (!entry) return;
    this.scene.remove(entry.visual.root);
    this.remotePlayers.delete(id);
    this._notifyStatus(this.connected ? 'ONLINE' : 'OFFLINE', this.remotePlayers.size + 1);
  }

  _clearAllRemote() {
    for (const entry of this.remotePlayers.values()) {
      this.scene.remove(entry.visual.root);
    }
    this.remotePlayers.clear();
    for (const b of this.remoteBolts) this.scene.remove(b.mesh);
    this.remoteBolts = [];
  }

  _handleMessage(msg) {
    if (msg.type === 'welcome') {
      this.myId = msg.id;
      this.room = msg.room;
      this._clearAllRemote();
      if (Array.isArray(msg.players)) {
        for (const p of msg.players) {
          const entry = this._ensureRemotePlayer(p.id, p.name, p.color);
          if (p.state) this._applyRemoteState(entry, p.state);
        }
      }
      this._notifyStatus('ONLINE', this.remotePlayers.size + 1);
    } else if (msg.type === 'join') {
      this._ensureRemotePlayer(msg.id, msg.name, msg.color);
      if (this.callbacks.onChat) this.callbacks.onChat('SYSTEM', `${msg.name} joined room ${this.room}`, 0x34d399);
    } else if (msg.type === 'leave') {
      this._removeRemotePlayer(msg.id);
      if (this.callbacks.onChat) this.callbacks.onChat('SYSTEM', `${msg.name} left`, 0x94a3b8);
    } else if (msg.type === 'state') {
      const entry = this._ensureRemotePlayer(msg.id, msg.name, msg.color);
      this._applyRemoteState(entry, msg.s);
    } else if (msg.type === 'fire') {
      const entry = this.remotePlayers.get(msg.id);
      const col = entry ? entry.color : 0x38bdf8;
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const dir = new THREE.Vector3().fromArray(msg.d || [0, 0, -1]).normalize();
      const spd = Math.min(420, Math.max(120, msg.spd || 280));
      for (const o of msg.o || []) {
        const mesh = new THREE.Mesh(this.boltGeo, mat);
        mesh.position.set(o[0], o[1], o[2]);
        mesh.lookAt(mesh.position.clone().add(dir));
        this.scene.add(mesh);
        this.remoteBolts.push({
          fromId: msg.id,
          mesh,
          vel: dir.clone().multiplyScalar(spd),
          life: 1.0,
        });
      }
    } else if (msg.type === 'chat') {
      if (this.callbacks.onChat) this.callbacks.onChat(msg.name, msg.text, msg.color);
    } else if (msg.type === 'hit') {
      if (this.callbacks.onRemoteHit) {
        this.callbacks.onRemoteHit(new THREE.Vector3().fromArray(msg.pos || [0, 0, 0]), msg.fromName);
      }
    }
  }

  getRemoteRadarPoints(myPos, forward, right) {
    const out = [];
    const delta = new THREE.Vector3();
    for (const entry of this.remotePlayers.values()) {
      if (!entry.initialized) continue;
      delta.subVectors(entry.visual.root.position, myPos);
      const rx = THREE.MathUtils.clamp(delta.dot(right) / 500, -0.92, 0.92);
      const ry = THREE.MathUtils.clamp(-delta.dot(forward) / 500, -0.92, 0.92);
      out.push({ kind: 'player', x: rx, y: ry, color: entry.color });
    }
    return out;
  }

  update(dt, localState, time) {
    // Reconnect timer if offline
    if (!this.connected && this.allowReconnect && this.getWsUrl()) {
      this.reconnectTimer -= dt;
      if (this.reconnectTimer <= 0) {
        this.reconnectTimer = 5.0;
        this.connect();
      }
    }

    // Send local player state at ~20 Hz
    if (this.connected && this.ws && this.ws.readyState === WebSocket.OPEN && localState) {
      this.sendTimer -= dt;
      if (this.sendTimer <= 0) {
        this.sendTimer = 0.05;
        this.ws.send(JSON.stringify(localState));
      }
    }

    // Smoothly interpolate all remote players & reflect broken parts/mode
    const lerpAmt = Math.min(1, dt * 11);
    for (const entry of this.remotePlayers.values()) {
      if (!entry.initialized) continue;
      entry.visual.root.position.lerp(entry.targetPos, lerpAmt);
      entry.visual.root.quaternion.slerp(entry.targetQuat, lerpAmt);

      const isFoot = entry.mode === 'onfoot';
      const isPod = entry.mode === 'capsule' || entry.mode === 'rover';
      entry.visual.ship.visible = !isFoot && !isPod;
      entry.visual.astro.visible = isFoot;
      entry.visual.pod.visible = isPod;

      if (entry.visual.ship.visible) {
        for (const [k, mesh] of Object.entries(entry.visual.parts)) {
          mesh.visible = !entry.brokenParts.includes(k);
        }
        const flicker = 0.85 + Math.sin(time * 50) * 0.15;
        const sc = (entry.boosting ? 1.85 : 1.0) * flicker;
        entry.visual.flameMat.color.setHex(entry.boosting ? 0xfbbf24 : entry.color);
        for (const f of entry.visual.flames) {
          f.visible = entry.mode !== 'landed';
          f.scale.set(1, 1, sc);
        }
      }
    }

    // Update remote plasma bolts & notify PvP hits when close to local ship
    for (let i = this.remoteBolts.length - 1; i >= 0; i--) {
      const b = this.remoteBolts[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);

      if (localState && localState.allowPvp && localState.p && b.life > 0) {
        const dist = Math.hypot(
          b.mesh.position.x - localState.p[0],
          b.mesh.position.y - localState.p[1],
          b.mesh.position.z - localState.p[2]
        );
        if (dist < 1.85) {
          if (this.callbacks.onRemoteHit) {
            this.callbacks.onRemoteHit(b.mesh.position.clone(), 'REMOTE PILOT');
          }
          this.scene.remove(b.mesh);
          this.remoteBolts.splice(i, 1);
          continue;
        }
      }

      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.remoteBolts.splice(i, 1);
      }
    }
  }
}
