/* ============================================================
   SpaceShipZ — Main 3D Game Engine, Camera Rig & UI Controller
   ============================================================ */

class SpaceShipZGame {
  constructor() {
    this.state = 'menu'; // 'menu' | 'playing' | 'vtol' | 'landed' | 'takeoff' | 'paused' | 'dying' | 'gameover'

    // Planetary VTOL landing & powered takeoff state
    this.activePlanet = null;
    this.vtolVel = new THREE.Vector3();
    this.vtolVertSpeed = 0;
    this.vtolHeadingFwd = new THREE.Vector3(0, 0, -1);
    this.takeoffTimer = 0;
    this.takeoffNormal = new THREE.Vector3(0, 1, 0);

    // EVA on-foot exploration state
    this.footPos = new THREE.Vector3();
    this.footNormal = new THREE.Vector3(0, 1, 0);
    this.footHeading = new THREE.Vector3(0, 0, -1);
    this.footPitch = 0;
    this.footAlt = 0;
    this.footVy = 0;
    this.footStepTimer = 0;
    this.footCamBlend = 0;
    this.footSamples = [];
    this.footSamplesTotal = 0;
    this.footSamplesGot = 0;
    this._footTmpA = new THREE.Vector3();
    this._footTmpB = new THREE.Vector3();
    this._footMat = new THREE.Matrix4();
    this._footQuat = new THREE.Quaternion();
    this._footQuat2 = new THREE.Quaternion();
    this._footTmpC = new THREE.Vector3();
    this.footR = 0;
    this.footInLiquid = false;
    this.footHealth = 100;
    this.footBurnCd = 0;
    this.footStone = 0;
    this.footMineCd = 0;
    this.footPlaceCd = 0;
    this.footHintCd = 0;
    this.footMineHeld = false;
    this.footPlaceHeld = false;
    this.footTarget = null;

    // Planetary vehicles (low-altitude Flight Capsule & surface Rover Car)
    this.vehPos = new THREE.Vector3();
    this.vehNormal = new THREE.Vector3(0, 1, 0);
    this.vehHeading = new THREE.Vector3(0, 0, -1);
    this.vehVel = new THREE.Vector3();
    this.vehR = 0;
    this.vehVy = 0;
    this.vehHealth = 100;
    this.vehBurnCd = 0;
    this.vehBank = 0;
    this.vehCamBlend = 0;
    this.vehCamPos = new THREE.Vector3();
    this.vehCamQuat = new THREE.Quaternion();
    this._vehMat = new THREE.Matrix4();
    this._vehQuat = new THREE.Quaternion();
    this._vehTmpA = new THREE.Vector3();
    this._vehTmpB = new THREE.Vector3();
    this._vehTmpC = new THREE.Vector3();
    this.lowAltWarnCooldown = 0;
    this.landedOrbitAngle = 0;
    this.planetsVisited = 0;
    this._nearestPlanetInfo = null;
    this._lockedTarget = false;
    this.mapRanges = [350, 1200, 6000];
    this.mapRangeLabels = ['350M', '1.2KM', '6.0KM'];
    this.mapRangeIndex = 0;
    this.mapCollapsed = false;
    this._navTmpDelta = new THREE.Vector3();
    this._navTmpFwd = new THREE.Vector3();
    this._navTmpRight = new THREE.Vector3();
    this._navTmpPos = new THREE.Vector3();
    this._locatorNodes = new Map();
    this.inAtmosphere = false;
    this.atmoPlanetId = null;
    this.clearedAtmoCalloutDone = false;
    this.reentryIntensity = 0;

    // Persistent preferences
    this.cameraMode = localStorage.getItem('spaceshipz_camera') === 'first' ? 'first' : 'third';
    this.bestScore = parseInt(localStorage.getItem('spaceshipz_best') || '0', 10) || 0;
    this.difficulty = 'standard';
    this.selectedShip = localStorage.getItem('spaceshipz_ship') || 'interceptor';
    if (!SHIP_CLASSES[this.selectedShip]) this.selectedShip = 'interceptor';
    this.roomRules = { difficulty: 'standard', pvp: false, bots: 3, speedMult: 1.0, public: true, hostName: '' };
    this.invertY = false;
    this.mouseSteer = false;
    const savedMobile = localStorage.getItem('spaceshipz_mobile');
    this.mobileMode =
      savedMobile !== null
        ? savedMobile === '1'
        : 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.mobileStick = { active: false, x: 0, y: 0, id: null };

    // 3D Quaternion Camera Rig state (0 = third-person, 1 = first-person)
    this.cameraBlend = this.cameraMode === 'first' ? 1 : 0;
    this.chaseCamPos = new THREE.Vector3(0, 2.5, 8);
    this.chaseCamQuat = new THREE.Quaternion();
    this._camLookMat = new THREE.Matrix4();
    this._camTargetQuat = new THREE.Quaternion();
    this._tmpFirstPos = new THREE.Vector3();
    this.currentFov = 64;
    this.shakeIntensity = 0;

    // Gameplay metrics
    this.score = 0;
    this.distance = 0;
    this.kills = 0;
    this.multiplier = 1.0;
    this.multiplierTimer = 0;
    this.nearMisses = 0;
    this.maxShields = 3;
    this.shields = 3;
    this.boostEnergy = 100;
    this.boosting = false;
    this.weaponEnergy = 100;
    this.weaponOverheated = false;
    this.fireCooldown = 0;
    this.baseSpeed = 68;
    this.currentSpeed = 68;
    this.sectorIndex = 0;
    this.deathTimer = 0;
    this.elapsedTime = 0;

    // Input state
    this.keys = {};
    this.mouseFiring = false;
    this.mouseNorm = { x: 0, y: 0 };
    this.touchDragging = false;
    this.touchLast = { x: 0, y: 0 };
    this.touchInput = { x: 0, y: 0 };

    // Particles, shockwaves, detached ship pieces & dynamic explosion flash lights
    this.particles = [];
    this.shockwaves = [];
    this.flashLights = [];
    this.detachedPieces = [];

    this._cacheDOM();
    this._initRenderer();
    this._initSystems();
    this._bindEvents();
    this._syncUI();

    this.lastFrameTime = performance.now();
    this._loop(this.lastFrameTime);
  }

  _cacheDOM() {
    this.el = {
      container: document.getElementById('canvas-container'),
      hud: document.getElementById('hud'),
      cockpitHud: document.getElementById('cockpit-hud'),
      cockpitReticle: document.getElementById('cockpit-reticle'),
      horizonIndicator: document.getElementById('horizon-indicator'),
      hudPitch: document.getElementById('hud-pitch'),
      hudRoll: document.getElementById('hud-roll'),
      damageVignette: document.getElementById('damage-vignette'),
      boostVignette: document.getElementById('boost-vignette'),
      reentryVignette: document.getElementById('reentry-vignette'),
      calloutContainer: document.getElementById('callout-container'),

      // Planetary Approach, VTOL & Surface UI
      planetApproach: document.getElementById('planet-approach-hud'),
      approachTag: document.getElementById('approach-tag'),
      approachName: document.getElementById('approach-name'),
      approachAlt: document.getElementById('approach-alt'),
      btnHudLand: document.getElementById('btn-hud-land'),
      vtolHud: document.getElementById('vtol-hud'),
      vtolPlanetName: document.getElementById('vtol-planet-name'),
      vtolAlt: document.getElementById('vtol-alt'),
      vtolVSpeed: document.getElementById('vtol-vspeed'),
      vtolGSpd: document.getElementById('vtol-gspd'),
      btnVtolAbort: document.getElementById('btn-vtol-abort'),
      surfacePanel: document.getElementById('surface-panel'),
      surfaceBiome: document.getElementById('surface-biome'),
      surfaceName: document.getElementById('surface-name'),
      surfaceStatus: document.getElementById('surface-status'),
      surfaceGrav: document.getElementById('surface-grav'),
      surfaceTemp: document.getElementById('surface-temp'),
      surfaceAtmo: document.getElementById('surface-atmo'),
      surfaceCount: document.getElementById('surface-count'),
      btnTakeoff: document.getElementById('btn-takeoff'),
      btnExitShip: document.getElementById('btn-exit-ship'),
      evaHud: document.getElementById('eva-hud'),
      evaPlanet: document.getElementById('eva-planet'),
      evaDist: document.getElementById('eva-dist'),
      evaSamples: document.getElementById('eva-samples'),
      evaStone: document.getElementById('eva-stone'),
      evaSuit: document.getElementById('eva-suit'),
      evaCross: document.getElementById('eva-cross'),
      evaTarget: document.getElementById('eva-target'),
      evaPrompt: document.getElementById('eva-prompt'),

      // Planetary Vehicles (Capsule & Rover)
      btnDeployCapsule: document.getElementById('btn-deploy-capsule'),
      btnDeployRover: document.getElementById('btn-deploy-rover'),
      vehicleHud: document.getElementById('vehicle-hud'),
      vehicleBadge: document.getElementById('vehicle-badge'),
      vehiclePlanet: document.getElementById('vehicle-planet'),
      vehicleDist: document.getElementById('vehicle-dist'),
      vehicleSpeed: document.getElementById('vehicle-speed'),
      vehicleThirdLabel: document.getElementById('vehicle-third-label'),
      vehicleThirdVal: document.getElementById('vehicle-third-val'),
      vehicleHintMove: document.getElementById('vehicle-hint-move'),
      vehicleHintVert: document.getElementById('vehicle-hint-vert'),
      btnVehicleReturn: document.getElementById('btn-vehicle-return'),

      // Multiplayer UI
      mpStatusPill: document.getElementById('mp-status-pill'),
      mpStatusText: document.getElementById('mp-status-text'),
      mpNameInput: document.getElementById('mp-name-input'),
      mpRoomInput: document.getElementById('mp-room-input'),
      btnMpJoin: document.getElementById('btn-mp-join'),
      mpMenuStatus: document.getElementById('mp-menu-status'),
      mpChatLog: document.getElementById('mp-chat-log'),
      mpChatInputRow: document.getElementById('mp-chat-input-row'),
      mpChatInput: document.getElementById('mp-chat-input'),
      mpRulesBadge: document.getElementById('mp-rules-badge'),
      shipCards: document.querySelectorAll('#ship-selector .ship-card'),
      btnToggleCreateServer: document.getElementById('btn-toggle-create-server'),
      btnToggleServerList: document.getElementById('btn-toggle-server-list'),
      createServerPanel: document.getElementById('create-server-panel'),
      serverListPanel: document.getElementById('server-list-panel'),
      csRoomName: document.getElementById('cs-room-name'),
      csDifficulty: document.getElementById('cs-difficulty'),
      csBots: document.getElementById('cs-bots'),
      csSpeed: document.getElementById('cs-speed'),
      csPvp: document.getElementById('cs-pvp'),
      csPublic: document.getElementById('cs-public'),
      btnCreateServerGo: document.getElementById('btn-create-server-go'),
      btnRefreshServers: document.getElementById('btn-refresh-servers'),
      serverListItems: document.getElementById('server-list-items'),

      // Locator Bar & Tactical Map
      playerLocator: document.getElementById('player-locator'),
      locatorMarkers: document.getElementById('locator-markers'),
      tacticalMap: document.getElementById('tactical-map'),
      tacticalMapCanvas: document.getElementById('tactical-map-canvas'),
      btnMapZoom: document.getElementById('btn-map-zoom'),
      btnMapToggle: document.getElementById('btn-map-toggle'),

      // HUD values
      score: document.getElementById('hud-score'),
      kills: document.getElementById('hud-kills'),
      multiplier: document.getElementById('hud-multiplier'),
      sector: document.getElementById('hud-sector'),
      best: document.getElementById('hud-best'),
      speed: document.getElementById('hud-speed'),
      distance: document.getElementById('hud-distance'),
      shieldText: document.getElementById('hud-shield-text'),
      shieldPips: document.querySelectorAll('#shield-pips .shield-pip'),
      weaponText: document.getElementById('hud-weapon-text'),
      weaponBar: document.getElementById('weapon-bar'),
      boostText: document.getElementById('hud-boost-text'),
      boostBar: document.getElementById('boost-bar'),

      // HUD buttons
      btnHudCamera: document.getElementById('btn-hud-camera'),
      hudCameraLabel: document.getElementById('hud-camera-label'),
      btnHudMouse: document.getElementById('btn-hud-mouse'),
      hudMouseLabel: document.getElementById('hud-mouse-label'),
      btnHudMobile: document.getElementById('btn-hud-mobile'),
      hudMobileLabel: document.getElementById('hud-mobile-label'),
      optMobileMode: document.getElementById('opt-mobile-mode'),
      mobileControls: document.getElementById('mobile-controls'),
      mobileStickZone: document.getElementById('mobile-stick-zone'),
      mobileStickKnob: document.getElementById('mobile-stick-knob'),
      mBtnRollL: document.getElementById('m-btn-roll-l'),
      mBtnRollR: document.getElementById('m-btn-roll-r'),
      mBtnCam: document.getElementById('m-btn-cam'),
      mBtnAction: document.getElementById('m-btn-action'),
      mBtnDown: document.getElementById('m-btn-down'),
      mBtnBoost: document.getElementById('m-btn-boost'),
      mBtnFire: document.getElementById('m-btn-fire'),
      btnHudMute: document.getElementById('btn-hud-mute'),
      hudMuteLabel: document.getElementById('hud-mute-label'),
      btnHudPause: document.getElementById('btn-hud-pause'),

      // Menu
      menuScreen: document.getElementById('menu-screen'),
      menuBest: document.getElementById('menu-best-score'),
      menuCamCards: document.querySelectorAll('#menu-screen .choice-card'),
      diffButtons: document.querySelectorAll('#difficulty-selector .seg-btn'),
      optInvertY: document.getElementById('opt-invert-y'),
      btnLaunch: document.getElementById('btn-launch'),

      // Pause
      pauseScreen: document.getElementById('pause-screen'),
      pauseCamBtns: document.querySelectorAll('#pause-camera-selector .seg-btn'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnPauseMenu: document.getElementById('btn-pause-menu'),

      // Game Over
      gameoverScreen: document.getElementById('gameover-screen'),
      newRecordBadge: document.getElementById('new-record-badge'),
      goScore: document.getElementById('go-score'),
      goKills: document.getElementById('go-kills'),
      goBest: document.getElementById('go-best'),
      goDistance: document.getElementById('go-distance'),
      goCamBtns: document.querySelectorAll('#go-camera-selector .seg-btn'),
      btnRetry: document.getElementById('btn-retry'),
      btnGoMenu: document.getElementById('btn-go-menu'),
    };
  }

  _initRenderer() {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.22,
      9000
    );
    this.camera.position.set(0, 2.5, 8);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.el.container.appendChild(this.renderer.domElement);
  }

