// Engine Cờ Tướng 10 cấp độ: Zobrist TT + PVS + NMP + LMR + Check QSearch + Tapered Eval
(function (global) {
  const { getLegalMoves, toNotation } = global.Xiangqi;

  // Mã quân nội bộ: 0 = trống; Đỏ: 1..7 (K,A,E,H,R,C,P); Đen: 8..14 (K,A,E,H,R,C,P)
  const EMPTY = 0;
  const K = 1, A = 2, E = 3, H = 4, R = 5, C = 6, P = 7;
  const RED = 0, BLACK = 1;

  const CHAR_TO_ID = {
    rK: 1, rA: 2, rE: 3, rH: 4, rR: 5, rC: 6, rP: 7,
    bK: 8, bA: 9, bE: 10, bH: 11, bR: 12, bC: 13, bP: 14,
  };

  const PIECE_VALUES = { K: 10000, R: 900, C: 450, H: 400, E: 200, A: 200, P: 100 };
  const MG_VAL = [0, 10000, 200, 200, 400, 900, 460, 100];
  const EG_VAL = [0, 10000, 210, 200, 440, 950, 410, 130];
  const PHASE_WEIGHT = [0, 0, 0, 0, 2, 4, 2, 0]; // max = 2*(4+4+4+4) = 32

  const MATE_SCORE = 90000;
  const INF = 200000;
  const MAX_PLY = 64;

  // Bảng thưởng vị trí cho quân Đỏ (hàng 0..9, cột 0..8)
  const PAWN_PST = [
    9,  9,  9, 11, 13, 11,  9,  9,  9,
    19, 24, 34, 42, 44, 42, 34, 24, 19,
    19, 24, 32, 37, 37, 37, 32, 24, 19,
    19, 23, 27, 29, 30, 29, 27, 23, 19,
    14, 18, 20, 27, 29, 27, 20, 18, 14,
    7,  0, 13,  0, 16,  0, 13,  0,  7,
    7,  0,  7,  0, 15,  0,  7,  0,  7,
    0,  0,  0,  0,  0,  0,  0,  0,  0,
    0,  0,  0,  0,  0,  0,  0,  0,  0,
    0,  0,  0,  0,  0,  0,  0,  0,  0,
  ];

  const HORSE_PST = [
    4,  8, 16, 12,  4, 12, 16,  8,  4,
    4, 10, 28, 16,  8, 16, 28, 10,  4,
    12, 14, 16, 20, 18, 20, 16, 14, 12,
    8, 24, 18, 24, 20, 24, 18, 24,  8,
    6, 16, 14, 18, 16, 18, 14, 16,  6,
    4, 12, 16, 14, 12, 14, 16, 12,  4,
    2,  6,  8,  6, 10,  6,  8,  6,  2,
    4,  2,  8,  8,  4,  8,  8,  2,  4,
    0,  2,  4,  4, -2,  4,  4,  2,  0,
    0, -4,  0,  0,  0,  0,  0, -4,  0,
  ];

  const ROOK_PST = [
    14, 14, 12, 18, 16, 18, 12, 14, 14,
    16, 20, 18, 24, 26, 24, 18, 20, 16,
    12, 12, 12, 18, 18, 18, 12, 12, 12,
    12, 18, 16, 22, 22, 22, 16, 18, 12,
    12, 14, 12, 18, 18, 18, 12, 14, 12,
    12, 16, 14, 20, 20, 20, 14, 16, 12,
    6, 10,  8, 14, 14, 14,  8, 10,  6,
    4,  8,  6, 14, 12, 14,  6,  8,  4,
    8,  4,  8, 16,  8, 16,  8,  4,  8,
    -2, 10,  6, 14, 12, 14,  6, 10, -2,
  ];

  const CANNON_PST = [
    6,  4,  0, -10, -12, -10,  0,  4,  6,
    2,  2,  0,  -4, -14,  -4,  0,  2,  2,
    2,  2,  0, -10,  -8, -10,  0,  2,  2,
    0,  0, -2,   4,  10,   4, -2,  0,  0,
    0,  0,  0,   2,   8,   2,  0,  0,  0,
    -2, 0,  4,   2,   6,   2,  4,  0, -2,
    0,  0,  0,   2,   4,   2,  0,  0,  0,
    4,  0,  8,   6,  10,   6,  8,  0,  4,
    0,  2,  4,   6,   6,   6,  4,  2,  0,
    0,  0,  2,   6,   6,   6,  2,  0,  0,
  ];

  // Bảng PST phẳng cho cả 2 phe: PST[pieceId * 90 + sq]
  const PST = new Int16Array(15 * 90);
  (function initPst() {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const sqR = r * 9 + c;
        const sqB = (9 - r) * 9 + c;
        PST[P * 90 + sqR] = PAWN_PST[sqR];
        PST[(P + 7) * 90 + sqB] = PAWN_PST[sqR];
        PST[H * 90 + sqR] = HORSE_PST[sqR];
        PST[(H + 7) * 90 + sqB] = HORSE_PST[sqR];
        PST[R * 90 + sqR] = ROOK_PST[sqR];
        PST[(R + 7) * 90 + sqB] = ROOK_PST[sqR];
        PST[C * 90 + sqR] = CANNON_PST[sqR];
        PST[(C + 7) * 90 + sqB] = CANNON_PST[sqR];
      }
    }
  })();

  // Zobrist Hashing (cặp 32-bit không dấu để tránh overhead BigInt)
  const ZOBRIST_HI = new Uint32Array(15 * 90);
  const ZOBRIST_LO = new Uint32Array(15 * 90);
  let ZOBRIST_SIDE_HI = 0;
  let ZOBRIST_SIDE_LO = 0;
  (function initZobrist() {
    let seed = 0x9e3779b9;
    function nextU32() {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    }
    for (let i = 90; i < 15 * 90; i++) {
      ZOBRIST_HI[i] = nextU32();
      ZOBRIST_LO[i] = nextU32();
    }
    ZOBRIST_SIDE_HI = nextU32();
    ZOBRIST_SIDE_LO = nextU32();
  })();

  // Transposition Table (2^17 = 131,072 entries ~ 2.6MB)
  const TT_SIZE = 1 << 17;
  const TT_MASK = TT_SIZE - 1;
  const TT_EXACT = 0, TT_LOWER = 1, TT_UPPER = 2;
  const ttKeyHi = new Uint32Array(TT_SIZE);
  const ttKeyLo = new Uint32Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE); // lưu depth + 1 (0 = trống)
  const ttFlag = new Uint8Array(TT_SIZE);
  const ttScore = new Int32Array(TT_SIZE);
  const ttMove = new Int32Array(TT_SIZE);

  function clearTT() {
    ttDepth.fill(0);
  }

  // Killer Moves (2 slot/ply) & History Heuristic
  const killers = new Int32Array(MAX_PLY * 2);
  const historyTable = new Int32Array(2 * 8100);

  // Buffer nước đi tái sử dụng theo từng ply để giảm thiểu GC
  const moveBuf = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(128));
  const scoreBuf = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(128));

  // Sách khai cuộc chuẩn & mở rộng (theo ký hiệu Việt Nam)
  const OPENING_BOOK = {
    // Nước 1 Đỏ
    '': ['P2-5', 'P8-5', 'B3.1', 'B7.1', 'T3.5', 'M2.3'],
    // Đáp trả Pháo đầu
    'P2-5': ['M8.7', 'M2.3', 'P8-5', 'P2-5'],
    'P8-5': ['M2.3', 'M8.7', 'P2-5', 'P8-5'],
    // Đáp trả Tiên nhân chỉ lộ
    'B3.1': ['P8-5', 'B7.1', 'T3.5', 'M8.7'],
    'B7.1': ['P2-5', 'B3.1', 'T7.5', 'M2.3'],
    // Đáp trả Phi tượng / Khởi mã
    'T3.5': ['P8-5', 'M8.7', 'B7.1'],
    'T7.5': ['P2-5', 'M2.3', 'B3.1'],
    'M2.3': ['B7.1', 'P8-5', 'M8.7'],
    'M8.7': ['B3.1', 'P2-5', 'M2.3'],
    // Nước 2 Đỏ sau Pháo đầu - Bình phong mã / Thuận pháo / Nghịch pháo
    'P2-5 M8.7': ['M2.3', 'X1-2', 'B3.1', 'B7.1'],
    'P8-5 M2.3': ['M8.7', 'X9-8', 'B7.1', 'B3.1'],
    'P2-5 P8-5': ['M2.3', 'M8.7', 'X1-2'],
    'P8-5 P2-5': ['M8.7', 'M2.3', 'X9-8'],
    // Nước 2 Đen sau Bình phong mã
    'P2-5 M8.7 M2.3': ['X9-8', 'B7.1', 'M2.3', 'B3.1'],
    'P8-5 M2.3 M8.7': ['X1-2', 'B3.1', 'M8.7', 'B7.1'],
    'P2-5 M8.7 X1-2': ['X9-8', 'M2.3', 'B7.1'],
    'P8-5 M2.3 X9-8': ['X1-2', 'M8.7', 'B3.1'],
  };

  const EXPANDED_BOOK = {
    // Biến sâu hơn (4-6 ply) cho cấp 10
    'P2-5 M8.7 M2.3 B7.1': ['X1-2', 'B7.1', 'M8.7'],
    'P2-5 M8.7 M2.3 M2.3': ['X1-2', 'B3.1', 'B7.1'],
    'P8-5 M2.3 M8.7 B3.1': ['X9-8', 'B3.1', 'M2.3'],
    'P8-5 M2.3 M8.7 M8.7': ['X9-8', 'B7.1', 'B3.1'],
    'P2-5 M8.7 X1-2 X9-8': ['M2.3', 'B7.1', 'B3.1'],
    'P8-5 M2.3 X9-8 X1-2': ['M8.7', 'B3.1', 'B7.1'],
    'P2-5 M8.7 M2.3 B7.1 X1-2': ['X9-8', 'P8-9', 'M2.3'],
    'P8-5 M2.3 M8.7 B3.1 X9-8': ['X1-2', 'P2-1', 'M8.7'],
    'B3.1 P8-5': ['M2.3', 'T3.5', 'M8.7'],
    'B7.1 P2-5': ['M8.7', 'T7.5', 'M2.3'],
    'T3.5 P8-5': ['M2.3', 'S4.5', 'M8.7'],
    'T7.5 P2-5': ['M8.7', 'S6.5', 'M2.3'],
  };

  function asLegacyBookMove(notation) {
    const match = /^([KAEHRCP])([1-9])([+=-])([1-9])$/.exec(notation);
    if (!match) return notation;
    const legacyPiece = { K: 'G', A: 'S', E: 'T', H: 'M', R: 'X', C: 'P', P: 'B' };
    const legacyDirection = { '=': '-', '+': '.', '-': '/' };
    return `${legacyPiece[match[1]]}${match[2]}${legacyDirection[match[3]]}${match[4]}`;
  }

  function boardKey(board, side) {
    let s = side + '|';
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        s += board[r][c] || '.';
      }
      s += '/';
    }
    return s;
  }

  // Trạng thái bàn cờ nội bộ cho tìm kiếm siêu tốc
  class FastBoard {
    constructor(boardObj) {
      this.cells = new Int8Array(90);
      this.kingSq = new Int8Array(2);
      this.kingSq[0] = -1;
      this.kingSq[1] = -1;
      this.hashHi = 0;
      this.hashLo = 0;
      this.undoPiece = new Int8Array(MAX_PLY + 4);
      this.undoMove = new Int32Array(MAX_PLY + 4);
      this.ply = 0;

      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 9; c++) {
          const p = boardObj[r][c];
          if (!p) continue;
          const id = CHAR_TO_ID[p];
          const sq = r * 9 + c;
          this.cells[sq] = id;
          if (id === 1) this.kingSq[0] = sq;
          else if (id === 8) this.kingSq[1] = sq;
          this.hashHi = (this.hashHi ^ ZOBRIST_HI[id * 90 + sq]) >>> 0;
          this.hashLo = (this.hashLo ^ ZOBRIST_LO[id * 90 + sq]) >>> 0;
        }
      }
    }

    makeMove(m) {
      const from = m >>> 7;
      const to = m & 127;
      const moving = this.cells[from];
      const captured = this.cells[to];

      this.undoMove[this.ply] = m;
      this.undoPiece[this.ply] = captured;
      this.ply++;

      this.cells[from] = EMPTY;
      this.cells[to] = moving;

      if (moving === 1) this.kingSq[0] = to;
      else if (moving === 8) this.kingSq[1] = to;

      this.hashHi = (this.hashHi ^ ZOBRIST_HI[moving * 90 + from] ^ ZOBRIST_HI[moving * 90 + to]) >>> 0;
      this.hashLo = (this.hashLo ^ ZOBRIST_LO[moving * 90 + from] ^ ZOBRIST_LO[moving * 90 + to]) >>> 0;
      if (captured !== EMPTY) {
        this.hashHi = (this.hashHi ^ ZOBRIST_HI[captured * 90 + to]) >>> 0;
        this.hashLo = (this.hashLo ^ ZOBRIST_LO[captured * 90 + to]) >>> 0;
      }
      this.hashHi = (this.hashHi ^ ZOBRIST_SIDE_HI) >>> 0;
      this.hashLo = (this.hashLo ^ ZOBRIST_SIDE_LO) >>> 0;
    }

    unmakeMove() {
      this.ply--;
      const m = this.undoMove[this.ply];
      const captured = this.undoPiece[this.ply];
      const from = m >>> 7;
      const to = m & 127;
      const moving = this.cells[to];

      this.cells[from] = moving;
      this.cells[to] = captured;

      if (moving === 1) this.kingSq[0] = from;
      else if (moving === 8) this.kingSq[1] = from;

      this.hashHi = (this.hashHi ^ ZOBRIST_SIDE_HI ^ ZOBRIST_HI[moving * 90 + to] ^ ZOBRIST_HI[moving * 90 + from]) >>> 0;
      this.hashLo = (this.hashLo ^ ZOBRIST_SIDE_LO ^ ZOBRIST_LO[moving * 90 + to] ^ ZOBRIST_LO[moving * 90 + from]) >>> 0;
      if (captured !== EMPTY) {
        this.hashHi = (this.hashHi ^ ZOBRIST_HI[captured * 90 + to]) >>> 0;
        this.hashLo = (this.hashLo ^ ZOBRIST_LO[captured * 90 + to]) >>> 0;
      }
    }

    makeNullMove() {
      this.hashHi = (this.hashHi ^ ZOBRIST_SIDE_HI) >>> 0;
      this.hashLo = (this.hashLo ^ ZOBRIST_SIDE_LO) >>> 0;
    }

    unmakeNullMove() {
      this.hashHi = (this.hashHi ^ ZOBRIST_SIDE_HI) >>> 0;
      this.hashLo = (this.hashLo ^ ZOBRIST_SIDE_LO) >>> 0;
    }
  }

  // Kiểm tra Tướng của `side` có đang bị chiếu (hoặc đối mặt Tướng) không
  function isKingAttacked(fb, side) {
    const kSq = fb.kingSq[side];
    const oppKSq = fb.kingSq[side ^ 1];
    if (kSq < 0) return true;
    const cells = fb.cells;
    const kr = (kSq / 9) | 0;
    const kc = kSq % 9;

    const oppOffset = side === RED ? 7 : 0;
    const oppR = R + oppOffset;
    const oppC = C + oppOffset;
    const oppH = H + oppOffset;
    const oppP = P + oppOffset;

    // 1. Đối mặt Tướng
    if (oppKSq >= 0 && oppKSq % 9 === kc) {
      const minR = kr < ((oppKSq / 9) | 0) ? kr : (oppKSq / 9) | 0;
      const maxR = kr > ((oppKSq / 9) | 0) ? kr : (oppKSq / 9) | 0;
      let blocked = false;
      for (let rr = minR + 1; rr < maxR; rr++) {
        if (cells[rr * 9 + kc] !== EMPTY) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return true;
    }

    // 2. Xe & Pháo trên 4 tia thẳng
    const dirs = [-9, 9, -1, 1];
    for (let d = 0; d < 4; d++) {
      const step = dirs[d];
      let r = kr, c = kc;
      let jumped = false;
      while (true) {
        if (step === -9) r--;
        else if (step === 9) r++;
        else if (step === -1) c--;
        else c++;
        if (r < 0 || r >= 10 || c < 0 || c >= 9) break;
        const p = cells[r * 9 + c];
        if (p !== EMPTY) {
          if (!jumped) {
            if (p === oppR) return true;
            jumped = true;
          } else {
            if (p === oppC) return true;
            break;
          }
        }
      }
    }

    // 3. Mã chiếu (từ ô Mã đi ngược về Tướng: chân Mã nằm ở phía Tướng lệch 1 ô chéo? Không, chân Mã nằm cạnh Mã)
    const horseChecks = [
      [-2, -1, -1, -1], [-2, 1, -1, 1],
      [2, -1, 1, -1], [2, 1, 1, 1],
      [-1, -2, -1, -1], [1, -2, 1, -1],
      [-1, 2, -1, 1], [1, 2, 1, 1],
    ];
    for (let i = 0; i < 8; i++) {
      const hc = horseChecks[i];
      const hr = kr + hc[0];
      const hcol = kc + hc[1];
      if (hr >= 0 && hr < 10 && hcol >= 0 && hcol < 9) {
        if (cells[hr * 9 + hcol] === oppH) {
          const legR = kr + hc[2];
          const legC = kc + hc[3];
          if (cells[legR * 9 + legC] === EMPTY) return true;
        }
      }
    }

    // 4. Tốt chiếu
    const pawnAdvanceR = side === RED ? kr - 1 : kr + 1;
    if (pawnAdvanceR >= 0 && pawnAdvanceR < 10 && cells[pawnAdvanceR * 9 + kc] === oppP) return true;
    if (kc > 0 && cells[kr * 9 + kc - 1] === oppP) return true;
    if (kc < 8 && cells[kr * 9 + kc + 1] === oppP) return true;

    return false;
  }

  // Sinh tất cả nước đi giả hợp lệ (chưa lọc tự chiếu) vào `outBuf`, trả về số lượng
  function generatePseudoMoves(fb, side, outBuf, capturesOnly) {
    const cells = fb.cells;
    let count = 0;

    for (let sq = 0; sq < 90; sq++) {
      const p = cells[sq];
      if (p === EMPTY) continue;
      const pSide = p <= 7 ? RED : BLACK;
      if (pSide !== side) continue;

      const type = p <= 7 ? p : p - 7;
      const r = (sq / 9) | 0;
      const c = sq % 9;
      const base = sq << 7;

      if (type === K) {
        const minR = side === RED ? 7 : 0;
        const maxR = side === RED ? 9 : 2;
        if (r > minR) {
          const t = sq - 9, tp = cells[t];
          if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t;
        }
        if (r < maxR) {
          const t = sq + 9, tp = cells[t];
          if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t;
        }
        if (c > 3) {
          const t = sq - 1, tp = cells[t];
          if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t;
        }
        if (c < 5) {
          const t = sq + 1, tp = cells[t];
          if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t;
        }
      } else if (type === A) {
        const minR = side === RED ? 7 : 0;
        const maxR = side === RED ? 9 : 2;
        for (let dr = -1; dr <= 1; dr += 2) {
          const nr = r + dr;
          if (nr < minR || nr > maxR) continue;
          for (let dc = -1; dc <= 1; dc += 2) {
            const nc = c + dc;
            if (nc < 3 || nc > 5) continue;
            const t = nr * 9 + nc, tp = cells[t];
            if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t;
          }
        }
      } else if (type === E) {
        const minR = side === RED ? 5 : 0;
        const maxR = side === RED ? 9 : 4;
        for (let dr = -2; dr <= 2; dr += 4) {
          const nr = r + dr;
          if (nr < minR || nr > maxR) continue;
          for (let dc = -2; dc <= 2; dc += 4) {
            const nc = c + dc;
            if (nc < 0 || nc >= 9) continue;
            if (cells[(r + (dr >> 1)) * 9 + (c + (dc >> 1))] !== EMPTY) continue;
            const t = nr * 9 + nc, tp = cells[t];
            if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t;
          }
        }
      } else if (type === H) {
        // 4 hướng chân Mã
        if (r > 1 && cells[sq - 9] === EMPTY) {
          if (c > 0) { const t = sq - 19, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
          if (c < 8) { const t = sq - 17, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
        }
        if (r < 8 && cells[sq + 9] === EMPTY) {
          if (c > 0) { const t = sq + 17, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
          if (c < 8) { const t = sq + 19, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
        }
        if (c > 1 && cells[sq - 1] === EMPTY) {
          if (r > 0) { const t = sq - 11, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
          if (r < 9) { const t = sq + 7, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
        }
        if (c < 7 && cells[sq + 1] === EMPTY) {
          if (r > 0) { const t = sq - 7, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
          if (r < 9) { const t = sq + 11, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
        }
      } else if (type === R) {
        for (let rr = r - 1; rr >= 0; rr--) {
          const t = rr * 9 + c, tp = cells[t];
          if (tp === EMPTY) { if (!capturesOnly) outBuf[count++] = base | t; }
          else { if ((tp <= 7 ? RED : BLACK) !== side) outBuf[count++] = base | t; break; }
        }
        for (let rr = r + 1; rr < 10; rr++) {
          const t = rr * 9 + c, tp = cells[t];
          if (tp === EMPTY) { if (!capturesOnly) outBuf[count++] = base | t; }
          else { if ((tp <= 7 ? RED : BLACK) !== side) outBuf[count++] = base | t; break; }
        }
        for (let cc = c - 1; cc >= 0; cc--) {
          const t = r * 9 + cc, tp = cells[t];
          if (tp === EMPTY) { if (!capturesOnly) outBuf[count++] = base | t; }
          else { if ((tp <= 7 ? RED : BLACK) !== side) outBuf[count++] = base | t; break; }
        }
        for (let cc = c + 1; cc < 9; cc++) {
          const t = r * 9 + cc, tp = cells[t];
          if (tp === EMPTY) { if (!capturesOnly) outBuf[count++] = base | t; }
          else { if ((tp <= 7 ? RED : BLACK) !== side) outBuf[count++] = base | t; break; }
        }
      } else if (type === C) {
        let jumped = false;
        for (let rr = r - 1; rr >= 0; rr--) {
          const t = rr * 9 + c, tp = cells[t];
          if (!jumped) { if (tp === EMPTY) { if (!capturesOnly) outBuf[count++] = base | t; } else jumped = true; }
          else if (tp !== EMPTY) { if ((tp <= 7 ? RED : BLACK) !== side) outBuf[count++] = base | t; break; }
        }
        jumped = false;
        for (let rr = r + 1; rr < 10; rr++) {
          const t = rr * 9 + c, tp = cells[t];
          if (!jumped) { if (tp === EMPTY) { if (!capturesOnly) outBuf[count++] = base | t; } else jumped = true; }
          else if (tp !== EMPTY) { if ((tp <= 7 ? RED : BLACK) !== side) outBuf[count++] = base | t; break; }
        }
        jumped = false;
        for (let cc = c - 1; cc >= 0; cc--) {
          const t = r * 9 + cc, tp = cells[t];
          if (!jumped) { if (tp === EMPTY) { if (!capturesOnly) outBuf[count++] = base | t; } else jumped = true; }
          else if (tp !== EMPTY) { if ((tp <= 7 ? RED : BLACK) !== side) outBuf[count++] = base | t; break; }
        }
        jumped = false;
        for (let cc = c + 1; cc < 9; cc++) {
          const t = r * 9 + cc, tp = cells[t];
          if (!jumped) { if (tp === EMPTY) { if (!capturesOnly) outBuf[count++] = base | t; } else jumped = true; }
          else if (tp !== EMPTY) { if ((tp <= 7 ? RED : BLACK) !== side) outBuf[count++] = base | t; break; }
        }
      } else if (type === P) {
        const nr = side === RED ? r - 1 : r + 1;
        if (nr >= 0 && nr < 10) {
          const t = nr * 9 + c, tp = cells[t];
          if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t;
        }
        const crossed = side === RED ? r <= 4 : r >= 5;
        if (crossed) {
          if (c > 0) { const t = sq - 1, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
          if (c < 8) { const t = sq + 1, tp = cells[t]; if ((tp === EMPTY ? !capturesOnly : (tp <= 7 ? RED : BLACK) !== side)) outBuf[count++] = base | t; }
        }
      }
    }
    return count;
  }

  // Hàm lượng giá nâng cao (Tapered Eval: Khai/Trung cuộc vs Tàn cuộc)
  function evaluate(fb, sideToMove, advancedEval) {
    const cells = fb.cells;
    let mgRed = 0, mgBlack = 0;
    let egRed = 0, egBlack = 0;
    let phase = 0;

    let rAdv = 0, bAdv = 0, rEle = 0, bEle = 0;
    let rMajor = 0, bMajor = 0; // Xe + Pháo của đối phương đe dọa cung
    let rAttackers = 0, bAttackers = 0;

    const rPawnCols = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const bPawnCols = [0, 0, 0, 0, 0, 0, 0, 0, 0];

    for (let sq = 0; sq < 90; sq++) {
      const p = cells[sq];
      if (p === EMPTY) continue;
      const pSide = p <= 7 ? RED : BLACK;
      const type = p <= 7 ? p : p - 7;
      const r = (sq / 9) | 0;
      const c = sq % 9;

      phase += PHASE_WEIGHT[type];
      const pst = PST[p * 90 + sq];
      let mg = MG_VAL[type] + pst;
      let eg = EG_VAL[type] + pst;

      if (type === P) {
        if (pSide === RED) rPawnCols[c]++;
        else bPawnCols[c]++;
        const crossed = pSide === RED ? r <= 4 : r >= 5;
        if (crossed) {
          mg += 75;
          eg += 110;
          if (advancedEval) {
            // Tốt qua sông liên kết ngang
            if (c > 0 && cells[sq - 1] === p) { mg += 16; eg += 24; }
          }
        }
      } else if (type === A) {
        if (pSide === RED) rAdv++; else bAdv++;
      } else if (type === E) {
        if (pSide === RED) rEle++; else bEle++;
      } else if (type === R) {
        if (pSide === RED) rMajor += 2; else bMajor += 2;
        if (advancedEval) {
          // Xe chiếm hà (r=4 cho Đỏ, r=5 cho Đen)
          if ((pSide === RED && r === 4) || (pSide === BLACK && r === 5)) {
            mg += 12; eg += 10;
          }
          // Xe áp sát cung đối phương
          if (c >= 2 && c <= 6 && ((pSide === RED && r <= 3) || (pSide === BLACK && r >= 6))) {
            if (pSide === RED) rAttackers++; else bAttackers++;
          }
        }
      } else if (type === C) {
        if (pSide === RED) rMajor += 1; else bMajor += 1;
        if (c === 4) { mg += 18; eg += 10; }
        if (advancedEval && c >= 3 && c <= 5 && ((pSide === RED && r <= 4) || (pSide === BLACK && r >= 5))) {
          if (pSide === RED) rAttackers++; else bAttackers++;
        }
      } else if (type === H && advancedEval) {
        // Phạt Mã bị cản chân
        if (r > 0 && cells[sq - 9] !== EMPTY) mg -= pSide === RED ? 10 : 5;
        if (r < 9 && cells[sq + 9] !== EMPTY) mg -= pSide === BLACK ? 10 : 5;
        if (c > 0 && cells[sq - 1] !== EMPTY) mg -= 5;
        if (c < 8 && cells[sq + 1] !== EMPTY) mg -= 5;
        // Mã áp sát cung
        if (c >= 2 && c <= 6 && ((pSide === RED && r <= 3) || (pSide === BLACK && r >= 6))) {
          if (pSide === RED) rAttackers++; else bAttackers++;
        }
      }

      if (pSide === RED) { mgRed += mg; egRed += eg; }
      else { mgBlack += mg; egBlack += eg; }
    }

    // Thưởng Xe thông lộ & Pháo đầu đối Tướng
    for (let sq = 0; sq < 90; sq++) {
      const p = cells[sq];
      if (p !== R && p !== R + 7) continue;
      const pSide = p <= 7 ? RED : BLACK;
      const c = sq % 9;
      const ownPawns = pSide === RED ? rPawnCols[c] : bPawnCols[c];
      const oppPawns = pSide === RED ? bPawnCols[c] : rPawnCols[c];
      if (ownPawns === 0) {
        const bonus = oppPawns === 0 ? (advancedEval ? 24 : 16) : 14;
        if (pSide === RED) { mgRed += bonus; egRed += bonus; }
        else { mgBlack += bonus; egBlack += bonus; }
      }
    }

    // An toàn Tướng (Sĩ Tượng đầy đủ vs khuyết khi đối phương còn Xe/Pháo)
    const rShield = (rAdv === 2 ? 28 : rAdv === 0 ? -36 - bMajor * 6 : 0) + (rEle === 2 ? 22 : rEle === 0 ? -18 : 0);
    const bShield = (bAdv === 2 ? 28 : bAdv === 0 ? -36 - rMajor * 6 : 0) + (bEle === 2 ? 22 : bEle === 0 ? -18 : 0);
    mgRed += rShield - (advancedEval ? bAttackers * 16 : 0);
    mgBlack += bShield - (advancedEval ? rAttackers * 16 : 0);
    egRed += rShield >> 1;
    egBlack += bShield >> 1;

    // Tempo nhỏ cho bên đang giữ lượt
    if (advancedEval) {
      if (sideToMove === RED) { mgRed += 10; egRed += 8; }
      else { mgBlack += 10; egBlack += 8; }
    }

    const mgScore = sideToMove === RED ? mgRed - mgBlack : mgBlack - mgRed;
    const egScore = sideToMove === RED ? egRed - egBlack : egBlack - egRed;

    const mgWeight = phase > 32 ? 32 : phase;
    const egWeight = 32 - mgWeight;
    return (mgScore * mgWeight + egScore * egWeight) >> 5;
  }

  function hasNonPawnMaterial(fb, side) {
    const cells = fb.cells;
    for (let sq = 0; sq < 90; sq++) {
      const p = cells[sq];
      if (p === EMPTY) continue;
      if ((p <= 7 ? RED : BLACK) !== side) continue;
      const t = p <= 7 ? p : p - 7;
      if (t === R || t === C || t === H) return true;
    }
    return false;
  }

  function scoreMoves(fb, side, moves, count, scores, ttBest, ply, cfg) {
    const cells = fb.cells;
    const k1 = cfg.useKillers && ply < MAX_PLY ? killers[ply * 2] : 0;
    const k2 = cfg.useKillers && ply < MAX_PLY ? killers[ply * 2 + 1] : 0;
    const histOffset = side * 8100;

    for (let i = 0; i < count; i++) {
      const m = moves[i];
      if (m === ttBest) {
        scores[i] = 1000000;
        continue;
      }
      const to = m & 127;
      const victim = cells[to];
      if (victim !== EMPTY) {
        const from = m >>> 7;
        const attacker = cells[from];
        const vType = victim <= 7 ? victim : victim - 7;
        const aType = attacker <= 7 ? attacker : attacker - 7;
        scores[i] = cfg.useMvvLva ? 100000 + MG_VAL[vType] * 10 - MG_VAL[aType] : 100000;
      } else if (m === k1) {
        scores[i] = 80000;
      } else if (m === k2) {
        scores[i] = 70000;
      } else if (cfg.useHistory) {
        const from = m >>> 7;
        scores[i] = historyTable[histOffset + from * 90 + to];
      } else {
        scores[i] = 0;
      }
    }
  }

  function pickNextMove(moves, scores, startIdx, count) {
    let bestIdx = startIdx;
    let bestVal = scores[startIdx];
    for (let i = startIdx + 1; i < count; i++) {
      if (scores[i] > bestVal) {
        bestVal = scores[i];
        bestIdx = i;
      }
    }
    if (bestIdx !== startIdx) {
      const tm = moves[startIdx]; moves[startIdx] = moves[bestIdx]; moves[bestIdx] = tm;
      const ts = scores[startIdx]; scores[startIdx] = scores[bestIdx]; scores[bestIdx] = ts;
    }
    return moves[startIdx];
  }

  function toTTScore(score, ply) {
    if (score >= MATE_SCORE - 500) return score + ply;
    if (score <= -MATE_SCORE + 500) return score - ply;
    return score;
  }

  function fromTTScore(score, ply) {
    if (score >= MATE_SCORE - 500) return score - ply;
    if (score <= -MATE_SCORE + 500) return score + ply;
    return score;
  }

  // Biến trạng thái search dùng chung trong 1 lần gọi
  let searchNodes = 0;
  let searchAborted = false;
  let searchDeadline = 0;

  function quiescence(fb, side, alpha, beta, qPly, ply, cfg) {
    if ((++searchNodes & 1023) === 0 && searchDeadline && Date.now() > searchDeadline) {
      searchAborted = true;
      return 0;
    }

    const standPat = evaluate(fb, side, cfg.advancedEval);
    if (qPly >= 4 || ply >= MAX_PLY) return standPat;

    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;

    const buf = moveBuf[ply];
    const sBuf = scoreBuf[ply];
    // Ở cấp 9-10, 2 ply đầu QSearch xét thêm nước chiếu để tránh hiệu ứng chân trời
    const includeChecks = cfg.checkQSearch && qPly < 2;
    const count = generatePseudoMoves(fb, side, buf, !includeChecks);
    scoreMoves(fb, side, buf, count, sBuf, 0, ply, cfg);

    const opp = side ^ 1;
    for (let i = 0; i < count; i++) {
      const m = pickNextMove(buf, sBuf, i, count);
      const isCapture = fb.cells[m & 127] !== EMPTY;
      if (!isCapture && !includeChecks) continue;

      fb.makeMove(m);
      if (isKingAttacked(fb, side)) {
        fb.unmakeMove();
        continue;
      }
      if (!isCapture && !isKingAttacked(fb, opp)) {
        fb.unmakeMove();
        continue;
      }

      const val = -quiescence(fb, opp, -beta, -alpha, qPly + 1, ply + 1, cfg);
      fb.unmakeMove();
      if (searchAborted) return 0;

      if (val >= beta) return beta;
      if (val > alpha) alpha = val;
    }
    return alpha;
  }

  function negamax(fb, side, depth, alpha, beta, ply, canNull, cfg) {
    if ((++searchNodes & 1023) === 0 && searchDeadline && Date.now() > searchDeadline) {
      searchAborted = true;
      return 0;
    }
    if (ply >= MAX_PLY) return evaluate(fb, side, cfg.advancedEval);

    const inCheck = isKingAttacked(fb, side);
    if (inCheck && cfg.useCheckExt && depth < 10 && ply < 24) {
      depth++;
    }

    if (depth <= 0) {
      return cfg.useQSearch
        ? quiescence(fb, side, alpha, beta, 0, ply, cfg)
        : evaluate(fb, side, cfg.advancedEval);
    }

    const isPv = beta - alpha > 1;
    let ttBest = 0;
    const ttIdx = (fb.hashHi ^ fb.hashLo) & TT_MASK;

    if (cfg.useTT && ttDepth[ttIdx] > 0 && ttKeyHi[ttIdx] === fb.hashHi && ttKeyLo[ttIdx] === fb.hashLo) {
      ttBest = ttMove[ttIdx];
      const storedDepth = ttDepth[ttIdx] - 1;
      if (!isPv && storedDepth >= depth) {
        const s = fromTTScore(ttScore[ttIdx], ply);
        const flag = ttFlag[ttIdx];
        if (flag === TT_EXACT) return s;
        if (flag === TT_LOWER && s >= beta) return s;
        if (flag === TT_UPPER && s <= alpha) return s;
      }
    }

    const opp = side ^ 1;

    // Null Move Pruning
    if (cfg.useNMP && canNull && !inCheck && !isPv && depth >= 3 && hasNonPawnMaterial(fb, side)) {
      const R_RED = depth >= 6 ? 3 : 2;
      fb.makeNullMove();
      const nullScore = -negamax(fb, opp, depth - 1 - R_RED, -beta, -beta + 1, ply + 1, false, cfg);
      fb.unmakeNullMove();
      if (searchAborted) return 0;
      if (nullScore >= beta) return beta;
    }

    const buf = moveBuf[ply];
    const sBuf = scoreBuf[ply];
    const count = generatePseudoMoves(fb, side, buf, false);
    scoreMoves(fb, side, buf, count, sBuf, ttBest, ply, cfg);

    let legalCount = 0;
    let bestScore = -INF;
    let bestMove = 0;
    const origAlpha = alpha;
    const k1 = cfg.useKillers ? killers[ply * 2] : 0;
    const k2 = cfg.useKillers ? killers[ply * 2 + 1] : 0;

    for (let i = 0; i < count; i++) {
      const m = pickNextMove(buf, sBuf, i, count);
      const isCapture = fb.cells[m & 127] !== EMPTY;

      fb.makeMove(m);
      if (isKingAttacked(fb, side)) {
        fb.unmakeMove();
        continue;
      }
      legalCount++;

      let score;
      const givesCheck = cfg.useLMR && isKingAttacked(fb, opp);

      // Late Move Reductions (LMR) + PVS
      if (legalCount === 1) {
        score = -negamax(fb, opp, depth - 1, -beta, -alpha, ply + 1, true, cfg);
      } else {
        let doFull = true;
        if (
          cfg.useLMR &&
          depth >= 3 &&
          legalCount >= 4 &&
          !inCheck &&
          !isCapture &&
          !givesCheck &&
          m !== k1 &&
          m !== k2
        ) {
          const red = depth >= 6 && legalCount >= 10 ? 2 : 1;
          score = -negamax(fb, opp, depth - 1 - red, -alpha - 1, -alpha, ply + 1, true, cfg);
          if (searchAborted) { fb.unmakeMove(); return 0; }
          if (score <= alpha) doFull = false;
        }
        if (doFull) {
          score = -negamax(fb, opp, depth - 1, -alpha - 1, -alpha, ply + 1, true, cfg);
          if (!searchAborted && score > alpha && score < beta) {
            score = -negamax(fb, opp, depth - 1, -beta, -alpha, ply + 1, true, cfg);
          }
        }
      }

      fb.unmakeMove();
      if (searchAborted) return 0;

      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
        if (score > alpha) {
          alpha = score;
          if (alpha >= beta) {
            if (!isCapture) {
              if (cfg.useKillers && killers[ply * 2] !== m) {
                killers[ply * 2 + 1] = killers[ply * 2];
                killers[ply * 2] = m;
              }
              if (cfg.useHistory) {
                const idx = side * 8100 + (m >>> 7) * 90 + (m & 127);
                historyTable[idx] = Math.min(60000, historyTable[idx] + depth * depth);
              }
            }
            break;
          }
        }
      }
    }

    if (legalCount === 0) {
      return -MATE_SCORE + ply;
    }

    if (cfg.useTT && bestMove !== 0) {
      ttKeyHi[ttIdx] = fb.hashHi;
      ttKeyLo[ttIdx] = fb.hashLo;
      ttDepth[ttIdx] = depth + 1;
      ttScore[ttIdx] = toTTScore(bestScore, ply);
      ttMove[ttIdx] = bestMove;
      ttFlag[ttIdx] = bestScore <= origAlpha ? TT_UPPER : bestScore >= beta ? TT_LOWER : TT_EXACT;
    }

    return bestScore;
  }

  function pickOpeningBookMove(board, aiSide, historyNotations, useExpanded) {
    if (!Array.isArray(historyNotations)) return null;
    const maxLen = useExpanded ? 6 : 3;
    if (historyNotations.length > maxLen) return null;

    const key = historyNotations.map(asLegacyBookMove).join(' ');
    const candidates = (useExpanded && EXPANDED_BOOK[key]) || OPENING_BOOK[key];
    if (!candidates || candidates.length === 0) return null;

    const legal = getLegalMoves(board, aiSide);
    const matching = [];
    for (const m of legal) {
      if (candidates.includes(asLegacyBookMove(toNotation(board, m)))) matching.push(m);
    }
    if (matching.length === 0) return null;
    return matching[Math.floor(Math.random() * matching.length)];
  }

  // 10 Cấp độ Bot chuẩn
  const AI_TIERS = {
    1:  { depth: 1,  timeMs: 150,  noise: 180, useBook: false, expandedBook: false, useMvvLva: false, useQSearch: false, useKillers: false, useHistory: false, advancedEval: false, useTT: false, useNMP: false, useCheckExt: false, useLMR: false, useAspiration: false, checkQSearch: false },
    2:  { depth: 2,  timeMs: 250,  noise: 120, useBook: false, expandedBook: false, useMvvLva: true,  useQSearch: false, useKillers: false, useHistory: false, advancedEval: false, useTT: false, useNMP: false, useCheckExt: false, useLMR: false, useAspiration: false, checkQSearch: false },
    3:  { depth: 2,  timeMs: 350,  noise: 75,  useBook: false, expandedBook: false, useMvvLva: true,  useQSearch: true,  useKillers: false, useHistory: false, advancedEval: false, useTT: false, useNMP: false, useCheckExt: false, useLMR: false, useAspiration: false, checkQSearch: false },
    4:  { depth: 3,  timeMs: 500,  noise: 40,  useBook: true,  expandedBook: false, useMvvLva: true,  useQSearch: true,  useKillers: true,  useHistory: false, advancedEval: false, useTT: false, useNMP: false, useCheckExt: false, useLMR: false, useAspiration: false, checkQSearch: false },
    5:  { depth: 4,  timeMs: 800,  noise: 18,  useBook: true,  expandedBook: false, useMvvLva: true,  useQSearch: true,  useKillers: true,  useHistory: true,  advancedEval: true,  useTT: false, useNMP: false, useCheckExt: false, useLMR: false, useAspiration: false, checkQSearch: false },
    6:  { depth: 5,  timeMs: 1200, noise: 8,   useBook: true,  expandedBook: false, useMvvLva: true,  useQSearch: true,  useKillers: true,  useHistory: true,  advancedEval: true,  useTT: true,  useNMP: false, useCheckExt: false, useLMR: false, useAspiration: false, checkQSearch: false },
    7:  { depth: 6,  timeMs: 1800, noise: 3,   useBook: true,  expandedBook: false, useMvvLva: true,  useQSearch: true,  useKillers: true,  useHistory: true,  advancedEval: true,  useTT: true,  useNMP: true,  useCheckExt: true,  useLMR: false, useAspiration: false, checkQSearch: false },
    8:  { depth: 7,  timeMs: 2600, noise: 0,   useBook: true,  expandedBook: false, useMvvLva: true,  useQSearch: true,  useKillers: true,  useHistory: true,  advancedEval: true,  useTT: true,  useNMP: true,  useCheckExt: true,  useLMR: true,  useAspiration: true,  checkQSearch: false },
    9:  { depth: 8,  timeMs: 3800, noise: 0,   useBook: true,  expandedBook: false, useMvvLva: true,  useQSearch: true,  useKillers: true,  useHistory: true,  advancedEval: true,  useTT: true,  useNMP: true,  useCheckExt: true,  useLMR: true,  useAspiration: true,  checkQSearch: true  },
    10: { depth: 12, timeMs: 5500, noise: 0,   useBook: true,  expandedBook: true,  useMvvLva: true,  useQSearch: true,  useKillers: true,  useHistory: true,  advancedEval: true,  useTT: true,  useNMP: true,  useCheckExt: true,  useLMR: true,  useAspiration: true,  checkQSearch: true  },
  };

  function decodeMove(m) {
    const from = m >>> 7;
    const to = m & 127;
    return {
      fromR: (from / 9) | 0,
      fromC: from % 9,
      toR: (to / 9) | 0,
      toC: to % 9,
    };
  }

  function fastBoardKey(fb, side) {
    return `${side}:${fb.hashHi}:${fb.hashLo}`;
  }

  const COACH_SEARCH = { ...AI_TIERS[10], depth: 16, timeMs: 14000, useBook: false };

  function chooseBestMove(board, side, level, historyNotations = [], recentPositions = []) {
    return search(board, side, level, historyNotations, recentPositions)?.move ?? null;
  }

  function analyze(board, side, recentHistory = []) {
    const recentPositions = recentHistory.slice(-12).map(move => boardKey(move.boardBefore, move.side));
    return search(board, side, 10, [], recentPositions, COACH_SEARCH);
  }

  function search(board, aiSide, level, historyNotations, recentPositions, analysisConfig = null) {
    const legal = getLegalMoves(board, aiSide);
    if (legal.length === 0) return null;

    const tierNum = Math.max(1, Math.min(10, Number(level) || 5));
    const cfg = analysisConfig ?? AI_TIERS[tierNum];

    if (cfg.useBook) {
      const bookMove = pickOpeningBookMove(board, aiSide, historyNotations, cfg.expandedBook);
      if (bookMove) return { move: bookMove, score: 0, depth: 0 };
    }

    // Đếm lặp thế cờ bằng Zobrist key nhanh + fallback string key
    const posCounts = Object.create(null);
    for (const k of recentPositions) {
      posCounts[k] = (posCounts[k] || 0) + 1;
    }

    const fb = new FastBoard(board);
    const side = aiSide === 'r' ? RED : BLACK;
    const opp = side ^ 1;
    const oppStr = aiSide === 'r' ? 'b' : 'r';

    // Aging history & reset killers
    killers.fill(0);
    for (let i = 0; i < historyTable.length; i++) {
      historyTable[i] >>= 2;
    }
    if (cfg.useTT && tierNum <= 6) {
      clearTT();
    }

    // Tạo danh sách nước đi hợp lệ ở gốc
    const rootPseudo = new Int32Array(128);
    const pseudoCount = generatePseudoMoves(fb, side, rootPseudo, false);
    const rootMoves = [];
    const rootRepPenalty = [];

    for (let i = 0; i < pseudoCount; i++) {
      const m = rootPseudo[i];
      fb.makeMove(m);
      if (!isKingAttacked(fb, side)) {
        rootMoves.push(m);
        // Tính phạt lặp thế cờ với boardKey chuẩn nếu có recentPositions
        let penalty = 0;
        if (recentPositions.length > 0) {
          const dm = decodeMove(m);
          const nextBoard = board.map((row) => row.slice());
          nextBoard[dm.toR][dm.toC] = nextBoard[dm.fromR][dm.fromC];
          nextBoard[dm.fromR][dm.fromC] = null;
          const seen = posCounts[boardKey(nextBoard, oppStr)] || 0;
          if (seen >= 2) penalty = 900;
          else if (seen === 1) penalty = 280;
        }
        rootRepPenalty.push(penalty);
      }
      fb.unmakeMove();
    }

    if (rootMoves.length === 0) return { move: legal[0], score: 0, depth: 0 };
    if (rootMoves.length === 1 && !analysisConfig) return { move: decodeMove(rootMoves[0]), score: 0, depth: 0 };

    searchNodes = 0;
    searchAborted = false;
    searchDeadline = Date.now() + cfg.timeMs;

    let bestMove = rootMoves[0];
    let prevScore = 0;
    let completedDepth = 0;

    for (let depth = 1; depth <= cfg.depth; depth++) {
      if (depth > 1 && Date.now() > searchDeadline) break;

      let alpha = -INF;
      let beta = INF;
      if (cfg.useAspiration && depth >= 4) {
        alpha = prevScore - 45;
        beta = prevScore + 45;
      }

      let depthBestMove = bestMove;
      let depthBestScore = -INF;

      // Aspiration loop
      let aspStep = 0;
      while (true) {
        let curBestMove = rootMoves[0];
        let curBestScore = -INF;
        let curBestList = [];
        let a = alpha;
        const b = beta;
        searchAborted = false;

        for (let i = 0; i < rootMoves.length; i++) {
          if (depth > 1 && Date.now() > searchDeadline) {
            searchAborted = true;
            break;
          }
          const m = rootMoves[i];
          fb.makeMove(m);

          let score;
          const isNoisyFinal = cfg.noise > 0 && depth === cfg.depth;
          if (i === 0) {
            score = -negamax(fb, opp, depth - 1, -b, -a, 1, true, cfg);
          } else if (isNoisyFinal) {
            const margin = curBestScore - cfg.noise;
            score = -negamax(fb, opp, depth - 1, -b, -margin, 1, true, cfg);
          } else {
            score = -negamax(fb, opp, depth - 1, -a - 1, -a, 1, true, cfg);
            if (!searchAborted && score > a && score < b) {
              score = -negamax(fb, opp, depth - 1, -b, -a, 1, true, cfg);
            }
          }
          fb.unmakeMove();

          if (searchAborted) break;

          score -= rootRepPenalty[i];
          if (isNoisyFinal) {
            score += (Math.random() - 0.5) * cfg.noise;
          }

          if (score > curBestScore) {
            curBestScore = score;
            curBestMove = m;
            curBestList = [m];
          }
          if (score > a) a = score;
        }

        if (searchAborted) break;

        if (cfg.useAspiration && depth >= 4 && aspStep < 2 && (curBestScore <= alpha || curBestScore >= beta)) {
          aspStep++;
          const delta = aspStep === 1 ? 160 : INF;
          alpha = curBestScore <= alpha ? Math.max(-INF, alpha - delta) : alpha;
          beta = curBestScore >= beta ? Math.min(INF, beta + delta) : beta;
          if (delta === INF) { alpha = -INF; beta = INF; }
          continue;
        }

        depthBestScore = curBestScore;
        depthBestMove = curBestList.length > 1 && cfg.noise > 0
          ? curBestList[Math.floor(Math.random() * curBestList.length)]
          : curBestMove;
        break;
      }

      if (!searchAborted) {
        bestMove = depthBestMove;
        prevScore = depthBestScore;
        completedDepth = depth;
        // Đưa nước tốt nhất lên đầu cho vòng lặp Iterative Deepening tiếp theo
        const idx = rootMoves.indexOf(bestMove);
        if (idx > 0) {
          rootMoves.splice(idx, 1);
          rootMoves.unshift(bestMove);
          const p = rootRepPenalty.splice(idx, 1)[0];
          rootRepPenalty.unshift(p);
        }
        if (depthBestScore >= MATE_SCORE - 100) break;
      } else {
        break;
      }
    }

    return {
      move: decodeMove(bestMove),
      score: prevScore,
      depth: completedDepth,
      forcedWin: prevScore >= MATE_SCORE - 100,
      forcedLoss: prevScore <= -MATE_SCORE + 100,
    };
  }

  // Keep automatic reviews bounded and only compare fully searched rounds.
  function evaluateMoveQuality(boardBefore, actualMove, playerSide, historyNotations = []) {
    const moves = getLegalMoves(boardBefore, playerSide);
    if (!moves.some(move => move.fromR === actualMove.fromR && move.fromC === actualMove.fromC &&
                            move.toR === actualMove.toR && move.toC === actualMove.toC)) {
      return { drop: 0, bestMove: null };
    }

    if (Array.isArray(historyNotations) && historyNotations.length <= 3) {
      const key = historyNotations.map(asLegacyBookMove).join(' ');
      const book = OPENING_BOOK[key];
      const actualNote = asLegacyBookMove(toNotation(boardBefore, actualMove));
      if (book && book.includes(actualNote)) {
        return { drop: 0, bestMove: actualMove };
      }
    }

    const cfg = AI_TIERS[9];
    const fb = new FastBoard(boardBefore);
    const opp = playerSide === 'r' ? BLACK : RED;
    const actualPacked = ((actualMove.fromR * 9 + actualMove.fromC) << 7) | (actualMove.toR * 9 + actualMove.toC);

    searchNodes = 0;
    searchAborted = false;
    searchDeadline = Date.now() + 400;
    let result = { drop: 0, bestMove: actualMove };
    for (let depth = 1; depth <= 3; depth++) {
      let bestScore = -INF;
      let bestMove = actualMove;
      let actualScore = 0;
      for (const move of moves) {
        if (Date.now() >= searchDeadline) return result;
        const packed = ((move.fromR * 9 + move.fromC) << 7) | (move.toR * 9 + move.toC);
        fb.makeMove(packed);
        const score = -negamax(fb, opp, depth, -INF, INF, 1, true, cfg);
        fb.unmakeMove();
        if (searchAborted) return result;
        if (packed === actualPacked) actualScore = score;
        if (score > bestScore) {
          bestScore = score;
          bestMove = move;
        }
      }
      result = { drop: Math.max(0, bestScore - actualScore), bestMove };
    }
    return result;
  }

  global.XiangqiAI = { chooseBestMove, evaluateMoveQuality, boardKey, analyze };
})(window);
