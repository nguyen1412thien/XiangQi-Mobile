// Bộ máy luật Cờ Tướng (Xiangqi) chuẩn
(function (global) {
  const ROWS = 10;
  const COLS = 9;

  const PIECE_INFO = {
    rK: { char: '帥', simp: '帅', name: 'Tướng', abbr: 'K', side: 'r', type: 'K' },
    rA: { char: '仕', simp: '仕', name: 'Sĩ', abbr: 'A', side: 'r', type: 'A' },
    rE: { char: '相', simp: '相', name: 'Tượng', abbr: 'E', side: 'r', type: 'E' },
    rH: { char: '傌', simp: '马', name: 'Mã', abbr: 'H', side: 'r', type: 'H' },
    rR: { char: '俥', simp: '车', name: 'Xe', abbr: 'R', side: 'r', type: 'R' },
    rC: { char: '砲', simp: '炮', name: 'Pháo', abbr: 'C', side: 'r', type: 'C' },
    rP: { char: '兵', simp: '兵', name: 'Tốt', abbr: 'P', side: 'r', type: 'P' },

    bK: { char: '將', simp: '将', name: 'Tướng', abbr: 'K', side: 'b', type: 'K' },
    bA: { char: '士', simp: '士', name: 'Sĩ', abbr: 'A', side: 'b', type: 'A' },
    bE: { char: '象', simp: '象', name: 'Tượng', abbr: 'E', side: 'b', type: 'E' },
    bH: { char: '馬', simp: '马', name: 'Mã', abbr: 'H', side: 'b', type: 'H' },
    bR: { char: '車', simp: '车', name: 'Xe', abbr: 'R', side: 'b', type: 'R' },
    bC: { char: '炮', simp: '炮', name: 'Pháo', abbr: 'C', side: 'b', type: 'C' },
    bP: { char: '卒', simp: '卒', name: 'Tốt', abbr: 'P', side: 'b', type: 'P' },
  };

  function createInitialBoard() {
    const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    b[0] = ['bR', 'bH', 'bE', 'bA', 'bK', 'bA', 'bE', 'bH', 'bR'];
    b[2][1] = 'bC';
    b[2][7] = 'bC';
    b[3][0] = 'bP';
    b[3][2] = 'bP';
    b[3][4] = 'bP';
    b[3][6] = 'bP';
    b[3][8] = 'bP';

    b[9] = ['rR', 'rH', 'rE', 'rA', 'rK', 'rA', 'rE', 'rH', 'rR'];
    b[7][1] = 'rC';
    b[7][7] = 'rC';
    b[6][0] = 'rP';
    b[6][2] = 'rP';
    b[6][4] = 'rP';
    b[6][6] = 'rP';
    b[6][8] = 'rP';
    return b;
  }

  function cloneBoard(board) {
    return board.map((row) => row.slice());
  }

  function inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
  }

  function getSide(piece) {
    return piece ? piece[0] : null;
  }

  function inPalace(r, c, side) {
    if (c < 3 || c > 5) return false;
    return side === 'r' ? r >= 7 && r <= 9 : r >= 0 && r <= 2;
  }

  function getPseudoMovesForPiece(board, r, c) {
    const piece = board[r][c];
    if (!piece) return [];
    const side = piece[0];
    const type = piece[1];
    const moves = [];

    const addIfValid = (tr, tc) => {
      if (!inBounds(tr, tc)) return;
      const target = board[tr][tc];
      if (!target || target[0] !== side) {
        moves.push({ fromR: r, fromC: c, toR: tr, toC: tc });
      }
    };

    if (type === 'K') {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (inPalace(nr, nc, side)) addIfValid(nr, nc);
      }
    } else if (type === 'A') {
      const dirs = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (inPalace(nr, nc, side)) addIfValid(nr, nc);
      }
    } else if (type === 'E') {
      const dirs = [[2, 2], [2, -2], [-2, 2], [-2, -2]];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        // Không qua sông
        if (side === 'r' && nr < 5) continue;
        if (side === 'b' && nr > 4) continue;
        // Kiểm tra cản mắt Tượng
        const eyeR = r + dr / 2;
        const eyeC = c + dc / 2;
        if (!board[eyeR][eyeC]) addIfValid(nr, nc);
      }
    } else if (type === 'H') {
      const jumps = [
        [-2, -1, -1, 0], [-2, 1, -1, 0],
        [2, -1, 1, 0], [2, 1, 1, 0],
        [-1, -2, 0, -1], [1, -2, 0, -1],
        [-1, 2, 0, 1], [1, 2, 0, 1],
      ];
      for (const [dr, dc, legR, legC] of jumps) {
        if (!board[r + legR]?.[c + legC]) {
          addIfValid(r + dr, c + dc);
        }
      }
    } else if (type === 'R') {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dr, dc] of dirs) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          if (!board[nr][nc]) {
            moves.push({ fromR: r, fromC: c, toR: nr, toC: nc });
          } else {
            if (board[nr][nc][0] !== side) {
              moves.push({ fromR: r, fromC: c, toR: nr, toC: nc });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    } else if (type === 'C') {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dr, dc] of dirs) {
        let nr = r + dr;
        let nc = c + dc;
        let jumped = false;
        while (inBounds(nr, nc)) {
          if (!jumped) {
            if (!board[nr][nc]) {
              moves.push({ fromR: r, fromC: c, toR: nr, toC: nc });
            } else {
              jumped = true;
            }
          } else {
            if (board[nr][nc]) {
              if (board[nr][nc][0] !== side) {
                moves.push({ fromR: r, fromC: c, toR: nr, toC: nc });
              }
              break;
            }
          }
          nr += dr;
          nc += dc;
        }
      }
    } else if (type === 'P') {
      const forward = side === 'r' ? -1 : 1;
      addIfValid(r + forward, c);
      const crossedRiver = side === 'r' ? r <= 4 : r >= 5;
      if (crossedRiver) {
        addIfValid(r, c - 1);
        addIfValid(r, c + 1);
      }
    }

    return moves;
  }

  function findKing(board, side) {
    const target = side + 'K';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 3; c <= 5; c++) {
        if (board[r][c] === target) return { r, c };
      }
    }
    return null;
  }

  function kingsFacing(board) {
    const rk = findKing(board, 'r');
    const bk = findKing(board, 'b');
    if (!rk || !bk || rk.c !== bk.c) return false;
    for (let r = bk.r + 1; r < rk.r; r++) {
      if (board[r][rk.c]) return false;
    }
    return true;
  }

  function isInCheck(board, side) {
    if (kingsFacing(board)) return true;
    const king = findKing(board, side);
    if (!king) return true;
    const opp = side === 'r' ? 'b' : 'r';

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (p && p[0] === opp) {
          const moves = getPseudoMovesForPiece(board, r, c);
          for (const m of moves) {
            if (m.toR === king.r && m.toC === king.c) return true;
          }
        }
      }
    }
    return false;
  }

  function applyMove(board, move) {
    const next = cloneBoard(board);
    next[move.toR][move.toC] = next[move.fromR][move.fromC];
    next[move.fromR][move.fromC] = null;
    return next;
  }

  function getLegalMoves(board, side) {
    const legal = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (p && p[0] === side) {
          const pseudo = getPseudoMovesForPiece(board, r, c);
          for (const m of pseudo) {
            const next = applyMove(board, m);
            if (!isInCheck(next, side)) {
              legal.push(m);
            }
          }
        }
      }
    }
    return legal;
  }

  function getLegalMovesForSquare(board, r, c) {
    const p = board[r][c];
    if (!p) return [];
    const side = p[0];
    return getPseudoMovesForPiece(board, r, c).filter((m) => {
      const next = applyMove(board, m);
      return !isInCheck(next, side);
    });
  }

  function colToNumber(c, side) {
    return side === 'r' ? 9 - c : c + 1;
  }

  function toNotation(boardBefore, move) {
    const piece = boardBefore[move.fromR][move.fromC];
    const info = PIECE_INFO[piece];
    const side = info.side;
    const fromCol = colToNumber(move.fromC, side);
    const toCol = colToNumber(move.toC, side);

    let prefix = info.abbr + fromCol;
    if (info.type !== 'K') {
      const sameColRows = [];
      for (let r = 0; r < ROWS; r++) {
        if (boardBefore[r][move.fromC] === piece) sameColRows.push(r);
      }
      if (sameColRows.length > 1) {
        sameColRows.sort((a, b) => side === 'r' ? a - b : b - a);
        const index = sameColRows.indexOf(move.fromR);
        const marker = index === 0 ? '+' : index === sameColRows.length - 1 ? '-' : '=';
        prefix = marker + info.abbr;
      }
    }

    if (move.fromR === move.toR) {
      return `${prefix}=${toCol}`;
    }

    const advancing = side === 'r' ? move.toR < move.fromR : move.toR > move.fromR;
    const op = advancing ? '+' : '-';
    const straightPiece = ['R', 'C', 'K', 'P'].includes(info.type);
    const target = straightPiece ? Math.abs(move.toR - move.fromR) : toCol;
    return `${prefix}${op}${target}`;
  }

  function getRepetitionOutcome(history) {
    if (history.length < 4) return null;

    const initialBoard = history[0].boardBefore;
    const positionKeys = [boardKey(initialBoard, 'r')];
    let identities = initialBoard.map((row, r) =>
      row.map((piece, c) => piece ? `${r},${c}` : null)
    );
    const identityBoards = [identities];

    for (const item of history) {
      const after = applyMove(item.boardBefore, item.move);
      positionKeys.push(boardKey(after, item.side === 'r' ? 'b' : 'r'));
      identities = identities.map((row) => row.slice());
      identities[item.move.toR][item.move.toC] = identities[item.move.fromR][item.move.fromC];
      identities[item.move.fromR][item.move.fromC] = null;
      identityBoards.push(identities);
    }

    const currentKey = positionKeys[positionKeys.length - 1];
    const occurrences = positionKeys.flatMap((key, index) => key === currentKey ? [index] : []);
    if (occurrences.length < 3) return null;

    const cycleStart = occurrences[occurrences.length - 3];
    const cycleEnd = occurrences[occurrences.length - 1];
    const offenders = [];
    for (const side of ['r', 'b']) {
      const sideMoves = [];
      for (let index = cycleStart; index < cycleEnd; index++) {
        const item = history[index];
        if (item.side !== side) continue;
        const nextBoard = applyMove(item.boardBefore, item.move);
        const nextIdentities = identityBoards[index + 1];
        const targets = new Set(
          getLegalMoves(nextBoard, side)
            .filter((move) => nextBoard[move.toR][move.toC]?.[0] !== side)
            .map((move) => nextIdentities[move.toR][move.toC])
            .filter(Boolean)
        );
        sideMoves.push({ inCheck: item.inCheck, targets });
      }

      if (!sideMoves.length) continue;
      if (sideMoves.every((item) => item.inCheck)) {
        offenders.push(side);
        continue;
      }
      const commonTargets = new Set(sideMoves[0].targets);
      for (const item of sideMoves.slice(1)) {
        for (const target of commonTargets) {
          if (!item.targets.has(target)) commonTargets.delete(target);
        }
      }
      if (commonTargets.size) offenders.push(side);
    }

    if (offenders.length === 1) {
      return { winner: offenders[0] === 'r' ? 'b' : 'r', reason: 'perpetual-check-or-chase' };
    }
    return { winner: null, reason: 'repetition-draw' };
  }

  function boardKey(board, side) {
    return `${side}|${board.map((row) => row.map((piece) => piece || '.').join('')).join('/')}`;
  }

  function toFEN(board, turn) {
    const map = {
      rK: 'K', rA: 'A', rE: 'B', rH: 'N', rR: 'R', rC: 'C', rP: 'P',
      bK: 'k', bA: 'a', bE: 'b', bH: 'n', bR: 'r', bC: 'c', bP: 'p',
    };
    const rows = [];
    for (let r = 0; r < ROWS; r++) {
      let rowStr = '';
      let empty = 0;
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            rowStr += empty;
            empty = 0;
          }
          rowStr += map[p];
        }
      }
      if (empty > 0) rowStr += empty;
      rows.push(rowStr);
    }
    return `${rows.join('/')} ${turn === 'r' ? 'w' : 'b'} - - 0 1`;
  }

  function detectOpening(history) {
    if (history.length === 0) return 'Chưa xác định';
    const m1 = history[0]?.notation || '';
    const m2 = history[1]?.notation || '';

    if (m1 === 'C2=5' || m1 === 'C8=5') {
      if (m2 === 'H8+7' || m2 === 'H2+3') return 'Pháo đầu đối Bình phong mã';
      if (m2 === m1) return 'Thuận pháo (đối công mạnh)';
      if ((m1 === 'C2=5' && m2 === 'C8=5') || (m1 === 'C8=5' && m2 === 'C2=5')) {
        return 'Nghịch pháo';
      }
      return 'Pháo đầu';
    }
    if (m1 === 'P3+1' || m1 === 'P7+1') return 'Tiên nhân chỉ lộ';
    if (m1 === 'E3+5' || m1 === 'E7+5') return 'Phi tượng cuộc';
    if (m1 === 'H2+3' || m1 === 'H8+7') return 'Khởi mã cuộc';
    return 'Khai cuộc tự do';
  }

  global.Xiangqi = {
    ROWS,
    COLS,
    PIECE_INFO,
    createInitialBoard,
    cloneBoard,
    getSide,
    getLegalMoves,
    getLegalMovesForSquare,
    applyMove,
    isInCheck,
    toNotation,
    getRepetitionOutcome,
    toFEN,
    detectOpening,
  };
})(window);