  _initSystems() {
    this.textures = new TextureFactory(this.renderer);
    this.audio = new SpaceAudio();
    this.env = new SpaceEnvironment(this.scene, this.textures);
    this.planets = new PlanetManager(this.scene, this.textures);
    this.ship = new Spaceship(this.scene, this.textures, this.selectedShip);
    this.maxShields = this.ship.spec.shields;
    this.shields = this.maxShields;
    this.obstacles = new ObstacleManager(this.scene, this.textures);
    this.combat = new CombatManager(this.scene, this.textures);
    this.astronaut = new Astronaut(this.textures);
    this.astronaut.group.visible = false;
    this.scene.add(this.astronaut.group);

    this.capsule = new FlightCapsule(this.textures);
    this.capsule.group.visible = false;
    this.scene.add(this.capsule.group);

    this.rover = new PlanetaryRover(this.textures);
    this.rover.group.visible = false;
    this.scene.add(this.rover.group);

    this.mp = new MultiplayerManager(this.scene, this.textures, {
      onStatus: (label, count, room) => {
        const online = label === 'ONLINE';
        this.el.mpStatusPill.classList.toggle('offline', !online);
        this.el.mpStatusText.textContent = online ? `${room} · ${count}P` : label;
        this.el.mpMenuStatus.textContent = online ? `ONLINE (${count})` : label;
      },
      onChat: (name, text, colorHex) => {
        this._appendChatLine(name, text, colorHex);
      },
      onRemoteHit: (pos) => {
        if (this.roomRules && this.roomRules.pvp && this.state === 'playing') {
          this._handleHit(pos);
        }
      },
      onRules: (rules) => {
        this._applyRoomRules(rules);
      },
      onRooms: (rooms) => {
        this._renderServerList(rooms);
      },
    });
    this.el.mpNameInput.value = this.mp.myName;
    this.el.mpRoomInput.value = this.mp.room;
    this._syncShipSelectorUI();

    // Block-targeting wireframe + aim ray for mining / building
    const bs = this.planets.blockSize;
    this.footBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(bs * 1.04, bs * 1.04, bs * 1.04)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false })
    );
    this.footBox.renderOrder = 20;
    this.footBox.visible = false;
    this.scene.add(this.footBox);
    this._ray = new THREE.Raycaster();

    // Reusable realistic VFX assets (rock/metal shards, volumetric fireball sprites, shockwaves)
    this.shardGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.shockwaveGeo = new THREE.RingGeometry(0.65, 1.0, 32);
    this.fireGlowTex = this.textures.getSoftGlowTexture(
      'rgba(255,248,220,1)',
      'rgba(251,146,60,0.65)',
      'rgba(0,0,0,0)'
    );
    this.smokeGlowTex = this.textures.getSoftGlowTexture(
      'rgba(100,116,139,0.55)',
      'rgba(51,65,85,0.25)',
      'rgba(0,0,0,0)'
    );
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      const inInput = document.activeElement && document.activeElement.tagName === 'INPUT';
      if (inInput) {
        if (code === 'Enter' && document.activeElement === this.el.mpChatInput) {
          const text = this.el.mpChatInput.value.trim();
          if (text && this.mp) this.mp.sendChat(text);
          this.el.mpChatInput.value = '';
          this.el.mpChatInputRow.classList.add('hidden');
          this.el.mpChatInput.blur();
        } else if (code === 'Escape' && document.activeElement === this.el.mpChatInput) {
          this.el.mpChatInputRow.classList.add('hidden');
          this.el.mpChatInput.blur();
        }
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (!this.keys[code]) {
        // Open in-game chat box with T
        if (code === 'KeyT' && this.state !== 'menu' && this.state !== 'gameover') {
          e.preventDefault();
          this.el.mpChatInputRow.classList.remove('hidden');
          this.el.mpChatInput.focus();
          return;
        }
        // One-shot shortcuts
        if (code === 'KeyV' || code === 'KeyC') {
          this.toggleCameraMode();
        } else if (code === 'KeyP' || code === 'Escape') {
          if (this.state === 'playing') this.pauseGame();
          else if (this.state === 'paused') this.resumeGame();
        } else if (code === 'KeyM' && this.state === 'playing') {
          this.toggleMouseSteer();
        } else if (code === 'KeyN') {
          this.toggleMute();
        } else if (code === 'Tab' && this.state !== 'menu' && this.state !== 'gameover') {
          e.preventDefault();
          this.cycleMapRange();
        } else if (code === 'KeyE' && (this.state === 'landed' || this.state === 'onfoot' || this.state === 'capsule' || this.state === 'rover')) {
          if (this.state === 'landed') this._exitShip();
          else if (this.state === 'onfoot') this._enterShip();
          else this._returnFromVehicle();
        } else if (code === 'KeyB' && this.state === 'landed') {
          this._deployCapsule();
        } else if (code === 'KeyG' && this.state === 'landed') {
          this._deployRover();
        } else if (code === 'KeyL') {
          if (this.state === 'playing') {
            this._tryInitiateVtolLanding();
          } else if (this.state === 'vtol') {
            this._abortVtolToFlight();
          } else if (this.state === 'landed') {
            this._beginPoweredTakeoff();
          } else if (this.state === 'onfoot' || this.state === 'capsule' || this.state === 'rover') {
            this.showCallout('RETURN TO YOUR SHIP FIRST [E]', 'amber');
          }
        } else if (code === 'Space' && this.state === 'landed') {
          this._beginPoweredTakeoff();
        } else if (code === 'Enter') {
          if (this.state === 'menu' || this.state === 'gameover') {
            this.startGame();
          } else if (this.state === 'paused') {
            this.resumeGame();
          }
        }
      }

      this.keys[code] = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    // Mouse steering tracking
    window.addEventListener('mousemove', (e) => {
      this.mouseNorm.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNorm.y = -((e.clientY / window.innerHeight) * 2 - 1);

      // Mouse-look while on foot (pointer lock)
      if (this.state === 'onfoot' && document.pointerLockElement === this.renderer.domElement) {
        this.footHeading.applyAxisAngle(this.footNormal, -e.movementX * 0.0025);
        this.footPitch = THREE.MathUtils.clamp(this.footPitch - e.movementY * 0.0025, -1.25, 1.25);
      }
    });

    // Touch drag & mouse click firing on canvas
    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0 && this.state === 'playing') {
        this.mouseFiring = true;
      }
      if (this.state === 'onfoot') {
        if (e.button === 0) this.footMineHeld = true;
        if (e.button === 2) this.footPlaceHeld = true;
      }
      if (this.state === 'onfoot' && document.pointerLockElement !== canvas) {
        try {
          const p = canvas.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch (err) {
          /* pointer lock unavailable — keyboard look still works */
        }
      }
    });
    window.addEventListener('mouseup', () => {
      this.mouseFiring = false;
      this.footMineHeld = false;
      this.footPlaceHeld = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => {
      this.mouseFiring = false;
      this.keys = {};
    });
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length > 0) {
        this.touchDragging = true;
        this.touchLast.x = e.touches[0].clientX;
        this.touchLast.y = e.touches[0].clientY;
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', (e) => {
      if (!this.touchDragging || e.touches.length === 0) return;
      const dx = (e.touches[0].clientX - this.touchLast.x) / 38;
      const dy = -(e.touches[0].clientY - this.touchLast.y) / 38;
      this.touchInput.x = THREE.MathUtils.clamp(dx, -1, 1);
      this.touchInput.y = THREE.MathUtils.clamp(dy, -1, 1);
      this.touchLast.x = e.touches[0].clientX;
      this.touchLast.y = e.touches[0].clientY;
    }, { passive: true });

    canvas.addEventListener('touchend', () => {
      this.touchDragging = false;
      this.touchInput.x = 0;
      this.touchInput.y = 0;
    });

    // Menu camera cards
    this.el.menuCamCards.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setCameraMode(btn.dataset.camera, false);
      });
    });

    // Pause & Game Over camera selectors
    this.el.pauseCamBtns.forEach((btn) => {
      btn.addEventListener('click', () => this.setCameraMode(btn.dataset.camera, false));
    });
    this.el.goCamBtns.forEach((btn) => {
      btn.addEventListener('click', () => this.setCameraMode(btn.dataset.camera, false));
    });

    // Difficulty selector
    this.el.diffButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.difficulty = btn.dataset.diff;
        this.el.diffButtons.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Invert Y toggle
    this.el.optInvertY.addEventListener('change', (e) => {
      this.invertY = e.target.checked;
    });

    // Main UI Buttons
    this.el.btnLaunch.addEventListener('click', () => this.startGame());
    this.el.btnResume.addEventListener('click', () => this.resumeGame());
    this.el.btnPauseRestart.addEventListener('click', () => this.startGame());
    this.el.btnPauseMenu.addEventListener('click', () => this.returnToMenu());
    this.el.btnRetry.addEventListener('click', () => this.startGame());
    this.el.btnGoMenu.addEventListener('click', () => this.returnToMenu());

    // HUD Quick Buttons
    this.el.btnHudCamera.addEventListener('click', () => {
      this.toggleCameraMode();
      this.el.btnHudCamera.blur();
    });
    this.el.btnHudMouse.addEventListener('click', () => {
      this.toggleMouseSteer();
      this.el.btnHudMouse.blur();
    });
    this.el.btnHudMute.addEventListener('click', () => {
      this.toggleMute();
      this.el.btnHudMute.blur();
    });
    this.el.btnHudPause.addEventListener('click', () => {
      this.pauseGame();
      this.el.btnHudPause.blur();
    });
    this.el.btnHudLand.addEventListener('click', () => {
      this._tryInitiateVtolLanding();
      this.el.btnHudLand.blur();
    });
    this.el.btnVtolAbort.addEventListener('click', () => {
      this._abortVtolToFlight();
      this.el.btnVtolAbort.blur();
    });
    this.el.btnTakeoff.addEventListener('click', () => {
      this._beginPoweredTakeoff();
      this.el.btnTakeoff.blur();
    });
    this.el.btnExitShip.addEventListener('click', () => {
      this._exitShip();
      this.el.btnExitShip.blur();
    });
    this.el.btnDeployCapsule.addEventListener('click', () => {
      this._deployCapsule();
      this.el.btnDeployCapsule.blur();
    });
    this.el.btnDeployRover.addEventListener('click', () => {
      this._deployRover();
      this.el.btnDeployRover.blur();
    });
    this.el.btnVehicleReturn.addEventListener('click', () => {
      this._returnFromVehicle();
      this.el.btnVehicleReturn.blur();
    });
    this.el.btnMpJoin.addEventListener('click', () => {
      if (this.mp) {
        this.mp.setProfile(this.el.mpNameInput.value, this.el.mpRoomInput.value, this.selectedShip);
      }
    });
    this.el.shipCards.forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.dataset.ship;
        if (!SHIP_CLASSES[id]) return;
        this.selectedShip = id;
        localStorage.setItem('spaceshipz_ship', id);
        const spec = this.ship.setShipClass(id);
        this.maxShields = spec.shields;
        this.shields = spec.shields;
        this._syncShipSelectorUI();
        if (this.mp) {
          this.mp.shipClass = id;
          this.mp.sendImmediate(this._buildMpLocalState());
        }
      });
    });
    if (this.el.btnToggleCreateServer) {
      this.el.btnToggleCreateServer.addEventListener('click', () => {
        const hidden = this.el.createServerPanel.classList.toggle('hidden');
        if (!hidden && this.el.serverListPanel) this.el.serverListPanel.classList.add('hidden');
      });
    }
    if (this.el.btnToggleServerList) {
      this.el.btnToggleServerList.addEventListener('click', () => {
        const hidden = this.el.serverListPanel.classList.toggle('hidden');
        if (!hidden) {
          if (this.el.createServerPanel) this.el.createServerPanel.classList.add('hidden');
          if (this.mp) this.mp.requestRooms();
        }
      });
    }
    if (this.el.btnRefreshServers) {
      this.el.btnRefreshServers.addEventListener('click', () => {
        if (this.mp) this.mp.requestRooms();
      });
    }
    if (this.el.btnCreateServerGo) {
      this.el.btnCreateServerGo.addEventListener('click', () => {
        const rawCode = (this.el.csRoomName.value || '').trim().toUpperCase().slice(0, 16);
        const code = rawCode || `ROOM-${Math.floor(100 + Math.random() * 899)}`;
        const rules = {
          difficulty: this.el.csDifficulty.value || 'standard',
          bots: Math.max(0, Math.min(6, parseInt(this.el.csBots.value, 10) || 0)),
          speedMult: parseFloat(this.el.csSpeed.value) || 1.0,
          pvp: !!this.el.csPvp.checked,
          public: !!this.el.csPublic.checked,
        };
        this.el.mpRoomInput.value = code;
        this.el.csRoomName.value = code;
        this._applyRoomRules(rules);
        if (this.mp) {
          this.mp.setProfile(this.el.mpNameInput.value, code, this.selectedShip, rules);
        }
        this.el.createServerPanel.classList.add('hidden');
      });
    }
    if (this.el.btnMapZoom) {
      this.el.btnMapZoom.addEventListener('click', () => {
        this.cycleMapRange();
        this.el.btnMapZoom.blur();
      });
    }
    if (this.el.btnMapToggle) {
      this.el.btnMapToggle.addEventListener('click', () => {
        this.mapCollapsed = !this.mapCollapsed;
        this.el.tacticalMap.classList.toggle('collapsed', this.mapCollapsed);
        this.el.btnMapToggle.textContent = this.mapCollapsed ? '+' : '−';
        this.el.btnMapToggle.blur();
      });
    }

    // Mobile Mode toggle (Start screen + HUD pill)
    this.el.optMobileMode.checked = this.mobileMode;
    this.el.optMobileMode.addEventListener('change', (e) => {
      this.setMobileMode(e.target.checked);
    });
    this.el.btnHudMobile.addEventListener('click', () => {
      this.setMobileMode(!this.mobileMode);
      this.el.btnHudMobile.blur();
    });

    this._bindMobileControls();
  }

  setMobileMode(enabled) {
    this.mobileMode = !!enabled;
    localStorage.setItem('spaceshipz_mobile', this.mobileMode ? '1' : '0');
    this.el.optMobileMode.checked = this.mobileMode;
    if (!this.mobileMode) {
      this.mobileStick.active = false;
      this.mobileStick.x = 0;
      this.mobileStick.y = 0;
      this.el.mobileStickKnob.style.transform = 'translate(0px, 0px)';
    }
    document.body.classList.toggle('mobile-mode', this.mobileMode);
    this._syncUI();
  }

  _bindMobileControls() {
    const zone = this.el.mobileStickZone;
    const knob = this.el.mobileStickKnob;
    const maxDist = 42;

    const updateStick = (clientX, clientY) => {
      const rect = zone.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist) {
        dx = (dx / dist) * maxDist;
        dy = (dy / dist) * maxDist;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.mobileStick.x = dx / maxDist;
      this.mobileStick.y = -dy / maxDist;
      // Map joystick into WASD for VTOL / EVA / Capsule / Rover seamlessly
      this.keys['KeyA'] = this.mobileStick.x < -0.3;
      this.keys['KeyD'] = this.mobileStick.x > 0.3;
      this.keys['KeyW'] = this.mobileStick.y > 0.3;
      this.keys['KeyS'] = this.mobileStick.y < -0.3;
    };

    const releaseStick = () => {
      this.mobileStick.active = false;
      this.mobileStick.id = null;
      this.mobileStick.x = 0;
      this.mobileStick.y = 0;
      knob.style.transform = 'translate(0px, 0px)';
      this.keys['KeyA'] = false;
      this.keys['KeyD'] = false;
      this.keys['KeyW'] = false;
      this.keys['KeyS'] = false;
    };

    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.mobileStick.active = true;
      this.mobileStick.id = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch (err) {}
      updateStick(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (!this.mobileStick.active || e.pointerId !== this.mobileStick.id) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });
    zone.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.mobileStick.id) releaseStick();
    });
    zone.addEventListener('pointercancel', (e) => {
      if (e.pointerId === this.mobileStick.id) releaseStick();
    });

    const bindHold = (btn, onDown, onUp) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.add('pressed');
        try { btn.setPointerCapture(e.pointerId); } catch (err) {}
        onDown();
      });
      const end = (e) => {
        e.preventDefault();
        btn.classList.remove('pressed');
        onUp();
      };
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointercancel', end);
      btn.addEventListener('pointerleave', end);
    };

    bindHold(this.el.mBtnFire, () => {
      this.keys['KeyF'] = true;
      if (this.state === 'onfoot') this.footMineHeld = true;
    }, () => {
      this.keys['KeyF'] = false;
      this.footMineHeld = false;
    });

    bindHold(this.el.mBtnBoost, () => {
      this.keys['Space'] = true;
      this.keys['ShiftLeft'] = true;
    }, () => {
      this.keys['Space'] = false;
      this.keys['ShiftLeft'] = false;
    });

    bindHold(this.el.mBtnDown, () => {
      if (this.state === 'onfoot') this.footPlaceHeld = true;
      else this.keys['KeyZ'] = true;
    }, () => {
      this.footPlaceHeld = false;
      this.keys['KeyZ'] = false;
    });

    bindHold(this.el.mBtnRollL, () => { this.keys['KeyQ'] = true; }, () => { this.keys['KeyQ'] = false; });
    bindHold(this.el.mBtnRollR, () => { this.keys['KeyE'] = true; }, () => { this.keys['KeyE'] = false; });

    this.el.mBtnCam.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.toggleCameraMode();
    });

    this.el.mBtnAction.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.state === 'playing') this._tryInitiateVtolLanding();
      else if (this.state === 'vtol') this._abortVtolToFlight();
      else if (this.state === 'landed') this._exitShip();
      else if (this.state === 'onfoot') this._enterShip();
      else if (this.state === 'capsule' || this.state === 'rover') this._returnFromVehicle();
    });
  }

  _appendChatLine(name, text, colorHex = 0x38bdf8) {
    const line = document.createElement('div');
    line.className = 'mp-chat-line';
    const col = '#' + (typeof colorHex === 'number' ? colorHex : 0x38bdf8).toString(16).padStart(6, '0');
    const tag = document.createElement('strong');
    tag.style.color = col;
    tag.textContent = `${name}: `;
    line.appendChild(tag);
    line.appendChild(document.createTextNode(text));
    this.el.mpChatLog.appendChild(line);
    while (this.el.mpChatLog.children.length > 6) {
      this.el.mpChatLog.removeChild(this.el.mpChatLog.firstChild);
    }
  }

  _buildMpLocalState() {
    let posObj = this.ship.root.position;
    let quatObj = this.ship.root.quaternion;
    let velObj = this.ship.worldVelocity;
    if (this.state === 'onfoot') {
      posObj = this.footPos;
      quatObj = this.astronaut.group.quaternion;
      velObj = new THREE.Vector3();
    } else if (this.state === 'capsule' || this.state === 'rover') {
      posObj = this.vehPos;
      quatObj = this.state === 'capsule' ? this.capsule.group.quaternion : this.rover.group.quaternion;
      velObj = this.vehVel;
    }
    const broken = Object.entries(this.ship.parts)
      .filter(([k, p]) => k !== 'hull' && p.broken)
      .map(([k]) => k);
    return {
      type: 'state',
      p: [Number(posObj.x.toFixed(2)), Number(posObj.y.toFixed(2)), Number(posObj.z.toFixed(2))],
      q: [Number(quatObj.x.toFixed(4)), Number(quatObj.y.toFixed(4)), Number(quatObj.z.toFixed(4)), Number(quatObj.w.toFixed(4))],
      v: [Number(velObj.x.toFixed(1)), Number(velObj.y.toFixed(1)), Number(velObj.z.toFixed(1))],
      m: this.state,
      b: !!this.boosting,
      bp: broken,
      sc: this.selectedShip,
      allowPvp: !!(this.roomRules && this.roomRules.pvp) && this.state === 'playing',
    };
  }

  _syncShipSelectorUI() {
    if (!this.el.shipCards) return;
    this.el.shipCards.forEach((card) => {
      card.classList.toggle('selected', card.dataset.ship === this.selectedShip);
    });
  }

  _applyRoomRules(rules) {
    if (!rules || typeof rules !== 'object') return;
    this.roomRules = { ...this.roomRules, ...rules };
    if (rules.difficulty && ['peaceful', 'standard', 'ace'].includes(rules.difficulty)) {
      this.difficulty = rules.difficulty;
      this.el.diffButtons.forEach((b) => {
        b.classList.toggle('active', b.dataset.diff === this.difficulty);
      });
    }
    if (this.el.mpRulesBadge) {
      const diffShort = this.roomRules.difficulty === 'peaceful' ? 'PEACE' : this.roomRules.difficulty === 'ace' ? 'ACE' : 'STD';
      const pvpStr = this.roomRules.pvp ? ' · PVP' : '';
      this.el.mpRulesBadge.textContent = `${diffShort} · ${this.roomRules.bots} BOTS · ${this.roomRules.speedMult}×${pvpStr}`;
    }
    if (this.state === 'playing') {
      const spec = this.ship.spec || SHIP_CLASSES.interceptor;
      this.baseSpeed = (this.difficulty === 'ace' ? 84 : 68) * spec.speedMult * (this.roomRules.speedMult || 1.0);
    }
  }

  _renderServerList(rooms) {
    const container = this.el.serverListItems;
    if (!container) return;
    container.innerHTML = '';
    if (!Array.isArray(rooms) || rooms.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'server-empty';
      empty.textContent = 'No public rooms yet — create your own!';
      container.appendChild(empty);
      return;
    }
    for (const r of rooms) {
      const row = document.createElement('div');
      row.className = 'server-row';
      const rules = r.rules || {};
      const title = document.createElement('strong');
      title.textContent = r.room;
      const meta = document.createElement('span');
      meta.className = 'server-row-meta';
      const d = (rules.difficulty || 'standard').toUpperCase();
      meta.textContent = `${r.humans}P + ${r.bots}B · ${d}${rules.pvp ? ' · PVP' : ''} · ${rules.speedMult || 1}×`;
      const joinBtn = document.createElement('button');
      joinBtn.type = 'button';
      joinBtn.className = 'map-btn';
      joinBtn.textContent = 'JOIN';
      joinBtn.addEventListener('click', () => {
        this.el.mpRoomInput.value = r.room;
        if (this.mp) this.mp.setProfile(this.el.mpNameInput.value, r.room, this.selectedShip);
        this.el.serverListPanel.classList.add('hidden');
      });
      row.appendChild(title);
      row.appendChild(meta);
      row.appendChild(joinBtn);
      container.appendChild(row);
    }
  }

  setCameraMode(mode, showCallout = true) {
    if (mode !== 'first' && mode !== 'third') return;
    const changed = this.cameraMode !== mode;
    this.cameraMode = mode;
    localStorage.setItem('spaceshipz_camera', mode);
    this._syncUI();

    if (changed) {
      this.audio.playCameraSwitch(mode === 'first');
      if (showCallout && this.state === 'playing') {
        this.showCallout(
          mode === 'first' ? 'VIEW · FIRST-PERSON COCKPIT' : 'VIEW · THIRD-PERSON CHASE',
          mode === 'first' ? 'amber' : ''
        );
      }
    }
  }

  toggleCameraMode() {
    this.setCameraMode(this.cameraMode === 'first' ? 'third' : 'first', true);
  }

  toggleMouseSteer() {
    this.mouseSteer = !this.mouseSteer;
    this._syncUI();
    this.showCallout(this.mouseSteer ? 'MOUSE STEERING ENABLED' : 'KEYBOARD STEERING ONLY');
  }

  toggleMute() {
    this.audio.init();
    const muted = this.audio.toggleMute();
    this.el.hudMuteLabel.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
  }

  _syncUI() {
    const isFirst = this.cameraMode === 'first';

    this.el.menuCamCards.forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.camera === this.cameraMode);
    });
    this.el.pauseCamBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.camera === this.cameraMode);
    });
    this.el.goCamBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.camera === this.cameraMode);
    });

    this.el.hudCameraLabel.textContent = isFirst ? '1ST PERSON' : '3RD PERSON';
    this.el.btnHudCamera.classList.toggle('is-first-person', isFirst);

    this.el.hudMouseLabel.textContent = this.mouseSteer ? 'MOUSE: ON' : 'MOUSE: OFF';
    this.el.btnHudMouse.classList.toggle('active-toggle', this.mouseSteer);

    if (this.el.hudMobileLabel) {
      this.el.hudMobileLabel.textContent = this.mobileMode ? 'MOBILE: ON' : 'MOBILE: OFF';
      this.el.btnHudMobile.classList.toggle('active-toggle', this.mobileMode);
    }
    document.body.classList.toggle('mobile-mode', this.mobileMode);
    if (this.el.mobileControls) {
      const showMobile =
        this.mobileMode &&
        (this.state === 'playing' ||
          this.state === 'vtol' ||
          this.state === 'onfoot' ||
          this.state === 'capsule' ||
          this.state === 'rover');
      this.el.mobileControls.classList.toggle('hidden', !showMobile);
    }

    this.el.menuBest.textContent = this.bestScore.toLocaleString();
    this.el.best.textContent = this.bestScore.toLocaleString();

    const showCockpitOverlay =
      isFirst &&
      (this.state === 'playing' ||
        this.state === 'vtol' ||
        this.state === 'landed' ||
        this.state === 'takeoff');
    this.el.cockpitHud.classList.toggle('hidden', !showCockpitOverlay);
  }

  showCallout(text, variant = '') {
    const div = document.createElement('div');
    div.className = 'callout-msg' + (variant ? ' ' + variant : '');
    div.textContent = text;
    this.el.calloutContainer.appendChild(div);
    setTimeout(() => {
      if (div.parentNode) div.parentNode.removeChild(div);
    }, 1300);
  }

  _spawnBurst(pos, colorHex, count, speedScale = 14, isExplosion = false) {
    // Spinning debris shards
    const shardCount = isExplosion ? Math.max(8, Math.floor(count * 0.65)) : count;
    for (let i = 0; i < shardCount; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.85,
        roughness: 0.4,
        metalness: 0.6,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      mesh.position.copy(pos);
      mesh.scale.set(
        0.5 + Math.random() * 1.4,
        0.4 + Math.random() * 1.1,
        0.6 + Math.random() * 1.6
      );

      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2
      )
        .normalize()
        .multiplyScalar(speedScale * (0.35 + Math.random() * 0.95));

      this.scene.add(mesh);
      const maxLife = 0.45 + Math.random() * 0.5;
      this.particles.push({
        kind: 'shard',
        mesh,
        mat,
        vel,
        life: maxLife,
        maxLife,
      });
    }

    // Volumetric soft fireballs, shockwave ring & dynamic explosion point light
    if (isExplosion) {
      const puffCount = Math.min(10, Math.max(4, Math.floor(count * 0.35)));
      for (let i = 0; i < puffCount; i++) {
        const isSmoke = i >= puffCount * 0.65;
        const mat = new THREE.SpriteMaterial({
          map: isSmoke ? this.smokeGlowTex : this.fireGlowTex,
          color: isSmoke ? 0x64748b : colorHex,
          transparent: true,
          opacity: isSmoke ? 0.65 : 0.95,
          blending: isSmoke ? THREE.NormalBlending : THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.position.copy(pos);
        const startScale = isSmoke ? 1.8 : 2.2 + Math.random() * 1.6;
        sprite.scale.set(startScale, startScale, 1);

        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 2
        )
          .normalize()
          .multiplyScalar(speedScale * 0.32 * Math.random());

        this.scene.add(sprite);
        const maxLife = isSmoke ? 0.9 : 0.55 + Math.random() * 0.25;
        this.particles.push({
          kind: 'puff',
          mesh: sprite,
          mat,
          vel,
          growRate: isSmoke ? 5.5 : 8.5,
          life: maxLife,
          maxLife,
        });
      }

      // Expanding glowing shockwave ring
      const swMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sw = new THREE.Mesh(this.shockwaveGeo, swMat);
      sw.position.copy(pos);
      sw.lookAt(this.camera.position);
      this.scene.add(sw);
      this.shockwaves.push({ mesh: sw, mat: swMat, life: 0.42, maxLife: 0.42, maxScale: 9.5 });

      // Brief dynamic explosion flash illuminating nearby asteroids & ship hull
      if (this.flashLights.length < 3) {
        const light = new THREE.PointLight(colorHex, 6.5, 42);
        light.position.copy(pos);
        this.scene.add(light);
        this.flashLights.push({ light, life: 0.32, maxLife: 0.32, peak: 6.5 });
      }
    }
  }

  _spawnDamageSmoke(pos) {
    if (this.particles.length > 140) return;
    const mat = new THREE.SpriteMaterial({
      map: Math.random() < 0.4 ? this.fireGlowTex : this.smokeGlowTex,
      color: Math.random() < 0.4 ? 0xf97316 : 0x64748b,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      pos.x + (Math.random() - 0.5) * 0.8,
      pos.y + (Math.random() - 0.5) * 0.6,
      pos.z
    );
    sprite.scale.set(1.1, 1.1, 1);
    this.scene.add(sprite);
    this.particles.push({
      kind: 'puff',
      mesh: sprite,
      mat,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 4
      ),
      growRate: 3.4,
      life: 0.45,
      maxLife: 0.45,
    });
  }

  startGame() {
    this._resetFootState();
    this.audio.init();
    this.state = 'playing';

    this.score = 0;
    this.distance = 0;
    this.kills = 0;
    this.multiplier = 1.0;
    this.multiplierTimer = 0;
    this.nearMisses = 0;
    const spec = this.ship.setShipClass(this.selectedShip);
    this.maxShields = spec.shields;
    this.shields = this.difficulty === 'ace' ? Math.max(1, spec.shields - 1) : spec.shields;
    this.boostEnergy = spec.boostCap || 100;
    this.boosting = false;
    this.weaponEnergy = 100;
    this.weaponOverheated = false;
    this.fireCooldown = 0;
    this.mouseFiring = false;
    this.baseSpeed = (this.difficulty === 'ace' ? 84 : 68) * spec.speedMult * ((this.roomRules && this.roomRules.speedMult) || 1.0);
    this.currentSpeed = this.baseSpeed;
    this.sectorIndex = 0;
    this.shakeIntensity = 0;
    this.cameraBlend = this.cameraMode === 'first' ? 1 : 0;

    this.ship.reset();
    this.ship.setLandingGearDeployed(false);
    this.ship.setVtolJetsActive(false);
    this.ship.setThrustersIdle(false);
    this.ship.setFirstPersonVisibility(this.cameraMode === 'first');
    this.ship.parts.hull.hp = this.shields;
    this._clearDetachedPieces();
    this.obstacles.clear();
    this.combat.clear();
    this.planets.reset();
    this.planets.update(0, this.ship.root.position);
    this.activePlanet = null;
    this.planetsVisited = 0;
    this.vtolVel.set(0, 0, 0);
    this.vtolVertSpeed = 0;
    this.inAtmosphere = false;
    this.atmoPlanetId = null;
    this.clearedAtmoCalloutDone = false;
    this.reentryIntensity = 0;
    this.el.reentryVignette.style.opacity = '0';

    // Seed open-space asteroid field & ring gate immediately ahead
    this.obstacles.seedInitialField(
      this.ship.root.position,
      this.ship.getForward(),
      this.ship.getRight(),
      this.ship.getUp(),
      this.ship.root.quaternion
    );

    // Snap chase camera cleanly behind ship on launch
    this.chaseCamPos.set(0, 2.4, 7.8);
    this.chaseCamQuat.identity();

    this.el.menuScreen.classList.add('hidden');
    this.el.pauseScreen.classList.add('hidden');
    this.el.gameoverScreen.classList.add('hidden');
    this.el.surfacePanel.classList.add('hidden');
    this.el.vtolHud.classList.add('hidden');
    this.el.planetApproach.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.el.calloutContainer.innerHTML = '';

    this._syncUI();
    this._updateHUD();
    this.showCallout(
      this.difficulty === 'peaceful'
        ? 'PEACEFUL MODE · NO ENEMIES'
        : 'OPEN SPACE · AETHER PRIME AHEAD',
      this.difficulty === 'peaceful' ? 'emerald' : ''
    );
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.audio.updateEngine(false, 0, false);
    this.audio.updateAtmosphere(false, 0, 0);
    this.el.pauseScreen.classList.remove('hidden');
    this._syncUI();
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.el.pauseScreen.classList.add('hidden');
    this._syncUI();
  }

  returnToMenu() {
    this._resetFootState();
    this.state = 'menu';
    this.mouseFiring = false;
    this.activePlanet = null;
    this.inAtmosphere = false;
    this.atmoPlanetId = null;
    this.reentryIntensity = 0;
    this.el.reentryVignette.style.opacity = '0';
    this.planets.setLockedPlanet(null);
    this.audio.updateEngine(false, 0, false);
    this.audio.updateAtmosphere(false, 0, 0);
    this.obstacles.clear();
    this.combat.clear();
    this.ship.reset();
    this.ship.setLandingGearDeployed(false);
    this.ship.setVtolJetsActive(false);
    this.ship.setThrustersIdle(false);
    this._clearDetachedPieces();
    this.chaseCamPos.set(0, 2.4, 7.8);
    this.chaseCamQuat.identity();
    this.el.hud.classList.add('hidden');
    this.el.surfacePanel.classList.add('hidden');
    this.el.vtolHud.classList.add('hidden');
    this.el.planetApproach.classList.add('hidden');
    this.el.pauseScreen.classList.add('hidden');
    this.el.gameoverScreen.classList.add('hidden');
    this.el.cockpitHud.classList.add('hidden');
    this.el.menuScreen.classList.remove('hidden');
    this.el.boostVignette.classList.remove('active');
    this.el.damageVignette.classList.remove('active');
    this._syncUI();
  }

  _clearDetachedPieces() {
    for (const d of this.detachedPieces) {
      this.scene.remove(d.mesh);
    }
    this.detachedPieces = [];
  }

  _spawnDetachedPiece(info, extraVel = null) {
    if (!info || !info.clone) return;
    const mesh = info.clone;
    mesh.position.copy(info.worldPos);
    mesh.quaternion.copy(info.worldQuat);
    this.scene.add(mesh);

    const outDir = new THREE.Vector3();
    if (info.partKey === 'leftWing' || info.partKey === 'leftFin') outDir.copy(this.ship.getRight()).multiplyScalar(-1);
    else if (info.partKey === 'rightWing' || info.partKey === 'rightFin') outDir.copy(this.ship.getRight());
    else if (info.partKey === 'nose') outDir.copy(this.ship.getForward());
    else outDir.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();

    const vel = this.ship.worldVelocity
      .clone()
      .multiplyScalar(0.55)
      .addScaledVector(outDir, 10 + Math.random() * 8)
      .addScaledVector(this.ship.getUp(), 3 + Math.random() * 5);
    if (extraVel) vel.add(extraVel);

    const angVel = new THREE.Vector3(
      (Math.random() - 0.5) * 4.2,
      (Math.random() - 0.5) * 4.2,
      (Math.random() - 0.5) * 5.2
    );

    this.detachedPieces.push({
      mesh,
      vel,
      angVel,
      life: 6.5,
      smokeTimer: 0,
    });
  }

  _triggerShipBreakup(hitPos) {
    // Ship actually broke apart -> only now does the player die!
    this.shields = 0;
    this.state = 'dying';
    this.deathTimer = 1.15;
    this.audio.playExplosion();
    this.audio.updateEngine(false, 0, false);
    this.audio.updateAtmosphere(false, 0, 0);

    // Detach every remaining intact piece so the entire ship visibly shatters!
    const rest = this.ship.detachAllRemainingParts();
    for (const piece of rest) {
      const kick = new THREE.Vector3(
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 18
      );
      this._spawnDetachedPiece(piece, kick);
    }

    this.ship.exteriorGroup.visible = false;
    this.ship.cockpitGroup.visible = false;
    this.el.cockpitHud.classList.add('hidden');

    this._spawnBurst(hitPos || this.ship.root.position, 0xf97316, 34, 26, true);
    this._spawnBurst(hitPos || this.ship.root.position, 0xfbbf24, 24, 20, true);
    this._spawnBurst(hitPos || this.ship.root.position, 0x38bdf8, 16, 15, false);
    this.showCallout('SHIP BROKEN APART · HULL DESTROYED!', 'danger');
  }

  _handleHit(hitPos) {
    if (this.ship.invulnTimer > 0 || this.state !== 'playing') return;

    this.multiplier = 1.0;
    this.multiplierTimer = 0;
    this.shakeIntensity = 0.85;

    // Flash damage vignette
    this.el.damageVignette.classList.add('active');
    setTimeout(() => this.el.damageVignette.classList.remove('active'), 260);

    // Localized structural damage: break the exact part that got hit!
    const partKey = this.ship.getHitPart(hitPos);
    const result = this.ship.damagePart(partKey, 1);

    // Sync HUD shield/hull pips with core hull integrity
    this.shields = this.ship.parts.hull.hp;

    if (result.detached) {
      this._spawnDetachedPiece(result);
      this._spawnBurst(result.worldPos, 0xf97316, 18, 15, true);
      this.audio.playShieldHit();
      this.ship.invulnTimer = 1.15;
      this.showCallout(`${result.label} BROKEN OFF!`, 'amber');
    } else if (result.hullBroken) {
      this._triggerShipBreakup(hitPos);
    } else {
      this.ship.invulnTimer = 1.15;
      this.ship.triggerShieldFlash(0xf43f5e, 0.55);
      this.audio.playShieldHit();
      this._spawnBurst(hitPos, 0xf43f5e, 18, 14);
      this.showCallout(
        this.shields === 1
          ? `CRITICAL · ${result.label} DAMAGED!`
          : `${result.label} DAMAGED!`,
        'danger'
      );
    }
    this._updateHUD();
  }

  _handleTerrainCrash(planet, normal, grd) {
    const shipPos = this.ship.root.position;
    const shipVel = this.ship.worldVelocity;
    const impactSpeed = Math.max(0, -shipVel.dot(normal));
    const isLava = planet.biome === 'volcanic';
    const isLiquid =
      planet.seaRadius > 0 &&
      this.planets.groundRadiusAt(planet, shipPos, true, true) < planet.seaRadius - 0.1;

    // Push hull just outside the terrain surface along the true normal
    shipPos.copy(planet.pos).addScaledVector(normal, grd + 1.9);

    const fxColor = isLiquid ? (isLava ? 0xff6a14 : planet.atmoColor) : 0xa8a29e;
    const hitPos = shipPos.clone().addScaledVector(normal, -1.1);

    if (this.ship.invulnTimer > 0) {
      // Glancing follow-up bounce during invuln window (no auto-leveling)
      const reflect = shipVel.clone().addScaledVector(normal, 2 * impactSpeed * 0.65);
      if (reflect.lengthSq() > 1) {
        const dir = reflect.normalize();
        const rq = new THREE.Quaternion().setFromUnitVectors(this.ship.getForward(), dir);
        this.ship.root.quaternion.premultiply(rq).normalize();
      }
      this.currentSpeed = Math.max(24, this.currentSpeed * 0.72);
      return;
    }

    const hardHit = impactSpeed >= 26;
    this.multiplier = 1.0;
    this.multiplierTimer = 0;
    this.shakeIntensity = hardHit ? 1.15 : 0.72;

    this.el.damageVignette.classList.add('active');
    setTimeout(() => this.el.damageVignette.classList.remove('active'), 280);

    // Physical bounce deflection + realistic uncontrolled tumble impulse (NO auto-leveling)
    const bounce = shipVel.clone().addScaledVector(normal, 1.45 * Math.max(impactSpeed, 14));
    bounce.multiplyScalar(hardHit ? 0.48 : 0.68);
    if (bounce.lengthSq() > 1) {
      const targetDir = bounce.clone().normalize();
      const deflectQ = new THREE.Quaternion().setFromUnitVectors(this.ship.getForward(), targetDir);
      this.ship.root.quaternion.premultiply(deflectQ).normalize();
    }
    this.ship.pitchVel += (Math.random() - 0.5) * (hardHit ? 3.2 : 1.6);
    this.ship.yawVel += (Math.random() - 0.5) * (hardHit ? 2.6 : 1.3);
    this.ship.rollVel += (Math.random() < 0.5 ? 1 : -1) * (hardHit ? 4.2 : 2.1);
    this.currentSpeed = Math.max(26, bounce.length());

    // Pick the physical part facing closest to the ground/impact (wing tip, nose, fin, or hull)
    const contactWorld = hitPos.clone().addScaledVector(this.ship.getForward(), impactSpeed >= 30 ? 1.4 : 0);
    const right = this.ship.getRight();
    const wingDownDot = right.dot(normal);
    let hitPartKey;
    if (wingDownDot > 0.35 && !this.ship.parts.leftWing.broken) hitPartKey = 'leftWing';
    else if (wingDownDot < -0.35 && !this.ship.parts.rightWing.broken) hitPartKey = 'rightWing';
    else hitPartKey = this.ship.getHitPart(contactWorld);

    // You only die if your core hull actually breaks! Hard hits tear off parts first.
    const dmg = impactSpeed >= 58 ? 2 : 1;
    const result = this.ship.damagePart(hitPartKey, dmg);
    this.shields = this.ship.parts.hull.hp;

    if (result.detached) {
      this._spawnDetachedPiece(result, normal.clone().multiplyScalar(6));
      this._spawnBurst(result.worldPos, 0xf97316, 22, 16, true);
      this._spawnBurst(hitPos, fxColor, 16, 12, false);
      this.audio.playShieldHit();
      if (isLiquid) this.audio.playSplash(isLava);
      this.ship.invulnTimer = 1.25;
      this.showCallout(
        `${result.label} SHEARED OFF! (${Math.round(impactSpeed)} M/S)`,
        'amber'
      );
    } else if (result.hullBroken) {
      this._triggerShipBreakup(hitPos);
    } else {
      this.ship.invulnTimer = 1.25;
      this.ship.triggerShieldFlash(0xf43f5e, 0.55);
      this.audio.playShieldHit();
      if (isLiquid) this.audio.playSplash(isLava);
      this._spawnBurst(hitPos, 0xf97316, hardHit ? 20 : 12, hardHit ? 16 : 11, hardHit);
      this._spawnBurst(hitPos, fxColor, 14, 12, false);
      this.showCallout(
        hardHit
          ? `HARD CRASH · ${result.label} DAMAGED!`
          : isLiquid && !isLava
          ? 'WATER SKIM IMPACT!'
          : 'GROUND SCRAPE · PULL UP!',
        'danger'
      );
    }
    this._updateHUD();
  }

  _handleNearMiss(pos) {
    if (this.state !== 'playing') return;
    this.nearMisses += 1;
    this.multiplier = Math.min(5.0, +(this.multiplier + 0.5).toFixed(1));
    this.multiplierTimer = 5.5;
    const bonus = Math.round(150 * this.multiplier);
    this.score += bonus;
    this.boostEnergy = Math.min(100, this.boostEnergy + 12);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.18);

    this.audio.playNearMiss();
    this._spawnBurst(pos, 0xfbbf24, 10, 10);
    this.showCallout(`NEAR MISS! +${bonus}`, 'amber');
  }

  _handleGateBonus(pos) {
    if (this.state !== 'playing') return;
    this.multiplier = Math.min(5.0, +(this.multiplier + 0.5).toFixed(1));
    this.multiplierTimer = 6.0;
    const bonus = Math.round(300 * this.multiplier);
    this.score += bonus;
    this.boostEnergy = Math.min(100, this.boostEnergy + 22);

    this.audio.playGateBonus();
    this._spawnBurst(pos, 0x34d399, 16, 12);
    this.showCallout(`GATE BONUS! +${bonus}`, 'emerald');
  }

  _handlePickup(type, pos) {
    if (this.state !== 'playing') return;
    this.audio.playPickup(type);

    if (type === 'shield') {
      this._spawnBurst(pos, 0x34d399, 16, 12);
      if (this.shields < this.maxShields) {
        this.shields += 1;
        this.ship.parts.hull.hp = this.shields;
        this.ship.triggerShieldFlash(0x34d399, 0.5);
        this.showCallout('SHIELD RESTORED +1', 'emerald');
      } else {
        const pts = Math.round(400 * this.multiplier);
        this.score += pts;
        this.showCallout(`OVERCHARGE +${pts}`, 'emerald');
      }
    } else {
      this._spawnBurst(pos, 0x38bdf8, 14, 12);
      this.boostEnergy = Math.min(100, this.boostEnergy + 35);
      const pts = Math.round(200 * this.multiplier);
      this.score += pts;
      this.showCallout(`WARP CELL +${pts}`, '');
    }
  }

  _handleEnemyHit(pos) {
    this.audio.playEnemyHit();
    this._spawnBurst(pos, 0x67e8f9, 7, 10);
  }

  _handleEnemyKill(info) {
    if (this.state !== 'playing') return;
    this.kills += 1;
    this.multiplier = Math.min(5.0, +(this.multiplier + 0.5).toFixed(1));
    this.multiplierTimer = 6.0;
    const bonus = Math.round(info.scoreValue * this.multiplier);
    this.score += bonus;
    this.boostEnergy = Math.min(100, this.boostEnergy + 15);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);

    this.audio.playEnemyExplode();
    this._spawnBurst(info.pos, 0xf97316, 22, 19, true);
    this._spawnBurst(info.pos, 0xfef08a, 12, 14, false);
    this.showCallout(`${info.name} DESTROYED +${bonus}`, 'amber');

    // Chance to drop a helpful warp/shield cell
    if (Math.random() < 0.38) {
      this.obstacles.spawnPickupAt(info.pos, this.shields < this.maxShields);
    }
  }

  _handleObstacleShot(result) {
    if (result.deflected) {
      this._spawnBurst(result.pos, 0x94a3b8, 5, 9);
      return;
    }
    if (result.destroyed) {
      this.audio.playEnemyExplode();
      const color = result.type === 'mine' ? 0xf97316 : 0x78716c;
      this._spawnBurst(result.pos, color, 16, 15, result.type === 'mine');
      this._spawnBurst(result.pos, 0xfbbf24, 8, 12, false);
      const basePts = result.type === 'mine' ? 150 : 100;
      const pts = Math.round(basePts * this.multiplier);
      this.score += pts;
      this.showCallout(
        result.type === 'mine' ? `MINE DETONATED +${pts}` : `ASTEROID SHATTERED +${pts}`,
        ''
      );
    } else {
      this.audio.playEnemyHit();
      this._spawnBurst(result.pos, 0x67e8f9, 6, 9);
    }
  }

  _tryInitiateVtolLanding() {
    if (this.state !== 'playing') return;
    const nearest = this.planets.getNearestPlanet(this.ship.root.position);
    if (!nearest || !nearest.inAtmosphere) {
      const reqAlt = nearest ? nearest.planet.atmoHeight : 85;
      this.showCallout(`ENTER PLANET ATMOSPHERE FIRST (< ${reqAlt}M)`, 'amber');
      return;
    }
    if (nearest.atmoDepth < 0.35) {
      this.showCallout('DESCEND THROUGH UPPER ATMOSPHERE FIRST', 'amber');
      return;
    }
    this._enterVtolMode(nearest.planet);
  }

  _spawnReentryPlasma(shipPos, forward, right, up) {
    if (this.particles.length > 150) return;
    const mat = new THREE.SpriteMaterial({
      map: this.fireGlowTex,
      color: Math.random() < 0.5 ? 0xfb923c : 0xfef08a,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const angle = Math.random() * Math.PI * 2;
    const rad = 1.6 + Math.random() * 2.2;
    sprite.position
      .copy(shipPos)
      .addScaledVector(forward, 3.8 + Math.random() * 2.5)
      .addScaledVector(right, Math.cos(angle) * rad)
      .addScaledVector(up, Math.sin(angle) * rad);
    sprite.scale.set(1.8, 1.8, 1);
    this.scene.add(sprite);
    this.particles.push({
      kind: 'puff',
      mesh: sprite,
      mat,
      vel: forward
        .clone()
        .multiplyScalar(-this.currentSpeed * 0.65)
        .addScaledVector(right, Math.cos(angle) * 6)
        .addScaledVector(up, Math.sin(angle) * 6),
      growRate: 3.2,
      life: 0.24,
      maxLife: 0.24,
    });
  }

  _enterVtolMode(planet) {
    this.state = 'vtol';
    this.activePlanet = planet;
    this.boosting = false;
    this.mouseFiring = false;
    this.planets.setLockedPlanet(planet.id);
    this.ship.setLandingGearDeployed(true);
    this.ship.setVtolJetsActive(true, 1.0, this.elapsedTime);
    this.el.boostVignette.classList.remove('active');
    this.el.planetApproach.classList.add('hidden');

    // Clear active enemy bolts while executing piloted landing
    for (const b of this.combat.enemyBolts) this.scene.remove(b.mesh);
    this.combat.enemyBolts = [];

    // Initialize tangential heading along the curved planetary horizon
    const shipPos = this.ship.root.position;
    const normal = shipPos.clone().sub(planet.pos).normalize();
    const curFwd = this.ship.getForward();
    const tangent = curFwd.clone().addScaledVector(normal, -curFwd.dot(normal));
    if (tangent.lengthSq() < 0.001) {
      tangent.set(1, 0, 0).cross(normal);
      if (tangent.lengthSq() < 0.001) tangent.set(0, 0, 1).cross(normal);
    }
    this.vtolHeadingFwd.copy(tangent.normalize());

    // Carry a gentle fraction of forward momentum into smooth VTOL hover glide
    this.vtolVel.copy(this.vtolHeadingFwd).multiplyScalar(14);
    this.vtolVertSpeed = -4.5;

    this.el.vtolPlanetName.textContent = planet.name;
    this.el.vtolHud.classList.remove('hidden');
    this.showCallout(`VTOL MODE · PILOT TO TOUCHDOWN`, 'emerald');
    this._syncUI();
    if (this.mp) this.mp.sendImmediate(this._buildMpLocalState());
  }

  _abortVtolToFlight() {
    if (this.state !== 'vtol') return;
    this.state = 'playing';
    this.el.vtolHud.classList.add('hidden');
    this.ship.setLandingGearDeployed(false);
    this.ship.setVtolJetsActive(false);
    this.planets.setLockedPlanet(null);
    this.activePlanet = null;
    this.currentSpeed = Math.max(this.baseSpeed * 0.78, 56);
    this.showCallout('VTOL ABORTED · FLIGHT MODE', '');
    this._syncUI();
    if (this.mp) this.mp.sendImmediate(this._buildMpLocalState());
  }

  _finishLanding() {
    this.state = 'landed';
    this.landedOrbitAngle = 0;
    this.currentSpeed = 0;
    this.vtolVel.set(0, 0, 0);
    this.vtolVertSpeed = 0;
    this.ship.worldVelocity.set(0, 0, 0);
    this.ship.setVtolJetsActive(false);
    this.ship.setThrustersIdle(true);
    this.el.vtolHud.classList.add('hidden');
    this.audio.updateEngine(false, 0, false);
    this.audio.playLanding();

    // Dust puff on touchdown
    this._spawnBurst(this.ship.root.position, this.activePlanet.atmoColor, 14, 9, false);

    // Full repair, reattach any broken parts & refuel on planetary surface
    this.ship.resetParts();
    this.shields = this.maxShields;
    this.boostEnergy = 100;
    this.weaponEnergy = 100;
    this.weaponOverheated = false;

    const isFirst = this.planets.markDiscovered(this.activePlanet);
    if (isFirst) {
      this.planetsVisited += 1;
      const bonus = 500;
      this.score += bonus;
      this.showCallout(`FIRST DISCOVERY · ${this.activePlanet.name} +${bonus}`, 'emerald');
    } else {
      this.showCallout(`TOUCHDOWN · ${this.activePlanet.name}`, 'emerald');
    }

    this.el.surfaceBiome.textContent = this.activePlanet.biomeLabel;
    this.el.surfaceName.textContent = this.activePlanet.name;
    this.el.surfaceStatus.textContent = isFirst ? 'FIRST DISCOVERY +500' : 'HULL & FUEL RESTORED';
    this.el.surfaceGrav.textContent = this.activePlanet.gravity;
    this.el.surfaceTemp.textContent = this.activePlanet.temperature;
    this.el.surfaceAtmo.textContent = this.activePlanet.atmosphere;
    this.el.surfaceCount.textContent = String(this.planetsVisited);
    this.el.surfacePanel.classList.remove('hidden');

    // Deploy parked scout vehicles neatly beside the starfighter for the landing site
    this._parkVehiclesAtShip(this.activePlanet);

    this._syncUI();
    this._updateHUD();
    if (this.mp) this.mp.sendImmediate(this._buildMpLocalState());
  }

  _beginPoweredTakeoff() {
    if (this.state !== 'landed' || !this.activePlanet) return;
    this._clearSamples();
    this._hideVehicles();
    this.state = 'takeoff';
    this.takeoffTimer = 0;
    this.takeoffNormal.subVectors(this.ship.root.position, this.activePlanet.pos).normalize();

    this.el.surfacePanel.classList.add('hidden');
    this.ship.setThrustersIdle(false);
    this.ship.setVtolJetsActive(true, 1.5, this.elapsedTime);
    this.ship.invulnTimer = 2.0;

    this.audio.playLiftoff();
    this._spawnBurst(this.ship.root.position, this.activePlanet.atmoColor, 18, 12, false);
    this.showCallout(`POWERED LIFTOFF · ${this.activePlanet.name}`, '');
    this._syncUI();
    if (this.mp) this.mp.sendImmediate(this._buildMpLocalState());
  }

  // ================= EVA: leave the spacecraft & explore on foot =================
  _resetFootState() {
    this._clearSamples();
    this._hideVehicles();
    this.footStone = 0;
    this.footHealth = 100;
    this.footInLiquid = false;
    this.footMineHeld = false;
    this.footPlaceHeld = false;
    if (this.astronaut) this.astronaut.group.visible = false;
    if (this.el.evaHud) this.el.evaHud.classList.add('hidden');
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch (err) {
        /* ignore */
      }
    }
  }

  _clearSamples() {
    for (const s of this.footSamples) this.scene.remove(s.mesh);
    this.footSamples = [];
    this.footSamplesTotal = 0;
    this.footSamplesGot = 0;
  }

  _spawnSamples(planet, normal, tangent) {
    this._clearSamples();
    const count = 12;
    this.footSamplesTotal = count;
    const geo = new THREE.OctahedronGeometry(0.55, 0);
    const haloTex = this.fireGlowTex;
    const right = new THREE.Vector3().crossVectors(tangent, normal).normalize();
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const dist = 22 + Math.random() * 95;
      const dir = tangent.clone().multiplyScalar(Math.cos(ang)).addScaledVector(right, Math.sin(ang));
      const n = normal.clone().multiplyScalar(planet.radius).addScaledVector(dir, dist).normalize();
      const probe = planet.pos.clone().addScaledVector(n, planet.radius);
      const ground = this.planets.groundRadiusAt(planet, probe);
      const colorHex = i % 3 === 0 ? 0xa78bfa : i % 3 === 1 ? 0x34d399 : 0x38bdf8;

      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.1,
        roughness: 0.2,
        metalness: 0.4,
        flatShading: true,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.set(1, 1.6, 1);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: haloTex,
          color: colorHex,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(5.5, 5.5, 1);
      mesh.add(halo);
      mesh.position.copy(planet.pos).addScaledVector(n, ground + 1.3);
      this.scene.add(mesh);
      this.footSamples.push({ mesh, mat, collected: false, phase: Math.random() * 6.28, base: ground + 1.3, n });
    }
  }

  _exitShip() {
    if (this.state !== 'landed' || !this.activePlanet) return;
    const planet = this.activePlanet;
    const shipPos = this.ship.root.position;
    const normal = shipPos.clone().sub(planet.pos).normalize();

    // Tangent heading from the ship's nose
    const fwd = this.ship.getForward();
    const tangent = fwd.addScaledVector(normal, -fwd.dot(normal));
    if (tangent.lengthSq() < 0.001) tangent.set(1, 0, 0).cross(normal);
    tangent.normalize();
    const right = new THREE.Vector3().crossVectors(tangent, normal).normalize();

    // Step out of the starboard airlock
    const spawn = shipPos.clone().addScaledVector(right, 4.8);
    const n2 = spawn.sub(planet.pos).normalize();
    const ground = this.planets.groundRadiusAt(planet, planet.pos.clone().addScaledVector(n2, planet.radius), true, true);
    if (
      planet.biome === 'volcanic' &&
      planet.seaRadius &&
      this.planets.groundRadiusAt(planet, planet.pos.clone().addScaledVector(n2, planet.radius), true, false) < planet.seaRadius - 0.05
    ) {
      this.showCallout('LANDED ON MOLTEN LAVA · CANNOT EXIT · RELAUNCH & LAND ON ROCK', 'danger');
      return;
    }
    this.footNormal.copy(n2);
    this.footR = ground;
    this.footVy = 0;
    this.footHealth = 100;
    this.footInLiquid = false;
    this.footPos.copy(planet.pos).addScaledVector(n2, ground);
    this.footHeading.copy(tangent).addScaledVector(n2, -tangent.dot(n2)).normalize();
    this.footPitch = 0;
    this.footStepTimer = 0;
    this.footCamBlend = this.cameraMode === 'first' ? 1 : 0;

    if (this.footSamples.length === 0) this._spawnSamples(planet, normal, tangent);
    this.planets.ensureBuildFrame(planet, shipPos);
    this.planets.seedBoulders(planet, shipPos);

    this.state = 'onfoot';
    this.mouseFiring = false;
    this.astronaut.group.visible = true;
    this.astronaut.group.position.copy(this.footPos);
    this.el.surfacePanel.classList.add('hidden');
    this.el.evaPlanet.textContent = planet.name;
    this.el.evaStone.textContent = String(this.footStone);
    this.el.evaSuit.textContent = '100%';
    this._setEvaVisible(true);
    this.audio.playAirlock();
    this.showCallout('EVA · SUIT PRESSURIZED · EXPLORE ON FOOT', 'emerald');
    this._syncUI();
    if (this.mp) this.mp.sendImmediate(this._buildMpLocalState());
  }

  _enterShip() {
    if (this.state !== 'onfoot' || !this.activePlanet) return;
    const dist = this.footPos.distanceTo(this.ship.root.position);
    if (dist > 9.5) {
      this.showCallout(`TOO FAR FROM SHIP · ${Math.round(dist)} M`, 'amber');
      return;
    }
    this.state = 'landed';
    this.astronaut.group.visible = false;
    this._setEvaVisible(false);
    this.el.surfacePanel.classList.remove('hidden');
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch (err) {
        /* ignore */
      }
    }
    this.audio.playAirlock();
    this.showCallout('BOARDED · BACK IN THE COCKPIT', 'emerald');
    this._syncUI();
    if (this.mp) this.mp.sendImmediate(this._buildMpLocalState());
  }

  _updateFoot(dt) {
    const planet = this.activePlanet;
    if (!planet) return;
    const P = this.planets;
    const k = this.keys;
    const center = planet.pos;
    const lava = planet.biome === 'volcanic';
    const sea = planet.seaRadius;

    // ----- look / turn -----
    const normal = this._footTmpA.subVectors(this.footPos, center).normalize();
    this.footNormal.copy(normal);
    let turn = 0;
    if (k['ArrowLeft']) turn += 1;
    if (k['ArrowRight']) turn -= 1;
    if (turn) this.footHeading.applyAxisAngle(normal, turn * 1.9 * dt);
    let look = 0;
    if (k['ArrowUp']) look += 1;
    if (k['ArrowDown']) look -= 1;
    if (look) this.footPitch = THREE.MathUtils.clamp(this.footPitch + look * 1.4 * dt, -1.25, 1.25);
    this.footHeading.addScaledVector(normal, -this.footHeading.dot(normal)).normalize();
    const right = this._footTmpB.crossVectors(this.footHeading, normal).normalize();

    // ----- input -----
    const fwdIn = (k['KeyW'] ? 1 : 0) - (k['KeyS'] ? 1 : 0);
    const strIn = (k['KeyD'] ? 1 : 0) - (k['KeyA'] ? 1 : 0);
    const sprint = !!(k['ShiftLeft'] || k['ShiftRight']);
    const fwdVec = this.footHeading.clone().multiplyScalar(fwdIn);
    const strVec = right.clone().multiplyScalar(strIn);
    const moveVec = fwdVec.clone().add(strVec);
    const moveAmt = Math.min(1, moveVec.length());
    if (moveVec.lengthSq() > 1) moveVec.normalize();

    // ----- physics queries (solid terrain + mountains/boulders + placed stone) -----
    const solidAt = (n) => {
      this._footTmpC.copy(center).addScaledVector(n, planet.radius);
      return P.groundRadiusAt(planet, this._footTmpC, true, true);
    };
    const groundAt = (n, fr) => Math.max(solidAt(n), P.blockSupportRadius(planet, n, fr));

    const g0 = groundAt(normal, this.footR);
    const bed0 = solidAt(normal);
    const inLiquid = sea > 0 && bed0 < sea && this.footR < sea - 0.12;
    const grounded = !inLiquid && this.footR <= g0 + 0.06;

    let speed = sprint ? 13 : 6.5;
    if (inLiquid) speed *= lava ? 0.38 : 0.58;

    // ----- vertical: gravity / jump / buoyancy -----
    const grav = 9.0 * Math.max(0.35, planet.gravityNum || 1);
    if (inLiquid) {
      const floatR = Math.max(g0, sea - 1.15);
      this.footVy += (floatR - this.footR) * (lava ? 16 : 10) * dt;
      this.footVy *= Math.exp(-(lava ? 5 : 3.4) * dt);
      if (k['Space']) this.footVy = Math.max(this.footVy, lava ? 5 : 3.6);
    } else {
      if (k['Space'] && grounded) this.footVy = 6.8;
      this.footVy -= grav * dt;
    }
    if (inLiquid && !this.footInLiquid && this.footVy < -1.5) {
      this.audio.playSplash(lava);
      this._spawnBurst(this.footPos, lava ? 0xff6a14 : planet.atmoColor, lava ? 14 : 10, 8, false);
    }
    this.footInLiquid = inLiquid;
    this.footR += this.footVy * dt;

    // ----- horizontal move with solid collision (steep mountain faces / stone walls block you) -----
    const stepLen = speed * dt;
    const tryMove = (vec) => {
      if (vec.lengthSq() < 1e-6) return null;
      const moved = this.footPos.clone().addScaledVector(vec, stepLen);
      const n = moved.sub(center).normalize();
      const g = groundAt(n, this.footR);
      if (g > this.footR + 1.25 * stepLen * vec.length() + 0.08) return null;
      return n;
    };
    let newN = null;
    if (moveAmt > 0.01) newN = tryMove(moveVec) || tryMove(fwdVec) || tryMove(strVec);
    const nFinal = newN || normal.clone();
    const gF = groundAt(nFinal, this.footR);
    if (this.footR <= gF) {
      if (this.footVy < -5) this.audio.playFootstep();
      this.footR = gF;
      if (this.footVy < 0) this.footVy = 0;
    } else if (grounded && this.footVy <= 0.01 && this.footR - gF < 0.7 && !inLiquid) {
      this.footR = gF; // walk down slopes without hopping
      this.footVy = 0;
    }
    this.footPos.copy(center).addScaledVector(nFinal, this.footR);
    this.footNormal.copy(nFinal);
    const nowGrounded = !inLiquid && this.footR <= gF + 0.06;

    // ----- lava burns, water is safe -----
    let burning = false;
    if (inLiquid && lava) {
      burning = true;
      this.footHealth -= 34 * dt;
      this.footBurnCd -= dt;
      if (this.footBurnCd <= 0) {
        this.showCallout('MOLTEN LAVA · SUIT OVERHEATING · GET OUT!', 'danger');
        this.footBurnCd = 1.6;
      }
    } else {
      this.footHealth = Math.min(100, this.footHealth + 8 * dt);
    }
    this.el.damageVignette.classList.toggle('active', burning);
    if (this.footHealth <= 0) {
      this._footRespawn();
      return;
    }

    // ----- footsteps / wading -----
    if (moveAmt > 0.1 && (nowGrounded || inLiquid)) {
      this.footStepTimer += dt * speed;
      if (this.footStepTimer > 3.3) {
        this.footStepTimer = 0;
        if (inLiquid) {
          this.audio.playSplash(lava);
          this._spawnBurst(this.footPos, lava ? 0xff6a14 : planet.atmoColor, 3, 4, false);
        } else {
          this.audio.playFootstep();
          if (Math.random() < 0.6) this._spawnBurst(this.footPos, planet.atmoColor, 1, 2.5, false);
        }
      }
    }

    // ----- pose the astronaut on the surface -----
    this._footMat.lookAt(new THREE.Vector3(), this.footHeading, nFinal);
    this.astronaut.group.quaternion.setFromRotationMatrix(this._footMat);
    this.astronaut.group.position.copy(this.footPos);
    this.astronaut.update(dt, moveAmt * (sprint ? 1.5 : 1), !nowGrounded && !inLiquid, this.elapsedTime);

    // ----- mineral samples -----
    for (const s of this.footSamples) {
      if (s.collected) continue;
      s.phase += dt * 2.2;
      s.mesh.rotation.y += dt * 1.6;
      s.mesh.position.copy(planet.pos).addScaledVector(s.n, s.base + Math.sin(s.phase) * 0.22);
      if (s.mesh.position.distanceTo(this.footPos) < 2.9) {
        s.collected = true;
        this.scene.remove(s.mesh);
        s.mat.dispose();
        this.footSamplesGot += 1;
        const pts = Math.round(150 * this.multiplier);
        this.score += pts;
        this.audio.playPickup('energy');
        this._spawnBurst(s.mesh.position, s.mat.color.getHex(), 10, 9, false);
        if (this.footSamplesGot === this.footSamplesTotal) {
          this.score += 1000;
          this.showCallout('ALL SAMPLES COLLECTED +1000', 'emerald');
        } else {
          this.showCallout(`MINERAL SAMPLE ${this.footSamplesGot}/${this.footSamplesTotal} +${pts}`, '');
        }
      }
    }

    // ----- mining & building -----
    this._updateFootBuild(dt);

    // ----- EVA HUD -----
    const shipDist = this.footPos.distanceTo(this.ship.root.position);
    this.el.evaDist.textContent = `${Math.round(shipDist)} M`;
    this.el.evaSamples.textContent = `${this.footSamplesGot} / ${this.footSamplesTotal}`;
    this.el.evaStone.textContent = String(this.footStone);
    this.el.evaSuit.textContent = `${Math.max(0, Math.round(this.footHealth))}%`;
    this.el.evaPrompt.classList.toggle('ready', shipDist <= 9.5);
    this.el.evaPrompt.innerHTML =
      shipDist <= 9.5 ? '<kbd>E</kbd> ENTER SHIP' : '<kbd>E</kbd> SHIP IS ' + Math.round(shipDist) + ' M AWAY';
  }

  _footRespawn() {
    const planet = this.activePlanet;
    const shipPos = this.ship.root.position;
    const normal = shipPos.clone().sub(planet.pos).normalize();
    const fwd = this.ship.getForward();
    const tangent = fwd.addScaledVector(normal, -fwd.dot(normal)).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, normal).normalize();
    const n2 = shipPos.clone().addScaledVector(right, 4.8).sub(planet.pos).normalize();
    const ground = this.planets.groundRadiusAt(planet, planet.pos.clone().addScaledVector(n2, planet.radius), true, true);
    this.footR = ground;
    this.footVy = 0;
    this.footHealth = 100;
    this.footInLiquid = false;
    this.footPos.copy(planet.pos).addScaledVector(n2, ground);
    this.footNormal.copy(n2);
    this.footHeading.copy(tangent).addScaledVector(n2, -tangent.dot(n2)).normalize();
    this.el.damageVignette.classList.remove('active');
    this.showCallout('SUIT FAILED · EMERGENCY RECOVERY AT SHIP', 'danger');
  }

  _setEvaVisible(on) {
    this.el.evaHud.classList.toggle('hidden', !on);
    this.el.evaCross.classList.toggle('hidden', !on);
    this.el.evaTarget.classList.toggle('hidden', !on);
    if (!on) {
      this.footBox.visible = false;
      this.footMineHeld = false;
      this.footPlaceHeld = false;
      this.el.damageVignette.classList.remove('active');
    }
  }

  // Ray from the screen centre against minable rock, placed stone and the analytic terrain/liquid surface
  _aimFoot(planet) {
    const P = this.planets;
    P._ensureMatrices(planet);
    this.camera.updateMatrixWorld(true);
    const origin = this.camera.position.clone();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const eye = this.footPos.clone().addScaledVector(this.footNormal, 1.66);
    const REACH = 8.6;
    this._ray.set(origin, dir);
    this._ray.far = 20;

    let best = null;
    const hits = this._ray.intersectObjects(P.getMineGroups(planet), true);
    for (const h of hits) {
      if (h.point.distanceTo(eye) > REACH) continue;
      let o = h.object;
      while (o && !o.userData.rec && !o.userData.cell) o = o.parent;
      if (!o) continue;
      const n = h.face
        ? h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize()
        : this.footNormal.clone();
      if (o.userData.cell) {
        const fl = h.face ? h.face.normal : new THREE.Vector3(0, 1, 0);
        best = {
          type: 'block',
          cell: o.userData.cell.slice(),
          faceLocal: [Math.round(fl.x), Math.round(fl.y), Math.round(fl.z)],
          point: h.point.clone(),
          normal: n,
          dist: h.distance,
        };
      } else {
        best = { type: 'feature', rec: o.userData.rec, point: h.point.clone(), normal: n, dist: h.distance };
      }
      break;
    }

    // March the ray against the planet's real surface (terrain / liquid)
    let prev = 0;
    for (let t = 0.4; t <= 20; t += 0.4) {
      if (best && t > best.dist) break;
      const pos = origin.clone().addScaledVector(dir, t);
      const g = P.groundRadiusAt(planet, pos, false, false);
      if (pos.distanceTo(planet.pos) < g) {
        let lo = prev;
        let hi = t;
        for (let it = 0; it < 6; it++) {
          const mid = (lo + hi) / 2;
          const mp = origin.clone().addScaledVector(dir, mid);
          if (mp.distanceTo(planet.pos) < P.groundRadiusAt(planet, mp, false, false)) hi = mid;
          else lo = mid;
        }
        const hp = origin.clone().addScaledVector(dir, hi);
        if (hp.distanceTo(eye) <= REACH) {
          const bed = P.groundRadiusAt(planet, hp, true, false);
          const liquid = planet.seaRadius > 0 && bed < planet.seaRadius - 0.02;
          best = {
            type: liquid ? 'liquid' : 'ground',
            point: hp,
            normal: hp.clone().sub(planet.pos).normalize(),
            dist: hi,
          };
        }
        break;
      }
      prev = t;
    }
    return best;
  }

  _placeCell(planet, T) {
    if (!planet.build.ready) return null;
    const S = this.planets.blockSize;
    if (T.type === 'block') {
      return [T.cell[0] + T.faceLocal[0], T.cell[1] + T.faceLocal[1], T.cell[2] + T.faceLocal[2]];
    }
    const p = T.point.clone().addScaledVector(T.normal, S * 0.5);
    planet.frame.worldToLocal(p);
    return [Math.round(p.x / S), Math.round(p.y / S), Math.round(p.z / S)];
  }

  _boxAtCell(planet, cell, color) {
    const S = this.planets.blockSize;
    const p = planet.frame.localToWorld(new THREE.Vector3(cell[0] * S, cell[1] * S, cell[2] * S));
    this.footBox.position.copy(p);
    planet.frame.getWorldQuaternion(this._footQuat);
    this.footBox.quaternion.copy(this._footQuat);
    this.footBox.material.color.setHex(color);
    this.footBox.visible = true;
  }

  _updateFootBuild(dt) {
    const planet = this.activePlanet;
    const P = this.planets;
    if (this.footMineCd > 0) this.footMineCd -= dt;
    if (this.footPlaceCd > 0) this.footPlaceCd -= dt;
    if (this.footHintCd > 0) this.footHintCd -= dt;
    const k = this.keys;
    const mineHeld = this.footMineHeld || k['KeyF'];
    const placeHeld = this.footPlaceHeld || k['KeyR'];

    const T = this._aimFoot(planet);
    this.footTarget = T;
    this.footBox.visible = false;
    let label = '';
    let mode = '';
    if (T) {
      T.placeCell = this._placeCell(planet, T);
      if (T.type === 'block') {
        label = 'STONE BLOCK · LMB MINE / RMB STACK';
        mode = 'mine';
        this._boxAtCell(planet, T.cell, 0xfb923c);
      } else if (T.type === 'feature') {
        label = 'MOUNTAIN ROCK · LMB MINE';
        mode = 'mine';
      } else if (T.type === 'liquid') {
        label = (planet.biome === 'volcanic' ? 'MOLTEN LAVA' : 'WATER') + ' · RMB PLACE STONE (BRIDGE)';
        mode = 'place';
      } else {
        label = 'PLANET TERRAIN · LMB MINE / RMB PLACE';
        mode = this.footStone > 0 ? 'place' : 'mine';
      }
      if (T.type !== 'block' && T.placeCell && this.footStone > 0) {
        this._boxAtCell(planet, T.placeCell, 0x34d399);
      }
    }
    this.el.evaTarget.textContent = label || 'AIM AT PLANET TO MINE · MATERIALS: ' + this.footStone;
    this.el.evaCross.classList.toggle('mine', mode === 'mine');
    this.el.evaCross.classList.toggle('place', mode === 'place');

    if (T && mineHeld && this.footMineCd <= 0) {
      this._doMine(planet, T);
      this.footMineCd = 0.24;
    }
    if (T && placeHeld && this.footPlaceCd <= 0) {
      this._doPlace(planet, T);
      this.footPlaceCd = 0.26;
    }
    if (this.astronaut.swing > 0) this.astronaut.swing = Math.max(0, this.astronaut.swing - dt);
  }

  _doMine(planet, T) {
    const P = this.planets;
    this.astronaut.swing = 0.28;
    if (T.type === 'feature') {
      const r = P.mineFeature(planet, T.rec);
      this.footStone += r.yield;
      this.audio.playMine();
      this._spawnBurst(T.point, 0xa8a29e, 8, 7, false);
      if (r.destroyed) {
        this.showCallout(`MOUNTAIN MINED OUT · +${r.yield} STONE`, 'amber');
      }
    } else if (T.type === 'block') {
      if (P.removeBlock(planet, T.cell[0], T.cell[1], T.cell[2])) {
        this.footStone += 1;
        this.audio.playMine();
        this._spawnBurst(T.point, 0xa8a29e, 6, 6, false);
      }
    } else if (T.type === 'ground') {
      const r = P.mineTerrain(planet, T.point);
      if (r.mined) {
        this.footStone += r.yield;
        this.audio.playMine();
        this._spawnBurst(T.point, planet.atmoColor || 0xa8a29e, 7, 6, false);
        if (r.depleted && this.footHintCd <= 0) {
          this.showCallout('EXCAVATION DEEP · MOVE TO NEW GROUND', 'amber');
          this.footHintCd = 2.0;
        }
      } else if (this.footHintCd <= 0) {
        this.showCallout('SPOT DEPLETED · MINE NEARBY TERRAIN', 'amber');
        this.footHintCd = 2.0;
      }
    } else if (this.footHintCd <= 0) {
      this.showCallout('MINE PLANET TERRAIN OR MOUNTAINS (LMB / F)', 'amber');
      this.footHintCd = 3;
    }
  }

  _doPlace(planet, T) {
    const P = this.planets;
    if (this.footStone <= 0) {
      if (this.footHintCd <= 0) {
        this.showCallout('NO MATERIALS · MINE PLANET FIRST (LMB / F)', 'amber');
        this.footHintCd = 2;
      }
      return;
    }
    const cell = T.placeCell;
    if (!cell) return;
    if (P.hasBlock(planet, cell[0], cell[1], cell[2])) return;
    if (planet.blocks.size >= 900) {
      this.showCallout('BUILD LIMIT REACHED', 'amber');
      return;
    }
    const S = P.blockSize;
    const centre = planet.frame.localToWorld(new THREE.Vector3(cell[0] * S, cell[1] * S, cell[2] * S));
    const eye = this.footPos.clone().addScaledVector(this.footNormal, 1.66);
    if (centre.distanceTo(eye) > 10) return;
    const chest = this.footPos.clone().addScaledVector(this.footNormal, 0.9);
    const head = this.footPos.clone().addScaledVector(this.footNormal, 1.6);
    if (centre.distanceTo(chest) < 1.35 || centre.distanceTo(head) < 1.2 || centre.distanceTo(this.footPos) < 1.2) {
      if (this.footHintCd <= 0) {
        this.showCallout('TOO CLOSE · STEP BACK TO PLACE', 'amber');
        this.footHintCd = 1.5;
      }
      return;
    }
    if (P.addBlock(planet, cell[0], cell[1], cell[2])) {
      this.footStone -= 1;
      this.astronaut.swing = 0.28;
      this.audio.playPlaceBlock();
      this._spawnBurst(centre, 0xa8a29e, 5, 5, false);
    }
  }

  _updateFootCamera(dt) {
    const planet = this.activePlanet;
    const targetBlend = this.cameraMode === 'first' ? 1 : 0;
    this.footCamBlend = THREE.MathUtils.lerp(this.footCamBlend, targetBlend, Math.min(1, dt * 8));
    const t = this.footCamBlend * this.footCamBlend * (3 - 2 * this.footCamBlend);

    const up = this.footNormal;
    const heading = this.footHeading;
    const right = new THREE.Vector3().crossVectors(heading, up).normalize();
    const cp = Math.cos(this.footPitch);
    const sp = Math.sin(this.footPitch);
    const dir = heading.clone().multiplyScalar(cp).addScaledVector(up, sp);

    // First-person eyes inside the helmet
    const eye = this.footPos.clone().addScaledVector(up, 1.66).addScaledVector(heading, 0.12);
    this._footMat.lookAt(eye, eye.clone().add(dir), up);
    const fpQuat = this._footQuat.setFromRotationMatrix(this._footMat);

    // Third-person over-the-shoulder follow camera
    const tpPos = this.footPos
      .clone()
      .addScaledVector(up, 1.7)
      .addScaledVector(dir, -5.2)
      .addScaledVector(right, 0.55);
    if (planet) {
      const nrm = tpPos.clone().sub(planet.pos);
      const dist = nrm.length();
      nrm.normalize();
      const g = this.planets.groundRadiusAt(planet, planet.pos.clone().addScaledVector(nrm, planet.radius)) + 0.9;
      if (dist < g) tpPos.copy(planet.pos).addScaledVector(nrm, g);
    }
    const tpTarget = this.footPos.clone().addScaledVector(up, 1.5).addScaledVector(dir, 6);
    this._footMat.lookAt(tpPos, tpTarget, up);
    const tpQuat = this._footQuat2.setFromRotationMatrix(this._footMat);

    this.camera.position.copy(tpPos.lerp(eye, t));
    this.camera.quaternion.copy(tpQuat.slerp(fpQuat, t));

    // Hide the astronaut body when looking through the helmet
    this.astronaut.group.visible = this.footCamBlend < 0.82;

    const targetFov = THREE.MathUtils.lerp(64, 76, t);
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 6));
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  // ================= Planetary Vehicles: Low-Alt Flight Capsule & Surface Rover =================
  _hideVehicles() {
    if (this.capsule) {
      this.capsule.group.visible = false;
      this.capsule.setFirstPerson(false);
    }
    if (this.rover) {
      this.rover.group.visible = false;
      this.rover.setFirstPerson(false);
    }
    if (this.el.vehicleHud) this.el.vehicleHud.classList.add('hidden');
  }

  _poseOnSurface(obj, planet, worldPos, headingDir, bankAngle = 0) {
    const n = this._vehTmpA.subVectors(worldPos, planet.pos).normalize();
    const fwd = headingDir.clone().addScaledVector(n, -headingDir.dot(n)).normalize();
    const ground = this.planets.groundRadiusAt(planet, planet.pos.clone().addScaledVector(n, planet.radius), false, true);
    const pos = planet.pos.clone().addScaledVector(n, ground);
    obj.position.copy(pos);
    this._vehMat.lookAt(new THREE.Vector3(), fwd, n);
    obj.quaternion.setFromRotationMatrix(this._vehMat);
    if (bankAngle) obj.rotateZ(bankAngle);
    return { pos, n, fwd, ground };
  }

  _parkVehiclesAtShip(planet) {
    if (!planet || !this.capsule || !this.rover) return;
    const shipPos = this.ship.root.position;
    const normal = shipPos.clone().sub(planet.pos).normalize();
    const fwd = this.ship.getForward();
    const tangent = fwd.addScaledVector(normal, -fwd.dot(normal));
    if (tangent.lengthSq() < 0.001) tangent.set(1, 0, 0).cross(normal);
    tangent.normalize();
    const right = new THREE.Vector3().crossVectors(tangent, normal).normalize();

    const capWorld = shipPos.clone().addScaledVector(right, -6.4).addScaledVector(tangent, -1.0);
    this._poseOnSurface(this.capsule.group, planet, capWorld, tangent, 0);
    this.capsule.setFirstPerson(false);
    this.capsule.update(0.016, false, 0, false, this.elapsedTime);
    this.capsule.group.visible = true;

    const rovWorld = shipPos.clone().addScaledVector(right, -6.6).addScaledVector(tangent, 5.2);
    this._poseOnSurface(this.rover.group, planet, rovWorld, tangent, 0);
    this.rover.setFirstPerson(false);
    this.rover.group.visible = true;
  }

  _deployCapsule() {
    if (this.state !== 'landed' || !this.activePlanet) return;
    const planet = this.activePlanet;
    const shipPos = this.ship.root.position;
    const normal = shipPos.clone().sub(planet.pos).normalize();
    const fwd = this.ship.getForward();
    const tangent = fwd.addScaledVector(normal, -fwd.dot(normal));
    if (tangent.lengthSq() < 0.001) tangent.set(1, 0, 0).cross(normal);
    tangent.normalize();
    const right = new THREE.Vector3().crossVectors(tangent, normal).normalize();

    const start = shipPos.clone().addScaledVector(right, -6.4).addScaledVector(tangent, -1.0);
    const n2 = start.sub(planet.pos).normalize();
    const g = this.planets.groundRadiusAt(planet, planet.pos.clone().addScaledVector(n2, planet.radius), false, true);

    this.vehNormal.copy(n2);
    this.vehHeading.copy(tangent).addScaledVector(n2, -tangent.dot(n2)).normalize();
    this.vehR = g + 4.0;
    this.vehPos.copy(planet.pos).addScaledVector(n2, this.vehR);
    this.vehVel.set(0, 0, 0);
    this.vehVy = 0;
    this.vehBank = 0;
    this.vehHealth = 100;
    this.vehCamBlend = this.cameraMode === 'first' ? 1 : 0;
    this.vehCamPos.copy(this.vehPos).addScaledVector(n2, 4.5).addScaledVector(this.vehHeading, -10);

    this.state = 'capsule';
    this.mouseFiring = false;
    this.capsule.group.visible = true;
    this.rover.group.visible = true;
    this.el.surfacePanel.classList.add('hidden');
    this.el.vehicleHud.classList.remove('hidden', 'rover-mode');
    this.el.vehicleBadge.textContent = 'FLIGHT CAPSULE · LOW-ALT SCOUT';
    this.el.vehiclePlanet.textContent = planet.name;
    this.el.vehicleThirdLabel.textContent = 'ALTITUDE';
    this.el.vehicleHintMove.innerHTML = '<kbd>W A S D</kbd> Fly';
    this.el.vehicleHintVert.innerHTML = '<kbd>SPACE</kbd> Climb · <kbd>Z</kbd> Descend · <kbd>Q/E</kbd> Strafe';
    this.audio.playAirlock();
    this.showCallout('FLIGHT CAPSULE DEPLOYED · LOW-ALTITUDE MODE', '');
    this._syncUI();
    if (this.mp) this.mp.sendImmediate(this._buildMpLocalState());
  }

  _deployRover() {
    if (this.state !== 'landed' || !this.activePlanet) return;
    const planet = this.activePlanet;
    const shipPos = this.ship.root.position;
    const normal = shipPos.clone().sub(planet.pos).normalize();
    const fwd = this.ship.getForward();
    const tangent = fwd.addScaledVector(normal, -fwd.dot(normal));
    if (tangent.lengthSq() < 0.001) tangent.set(1, 0, 0).cross(normal);
    tangent.normalize();
    const right = new THREE.Vector3().crossVectors(tangent, normal).normalize();

    const start = shipPos.clone().addScaledVector(right, -6.6).addScaledVector(tangent, 5.2);
    const n2 = start.sub(planet.pos).normalize();
    const g = this.planets.groundRadiusAt(planet, planet.pos.clone().addScaledVector(n2, planet.radius), true, true);

    this.vehNormal.copy(n2);
    this.vehHeading.copy(tangent).addScaledVector(n2, -tangent.dot(n2)).normalize();
    this.vehR = g;
    this.vehPos.copy(planet.pos).addScaledVector(n2, this.vehR);
    this.vehVel.set(0, 0, 0);
    this.vehVy = 0;
    this.vehBank = 0;
    this.vehHealth = 100;
    this.vehBurnCd = 0;
    this.vehCamBlend = this.cameraMode === 'first' ? 1 : 0;
    this.vehCamPos.copy(this.vehPos).addScaledVector(n2, 4.2).addScaledVector(this.vehHeading, -9.5);

    this.state = 'rover';
    this.mouseFiring = false;
    this.rover.group.visible = true;
    this.capsule.group.visible = true;
    this.el.surfacePanel.classList.add('hidden');
    this.el.vehicleHud.classList.remove('hidden');
    this.el.vehicleHud.classList.add('rover-mode');
    this.el.vehicleBadge.textContent = 'SURFACE ROVER · ALL-TERRAIN CAR';
    this.el.vehiclePlanet.textContent = planet.name;
    this.el.vehicleThirdLabel.textContent = 'CHASSIS';
    this.el.vehicleHintMove.innerHTML = '<kbd>W/S</kbd> Drive · <kbd>A/D</kbd> Steer';
    this.el.vehicleHintVert.innerHTML = '<kbd>SPACE</kbd> Jump';
    this.audio.playAirlock();
    this.showCallout('ROVER CAR DEPLOYED · EXPLORE THE SURFACE', 'amber');
    this._syncUI();
    if (this.mp) this.mp.sendImmediate(this._buildMpLocalState());
  }

  _returnFromVehicle() {
    if ((this.state !== 'capsule' && this.state !== 'rover') || !this.activePlanet) return;
    const wasCapsule = this.state === 'capsule';
    this.state = 'landed';
    this.audio.updateEngine(false, 0, false);
    this.el.vehicleHud.classList.add('hidden');
    this.el.damageVignette.classList.remove('active');
    this.capsule.setFirstPerson(false);
    this.rover.setFirstPerson(false);
    this.capsule.update(0.016, false, 0, false, this.elapsedTime);
    this._parkVehiclesAtShip(this.activePlanet);
    this.el.surfacePanel.classList.remove('hidden');
    this.audio.playAirlock();
    this.showCallout(wasCapsule ? 'CAPSULE DOCKED · BACK IN SHIP' : 'ROVER DOCKED · BACK IN SHIP', 'emerald');
    this._syncUI();
    if (this.mp) this.mp.sendImmediate(this._buildMpLocalState());
  }

  _updateCapsule(dt) {
    const planet = this.activePlanet;
    if (!planet) return;
    const P = this.planets;
    const k = this.keys;
    const center = planet.pos;

    const normal = this._vehTmpA.subVectors(this.vehPos, center).normalize();
    this.vehNormal.copy(normal);

    const yawIn = (k['KeyD'] || k['ArrowRight'] ? 1 : 0) - (k['KeyA'] || k['ArrowLeft'] ? 1 : 0);
    if (yawIn) {
      this.vehHeading.applyAxisAngle(normal, -yawIn * 2.0 * dt);
    }
    this.vehHeading.addScaledVector(normal, -this.vehHeading.dot(normal)).normalize();
    const right = this._vehTmpB.crossVectors(this.vehHeading, normal).normalize();

    const fwdIn = (k['KeyW'] || k['ArrowUp'] ? 1 : 0) - (k['KeyS'] || k['ArrowDown'] ? 1 : 0);
    const strIn = (k['KeyE'] ? 1 : 0) - (k['KeyQ'] ? 1 : 0);
    const turbo = !!(k['ShiftLeft'] || k['ShiftRight']);
    const maxHoriz = turbo ? 58 : 34;

    const desired = this.vehHeading
      .clone()
      .multiplyScalar(fwdIn * maxHoriz)
      .addScaledVector(right, strIn * maxHoriz * 0.72);
    this.vehVel.lerp(desired, Math.min(1, dt * 4.8));

    const climbIn = (k['Space'] ? 1 : 0) - (k['KeyZ'] || k['ControlLeft'] || k['ControlRight'] ? 1 : 0);
    const targetVy = climbIn * (turbo ? 24 : 16);
    this.vehVy = THREE.MathUtils.lerp(this.vehVy, targetVy, Math.min(1, dt * 6));

    this.vehPos.addScaledVector(this.vehVel, dt);
    const n2 = this.vehPos.clone().sub(center).normalize();
    this.vehNormal.copy(n2);

    const groundR = Math.max(
      P.groundRadiusAt(planet, planet.pos.clone().addScaledVector(n2, planet.radius), false, true),
      P.blockSupportRadius(planet, n2, this.vehR)
    );
    const minR = groundR + 2.6;
    const maxAlt = Math.min(planet.atmoHeight * 0.65, 58);
    const maxR = planet.radius + maxAlt;

    this.vehR = THREE.MathUtils.clamp(this.vehR + this.vehVy * dt, minR, maxR);
    if (this.vehR <= minR + 0.05 && this.vehVy < 0) this.vehVy = 0;
    if (this.vehR >= maxR - 0.05 && this.vehVy > 0) this.vehVy = 0;

    this.vehPos.copy(center).addScaledVector(n2, this.vehR);
    this.vehHeading.addScaledVector(n2, -this.vehHeading.dot(n2)).normalize();

    const targetBank = THREE.MathUtils.clamp(-yawIn * 0.34 - strIn * 0.25, -0.5, 0.5);
    this.vehBank = THREE.MathUtils.lerp(this.vehBank, targetBank, Math.min(1, dt * 8));
    this.capsule.group.position.copy(this.vehPos);
    this._vehMat.lookAt(new THREE.Vector3(), this.vehHeading, n2);
    this.capsule.group.quaternion.setFromRotationMatrix(this._vehMat);
    this.capsule.group.rotateZ(this.vehBank);
    this.capsule.group.rotateX(THREE.MathUtils.clamp(-fwdIn * 0.14, -0.2, 0.2));

    const spd = this.vehVel.length();
    this.capsule.update(dt, true, spd / 58, turbo, this.elapsedTime);
    this.audio.updateEngine(true, 0.12 + (spd / 58) * 0.45, turbo);

    const distShip = this.vehPos.distanceTo(this.ship.root.position);
    const alt = Math.max(0, this.vehR - groundR);
    this.el.vehicleDist.textContent = `${Math.round(distShip)} M`;
    this.el.vehicleSpeed.textContent = `${Math.round(spd * 2)} KM/H`;
    this.el.vehicleThirdVal.textContent = `${Math.round(alt)} M`;
  }

  _updateRover(dt) {
    const planet = this.activePlanet;
    if (!planet) return;
    const P = this.planets;
    const k = this.keys;
    const center = planet.pos;
    const lava = planet.biome === 'volcanic';
    const sea = planet.seaRadius;

    const normal = this._vehTmpA.subVectors(this.vehPos, center).normalize();
    this.vehNormal.copy(normal);

    const driveIn = (k['KeyW'] || k['ArrowUp'] ? 1 : 0) - (k['KeyS'] || k['ArrowDown'] ? 1 : 0);
    const steerIn = (k['KeyD'] || k['ArrowRight'] ? 1 : 0) - (k['KeyA'] || k['ArrowLeft'] ? 1 : 0);
    const turbo = !!(k['ShiftLeft'] || k['ShiftRight']);

    const solidAt = (n) =>
      P.groundRadiusAt(planet, planet.pos.clone().addScaledVector(n, planet.radius), true, true);
    const groundAt = (n, fr) => Math.max(solidAt(n), P.blockSupportRadius(planet, n, fr));

    const bed0 = solidAt(normal);
    const g0 = groundAt(normal, this.vehR);
    const inLiquid = sea > 0 && bed0 < sea && this.vehR < sea - 0.15;
    const grounded = !inLiquid && this.vehR <= g0 + 0.12;

    let maxSpd = turbo ? 36 : 22;
    if (inLiquid) maxSpd *= lava ? 0.35 : 0.55;

    const curFwdSpd = this.vehVel.dot(this.vehHeading);
    const targetSpd = driveIn * maxSpd;
    const newFwdSpd = THREE.MathUtils.lerp(curFwdSpd, targetSpd, Math.min(1, dt * (driveIn ? 3.8 : 4.2)));

    if (Math.abs(newFwdSpd) > 0.4 || steerIn) {
      const turnDir = newFwdSpd >= -0.2 ? 1 : -1;
      const turnAmt = Math.min(1, Math.abs(newFwdSpd) / 6 + 0.25);
      this.vehHeading.applyAxisAngle(normal, -steerIn * 1.95 * turnDir * turnAmt * dt);
    }
    this.vehHeading.addScaledVector(normal, -this.vehHeading.dot(normal)).normalize();
    this.vehVel.copy(this.vehHeading).multiplyScalar(newFwdSpd);

    const grav = 11.5 * Math.max(0.4, planet.gravityNum || 1);
    if (inLiquid) {
      const floatR = Math.max(g0, sea - 0.5);
      this.vehVy += (floatR - this.vehR) * (lava ? 15 : 10) * dt;
      this.vehVy *= Math.exp(-4.0 * dt);
      if (k['Space']) this.vehVy = Math.max(this.vehVy, 4.5);
    } else {
      if (k['Space'] && grounded) this.vehVy = 7.6;
      this.vehVy -= grav * dt;
    }
    this.vehR += this.vehVy * dt;

    const nextPos = this.vehPos.clone().addScaledVector(this.vehVel, dt);
    const nNext = nextPos.sub(center).normalize();
    const gNext = groundAt(nNext, this.vehR);
    const stepH = Math.abs(newFwdSpd) * dt;
    let nFinal = nNext;
    if (gNext > this.vehR + 1.35 * stepH + 0.22) {
      nFinal = normal.clone();
      this.vehVel.multiplyScalar(0.15);
    }

    const gF = groundAt(nFinal, this.vehR);
    if (this.vehR <= gF) {
      this.vehR = gF;
      if (this.vehVy < 0) this.vehVy = 0;
    } else if (grounded && this.vehVy <= 0.05 && this.vehR - gF < 0.85 && !inLiquid) {
      this.vehR = gF;
      this.vehVy = 0;
    }

    this.vehPos.copy(center).addScaledVector(nFinal, this.vehR);
    this.vehNormal.copy(nFinal);
    this.vehHeading.addScaledVector(nFinal, -this.vehHeading.dot(nFinal)).normalize();

    const right = this._vehTmpB.crossVectors(this.vehHeading, nFinal).normalize();
    const pF = this.vehPos.clone().addScaledVector(this.vehHeading, 1.5);
    const pB = this.vehPos.clone().addScaledVector(this.vehHeading, -1.5);
    const pR = this.vehPos.clone().addScaledVector(right, 1.1);
    const pL = this.vehPos.clone().addScaledVector(right, -1.1);
    const samplePt = (p) => {
      const n = p.sub(center).normalize();
      const r = groundAt(n, this.vehR);
      return center.clone().addScaledVector(n, inLiquid ? Math.max(r, sea - 0.5) : r);
    };
    const vFB = samplePt(pF).sub(samplePt(pB));
    const vRL = samplePt(pR).sub(samplePt(pL));
    const slopeUp = this._vehTmpC.crossVectors(vRL, vFB).normalize();
    if (slopeUp.dot(nFinal) < 0) slopeUp.negate();
    const blendUp = nFinal.clone().lerp(slopeUp, 0.72).normalize();
    const alignedFwd = this.vehHeading.clone().addScaledVector(blendUp, -this.vehHeading.dot(blendUp)).normalize();

    this.rover.group.position.copy(this.vehPos);
    this._vehMat.lookAt(new THREE.Vector3(), alignedFwd, blendUp);
    this._vehQuat.setFromRotationMatrix(this._vehMat);
    this.rover.group.quaternion.slerp(this._vehQuat, Math.min(1, dt * 10));

    this.rover.update(dt, newFwdSpd, steerIn);
    this.audio.updateEngine(true, 0.08 + (Math.abs(newFwdSpd) / 36) * 0.35, turbo && Math.abs(newFwdSpd) > 8);

    if (!inLiquid && grounded && Math.abs(newFwdSpd) > 6 && Math.random() < dt * 14) {
      const dustPt = this.vehPos.clone().addScaledVector(this.vehHeading, newFwdSpd > 0 ? -1.8 : 1.8);
      this._spawnBurst(dustPt, planet.atmoColor, 1, 3.2, false);
    }

    let burning = false;
    if (inLiquid && lava) {
      burning = true;
      this.vehHealth -= 28 * dt;
      this.vehBurnCd -= dt;
      if (this.vehBurnCd <= 0) {
        this.showCallout('MOLTEN LAVA · ROVER HULL OVERHEATING!', 'danger');
        this.vehBurnCd = 1.6;
      }
    } else {
      this.vehHealth = Math.min(100, this.vehHealth + 10 * dt);
    }
    this.el.damageVignette.classList.toggle('active', burning);
    if (this.vehHealth <= 0) {
      this.showCallout('ROVER OVERHEATED · EMERGENCY RECALL TO SHIP', 'danger');
      this._returnFromVehicle();
      return;
    }

    const distShip = this.vehPos.distanceTo(this.ship.root.position);
    this.el.vehicleDist.textContent = `${Math.round(distShip)} M`;
    this.el.vehicleSpeed.textContent = `${Math.round(Math.abs(newFwdSpd) * 3.2)} KM/H`;
    this.el.vehicleThirdVal.textContent = `${Math.max(0, Math.round(this.vehHealth))}%`;
  }

  _updateVehicleCamera(dt) {
    const isCapsule = this.state === 'capsule';
    const targetBlend = this.cameraMode === 'first' ? 1 : 0;
    this.vehCamBlend = THREE.MathUtils.lerp(this.vehCamBlend, targetBlend, Math.min(1, dt * 8.5));
    const t = this.vehCamBlend * this.vehCamBlend * (3 - 2 * this.vehCamBlend);

    const obj = isCapsule ? this.capsule : this.rover;
    obj.setFirstPerson(this.vehCamBlend > 0.65);

    const up = this.vehNormal;
    const fwd = this.vehHeading;
    const eyeH = isCapsule ? 1.25 : 1.52;
    const fpPos = this.vehPos.clone().addScaledVector(up, eyeH).addScaledVector(fwd, isCapsule ? 0.3 : 0.12);
    this._vehMat.lookAt(fpPos, fpPos.clone().addScaledVector(fwd, 20), up);
    const fpQuat = this._vehQuat.setFromRotationMatrix(this._vehMat).clone();

    const backDist = isCapsule ? 7.8 : 7.2;
    const chaseH = isCapsule ? 2.8 : 2.9;
    const desiredTp = this.vehPos.clone().addScaledVector(fwd, -backDist).addScaledVector(up, chaseH);
    this.vehCamPos.lerp(desiredTp, Math.min(1, dt * 9.5));
    const lookPt = this.vehPos.clone().addScaledVector(fwd, 10).addScaledVector(up, 1.0);
    this._vehMat.lookAt(this.vehCamPos, lookPt, up);
    const tpQuat = this._vehQuat.setFromRotationMatrix(this._vehMat).clone();
    this.vehCamQuat.slerp(tpQuat, Math.min(1, dt * 9.5));

    this.camera.position.copy(this.vehCamPos.clone().lerp(fpPos, t));
    this.camera.quaternion.copy(this.vehCamQuat.clone().slerp(fpQuat, t));

    const targetFov = THREE.MathUtils.lerp(64, isCapsule ? 74 : 72, t);
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 6));
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  _buildRadarBlips() {
    const blips = [];
    const shipPos = this.ship.root.position;
    const forward = this.ship.getForward();
    const right = this.ship.getRight();
    const delta = new THREE.Vector3();

    // Nearby massive landable planets (range 1850)
    const activePlanets = this.planets.getActivePlanets();
    for (const p of activePlanets) {
      delta.subVectors(p.pos, shipPos);
      const dist = delta.length();
      if (dist > 6200) continue;
      const rx = THREE.MathUtils.clamp(delta.dot(right) / 6000, -0.92, 0.92);
      const ry = THREE.MathUtils.clamp(-delta.dot(forward) / 6000, -0.92, 0.92);
      blips.push({ kind: 'planet', x: rx, y: ry });
    }

    // Active enemies (range 220)
    for (const e of this.combat.enemies) {
      delta.subVectors(e.mesh.position, shipPos);
      if (delta.length() > 230) continue;
      const rx = THREE.MathUtils.clamp(delta.dot(right) / 210, -0.92, 0.92);
      const ry = THREE.MathUtils.clamp(-delta.dot(forward) / 210, -0.92, 0.92);
      blips.push({ kind: 'enemy', x: rx, y: ry });
    }

    // Closest asteroids (range 110)
    let astCount = 0;
    for (const o of this.obstacles.obstacles) {
      if (o.type !== 'asteroid' || astCount >= 8) continue;
      delta.subVectors(o.mesh.position, shipPos);
      if (delta.length() > 115) continue;
      const rx = THREE.MathUtils.clamp(delta.dot(right) / 115, -0.92, 0.92);
      const ry = THREE.MathUtils.clamp(-delta.dot(forward) / 115, -0.92, 0.92);
      blips.push({ kind: 'asteroid', x: rx, y: ry });
      astCount++;
    }

    // Other players & bots on cockpit MFD radar too
    if (this.mp) {
      for (const p of this.mp.getRemoteRadarPoints(shipPos, forward, right)) {
        blips.push(p);
      }
    }
    return blips;
  }

  cycleMapRange() {
    this.mapRangeIndex = (this.mapRangeIndex + 1) % this.mapRanges.length;
    if (this.el.btnMapZoom) {
      this.el.btnMapZoom.textContent = this.mapRangeLabels[this.mapRangeIndex];
    }
  }

  _getNavFrame() {
    const pos = this._navTmpPos;
    const fwd = this._navTmpFwd;
    const right = this._navTmpRight;
    if (this.state === 'onfoot') {
      pos.copy(this.footPos);
      fwd.copy(this.footHeading).normalize();
      right.crossVectors(fwd, this.footNormal).normalize();
      return { pos, fwd, right, inSubVehicle: true };
    }
    if (this.state === 'capsule' || this.state === 'rover') {
      pos.copy(this.vehPos);
      fwd.copy(this.vehHeading).normalize();
      right.crossVectors(fwd, this.vehNormal).normalize();
      return { pos, fwd, right, inSubVehicle: true };
    }
    pos.copy(this.ship.root.position);
    fwd.copy(this.ship.getForward());
    right.copy(this.ship.getRight());
    return { pos, fwd, right, inSubVehicle: false };
  }

  _formatDist(m) {
    if (m >= 1000) return `${(m / 1000).toFixed(1)}K`;
    return `${Math.round(m)}M`;
  }

  _updatePlayerLocator(frame) {
    const container = this.el.locatorMarkers;
    if (!container) return;

    const delta = this._navTmpDelta;
    const activeIds = new Set();
    let count = 0;

    // Nearest planet indicator on the locator ribbon
    if (this._nearestPlanetInfo && this._nearestPlanetInfo.planet) {
      const p = this._nearestPlanetInfo.planet;
      delta.subVectors(p.pos, frame.pos);
      const dist = Math.max(0, delta.length() - p.radius);
      if (dist > 35 && dist < 8000) {
        const ang = Math.atan2(delta.dot(frame.right), delta.dot(frame.fwd));
        const deg = ang * (180 / Math.PI);
        const pct = THREE.MathUtils.clamp(50 + (deg / 90) * 42, 7, 93);
        const id = '__planet__';
        activeIds.add(id);
        let node = this._locatorNodes.get(id);
        if (!node) {
          node = document.createElement('div');
          node.className = 'locator-marker planet';
          container.appendChild(node);
          this._locatorNodes.set(id, node);
        }
        node.style.left = `${pct.toFixed(1)}%`;
        node.style.setProperty('--loc-color', '#38bdf8');
        const arrow = deg < -90 ? '◄ ' : deg > 90 ? ' ►' : '';
        node.textContent = `${deg < -90 ? arrow : ''}◉ ${p.name.slice(0, 7)} ${this._formatDist(dist)}${deg > 90 ? arrow : ''}`;
      }
    }

    // Other players & bots (sorted by bearing so nearby markers don't hide each other)
    if (this.mp && this.mp.remotePlayers) {
      const items = [];
      for (const entry of this.mp.remotePlayers.values()) {
        if (!entry.initialized) continue;
        delta.subVectors(entry.visual.root.position, frame.pos);
        const dist = delta.length();
        const ang = Math.atan2(delta.dot(frame.right), delta.dot(frame.fwd));
        const deg = ang * (180 / Math.PI);
        const behind = Math.abs(deg) > 90;
        const pct = THREE.MathUtils.clamp(50 + (deg / 90) * 40, 10, 90);
        items.push({ entry, dist, deg, behind, pct });
      }
      items.sort((a, b) => a.pct - b.pct);

      // Gentle left-to-right separation pass (max 2-pass nudge)
      const minGap = 19;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < items.length; i++) {
          const gap = items[i].pct - items[i - 1].pct;
          if (gap < minGap) {
            const push = (minGap - gap) * 0.5;
            items[i - 1].pct = Math.max(9, items[i - 1].pct - push);
            items[i].pct = Math.min(91, items[i].pct + push);
          }
        }
      }

      for (const it of items) {
        const { entry, dist, deg, behind, pct } = it;
        const colHex = '#' + entry.color.toString(16).padStart(6, '0');
        const shortName = entry.name.replace(/^BOT-/, '').slice(0, 7);

        activeIds.add(entry.id);
        count++;
        let node = this._locatorNodes.get(entry.id);
        if (!node) {
          node = document.createElement('div');
          node.className = 'locator-marker';
          const dot = document.createElement('span');
          dot.className = 'loc-dot';
          const txt = document.createElement('span');
          txt.className = 'loc-txt';
          node.appendChild(dot);
          node.appendChild(txt);
          container.appendChild(node);
          this._locatorNodes.set(entry.id, node);
        }
        node.classList.toggle('behind', behind);
        node.style.left = `${pct.toFixed(1)}%`;
        node.style.setProperty('--loc-color', colHex);
        const modeTag =
          entry.mode === 'vtol'
            ? ' VTOL'
            : entry.mode === 'landed'
            ? ' LND'
            : entry.mode === 'onfoot'
            ? ' EVA'
            : entry.mode === 'takeoff'
            ? ' LIFT'
            : '';
        const pre = deg < -90 ? '◄ ' : '';
        const post = deg > 90 ? ' ►' : '';
        node.lastChild.textContent = `${pre}${shortName} ${this._formatDist(dist)}${modeTag}${post}`;
      }
    }

    // Empty notice when no other pilots are online
    const emptyId = '__empty__';
    if (count === 0) {
      activeIds.add(emptyId);
      let node = this._locatorNodes.get(emptyId);
      if (!node) {
        node = document.createElement('div');
        node.className = 'locator-empty';
        node.textContent = 'NO OTHER PILOTS IN RANGE';
        container.appendChild(node);
        this._locatorNodes.set(emptyId, node);
      }
    }

    // Prune stale nodes
    for (const [id, node] of Array.from(this._locatorNodes.entries())) {
      if (!activeIds.has(id)) {
        node.remove();
        this._locatorNodes.delete(id);
      }
    }
  }

  _drawTacticalMap(frame) {
    if (this.mapCollapsed || !this.el.tacticalMapCanvas) return;
    const canvas = this.el.tacticalMapCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = w * 0.46;
    const range = this.mapRanges[this.mapRangeIndex];
    const delta = this._navTmpDelta;

    ctx.clearRect(0, 0, w, h);

    // Clip to circular radar dish
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
    ctx.clip();

    // Subtle range rings & crosshairs
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1;
    [0.33, 0.66, 1.0].forEach((frac) => {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    // Forward field-of-view cone
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, -Math.PI * 0.68, -Math.PI * 0.32);
    ctx.closePath();
    ctx.fill();

    // Rotating sweep line
    const sweepAng = (this.elapsedTime * 1.45) % (Math.PI * 2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweepAng) * radius, cy + Math.sin(sweepAng) * radius);
    ctx.stroke();

    // Helper: project world pos into radar canvas coordinates (forward = UP)
    const proj = (worldPos, clampEdge = true) => {
      delta.subVectors(worldPos, frame.pos);
      const dist = delta.length();
      const rx = delta.dot(frame.right) / range;
      const ry = -delta.dot(frame.fwd) / range;
      let px = rx * radius;
      let py = ry * radius;
      const d = Math.hypot(px, py);
      const clipped = d > radius - 5;
      if (clipped && clampEdge && d > 0.001) {
        const s = (radius - 5) / d;
        px *= s;
        py *= s;
      }
      return { x: cx + px, y: cy + py, dist, clipped };
    };

    // 1. Massive Planets
    for (const p of this.planets.getActivePlanets()) {
      const pt = proj(p.pos, true);
      if (pt.dist - p.radius > range * 1.35) continue;
      const pr = THREE.MathUtils.clamp((p.radius / range) * radius, 4.5, radius * 0.72);
      ctx.fillStyle = pt.clipped ? 'rgba(56, 189, 248, 0.35)' : 'rgba(56, 189, 248, 0.22)';
      ctx.strokeStyle = p.atmoColor !== undefined ? '#' + p.atmoColor.toString(16).padStart(6, '0') : '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.clipped ? 4.5 : pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!pt.clipped && pr >= 9) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(p.name.slice(0, 8), pt.x, pt.y + 3);
      }
    }

    // 2. Surrounding Obstacles (Asteroids, Mines, Gates)
    for (const o of this.obstacles.obstacles) {
      if (!o.mesh) continue;
      const pt = proj(o.mesh.position, false);
      if (pt.clipped) continue;
      if (o.type === 'gate') {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.stroke();
      } else if (o.type === 'mine') {
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Hostile Enemies
    for (const e of this.combat.enemies) {
      if (!e.mesh) continue;
      const pt = proj(e.mesh.position, true);
      if (pt.dist > range * 1.8) continue;
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - 4.2);
      ctx.lineTo(pt.x + 3.6, pt.y + 3.2);
      ctx.lineTo(pt.x - 3.6, pt.y + 3.2);
      ctx.closePath();
      ctx.fill();
    }

    // 4. Own Parked Ship marker (when on foot / capsule / rover)
    if (frame.inSubVehicle) {
      const sp = proj(this.ship.root.position, true);
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bae6fd';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SHIP', sp.x, sp.y - 7);
    }

    // 5. Other Players & Bots (with short callsign labels)
    if (this.mp && this.mp.remotePlayers) {
      for (const entry of this.mp.remotePlayers.values()) {
        if (!entry.initialized) continue;
        const pt = proj(entry.visual.root.position, true);
        const colHex = '#' + entry.color.toString(16).padStart(6, '0');
        ctx.fillStyle = colHex;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.clipped ? 3.5 : 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const label = entry.name.replace(/^BOT-/, '').slice(0, 5);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        const ly = pt.y < 16 ? pt.y + 11 : pt.y - 7;
        ctx.fillText(label, pt.x, ly);
      }
    }

    // 6. Center Local Player Arrow (always points UP)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6.5);
    ctx.lineTo(cx + 4.8, cy + 4.8);
    ctx.lineTo(cx, cy + 2.2);
    ctx.lineTo(cx - 4.8, cy + 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  _updateNavWidgets() {
    if (this.state === 'menu' || this.state === 'gameover' || this.state === 'dying') return;
    const frame = this._getNavFrame();
    this._updatePlayerLocator(frame);
    this._drawTacticalMap(frame);
  }

  _triggerGameOver() {
    this.state = 'gameover';
    this.mouseFiring = false;
    const finalScore = Math.floor(this.score);
    const isNewRecord = finalScore > this.bestScore;
    if (isNewRecord) {
      this.bestScore = finalScore;
      localStorage.setItem('spaceshipz_best', String(this.bestScore));
    }

    this.el.hud.classList.add('hidden');
    this.el.boostVignette.classList.remove('active');
    this.el.reentryVignette.style.opacity = '0';
    this.audio.updateAtmosphere(false, 0, 0);
    this.el.newRecordBadge.classList.toggle('hidden', !isNewRecord);
    this.el.goScore.textContent = finalScore.toLocaleString();
    this.el.goKills.textContent = String(this.kills);
    this.el.goBest.textContent = this.bestScore.toLocaleString();
    this.el.goDistance.textContent = `${this.distance.toFixed(1)} KM`;
    this.el.gameoverScreen.classList.remove('hidden');
    this._syncUI();
  }

  _readInputs() {
    let yawInput = 0;
    let pitchInput = 0;
    let rollInput = 0;

    if (this.keys['KeyA'] || this.keys['ArrowLeft']) yawInput -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) yawInput += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) pitchInput += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) pitchInput -= 1;
    if (this.keys['KeyQ']) rollInput -= 1;
    if (this.keys['KeyE']) rollInput += 1;

    // Optional virtual flight-stick mouse steering (with small center deadzone)
    if (this.mouseSteer && yawInput === 0 && pitchInput === 0) {
      const mx = Math.abs(this.mouseNorm.x) > 0.08 ? this.mouseNorm.x : 0;
      const my = Math.abs(this.mouseNorm.y) > 0.08 ? this.mouseNorm.y : 0;
      yawInput = THREE.MathUtils.clamp(mx * 1.35, -1, 1);
      pitchInput = THREE.MathUtils.clamp(my * 1.35, -1, 1);
    }

    // Touch drag steering additive fallback
    if (this.touchDragging) {
      yawInput = THREE.MathUtils.clamp(yawInput + this.touchInput.x * 1.4, -1, 1);
      pitchInput = THREE.MathUtils.clamp(pitchInput + this.touchInput.y * 1.4, -1, 1);
    }

    if (this.invertY) pitchInput = -pitchInput;

    const wantBoost = !!(this.keys['Space'] || this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    const wantBrake = !!(this.keys['KeyZ'] || this.keys['ControlLeft'] || this.keys['ControlRight']);
    const wantFire = !!(this.mouseFiring || this.keys['KeyF'] || this.keys['KeyJ']);
    return { yawInput, pitchInput, rollInput, wantBoost, wantBrake, wantFire };
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      const t = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'puff') {
        const s = p.mesh.scale.x + p.growRate * dt;
        p.mesh.scale.set(s, s, 1);
        p.mat.opacity = t * 0.85;
      } else {
        p.mesh.rotation.x += 6.5 * dt;
        p.mesh.rotation.y += 5.2 * dt;
        p.mat.opacity = t;
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        sw.mat.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const prog = 1 - sw.life / sw.maxLife;
      const scale = 1 + prog * sw.maxScale;
      sw.mesh.scale.setScalar(scale);
      sw.mat.opacity = (1 - prog) * 0.65;
    }

    for (let i = this.flashLights.length - 1; i >= 0; i--) {
      const fl = this.flashLights[i];
      fl.life -= dt;
      if (fl.life <= 0) {
        this.scene.remove(fl.light);
        this.flashLights.splice(i, 1);
        continue;
      }
      fl.light.intensity = fl.peak * (fl.life / fl.maxLife);
    }

    // Update tumbling detached 3D ship pieces (wings, nose, tail fins)
    for (let i = this.detachedPieces.length - 1; i >= 0; i--) {
      const d = this.detachedPieces[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.detachedPieces.splice(i, 1);
        continue;
      }
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.angVel.x * dt;
      d.mesh.rotation.y += d.angVel.y * dt;
      d.mesh.rotation.z += d.angVel.z * dt;
      d.smokeTimer -= dt;
      if (d.smokeTimer <= 0) {
        d.smokeTimer = 0.085;
        this._spawnDamageSmoke(d.mesh.position);
      }
    }

    // Emit smoke/sparks from broken part sockets on the player's starfighter
    if (this.state === 'playing' && Math.random() < dt * 10) {
      const sockets = this.ship.getBrokenPartSockets();
      for (const s of sockets) this._spawnDamageSmoke(s);
    }
  }

  _updateCamera(dt, time) {
    if (this.state === 'onfoot') {
      this.ship.setFirstPersonVisibility(false);
      this._updateFootCamera(dt);
      return;
    }
    if (this.state === 'capsule' || this.state === 'rover') {
      this.ship.setFirstPersonVisibility(false);
      this._updateVehicleCamera(dt);
      return;
    }

    const targetBlend = this.cameraMode === 'first' ? 1 : 0;
    this.cameraBlend = THREE.MathUtils.lerp(this.cameraBlend, targetBlend, Math.min(1, dt * 8.5));
    if (Math.abs(this.cameraBlend - targetBlend) < 0.005) {
      this.cameraBlend = targetBlend;
    }

    if (this.state !== 'dying' && this.state !== 'gameover') {
      const showCockpit = this.cameraBlend > 0.62;
      this.ship.setFirstPersonVisibility(showCockpit);
    }

    this.ship.root.updateMatrixWorld(true);
    const shipPos = this.ship.root.position;
    const forward = this.ship.getForward();
    const up = this.ship.getUp();
    const right = this.ship.getRight();

    // ---------- Third-Person 3D Quaternion Chase Camera ----------
    if (this.state === 'menu') {
      const orbitPos = shipPos
        .clone()
        .addScaledVector(forward, -(7.6 + Math.cos(time * 0.45) * 0.8))
        .addScaledVector(right, Math.sin(time * 0.45) * 3.8)
        .addScaledVector(up, 2.3 + Math.sin(time * 0.7) * 0.35);
      this.chaseCamPos.lerp(orbitPos, Math.min(1, dt * 6));
      const lookTarget = shipPos.clone().addScaledVector(forward, 10);
      this._camLookMat.lookAt(this.chaseCamPos, lookTarget, up);
      this._camTargetQuat.setFromRotationMatrix(this._camLookMat);
      this.chaseCamQuat.slerp(this._camTargetQuat, Math.min(1, dt * 6));
    } else if (this.state === 'landed') {
      // Smooth orbital showcase around your parked starfighter on the planet surface!
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) this.landedOrbitAngle -= 1.3 * dt;
      else if (this.keys['KeyD'] || this.keys['ArrowRight']) this.landedOrbitAngle += 1.3 * dt;
      else this.landedOrbitAngle += 0.25 * dt;

      const angle = this.landedOrbitAngle;
      const orbitPos = shipPos
        .clone()
        .addScaledVector(forward, -Math.cos(angle) * 9.5)
        .addScaledVector(right, Math.sin(angle) * 9.5)
        .addScaledVector(up, 3.4);
      this.chaseCamPos.lerp(orbitPos, Math.min(1, dt * 5));
      const lookTarget = shipPos.clone().addScaledVector(up, 0.6);
      this._camLookMat.lookAt(this.chaseCamPos, lookTarget, up);
      this._camTargetQuat.setFromRotationMatrix(this._camLookMat);
      this.chaseCamQuat.slerp(this._camTargetQuat, Math.min(1, dt * 5));
    } else {
      const chaseDist = this.boosting ? 8.9 : 7.85;
      const desiredPos = shipPos
        .clone()
        .addScaledVector(forward, -chaseDist)
        .addScaledVector(up, 2.35 - this.ship.pitchVel * 0.28)
        .addScaledVector(right, -this.ship.yawVel * 0.42);
      this.chaseCamPos.lerp(desiredPos, Math.min(1, dt * 11));

      const lookTarget = shipPos.clone().addScaledVector(forward, 28);
      this._camLookMat.lookAt(this.chaseCamPos, lookTarget, up);
      this._camTargetQuat.setFromRotationMatrix(this._camLookMat);
      this.chaseCamQuat.slerp(this._camTargetQuat, Math.min(1, dt * 10.5));
    }

    // ---------- First-Person Cockpit Camera (True 3D Orientation) ----------
    this.ship.cockpitPivot.getWorldPosition(this._tmpFirstPos);
    if (this.boosting) {
      // Subtle G-force seat pushback under boost
      this._tmpFirstPos.addScaledVector(forward, -0.06);
    }
    const firstQuat = this.ship.root.quaternion;

    // Smooth cubic blend between Third-Person and First-Person in full 3D
    const t = this.cameraBlend;
    const smoothT = t * t * (3 - 2 * t);

    const finalPos = this.chaseCamPos.clone().lerp(this._tmpFirstPos, smoothT);
    const finalQuat = this.chaseCamQuat.clone().slerp(firstQuat, smoothT);

    // Micro-vibration during boost G-force, atmospheric re-entry buffeting, or impacts
    const boostJitter = this.boosting ? 0.032 : 0;
    const reentryJitter = this.reentryIntensity * 0.085;
    const totalShake = this.shakeIntensity + boostJitter + reentryJitter;
    if (totalShake > 0.004) {
      finalPos.addScaledVector(right, (Math.random() - 0.5) * totalShake);
      finalPos.addScaledVector(up, (Math.random() - 0.5) * totalShake);
      this.shakeIntensity *= Math.exp(-9 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.copy(finalPos);
    this.camera.quaternion.copy(finalQuat);

    // Dynamic FOV expansion during boost & slightly wider FOV in cockpit
    const baseFov = THREE.MathUtils.lerp(64, 74, smoothT);
    const targetFov = baseFov + (this.boosting ? 11 : 0);
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 6.5));
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    // Update 2D Cockpit HUD attitude indicator from real 3D pitch & roll
    if (
      this.cameraMode === 'first' &&
      (this.state === 'playing' ||
        this.state === 'vtol' ||
        this.state === 'landed' ||
        this.state === 'takeoff')
    ) {
      const rollDeg = -(this.ship.roll * 180) / Math.PI;
      const pitchDeg = (this.ship.pitch * 180) / Math.PI;
      const clampedPitchPx = THREE.MathUtils.clamp(pitchDeg * 1.2, -55, 55);
      this.el.horizonIndicator.style.transform = `translate(-50%, calc(-50% + ${clampedPitchPx}px)) rotate(${rollDeg}deg)`;
      this.el.hudPitch.textContent = `${pitchDeg >= 0 ? '+' : ''}${pitchDeg.toFixed(1)}°`;
      this.el.hudRoll.textContent = `${rollDeg >= 0 ? '+' : ''}${rollDeg.toFixed(1)}°`;
    }
  }

  _updateHUD() {
    this.el.score.textContent = Math.floor(this.score).toLocaleString();
    this.el.kills.textContent = String(this.kills);
    const effectiveMult = this.multiplier * (this.boosting ? 2 : 1);
    this.el.multiplier.textContent = `x${effectiveMult.toFixed(1)}`;
    this.el.speed.textContent = Math.round(this.currentSpeed * 2.1);
    this.el.distance.textContent = this.distance.toFixed(1);
    this.el.sector.textContent = this.env.getSectorInfo(this.sectorIndex).name;

    this.el.shieldText.textContent = `${Math.max(0, this.shields)} / ${this.maxShields}`;
    this.el.shieldPips.forEach((pip, idx) => {
      pip.classList.toggle('active', idx < this.shields && this.shields > 1);
      pip.classList.toggle('critical', idx < this.shields && this.shields === 1);
    });

    const weaponPct = Math.round(this.weaponEnergy);
    this.el.weaponText.textContent = this.weaponOverheated ? 'COOLING' : `${weaponPct}%`;
    this.el.weaponBar.style.width = `${weaponPct}%`;
    this.el.weaponBar.classList.toggle('overheated', this.weaponOverheated);

    const boostPct = Math.round(this.boostEnergy);
    this.el.boostText.textContent = `${boostPct}%`;
    this.el.boostBar.style.width = `${boostPct}%`;
    this.el.boostBar.classList.toggle('boosting', this.boosting);

    this._updateNavWidgets();
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.state === 'paused') {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.elapsedTime += dt;

    if (this.state === 'menu' || this.state === 'gameover') {
      // Live animated open-space background cruise
      this.ship.root.position.z -= 34 * dt;
      this.ship.root.position.x = Math.sin(this.elapsedTime * 0.7) * 1.8;
      this.ship.root.position.y = Math.cos(this.elapsedTime * 0.9) * 0.75;
      this.ship.root.quaternion.identity();
      this.ship.worldVelocity.set(0, 0, -34);
      this.ship.bodyPivot.rotation.set(
        -Math.sin(this.elapsedTime * 0.9) * 0.07,
        0,
        -Math.cos(this.elapsedTime * 0.7) * 0.14
      );
      this.planets.update(dt, this.ship.root.position);
      this._nearestPlanetInfo = this.planets.getNearestPlanet(this.ship.root.position);
      this.ship.updateCockpitTelemetry(1, 3, 3, false, dt, {
        speedKms: 72,
        shields: 3,
        maxShields: 3,
        weaponEnergy: 100,
        kills: 0,
        locked: false,
        nearestPlanet: this._nearestPlanetInfo,
        landed: false,
        radarBlips: this._buildRadarBlips(),
        time: this.elapsedTime,
      });

      this.env.update(dt, this.ship.root.position, this.ship.worldVelocity, false, 0, this.elapsedTime);
      this._updateParticles(dt);
      this._updateCamera(dt, this.elapsedTime);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'vtol' && this.activePlanet) {
      // ---------- Interactive Piloted VTOL Powered Landing ----------
      const { yawInput, pitchInput, rollInput, wantBoost, wantBrake } = this._readInputs();
      const planet = this.activePlanet;
      const shipPos = this.ship.root.position;
      const normal = shipPos.clone().sub(planet.pos).normalize();

      // Rotate tangential heading smoothly around local surface normal (A/D)
      if (Math.abs(yawInput) > 0.01) {
        const yawQuat = new THREE.Quaternion().setFromAxisAngle(normal, -yawInput * 1.45 * dt);
        this.vtolHeadingFwd.applyQuaternion(yawQuat);
      }
      // Keep heading strictly tangent to curved planet surface
      this.vtolHeadingFwd.addScaledVector(normal, -this.vtolHeadingFwd.dot(normal)).normalize();
      const tangentRight = new THREE.Vector3().crossVectors(this.vtolHeadingFwd, normal).normalize();

      // Horizontal glide steering over terrain (W/S forward/back, Q/E strafe)
      const desiredHoriz = new THREE.Vector3()
        .addScaledVector(this.vtolHeadingFwd, pitchInput * 36)
        .addScaledVector(tangentRight, rollInput * 28);
      this.vtolVel.lerp(desiredHoriz, Math.min(1, dt * 4.5));

      // Powered vertical descent / hover / climb control!
      const alt = shipPos.distanceTo(planet.pos) - planet.radius;
      let targetVSpeed = -3.6; // Gentle powered hover-settle when neutral
      if (wantBoost) {
        targetVSpeed = 24; // Fire VTOL climb thrusters!
      } else if (wantBrake) {
        // Controlled fast powered descent (flares softly below 12m for smooth touchdown)
        targetVSpeed = alt < 12 ? -6.5 : -22;
      } else if (alt < 10) {
        targetVSpeed = -2.8;
      }
      this.vtolVertSpeed = THREE.MathUtils.lerp(this.vtolVertSpeed, targetVSpeed, Math.min(1, dt * 5.2));

      // Integrate 3D position smoothly over curved planet sphere
      const totalVel = this.vtolVel.clone().addScaledVector(normal, this.vtolVertSpeed);
      shipPos.addScaledVector(totalVel, dt);
      this.ship.worldVelocity.copy(totalVel);
      this.currentSpeed = totalVel.length();

      // Smoothly level ship orientation parallel to the planetary horizon with gentle tilt into glide
      const newNormal = shipPos.clone().sub(planet.pos).normalize();
      const lookTarget = shipPos.clone().add(this.vtolHeadingFwd);
      const levelMat = new THREE.Matrix4().lookAt(shipPos, lookTarget, newNormal);
      const levelQuat = new THREE.Quaternion().setFromRotationMatrix(levelMat);
      this.ship.root.quaternion.slerp(levelQuat, Math.min(1, dt * 5.5));
      this.ship.bodyPivot.rotation.set(
        THREE.MathUtils.lerp(this.ship.bodyPivot.rotation.x, -pitchInput * 0.14, dt * 6),
        0,
        THREE.MathUtils.lerp(this.ship.bodyPivot.rotation.z, -rollInput * 0.18 - yawInput * 0.12, dt * 6)
      );

      // Animate roaring ventral VTOL hover plumes & swirl surface dust near ground
      const jetPower = wantBoost ? 1.55 : wantBrake ? 0.65 : 1.0;
      this.ship.setVtolJetsActive(true, jetPower, this.elapsedTime);
      this.audio.updateEngine(true, 0.28 + jetPower * 0.25, wantBoost);

      const newAlt = shipPos.distanceTo(planet.pos) - this.planets.groundRadiusAt(planet, shipPos);
      if (newAlt < 20 && Math.random() < dt * 18) {
        const groundPt = planet.pos.clone().addScaledVector(newNormal, planet.radius + 0.5);
        this._spawnBurst(groundPt, planet.atmoColor, 2, 7, false);
      }

      // Update VTOL Telemetry HUD
      this.el.vtolAlt.textContent = `${Math.max(0, Math.round(newAlt))} M`;
      this.el.vtolVSpeed.textContent = `${this.vtolVertSpeed >= 0 ? '+' : ''}${this.vtolVertSpeed.toFixed(1)} M/S`;
      this.el.vtolGSpd.textContent = `${Math.round(this.vtolVel.length())} M/S`;

      // Touchdown check (rests cleanly on top of the 3D displaced terrain surface!)
      if (newAlt <= 2.4) {
        if (this.vtolVertSpeed < -14) {
          // Hard landing physics: bounce back up with sparks/dust & shake!
          const slam = Math.abs(this.vtolVertSpeed);
          shipPos.copy(planet.pos).addScaledVector(newNormal, this.planets.groundRadiusAt(planet, shipPos) + 2.6);
          this.vtolVertSpeed = Math.max(5.5, slam * 0.42);
          this.vtolVel.multiplyScalar(0.62);
          this.shakeIntensity = Math.min(0.95, 0.35 + slam * 0.025);
          this.audio.playShieldHit();
          this._spawnBurst(shipPos, 0xf97316, 10, 9, false);
          this._spawnBurst(shipPos, planet.atmoColor, 12, 8, false);
          if (slam > 18 && this.ship.invulnTimer <= 0) {
            this.shields = Math.max(1, this.shields - 1);
            this.ship.invulnTimer = 0.9;
            this.showCallout(`HARD TOUCHDOWN (-${Math.round(slam)} M/S) · HOLD [SPACE] TO FLARE`, 'danger');
          } else {
            this.showCallout(`BOUNCED · SLOW DESCENT BELOW 14 M/S`, 'amber');
          }
          this._updateHUD();
          return;
        }
        shipPos.copy(planet.pos).addScaledVector(newNormal, this.planets.groundRadiusAt(planet, shipPos) + 2.3);
        this.ship.root.quaternion.copy(levelQuat);
        this.ship.bodyPivot.rotation.set(0, 0, 0);
        this._finishLanding();
        return;
      }

      // Climbing out of the planet's atmosphere seamlessly returns to orbital flight
      if (newAlt > planet.atmoHeight) {
        this._abortVtolToFlight();
        return;
      }

      this.reentryIntensity = 0;
      this.el.reentryVignette.style.opacity = '0';
      this.audio.updateAtmosphere(true, Math.max(0.2, 1 - newAlt / planet.atmoHeight), 0);

      this.planets.update(dt, shipPos);
      this._nearestPlanetInfo = this.planets.getNearestPlanet(shipPos);
      this.ship.updateCockpitTelemetry(this.boostEnergy / 100, this.shields, this.maxShields, wantBoost, dt, {
        speedKms: Math.round(this.currentSpeed * 2.1),
        shields: this.shields,
        maxShields: this.maxShields,
        weaponEnergy: this.weaponEnergy,
        kills: this.kills,
        locked: false,
        nearestPlanet: this._nearestPlanetInfo,
        vtol: true,
        landed: false,
        radarBlips: this._buildRadarBlips(),
        time: this.elapsedTime,
      });

      this.env.update(dt, shipPos, this.ship.worldVelocity, false, this.sectorIndex, this.elapsedTime, this._nearestPlanetInfo);
      this._updateParticles(dt);
      this._updateCamera(dt, this.elapsedTime);
      this._updateHUD();
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'takeoff' && this.activePlanet) {
      // ---------- Powered Vertical VTOL Liftoff Sequence ----------
      this.takeoffTimer += dt;
      const planet = this.activePlanet;
      const shipPos = this.ship.root.position;
      const climbSpeed = 24 + this.takeoffTimer * 44;

      // Climb vertically off the planetary surface while pitching nose smoothly skyward
      const fwd = this.ship.getForward();
      const climbVel = this.takeoffNormal
        .clone()
        .multiplyScalar(climbSpeed)
        .addScaledVector(fwd, this.takeoffTimer * 32);
      shipPos.addScaledVector(climbVel, dt);
      this.ship.worldVelocity.copy(climbVel);
      this.currentSpeed = climbVel.length();

      // Smoothly pitch nose up ~38° off the horizon during climb
      const pitchStep = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.48 * dt);
      this.ship.root.quaternion.multiply(pitchStep).normalize();

      this.ship.setVtolJetsActive(true, 1.65, this.elapsedTime);
      this.audio.updateEngine(true, 0.75, true);

      const alt = shipPos.distanceTo(planet.pos) - planet.radius;
      if (alt < 22 && Math.random() < dt * 22) {
        const groundPt = planet.pos.clone().addScaledVector(this.takeoffNormal, planet.radius + 0.5);
        this._spawnBurst(groundPt, planet.atmoColor, 3, 10, false);
      }

      if (alt > 16) {
        this.ship.setLandingGearDeployed(false);
      }

      this.planets.update(dt, shipPos);
      this._nearestPlanetInfo = this.planets.getNearestPlanet(shipPos);
      this.ship.updateCockpitTelemetry(1, this.shields, this.maxShields, true, dt, {
        speedKms: Math.round(this.currentSpeed * 2.1),
        shields: this.shields,
        maxShields: this.maxShields,
        weaponEnergy: this.weaponEnergy,
        kills: this.kills,
        locked: false,
        nearestPlanet: this._nearestPlanetInfo,
        vtol: false,
        landed: false,
        radarBlips: this._buildRadarBlips(),
        time: this.elapsedTime,
      });
      this.env.update(dt, shipPos, this.ship.worldVelocity, true, this.sectorIndex, this.elapsedTime, this._nearestPlanetInfo);
      this._updateParticles(dt);
      this._updateCamera(dt, this.elapsedTime);
      this._updateHUD();
      this.renderer.render(this.scene, this.camera);

      // Once clear of surface, hand flight control back inside the atmosphere so you fly up through the clouds into space!
      if (this.takeoffTimer >= 1.25 || alt >= 40) {
        this.state = 'playing';
        this.ship.setLandingGearDeployed(false);
        this.ship.setVtolJetsActive(false);
        this.planets.setLockedPlanet(null);
        this.activePlanet = null;
        this.currentSpeed = Math.max(this.baseSpeed * 0.85, 64);
        this.showCallout('CLIMBING THROUGH ATMOSPHERE', '');
        this._syncUI();
      }
      return;
    }

    if (this.state === 'capsule' || this.state === 'rover') {
      // ---------- Low-Altitude Flight Capsule / Surface Rover ----------
      if (this.state === 'capsule') this._updateCapsule(dt);
      else this._updateRover(dt);
      this.planets.update(dt, this.vehPos);
      this._nearestPlanetInfo = this.planets.getNearestPlanet(this.vehPos);
      const npv = this._nearestPlanetInfo;
      this.reentryIntensity = 0;
      this.el.reentryVignette.style.opacity = '0';
      this.audio.updateAtmosphere(true, npv && npv.inAtmosphere ? npv.atmoDepth * 0.55 : 0, 0);
      this.env.update(dt, this.vehPos, this.vehVel, false, this.sectorIndex, this.elapsedTime, npv);
      this._updateParticles(dt);
      this._updateCamera(dt, this.elapsedTime);
      this._updateHUD();
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'onfoot') {
      // ---------- EVA: walking on the planet surface ----------
      this._updateFoot(dt);
      this.planets.update(dt, this.footPos);
      this._nearestPlanetInfo = this.planets.getNearestPlanet(this.footPos);
      const npf = this._nearestPlanetInfo;
      this.reentryIntensity = 0;
      this.el.reentryVignette.style.opacity = '0';
      this.audio.updateAtmosphere(true, npf && npf.inAtmosphere ? npf.atmoDepth * 0.5 : 0, 0);
      this.env.update(dt, this.footPos, this.ship.worldVelocity, false, this.sectorIndex, this.elapsedTime, npf);
      this._updateParticles(dt);
      this._updateCamera(dt, this.elapsedTime);
      this._updateHUD();
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'landed') {
      // Parked on the planet surface — enjoy the view, inspect cockpit, or launch back to orbit!
      this.reentryIntensity = 0;
      this.el.reentryVignette.style.opacity = '0';
      this.audio.updateAtmosphere(false, 0, 0);
      this.planets.update(dt, this.ship.root.position);
      this._nearestPlanetInfo = this.planets.getNearestPlanet(this.ship.root.position);
      this.ship.updateCockpitTelemetry(1, this.shields, this.maxShields, false, dt, {
        speedKms: 0,
        shields: this.shields,
        maxShields: this.maxShields,
        weaponEnergy: 100,
        kills: this.kills,
        locked: false,
        nearestPlanet: this._nearestPlanetInfo,
        vtol: false,
        landed: true,
        radarBlips: this._buildRadarBlips(),
        time: this.elapsedTime,
      });
      this.env.update(dt, this.ship.root.position, this.ship.worldVelocity, false, this.sectorIndex, this.elapsedTime, this._nearestPlanetInfo);
      this._updateParticles(dt);
      this._updateCamera(dt, this.elapsedTime);
      this._updateNavWidgets();
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'dying') {
      this.deathTimer -= dt;
      this.env.update(
        dt,
        this.ship.root.position,
        this.ship.worldVelocity.clone().multiplyScalar(0.2),
        false,
        this.sectorIndex,
        this.elapsedTime
      );
      this._updateParticles(dt);
      this._updateCamera(dt, this.elapsedTime);
      this.renderer.render(this.scene, this.camera);
      if (this.deathTimer <= 0) {
        this._triggerGameOver();
      }
      return;
    }

    // ---------- Active Gameplay ('playing') ----------
    const { yawInput, pitchInput, rollInput, wantBoost, wantBrake, wantFire } = this._readInputs();

    // Boost energy logic
    if (wantBoost && this.boostEnergy > 4) {
      this.boosting = true;
      this.boostEnergy = Math.max(0, this.boostEnergy - 32 * dt);
      if (this.boostEnergy <= 0.5) this.boosting = false;
    } else {
      this.boosting = false;
      this.boostEnergy = Math.min(100, this.boostEnergy + 13.5 * dt);
    }
    this.el.boostVignette.classList.toggle('active', this.boosting);

    // Progressive speed ramp + Airbrake (Z/Ctrl) + Atmospheric low-altitude cruise damping
    const speedRamp = Math.min(72, this.distance * 1.45);
    let targetSpeed = (this.baseSpeed + speedRamp) * (this.boosting ? 1.52 : 1.0);
    if (this._nearestPlanetInfo && this._nearestPlanetInfo.altitude < 130 && !this.boosting) {
      // Naturally ease down to atmospheric cruising speed near giant planets
      const atmoEase = THREE.MathUtils.clamp(this._nearestPlanetInfo.altitude / 130, 0.42, 1.0);
      targetSpeed *= atmoEase;
    }
    if (wantBrake) {
      targetSpeed = Math.min(targetSpeed, 26); // Retro-thruster airbrake for low-altitude sightseeing
    }
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, targetSpeed, Math.min(1, dt * 4.5));

    // Distance & Score accumulation
    this.distance += (this.currentSpeed * dt) / 48;
    const scoreMult = this.multiplier * (this.boosting ? 2.0 : 1.0);
    this.score += this.currentSpeed * dt * 0.72 * scoreMult;

    // Multiplier decay timer
    if (this.multiplier > 1.0) {
      this.multiplierTimer -= dt;
      if (this.multiplierTimer <= 0) {
        this.multiplier = Math.max(1.0, +(this.multiplier - 0.5).toFixed(1));
        this.multiplierTimer = 2.8;
      }
    }

    // Sector progression every 16 km
    const newSector = Math.floor(this.distance / 16);
    if (newSector > this.sectorIndex) {
      this.sectorIndex = newSector;
      this.audio.playSectorUp();
      this.showCallout(this.env.getSectorInfo(this.sectorIndex).name, '');
    }

    // Update free-flying 3D ship first so weapons & camera use latest pose
    const isFirst = this.cameraMode === 'first';
    this.ship.update(dt, yawInput, pitchInput, rollInput, this.currentSpeed, this.boosting, isFirst, this.elapsedTime);

    // Stream infinite massive planets & enforce true atmospheric entry before VTOL landing!
    this.planets.update(dt, this.ship.root.position);
    this._nearestPlanetInfo = this.planets.getNearestPlanet(this.ship.root.position);
    if (this.lowAltWarnCooldown > 0) this.lowAltWarnCooldown -= dt;

    let targetReentry = 0;
    const np = this._nearestPlanetInfo;

    if (np && np.altitude < 720) {
      const altM = Math.max(0, Math.round(np.altitude));
      this.el.planetApproach.classList.remove('hidden');
      this.el.approachName.textContent = np.planet.name;
      this.el.approachAlt.textContent = `ALT ${altM} M`;

      if (np.inAtmosphere) {
        // Trigger one-shot atmospheric entry announcement
        if (!this.inAtmosphere || this.atmoPlanetId !== np.planet.id) {
          this.inAtmosphere = true;
          this.atmoPlanetId = np.planet.id;
          this.clearedAtmoCalloutDone = false;
          this.showCallout(`ENTERING ATMOSPHERE · ${np.planet.name}`, 'amber');
        }

        const inUpperReentry = np.atmoDepth < 0.38;
        const canVtol = np.atmoDepth >= 0.35;

        if (inUpperReentry) {
          // Fiery upper-atmosphere plasma re-entry!
          const speedFactor = THREE.MathUtils.clamp((this.currentSpeed - 20) / 55, 0.55, 1.0);
          const curve = 0.45 + 0.55 * Math.sin((np.atmoDepth / 0.38) * Math.PI);
          targetReentry = Math.min(1, curve * speedFactor);
          this.el.approachTag.textContent = 'RE-ENTRY · HEAT SHIELD ACTIVE';
          this.el.planetApproach.classList.add('reentry');
          this.el.planetApproach.classList.remove('ready');
          this.el.btnHudLand.classList.add('hidden');

          // Spawn glowing 3D re-entry plasma plumes streaming past nose & canopy
          if (Math.random() < dt * 42 * targetReentry) {
            this._spawnReentryPlasma(
              this.ship.root.position,
              this.ship.getForward(),
              this.ship.getRight(),
              this.ship.getUp()
            );
          }
        } else {
          // Inside lower atmosphere / cloud layer — VTOL landing unlocked!
          if (!this.clearedAtmoCalloutDone) {
            this.clearedAtmoCalloutDone = true;
            this.showCallout('IN ATMOSPHERE · VTOL LANDING READY [L]', 'emerald');
          }
          this.el.approachTag.textContent = 'IN ATMOSPHERE';
          this.el.planetApproach.classList.remove('reentry');
          this.el.planetApproach.classList.toggle('ready', canVtol);
          this.el.btnHudLand.classList.toggle('hidden', !canVtol);
        }

        // NO auto-rotation correction! Full manual control + realistic terrain crash physics.
        const grd = this.planets.groundRadiusAt(np.planet, this.ship.root.position);
        const agl = this.ship.root.position.distanceTo(np.planet.pos) - grd;
        if (agl <= 1.7) {
          const normal = this.ship.root.position.clone().sub(np.planet.pos).normalize();
          this._handleTerrainCrash(np.planet, normal, grd);
          if (this.state !== 'playing') {
            this.renderer.render(this.scene, this.camera);
            return;
          }
        } else if (agl < 24 && this.lowAltWarnCooldown <= 0) {
          this.showCallout('LOW ALTITUDE · PULL UP OR [L] VTOL', 'amber');
          this.lowAltWarnCooldown = 2.6;
        }
      } else {
        // Still in orbit / deep space — must physically fly into atmosphere first!
        if (this.inAtmosphere) {
          this.inAtmosphere = false;
          this.atmoPlanetId = null;
          this.clearedAtmoCalloutDone = false;
          this.showCallout('LEAVING ATMOSPHERE · ORBIT ACHIEVED', '');
        }
        this.el.approachTag.textContent = `ORBITAL APPROACH · ATMO < ${np.planet.atmoHeight}M`;
        this.el.planetApproach.classList.remove('reentry');
        this.el.planetApproach.classList.remove('ready');
        this.el.btnHudLand.classList.add('hidden');
      }
    } else {
      if (this.inAtmosphere) {
        this.inAtmosphere = false;
        this.atmoPlanetId = null;
        this.clearedAtmoCalloutDone = false;
        this.showCallout('LEAVING ATMOSPHERE · ORBIT ACHIEVED', '');
      }
      this.el.planetApproach.classList.add('hidden');
    }

    this.reentryIntensity = THREE.MathUtils.lerp(this.reentryIntensity, targetReentry, Math.min(1, dt * 5));
    this.el.reentryVignette.style.opacity = this.reentryIntensity.toFixed(3);
    this.audio.updateAtmosphere(
      true,
      np && np.inAtmosphere ? np.atmoDepth : 0,
      this.reentryIntensity
    );

    // Weapon capacitor, 3D forward target-lock & firing logic
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    const shipForward = this.ship.getForward();
    const lockedTarget = this.combat.findLockTarget(
      this.ship.root.position,
      shipForward,
      this.obstacles.obstacles
    );
    const hasLock = !!lockedTarget;
    this._lockedTarget = hasLock;
    this.ship.setSightLocked(hasLock);
    this.el.cockpitReticle.classList.toggle('locked', hasLock);

    this.ship.updateCockpitTelemetry(this.boostEnergy / 100, this.shields, this.maxShields, this.boosting, dt, {
      speedKms: Math.round(this.currentSpeed * 2.1),
      shields: this.shields,
      maxShields: this.maxShields,
      weaponEnergy: this.weaponEnergy,
      kills: this.kills,
      locked: hasLock,
      nearestPlanet: this._nearestPlanetInfo,
      landed: false,
      radarBlips: this._buildRadarBlips(),
      time: this.elapsedTime,
    });

    if (wantFire && !this.weaponOverheated && this.fireCooldown <= 0) {
      const cannons = this.ship.getCannonWorldPositions();
      if (cannons.length === 0) {
        if (this.lowAltWarnCooldown <= 0) {
          this.showCallout('BOTH WING CANNONS LOST · LAND TO REPAIR', 'amber');
          this.lowAltWarnCooldown = 2.4;
        }
      } else {
        this.combat.firePlayerWeapons(cannons, this.ship.root.position, shipForward, this.currentSpeed);
        if (this.mp) this.mp.sendFire(cannons, shipForward, this.currentSpeed + 230);
        this.ship.triggerMuzzleFlash();
        this.audio.playLaser();
        this.fireCooldown = 0.135;
        this.weaponEnergy = Math.max(0, this.weaponEnergy - 8.5);
        if (this.weaponEnergy <= 1) {
          this.weaponOverheated = true;
          this.audio.playOverheat();
        }
      }
    } else if (!wantFire || this.weaponOverheated) {
      const rechargeRate = this.weaponOverheated ? 42 : 34;
      this.weaponEnergy = Math.min(100, this.weaponEnergy + rechargeRate * dt);
      if (this.weaponOverheated && this.weaponEnergy >= 38) {
        this.weaponOverheated = false;
      }
    }

    // Update open-space environment (with planetary sky transition & re-entry streaks!)
    this.env.update(
      dt,
      this.ship.root.position,
      this.ship.worldVelocity,
      this.boosting,
      this.sectorIndex,
      this.elapsedTime,
      this._nearestPlanetInfo,
      this.reentryIntensity
    );

    // Pause spawning new deep-space obstacles & space enemies while flying inside a planet's atmosphere
    if (!this.inAtmosphere) {
      this.obstacles.update(
        dt,
        this.currentSpeed,
        this.ship,
        this.sectorIndex,
        this.difficulty,
        this.shields < this.maxShields,
        this.elapsedTime,
        {
          onHit: (pos) => this._handleHit(pos),
          onNearMiss: (pos) => this._handleNearMiss(pos),
          onGateBonus: (pos) => this._handleGateBonus(pos),
          onPickup: (type, pos) => this._handlePickup(type, pos),
        },
        this.planets
      );

      this.combat.update(
        dt,
        this.currentSpeed,
        this.ship,
        this.sectorIndex,
        this.difficulty,
        this.elapsedTime,
        this.obstacles,
        {
          onEnemyHit: (pos) => this._handleEnemyHit(pos),
          onEnemyKill: (info) => this._handleEnemyKill(info),
          onObstacleShot: (res) => this._handleObstacleShot(res),
          onEnemyFire: () => this.audio.playEnemyLaser(),
          onPlayerHit: (pos) => this._handleHit(pos),
          onNearMiss: (pos) => this._handleNearMiss(pos),
          onDamageSmoke: (pos) => this._spawnDamageSmoke(pos),
        }
      );
    }

    // Engine audio modulation
    const speedRatio = THREE.MathUtils.clamp((this.currentSpeed - 65) / 90, 0, 1);
    this.audio.updateEngine(true, speedRatio, this.boosting);

    if (this.mp) {
      const sendState =
        this.state !== 'menu' && this.state !== 'gameover' && this.state !== 'dying'
          ? this._buildMpLocalState()
          : null;
      this.mp.update(dt, sendState, this.elapsedTime);
    }

    this._updateParticles(dt);
    this._updateCamera(dt, this.elapsedTime);
    this._updateHUD();

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  if (typeof THREE === 'undefined') {
    document.body.innerHTML =
      '<div style="color:#fff;font-family:sans-serif;padding:40px;text-align:center;"><h2>Could not load Three.js</h2><p>Please check your internet connection and reload the page.</p></div>';
    return;
  }
  window.spaceShipZ = new SpaceShipZGame();
});
