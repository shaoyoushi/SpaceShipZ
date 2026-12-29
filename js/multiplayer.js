/* ============================================================
   SpaceShipZ — Online Multiplayer Client (WebSocket + AI Bots)
   Fixes: roundRect fallback, material caching/disposal, NaN guards,
   reconnect backoff, stale ghost pruning, and offline fallback bots.
   ============================================================ */

class MultiplayerManager {
  constructor(scene, textures, callbacks = {}) {
    this.scene = scene;
    this.textures = textures;
    this.callbacks = callbacks;

    this.ws = null;
    this.connected = false;
    this.connecting = false;
    this.myId = null;
    this.myName = localStorage.getItem('spaceshipz_callsign') || `PILOT-${Math.floor(100 + Math.random() * 899)}`;
    this.room = (localStorage.getItem('spaceshipz_room') || 'GLOBAL').toUpperCase();
    this.shipClass = localStorage.getItem('spaceshipz_ship') || 'interceptor';
    this.roomRules = { difficulty: 'standard', pvp: false, bots: 3, speedMult: 1.0, public: true, hostName: '' };
    this.roomsList = [];

    this.remotePlayers = new Map(); // id -> entry
    this.remoteBolts = [];
    this.boltMatCache = new Map(); // colorHex -> MeshBasicMaterial
    this.sendTimer = 0;
    this.reconnectTimer = 0;
    this.reconnectDelay = 2.0;
    this.allowReconnect = true;
    this.localBotsActive = false;

    this.boltGeo = new THREE.CylinderGeometry(0.085, 0.085, 3.1, 6);
    this.boltGeo.rotateX(Math.PI / 2);

    this.localBotSpecs = [
      { id: 'local-bot-nova', name: 'BOT-NOVA', color: 0x34d399, orbitR: 155, alt: 38, speed: 0.16, phase: 0.0, fireTimer: 4.5 },
      { id: 'local-bot-viper', name: 'BOT-VIPER', color: 0xfb7185, orbitR: 205, alt: -15, speed: -0.13, phase: 2.1, fireTimer: 6.2 },
      { id: 'local-bot-orion', name: 'BOT-ORION', color: 0xfbbf24, orbitR: 125, alt: 78, speed: 0.19, phase: 4.2, fireTimer: 5.1 },
    ];

    this._spawnLocalBots();
    this.connect();
  }

