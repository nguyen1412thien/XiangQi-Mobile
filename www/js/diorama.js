// Bộ vẽ bản đồ Top-down 2.5D Pixel Art Diorama (3 vùng: Thảo Nguyên Hán Sở, Hải Đảo, Tuyết Sơn)
(function (global) {
  let W = 320;
  let H = 240;

  let bgCanvas = null;
  let fxCanvas = null;
  let bgCtx = null;
  let fxCtx = null;
  let rafId = null;
  let active = false;
  let currentBiome = 'mountain-top';
  let currentFlipped = false;
  let lastFrame = 0;

  // --- Preload sprite thật từ bộ Mountain Top Demo ---
  const mtSprites = {
    loaded: false,
    sky: null,
    cloudsFar: null,
    cloudsMid: null,
    cloudsNear: null,
    ground: null,
    tree1: null,
    tree2: null,
    grass: [],
    birdIdle: [],
    birdFly: [],
  };

  function loadImg(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function ensureMountainTopLoaded() {
    if (mtSprites.loading || mtSprites.loaded) return;
    mtSprites.loading = true;
    const base = 'assets/mountain_top/';
    const promises = [
      loadImg(base + 'background_sky.png').then((i) => (mtSprites.sky = i)),
      loadImg(base + 'distant clouds.png').then((i) => (mtSprites.cloudsFar = i)),
      loadImg(base + 'mid-distance clouds.png').then((i) => (mtSprites.cloudsMid = i)),
      loadImg(base + 'close-range clouds.png').then((i) => (mtSprites.cloudsNear = i)),
      loadImg(base + 'mountain top ground.png').then((i) => (mtSprites.ground = i)),
      loadImg(base + 'mountain_tree%231.png').then((i) => (mtSprites.tree1 = i)),
      loadImg(base + 'mountain_tree%232.png').then((i) => (mtSprites.tree2 = i)),
    ];
    for (let i = 0; i < 60; i++) {
      const num = String(i).padStart(3, '0');
      promises.push(
        loadImg(`${base}grass/grass%231_${num}.png`).then((img) => {
          mtSprites.grass[i] = img;
        })
      );
    }
    for (let i = 1; i <= 30; i++) {
      promises.push(
        loadImg(`${base}Bird idle/Bird_idle${i}.png`).then((img) => {
          mtSprites.birdIdle[i - 1] = img;
        })
      );
    }
    for (let i = 1; i <= 16; i++) {
      promises.push(
        loadImg(`${base}flying bird/flyingbird${i}.png`).then((img) => {
          mtSprites.birdFly[i - 1] = img;
        })
      );
    }
    Promise.all(promises).then(() => {
      mtSprites.loaded = true;
      if (active && currentBiome === 'mountain-top') {
        renderStaticMap('mountain-top');
      }
    });
  }

  const mtGrassSpots = [
    [94, 152], [116, 224], [86, 286], [520, 148], [548, 226], [516, 288], [156, 316], [472, 318],
  ];
  const mtFlyingBirds = [
    { x: 60, y: 48, vx: 0.9, offset: 0 },
    { x: 420, y: 74, vx: 0.72, offset: 7 },
  ];

  // Hạt môi trường (mây, chim, bụi, tuyết)
  const clouds = [
    { x: 20, y: 18, w: 38, speed: 0.12 },
    { x: 180, y: 36, w: 46, speed: 0.08 },
    { x: 270, y: 190, w: 34, speed: 0.1 },
  ];
  const birds = [
    { x: 40, y: 45, vx: 0.32, vy: 0.05, phase: 0 },
    { x: 52, y: 52, vx: 0.32, vy: 0.05, phase: 1.4 },
  ];
  const particles = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 47) % W,
    y: (i * 31) % H,
    vx: 0.12 + (i % 3) * 0.08,
    vy: 0.18 + (i % 4) * 0.1,
    size: i % 5 === 0 ? 2 : 1,
  }));

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // Vẽ hình chữ nhật có viền đen mảnh 1px và bóng đổ cứng 2.5D
  function box25D(ctx, x, y, w, h, fill, topHi, shadow = 'rgba(0,0,0,0.35)') {
    px(ctx, x + 2, y + 2, w, h, shadow);
    px(ctx, x, y, w, h, '#1b181d');
    px(ctx, x + 1, y + 1, w - 2, h - 2, fill);
    if (topHi) px(ctx, x + 1, y + 1, w - 2, 1, topHi);
  }

  // Vẽ cây tán tròn 2.5D viền đen 1px
  function drawRoundTree(ctx, cx, cy, r, leafDark, leafMid, leafHi) {
    // Bóng đổ xuống đất
    px(ctx, cx - r + 2, cy + 4, r * 2 - 2, Math.max(4, r * 0.65), 'rgba(15, 18, 15, 0.38)');
    // Thân cây
    px(ctx, cx - 2, cy, 4, 6, '#1b181d');
    px(ctx, cx - 1, cy, 2, 5, '#6e472b');
    // Tán lá viền đen 1px
    for (let dy = -r; dy <= r - 2; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 <= r * r) {
          const isEdge = d2 >= (r - 1.3) * (r - 1.3);
          if (isEdge) {
            px(ctx, cx + dx, cy - 3 + dy, 1, 1, '#1b181d');
          } else if (dy < -r * 0.25 && dx < r * 0.35) {
            px(ctx, cx + dx, cy - 3 + dy, 1, 1, leafHi);
          } else if (dy > r * 0.25) {
            px(ctx, cx + dx, cy - 3 + dy, 1, 1, leafDark);
          } else {
            px(ctx, cx + dx, cy - 3 + dy, 1, 1, leafMid);
          }
        }
      }
    }
  }

  // Vẽ cây thông phủ tuyết / núi đá
  function drawPineTree(ctx, cx, cy, snow = false) {
    px(ctx, cx - 5, cy + 2, 12, 4, 'rgba(15,18,22,0.35)');
    px(ctx, cx - 1, cy, 2, 4, '#4a3121');
    const tiers = [
      { y: cy - 11, w: 4 },
      { y: cy - 7, w: 7 },
      { y: cy - 3, w: 10 },
    ];
    for (const t of tiers) {
      for (let row = 0; row < 5; row++) {
        const hw = Math.max(1, Math.round((t.w * (row + 1)) / 5));
        px(ctx, cx - hw - 1, t.y + row, hw * 2 + 2, 1, '#1b181d');
        px(ctx, cx - hw, t.y + row, hw * 2, 1, snow && row < 2 ? '#e2eef4' : '#2d543e');
        if (!snow && row < 2) {
          px(ctx, cx - Math.max(1, hw - 1), t.y + row, hw, 1, '#447857');
        }
      }
    }
  }

  // Vẽ tảng đá / rêu
  function drawBoulder(ctx, x, y, w, h, base, hi, moss = false) {
    px(ctx, x + 1, y + 2, w, h, 'rgba(0,0,0,0.35)');
    px(ctx, x, y, w, h, '#1b181d');
    px(ctx, x + 1, y + 1, w - 2, h - 2, base);
    px(ctx, x + 2, y + 1, Math.max(2, w - 5), 2, hi);
    if (moss) {
      px(ctx, x + 1, y + 1, Math.max(2, Math.floor(w * 0.45)), 2, '#5a8f49');
    }
  }

  // Vẽ tường thành đá nứt 2.5D
  function drawStoneWall(ctx, x, y, w, h, snow = false) {
    box25D(ctx, x, y, w, h, '#78746d', snow ? '#e5eef4' : '#9c968d');
    // Mạch gạch & vết nứt
    for (let bx = x + 6; bx < x + w - 2; bx += 8) {
      px(ctx, bx, y + 2, 1, h - 4, '#4e4b45');
    }
    px(ctx, x + 2, y + Math.floor(h / 2), w - 4, 1, '#4e4b45');
    // Vết nứt
    px(ctx, x + Math.floor(w * 0.35), y + 2, 1, 3, '#1b181d');
    px(ctx, x + Math.floor(w * 0.35) + 1, y + 4, 1, 3, '#1b181d');
  }

  // Vẽ thùng gỗ & hàng rào gỗ
  function drawBarrel(ctx, x, y) {
    box25D(ctx, x, y, 7, 8, '#8a522b', '#b87642');
    px(ctx, x + 1, y + 3, 5, 1, '#3b3733');
    px(ctx, x + 1, y + 5, 5, 1, '#3b3733');
  }

  function drawTent(ctx, x, y, color, trim) {
    px(ctx, x + 2, y + 3, 18, 12, 'rgba(0,0,0,0.35)');
    px(ctx, x, y + 4, 18, 10, '#1b181d');
    px(ctx, x + 1, y + 5, 16, 8, color);
    // Mái nhọn
    for (let r = 0; r < 5; r++) {
      const inset = 4 - r;
      px(ctx, x + inset, y + r, 18 - inset * 2, 1, '#1b181d');
      px(ctx, x + inset + 1, y + r + 1, Math.max(2, 16 - inset * 2), 1, trim);
    }
    px(ctx, x + 7, y + 8, 4, 5, '#1b181d');
  }

  // Vẽ giếng nước cổ
  function drawWell(ctx, x, y) {
    box25D(ctx, x, y, 12, 10, '#858078', '#aca69c');
    px(ctx, x + 2, y + 2, 8, 5, '#1b181d');
    px(ctx, x + 3, y + 3, 6, 3, '#2d7496');
    px(ctx, x + 4, y + 3, 2, 1, '#8be0ff');
  }

  // Vẽ cầu đá vòm bắc qua sông
  function drawBridge(ctx, x, y, w, h) {
    box25D(ctx, x, y, w, h, '#999286', '#bdb5a7');
    px(ctx, x + 1, y + 1, 2, h - 2, '#69635a');
    px(ctx, x + w - 3, y + 1, 2, h - 2, '#69635a');
    for (let py = y + 3; py < y + h - 2; py += 4) {
      px(ctx, x + 3, py, w - 6, 1, '#6e685f');
    }
  }

  function renderStaticMap(biome) {
    if (!bgCtx) return;
    bgCtx.imageSmoothingEnabled = false;

    if (biome === 'mountain-top') {
      ensureMountainTopLoaded();
      bgCtx.clearRect(0, 0, W, H);
      if (mtSprites.sky) bgCtx.drawImage(mtSprites.sky, 0, 0, W, H);
      else px(bgCtx, 0, 0, W, H, '#6ca4d4');
      return;
    }

    if (biome === 'island') {
      // Biển xanh thẳm
      px(bgCtx, 0, 0, W, H, '#325a82');
      // Bờ cát & đảo trung tâm
      for (let y = 10; y < H - 10; y++) {
        for (let x = 18; x < W - 18; x++) {
          const nx = (x - W / 2) / (W * 0.44);
          const ny = (y - H / 2) / (H * 0.45);
          const d = nx * nx + ny * ny;
          if (d < 0.92) {
            px(bgCtx, x, y, 1, 1, d > 0.78 ? '#d9b56e' : '#588c4c');
          } else if (d < 0.96) {
            px(bgCtx, x, y, 1, 1, '#bfe6f5');
          }
        }
      }
      // Sông nối ngang ở giữa
      px(bgCtx, 18, 108, W - 36, 24, '#2a6f94');
      px(bgCtx, 18, 107, W - 36, 1, '#1b181d');
      px(bgCtx, 18, 132, W - 36, 1, '#1b181d');
      drawBridge(bgCtx, 28, 104, 16, 32);
      drawBridge(bgCtx, W - 44, 104, 16, 32);

      // Tàn tích, cây cọ/tán tròn, đá, thùng gỗ
      drawStoneWall(bgCtx, 28, 22, 34, 14);
      drawRoundTree(bgCtx, 36, 62, 11, '#326334', '#4d8c46', '#74b85e');
      drawRoundTree(bgCtx, W - 38, 46, 12, '#326334', '#4d8c46', '#74b85e');
      drawRoundTree(bgCtx, W - 40, 188, 11, '#326334', '#4d8c46', '#74b85e');
      drawBoulder(bgCtx, 24, 165, 14, 10, '#7e7a72', '#a8a298', true);
      drawBoulder(bgCtx, W - 34, 148, 12, 9, '#7e7a72', '#a8a298', true);
      drawBarrel(bgCtx, 42, 198);
      drawBarrel(bgCtx, 51, 200);
      return;
    }

    if (biome === 'snow') {
      // Tuyết sơn biên ải
      px(bgCtx, 0, 0, W, H, '#c8dce6');
      // Vách đá dựng đứng hai bên
      drawStoneWall(bgCtx, 0, 0, 38, 46, true);
      drawStoneWall(bgCtx, W - 42, 0, 42, 42, true);
      // Đường đất phủ tuyết nhạt
      px(bgCtx, 24, 48, 24, 150, '#9baab3');
      px(bgCtx, W - 48, 48, 24, 150, '#9baab3');
      // Sông băng ở giữa
      px(bgCtx, 0, 108, W, 24, '#3a7da6');
      px(bgCtx, 0, 107, W, 1, '#1b181d');
      px(bgCtx, 0, 132, W, 1, '#1b181d');
      drawBridge(bgCtx, 24, 104, 16, 32);
      drawBridge(bgCtx, W - 40, 104, 16, 32);

      // Cây thông tuyết, lều trại, đá
      drawPineTree(bgCtx, 22, 76, true);
      drawPineTree(bgCtx, 42, 178, true);
      drawPineTree(bgCtx, W - 24, 72, true);
      drawPineTree(bgCtx, W - 34, 186, true);
      drawTent(bgCtx, 16, 196, '#8f2924', '#c94b38');
      drawTent(bgCtx, W - 38, 20, '#2a4559', '#4a7696');
      drawBoulder(bgCtx, 18, 148, 12, 9, '#6f7c85', '#d9ebf2', false);
      return;
    }

    // Mặc định: Thảo Nguyên Hán Sở ('han-chu')
    px(bgCtx, 0, 0, W, H, '#4c7a44');
    // Mảng cỏ đậm & hoa dại li ti
    for (let i = 0; i < 90; i++) {
      const gx = (i * 37 + 13) % W;
      const gy = (i * 53 + 7) % H;
      px(bgCtx, gx, gy, 3, 2, i % 2 === 0 ? '#3d6636' : '#659954');
      if (i % 7 === 0) px(bgCtx, gx + 1, gy - 1, 1, 1, '#f2d974');
    }
    // Đường đất mòn dẫn vào chiến trường
    px(bgCtx, 26, 26, 22, H - 52, '#8f724d');
    px(bgCtx, W - 48, 26, 22, H - 52, '#8f724d');
    px(bgCtx, 26, 26, 2, H - 52, '#6b5336');
    px(bgCtx, W - 28, 26, 2, H - 52, '#6b5336');

    // Sông Sở Hà - Hán Giới chạy xuyên qua toàn bộ bản đồ
    px(bgCtx, 0, 108, W, 24, '#2a6f94');
    px(bgCtx, 0, 107, W, 1, '#1b181d');
    px(bgCtx, 0, 132, W, 1, '#1b181d');
    px(bgCtx, 0, 109, W, 2, '#4ea3c7');
    // Cầu đá vòm bắc qua sông 2 bên
    drawBridge(bgCtx, 28, 103, 18, 34);
    drawBridge(bgCtx, W - 46, 103, 18, 34);

    // Tường thành đá nứt & rêu phong
    drawStoneWall(bgCtx, 14, 14, 42, 13);
    drawStoneWall(bgCtx, W - 56, H - 28, 42, 13);

    // Lều trại, giếng nước, thùng gỗ, hàng rào
    drawTent(bgCtx, 14, 196, '#9c2d25', '#cf503e');
    drawTent(bgCtx, W - 38, 14, '#263847', '#4b6880');
    drawWell(bgCtx, W - 36, 166);
    drawBarrel(bgCtx, 18, 162);
    drawBarrel(bgCtx, 26, 165);

    // Cây tán tròn & đá tảng rêu
    drawRoundTree(bgCtx, 30, 62, 11, '#2b4f2d', '#447842', '#68a65b');
    drawRoundTree(bgCtx, W - 28, 66, 12, '#2b4f2d', '#447842', '#68a65b');
    drawRoundTree(bgCtx, 42, 184, 10, '#2b4f2d', '#447842', '#68a65b');
    drawRoundTree(bgCtx, W - 28, 198, 11, '#2b4f2d', '#447842', '#68a65b');
    drawBoulder(bgCtx, 16, 86, 12, 9, '#7a766d', '#a6a095', true);
    drawBoulder(bgCtx, W - 26, 144, 13, 9, '#7a766d', '#a6a095', true);
  }

  // Vẽ lá cờ hiệu bay phấp phới ở 2 đầu bàn cờ
  function drawFlag(ctx, x, y, color, darkColor, t) {
    // Cột cờ
    px(ctx, x, y, 2, 14, '#1b181d');
    px(ctx, x, y + 1, 1, 12, '#d4b483');
    // Lá cờ phấp phới theo sóng sin
    const wave = Math.round(Math.sin(t * 0.006 + x) * 1.2);
    px(ctx, x + 2, y + 1, 9, 6, '#1b181d');
    px(ctx, x + 2, y + 2, 5, 4, color);
    px(ctx, x + 6, y + 2 + wave, 4, 4, darkColor);
  }

  function drawScrollingLayer(ctx, img, offset) {
    if (!img) return;
    const x = Math.round(offset) % W;
    ctx.drawImage(img, x, 0, W, H);
    if (x > 0) ctx.drawImage(img, x - W, 0, W, H);
    else if (x < 0) ctx.drawImage(img, x + W, 0, W, H);
  }

  function renderMountainTopFrame(ts) {
    // Vẽ bầu trời & 3 lớp mây trôi parallax trên bgCanvas
    bgCtx.clearRect(0, 0, W, H);
    bgCtx.imageSmoothingEnabled = false;
    if (mtSprites.sky) bgCtx.drawImage(mtSprites.sky, 0, 0, W, H);
    drawScrollingLayer(bgCtx, mtSprites.cloudsFar, (ts * 0.008) % W);
    drawScrollingLayer(bgCtx, mtSprites.cloudsMid, (ts * 0.016) % W);
    drawScrollingLayer(bgCtx, mtSprites.cloudsNear, (ts * 0.026) % W);
    if (mtSprites.ground) bgCtx.drawImage(mtSprites.ground, 0, 0, W, H);

    // Cây cối từ bộ asset Mountain Top (bố trí giống ảnh mẫu: thông ở sườn trái/phải & hàng thông dưới chân núi, cây tròn ở góc)
    if (mtSprites.tree1) {
      bgCtx.drawImage(mtSprites.tree1, 108, 102, 48, 64);
      bgCtx.drawImage(mtSprites.tree1, 492, 92, 48, 64);
      bgCtx.drawImage(mtSprites.tree1, 494, 146, 48, 64);
      for (let tx = 48; tx <= 548; tx += 36) {
        if (tx > 250 && tx < 380) continue; // chừa lối đường mòn ở giữa dưới
        bgCtx.drawImage(mtSprites.tree1, tx, 294, 42, 56);
      }
    }
    if (mtSprites.tree2) {
      bgCtx.drawImage(mtSprites.tree2, 162, 154, 48, 48);
      bgCtx.drawImage(mtSprites.tree2, 514, 34, 48, 48);
      bgCtx.drawImage(mtSprites.tree2, 502, 248, 48, 48);
    }

    // Lớp hiệu ứng động trên fxCanvas (cỏ đung đưa, chim đậu, chim bay, cờ 2 phe)
    fxCtx.clearRect(0, 0, W, H);
    fxCtx.imageSmoothingEnabled = false;

    const grassFrame = Math.floor(ts / 90) % 60;
    const grassImg = mtSprites.grass[grassFrame];
    if (grassImg) {
      for (const [gx, gy] of mtGrassSpots) {
        fxCtx.drawImage(grassImg, gx, gy, 32, 32);
      }
    }

    const idleFrame = Math.floor(ts / 110) % 30;
    const idleImg = mtSprites.birdIdle[idleFrame];
    if (idleImg) {
      fxCtx.drawImage(idleImg, 368, 46, 18, 18);
      fxCtx.drawImage(idleImg, 240, 298, 18, 18);
    }

    for (const fb of mtFlyingBirds) {
      fb.x = (fb.x + fb.vx) % (W + 40);
      const fy = fb.y + Math.sin(ts * 0.003 + fb.offset) * 5;
      const flyFrame = (Math.floor(ts / 85) + fb.offset) % 16;
      const flyImg = mtSprites.birdFly[flyFrame];
      if (flyImg) fxCtx.drawImage(flyImg, Math.round(fb.x - 20), Math.round(fy), 32, 32);
    }

    // Hai lá cờ hiệu Đỏ (dưới trái) & Đen (trên phải) bay phấp phới giống ảnh mẫu
    const topIsRed = currentFlipped;
    drawFlag(
      fxCtx,
      W / 2 + 96,
      54,
      topIsRed ? '#d9483b' : '#3a4252',
      topIsRed ? '#9e2a23' : '#232833',
      ts
    );
    drawFlag(
      fxCtx,
      W / 2 - 146,
      258,
      topIsRed ? '#3a4252' : '#d9483b',
      topIsRed ? '#232833' : '#9e2a23',
      ts + 400
    );
  }

  function renderAmbientFrame(ts) {
    if (!active || !fxCtx) return;
    if (ts - lastFrame >= 65) {
      lastFrame = ts;
      if (currentBiome === 'mountain-top') {
        renderMountainTopFrame(ts);
        rafId = requestAnimationFrame(renderAmbientFrame);
        return;
      }
      fxCtx.clearRect(0, 0, W, H);
      fxCtx.imageSmoothingEnabled = false;

      // 1. Sóng nước lấp lánh trên sông
      const shimmerOffset = Math.floor((ts * 0.015) % 24);
      for (let wx = shimmerOffset; wx < W; wx += 28) {
        px(fxCtx, wx, 114, 6, 1, '#9be3ff');
        px(fxCtx, (wx + 14) % W, 124, 5, 1, '#9be3ff');
      }

      // 2. Hai lá cờ hiệu Đỏ / Đen bay phấp phới ở 2 đầu bàn cờ
      const topIsRed = currentFlipped;
      drawFlag(
        fxCtx,
        W / 2 - 48,
        8,
        topIsRed ? '#d9483b' : '#3a4252',
        topIsRed ? '#9e2a23' : '#232833',
        ts
      );
      drawFlag(
        fxCtx,
        W / 2 + 42,
        H - 22,
        topIsRed ? '#3a4252' : '#d9483b',
        topIsRed ? '#232833' : '#9e2a23',
        ts + 400
      );

      // 3. Mây trôi chậm (bóng mây nhẹ trên cảnh quan)
      for (const c of clouds) {
        c.x = (c.x + c.speed) % (W + 60);
        const cx = c.x - 40;
        px(fxCtx, cx, c.y, c.w, 6, 'rgba(255, 255, 255, 0.14)');
        px(fxCtx, cx + 6, c.y - 3, c.w - 12, 3, 'rgba(255, 255, 255, 0.14)');
      }

      // 4. Chim nhỏ bay qua
      for (const b of birds) {
        b.x = (b.x + b.vx) % (W + 30);
        b.y = (b.y + Math.sin(ts * 0.002 + b.phase) * 0.08 + H) % H;
        const flap = Math.sin(ts * 0.012 + b.phase) > 0 ? -1 : 1;
        px(fxCtx, b.x - 1, b.y + flap, 1, 1, '#1b181d');
        px(fxCtx, b.x, b.y, 1, 1, '#1b181d');
        px(fxCtx, b.x + 1, b.y + flap, 1, 1, '#1b181d');
      }

      // 5. Hạt bụi / tuyết bay nhẹ
      const pColor = currentBiome === 'snow' ? 'rgba(255,255,255,0.75)' : 'rgba(255,240,200,0.35)';
      for (const p of particles) {
        p.x = (p.x + p.vx) % W;
        p.y = (p.y + p.vy) % H;
        px(fxCtx, p.x, p.y, p.size, p.size, pColor);
      }
    }
    rafId = requestAnimationFrame(renderAmbientFrame);
  }

  function syncCanvasResolution() {
    if (currentBiome === 'mountain-top') {
      W = 640;
      H = 360;
    } else {
      W = 320;
      H = 240;
    }
    if (bgCanvas && fxCanvas) {
      bgCanvas.width = W;
      bgCanvas.height = H;
      fxCanvas.width = W;
      fxCanvas.height = H;
    }
  }

  function start(bgEl, fxEl, biome, flipped) {
    bgCanvas = bgEl;
    fxCanvas = fxEl;
    if (!bgCanvas || !fxCanvas) return;
    currentBiome = biome || 'mountain-top';
    currentFlipped = Boolean(flipped);
    syncCanvasResolution();
    bgCtx = bgCanvas.getContext('2d');
    fxCtx = fxCanvas.getContext('2d');
    renderStaticMap(currentBiome);
    if (!active) {
      active = true;
      rafId = requestAnimationFrame(renderAmbientFrame);
    }
  }

  function update(biome, flipped) {
    currentBiome = biome || currentBiome;
    currentFlipped = Boolean(flipped);
    syncCanvasResolution();
    if (active) renderStaticMap(currentBiome);
  }

  function stop() {
    active = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  global.XiangqiDiorama = { start, update, stop };
})(window);
