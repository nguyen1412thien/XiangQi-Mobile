(function () {
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  const {
    ROWS,
    COLS,
    PIECE_INFO,
    createInitialBoard,
    cloneBoard,
    getLegalMoves,
    getLegalMovesForSquare,
    applyMove,
    isInCheck,
    toNotation,
    getRepetitionOutcome,
    toFEN,
    detectOpening,
  } = window.Xiangqi;

  const { chooseBestMove, evaluateMoveQuality, boardKey } = window.XiangqiAI;
  const { answerQuestion, reactToBadMove, localAnswer } = window.XiangqiCoach;
  const Sound = window.XiangqiSound;
  const Diorama = window.XiangqiDiorama;

  const boardSvg = document.getElementById('board-svg');
  const piecesLayer = document.getElementById('pieces-layer');
  const hintsLayer = document.getElementById('hints-layer');
  const forestAmbienceEl = document.getElementById('forest-ambience');
  const fxLayer = document.getElementById('fx-layer');
  const gameoverOverlay = document.getElementById('gameover-overlay');
  const coordsTop = document.getElementById('coords-top');
  const coordsBottom = document.getElementById('coords-bottom');
  const statusText = document.getElementById('status-text');
  const turnDot = document.getElementById('turn-dot');
  const openingTag = document.getElementById('opening-tag');
  const moveListEl = document.getElementById('move-list');
  const moveCountEl = document.getElementById('move-count');

  const playerSideSelect = document.getElementById('player-side');
  const aiLevelSelect = document.getElementById('ai-level');
  const pieceStyleSelect = document.getElementById('piece-style');
  const visualThemeSelect = document.getElementById('visual-theme');
  const phSceneWrap = document.getElementById('ph-scene-wrap');
  const phSceneSelect = document.getElementById('ph-scene');
  const dioramaBiomeWrap = document.getElementById('diorama-biome-wrap');
  const dioramaBiomeSelect = document.getElementById('diorama-biome');
  const dioramaBg = document.getElementById('diorama-bg');
  const dioramaFx = document.getElementById('diorama-fx');
  const btnNewGame = document.getElementById('btn-new-game');
  const btnResign = document.getElementById('btn-resign');

  const mobileLayout = window.matchMedia(
    '(max-width: 720px), (max-width: 1024px) and (max-height: 500px) and (pointer: coarse)'
  );
  const mobileChatPreview = document.getElementById('mobile-chat-preview');
  const mobileChatButton = document.querySelector('.mobile-chat-button');
  const chatMessagesEl = document.getElementById('chat-messages');
  const coachWelcome = chatMessagesEl.innerHTML;
  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');
  const btnToggleKey = document.getElementById('btn-toggle-key');
  const apiKeyBox = document.getElementById('api-key-box');
  const geminiKeyInput = document.getElementById('gemini-key-input');
  const btnSaveKey = document.getElementById('btn-save-key');

  const btnPvpLobby = document.getElementById('btn-pvp-lobby');
  const aiControlsGroup = document.getElementById('ai-controls-group');
  const chatPanelTitle = document.getElementById('chat-panel-title');
  const coachQuickRow = document.getElementById('coach-quick-row');
  const pvpQuickRow = document.getElementById('pvp-quick-row');
  const pvpClockBar = document.getElementById('pvp-clock-bar');
  const pvpClockRed = document.getElementById('pvp-clock-red');
  const pvpClockMove = document.getElementById('pvp-clock-move');
  const pvpClockBlack = document.getElementById('pvp-clock-black');

  const pvpModal = document.getElementById('pvp-modal');
  const btnClosePvp = document.getElementById('btn-close-pvp');
  const pvpSetupView = document.getElementById('pvp-setup-view');
  const pvpShareView = document.getElementById('pvp-share-view');
  const pvpHostSideSelect = document.getElementById('pvp-host-side');
  const pvpGameTimeSelect = document.getElementById('pvp-game-time');
  const pvpMoveTimeoutSelect = document.getElementById('pvp-move-timeout');
  const btnCreateRoom = document.getElementById('btn-create-room');
  const pvpJoinCodeInput = document.getElementById('pvp-join-code');
  const btnJoinRoom = document.getElementById('btn-join-room');
  const pvpRoomSummary = document.getElementById('pvp-room-summary');
  const pvpShareLinkInput = document.getElementById('pvp-share-link');
  const btnCopyLink = document.getElementById('btn-copy-link');
  const pvpRoomCodeEl = document.getElementById('pvp-room-code');
  const btnCopyCode = document.getElementById('btn-copy-code');
  const pvpQrBox = document.getElementById('pvp-qr-box');
  const pvpLobbyStatus = document.getElementById('pvp-lobby-status');
  const btnLeaveRoom = document.getElementById('btn-leave-room');
  const pvpModalError = document.getElementById('pvp-modal-error');

  let gameMode = 'ai'; // 'ai' | 'local' | 'pvp'
  function getControllableSide() {
    return gameMode === 'local' ? turn : playerSide;
  }
  function canInteractWithBoard() {
    if (gameOver || aiThinking || viewPly !== null) return false;
    if (gameMode === 'pvp') return Boolean(pvpRoom && pvpRoom.status === 'playing' && turn === playerSide);
    if (gameMode === 'local') return true;
    return turn === playerSide;
  }
  const PVP_SERVER_URL = 'https://xiangqi-server-uwks.onrender.com';
  const pvpUrl = (path) => `${PVP_SERVER_URL}${path}`;

  let pvpRoomId = null;
  let pvpToken = null;
  let pvpSeat = null;
  let pvpRematchRequest = null;
  let pvpRematchError = '';
  let pvpRematchTimer = null;
  const pvpRematch = document.getElementById('pvp-rematch');
  const pvpRematchStatus = document.getElementById('pvp-rematch-status');
  const pvpRematchErrorEl = document.getElementById('pvp-rematch-error');
  const pvpRematchButtons = pvpRematch.querySelectorAll('[data-rematch]');
  let pvpRoom = null;
  let pendingPvpMove = null;
  let pvpEventSource = null;
  let pvpClockTimer = null;
  let pvpEndReason = null;
  let pvpRenderedChatIds = new Set();

  function resolvePlayerSide(choice) {
    if (choice === 'r' || choice === 'b') return choice;
    return Math.random() < 0.5 ? 'r' : 'b';
  }

  let board = createInitialBoard();
  let turn = 'r';
  const savedSide = localStorage.getItem('xiangqi_player_side');
  if (savedSide === 'r' || savedSide === 'b' || savedSide === 'random') playerSideSelect.value = savedSide;
  let playerSide = resolvePlayerSide(playerSideSelect.value);
  function getSelectedAILevel(fromStorage = false) {
    const src = fromStorage
      ? localStorage.getItem('xiangqi_ai_level') || aiLevelSelect?.value || '5'
      : aiLevelSelect?.value || localStorage.getItem('xiangqi_ai_level') || '5';
    const raw = Number(src);
    return Math.max(1, Math.min(10, Math.round(raw || 5)));
  }
  let aiLevel = getSelectedAILevel(true);
  if (aiLevelSelect) {
    aiLevelSelect.value = String(aiLevel);
  }
  let selected = null;
  let legalHints = [];
  let suggestedMove = null;
  let history = []; // { boardBefore, move, side, notation, captured, inCheck }
  let gameResult = null;
  let chatHistory = []; // { role, text }
  let gameOver = false;
  let resignedSide = null;
  let hasAutoSavedFinishedGame = false;
  let aiThinking = false;
  let dragState = null;
  let suppressNextClick = false;
  let pendingSlideMove = null;
  let pendingImpactMove = null;
  let onSlideImpact = null;
  let viewPly = null; // null = đang ở nước mới nhất (live); 0..history.length = đang xem lại
  let overlayDismissed = false;
  let showsRematchChoices = false;
  let replayTimer = null;
  let pieceStyle = localStorage.getItem('xiangqi_piece_style') || 'calligraphy';
  if (pieceStyleSelect) pieceStyleSelect.value = pieceStyle;
  let visualTheme = localStorage.getItem('xiangqi_visual_theme') || 'classic';
  if (!['classic', 'pixel', 'paper-map', 'nulltale', 'forest'].includes(visualTheme)) {
    visualTheme = 'classic';
    localStorage.setItem('xiangqi_visual_theme', visualTheme);
  }
  document.body.dataset.theme = visualTheme;
  if (visualThemeSelect) visualThemeSelect.value = visualTheme;
  let phScene = localStorage.getItem('xiangqi_ph_scene') || '1';
  let dioramaBiome = localStorage.getItem('xiangqi_diorama_biome') || 'mountain-top';
  function initForestAmbience() {
    const scene = window.XiangqiForestScene;
    if (visualTheme !== 'forest' || !scene || !forestAmbienceEl || forestAmbienceEl.childElementCount) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const trees = new Set(['oak', 'pine', 'ruin_tree_gold', 'pa_tree_lg', 'pa_tree_md']);
    const tappingRocks = new Set([
      'rock_sm', 'rock_lg', 'gl_rocks', 'pa_boulder', 'pa_pebble1', 'pa_pebble2', 'ruin_block',
    ]);

    function animatePlant(hitArea, crown, isTree) {
      hitArea.classList.add('forest-interactive');
      function sway(event, strength, duration) {
        if (reducedMotion.matches) return;
        const direction = event.offsetX < hitArea.offsetWidth / 2 ? -1 : 1;
        const active = crown.getAnimations().find((animation) => animation.id === 'forest-tree-rustle');
        if (active && event.type === 'pointerenter') return;
        active?.cancel();
        const shake = crown.animate(
          [0, 1, -0.55, 0.22, 0].map((part) => ({ transform: `skewX(${part * strength * direction}deg)` })),
          { duration, easing: 'ease-out' }
        );
        shake.id = 'forest-tree-rustle';
      }
      hitArea.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'touch') sway(event, isTree ? 0.24 : 1.1, 530);
      });
      hitArea.addEventListener('click', (event) => sway(event, isTree ? 0.65 : 3.1, 740));
    }

    function startleAnimal(element, species, width, x, y) {
      element.classList.add('forest-interactive');
      element.addEventListener('click', () => {
        if (element.getAnimations().some((animation) => animation.id === 'forest-animal-flee')) return;
        const direction = x + 8 < width / 2 ? -1 : 1;
        const flying = species === 'bird' || species.startsWith('butterfly');
        const distance = species === 'frog' ? 21 : 38;
        const nextX = Math.min(width - 18, Math.max(2, x + direction * distance));
        const nextY = flying ? Math.max(2, y - 28) : y;
        const dx = (nextX - x) / 16 * 100;
        const dy = (nextY - y) / 16 * 100;
        const lift = flying ? 16 : species === 'frog' ? 44 : 20;
        const movement = element.animate([
          { translate: '0 0' },
          { translate: `${dx * 0.25}% ${dy * 0.25 - lift}%` },
          { translate: `${dx * 0.5}% ${dy * 0.5}%` },
          { translate: `${dx * 0.75}% ${dy * 0.75 - lift}%` },
          { translate: `${dx}% ${dy}%` },
        ], { duration: reducedMotion.matches ? 0 : 480, fill: 'forwards' });
        movement.id = 'forest-animal-flee';
        movement.onfinish = () => {
          x = nextX;
          y = nextY;
          element.style.left = `${x / width * 100}%`;
          element.style.top = `${y / 576 * 100}%`;
          if (!flying) element.style.zIndex = String(y + 16);
          movement.cancel();
        };
      });
    }

    const addProps = (list, width, height, layoutClass) => {
      list.forEach(([name, x, y, spriteWidth, spriteHeight, footY, sway, rootX, rootY], i) => {
        const img = document.createElement('img');
        img.src = `assets/forest/fx/${name}.png?v=4`;
        img.alt = '';
        img.draggable = false;
        const isTree = trees.has(name);
        const isCampfire = name === 'gl_campfire';
        const prop = sway || isCampfire ? document.createElement('div') : img;
        prop.className = `forest-world-prop ${layoutClass}`;
        prop.style.left = `${x / width * 100}%`;
        prop.style.top = `${y / height * 100}%`;
        prop.style.width = `${spriteWidth / width * 100}%`;
        prop.style.height = `${spriteHeight / height * 100}%`;
        prop.style.zIndex = String(footY);
        if (isCampfire) {
          img.className = 'forest-campfire-base';
          const fire = document.createElement('span');
          fire.className = 'forest-campfire-fx';
          const flame = document.createElement('span');
          flame.className = 'forest-flame';
          fire.appendChild(flame);
          [0, 1, 2, 3].forEach((index) => {
            const ember = document.createElement('span');
            ember.className = 'forest-ember';
            ember.style.setProperty('--ember-drift', `${35 + index * 32}%`);
            ember.style.animationDelay = `${-index * 0.49}s`;
            fire.appendChild(ember);
          });
          prop.append(img, fire);
        }
        if (sway) {
          const fixedHeight = Math.max(2, Math.round(spriteHeight * (isTree ? 0.12 : 0.22)));
          const rootLine = (rootY - fixedHeight) / spriteHeight * 100;
          prop.style.setProperty('--forest-root-line', `${rootLine}%`);
          const roots = img.cloneNode();
          roots.className = 'forest-plant-roots';
          img.className = 'forest-plant-crown forest-sway-prop';
          img.style.transformOrigin = `${rootX / spriteWidth * 100}% var(--forest-root-line)`;
          prop.style.setProperty('--sway-dur', `${4.2 + (i % 5) * 0.55}s`);
          prop.style.setProperty('--sway-delay', `${-((i * 0.73) % 4.5)}s`);

          const hitArea = document.createElement('span');
          hitArea.className = 'forest-plant-hit';
          hitArea.style.clipPath = scene.plantHits[name];
          prop.append(roots, img, hitArea);
          animatePlant(hitArea, img, isTree);
        }
        if (tappingRocks.has(name)) {
          img.classList.add('forest-interactive');
          img.addEventListener('click', () => Sound.playForestStoneTap());
        }
        forestAmbienceEl.appendChild(prop);
      });
    };
    addProps(scene.landscape, 960, 576, 'desktop-only');
    addProps(scene.portrait, 448, 576, 'portrait-only');

    // Ánh nước nằm trong lòng hồ, phía dưới lau sậy.
    [
      { x: 684, y: 258, width: 960, layout: 'desktop-only' },
      { x: 350, y: 492, width: 448, layout: 'portrait-only' },
    ].forEach((spot) => {
      const sh = document.createElement('div');
      sh.className = `forest-water-shimmer ${spot.layout}`;
      sh.style.left = `${spot.x / spot.width * 100}%`;
      sh.style.top = `${spot.y / 576 * 100}%`;
      sh.style.width = `${48 / spot.width * 100}%`;
      sh.style.height = `${34 / 576 * 100}%`;
      forestAmbienceEl.appendChild(sh);
    });

    [
      { x: 675, y: 244, size: 74, width: 960, layout: 'desktop-only' },
      { x: 345, y: 481, size: 61, width: 448, layout: 'portrait-only' },
    ].forEach(({ x, y, size, width, layout }) => {
      const water = document.createElement('div');
      water.className = `forest-pond-surface forest-interactive ${layout}`;
      water.style.left = `${x / width * 100}%`;
      water.style.top = `${y / 576 * 100}%`;
      water.style.width = `${size / width * 100}%`;
      water.style.height = `${size / 576 * 100}%`;
      water.addEventListener('click', (event) => {
        const ripple = document.createElement('span');
        ripple.className = 'forest-ripple';
        ripple.style.left = `${event.offsetX}px`;
        ripple.style.top = `${event.offsetY}px`;
        ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
        ripple.addEventListener('animationcancel', () => ripple.remove(), { once: true });
        water.appendChild(ripple);
      });
      forestAmbienceEl.appendChild(water);
    });

    // Các vệt gió đi qua bìa rừng, phía dưới các lớp cây.
    [[8, 26, 0], [68, 46, -3.2], [14, 78, -5.4], [73, 17, -1.7]].forEach(([x, y, delay]) => {
      const gust = document.createElement('span');
      gust.className = 'forest-wind';
      gust.style.left = `${x}%`;
      gust.style.top = `${y}%`;
      gust.style.animationDelay = `${delay}s`;
      forestAmbienceEl.appendChild(gust);
    });

    // Đom đóm rừng bay nhẹ
    const fireflies = [
      [18, 22], [28, 62], [12, 74], [74, 24], [84, 48],
      [70, 72], [32, 16], [66, 84], [24, 44], [80, 78],
    ];
    fireflies.forEach(([lx, ty], i) => {
      const ff = document.createElement('span');
      ff.className = 'forest-firefly';
      ff.style.left = `${lx}%`;
      ff.style.top = `${ty}%`;
      ff.style.setProperty('--ff-dur', `${5.8 + (i % 4) * 1.1}s`);
      ff.style.setProperty('--ff-delay', `${-((i * 0.9) % 5).toFixed(2)}s`);
      forestAmbienceEl.appendChild(ff);
    });

    // Sinh vật rừng: bướm bay quanh hoa, ếch bên hồ, chim trên bệ đá, thỏ trên bãi cỏ
    const butterflies = [
      { src: 'butterfly_gold', x: 256, y: 472, dur: '7.4s', delay: '-0.8s' },
      { src: 'butterfly_blue', x: 176, y: 222, dur: '8.2s', delay: '-3.1s' },
      { src: 'butterfly_gold', x: 642, y: 164, dur: '6.9s', delay: '-1.9s' },
    ];
    butterflies.forEach((b) => {
      const wrap = document.createElement('div');
      wrap.className = 'forest-creature forest-creature-butterfly desktop-only';
      wrap.style.left = `${(b.x / 960) * 100}%`;
      wrap.style.top = `${(b.y / 576) * 100}%`;
      wrap.style.width = `${(16 / 960) * 100}%`;
      wrap.style.height = `${(16 / 576) * 100}%`;
      wrap.style.setProperty('--fly-dur', b.dur);
      wrap.style.setProperty('--fly-delay', b.delay);
      const img = document.createElement('img');
      img.src = `assets/forest/fx/${b.src}.png`;
      img.alt = '';
      img.draggable = false;
      wrap.appendChild(img);
      startleAnimal(wrap, b.src, 960, b.x, b.y);
      forestAmbienceEl.appendChild(wrap);
    });

    const critters = [
      { src: 'frog', x: 663, y: 246, dur: '4.6s', delay: '-0.6s', cls: 'desktop-only' },
      { src: 'frog', x: 726, y: 311, dur: '5.3s', delay: '-2.7s', cls: 'desktop-only' },
      { src: 'bird', x: 287, y: 60, dur: '3.9s', delay: '-1.2s', cls: 'desktop-only' },
      { src: 'bird', x: 803, y: 154, dur: '4.5s', delay: '-2.1s', cls: 'desktop-only' },
      { src: 'rabbit', x: 214, y: 476, dur: '4.8s', delay: '-1.5s', cls: 'desktop-only' },
      { src: 'rabbit', x: 804, y: 358, dur: '5.5s', delay: '-3.4s', cls: 'desktop-only' },
      { src: 'butterfly_gold', x: 38, y: 112, dur: '7.2s', delay: '-1.1s', cls: 'portrait-only', isFly: true },
      { src: 'frog', x: 332, y: 500, dur: '4.7s', delay: '-1.8s', cls: 'portrait-only' },
    ];
    critters.forEach((c) => {
      const W = c.cls === 'portrait-only' ? 448 : 960;
      const H = 576;
      if (c.isFly) {
        const wrap = document.createElement('div');
        wrap.className = `forest-creature forest-creature-butterfly ${c.cls}`;
        wrap.style.left = `${(c.x / W) * 100}%`;
        wrap.style.top = `${(c.y / H) * 100}%`;
        wrap.style.width = `${(16 / W) * 100}%`;
        wrap.style.height = `${(16 / H) * 100}%`;
        wrap.style.setProperty('--fly-dur', c.dur);
        wrap.style.setProperty('--fly-delay', c.delay);
        const img = document.createElement('img');
        img.src = `assets/forest/fx/${c.src}.png`;
        img.alt = '';
        img.draggable = false;
        wrap.appendChild(img);
        startleAnimal(wrap, c.src, W, c.x, c.y);
        forestAmbienceEl.appendChild(wrap);
      } else {
        const img = document.createElement('img');
        img.src = `assets/forest/fx/${c.src}.png`;
        img.alt = '';
        img.draggable = false;
        img.className = `forest-creature forest-creature-hop ${c.cls}`;
        img.style.left = `${(c.x / W) * 100}%`;
        img.style.top = `${(c.y / H) * 100}%`;
        img.style.width = `${(16 / W) * 100}%`;
        img.style.height = `${(16 / H) * 100}%`;
        img.style.zIndex = String(Math.round(c.y + 16));
        img.style.setProperty('--hop-dur', c.dur);
        img.style.setProperty('--hop-delay', c.delay);
        startleAnimal(img, c.src, W, c.x, c.y);
        forestAmbienceEl.appendChild(img);
      }
    });
  }
  initForestAmbience();

  function syncMetaThemeColor() {
    const meta = document.getElementById('meta-theme-color');
    const themeBg = getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#161512';
    const barColor = visualTheme === 'forest' ? '#24321c' : themeBg;
    document.documentElement.style.backgroundColor = themeBg;
    if (meta) meta.setAttribute('content', barColor);
  }
  syncMetaThemeColor();

  function applyPhScene() {
    if (phSceneSelect) phSceneSelect.value = phScene;
    if (phSceneWrap) phSceneWrap.classList.toggle('hidden', visualTheme !== 'pixelhouse');
    document.body.style.setProperty('--ph-bg', `url("assets/ph-${phScene}.gif")`);
  }
  function applyDioramaState() {
    if (dioramaBiomeSelect) dioramaBiomeSelect.value = dioramaBiome;
    if (dioramaBiomeWrap) dioramaBiomeWrap.classList.toggle('hidden', visualTheme !== 'diorama');
    document.body.dataset.biome = dioramaBiome;
    if (Diorama) {
      if (visualTheme === 'diorama') {
        Diorama.start(dioramaBg, dioramaFx, dioramaBiome, playerSide === 'b');
      } else {
        Diorama.stop();
      }
    }
  }
  applyPhScene();
  applyDioramaState();
  Sound.setProfile(visualTheme === 'han-chu' || visualTheme === 'diorama' ? 'stone' : 'wood');
  let geminiApiKey = localStorage.getItem('xiangqi_gemini_key') || '';
  if (geminiKeyInput && geminiApiKey) geminiKeyInput.value = geminiApiKey;

  // Tọa độ chuẩn trên viewBox 540x600: mỗi ô 60x60, tâm (30 + c*60, 30 + r*60)
  // Khi người chơi cầm Đen ('b'), lật bàn cờ 180 độ để quân Đen nằm ở phía dưới
  function posPercent(r, c) {
    const flipped = playerSide === 'b';
    const sr = flipped ? 9 - r : r;
    const sc = flipped ? 8 - c : c;
    const x = ((30 + sc * 60) / 540) * 100;
    const y = ((30 + sr * 60) / 600) * 100;
    return { x, y };
  }

  function drawBoardSVG() {
    const lines = [];
    const isMountainTop = visualTheme === 'diorama' && dioramaBiome === 'mountain-top';
    const lc = isMountainTop ? '#2a2214' : 'var(--board-line, #4e3518)';

    // Lớp nền nghệ thuật riêng cho Mountain Top: ô đất nâu/cỏ đan xen + hàng rào gỗ pixel bao quanh (đồng bộ chessboard.png)
    if (isMountainTop) {
      const soilSquares = [];
      for (let r = 0; r < ROWS - 1; r++) {
        for (let c = 0; c < COLS - 1; c++) {
          if (r === 4) continue; // Hàng sông để trống tự nhiên như lối cỏ giữa trận
          const x = 30 + c * 60;
          const y = 30 + r * 60;
          const isSoil = (r + c) % 2 === 1;
          if (isSoil) {
            soilSquares.push(`
              <g>
                <rect x="${x + 4}" y="${y + 4}" width="52" height="52" rx="4" fill="#6b5822" fill-opacity="0.88" stroke="#4c3d16" stroke-width="1.2"/>
                <rect x="${x + 6}" y="${y + 6}" width="48" height="4" fill="#524217" fill-opacity="0.6"/>
                <path d="M${x + 10},${y + 4} l3,-3 l3,3 M${x + 26},${y + 4} l3,-3 l3,3 M${x + 42},${y + 4} l3,-3 l3,3" fill="none" stroke="#98a22f" stroke-width="1.6"/>
                <path d="M${x + 12},${y + 56} l3,3 l3,-3 M${x + 30},${y + 56} l3,3 l3,-3 M${x + 44},${y + 56} l3,3 l3,-3" fill="none" stroke="#859027" stroke-width="1.5"/>
              </g>
            `);
          } else {
            soilSquares.push(`
              <g opacity="0.72">
                <rect x="${x + 2}" y="${y + 2}" width="56" height="56" rx="3" fill="#828c28" fill-opacity="0.34"/>
                <path d="M${x + 16},${y + 22} l3,-4 l2,4 M${x + 38},${y + 38} l3,-4 l2,4" fill="none" stroke="#626b1d" stroke-width="1.4"/>
              </g>
            `);
          }
        }
      }

      // Hàng rào gỗ pixel 2.5D bao quanh bàn cờ (có khoảng hở hai bên & góc giống demo Mountain Top)
      const drawPost = (px, py) => `
        <g>
          <rect x="${px - 3}" y="${py + 10}" width="10" height="4" fill="rgba(0,0,0,0.28)"/>
          <rect x="${px}" y="${py}" width="7" height="13" fill="#7c4b29" stroke="#1b140d" stroke-width="1.3"/>
          <rect x="${px + 1}" y="${py + 1}" width="5" height="3" fill="#b47949"/>
          <rect x="${px + 1}" y="${py + 4}" width="2" height="7" fill="#9a6239"/>
        </g>
      `;
      const drawHSegment = (x1, x2, y) => {
        const posts = [];
        for (let px = x1; px <= x2; px += 36) posts.push(drawPost(px, y));
        return `
          <g>
            <rect x="${x1 + 2}" y="${y + 5}" width="${x2 - x1}" height="4" fill="#6f4324" stroke="#1b140d" stroke-width="1.2"/>
            <rect x="${x1 + 2}" y="${y + 5}" width="${x2 - x1}" height="1.5" fill="#9e643b"/>
            ${posts.join('')}
          </g>
        `;
      };
      const drawVSegment = (x, y1, y2) => {
        const posts = [];
        for (let py = y1; py <= y2; py += 42) posts.push(drawPost(x, py));
        return `
          <g>
            <rect x="${x + 2}" y="${y1 + 4}" width="3" height="${y2 - y1 + 4}" fill="#623a1f" stroke="#1b140d" stroke-width="1.1"/>
            ${posts.join('')}
          </g>
        `;
      };

      lines.push(`
        <!-- Ô đất nâu / cỏ đan xen trực tiếp trên mặt cao nguyên -->
        <g id="mt-board-tiles">${soilSquares.join('')}</g>
        <!-- Đường cỏ nhẹ ở hàng Sở Hà - Hán Giới -->
        <rect x="26" y="272" width="488" height="56" rx="4" fill="#8f9830" fill-opacity="0.28"/>
        <!-- Hàng rào gỗ bao quanh bàn cờ -->
        <g id="mt-fence">
          ${drawHSegment(24, 168, 5)}
          ${drawHSegment(364, 508, 5)}
          ${drawHSegment(24, 168, 581)}
          ${drawHSegment(364, 508, 581)}
          ${drawVSegment(6, 20, 230)}
          ${drawVSegment(6, 354, 564)}
          ${drawVSegment(527, 20, 230)}
          ${drawVSegment(527, 354, 564)}
        </g>
      `);
    } else if (visualTheme === 'nulltale') {
      const ntTiles = [];
      for (let r = 0; r < ROWS - 1; r++) {
        for (let c = 0; c < COLS - 1; c++) {
          if (r === 4) continue;
          const x = 30 + c * 60;
          const y = 30 + r * 60;
          const fill = (r + c) % 2 === 0 ? '#3a222d' : '#252d38';
          ntTiles.push(`<rect x="${x + 2}" y="${y + 2}" width="56" height="56" fill="${fill}" fill-opacity="0.45"/>`);
        }
      }
      lines.push(`
        <g id="nt-board-tiles">${ntTiles.join('')}</g>
        <rect x="24" y="270" width="492" height="60" fill="#18121a" fill-opacity="0.72"/>
      `);
    } else if (visualTheme === 'han-chu' || visualTheme === 'diorama') {
      // Lớp nền nghệ thuật cho Cổ điển (Hán Sở Phân Tranh) & các biome Diorama khác: phiến đá cổ, vết nứt, rêu phong & sông lấp lánh
      lines.push(`
        <defs>
          <filter id="stoneGrain" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="7" result="noise"/>
            <feColorMatrix type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.26  0 0 0 0 0.23  0 0 0 0.14 0" in="noise" result="coloredNoise"/>
            <feComposite in="coloredNoise" in2="SourceGraphic" operator="over"/>
          </filter>
          <linearGradient id="hanRiverGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#1d3b42" stop-opacity="0.88"/>
            <stop offset="50%" stop-color="#2c5860" stop-opacity="0.78"/>
            <stop offset="100%" stop-color="#1d3b42" stop-opacity="0.88"/>
          </linearGradient>
        </defs>
        <!-- Vân đá cổ -->
        <rect x="0" y="0" width="540" height="600" fill="transparent" filter="url(#stoneGrain)"/>
        <!-- Khe ghép phiến đá -->
        <line x1="180" y1="0" x2="180" y2="270" stroke="#363934" stroke-width="1.2" stroke-opacity="0.45"/>
        <line x1="360" y1="330" x2="360" y2="600" stroke="#363934" stroke-width="1.2" stroke-opacity="0.45"/>
        <!-- Vết nứt đá tự nhiên -->
        <path d="M24,78 L58,92 L82,118 L108,125 M516,160 L480,174 L462,202 M24,492 L64,475 L88,452 M516,428 L475,442 L454,468 L430,474" fill="none" stroke="#2c2f2a" stroke-width="1.4" stroke-opacity="0.65" stroke-linecap="round"/>
        <path d="M26,79 L60,93 L84,119" fill="none" stroke="#9ea29a" stroke-width="0.7" stroke-opacity="0.35"/>
        <!-- Rêu phong mọc ở viền và kẽ đá -->
        <g fill="#3f5d38" fill-opacity="0.68">
          <ellipse cx="32" cy="34" rx="22" ry="14"/>
          <ellipse cx="52" cy="24" rx="14" ry="8"/>
          <ellipse cx="508" cy="30" rx="20" ry="12"/>
          <ellipse cx="492" cy="574" rx="24" ry="12"/>
          <ellipse cx="36" cy="568" rx="18" ry="12"/>
          <ellipse cx="26" cy="266" rx="16" ry="9"/>
          <ellipse cx="514" cy="334" rx="16" ry="9"/>
        </g>
        <g fill="#587a4a" fill-opacity="0.48">
          <circle cx="44" cy="40" r="8"/>
          <circle cx="500" cy="40" r="7"/>
          <circle cx="46" cy="560" r="7"/>
          <circle cx="496" cy="562" r="9"/>
          <circle cx="62" cy="94" r="5"/>
          <circle cx="476" cy="176" r="5"/>
        </g>
        <!-- Sông Sở Hà - Hán Giới lấp lánh chuyển động nhẹ -->
        <rect x="24" y="270" width="492" height="60" fill="url(#hanRiverGrad)"/>
        <g class="han-river-wave">
          <path d="M32,286 Q76,279 120,286 T208,286 T296,286 T384,286 T472,286" fill="none" stroke="#a7d7dc" stroke-width="1.3" stroke-opacity="0.45"/>
          <path d="M56,314 Q100,321 144,314 T232,314 T320,314 T408,314 T496,314" fill="none" stroke="#a7d7dc" stroke-width="1.2" stroke-opacity="0.4"/>
          <line x1="88" y1="298" x2="124" y2="298" stroke="#e0f2fe" stroke-width="1.5" stroke-opacity="0.45" stroke-linecap="round"/>
          <line x1="252" y1="302" x2="296" y2="302" stroke="#e0f2fe" stroke-width="1.5" stroke-opacity="0.5" stroke-linecap="round"/>
          <line x1="410" y1="296" x2="452" y2="296" stroke="#e0f2fe" stroke-width="1.5" stroke-opacity="0.4" stroke-linecap="round"/>
        </g>
      `);
    }
    // Đường ngang (10)
    const gridLines = [];
    for (let r = 0; r < ROWS; r++) {
      const y = 30 + r * 60;
      gridLines.push(`<line x1="30" y1="${y}" x2="510" y2="${y}" stroke="${lc}" stroke-width="1.6"/>`);
    }
    // Đường dọc (9) — cột biên liền mạch, cột giữa ngắt ở sông
    for (let c = 0; c < COLS; c++) {
      const x = 30 + c * 60;
      if (c === 0 || c === 8) {
        gridLines.push(`<line x1="${x}" y1="30" x2="${x}" y2="570" stroke="${lc}" stroke-width="2"/>`);
      } else {
        gridLines.push(`<line x1="${x}" y1="30" x2="${x}" y2="270" stroke="${lc}" stroke-width="1.6"/>`);
        gridLines.push(`<line x1="${x}" y1="330" x2="${x}" y2="570" stroke="${lc}" stroke-width="1.6"/>`);
      }
    }
    // Viền ngoài
    gridLines.push(`<rect x="24" y="24" width="492" height="552" fill="none" stroke="${lc}" stroke-width="2.5"/>`);

    // Đường chéo Cung Tướng
    gridLines.push(`<line x1="210" y1="30" x2="330" y2="150" stroke="${lc}" stroke-width="1.5"/>`);
    gridLines.push(`<line x1="330" y1="30" x2="210" y2="150" stroke="${lc}" stroke-width="1.5"/>`);
    gridLines.push(`<line x1="210" y1="450" x2="330" y2="570" stroke="${lc}" stroke-width="1.5"/>`);
    gridLines.push(`<line x1="330" y1="450" x2="210" y2="570" stroke="${lc}" stroke-width="1.5"/>`);

    // Chữ trên sông đồng bộ theo kiểu chữ (Quân:) đã chọn
    const riverFontMap = {
      'han-kai': '"Kaiti TC", "BiauKaiHK", "STKaiti", "Noto Serif TC", serif',
      'han-song': '"Songti TC", "Songti SC", "Noto Serif TC", serif',
      'han-xing': '"Ma Shan Zheng", "Xingkai TC", cursive, serif',
      'han-long': '"Long Cang", cursive, serif',
      'han-seal': '"Zhi Mang Xing", cursive, serif',
      'han-mao': '"Liu Jian Mao Cao", cursive, serif',
      'han-xiaowei': '"ZCOOL XiaoWei", serif',
      'han-huangyou': '"ZCOOL QingKe HuangYou", sans-serif',
      'han-simp': '"Kaiti TC", "STKaiti", "Songti SC", serif',
      vi: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      both: '"Kaiti TC", "BiauKaiHK", "STKaiti", "Noto Serif TC", serif',
    };
    const riverFont = (riverFontMap[pieceStyle] || riverFontMap['han-kai']).replace(/"/g, "'");
    const useSimpRiver = [
      'han-simp',
      'han-xing',
      'han-long',
      'han-seal',
      'han-mao',
      'han-xiaowei',
      'han-huangyou',
    ].includes(pieceStyle);
    const leftRiverText = pieceStyle === 'vi' ? 'SỞ HÀ' : '楚 河';
    const rightRiverText = pieceStyle === 'vi' ? 'HÁN GIỚI' : useSimpRiver ? '汉 界' : '漢 界';
    const riverFontSize = pieceStyle === 'vi' ? 18 : 24;
    gridLines.push(`<text x="150" y="308" text-anchor="middle" font-size="${riverFontSize}" font-weight="700" fill="${lc}" style="font-family: ${riverFont}">${leftRiverText}</text>`);
    gridLines.push(`<text x="390" y="308" text-anchor="middle" font-size="${riverFontSize}" font-weight="700" fill="${lc}" style="font-family: ${riverFont}">${rightRiverText}</text>`);

    // Dấu chữ thập ở vị trí Pháo và Tốt
    const marks = [
      [2, 1], [2, 7], [7, 1], [7, 7],
      [3, 0], [3, 2], [3, 4], [3, 6], [3, 8],
      [6, 0], [6, 2], [6, 4], [6, 6], [6, 8],
    ];
    for (const [r, c] of marks) {
      const cx = 30 + c * 60;
      const cy = 30 + r * 60;
      const d = 5;
      const l = 9;
      if (c > 0) {
        gridLines.push(`<path d="M${cx - d - l},${cy - d} H${cx - d} V${cy - d - l}" fill="none" stroke="${lc}" stroke-width="1.3"/>`);
        gridLines.push(`<path d="M${cx - d - l},${cy + d} H${cx - d} V${cy + d + l}" fill="none" stroke="${lc}" stroke-width="1.3"/>`);
      }
      if (c < 8) {
        gridLines.push(`<path d="M${cx + d + l},${cy - d} H${cx + d} V${cy - d - l}" fill="none" stroke="${lc}" stroke-width="1.3"/>`);
        gridLines.push(`<path d="M${cx + d + l},${cy + d} H${cx + d} V${cy + d + l}" fill="none" stroke="${lc}" stroke-width="1.3"/>`);
      }
    }

    if (visualTheme === 'pixel') {
      const gridSvg = gridLines.join('');
      lines.push(`
        <defs>
          <filter id="stoneChisel" x="-2%" y="-2%" width="104%" height="104%">
            <feTurbulence type="fractalNoise" baseFrequency="0.11" numOctaves="2" seed="11" result="noise"/>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.6" xChannelSelector="R" yChannelSelector="G"/>
          </filter>
        </defs>
        <g transform="translate(1.4, 1.4)" filter="url(#stoneChisel)" opacity="0.82" style="--board-line: #1f1d18">${gridSvg}</g>
        <g filter="url(#stoneChisel)" opacity="0.88" style="--board-line: #b2ab98">${gridSvg}</g>
      `);
    } else {
      lines.push(...gridLines);
    }

    lines.push(`<g id="trail-group"></g>`);
    boardSvg.innerHTML = lines.join('');

    coordsTop.innerHTML = Array.from({ length: COLS }, (_, column) => `<span>${column + 1}</span>`).join('');
    coordsBottom.innerHTML = Array.from({ length: COLS }, (_, column) => `<span>${COLS - column}</span>`).join('');
  }

  function render() {
    renderPieces();
    renderHints();
    renderStatus();
    renderMoveList();
  }

  function getDisplayState() {
    if (viewPly === null || viewPly >= history.length) {
      return {
        displayBoard: board,
        displayTurn: turn,
        lastMove: history.length > 0 ? history[history.length - 1].move : null,
      };
    }
    if (viewPly <= 0) {
      return {
        displayBoard: createInitialBoard(),
        displayTurn: 'r',
        lastMove: null,
      };
    }
    const item = history[viewPly - 1];
    return {
      displayBoard: applyMove(item.boardBefore, item.move),
      displayTurn: item.side === 'r' ? 'b' : 'r',
      lastMove: item.move,
    };
  }

  function renderMoveTrail(lastItem) {
    const trailGroup = document.getElementById('trail-group');
    if (!trailGroup) return;
    if (!lastItem) {
      trailGroup.innerHTML = '';
      return;
    }
    const flipped = playerSide === 'b';
    const m = lastItem.move;
    const fr = flipped ? 9 - m.fromR : m.fromR;
    const fc = flipped ? 8 - m.fromC : m.fromC;
    const tr = flipped ? 9 - m.toR : m.toR;
    const tc = flipped ? 8 - m.toC : m.toC;
    const x1 = 30 + fc * 60;
    const y1 = 30 + fr * 60;
    const x2 = 30 + tc * 60;
    const y2 = 30 + tr * 60;

    // Tạo đường lượn sóng nhẹ kiểu con rắn dọc theo đường thẳng, biên độ không đều nhau
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;
    const segments = Math.max(3, Math.min(9, Math.round(dist / 36)));

    const pts = [{ x: x1, y: y1 }];
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      // Giả ngẫu nhiên ổn định theo tọa độ để không rung khi vẽ lại
      const hash = Math.sin(x1 * 12.9898 + y1 * 78.233 + x2 * 37.719 + i * 43.17);
      const amp = (1.2 + Math.abs(hash) * 2.0) * (i % 2 === 0 ? 1 : -1);
      pts.push({
        x: Math.round(x1 + dx * t + nx * amp),
        y: Math.round(y1 + dy * t + ny * amp),
      });
    }
    pts.push({ x: x2, y: y2 });

    let pathD = `M ${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = Math.round((pts[i].x + pts[i + 1].x) / 2);
      const midY = Math.round((pts[i].y + pts[i + 1].y) / 2);
      pathD += ` Q ${pts[i].x},${pts[i].y} ${midX},${midY}`;
    }
    pathD += ` L ${x2},${y2}`;

    const irregularDash = '9 5 4 6 11 4 6 5';

    if (['pixel', 'paper-map', 'nulltale', 'pixelhouse', 'diorama'].includes(visualTheme)) {
      const color =
        visualTheme === 'paper-map'
          ? lastItem.side === 'r'
            ? '#b91c1c'
            : '#1e4e5a'
          : lastItem.side === 'r'
          ? '#f6c85f'
          : '#7ad7f0';
      const outline = visualTheme === 'paper-map' ? '#f5ebd6' : '#1b1d17';
      trailGroup.innerHTML = `
        <path d="${pathD}" fill="none"
          shape-rendering="crispEdges"
          stroke="${outline}" stroke-width="5.5" stroke-dasharray="${irregularDash}"
          stroke-linecap="butt" stroke-opacity="0.88"/>
        <path d="${pathD}" fill="none"
          class="move-trail-line"
          shape-rendering="crispEdges"
          stroke="${color}" stroke-width="3" stroke-dasharray="${irregularDash}"
          stroke-linecap="butt" stroke-opacity="0.96"/>
        <rect x="${x1 - 4}" y="${y1 - 4}" width="8" height="8"
          shape-rendering="crispEdges"
          fill="${color}" stroke="${outline}" stroke-width="2"/>
      `;
      return;
    }

    const color = lastItem.side === 'r' ? '#f59e0b' : '#38bdf8';

    trailGroup.innerHTML = `
      <path d="${pathD}" fill="none"
        class="move-trail-line"
        stroke="${color}" stroke-width="2.8" stroke-dasharray="${irregularDash}"
        stroke-linecap="round" stroke-opacity="0.88"/>
      <circle cx="${x1}" cy="${y1}" r="4.5" fill="${color}" fill-opacity="0.78"/>
    `;
  }

  function renderPieces() {
    const slideWidth = pendingSlideMove ? piecesLayer.clientWidth : 0;
    const slideHeight = pendingSlideMove ? piecesLayer.clientHeight : 0;
    piecesLayer.innerHTML = '';
    const { displayBoard, lastMove } = getDisplayState();
    const redCheck = isInCheck(displayBoard, 'r');
    const blackCheck = isInCheck(displayBoard, 'b');

    const activePly = viewPly === null ? history.length : viewPly;
    const lastItem = activePly > 0 ? history[activePly - 1] : null;
    renderMoveTrail(lastItem);

    if (lastMove) {
      const fromPos = posPercent(lastMove.fromR, lastMove.fromC);
      const marker = document.createElement('div');
      marker.className = 'last-from-marker';
      marker.style.left = `${fromPos.x}%`;
      marker.style.top = `${fromPos.y}%`;
      piecesLayer.appendChild(marker);
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = displayBoard[r][c];
        if (!p) continue;
        const info = PIECE_INFO[p];
        const pos = posPercent(r, c);

        const el = document.createElement('div');
        const fontClassMap = {
          'han-song': 'font-song',
          'han-xing': 'font-xing',
          'han-long': 'font-long',
          'han-seal': 'font-seal',
          'han-mao': 'font-mao',
          'han-xiaowei': 'font-xiaowei',
          'han-huangyou': 'font-huangyou',
          vi: 'font-vi',
          both: 'font-both',
        };
        const fontClass = fontClassMap[pieceStyle] || '';
        const chipClass = `stone-chip-${(r * 3 + c) % 4}`;
        el.className = `piece ${info.side === 'r' ? 'red' : 'black'} ${fontClass} ${chipClass}`.trim();
        if (selected && selected.r === r && selected.c === c) {
          el.classList.add('selected');
        }
        if (lastMove && lastMove.toR === r && lastMove.toC === c) {
          el.classList.add('last-move');
        }
        if ((p === 'rK' && redCheck) || (p === 'bK' && blackCheck)) {
          el.classList.add('in-check');
        }

        const isSlideTarget =
          pendingSlideMove && pendingSlideMove.toR === r && pendingSlideMove.toC === c;
        const isImpactTarget =
          pendingImpactMove && pendingImpactMove.toR === r && pendingImpactMove.toC === c;
        const wasCaptured = Boolean(isImpactTarget && pendingImpactMove.captured);
        el.style.left = `${pos.x}%`;
        el.style.top = `${pos.y}%`;
        if (isImpactTarget) {
          const tiltDeg = Math.max(-6, Math.min(6, pendingImpactMove.dx * 1.4));
          el.style.setProperty('--move-tilt', `${tiltDeg}deg`);
        }
        const triggerLandInertia = () => {
          if (!isImpactTarget) return;
          const cls = wasCaptured ? 'piece-capture-inertia' : 'piece-land-inertia';
          el.classList.add(cls);
          setTimeout(() => el.classList.remove(cls), 380);
        };
        if (isSlideTarget && el.animate) {
          const fromPos = posPercent(pendingSlideMove.fromR, pendingSlideMove.fromC);
          const slideOffset = `${(fromPos.x - pos.x) * slideWidth / 100}px ${(fromPos.y - pos.y) * slideHeight / 100}px`;
          const impactCb = onSlideImpact;
          onSlideImpact = null;
          el.style.zIndex = '15';
          if (visualTheme === 'forest') {
            el.classList.add('sliding');
            const anim = el.animate(
              [
                { translate: slideOffset, offset: 0 },
                { translate: '0px 0px', offset: 1 },
              ],
              {
                duration: 420,
                easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)',
              }
            );
            anim.onfinish = () => {
              el.classList.remove('sliding');
              el.style.zIndex = '';
              if (impactCb) impactCb();
              triggerLandInertia();
            };
          } else {
            const anim = el.animate(
              [
                {
                  translate: slideOffset,
                  transform: 'translate(-50%, -50%) scale(1)',
                  easing: 'ease-out',
                  offset: 0,
                },
                {
                  translate: slideOffset,
                  transform: 'translate(-50%, -68%) scale(1.24)',
                  easing: 'cubic-bezier(0.3, 0.1, 0.3, 1)',
                  offset: 0.22,
                },
                {
                  translate: '0px 0px',
                  transform: 'translate(-50%, -66%) scale(1.22)',
                  easing: 'ease-in',
                  offset: 0.82,
                },
                {
                  translate: '0px 0px',
                  transform: 'translate(-50%, -50%) scale(0.97)',
                  offset: 1,
                },
              ],
              {
                duration: 580,
                easing: 'linear',
              }
            );
            anim.onfinish = () => {
              el.style.zIndex = '';
              if (impactCb) impactCb();
              triggerLandInertia();
            };
          }
        } else if (isImpactTarget) {
          triggerLandInertia();
        }
        const useSimp = [
          'han-simp',
          'han-xing',
          'han-long',
          'han-seal',
          'han-mao',
          'han-xiaowei',
          'han-huangyou',
        ].includes(pieceStyle);

        const bodyTarget = visualTheme === 'forest' ? document.createElement('span') : el;
        if (visualTheme === 'forest') {
          bodyTarget.className = 'forest-piece-body';
          el.appendChild(bodyTarget);
        }

        if (pieceStyle === 'calligraphy') {
          const glyph = document.createElement('span');
          glyph.className = 'piece-char piece-glyph';
          glyph.style.setProperty('--piece-glyph', `url("../assets/calligraphy/${p}.png")`);
          glyph.setAttribute('role', 'img');
          glyph.setAttribute('aria-label', `${info.name} ${info.side === 'r' ? 'đỏ' : 'đen'}`);
          bodyTarget.appendChild(glyph);
        } else if (pieceStyle === 'vi') {
          bodyTarget.innerHTML = `<span class="piece-char">${info.name}</span>`;
        } else if (pieceStyle === 'both') {
          bodyTarget.innerHTML = `<span class="piece-char">${info.char}</span><span class="piece-sub">${info.name}</span>`;
        } else if (useSimp) {
          bodyTarget.innerHTML = `<span class="piece-char">${info.simp}</span>`;
        } else {
          bodyTarget.innerHTML = `<span class="piece-char">${info.char}</span>`;
        }
        el.addEventListener('pointerdown', (e) => startPieceDrag(e, r, c, el));
        el.addEventListener('click', () => {
          if (suppressNextClick) return;
          handleSquareClick(r, c);
        });
        piecesLayer.appendChild(el);
      }
    }
    pendingSlideMove = null;
    pendingImpactMove = null;
  }

  function renderHints() {
    hintsLayer.innerHTML = '';
    if (suggestedMove) {
      for (const pt of [
        { r: suggestedMove.fromR, c: suggestedMove.fromC },
        { r: suggestedMove.toR, c: suggestedMove.toC },
      ]) {
        const pos = posPercent(pt.r, pt.c);
        const ring = document.createElement('div');
        ring.className = 'suggest-marker';
        ring.style.left = `${pos.x}%`;
        ring.style.top = `${pos.y}%`;
        hintsLayer.appendChild(ring);
      }
    }
    for (const m of legalHints) {
      const pos = posPercent(m.toR, m.toC);
      const dot = document.createElement('div');
      const isCapture = Boolean(board[m.toR][m.toC]);
      dot.className = `hint-dot ${isCapture ? 'capture' : ''}`;
      dot.style.left = `${pos.x}%`;
      dot.style.top = `${pos.y}%`;
      dot.addEventListener('click', () => makePlayerMove(m));
      hintsLayer.appendChild(dot);
    }
  }

  function renderStatus() {
    btnResign.disabled = gameMode === 'pvp' ? pvpRoom?.status !== 'playing' : gameOver;
    const opening = detectOpening(history);
    openingTag.textContent = `Khai cuộc: ${opening}`;

    if (gameMode === 'pvp') {
      if (!pvpRoom) {
        statusText.textContent = 'Chế độ Bạn bè — Hãy tạo hoặc vào phòng';
        turnDot.className = 'turn-dot red';
        return;
      }
      if (pvpRoom.status === 'waiting') {
        statusText.textContent = `Phòng ${pvpRoom.roomId} — Đang chờ đối phương vào phòng...`;
        turnDot.className = 'turn-dot red';
        return;
      }
      if (gameOver) {
        if (pvpEndReason === 'draw' || pvpEndReason === 'draw_repetition') {
          statusText.textContent = pvpEndReason === 'draw_repetition'
            ? 'Kết thúc — Hòa do lặp lại thế cờ'
            : 'Kết thúc — Hòa cờ';
          turnDot.className = `turn-dot ${turn === 'r' ? 'red' : 'black'}`;
          return;
        }
        const winnerSide = pvpRoom.winner || (turn === 'r' ? 'b' : 'r');
        const winner = winnerSide === 'r' ? 'Đỏ' : 'Đen';
        const who = winnerSide === playerSide ? 'Bạn thắng!' : 'Đối phương thắng!';
        const reasonMap = {
          resign: 'đầu hàng',
          checkmate: 'chiếu bí',
          stalemate: 'hết nước đi hợp lệ',
          perpetual: 'chiếu/đuổi lặp liên tục',
          timeout_game: 'hết giờ ván đấu',
          timeout_move: 'hết thời gian nước đi',
        };
        const reason = reasonMap[pvpEndReason] || 'kết thúc';
        statusText.textContent = `Kết thúc — ${winner} thắng (${reason} • ${who})`;
        turnDot.className = `turn-dot ${winnerSide === 'r' ? 'red' : 'black'}`;
        return;
      }
      const sideLabel = turn === 'r' ? 'Đỏ' : 'Đen';
      const actorLabel = turn === playerSide ? 'Lượt của bạn' : 'Đợi đối phương...';
      const checkLabel = isInCheck(board, turn) ? ' — ĐANG BỊ CHIẾU!' : '';
      statusText.textContent = `Phòng ${pvpRoom.roomId} • ${sideLabel} (${actorLabel})${checkLabel}`;
      turnDot.className = `turn-dot ${turn === 'r' ? 'red' : 'black'}`;
      return;
    }

    if (gameMode === 'local') {
      if (gameOver) {
        if (gameResult?.winner === null) {
          statusText.textContent = 'Kết thúc — Hòa do lặp lại thế cờ';
          return;
        }
        const winnerSide = gameResult?.winner ?? (resignedSide ? (resignedSide === 'r' ? 'b' : 'r') : (turn === 'r' ? 'b' : 'r'));
        const winner = winnerSide === 'r' ? 'Đỏ' : 'Đen';
        const reason = gameResult?.reason === 'perpetual-check-or-chase'
          ? 'chiếu/đuổi lặp liên tục'
          : gameResult?.reason === 'stalemate' || pvpEndReason === 'stalemate'
          ? 'hết nước đi hợp lệ'
          : resignedSide ? 'đối phương đầu hàng' : 'chiếu bí';
        statusText.textContent = `Kết thúc — ${winner} thắng (${reason})`;
        turnDot.className = `turn-dot ${winnerSide === 'r' ? 'red' : 'black'}`;
        return;
      }
      const sideLabel = turn === 'r' ? 'Đỏ (Người chơi 1)' : 'Đen (Người chơi 2)';
      const checkLabel = isInCheck(board, turn) ? ' — ĐANG BỊ CHIẾU!' : '';
      statusText.textContent = `Lượt ${sideLabel}${checkLabel}`;
      turnDot.className = `turn-dot ${turn === 'r' ? 'red' : 'black'}`;
      return;
    }

    if (gameOver) {
      if (gameResult?.winner === null) {
        statusText.textContent = 'Kết thúc — Hòa do lặp lại thế cờ';
        return;
      }
      const winnerSide = gameResult?.winner ?? (resignedSide ? (resignedSide === 'r' ? 'b' : 'r') : (turn === 'r' ? 'b' : 'r'));
      const winner = winnerSide === 'r' ? 'Đỏ' : 'Đen';
      const who = winnerSide === playerSide ? 'Bạn thắng!' : 'Máy thắng!';
      const reason = gameResult?.reason === 'perpetual-check-or-chase'
        ? 'chiếu/đuổi lặp liên tục'
        : gameResult?.reason === 'stalemate'
        ? 'hết nước đi hợp lệ'
        : resignedSide ? 'đối phương đầu hàng' : 'chiếu bí';
      statusText.textContent = `Kết thúc — ${winner} thắng (${reason} • ${who})`;
      turnDot.className = `turn-dot ${winnerSide === 'r' ? 'red' : 'black'}`;
      return;
    }

    const sideLabel = turn === 'r' ? 'Đỏ' : 'Đen';
    const actorLabel = turn === playerSide ? 'Bạn' : aiThinking ? 'Máy đang nghĩ...' : 'Máy';
    const checkLabel = isInCheck(board, turn) ? ' — ĐANG BỊ CHIẾU!' : '';
    statusText.textContent = `Lượt ${sideLabel} (${actorLabel})${checkLabel}`;
    turnDot.className = `turn-dot ${turn === 'r' ? 'red' : 'black'}`;
  }

  function renderMoveList() {
    moveCountEl.textContent = `${history.length} nước`;
    const activePly = viewPly === null ? history.length : viewPly;
    const replayPosEl = document.getElementById('replay-pos');
    const isViewingHistory = viewPly !== null && viewPly < history.length;
    if (replayPosEl) {
      replayPosEl.textContent = !isViewingHistory ? 'Live' : `${viewPly}/${history.length}`;
    }
    const repLiveBtn = document.getElementById('btn-rep-live');
    if (repLiveBtn) {
      repLiveBtn.disabled = !isViewingHistory;
    }

    if (history.length === 0) {
      moveListEl.innerHTML = '<div class="empty-hint">Hãy đi nước đầu tiên trên bàn cờ...</div>';
      return;
    }

    const rows = [];
    for (let i = 0; i < history.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const rMove = history[i];
      const bMove = history[i + 1];
      const rActive = activePly === i + 1 ? 'move-active' : '';
      const bActive = activePly === i + 2 ? 'move-active' : '';
      rows.push(`
        <div class="move-row">
          <span class="move-num">${num}.</span>
          <span class="move-red ${rActive}" data-ply="${i + 1}">${rMove ? rMove.notation : ''}</span>
          <span class="move-black ${bActive}" data-ply="${i + 2}">${bMove ? bMove.notation : ''}</span>
        </div>
      `);
    }
    moveListEl.innerHTML = rows.join('');
    moveListEl.querySelectorAll('[data-ply]').forEach((el) => {
      el.addEventListener('click', () => {
        const ply = Number(el.dataset.ply);
        if (ply >= 1 && ply <= history.length) {
          stopReplayAuto();
          jumpToPly(ply, false);
        }
      });
    });
    if (viewPly === null) {
      moveListEl.scrollTop = moveListEl.scrollHeight;
    } else if (replayTimer) {
      const activeRow = moveListEl.querySelector('.move-active')?.parentElement;
      if (activeRow) {
        const listBounds = moveListEl.getBoundingClientRect();
        const rowBounds = activeRow.getBoundingClientRect();
        moveListEl.scrollTop += Math.min(0, rowBounds.top - listBounds.top)
          + Math.max(0, rowBounds.bottom - listBounds.bottom);
      }
    }
  }

  function handleSquareClick(r, c) {
    if (!canInteractWithBoard()) return;

    const clickedHint = legalHints.find((m) => m.toR === r && m.toC === c);
    if (clickedHint) {
      makePlayerMove(clickedHint);
      return;
    }

    const piece = board[r][c];
    if (piece && piece[0] === getControllableSide()) {
      selected = { r, c };
      legalHints = getLegalMovesForSquare(board, r, c);
      render();
    } else {
      selected = null;
      legalHints = [];
      render();
    }
  }

  function triggerCaptureFX(capturedPiece, r, c) {
    const pos = posPercent(r, c);

    if (visualTheme === 'han-chu' || visualTheme === 'diorama') {
      // Hiệu ứng bụi đá & mảnh đá vỡ văng ra xung quanh
      const dust = document.createElement('div');
      dust.className = 'stone-dust';
      dust.style.left = `${pos.x}%`;
      dust.style.top = `${pos.y}%`;
      fxLayer.appendChild(dust);
      setTimeout(() => dust.remove(), 580);

      const isRed = capturedPiece && capturedPiece[0] === 'r';
      const shardPalette = isRed
        ? ['#c6c1b6', '#9b968b', '#8f1d1d', '#7a766c']
        : ['#4b4f4d', '#313533', '#1e2120', '#9ca3af'];

      for (let i = 0; i < 14; i++) {
        const shard = document.createElement('div');
        shard.className = 'stone-shard';
        const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.4;
        const dist = 24 + Math.random() * 44;
        shard.style.left = `${pos.x}%`;
        shard.style.top = `${pos.y}%`;
        shard.style.background = shardPalette[i % shardPalette.length];
        shard.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
        shard.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
        shard.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 360)}deg`);
        fxLayer.appendChild(shard);
        setTimeout(() => shard.remove(), 550);
      }
      return;
    }

    const ring = document.createElement('div');
    ring.className = 'capture-ring';
    ring.style.left = `${pos.x}%`;
    ring.style.top = `${pos.y}%`;
    fxLayer.appendChild(ring);
    setTimeout(() => ring.remove(), 450);

    if (capturedPiece) {
      const info = PIECE_INFO[capturedPiece];
      const ghost = document.createElement('div');
      ghost.className = `piece ${info.side === 'r' ? 'red' : 'black'} capture-ghost`;
      ghost.style.left = `${pos.x}%`;
      ghost.style.top = `${pos.y}%`;
      ghost.innerHTML = `<span class="piece-char">${info.char}</span>`;
      fxLayer.appendChild(ghost);
      setTimeout(() => ghost.remove(), 340);
    }
  }

  function triggerCheckFX() {
    const toast = document.createElement('div');
    toast.className = 'check-toast';
    toast.textContent = 'CHIẾU TƯỚNG!';
    fxLayer.appendChild(toast);
    setTimeout(() => toast.remove(), 1150);
  }

  function renderGameOverOverlay() {
    if (!gameOver || viewPly !== null || overlayDismissed) {
      gameoverOverlay.classList.add('hidden');
      gameoverOverlay.innerHTML = '';
      return;
    }
    const winnerSide =
      gameMode !== 'pvp' && gameResult
        ? gameResult.winner
        : gameMode === 'pvp' && pvpRoom?.winner
        ? pvpRoom.winner
        : resignedSide
        ? resignedSide === 'r'
          ? 'b'
          : 'r'
        : turn === 'r'
        ? 'b'
        : 'r';
    const isDraw =
      (gameMode === 'pvp' && (pvpEndReason === 'draw' || pvpEndReason === 'draw_repetition')) ||
      gameResult?.reason === 'repetition-draw';
    const playerWon = !isDraw && winnerSide === playerSide;
    const winnerLabel = winnerSide === 'r' ? 'Đỏ' : 'Đen';
    const titleText =
      isDraw ? 'HÒA CỜ!' :
      gameMode === 'local'
        ? `${winnerLabel.toUpperCase()} THẮNG!`
        : pvpEndReason === 'timeout_game' || pvpEndReason === 'timeout_move'
        ? 'HẾT GIỜ!'
        : resignedSide || pvpEndReason === 'resign'
        ? 'ĐẦU HÀNG!'
        : playerWon
        ? 'CHIẾN THẮNG!'
        : 'THUA CUỘC!';
    const subText =
      isDraw
        ? (pvpEndReason === 'draw_repetition' || gameResult?.reason === 'repetition-draw'
          ? `Hòa do lặp lại thế cờ sau ${history.length} nước`
          : `Hai bên đồng ý hòa sau ${history.length} nước`)
        : gameResult?.reason === 'perpetual-check-or-chase' || pvpEndReason === 'perpetual'
        ? `${winnerLabel} thắng do đối phương chiếu/đuổi liên tục sau ${history.length} nước`
        : gameResult?.reason === 'stalemate'
        ? `${winnerLabel} thắng do đối phương hết nước đi hợp lệ`
        : pvpEndReason === 'timeout_game'
        ? `${winnerLabel} thắng do đối phương hết giờ ván đấu`
        : pvpEndReason === 'timeout_move'
        ? `${winnerLabel} thắng do quá thời gian nước đi`
        : resignedSide || pvpEndReason === 'resign'
        ? `${winnerLabel} thắng do đối phương đầu hàng sau ${history.length} nước`
        : `${winnerLabel} chiếu bí sau ${history.length} nước`;

    const isWinHighlight = !isDraw && (gameMode === 'local' || playerWon);
    gameoverOverlay.classList.remove('hidden');
    gameoverOverlay.innerHTML = `
      <div class="gameover-card">
        <div class="gameover-title ${isWinHighlight ? 'win' : 'lose'}">
          ${titleText}
        </div>
        <div class="gameover-sub">${subText}</div>
        <div class="gameover-actions"></div>
      </div>
    `;
    renderGameOverActions();

    if (playerWon) {
      const colors = ['#fbbf24', '#ef4444', '#22c55e', '#3b82f6', '#f472b6'];
      for (let i = 0; i < 24; i++) {
        const dot = document.createElement('div');
        dot.className = 'confetti-dot';
        dot.style.left = `${10 + Math.random() * 80}%`;
        dot.style.top = `${5 + Math.random() * 25}%`;
        dot.style.background = colors[i % colors.length];
        dot.style.animationDelay = `${Math.random() * 0.35}s`;
        fxLayer.appendChild(dot);
        setTimeout(() => dot.remove(), 2000);
      }
    }
  }

  function renderGameOverActions() {
    const actions = gameoverOverlay.querySelector('.gameover-actions');
    if (!actions) return;
    const isPvp = gameMode === 'pvp';
    const canRematch = !isPvp || (pvpRoom?.status === 'finished' &&
      pvpRoom.playersJoined === 2 && supportsPvpRematch(pvpRoom) && !pvpRoom.rematchOffer);
    if (!canRematch) showsRematchChoices = false;
    const pending = Boolean(pvpRematchRequest);
    const layout = [isPvp, canRematch, pending, showsRematchChoices, history.length > 0].join(':');
    if (actions.dataset.layout === layout) return;
    actions.dataset.layout = layout;
    actions.innerHTML = showsRematchChoices
      ? '<button class="btn btn-secondary" data-play-again="swap">Đổi phe</button><button class="btn btn-primary" data-play-again="keep">Đánh lại</button>'
      : '<button class="btn btn-secondary" id="btn-overlay-review">Xem lại</button><button class="btn btn-primary" id="btn-overlay-new-game">Ván mới</button>';

    const review = actions.querySelector('#btn-overlay-review');
    if (review) {
      review.disabled = history.length === 0;
      review.addEventListener('click', (event) => {
        event.stopPropagation();
        stopReplayAuto();
        overlayDismissed = true;
        openMoveHistory();
        jumpToPly(history.length);
      });
      const newGame = actions.querySelector('#btn-overlay-new-game');
      newGame.disabled = !canRematch || Boolean(pvpRematchRequest);
      newGame.addEventListener('click', showRematchChoices);
    }
    for (const button of actions.querySelectorAll('[data-play-again]')) {
      button.disabled = Boolean(pvpRematchRequest);
      button.addEventListener('click', () => {
        const swap = button.dataset.playAgain === 'swap';
        if (isPvp) {
          requestPvpRematch('offer', swap);
        } else {
          startNewGame(swap ? (playerSide === 'r' ? 'b' : 'r') : playerSide);
        }
      });
    }
  }

  function showRematchChoices() {
    const wasHidden = viewPly !== null || overlayDismissed;
    viewPly = null;
    overlayDismissed = false;
    showsRematchChoices = true;
    if (wasHidden) {
      stopReplayAuto();
      render();
      renderGameOverOverlay();
    } else {
      renderGameOverActions();
    }
  }

  function openMoveHistory() {
    const button = document.getElementById('btn-toggle-moves');
    if (button.getAttribute('aria-expanded') === 'false') button.click();
  }

  function executeMove(move, animateSlide = true) {
    const boardBefore = cloneBoard(board);
    const notation = toNotation(boardBefore, move);
    const captured = boardBefore[move.toR][move.toC];
    const side = turn;

    board = applyMove(board, move);
    turn = turn === 'r' ? 'b' : 'r';
    const oppInCheck = isInCheck(board, turn);

    history.push({
      boardBefore,
      move,
      side,
      notation,
      captured,
      inCheck: oppInCheck,
    });

    selected = null;
    legalHints = [];
    suggestedMove = null;
    pendingSlideMove = animateSlide ? move : null;
    const flipped = playerSide === 'b';
    pendingImpactMove = {
      toR: move.toR,
      toC: move.toC,
      dx: (flipped ? -1 : 1) * (move.toC - move.fromC),
      dy: (flipped ? -1 : 1) * (move.toR - move.fromR),
      captured: !!captured,
    };

    const nextLegal = getLegalMoves(board, turn);
    if (nextLegal.length === 0) {
      gameResult = { winner: side, reason: oppInCheck ? 'checkmate' : 'stalemate' };
    } else {
      gameResult = getRepetitionOutcome(history);
    }
    gameOver = Boolean(gameResult);
    if (gameOver && !hasAutoSavedFinishedGame) {
      hasAutoSavedFinishedGame = true;
      const nowStr = new Date().toLocaleString('vi-VN');
      if (gameMode === 'ai') {
        const resultLabel = gameResult.winner === null
          ? 'Hòa'
          : gameResult.winner === playerSide ? 'Thắng' : 'Thua';
        saveCurrentGameToLibrary(`[${resultLabel}] ${detectOpening(history)} (${nowStr})`);
      } else if (gameMode === 'local') {
        const resultLabel = gameResult.winner === null
          ? 'Hòa'
          : `${gameResult.winner === 'r' ? 'Đỏ' : 'Đen'} thắng`;
        saveCurrentGameToLibrary(`[2 người • ${resultLabel}] ${detectOpening(history)} (${nowStr})`);
      }
    }

    const fireImpact = () => {
      playMoveHaptic(Boolean(captured));
      if (captured) {
        triggerCaptureFX(captured, move.toR, move.toC);
        Sound.playCapture();
      } else {
        Sound.playMove();
      }

      if (gameOver) {
        renderGameOverOverlay();
        setTimeout(() => {
          if (gameResult?.winner === playerSide) Sound.playWin();
          else if (gameResult?.winner) Sound.playLose();
        }, 160);
      } else if (oppInCheck) {
        triggerCheckFX();
        setTimeout(() => Sound.playCheck(), 90);
      }
    };

    if (animateSlide) {
      Sound.playPickup();
      onSlideImpact = fireImpact;
    }

    render();

    if (!animateSlide) {
      fireImpact();
    } else if (onSlideImpact) {
      // Fallback nếu trình duyệt không hỗ trợ el.animate
      const pendingCb = onSlideImpact;
      onSlideImpact = null;
      setTimeout(pendingCb, 660);
    }

    syncStateToServer();
  }

  const activeWorkers = new Set();

  function cancelAiTasks() {
    for (const w of activeWorkers) {
      try {
        w.terminate();
      } catch {}
    }
    activeWorkers.clear();
  }

  async function runAiTask(method, args, localTask) {
    if (typeof Worker !== 'function') return localTask(...args);
    let worker;
    try {
      worker = new Worker('js/ai-worker.js?v=20261205-coach');
      activeWorkers.add(worker);
      return await new Promise((resolve, reject) => {
        worker.onmessage = (event) => resolve(event.data);
        worker.onerror = reject;
        worker.onmessageerror = reject;
        worker.postMessage({ method, args });
      });
    } catch {
      return localTask(...args);
    } finally {
      if (worker) {
        activeWorkers.delete(worker);
        worker.terminate();
      }
    }
  }

  function makePlayerMove(move, animateSlide = true) {
    const boardBefore = cloneBoard(board);
    const prevNotations = history.map((h) => h.notation);
    const actualNotation = toNotation(boardBefore, move);

    if (gameMode === 'pvp') {
      if (!pvpRoom || pvpRoom.status !== 'playing' || turn !== playerSide || pendingPvpMove) return;
      executeMove(move, animateSlide);
      sendPvpMove(move, actualNotation);
      return;
    }

    executeMove(move, animateSlide);

    const gameHistory = history;
    const moveSide = playerSide;
    // Kiểm tra xem nước vừa rồi có phải nước sai lầm (blunder) thực sự không để AI chủ động trò chuyện
    if (!gameOver) {
      setTimeout(async () => {
        if (gameMode !== 'ai' || history !== gameHistory) return;
        const { drop, bestMove } = await runAiTask(
          'evaluateMoveQuality', [boardBefore, move, moveSide, prevNotations], evaluateMoveQuality
        );
        if (gameMode !== 'ai' || history !== gameHistory) return;
        if (drop >= 350 && bestMove) {
          const bestNotation = toNotation(boardBefore, bestMove);
          if (bestNotation !== actualNotation) {
            const msg = await reactToBadMove({
              actualNotation,
              bestNotation,
              drop,
              state: { board, turn, history, playerSide, gameOver },
              apiKey: geminiApiKey,
            });
            if (gameMode !== 'ai' || history !== gameHistory) return;
            appendChatMsg('bot', msg);
            chatHistory.push({ role: 'bot', text: msg });
            Sound.playChatPing();
            syncStateToServer();
          }
        }
      }, animateSlide ? 650 : 250);
    }

    if (gameMode === 'ai' && !gameOver && turn !== playerSide) {
      triggerAI(animateSlide ? 1450 : 750);
    }
  }

  function triggerAI(delay = 280) {
    aiThinking = true;
    renderStatus();
    const position = board;
    setTimeout(async () => {
      if (gameMode !== 'ai' || board !== position || gameOver || !aiThinking) return;
      const aiSide = playerSide === 'r' ? 'b' : 'r';
      const recentPositions =
        typeof boardKey === 'function'
          ? history.slice(-12).map((h) => boardKey(h.boardBefore, h.side))
          : [];
      const move = await runAiTask(
        'chooseBestMove',
        [position, aiSide, aiLevel, history.map((h) => h.notation), recentPositions],
        chooseBestMove
      );
      if (gameMode !== 'ai' || board !== position || gameOver || !aiThinking) return;
      aiThinking = false;
      if (move) {
        executeMove(move, true);
      } else {
        gameOver = true;
        gameResult = { winner: turn === 'r' ? 'b' : 'r', reason: 'stalemate' };
        render();
        renderGameOverOverlay();
      }
    }, delay);
  }

  function startNewGame(preferredSide = null) {
    cancelAiTasks();
    stopReplayAuto();
    viewPly = null;
    suggestedMove = null;
    pendingSlideMove = null;
    board = createInitialBoard();
    turn = 'r';
    selected = null;
    legalHints = [];
    history = [];
    gameOver = false;
    gameResult = null;
    overlayDismissed = false;
    showsRematchChoices = false;
    chatHistory = [];
    chatMessagesEl.innerHTML = coachWelcome;
    resignedSide = null;
    hasAutoSavedFinishedGame = false;
    aiThinking = false;
    playerSide = preferredSide ?? (gameMode === 'local' ? 'r' : resolvePlayerSide(playerSideSelect.value));
    aiLevel = getSelectedAILevel();
    if (Diorama && visualTheme === 'diorama') Diorama.update(dioramaBiome, playerSide === 'b');
    drawBoardSVG();
    render();
    renderGameOverOverlay();
    syncStateToServer();
    if (gameMode === 'ai' && turn !== playerSide) {
      triggerAI();
    }
  }

  const newGameConfirmation = document.getElementById('new-game-confirmation');
  newGameConfirmation.addEventListener('close', () => {
    if (newGameConfirmation.returnValue !== 'start') return;
    if (gameMode === 'ai') openAiModal();
    else if (gameMode === 'local') startNewGame();
  });

  btnNewGame.addEventListener('click', () => {
    matchMenu.close();
    if (gameMode === 'pvp') {
      if (pvpRoom?.status === 'finished' && pvpRoom.playersJoined === 2 && supportsPvpRematch(pvpRoom) && !pvpRoom.rematchOffer) {
        showRematchChoices();
      }
      return;
    }
    if (gameOver) {
      showRematchChoices();
    } else {
      newGameConfirmation.returnValue = '';
      openDialog(newGameConfirmation);
    }
  });
  btnResign.addEventListener('click', async () => {
    const isPvp = gameMode === 'pvp';
    const roomId = pvpRoomId;
    const gameId = pvpRoom?.gameId;
    if (gameOver || (isPvp && pvpRoom?.status !== 'playing')) return;
    const confirmed = await presentMatchAction({
      title: 'Đầu hàng ván cờ này?',
      message: 'Đối phương sẽ được tính thắng.',
      action: 'Đầu hàng',
      destructive: true,
    });
    if (!confirmed || gameOver) return;
    if (isPvp) {
      if (pvpRoomId === roomId && pvpRoom?.gameId === gameId && pvpRoom?.status === 'playing') {
        await requestPvpResign();
      }
      return;
    }
    cancelAiTasks();
    aiThinking = false;
    stopReplayAuto();
    viewPly = null;
    resignedSide = gameMode === 'local' ? turn : playerSide;
    gameResult = { winner: resignedSide === 'r' ? 'b' : 'r', reason: 'resign' };
    gameOver = true;
    selected = null;
    legalHints = [];
    if (!hasAutoSavedFinishedGame) {
      hasAutoSavedFinishedGame = true;
      const nowStr = new Date().toLocaleString('vi-VN');
      const prefix = gameMode === 'local' ? '[2 người • Đầu hàng]' : '[Đầu hàng]';
      saveCurrentGameToLibrary(`${prefix} ${detectOpening(history)} (${nowStr})`);
    }
    render();
    renderGameOverOverlay();
    Sound.playLose();
    syncStateToServer();
  });

  const soundSetting = document.getElementById('settings-sound');
  const chatSoundSetting = document.getElementById('settings-chat-sound');
  const hapticsSetting = document.getElementById('settings-haptics');
  const nativeHaptics = window.Capacitor?.isPluginAvailable?.('Haptics')
    ? window.Capacitor.Plugins.Haptics
    : null;
  let hapticsEnabled = localStorage.getItem('xiangqi_haptics') === 'true';

  soundSetting.checked = !Sound.isMuted();
  chatSoundSetting.checked = !Sound.isChatMuted();
  hapticsSetting.checked = hapticsEnabled;
  hapticsSetting.disabled = !nativeHaptics && typeof navigator.vibrate !== 'function';
  document.getElementById('settings-haptics-unavailable').classList.toggle('hidden', !hapticsSetting.disabled);

  soundSetting.addEventListener('change', () => {
    Sound.toggleMute();
    if (soundSetting.checked) Sound.playPickup();
  });
  chatSoundSetting.addEventListener('change', () => {
    Sound.toggleChatMute();
    if (chatSoundSetting.checked) Sound.playChatPing();
  });
  hapticsSetting.addEventListener('change', () => {
    hapticsEnabled = hapticsSetting.checked;
    localStorage.setItem('xiangqi_haptics', String(hapticsEnabled));
    playMoveHaptic();
  });

  function playMoveHaptic(captured = false) {
    if (!hapticsEnabled) return;
    if (nativeHaptics) {
      nativeHaptics.impact({ style: captured ? 'MEDIUM' : 'LIGHT' }).catch(() => {});
    } else {
      navigator.vibrate?.(captured ? 24 : 12);
    }
  }

  if (aiLevelSelect) {
    aiLevelSelect.addEventListener('change', () => {
      aiLevel = getSelectedAILevel();
      localStorage.setItem('xiangqi_ai_level', String(aiLevel));
    });
  }
  let configuredSide = playerSideSelect.value;
  playerSideSelect.addEventListener('change', async () => {
    if (!await confirmReplacement('Đổi phe và bắt đầu ván mới')) {
      playerSideSelect.value = configuredSide;
      return;
    }
    configuredSide = playerSideSelect.value;
    localStorage.setItem('xiangqi_player_side', configuredSide);
    matchMenu.close();
    startNewGame();
  });
  pieceStyleSelect.addEventListener('change', () => {
    pieceStyle = pieceStyleSelect.value;
    localStorage.setItem('xiangqi_piece_style', pieceStyle);
    drawBoardSVG();
    renderPieces();
    syncMetaThemeColor();
    window.dispatchEvent(new Event('xiangqi:theme-changed'));
  });
  visualThemeSelect.addEventListener('change', () => {
    visualTheme = visualThemeSelect.value;
    document.body.dataset.theme = visualTheme;
    initForestAmbience();
    localStorage.setItem('xiangqi_visual_theme', visualTheme);
    applyPhScene();
    applyDioramaState();
    Sound.setProfile(visualTheme === 'han-chu' || visualTheme === 'diorama' ? 'stone' : 'wood');
    drawBoardSVG();
    renderPieces();
    syncMetaThemeColor();
    window.dispatchEvent(new Event('xiangqi:theme-changed'));
  });
  if (phSceneSelect) {
    phSceneSelect.addEventListener('change', () => {
      phScene = phSceneSelect.value;
      localStorage.setItem('xiangqi_ph_scene', phScene);
      applyPhScene();
    });
  }
  if (dioramaBiomeSelect) {
    dioramaBiomeSelect.addEventListener('change', () => {
      dioramaBiome = dioramaBiomeSelect.value;
      document.body.dataset.biome = dioramaBiome;
      localStorage.setItem('xiangqi_diorama_biome', dioramaBiome);
      if (Diorama && visualTheme === 'diorama') {
        Diorama.update(dioramaBiome, playerSide === 'b');
      }
      drawBoardSVG();
    });
  }

  // Cho phép kéo thả quân cờ mượt mà (Pointer Events)
  function startPieceDrag(e, r, c, el) {
    Sound.unlock();
    if (!e.isPrimary || dragState || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (!canInteractWithBoard()) return;
    const p = board[r][c];
    if (!p || p[0] !== getControllableSide()) return;

    e.preventDefault();
    const legal = getLegalMovesForSquare(board, r, c);
    selected = { r, c };
    legalHints = legal;
    renderHints();

    dragState = {
      r,
      c,
      el,
      legal,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
    };
  }

  function clientToSquare(clientX, clientY) {
    const rect = piecesLayer.getBoundingClientRect();
    const xPct = ((clientX - rect.left) / rect.width) * 540;
    const yPct = ((clientY - rect.top) / rect.height) * 600;
    const sc = Math.round((xPct - 30) / 60);
    const sr = Math.round((yPct - 30) / 60);
    const flipped = playerSide === 'b';
    const r = flipped ? 9 - sr : sr;
    const c = flipped ? 8 - sc : sc;
    return { r, c, rect };
  }

  window.addEventListener('pointermove', (e) => {
    if (dragState?.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.dragging && Math.hypot(dx, dy) > 5) {
      dragState.dragging = true;
      dragState.el.classList.add('dragging');
    }
    if (dragState.dragging) {
      const rect = piecesLayer.getBoundingClientRect();
      const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      dragState.el.style.left = `${xPct}%`;
      dragState.el.style.top = `${yPct}%`;
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (dragState?.pointerId !== e.pointerId) return;
    const state = dragState;
    dragState = null;

    if (!state.dragging) return;

    suppressNextClick = true;
    setTimeout(() => { suppressNextClick = false; }, 0);

    const { r, c } = clientToSquare(e.clientX, e.clientY);
    const match = state.legal.find((m) => m.toR === r && m.toC === c);
    if (match) {
      makePlayerMove(match, false);
    } else {
      render();
    }
  });

  window.addEventListener('pointercancel', (e) => {
    if (dragState?.pointerId !== e.pointerId) return;
    const { dragging } = dragState;
    dragState = null;
    if (dragging) render();
  });

  // Cho phép click vào ô trống để hủy chọn hoặc đi nước hợp lệ
  piecesLayer.addEventListener('click', (e) => {
    if (suppressNextClick) return;
    if (e.target !== piecesLayer) return;
    if (!canInteractWithBoard() || !selected) return;
    const { r, c } = clientToSquare(e.clientX, e.clientY);
    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
      handleSquareClick(r, c);
    }
  });

  // Click ra ngoài bàn cờ / ngoài bản đồ thì hủy chọn quân cờ
  document.addEventListener('click', (e) => {
    if (suppressNextClick || !selected) return;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    if (path.includes(piecesLayer) || path.includes(hintsLayer)) return;
    if (e.target && e.target.closest && e.target.closest('#pieces-layer, #hints-layer')) return;
    selected = null;
    legalHints = [];
    render();
    renderGameOverOverlay();
  });

  function formatChatText(raw) {
    const escaped = raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return escaped
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  function appendChatMsg(role, text) {
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.innerHTML = formatChatText(text);
    chatMessagesEl.appendChild(div);
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
    return div;
  }

  function buildGamePayload() {
    return {
      playerSide,
      aiLevel,
      turn,
      gameOver,
      winner: gameResult?.winner ?? null,
      endReason: gameResult?.reason ?? null,
      resignedSide,
      mode: gameMode,
      opening: detectOpening(history),
      fen: toFEN(board, turn),
      moves: history.map((h, idx) => ({
        ply: idx + 1,
        side: h.side,
        notation: h.notation,
        from: [h.move.fromR, h.move.fromC],
        to: [h.move.toR, h.move.toC],
        inCheck: h.inCheck,
      })),
      chatHistory: chatHistory.slice(-40),
    };
  }

  function syncStateToServer() {
    const payload = buildGamePayload();
    try {
      localStorage.setItem('xiangqi_autosave', JSON.stringify(payload));
    } catch {}
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }

  function restoreGameData(data) {
    if (!data || !Array.isArray(data.moves)) return false;
    cancelAiTasks();
    overlayDismissed = false;
    showsRematchChoices = false;
    stopReplayAuto();
    viewPly = null;
    board = createInitialBoard();
    turn = 'r';
    history = [];
    selected = null;
    legalHints = [];
    suggestedMove = null;
    pendingSlideMove = null;
    aiThinking = false;

    playerSide = data.playerSide === 'b' ? 'b' : 'r';
    aiLevel = getSelectedAILevel();
    if (playerSideSelect.value !== 'random') {
      playerSideSelect.value = playerSide;
      configuredSide = playerSide;
    }

    for (const m of data.moves) {
      if (!m.from || !m.to) continue;
      const move = { fromR: m.from[0], fromC: m.from[1], toR: m.to[0], toC: m.to[1] };
      const boardBefore = cloneBoard(board);
      const notation = toNotation(boardBefore, move);
      const captured = boardBefore[move.toR][move.toC];
      const side = turn;
      board = applyMove(board, move);
      turn = turn === 'r' ? 'b' : 'r';
      const oppInCheck = isInCheck(board, turn);
      history.push({ boardBefore, move, side, notation, captured, inCheck: oppInCheck });
    }

    resignedSide = ['r', 'b'].includes(data.resignedSide) ? data.resignedSide : null;
    const noLegalMoves = getLegalMoves(board, turn).length === 0;
    const repeatedOutcome = noLegalMoves ? null : getRepetitionOutcome(history);
    gameResult = data.endReason
      ? {
          winner: ['r', 'b'].includes(data.winner) ? data.winner : null,
          reason: data.endReason,
        }
      : resignedSide
      ? { winner: resignedSide === 'r' ? 'b' : 'r', reason: 'resign' }
      : noLegalMoves
      ? { winner: turn === 'r' ? 'b' : 'r', reason: isInCheck(board, turn) ? 'checkmate' : 'stalemate' }
      : repeatedOutcome;
    gameOver = Boolean(data.gameOver) || Boolean(gameResult);
    hasAutoSavedFinishedGame = gameOver;

    // Khôi phục lịch sử chat
    chatHistory = gameMode === 'ai' && Array.isArray(data.chatHistory) ? data.chatHistory.slice() : [];
    chatMessagesEl.innerHTML = coachWelcome;
    for (const msg of chatHistory) {
      appendChatMsg(msg.role === 'user' ? 'user' : 'bot', msg.text || '');
    }

    drawBoardSVG();
    render();
    renderGameOverOverlay();
    return true;
  }

  async function readAutoSave() {
    const cached = localStorage.getItem('xiangqi_autosave');
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const data = await res.json();
        if (data?.moves?.length) return data;
      }
    } catch {}

    try {
      const data = JSON.parse(cached || 'null');
      return data?.moves?.length ? data : null;
    } catch {
      return null;
    }
  }

  // --- Hộp thoại Ván đã lưu ---
  const btnSaves = document.getElementById('btn-saves');
  const savesModal = document.getElementById('saves-modal');
  const btnCloseSaves = document.getElementById('btn-close-saves');
  const saveNameInput = document.getElementById('save-name-input');
  const btnSaveCurrent = document.getElementById('btn-save-current');
  const savesListEl = document.getElementById('saves-list');

  async function fetchSaves() {
    try {
      const res = await fetch('/api/saves');
      if (res.ok) return await res.json();
    } catch {}
    return JSON.parse(localStorage.getItem('xiangqi_saved_games') || '[]');
  }

  async function renderSavesList() {
    const items = await fetchSaves();
    if (items.length === 0) {
      savesListEl.innerHTML = '<div class="empty-hint">Chưa có ván cờ nào được lưu.</div>';
      return;
    }
    savesListEl.innerHTML = '';
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'save-item';
      row.innerHTML = `
        <div class="save-info">
          <div class="save-title">${formatChatText(item.name || 'Ván cờ')}</div>
          <div class="save-meta">${item.moveCount || 0} nước • ${item.opening || 'Chưa rõ'} • ${item.updatedAt || ''}</div>
        </div>
        <div class="save-actions">
          <button class="btn btn-primary btn-load">Mở ván</button>
          <button class="btn btn-secondary btn-replay">Phát lại</button>
          <button class="btn btn-secondary btn-del">Xóa</button>
        </div>
      `;
      row.querySelector('.btn-load').addEventListener('click', async () => {
        if (!await confirmDeparture('Mở ván đã lưu')) return;
        setGameMode(item.data.mode === 'local' ? 'local' : 'ai', false, true, false);
        stopReplayAuto();
        restoreGameData(item.data);
        syncStateToServer();
        savesModal.close();
        if (gameMode === 'ai' && turn !== playerSide && !gameOver) triggerAI();
      });
      row.querySelector('.btn-replay').addEventListener('click', async () => {
        if (!await confirmDeparture('Phát lại ván đã lưu')) return;
        setGameMode(item.data.mode === 'local' ? 'local' : 'ai', false, true, false);
        stopReplayAuto();
        restoreGameData(item.data);
        savesModal.close();
        openMoveHistory();
        jumpToPly(0, false);
        startReplayAuto();
      });
      row.querySelector('.btn-del').addEventListener('click', async () => {
        try {
          await fetch(`/api/saves/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        } catch {}
        const local = JSON.parse(localStorage.getItem('xiangqi_saved_games') || '[]').filter((x) => x.id !== item.id);
        localStorage.setItem('xiangqi_saved_games', JSON.stringify(local));
        renderSavesList();
      });
      savesListEl.appendChild(row);
    }
  }

  btnSaves.addEventListener('click', () => {
    openDialog(savesModal);
    renderSavesList();
  });

  btnCloseSaves.addEventListener('click', () => savesModal.close());
  savesModal.addEventListener('click', (e) => {
    if (e.target === savesModal) savesModal.close();
  });

  async function saveCurrentGameToLibrary(customName) {
    const nowStr = new Date().toLocaleString('vi-VN');
    const name = (customName || '').trim() || `Ván ${detectOpening(history)} (${nowStr})`;
    const payload = buildGamePayload();
    payload.name = name;
    payload.id = `save-${Date.now()}`;

    try {
      await fetch('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {}

    const local = JSON.parse(localStorage.getItem('xiangqi_saved_games') || '[]');
    local.unshift({
      id: payload.id,
      name,
      updatedAt: nowStr,
      opening: payload.opening,
      moveCount: payload.moves.length,
      data: payload,
    });
    localStorage.setItem('xiangqi_saved_games', JSON.stringify(local.slice(0, 30)));
  }

  btnSaveCurrent.addEventListener('click', async () => {
    const name = saveNameInput.value.trim();
    saveNameInput.value = '';
    await saveCurrentGameToLibrary(name);
    renderSavesList();
  });

  async function handleUserQuestion(q) {
    const trimmed = q.trim();
    if (gameMode !== 'ai' || !trimmed || chatMessagesEl.querySelector('[data-coach-pending]')) return;
    appendChatMsg('user', trimmed);
    chatHistory.push({ role: 'user', text: trimmed });
    const currentChat = chatHistory;
    const loadingEl = appendChatMsg('bot', 'Đang phân tích...');
    loadingEl.dataset.coachPending = '';
    const position = board;
    const res = await answerQuestion(
      trimmed,
      { board: position, turn, history: history.slice(), playerSide, gameOver },
      geminiApiKey,
      (lower, state) => runAiTask('localAnswer', [lower, state], localAnswer)
    );
    delete loadingEl.dataset.coachPending;
    if (gameMode !== 'ai' || chatHistory !== currentChat || !matchVisible()) return;
    loadingEl.innerHTML = formatChatText(res.text);
    chatHistory.push({ role: 'bot', text: res.text });
    Sound.playChatPing();
    if (res.highlightMove && position === board && !gameOver) {
      suggestedMove = res.highlightMove;
      renderHints();
    }
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
    syncStateToServer();
  }

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = chatInput.value;
    chatInput.value = '';
    if (gameMode === 'pvp') {
      sendPvpChat(q);
      return;
    }
    handleUserQuestion(q);
  });

  document.querySelectorAll('#coach-quick-row .chip').forEach((btn) => {
    btn.addEventListener('click', () => handleUserQuestion(btn.dataset.q));
  });

  document.querySelectorAll('#pvp-quick-row .pvp-chip').forEach((btn) => {
    btn.addEventListener('click', () => sendPvpChat(btn.dataset.pvpMsg));
  });

  btnToggleKey.addEventListener('click', () => {
    apiKeyBox.classList.toggle('hidden');
  });

  btnSaveKey.addEventListener('click', () => {
    geminiApiKey = geminiKeyInput.value.trim();
    localStorage.setItem('xiangqi_gemini_key', geminiApiKey);
    apiKeyBox.classList.add('hidden');
    appendChatMsg(
      'bot',
      geminiApiKey
        ? 'Đã lưu Gemini API Key! Bây giờ bạn có thể hỏi tự do mọi thứ về ván cờ.'
        : 'Đã xóa API Key — chuyển về chế độ phân tích tại chỗ.'
    );
  });

  // --- Chế độ Phát lại (Replay) ---
  const btnRepFirst = document.getElementById('btn-rep-first');
  const btnRepPrev = document.getElementById('btn-rep-prev');
  const btnRepPlay = document.getElementById('btn-rep-play');
  const btnRepNext = document.getElementById('btn-rep-next');
  const btnRepLast = document.getElementById('btn-rep-last');
  const btnRepLive = document.getElementById('btn-rep-live');

  function jumpToPly(ply, animate = false) {
    const clamped = Math.max(0, Math.min(history.length, ply));
    viewPly = clamped >= history.length ? null : clamped;
    selected = null;
    legalHints = [];
    suggestedMove = null;
    const stepItem = clamped > 0 ? history[clamped - 1] : null;
    pendingSlideMove = animate && stepItem ? stepItem.move : null;
    if (animate && stepItem) {
      Sound.playPickup();
      onSlideImpact = () => {
        if (stepItem.captured) {
          triggerCaptureFX(stepItem.captured, stepItem.move.toR, stepItem.move.toC);
          Sound.playCapture();
        } else {
          Sound.playMove();
        }
        if (stepItem.inCheck) {
          triggerCheckFX();
          setTimeout(() => Sound.playCheck(), 90);
        }
      };
    }
    render();
    renderGameOverOverlay();
  }

  function stopReplayAuto() {
    if (replayTimer) {
      clearInterval(replayTimer);
      replayTimer = null;
    }
    if (btnRepPlay) {
      btnRepPlay.classList.remove('playing');
      document.getElementById('replay-action-label').textContent = 'Phát lại';
    }
  }

  function startReplayAuto() {
    if (history.length === 0) return;
    overlayDismissed = true;
    stopReplayAuto();
    if (viewPly === null || viewPly >= history.length) {
      jumpToPly(0, false);
    }
    btnRepPlay.classList.add('playing');
    document.getElementById('replay-action-label').textContent = 'Tạm dừng';

    const stepForward = () => {
      const cur = viewPly === null ? history.length : viewPly;
      if (cur >= history.length) {
        stopReplayAuto();
        return;
      }
      jumpToPly(cur + 1, true);
      if (cur + 1 >= history.length) {
        stopReplayAuto();
      }
    };

    replayTimer = setInterval(stepForward, 1200);
  }

  btnRepFirst.addEventListener('click', () => { stopReplayAuto(); jumpToPly(0, false); });
  btnRepPrev.addEventListener('click', () => {
    stopReplayAuto();
    const cur = viewPly === null ? history.length : viewPly;
    jumpToPly(cur - 1, false);
  });
  btnRepNext.addEventListener('click', () => {
    stopReplayAuto();
    const cur = viewPly === null ? history.length : viewPly;
    if (cur < history.length) jumpToPly(cur + 1, true);
  });
  btnRepLast.addEventListener('click', () => { stopReplayAuto(); jumpToPly(history.length, false); });
  if (btnRepLive) {
    btnRepLive.addEventListener('click', () => { stopReplayAuto(); jumpToPly(history.length, false); });
  }
  btnRepPlay.addEventListener('click', () => {
    if (replayTimer) stopReplayAuto();
    else startReplayAuto();
  });

  // --- Chế độ Chơi với bạn bè (PvP Online / Phòng riêng) ---
  function formatClock(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return '∞';
    const s = Math.ceil(sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function showPvpError(msg) {
    if (!pvpModalError) return;
    pvpModalError.textContent = msg || '';
    pvpModalError.classList.toggle('hidden', !msg);
  }

  function openPvpModal() {
    if (!pvpModal) return;
    showPvpError('');
    if (pvpRoomId && pvpRoom) {
      pvpSetupView.classList.add('hidden');
      pvpShareView.classList.remove('hidden');
    } else {
      pvpSetupView.classList.remove('hidden');
      pvpShareView.classList.add('hidden');
    }
    openDialog(pvpModal);
  }

  pvpModal.addEventListener('cancel', (event) => {
    if (roomRequestPending && !pvpRoomId) event.preventDefault();
  });

  function closePvpModal() {
    if (roomRequestPending && !pvpRoomId) return;
    if (pvpModal) pvpModal.close();
  }

  function stopPvpTimersAndStream() {
    pendingPvpMove = null;
    pvpSeat = null;
    pvpRematchRequest = null;
    pvpRematchError = '';
    clearTimeout(pvpRematchTimer);
    pvpRematchTimer = null;
    if (pvpEventSource) {
      pvpEventSource.close();
      pvpEventSource = null;
    }
    if (pvpClockTimer) {
      clearInterval(pvpClockTimer);
      pvpClockTimer = null;
    }
  }

  function renderPvpClocks() {
    if (!pvpClockBar || gameMode !== 'pvp') return;
    if (!pvpRoom) {
      pvpClockRed.innerHTML = 'Đỏ: <strong>--:--</strong>';
      pvpClockBlack.innerHTML = 'Đen: <strong>--:--</strong>';
      pvpClockMove.textContent = 'Nước: --';
      return;
    }
    const gTime = pvpRoom.gameTimeSec;
    const mTime = pvpRoom.moveTimeoutSec;
    const redStr = gTime > 0 ? formatClock(pvpRoom.redTimeLeft) : '∞';
    const blackStr = gTime > 0 ? formatClock(pvpRoom.blackTimeLeft) : '∞';
    const moveStr = mTime > 0 ? `${Math.ceil(pvpRoom.moveTimeLeft)}s` : '∞';

    pvpClockRed.innerHTML = `Đỏ${playerSide === 'r' ? ' (Bạn)' : ''}: <strong>${redStr}</strong>`;
    pvpClockBlack.innerHTML = `Đen${playerSide === 'b' ? ' (Bạn)' : ''}: <strong>${blackStr}</strong>`;
    pvpClockMove.textContent = `Nước: ${moveStr}`;

    pvpClockRed.classList.toggle('active', pvpRoom.status === 'playing' && pvpRoom.turn === 'r');
    pvpClockBlack.classList.toggle('active', pvpRoom.status === 'playing' && pvpRoom.turn === 'b');
    pvpClockRed.classList.toggle('low', gTime > 0 && pvpRoom.redTimeLeft > 0 && pvpRoom.redTimeLeft <= 30);
    pvpClockBlack.classList.toggle('low', gTime > 0 && pvpRoom.blackTimeLeft > 0 && pvpRoom.blackTimeLeft <= 30);
  }

  function updatePvpShareUI(room) {
    if (!room) return;
    const shareUrl = `https://chinesechess-yqxn.onrender.com/?room=${encodeURIComponent(room.roomId)}`;
    if (pvpShareLinkInput) pvpShareLinkInput.value = shareUrl;
    if (pvpRoomCodeEl) pvpRoomCodeEl.textContent = room.roomId;
    if (pvpQrBox && window.XiangqiQR && pvpQrBox.dataset.shareUrl !== shareUrl) {
      pvpQrBox.innerHTML = window.XiangqiQR.renderSVG(shareUrl, 160);
      pvpQrBox.dataset.shareUrl = shareUrl;
    }
    const timeLabel = room.gameTimeSec > 0 ? `${Math.round(room.gameTimeSec / 60)} phút` : 'Không giới hạn';
    const moveLabel = room.moveTimeoutSec > 0 ? `${room.moveTimeoutSec}s/nước` : 'Không giới hạn';
    const mySideLabel = playerSide === 'r' ? 'Đỏ (đi trước)' : 'Đen (đi sau)';
    if (pvpRoomSummary) {
      pvpRoomSummary.innerHTML = `Phòng <strong>${room.roomId}</strong> • Phe của bạn: <strong>${mySideLabel}</strong><br>Thời gian: <strong>${timeLabel}</strong> • Timeout nước: <strong>${moveLabel}</strong>`;
    }
    if (pvpLobbyStatus) {
      pvpLobbyStatus.textContent =
        room.status === 'waiting'
          ? 'Đang chờ đối phương vào phòng...'
          : room.status === 'playing'
          ? 'Đã đủ 2 người — Ván đấu đang diễn ra!'
          : 'Ván đấu đã kết thúc.';
    }
  }

  function clearMobileChatPreview() {
    mobileChatPreview.textContent = '';
    const isOpen = mobileChatButton.getAttribute('aria-expanded') === 'true';
    mobileChatButton.setAttribute('aria-label', isOpen ? 'Đóng chat' : 'Chat');
  }

  function syncPvpChatUI(chatList, isInitial) {
    if (!Array.isArray(chatList)) return;
    let latestOpponentMessage = null;
    for (const msg of chatList) {
      if (pvpRenderedChatIds.has(msg.id)) continue;
      pvpRenderedChatIds.add(msg.id);
      if (msg.side === 'sys') {
        appendChatMsg('bot', `📢 ${msg.text}`);
      } else {
        const isMe = msg.fromSeat ? msg.fromSeat === pvpSeat : msg.side === playerSide;
        const prefix = isMe ? '' : `[${msg.side === 'r' ? 'Đỏ' : 'Đen'}] `;
        appendChatMsg(isMe ? 'user' : 'bot', `${prefix}${msg.text}`);
        if (!isMe) latestOpponentMessage = `${prefix}${msg.text}`;
      }
    }
    if (latestOpponentMessage === null) return;
    Sound.playChatPing();
    if (!isInitial && mobileLayout.matches && mobileChatButton.getAttribute('aria-expanded') === 'false') {
      mobileChatPreview.textContent = latestOpponentMessage;
      mobileChatButton.setAttribute('aria-label', 'Chat · Có tin nhắn mới');
    }
  }

  function applyPvpRoomState(room, isInitial = false, reconcile = false) {
    if (!room) return;
    const sameRoom = pvpRoom?.roomId === room.roomId;
    if (!isInitial && (gameMode !== 'pvp' || room.roomId !== pvpRoomId)) return;
    if (!isInitial && sameRoom &&
        ((supportsPvpRematch(pvpRoom) && !supportsPvpRematch(room)) ||
         room.gameId < pvpRoom.gameId || room.version < pvpRoom.version)) return;

    const newGame = sameRoom && Number.isInteger(room.gameId) && room.gameId !== pvpRoom.gameId;
    if (isInitial || newGame) {
      stopReplayAuto();
      viewPly = null;
      selected = null;
      legalHints = [];
      suggestedMove = null;
      dragState = null;
      suppressNextClick = false;
      hasAutoSavedFinishedGame = false;
      pendingPvpMove = null;
      pendingSlideMove = null;
      pendingImpactMove = null;
      onSlideImpact = null;
      overlayDismissed = false;
      showsRematchChoices = false;
      pvpRematchRequest = null;
      pvpRematchError = '';
    }

    // Clock snapshots must never replace the DOM nodes running a move animation.
    if (!isInitial && !reconcile && sameRoom && !newGame && room.version === pvpRoom.version) {
      for (const key of ['redTimeLeft', 'blackTimeLeft', 'moveTimeLeft']) {
        pvpRoom[key] = Math.min(pvpRoom[key], room[key]);
      }
      renderPvpClocks();
      return;
    }
    const prevStatus = pvpRoom ? pvpRoom.status : null;
    const prevSide = playerSide;
    const prevLen = history.length;
    pvpRoom = room;

    // A chat or clock response can arrive before the server sees our local move.
    if (!isInitial && !reconcile && pendingPvpMove && room.status === 'playing' &&
        room.moves.length < history.length) {
      renderPvpClocks();
      syncPvpChatUI(room.chat, false);
      return;
    }

    const side = pvpSeat === 'host' ? room.hostSide : pvpSeat === 'guest' ? room.guestSide : null;
    if (side === 'r' || side === 'b') playerSide = side;
    if (isInitial || prevSide !== playerSide) drawBoardSVG();

    const moves = room.moves || [];
    const movesChanged = newGame || moves.length !== prevLen || moves.some((item, index) => {
      const previous = history[index];
      return item.side !== previous.side || item.notation !== previous.notation ||
        ['fromR', 'fromC', 'toR', 'toC'].some((key) => item.move[key] !== previous.move[key]);
    });

    // Dựng lại history khi biên bản thực sự thay đổi.
    const rebuilt = [];
    let curB = createInitialBoard();
    for (const item of movesChanged || isInitial ? moves : []) {
      const nextB = applyMove(curB, item.move);
      rebuilt.push({
        side: item.side,
        move: item.move,
        notation: item.notation,
        boardBefore: curB,
        boardAfter: nextB,
        captured: item.captured,
        inCheck: item.inCheck,
      });
      curB = nextB;
    }

    const gotNewMove = !isInitial && !newGame && rebuilt.length > prevLen;
    const newMoveItem = gotNewMove ? rebuilt[rebuilt.length - 1] : null;

    if (movesChanged || isInitial) history = rebuilt;
    board = room.board;
    turn = room.turn;
    gameResult = null;
    pvpEndReason = room.endReason || null;
    resignedSide = room.endReason === 'resign' && room.winner ? (room.winner === 'r' ? 'b' : 'r') : null;
    gameOver = room.status === 'finished';

    if (newMoveItem && newMoveItem.side !== playerSide) {
      pendingSlideMove = newMoveItem.move;
      onSlideImpact = () => {
        playMoveHaptic(Boolean(newMoveItem.captured));
        if (newMoveItem.captured) {
          triggerCaptureFX(newMoveItem.captured, newMoveItem.move.toR, newMoveItem.move.toC);
          Sound.playCapture();
        } else {
          Sound.playMove();
        }
        if (newMoveItem.inCheck) {
          triggerCheckFX();
          setTimeout(() => Sound.playCheck(), 90);
        }
      };
    }

    if (prevStatus === 'waiting' && room.status === 'playing') {
      closePvpModal();
    }

    updatePvpShareUI(room);
    renderPvpClocks();
    syncPvpChatUI(room.chat, isInitial);
    renderPvpRematch();
    schedulePvpRematchRefresh();
    if (isInitial || movesChanged || prevSide !== playerSide) {
      render();
    } else if (prevStatus !== room.status) {
      renderStatus();
    }
    if (isInitial || newGame || prevStatus !== room.status || (reconcile && gameOver)) renderGameOverOverlay();
  }

  function startPvpClockTicker() {
    if (pvpClockTimer) clearInterval(pvpClockTimer);
    pvpClockTimer = setInterval(async () => {
      if (gameMode !== 'pvp' || !pvpRoom || pvpRoom.status !== 'playing') return;
      let hitZero = false;
      if (pvpRoom.gameTimeSec > 0) {
        if (pvpRoom.turn === 'r') {
          pvpRoom.redTimeLeft = Math.max(0, pvpRoom.redTimeLeft - 1);
          if (pvpRoom.redTimeLeft <= 0) hitZero = true;
        } else {
          pvpRoom.blackTimeLeft = Math.max(0, pvpRoom.blackTimeLeft - 1);
          if (pvpRoom.blackTimeLeft <= 0) hitZero = true;
        }
      }
      if (pvpRoom.moveTimeoutSec > 0) {
        pvpRoom.moveTimeLeft = Math.max(0, pvpRoom.moveTimeLeft - 1);
        if (pvpRoom.moveTimeLeft <= 0) hitZero = true;
      }
      renderPvpClocks();
      if (hitZero) await syncPvpRoom(pvpRoomId, pvpToken);
    }, 1000);
  }

  async function syncPvpRoom(roomId, token, signal = AbortSignal.timeout(12000)) {
    if (!roomId || !token) return false;
    try {
      const res = await fetch(pvpUrl(`/api/rooms/${roomId}`), { cache: 'no-store', signal });
      const data = await res.json();
      if (data.ok && pvpRoomId === roomId && pvpToken === token) {
        applyPvpRoomState(data.room);
        return true;
      }
    } catch {}
    return false;
  }

  function connectPvpStream(roomId) {
    if (pvpEventSource) pvpEventSource.close();
    const token = pvpToken;
    const stream = new EventSource(pvpUrl(`/api/rooms/${roomId}/events`));
    pvpEventSource = stream;
    stream.onopen = () => {
      if (pvpEventSource === stream) syncPvpRoom(roomId, token);
    };
    stream.onmessage = (ev) => {
      if (pvpEventSource !== stream) return;
      try {
        applyPvpRoomState(JSON.parse(ev.data));
      } catch {}
    };
    startPvpClockTicker();
  }

  async function createPvpRoom() {
    if (roomRequestPending) return;
    roomRequestPending = true;
    showPvpError('');
    try {
      const res = await fetch(pvpUrl('/api/rooms'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostSide: pvpHostSideSelect ? pvpHostSideSelect.value : 'random',
          gameTimeSec: pvpGameTimeSelect ? pvpGameTimeSelect.value : '600',
          moveTimeoutSec: pvpMoveTimeoutSelect ? pvpMoveTimeoutSelect.value : '60',
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        showPvpError(data.error || 'Không tạo được phòng.');
        return;
      }
      pvpRoomId = data.roomId;
      pvpToken = data.playerToken;
      pvpSeat = data.role;
      if (data.side === 'r' || data.side === 'b') playerSide = data.side;
      localStorage.setItem(`xiangqi_pvp_token_${pvpRoomId}`, pvpToken);
      history = [];
      pvpRenderedChatIds = new Set();
      clearMobileChatPreview();
      chatMessagesEl.innerHTML = '';
      appendChatMsg('bot', `Đã tạo phòng **${pvpRoomId}**. Chia sẻ link hoặc mã QR cho bạn bè nhé!`);
      pvpSetupView.classList.add('hidden');
      pvpShareView.classList.remove('hidden');
      showMatch();
      applyPvpRoomState(data.room, true);
      connectPvpStream(pvpRoomId);
      rememberGameMode();
    } catch {
      showPvpError('Lỗi kết nối tới server.');
    } finally {
      roomRequestPending = false;
    }
  }

  async function joinPvpRoom(roomIdInput, savedToken = null) {
    const rid = (roomIdInput || '').trim().toUpperCase();
    if (!rid) {
      showPvpError('Vui lòng nhập mã phòng.');
      return;
    }
    if (roomRequestPending) return;
    roomRequestPending = true;
    showPvpError('');
    const token = savedToken || localStorage.getItem(`xiangqi_pvp_token_${rid}`) || null;
    try {
      const res = await fetch(pvpUrl(`/api/rooms/${encodeURIComponent(rid)}/join`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerToken: token }),
      });
      const data = await res.json();
      if (!data.ok) {
        showPvpError(data.error || 'Không thể vào phòng.');
        return;
      }
      pvpRoomId = data.roomId;
      pvpToken = data.playerToken;
      pvpSeat = data.role;
      if (data.side === 'r' || data.side === 'b') playerSide = data.side;
      localStorage.setItem(`xiangqi_pvp_token_${pvpRoomId}`, pvpToken);
      history = [];
      pvpRenderedChatIds = new Set();
      clearMobileChatPreview();
      chatMessagesEl.innerHTML = '';
      showMatch();
      applyPvpRoomState(data.room, true);
      connectPvpStream(pvpRoomId);
      rememberGameMode();
      if (data.room.status === 'waiting') {
        openPvpModal();
      } else {
        closePvpModal();
      }
    } catch {
      showPvpError('Lỗi kết nối tới server.');
    } finally {
      roomRequestPending = false;
    }
  }

  async function sendPvpMove(move, notation) {
    if (!pvpRoomId || !pvpToken) return;
    const request = { roomId: pvpRoomId, gameId: pvpRoom?.gameId };
    pendingPvpMove = request;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(pvpUrl(`/api/rooms/${request.roomId}/move`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerToken: pvpToken, gameId: request.gameId, move, notation }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (pendingPvpMove !== request) return;
      if (data.ok && data.room) {
        applyPvpRoomState(data.room);
        return;
      }
    } catch {
      if (pendingPvpMove !== request) return;
    } finally {
      clearTimeout(timeout);
      if (pendingPvpMove === request) pendingPvpMove = null;
    }
    if (pvpRoomId === request.roomId && pvpRoom) {
      applyPvpRoomState(pvpRoom, false, true);
    }
  }

  async function sendPvpChat(text) {
    const clean = (text || '').trim();
    if (!clean || !pvpRoomId || !pvpToken) return;
    try {
      const res = await fetch(pvpUrl(`/api/rooms/${pvpRoomId}/chat`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerToken: pvpToken, text: clean }),
      });
      const data = await res.json();
      if (data.ok && data.room) {
        applyPvpRoomState(data.room);
      }
    } catch {}
  }

  let pvpResigning = false;
  async function requestPvpResign() {
    if (!pvpRoomId || !pvpToken || pvpResigning) return false;
    pvpResigning = true;
    const roomId = pvpRoomId;
    const token = pvpToken;
    const gameId = pvpRoom?.gameId;
    try {
      const res = await fetch(pvpUrl(`/api/rooms/${roomId}/resign`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerToken: token, gameId }),
      });
      const data = await res.json();
      if (pvpRoomId !== roomId || pvpToken !== token || pvpRoom?.gameId !== gameId) return false;
      if (data.ok && data.room) {
        applyPvpRoomState(data.room);
        return true;
      }
      if (pvpRoom?.status === 'finished') return true;
      await showMatchError(data.error || 'Chưa thể đầu hàng. Vui lòng thử lại.');
    } catch {
      await showMatchError('Lỗi kết nối tới phòng PvP. Vui lòng thử lại.');
    } finally {
      pvpResigning = false;
    }
    return false;
  }

  function supportsPvpRematch(room) {
    return Number.isInteger(room?.gameId) && Number.isInteger(room.version) &&
      Object.hasOwn(room, 'rematchOffer') && Object.hasOwn(room, 'rematchResult');
  }

  function schedulePvpRematchRefresh(minDelay = 0) {
    clearTimeout(pvpRematchTimer);
    pvpRematchTimer = null;
    const offer = pvpRoom?.rematchOffer;
    if (!Number.isFinite(offer?.expiresAtMs)) return;
    const roomId = pvpRoomId;
    const token = pvpToken;
    // This timer asks the server for the outcome. Only its snapshot can expire the offer.
    const delay = Math.min(31000, Math.max(minDelay, offer.expiresAtMs - Date.now() + 100));
    pvpRematchTimer = setTimeout(async () => {
      pvpRematchTimer = null;
      await syncPvpRoom(roomId, token);
      if (pvpRoomId === roomId && pvpToken === token && pvpRoom?.rematchOffer?.id === offer.id &&
          pvpRematchTimer === null) schedulePvpRematchRefresh(5000);
    }, delay);
  }

  function renderPvpRematch() {
    const room = gameMode === 'pvp' ? pvpRoom : null;
    const canOffer = room?.status === 'finished' && room.playersJoined === 2;
    const supported = supportsPvpRematch(room) && (pvpSeat === 'host' || pvpSeat === 'guest');
    const offer = canOffer && supported && room.rematchOffer?.gameId === room.gameId ? room.rematchOffer : null;
    const outgoing = offer?.fromSeat === pvpSeat;
    const result = room?.rematchResult;
    const resultText = {
      accepted: 'Đã đồng ý đánh lại.',
      declined: 'Lời mời đánh lại đã bị từ chối.',
      cancelled: 'Lời mời đánh lại đã được hủy.',
      expired: 'Lời mời đánh lại đã hết hạn.',
    };
    let message = '';
    if (canOffer && !supported) {
      message = 'Máy chủ hiện chưa hỗ trợ đánh lại. Vui lòng thử lại sau khi máy chủ được cập nhật.';
    } else if (offer) {
      message = outgoing
        ? offer.swapSides ? 'Đang chờ đối thủ đồng ý đổi phe…' : 'Đang chờ đối thủ đồng ý đánh lại…'
        : offer.swapSides ? 'Đối thủ mời đánh lại và đổi phe.' : 'Đối thủ mời đánh lại, giữ nguyên phe.';
    } else if (result && (result.gameId === room.gameId ||
                         (result.status === 'accepted' && !room.moves.length && room.status === 'playing'))) {
      message = resultText[result.status] || '';
    }
    btnNewGame.disabled = gameMode === 'pvp' && (!canOffer || !supported || Boolean(offer || pvpRematchRequest));
    pvpRematch.classList.toggle('hidden', !(offer || message || (room && pvpRematchError)));
    if (room) renderGameOverActions();
    pvpRematchStatus.textContent = message;
    pvpRematchErrorEl.textContent = pvpRematchError;
    for (const button of pvpRematchButtons) {
      const action = button.dataset.rematch;
      const visible = offer && (outgoing ? action === 'cancel' : action === 'accept' || action === 'decline');
      button.classList.toggle('hidden', !visible);
      button.disabled = !supported || Boolean(pvpRematchRequest);
    }
  }

  async function requestPvpRematch(action, swapSides) {
    if (!pvpRoomId || !pvpToken || pvpRematchRequest ||
        pvpRoom?.status !== 'finished' || pvpRoom.playersJoined !== 2 || !supportsPvpRematch(pvpRoom) ||
        (pvpSeat !== 'host' && pvpSeat !== 'guest')) return;
    const offer = pvpRoom.rematchOffer;
    if (action === 'offer' ? Boolean(offer)
        : (!offer || offer.gameId !== pvpRoom.gameId || (offer.fromSeat === pvpSeat) !== (action === 'cancel'))) return;
    const roomId = pvpRoomId;
    const token = pvpToken;
    const previousResultId = pvpRoom.rematchResult?.id;
    const request = action === 'offer'
      ? { action, swapSides, gameId: pvpRoom.gameId, requestId: crypto.randomUUID?.() ||
          Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-') }
      : { action, offerId: pvpRoom.rematchOffer?.id };
    if (action !== 'offer' && !request.offerId) return;
    pvpRematchRequest = request;
    pvpRematchError = '';
    renderPvpRematch();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(pvpUrl(`/api/rooms/${roomId}/rematch`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerToken: token, ...request }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (pvpRematchRequest !== request) return;
      if (data.room) applyPvpRoomState(data.room);
      if (!data.ok) {
        pvpRematchError = data.error || 'Không thể xử lý lời mời đánh lại.';
        renderPvpRematch();
        await syncPvpRoom(roomId, token, AbortSignal.timeout(5000));
      }
    } catch {
      if (pvpRematchRequest !== request) return;
      pvpRematchError = 'Mất kết nối khi gửi yêu cầu. Đang đồng bộ lại với máy chủ…';
      renderPvpRematch();
      const synced = await syncPvpRoom(roomId, token, AbortSignal.timeout(5000));
      if (pvpRematchRequest === request) {
        const visibleOffer = pvpRoom.rematchOffer || pvpRoom.rematchResult;
        const acknowledged = action === 'offer'
          ? visibleOffer?.gameId === request.gameId && visibleOffer.fromSeat === pvpSeat &&
            visibleOffer.swapSides === swapSides && visibleOffer.id !== previousResultId
          : pvpRoom.rematchResult?.id === request.offerId &&
            pvpRoom.rematchResult.status === ({ accept: 'accepted', decline: 'declined', cancel: 'cancelled' })[action];
        pvpRematchError = synced && acknowledged ? '' : 'Chưa xác nhận được yêu cầu đánh lại.';
      }
    } finally {
      clearTimeout(timeout);
      if (pvpRematchRequest === request) {
        pvpRematchRequest = null;
        renderPvpRematch();
      }
    }
  }

  for (const button of pvpRematchButtons) {
    button.addEventListener('click', () => requestPvpRematch(button.dataset.rematch, button.dataset.swap === 'true'));
  }

  function leavePvpRoom() {
    clearMobileChatPreview();
    stopPvpTimersAndStream();
    pvpRoomId = null;
    pvpToken = null;
    pvpRoom = null;
    renderPvpRematch();
    pvpEndReason = null;
    rememberGameMode();
    render();
    renderGameOverOverlay();
  }

  function rememberGameMode() {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({
      ...window.history.state,
      gameMode,
      pvpRoomId,
    }, '', url);
  }

  function setGameMode(mode, shouldOpenModal = true, remember = true, reset = true) {
    clearMobileChatPreview();
    gameMode = mode === 'pvp' ? 'pvp' : mode === 'local' ? 'local' : 'ai';
    const isPvp = gameMode === 'pvp';
    const isAi = gameMode === 'ai';
    document.body.classList.toggle('mode-pvp', isPvp);
    const isLocal = gameMode === 'local';
    document.body.classList.toggle('mode-local', isLocal);
    chatPanelEl.classList.toggle('hidden', isLocal);
    mobileChatButton.classList.toggle('hidden', isLocal);
    btnForestChat?.classList.toggle('hidden', isLocal);
    if (isLocal) matchScreen.dispatchEvent(new Event('local-mode-entered'));

    document.getElementById('btn-toggle-chat').classList.toggle('hidden', !isPvp);
    document.getElementById('btn-coach').classList.toggle('hidden', !isAi);
    if (aiControlsGroup) aiControlsGroup.classList.toggle('hidden', !isAi);
    if (btnPvpLobby) btnPvpLobby.classList.toggle('hidden', !isPvp);
    if (pvpClockBar) pvpClockBar.classList.toggle('hidden', !isPvp);

    if (chatPanelTitle) {
      chatPanelTitle.textContent = isPvp ? 'Chat với đối phương' : 'Chat Huấn Luyện Viên';
    }
    if (isPvp && apiKeyBox) apiKeyBox.classList.add('hidden');
    if (coachQuickRow) coachQuickRow.classList.toggle('hidden', isPvp);
    if (pvpQuickRow) pvpQuickRow.classList.toggle('hidden', !isPvp);
    if (chatInput) {
      chatInput.placeholder = isPvp ? 'Nhắn tin cho đối phương...' : 'Hỏi về nước đi hoặc thế cờ...';
    }

    if (isPvp) {
      suggestedMove = null;
      aiThinking = false;
      if (!pvpRoomId && chatMessagesEl) {
        chatMessagesEl.innerHTML = '';
        appendChatMsg('bot', 'Chế độ **Chơi với bạn bè**: Hãy tạo phòng hoặc nhập mã phòng để bắt đầu đấu và trò chuyện với đối phương.');
      }
      renderPvpClocks();
      renderPvpRematch();
      if (shouldOpenModal && !pvpRoomId) openPvpModal();
      render();
    } else {
      stopPvpTimersAndStream();
      pvpRoomId = null;
      pvpToken = null;
      pvpRoom = null;
      renderPvpRematch();
      pvpEndReason = null;
      closePvpModal();
      if (isAi && shouldOpenModal) {
        openAiModal();
      } else if (reset) {
        startNewGame();
      }
    }
    if (remember) rememberGameMode();
  }

  const aiModal = document.getElementById('ai-modal');
  const btnCloseAi = document.getElementById('btn-close-ai');
  const aiModalLevel = document.getElementById('ai-modal-level');
  const aiModalSide = document.getElementById('ai-modal-side');
  const btnStartAiGame = document.getElementById('btn-start-ai-game');

  function openAiModal() {
    if (!aiModal) return;
    aiModal.dataset.fromHome = String(!matchVisible());
    if (aiModalLevel && aiLevelSelect) aiModalLevel.value = aiLevelSelect.value;
    if (aiModalSide && playerSideSelect) aiModalSide.value = playerSideSelect.value;
    openDialog(aiModal);
  }

  function closeAiModal() {
    if (aiModal) aiModal.close();
  }

  if (btnCloseAi) btnCloseAi.addEventListener('click', closeAiModal);
  if (aiModal) {
    aiModal.addEventListener('click', (e) => {
      if (e.target === aiModal) closeAiModal();
    });
  }
  if (btnStartAiGame) {
    btnStartAiGame.addEventListener('click', () => {
      const fromHome = aiModal.dataset.fromHome === 'true';
      if (aiModalLevel && aiLevelSelect) {
        aiLevelSelect.value = aiModalLevel.value;
        localStorage.setItem('xiangqi_ai_level', aiLevelSelect.value);
      }
      if (aiModalSide && playerSideSelect) {
        playerSideSelect.value = aiModalSide.value;
        configuredSide = playerSideSelect.value;
        localStorage.setItem('xiangqi_player_side', playerSideSelect.value);
      }
      closeAiModal();
      if (fromHome) {
        showMatch();
        setGameMode('ai', false);
      } else {
        startNewGame();
      }
    });
  }

  const btnSettings = document.getElementById('btn-settings');
  const settingsModal = document.getElementById('settings-modal');
  const btnCloseSettings = document.getElementById('btn-close-settings');
  if (btnSettings && settingsModal) {
    btnSettings.addEventListener('click', () => openDialog(settingsModal));
    settingsModal.addEventListener('click', (e) => {
      if (e.target === settingsModal) settingsModal.close();
    });
  }
  if (btnCloseSettings && settingsModal) {
    btnCloseSettings.addEventListener('click', () => settingsModal.close());
  }

  // Ngăn kéo nổi Chat & Biên bản riêng cho chế độ Rừng Cổ Tích (forest)
  const btnForestChat = document.getElementById('btn-forest-chat');
  const btnForestMoves = document.getElementById('btn-forest-moves');
  const chatPanelEl = document.querySelector('.chat-panel');
  const movesPanelEl = document.querySelector('.moves-panel');

  function closeForestDrawers() {
    if (chatPanelEl) chatPanelEl.classList.remove('forest-open');
    if (movesPanelEl) movesPanelEl.classList.remove('forest-open');
    if (btnForestChat) btnForestChat.classList.remove('active');
    if (btnForestMoves) btnForestMoves.classList.remove('active');
    document.getElementById('btn-toggle-moves').setAttribute('aria-expanded', 'false');
    document.getElementById('btn-coach').setAttribute('aria-expanded', 'false');
    document.getElementById('btn-toggle-chat').setAttribute('aria-expanded', 'false');
  }

  if (btnForestChat && chatPanelEl) {
    btnForestChat.addEventListener('click', (e) => {
      if (gameMode === 'local') return;
      e.stopPropagation();
      const willOpen = !chatPanelEl.classList.contains('forest-open');
      closeForestDrawers();
      if (willOpen) {
        chatPanelEl.classList.add('forest-open');
        btnForestChat.classList.add('active');
        document.getElementById('btn-coach').setAttribute('aria-expanded', String(gameMode !== 'pvp'));
        document.getElementById('btn-toggle-chat').setAttribute('aria-expanded', String(gameMode === 'pvp'));
      }
    });
  }
  if (btnForestMoves && movesPanelEl) {
    btnForestMoves.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !movesPanelEl.classList.contains('forest-open');
      closeForestDrawers();
      if (willOpen) {
        movesPanelEl.classList.add('forest-open');
        btnForestMoves.classList.add('active');
        document.getElementById('btn-toggle-moves').setAttribute('aria-expanded', 'true');
      }
    });
  }
  document.addEventListener('click', (e) => {
    if (visualTheme !== 'forest' || mobileLayout.matches) return;
    if (
      (chatPanelEl && chatPanelEl.contains(e.target)) ||
      (movesPanelEl && movesPanelEl.contains(e.target)) ||
      (btnForestChat && btnForestChat.contains(e.target)) ||
      (btnForestMoves && btnForestMoves.contains(e.target))
    ) {
      return;
    }
    closeForestDrawers();
  });
  if (btnPvpLobby) btnPvpLobby.addEventListener('click', openPvpModal);
  if (btnClosePvp) btnClosePvp.addEventListener('click', closePvpModal);
  if (btnCreateRoom) btnCreateRoom.addEventListener('click', createPvpRoom);
  if (btnJoinRoom) btnJoinRoom.addEventListener('click', () => joinPvpRoom(pvpJoinCodeInput?.value));
  if (btnLeaveRoom) btnLeaveRoom.addEventListener('click', async () => {
    if (!await confirmDeparture('Rời phòng')) return;
    showHome();
    openPvpModal();
  });

  document.querySelectorAll('.pvp-tab-btn').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      document.querySelectorAll('.pvp-tab-btn').forEach((b) => b.classList.remove('active'));
      tabBtn.classList.add('active');
      const target = tabBtn.dataset.shareTab;
      document.getElementById('pvp-share-link-pane')?.classList.toggle('hidden', target !== 'link');
      document.getElementById('pvp-share-qr-pane')?.classList.toggle('hidden', target !== 'qr');
    });
  });

  if (btnCopyLink) {
    btnCopyLink.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pvpShareLinkInput.value);
        btnCopyLink.textContent = 'Đã chép!';
        setTimeout(() => (btnCopyLink.textContent = 'Sao chép link'), 1500);
      } catch {}
    });
  }
  if (btnCopyCode) {
    btnCopyCode.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pvpRoomCodeEl.textContent);
        btnCopyCode.textContent = 'Đã chép!';
        setTimeout(() => (btnCopyCode.textContent = 'Sao chép mã'), 1500);
      } catch {}
    });
  }

  const homeScreen = document.getElementById('home-screen');
  const matchScreen = document.querySelector('.app-container');
  const matchMenu = document.getElementById('game-controls');
  const resumeAutosave = document.getElementById('btn-resume-autosave');
  const previousGame = readAutoSave();
  let roomRequestPending = false;

  function matchVisible() {
    return !matchScreen.classList.contains('hidden');
  }

  const matchActionDialog = document.getElementById('match-action-dialog');
  const matchActionTitle = document.getElementById('match-action-title');
  const matchActionMessage = document.getElementById('match-action-message');
  const matchActionCancel = document.getElementById('match-action-cancel');
  const matchActionAccept = document.getElementById('match-action-accept');

  function presentMatchAction({ title, message, action, destructive = false, notice = false }) {
    if (matchActionDialog.open) return Promise.resolve(false);
    const previous = document.querySelector('dialog[open]');
    matchActionDialog.returnValue = '';
    matchActionTitle.textContent = title;
    matchActionMessage.textContent = message;
    matchActionCancel.classList.toggle('hidden', notice);
    matchActionAccept.classList.toggle('is-destructive', destructive);
    matchActionAccept.textContent = action;
    return new Promise((resolve) => {
      matchActionDialog.addEventListener('close', () => {
        const accepted = matchActionDialog.returnValue === 'accept';
        if ((!accepted || notice) && previous && !document.querySelector('dialog[open]')) {
          openDialog(previous);
        }
        resolve(accepted);
      }, { once: true });
      openDialog(matchActionDialog);
    });
  }

  function showMatchError(message) {
    return presentMatchAction({ title: 'Không thể hoàn tất thao tác', message, action: 'Đóng', notice: true });
  }

  function confirmReplacement(action) {
    const active = gameMode === 'pvp' ? pvpRoom?.status === 'playing' : !gameOver;
    return !matchVisible() || !active || presentMatchAction({
      title: `${action}?`,
      message: 'Ván hiện tại sẽ kết thúc.',
      action,
    });
  }

  async function confirmDeparture(action) {
    if (!await confirmReplacement(action)) return false;
    return pvpRoom?.status !== 'playing' || await requestPvpResign();
  }

  function showMatch() {
    homeScreen.classList.add('hidden');
    matchScreen.classList.remove('hidden');
  }

  function showHome() {
    matchMenu.close();
    closePvpModal();
    stopReplayAuto();
    cancelAiTasks();
    aiThinking = false;
    if (pvpRoomId) leavePvpRoom();
    matchScreen.dispatchEvent(new Event('match-closed'));
    matchScreen.classList.add('hidden');
    homeScreen.classList.remove('hidden');
    homeScreen.querySelector('button').focus();
  }

  document.querySelectorAll('[data-start-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      if (roomRequestPending) return;
      const mode = button.dataset.startMode;
      if (mode === 'ai') openAiModal();
      if (mode === 'pvp') setGameMode('pvp', true);
      if (mode === 'local') {
        showMatch();
        setGameMode('local', false);
      }
    });
  });

  document.getElementById('btn-home-settings').addEventListener('click', () => openDialog(settingsModal));
  function openDialog(dialog) {
    if (dialog.open) return;
    document.querySelectorAll('dialog[open]').forEach((open) => open.close());
    dialog.showModal();
  }

  const matchMenuButton = document.getElementById('btn-match-menu');

  function positionMatchMenu() {
    const anchor = matchMenuButton.getBoundingClientRect();
    matchMenu.style.setProperty('--menu-right', `${Math.max(12, innerWidth - anchor.right)}px`);
    matchMenu.style.setProperty('--menu-bottom', `${innerHeight - anchor.top + 8}px`);
  }

  matchMenuButton.addEventListener('click', () => {
    positionMatchMenu();
    openDialog(matchMenu);
  });
  window.addEventListener('resize', () => {
    if (matchMenu.open) positionMatchMenu();
  });
  matchMenu.addEventListener('click', (event) => {
    if (event.target !== matchMenu) return;
    const { left, right, top, bottom } = matchMenu.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      matchMenu.close();
    }
  });
  document.getElementById('btn-home').addEventListener('click', async () => {
    matchMenu.close();
    if (await confirmDeparture('Về menu chính')) showHome();
  });
  function refreshPvpOnResume() {
    if (gameMode !== 'pvp' || !pvpRoomId || !pvpToken) return;
    if (!pvpEventSource || pvpEventSource.readyState === EventSource.CLOSED) {
      connectPvpStream(pvpRoomId);
    }
    syncPvpRoom(pvpRoomId, pvpToken);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshPvpOnResume();
  });
  async function observeNativeAppState() {
    try {
      await window.Capacitor?.Plugins?.App?.addListener('appStateChange', ({ isActive }) => {
        if (isActive) refreshPvpOnResume();
      });
    } catch (error) {
      console.warn('Unable to observe native app state', error);
    }
  }

  previousGame.then((data) => {
    if (data) resumeAutosave.classList.remove('hidden');
  });
  resumeAutosave.addEventListener('click', async () => {
    const data = await previousGame;
    if (!data || !await confirmDeparture('Mở ván tự động lưu')) return;
    matchMenu.close();
    setGameMode(data.mode === 'local' ? 'local' : 'ai', false, true, false);
    if (restoreGameData(data) && gameMode === 'ai' && turn !== playerSide && !gameOver) triggerAI(450);
  });

  drawBoardSVG();
  render();
  initWorkspaceLayout();
  void observeNativeAppState();

  const startupUrl = new URL(window.location.href);
  const invitedRoom = startupUrl.searchParams.get('mode') === 'ai' ? null : startupUrl.searchParams.get('room');
  if (invitedRoom) {
    setGameMode('pvp', true, false);
    joinPvpRoom(invitedRoom);
  }

  // --- VS Code-style Workspace: Kéo đổi chỗ & Kéo giãn kích thước (3 cột hoặc 50:50 có kéo lên/xuống) ---
  function initWorkspaceLayout() {
    const mainLayout = document.getElementById('main-layout');
    const layoutModeSelect = document.getElementById('layout-mode');
    const btnResetLayout = document.getElementById('btn-reset-layout');

    const appContainer = mainLayout.closest('.app-container');
    const chatPanel = mainLayout.querySelector('.workspace-panel[data-panel-id="chat"]');
    const boardPanel = mainLayout.querySelector('.workspace-panel[data-panel-id="board"]');
    const movesPanel = mainLayout.querySelector('.workspace-panel[data-panel-id="moves"]');
    const boardSpace = boardPanel.querySelector('.board-space');
    const boardWrapper = boardSpace.querySelector('.board-wrapper');

    function centerMobileBoard() {
      if (!mobileLayout.matches) return;
      const space = boardSpace.getBoundingClientRect();
      const halfBoardHeight = boardWrapper.getBoundingClientRect().height / 2;
      const screenCenter = window.innerHeight / 2 - space.top;
      const center = Math.max(halfBoardHeight, Math.min(screenCenter, space.height - halfBoardHeight));
      boardSpace.style.setProperty('--mobile-board-center', `${center}px`);
    }

    const boardResizeObserver = new ResizeObserver(centerMobileBoard);
    boardResizeObserver.observe(boardSpace);
    boardResizeObserver.observe(boardWrapper);
    window.addEventListener('resize', centerMobileBoard);


    const mobilePanelSwitch = mainLayout.querySelector('.mobile-panel-switch');

    const workspaceDialog = document.getElementById('mobile-workspace-dialog');
    const workspaceCard = workspaceDialog.querySelector('.modal-card');
    const workspaceTitle = document.getElementById('mobile-workspace-title');

    function setMobilePanel(panelId) {
      const previous = appContainer.dataset.mobilePanel;
      if (previous === panelId) return;
      if (previous) {
        workspaceDialog.close();
        const previousPanel = previous === 'chat' ? chatPanel : movesPanel;
        mainLayout.appendChild(previousPanel);
      }

      appContainer.dataset.mobilePanel = panelId;
      btnToggleMoves.setAttribute('aria-expanded', String(panelId === 'moves'));
      btnCoach.setAttribute('aria-expanded', String(panelId === 'chat' && gameMode === 'ai'));
      btnToggleChat.setAttribute('aria-expanded', String(panelId === 'chat' && gameMode === 'pvp'));
      if (!panelId) return;

      const panel = panelId === 'chat' ? chatPanel : movesPanel;
      workspaceTitle.textContent = panel.querySelector('h2').textContent;
      workspaceCard.appendChild(panel);
      openDialog(workspaceDialog);
      if (panelId === 'chat') {
        clearMobileChatPreview();
        chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
      }
    }

    workspaceDialog.addEventListener('close', () => {
      if (!workspaceDialog.open) setMobilePanel('');
    });
    workspaceDialog.addEventListener('click', (event) => {
      if (event.target === workspaceDialog) workspaceDialog.close();
    });

    document.getElementById('game-controls').addEventListener('click', (e) => {
      if (!mobileLayout.matches || !e.target.closest('#btn-new-game, #btn-saves, #btn-pvp-lobby')) return;
      setMobilePanel('');
    });

    const splittersV = Array.from(document.querySelectorAll('.splitter'));
    const splitterH = document.createElement('div');
    splitterH.className = 'splitter-h';
    splitterH.title = 'Kéo lên/xuống để chỉnh độ cao';

    const stackCol = document.createElement('div');
    stackCol.className = 'stack-col';

    const DEFAULT_MODE = 'split';
    const DEFAULT_ORDER_THREE = ['chat', 'board', 'moves'];
    const DEFAULT_WEIGHTS_THREE = [29, 44, 27];
    const DEFAULT_SPLIT_LR = [50, 50]; // [boardSide%, stackSide%]
    const DEFAULT_SPLIT_BOARD_LEFT = true;
    const DEFAULT_STACK_ORDER = ['chat', 'moves'];
    const DEFAULT_STACK_WEIGHTS = [60, 40];

    let mode = localStorage.getItem('xiangqi_layout_mode') || DEFAULT_MODE;
    let orderThree = JSON.parse(localStorage.getItem('xiangqi_layout_order') || 'null') || DEFAULT_ORDER_THREE.slice();
    let weightsThree = JSON.parse(localStorage.getItem('xiangqi_layout_weights') || 'null') || DEFAULT_WEIGHTS_THREE.slice();
    let splitLR = JSON.parse(localStorage.getItem('xiangqi_split_lr') || 'null') || DEFAULT_SPLIT_LR.slice();
    let boardOnLeft = JSON.parse(localStorage.getItem('xiangqi_board_left') ?? 'true');
    let stackOrder = JSON.parse(localStorage.getItem('xiangqi_stack_order') || 'null') || DEFAULT_STACK_ORDER.slice();
    let stackWeights = JSON.parse(localStorage.getItem('xiangqi_stack_weights') || 'null') || DEFAULT_STACK_WEIGHTS.slice();

    layoutModeSelect.value = mode;

    function getPanel(id) {
      if (id === 'chat') return chatPanel;
      if (id === 'board') return boardPanel;
      if (id === 'moves') return movesPanel;
      return null;
    }

    let showChatPanel = false;
    let showMovesPanel = false;
    const btnToggleChat = document.getElementById('btn-toggle-chat');
    const btnToggleMoves = document.getElementById('btn-toggle-moves');
    const btnCoach = document.getElementById('btn-coach');

    function syncPanelToggleButtons() {
      if (btnToggleChat) {
        btnToggleChat.classList.toggle('active', showChatPanel);
        btnToggleChat.setAttribute('aria-expanded', String(showChatPanel && gameMode === 'pvp'));
        btnCoach.setAttribute('aria-expanded', String(showChatPanel && gameMode !== 'pvp'));
      }
      if (btnToggleMoves) {
        btnToggleMoves.classList.toggle('active', showMovesPanel);
        btnToggleMoves.setAttribute('aria-expanded', String(showMovesPanel));
      }
    }

    function applyLayout() {
      setMobilePanel('');
      mainLayout.replaceChildren();
      stackCol.replaceChildren();

      const panels = [boardPanel, chatPanel, movesPanel];
      panels.forEach((panel) => {
        panel.querySelector('.panel-title-drag').draggable = !mobileLayout.matches;
      });
      if (mobileLayout.matches || visualTheme === 'forest') {
        chatPanel.classList.remove('panel-hidden');
        movesPanel.classList.remove('panel-hidden');
        boardPanel.style.flex = '';
        chatPanel.style.flex = '';
        movesPanel.style.flex = '';
        mainLayout.append(boardPanel, mobilePanelSwitch, chatPanel, movesPanel);
        return;
      }

      chatPanel.classList.toggle('panel-hidden', !showChatPanel);
      movesPanel.classList.toggle('panel-hidden', !showMovesPanel);
      syncPanelToggleButtons();

      const isVisible = (p) => (p === chatPanel ? showChatPanel : p === movesPanel ? showMovesPanel : true);

      if (mode === 'three') {
        const visiblePanels = orderThree.map(getPanel).filter((p) => p && isVisible(p));
        if (visiblePanels.length === 1) {
          visiblePanels[0].style.flex = '1 1 auto';
          visiblePanels[0].style.height = '';
          mainLayout.appendChild(visiblePanels[0]);
        } else {
          visiblePanels.forEach((panel, idx) => {
            const origIdx = orderThree.indexOf(panel.dataset.panelId);
            if (visiblePanels.length < 3 && panel === boardPanel) {
              panel.style.flex = '1 1 auto';
            } else {
              panel.style.flex = `0 0 calc(${weightsThree[origIdx]}% - 7px)`;
            }
            panel.style.height = '';
            mainLayout.appendChild(panel);
            if (idx < visiblePanels.length - 1) mainLayout.appendChild(splittersV[idx]);
          });
        }
      } else {
        // Chế độ 50:50: 1 bên Bàn cờ, 1 bên Chat + Biên bản xếp dọc
        const firstPanel = getPanel(stackOrder[0]);
        const secondPanel = getPanel(stackOrder[1]);
        const firstVisible = isVisible(firstPanel);
        const secondVisible = isVisible(secondPanel);

        if (!firstVisible && !secondVisible) {
          boardPanel.style.flex = '1 1 auto';
          mainLayout.appendChild(boardPanel);
          return;
        }

        if (firstVisible && secondVisible) {
          firstPanel.style.flex = `0 0 calc(${stackWeights[0]}% - 5px)`;
          secondPanel.style.flex = `0 0 calc(${stackWeights[1]}% - 5px)`;
          stackCol.appendChild(firstPanel);
          stackCol.appendChild(splitterH);
          stackCol.appendChild(secondPanel);
        } else {
          const onlyPanel = firstVisible ? firstPanel : secondPanel;
          onlyPanel.style.flex = '1 1 auto';
          stackCol.appendChild(onlyPanel);
        }

        boardPanel.style.flex = `0 0 calc(${splitLR[0]}% - 5px)`;
        stackCol.style.flex = `0 0 calc(${splitLR[1]}% - 5px)`;

        if (boardOnLeft) {
          mainLayout.appendChild(boardPanel);
          mainLayout.appendChild(splittersV[0]);
          mainLayout.appendChild(stackCol);
        } else {
          mainLayout.appendChild(stackCol);
          mainLayout.appendChild(splittersV[0]);
          mainLayout.appendChild(boardPanel);
        }
      }
    }

    function toggleMatchPanel(id, event) {
      if (id === 'chat' && gameMode === 'local') return;
      if (mobileLayout.matches) {
        setMobilePanel(id);
      } else if (visualTheme === 'forest') {
        event.stopPropagation();
        (id === 'chat' ? btnForestChat : btnForestMoves).click();
      } else {
        showChatPanel = id === 'chat' && !showChatPanel;
        showMovesPanel = id === 'moves' && !showMovesPanel;
        applyLayout();
      }
    }

    btnToggleChat.addEventListener('click', (event) => toggleMatchPanel('chat', event));
    btnToggleMoves.addEventListener('click', (event) => toggleMatchPanel('moves', event));
    btnCoach.addEventListener('click', (event) => toggleMatchPanel('chat', event));

    // 1. Kéo thả đổi vị trí & gộp dọc các khung (kiểu VS Code)
    let draggedPanelId = null;
    let dropZone = 'swap'; // 'top' | 'bottom' | 'swap'

    function clearDropClasses(p) {
      p.classList.remove('panel-drop-target', 'panel-drop-top', 'panel-drop-bottom');
    }

    [chatPanel, boardPanel, movesPanel].forEach((panel) => {
      const handle = panel.querySelector('.panel-title-drag');
      handle.addEventListener('dragstart', (e) => {
        draggedPanelId = panel.dataset.panelId;
        panel.classList.add('panel-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedPanelId);
      });

      handle.addEventListener('dragend', () => {
        [chatPanel, boardPanel, movesPanel].forEach((p) => {
          p.classList.remove('panel-dragging');
          clearDropClasses(p);
        });
        draggedPanelId = null;
      });

      panel.addEventListener('dragover', (e) => {
        const targetId = panel.dataset.panelId;
        if (!draggedPanelId || targetId === draggedPanelId) return;
        e.preventDefault();
        clearDropClasses(panel);

        // Nếu kéo giữa Chat và Biên bản -> cho phép gộp lên trên / xuống dưới
        if (draggedPanelId !== 'board' && targetId !== 'board') {
          const rect = panel.getBoundingClientRect();
          const yRatio = (e.clientY - rect.top) / rect.height;
          if (yRatio < 0.42) {
            dropZone = 'top';
            panel.classList.add('panel-drop-top');
            return;
          }
          if (yRatio > 0.58) {
            dropZone = 'bottom';
            panel.classList.add('panel-drop-bottom');
            return;
          }
        }
        dropZone = 'swap';
        panel.classList.add('panel-drop-target');
      });

      panel.addEventListener('dragleave', () => {
        clearDropClasses(panel);
      });

      panel.addEventListener('drop', (e) => {
        e.preventDefault();
        clearDropClasses(panel);
        const targetId = panel.dataset.panelId;
        if (!draggedPanelId || draggedPanelId === targetId) return;

        // Kéo Chat vào trên/dưới Biên bản (hoặc ngược lại) -> tự động xếp dọc 2 khung đó
        if ((dropZone === 'top' || dropZone === 'bottom') && draggedPanelId !== 'board' && targetId !== 'board') {
          if (mode === 'three') {
            const boardIdx = orderThree.indexOf('board');
            const targetIdx = orderThree.indexOf(targetId);
            boardOnLeft = boardIdx < targetIdx;
            localStorage.setItem('xiangqi_board_left', JSON.stringify(boardOnLeft));
            mode = 'split';
            layoutModeSelect.value = 'split';
            localStorage.setItem('xiangqi_layout_mode', 'split');
          }
          stackOrder = dropZone === 'top' ? [draggedPanelId, targetId] : [targetId, draggedPanelId];
          localStorage.setItem('xiangqi_stack_order', JSON.stringify(stackOrder));
          applyLayout();
          return;
        }

        if (mode === 'three') {
          const fromIdx = orderThree.indexOf(draggedPanelId);
          const toIdx = orderThree.indexOf(targetId);
          if (fromIdx === -1 || toIdx === -1) return;
          [orderThree[fromIdx], orderThree[toIdx]] = [orderThree[toIdx], orderThree[fromIdx]];
          [weightsThree[fromIdx], weightsThree[toIdx]] = [weightsThree[toIdx], weightsThree[fromIdx]];
          localStorage.setItem('xiangqi_layout_order', JSON.stringify(orderThree));
          localStorage.setItem('xiangqi_layout_weights', JSON.stringify(weightsThree));
        } else {
          if (draggedPanelId === 'board' || targetId === 'board') {
            boardOnLeft = !boardOnLeft;
            localStorage.setItem('xiangqi_board_left', JSON.stringify(boardOnLeft));
          } else {
            stackOrder.reverse();
            stackWeights.reverse();
            localStorage.setItem('xiangqi_stack_order', JSON.stringify(stackOrder));
            localStorage.setItem('xiangqi_stack_weights', JSON.stringify(stackWeights));
          }
        }
        applyLayout();
      });
    });

    // 2. Kéo thanh chia dọc (trái/phải)
    splittersV.forEach((splitter, idx) => {
      splitter.addEventListener('pointerdown', (e) => {
        if (window.innerWidth <= 1024) return;
        e.preventDefault();
        splitter.classList.add('active');
        const startX = e.clientX;
        const totalWidth = mainLayout.getBoundingClientRect().width;
        const minPct = 18;

        const startLeft = mode === 'three' ? weightsThree[idx] : (boardOnLeft ? splitLR[0] : splitLR[1]);
        const startRight = mode === 'three' ? weightsThree[idx + 1] : (boardOnLeft ? splitLR[1] : splitLR[0]);

        function onMove(ev) {
          const deltaPct = ((ev.clientX - startX) / totalWidth) * 100;
          let nextLeft = startLeft + deltaPct;
          let nextRight = startRight - deltaPct;
          if (nextLeft < minPct) {
            nextRight -= minPct - nextLeft;
            nextLeft = minPct;
          }
          if (nextRight < minPct) {
            nextLeft -= minPct - nextRight;
            nextRight = minPct;
          }

          if (mode === 'three') {
            weightsThree[idx] = +nextLeft.toFixed(2);
            weightsThree[idx + 1] = +nextRight.toFixed(2);
            getPanel(orderThree[idx]).style.flex = `0 0 calc(${weightsThree[idx]}% - 7px)`;
            getPanel(orderThree[idx + 1]).style.flex = `0 0 calc(${weightsThree[idx + 1]}% - 7px)`;
          } else {
            const bPct = boardOnLeft ? nextLeft : nextRight;
            const sPct = boardOnLeft ? nextRight : nextLeft;
            splitLR[0] = +bPct.toFixed(2);
            splitLR[1] = +sPct.toFixed(2);
            boardPanel.style.flex = `0 0 calc(${splitLR[0]}% - 5px)`;
            stackCol.style.flex = `0 0 calc(${splitLR[1]}% - 5px)`;
          }
        }

        function onUp() {
          splitter.classList.remove('active');
          if (mode === 'three') {
            localStorage.setItem('xiangqi_layout_weights', JSON.stringify(weightsThree));
          } else {
            localStorage.setItem('xiangqi_split_lr', JSON.stringify(splitLR));
          }
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        }

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });

    // 3. Kéo thanh chia ngang (lên/xuống) giữa Chat và Biên bản
    splitterH.addEventListener('pointerdown', (e) => {
      if (window.innerWidth <= 1024 || mode !== 'split') return;
      e.preventDefault();
      splitterH.classList.add('active');
      const startY = e.clientY;
      const totalHeight = stackCol.getBoundingClientRect().height;
      const startTop = stackWeights[0];
      const startBottom = stackWeights[1];
      const minPct = 20;

      function onMove(ev) {
        const deltaPct = ((ev.clientY - startY) / totalHeight) * 100;
        let nextTop = startTop + deltaPct;
        let nextBottom = startBottom - deltaPct;
        if (nextTop < minPct) {
          nextBottom -= minPct - nextTop;
          nextTop = minPct;
        }
        if (nextBottom < minPct) {
          nextTop -= minPct - nextBottom;
          nextBottom = minPct;
        }
        stackWeights[0] = +nextTop.toFixed(2);
        stackWeights[1] = +nextBottom.toFixed(2);
        getPanel(stackOrder[0]).style.flex = `0 0 calc(${stackWeights[0]}% - 5px)`;
        getPanel(stackOrder[1]).style.flex = `0 0 calc(${stackWeights[1]}% - 5px)`;
      }

      function onUp() {
        splitterH.classList.remove('active');
        localStorage.setItem('xiangqi_stack_weights', JSON.stringify(stackWeights));
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    layoutModeSelect.addEventListener('change', () => {
      mode = layoutModeSelect.value;
      localStorage.setItem('xiangqi_layout_mode', mode);
      applyLayout();
    });

    btnResetLayout.addEventListener('click', () => {
      mode = DEFAULT_MODE;
      layoutModeSelect.value = mode;
      orderThree = DEFAULT_ORDER_THREE.slice();
      weightsThree = DEFAULT_WEIGHTS_THREE.slice();
      splitLR = DEFAULT_SPLIT_LR.slice();
      boardOnLeft = DEFAULT_SPLIT_BOARD_LEFT;
      stackOrder = DEFAULT_STACK_ORDER.slice();
      stackWeights = DEFAULT_STACK_WEIGHTS.slice();
      localStorage.removeItem('xiangqi_layout_mode');
      localStorage.removeItem('xiangqi_layout_order');
      localStorage.removeItem('xiangqi_layout_weights');
      localStorage.removeItem('xiangqi_split_lr');
      localStorage.removeItem('xiangqi_board_left');
      localStorage.removeItem('xiangqi_stack_order');
      localStorage.removeItem('xiangqi_stack_weights');
      applyLayout();
    });

    matchScreen.addEventListener('local-mode-entered', () => {
      if (chatPanel.classList.contains('forest-open')) closeForestDrawers();
      if (appContainer.dataset.mobilePanel === 'chat') setMobilePanel('');
      showChatPanel = false;
      applyLayout();
    });
    appContainer.addEventListener('match-closed', () => {
      closeForestDrawers();
      setMobilePanel('');
      showChatPanel = false;
      showMovesPanel = false;
      applyLayout();
    });
    mobileLayout.addEventListener('change', () => {
      setMobilePanel('');
      clearMobileChatPreview();
      applyLayout();
      centerMobileBoard();
    });
    window.addEventListener('xiangqi:theme-changed', applyLayout);
    applyLayout();
    centerMobileBoard();
  }
})();