  getWsUrl() {
    if (location.protocol === 'file:' || !location.host) return null;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  connect() {
    if (this.connecting) return;
    const url = this.getWsUrl();
    if (!url) {
      this._spawnLocalBots();
      this._notifyStatus('OFFLINE', this.remotePlayers.size + 1);
      return;
    }

    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch (e) {}
      this.ws = null;
    }

    this.connecting = true;
    this._notifyStatus('CONNECTING', this.remotePlayers.size + 1);

    let ws;
    try {
      ws = new WebSocket(url);
    } catch (e) {
      this.connecting = false;
      this._spawnLocalBots();
      this._notifyStatus('OFFLINE', this.remotePlayers.size + 1);
      return;
    }
    this.ws = ws;

    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      this.connecting = false;
      this.connected = true;
      this.reconnectDelay = 2.0;
      this._clearLocalBots();
      try {
        ws.send(JSON.stringify({ type: 'join', name: this.myName, room: this.room, ship: this.shipClass }));
      } catch (e) {}
      this._notifyStatus('ONLINE', this.remotePlayers.size + 1);
    });

    ws.addEventListener('message', (ev) => {
      if (this.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (msg && typeof msg === 'object') this._handleMessage(msg);
    });

    const handleDisconnect = () => {
      if (this.ws !== ws) return;
      this.connecting = false;
      this.connected = false;
      this._clearAllRemote();
      this._spawnLocalBots();
      this._notifyStatus('OFFLINE', this.remotePlayers.size + 1);
      if (this.allowReconnect) {
        this.reconnectTimer = this.reconnectDelay;
        this.reconnectDelay = Math.min(12.0, this.reconnectDelay * 1.5);
      }
    };

    ws.addEventListener('close', handleDisconnect);
    ws.addEventListener('error', () => {
      // close event normally fires next; keep UI accurate
      this.connecting = false;
    });
  }

  _spawnLocalBots() {
    if (this.localBotsActive) return;
    this.localBotsActive = true;
    for (const b of this.localBotSpecs) {
      const entry = this._ensureRemotePlayer(b.id, b.name, b.color, true);
      entry.localSpec = b;
    }
  }

  _clearLocalBots() {
    if (!this.localBotsActive) return;
    this.localBotsActive = false;
    for (const b of this.localBotSpecs) {
      this._removeRemotePlayer(b.id);
    }
  }

  setProfile(name, room, shipClass = null, rules = null) {
    this.myName = (name || '').trim().slice(0, 18) || this.myName;
    this.room = (room || '').trim().toUpperCase().slice(0, 16) || 'GLOBAL';
    if (shipClass) {
      this.shipClass = shipClass;
      localStorage.setItem('spaceshipz_ship', shipClass);
    }
    localStorage.setItem('spaceshipz_callsign', this.myName);
    localStorage.setItem('spaceshipz_room', this.room);
    if (this.connected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this._clearAllRemote();
      const payload = { type: 'join', name: this.myName, room: this.room, ship: this.shipClass };
      if (rules && typeof rules === 'object') payload.rules = rules;
      this.ws.send(JSON.stringify(payload));
    } else {
      if (rules && typeof rules === 'object') {
        this.roomRules = { ...this.roomRules, ...rules, hostName: this.myName };
        if (this.callbacks.onRules) this.callbacks.onRules(this.roomRules);
      }
      this.reconnectDelay = 2.0;
      this.connect();
    }
  }

  updateRoomRules(rules) {
    if (!rules || typeof rules !== 'object') return;
    this.roomRules = { ...this.roomRules, ...rules };
    if (this.connected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'set_rules', rules: this.roomRules }));
      } catch (e) {}
    } else if (this.callbacks.onRules) {
      this.callbacks.onRules(this.roomRules);
    }
  }

  requestRooms() {
    if (this.connected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'list_rooms' }));
        return;
      } catch (e) {}
    }
    // HTTP fallback for instant browser list
    fetch('/api/rooms')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.rooms)) {
          this.roomsList = data.rooms;
          if (this.callbacks.onRooms) this.callbacks.onRooms(data.rooms);
        }
      })
      .catch(() => {});
  }

  sendChat(text) {
    const clean = (text || '').trim().slice(0, 160);
    if (!clean) return false;
    if (this.connected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'chat', text: clean }));
      return true;
    }
    if (this.callbacks.onChat) this.callbacks.onChat(this.myName, clean, 0x38bdf8);
    return true;
  }

  sendFire(origins, dirVec, speed) {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN || !origins || !origins.length) return;
    const cleanO = [];
    for (const v of origins) {
      if (v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
        cleanO.push([Number(v.x.toFixed(2)), Number(v.y.toFixed(2)), Number(v.z.toFixed(2))]);
      }
    }
    if (!cleanO.length || !dirVec || !Number.isFinite(dirVec.x)) return;
    try {
      this.ws.send(
        JSON.stringify({
          type: 'fire',
          o: cleanO,
          d: [Number(dirVec.x.toFixed(4)), Number(dirVec.y.toFixed(4)), Number(dirVec.z.toFixed(4))],
          spd: Math.round(speed),
        })
      );
    } catch (e) {}
  }

  _notifyStatus(label, count) {
    if (this.callbacks.onStatus) this.callbacks.onStatus(label, count, this.room);
  }

  _getBoltMat(colorHex) {
    let mat = this.boltMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.boltMatCache.set(colorHex, mat);
    }
    return mat;
  }

  _drawRoundedRect(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  _makeNameSprite(name, colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(6, 12, 26, 0.78)';
    ctx.strokeStyle = '#' + colorHex.toString(16).padStart(6, '0');
    ctx.lineWidth = 3;
    this._drawRoundedRect(ctx, 12, 10, 232, 44, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 23px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(name).slice(0, 14), 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(7.5, 1.85, 1);
    sprite.position.set(0, 3.3, 0);
    return sprite;
  }

  _disposeLabel(sprite) {
    if (!sprite) return;
    if (sprite.material) {
      if (sprite.material.map) sprite.material.map.dispose();
      sprite.material.dispose();
    }
  }

  _createRemotePlayerMesh(colorHex, name) {
    const root = new THREE.Group();
    const disposables = [];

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
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.8 });
    const accentMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const canopyMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72 });
    const flameMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(hullMat, darkMat, accentMat, canopyMat, flameMat);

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

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12).scale(0.95, 0.56, 2.1), canopyMat);
    canopy.position.set(0, 0.34, -0.78);
    ship.add(canopy);

    const flameGeo = new THREE.ConeGeometry(0.24, 1.9, 10, 1, true).rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.95);
    const flames = [];
    [-0.4, 0.4].forEach((ex) => {
      const f = new THREE.Mesh(flameGeo, flameMat);
      f.position.set(ex, -0.04, 1.35);
      ship.add(f);
      flames.push(f);
    });

    // Retractable landing gear skids (visible when remote ship is in VTOL, takeoff, or landed)
    const landingGear = new THREE.Group();
    const strutGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.7, 6);
    const padGeo = new THREE.BoxGeometry(0.26, 0.08, 0.8);
    [
      [-0.75, -0.58, -0.6],
      [0.75, -0.58, -0.6],
      [-0.65, -0.58, 0.9],
      [0.65, -0.58, 0.9],
    ].forEach(([lx, ly, lz]) => {
      const strut = new THREE.Mesh(strutGeo, darkMat);
      strut.position.set(lx, ly + 0.28, lz);
      landingGear.add(strut);
      const pad = new THREE.Mesh(padGeo, darkMat);
      pad.position.set(lx, ly - 0.06, lz);
      landingGear.add(pad);
    });
    landingGear.visible = false;
    ship.add(landingGear);

    // 4 Ventral VTOL hover/landing jets (visible when remote ship is descending/taking off)
    const vtolJets = new THREE.Group();
    const vtolConeGeo = new THREE.ConeGeometry(0.18, 1.75, 8, 1, true);
    vtolConeGeo.rotateX(Math.PI);
    vtolConeGeo.translate(0, -0.88, 0);
    const vtolMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(vtolMat);
    const vtolPlumes = [];
    [
      [-1.0, -0.22, -0.4],
      [1.0, -0.22, -0.4],
      [-0.8, -0.22, 0.7],
      [0.8, -0.22, 0.7],
    ].forEach(([vx, vy, vz]) => {
      const jet = new THREE.Mesh(vtolConeGeo, vtolMat);
      jet.position.set(vx, vy, vz);
      vtolJets.add(jet);
      vtolPlumes.push(jet);
    });
    vtolJets.visible = false;
    ship.add(vtolJets);

    root.add(ship);

    const astro = new THREE.Group();
    const suit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.32), hullMat);
    suit.position.y = 0.95;
    astro.add(suit);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), accentMat);
    helm.position.y = 1.65;
    astro.add(helm);
    astro.visible = false;
    root.add(astro);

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
      landingGear,
      vtolJets,
      vtolPlumes,
      astro,
      pod,
      label,
      disposables,
    };
  }

  _ensureRemotePlayer(id, name, color, isBot = false) {
    let entry = this.remotePlayers.get(id);
    if (entry) {
      entry.lastSeen = performance.now();
      if (name && entry.name !== name) {
        entry.name = name;
        entry.visual.root.remove(entry.visual.label);
        this._disposeLabel(entry.visual.label);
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
      isBot: !!isBot,
      visual,
      targetPos: new THREE.Vector3(),
      targetVel: new THREE.Vector3(),
      targetQuat: new THREE.Quaternion(),
      mode: 'playing',
      displayTag: name || id,
      boosting: false,
      brokenParts: [],
      initialized: false,
      lastSeen: performance.now(),
    };
    this.remotePlayers.set(id, entry);
    this._notifyStatus(this.connected ? 'ONLINE' : 'OFFLINE', this.remotePlayers.size + 1);
    return entry;
  }

  _applyRemoteState(entry, st) {
    if (!st || !Array.isArray(st.p) || !Array.isArray(st.q)) return;
    const [px, py, pz] = st.p;
    const [qx, qy, qz, qw] = st.q;
    if (![px, py, pz, qx, qy, qz, qw].every(Number.isFinite)) return;

    entry.targetPos.set(px, py, pz);
    entry.targetQuat.set(qx, qy, qz, qw).normalize();
    if (Array.isArray(st.v) && st.v.length === 3 && st.v.every(Number.isFinite)) {
      entry.targetVel.set(st.v[0], st.v[1], st.v[2]);
    } else {
      entry.targetVel.set(0, 0, 0);
    }

    const newMode = st.m || 'playing';
    const modeChanged = newMode !== entry.mode;
    entry.mode = newMode;
    entry.boosting = !!st.b;
    entry.brokenParts = Array.isArray(st.bp) ? st.bp : [];
    entry.shipClass = typeof st.sc === 'string' ? st.sc : entry.shipClass || 'interceptor';
    entry.lastSeen = performance.now();

    // Update floating nametag suffix when landing/landed/on-foot/in-vehicle so players never look "stuck"
    if (modeChanged) {
      const suffixMap = {
        vtol: ' · VTOL',
        takeoff: ' · LIFTOFF',
        landed: ' · LANDED',
        onfoot: ' · EVA',
        capsule: ' · POD',
        rover: ' · ROVER',
      };
      const tag = entry.name.slice(0, 10) + (suffixMap[newMode] || '');
      if (tag !== entry.displayTag) {
        entry.displayTag = tag;
        entry.visual.root.remove(entry.visual.label);
        this._disposeLabel(entry.visual.label);
        entry.visual.label = this._makeNameSprite(tag, entry.color);
        entry.visual.root.add(entry.visual.label);
      }
    }

    if (!entry.initialized) {
      entry.visual.root.position.copy(entry.targetPos);
      entry.visual.root.quaternion.copy(entry.targetQuat);
      entry.initialized = true;
    }
  }

  sendImmediate(localState) {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN || !localState) return;
    try {
      this.ws.send(JSON.stringify(localState));
      this.sendTimer = 0.033;
    } catch (e) {}
  }

  _removeRemotePlayer(id) {
    const entry = this.remotePlayers.get(id);
    if (!entry) return;
    this.scene.remove(entry.visual.root);
    this._disposeLabel(entry.visual.label);
    for (const m of entry.visual.disposables) m.dispose();
    this.remotePlayers.delete(id);
    this._notifyStatus(this.connected ? 'ONLINE' : 'OFFLINE', this.remotePlayers.size + 1);
  }

  _clearAllRemote() {
    for (const id of Array.from(this.remotePlayers.keys())) {
      this._removeRemotePlayer(id);
    }
    this.localBotsActive = false;
    for (const b of this.remoteBolts) this.scene.remove(b.mesh);
    this.remoteBolts = [];
  }

  _spawnRemoteBolt(fromId, originArr, dirArr, speed, colorHex) {
    const mat = this._getBoltMat(colorHex);
    const dir = new THREE.Vector3(dirArr[0] || 0, dirArr[1] || 0, dirArr[2] || -1).normalize();
    const spd = Math.min(420, Math.max(120, Number(speed) || 260));
    const mesh = new THREE.Mesh(this.boltGeo, mat);
    mesh.position.set(originArr[0], originArr[1], originArr[2]);
    mesh.lookAt(mesh.position.clone().add(dir));
    this.scene.add(mesh);
    this.remoteBolts.push({
      fromId,
      mesh,
      vel: dir.multiplyScalar(spd),
      life: 1.0,
    });
  }

  _handleMessage(msg) {
    if (msg.type === 'welcome') {
      this.myId = msg.id;
      this.room = msg.room;
      this._clearAllRemote();
      if (msg.rules && typeof msg.rules === 'object') {
        this.roomRules = msg.rules;
        if (this.callbacks.onRules) this.callbacks.onRules(msg.rules);
      }
      if (Array.isArray(msg.players)) {
        for (const p of msg.players) {
          const entry = this._ensureRemotePlayer(p.id, p.name, p.color, !!p.isBot);
          if (p.state) this._applyRemoteState(entry, p.state);
        }
      }
      this._notifyStatus('ONLINE', this.remotePlayers.size + 1);
    } else if (msg.type === 'rules') {
      if (msg.rules && typeof msg.rules === 'object') {
        this.roomRules = msg.rules;
        if (this.callbacks.onRules) this.callbacks.onRules(msg.rules);
      }
    } else if (msg.type === 'rooms') {
      this.roomsList = Array.isArray(msg.rooms) ? msg.rooms : [];
      if (this.callbacks.onRooms) this.callbacks.onRooms(this.roomsList);
    } else if (msg.type === 'join') {
      this._ensureRemotePlayer(msg.id, msg.name, msg.color, !!msg.isBot);
      if (this.callbacks.onChat) this.callbacks.onChat('SYSTEM', `${msg.name} joined ${this.room}`, 0x34d399);
    } else if (msg.type === 'leave') {
      this._removeRemotePlayer(msg.id);
      if (this.callbacks.onChat) this.callbacks.onChat('SYSTEM', `${msg.name} left`, 0x94a3b8);
    } else if (msg.type === 'state') {
      const entry = this._ensureRemotePlayer(msg.id, msg.name, msg.color, !!msg.isBot);
      this._applyRemoteState(entry, msg.s);
    } else if (msg.type === 'fire') {
      const entry = this.remotePlayers.get(msg.id);
      const col = entry ? entry.color : 0x38bdf8;
      for (const o of msg.o || []) {
        if (Array.isArray(o) && o.length === 3) {
          this._spawnRemoteBolt(msg.id, o, msg.d || [0, 0, -1], msg.spd, col);
        }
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
    // Reconnect timer with backoff if offline
    if (!this.connected && !this.connecting && this.allowReconnect && this.getWsUrl()) {
      this.reconnectTimer -= dt;
      if (this.reconnectTimer <= 0) {
        this.connect();
      }
    }

    // Update offline fallback AI bots when disconnected
    if (this.localBotsActive) {
      for (const b of this.localBotSpecs) {
        const entry = this.remotePlayers.get(b.id);
        if (!entry) continue;
        const ang = time * b.speed + b.phase;
        const x = 40 + Math.cos(ang) * b.orbitR;
        const y = b.alt + Math.sin(ang * 1.7) * 26;
        const z = -135 + Math.sin(ang) * b.orbitR;
        const vx = -Math.sin(ang) * b.orbitR * b.speed;
        const vy = Math.cos(ang * 1.7) * 26 * b.speed * 1.7;
        const vz = Math.cos(ang) * b.orbitR * b.speed;
        entry.targetPos.set(x, y, z);
        const dir = new THREE.Vector3(vx, vy, vz).normalize();
        entry.targetQuat.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
        entry.boosting = Math.sin(time * 0.45 + b.phase) > 0.72;
        entry.lastSeen = performance.now();
        if (!entry.initialized) {
          entry.visual.root.position.copy(entry.targetPos);
          entry.visual.root.quaternion.copy(entry.targetQuat);
          entry.initialized = true;
        }
        b.fireTimer -= dt;
        if (b.fireTimer <= 0) {
          b.fireTimer = 5.0 + Math.random() * 5.0;
          this._spawnRemoteBolt(b.id, [x + dir.x * 2, y + dir.y * 2, z + dir.z * 2], [dir.x, dir.y, dir.z], 230, b.color);
        }
      }
    }

    // Send local player state at ~30 Hz while moving/landing, slower when parked landed
    if (this.connected && this.ws && this.ws.readyState === WebSocket.OPEN && localState) {
      this.sendTimer -= dt;
      if (this.sendTimer <= 0) {
        this.sendTimer = localState.m === 'landed' ? 0.16 : 0.033;
        try {
          this.ws.send(JSON.stringify(localState));
        } catch (e) {}
      }
    }

    // Smoothly predict (dead-reckon) & exponentially damp all remote players
    const now = performance.now();
    const posSmooth = 1 - Math.exp(-15 * dt);
    const rotSmooth = 1 - Math.exp(-14 * dt);
    const predicted = new THREE.Vector3();

    for (const [id, entry] of Array.from(this.remotePlayers.entries())) {
      if (!entry.isBot && now - entry.lastSeen > 15000) {
        this._removeRemotePlayer(id);
        continue;
      }
      if (!entry.initialized) continue;

      const ageSec = Math.min(0.22, Math.max(0, (now - entry.lastSeen) * 0.001));
      if (entry.mode !== 'landed' && entry.targetVel.lengthSq() > 0.01) {
        predicted.copy(entry.targetPos).addScaledVector(entry.targetVel, ageSec);
      } else {
        predicted.copy(entry.targetPos);
      }

      // Snap if absurdly far (e.g. respawn/teleport), otherwise silky exponential lerp/slerp
      if (entry.visual.root.position.distanceTo(predicted) > 120) {
        entry.visual.root.position.copy(predicted);
        entry.visual.root.quaternion.copy(entry.targetQuat);
      } else {
        entry.visual.root.position.lerp(predicted, posSmooth);
        entry.visual.root.quaternion.slerp(entry.targetQuat, rotSmooth);
      }

      const isFoot = entry.mode === 'onfoot';
      const isPod = entry.mode === 'capsule' || entry.mode === 'rover';
      const isVtol = entry.mode === 'vtol' || entry.mode === 'takeoff';
      const isLanded = entry.mode === 'landed';
      entry.visual.ship.visible = !isFoot && !isPod;
      entry.visual.astro.visible = isFoot;
      entry.visual.pod.visible = isPod;

      if (entry.visual.ship.visible) {
        // Subtle silhouette scaling per remote ship class (striker / titan / phantom / interceptor)
        if (entry.shipClass === 'striker') entry.visual.ship.scale.set(0.84, 0.86, 1.18);
        else if (entry.shipClass === 'titan') entry.visual.ship.scale.set(1.28, 1.22, 1.06);
        else if (entry.shipClass === 'phantom') entry.visual.ship.scale.set(1.24, 0.72, 1.08);
        else entry.visual.ship.scale.set(1, 1, 1);
        for (const [k, mesh] of Object.entries(entry.visual.parts)) {
          mesh.visible = !entry.brokenParts.includes(k);
        }
        const flicker = 0.85 + Math.sin(time * 50) * 0.15;
        const sc = (entry.boosting ? 1.85 : isVtol ? 0.55 : 1.0) * flicker;
        entry.visual.flameMat.color.setHex(entry.boosting ? 0xfbbf24 : entry.color);
        for (const f of entry.visual.flames) {
          f.visible = !isLanded;
          f.scale.set(1, 1, sc);
        }
        // Deploy landing skids during VTOL, takeoff, and while parked landed
        entry.visual.landingGear.visible = isVtol || isLanded;
        // Fire glowing ventral VTOL thruster jets while descending/taking off!
        entry.visual.vtolJets.visible = isVtol;
        if (isVtol) {
          for (const j of entry.visual.vtolPlumes) {
            j.scale.set(1, (entry.mode === 'takeoff' ? 1.45 : 0.95) * flicker, 1);
          }
        }
      }
    }

    // Update remote plasma bolts & notify PvP hits (only against human/allowed PvP)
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
