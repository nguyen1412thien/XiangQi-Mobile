// Trợ lý Chat & Phân tích Cờ Tướng tích hợp trên web
(function (global) {
  const {
    PIECE_INFO,
    applyMove,
    isInCheck,
    toNotation,
    toFEN,
    detectOpening,
    getLegalMoves,
  } = global.Xiangqi;

  const { analyze } = global.XiangqiAI;

  const PIECE_BASE_VAL = { K: 10000, R: 9, C: 4.5, H: 4, E: 2, A: 2, P: 1 };

  const KNOWLEDGE_BASE = [
    {
      keys: ['pháo đầu', 'phao dau', 'đương đầu pháo'],
      answer:
        '**Pháo đầu** (`C2=5` hoặc `C8=5`) là thế khai cuộc tấn công trực diện vào Tốt giữa (Tốt đầu) và uy hiếp thẳng cung Tướng. Điểm mạnh là tạo thế công nhanh, dễ phối hợp Xe và Mã. Cách đỡ phổ biến nhất là **Bình phong mã** hoặc **Thuận pháo**.',
    },
    {
      keys: ['bình phong mã', 'binh phong ma'],
      answer:
        '**Bình phong mã** là nhảy cả 2 Mã lên lộ 3 và lộ 7 (`H2+3` và `H8+7`) để bảo vệ Tốt đầu, kết hợp dâng Tốt 3 hoặc Tốt 7 mở đường. Đây là thế thủ – phản công vững chắc nhất để chống Pháo đầu.',
    },
    {
      keys: ['thuận pháo', 'thuan phao', 'nghịch pháo', 'nghich phao'],
      answer:
        '**Thuận pháo** là khi Đỏ đi Pháo đầu, Đen cũng đóng Pháo đầu cùng phía (cùng cánh). Đây là thế trận đối công xô xát rất mạnh, bên nào ra Xe nhanh hơn và kiểm soát trục dọc tốt hơn sẽ chiếm ưu. **Nghịch pháo** là đóng Pháo đầu khác phía, biến hóa phức tạp hơn.',
    },
    {
      keys: ['tiên nhân chỉ lộ', 'tien nhan chi lo'],
      answer:
        '**Tiên nhân chỉ lộ** (`P3+1` hoặc `P7+1`) là đẩy Tốt 3 hoặc Tốt 7 lên 1 bước ngay nước đầu. Đây là nước thăm dò cực kỳ linh hoạt: vừa mở đường cho Mã/Pháo, vừa đợi đối phương lộ ý đồ trước khi quyết định công hay thủ.',
    },
    {
      keys: ['phản cung mã', 'phan cung ma'],
      answer:
        '**Phản cung mã** là thế phòng thủ kín kẽ: một Mã lên giữ Tốt đầu, một Pháo bình vào sườn (lộ 4 hoặc 6) nấp sau Mã, Mã còn lại lên tạo thành vòng cung che chở. Rất hợp để rình phản công khi đối phương ham đánh.',
    },
    {
      keys: ['trùng pháo', 'trung phao', 'pháo lồng', 'phao long'],
      answer:
        '**Trùng pháo (Pháo lồng)** là đòn dùng 2 Pháo đứng thẳng hàng trên cùng một cột hoặc một hàng, Pháo sau dùng Pháo trước làm ngòi để chiếu bí. Nếu đối phương không có quân chèn vào giữa thì cực kỳ nguy hiểm.',
    },
    {
      keys: ['mã hậu pháo', 'ma hau phao'],
      answer:
        '**Mã hậu pháo** là đòn phối hợp kinh điển: Mã đứng sát cung Tướng (khóa đường chạy của Tướng), còn Pháo đứng ngay phía sau Mã làm ngòi chiếu thẳng vào Tướng.',
    },
    {
      keys: ['ngọa tào', 'ngoa tao'],
      answer:
        '**Ngọa tào mã (Mã nằm máng)** là đưa Mã vào điểm sát góc trên cung Tướng đối phương (cột 3 hoặc 7, cách đáy 2 hàng). Nước này vừa chiếu Tướng, vừa chặn đường Tướng chạy vào giữa để Xe/Pháo kết liễu.',
    },
  ];

  function evaluateMaterial(board) {
    let red = 0;
    let black = 0;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const p = board[r][c];
        if (!p || p[1] === 'K') continue;
        const v = PIECE_BASE_VAL[p[1]] || 0;
        if (p[0] === 'r') red += v;
        else black += v;
      }
    }
    return { red, black, diff: +(red - black).toFixed(1) };
  }

  function suggestBestMove(board, side, history) {
    const analysis = analyze(board, side, history);
    if (!analysis) return null;
    const { move } = analysis;
    const notation = toNotation(board, move);
    const captured = board[move.toR][move.toC];
    const next = applyMove(board, move);
    const opp = side === 'r' ? 'b' : 'r';
    const givesCheck = isInCheck(next, opp);
    const pieceName = PIECE_INFO[board[move.fromR][move.fromC]].name;

    const reasons = [];
    if (givesCheck) reasons.push('chiếu Tướng đối phương');
    if (captured) reasons.push(`ăn được quân **${PIECE_INFO[captured].name}**`);
    if (analysis.forcedWin) reasons.push('bộ phân tích tìm thấy đường thắng');
    if (analysis.forcedLoss) reasons.push('thế cờ vẫn có đường thua bắt buộc theo phân tích');
    const detail = reasons.length ? ` — ${reasons.join(', ')}` : '';
    return {
      move,
      text: `Gợi ý **${notation}** (${pieceName})${detail}.`,
    };
  }

  function evaluatePositionText(state) {
    const { board, turn, history, playerSide } = state;
    const mat = evaluateMaterial(board);
    const opening = detectOpening(history);
    const inCheckNow = isInCheck(board, turn);
    const legalCount = getLegalMoves(board, turn).length;

    let advText = 'Hai bên đang **cân bằng** về lực lượng.';
    if (mat.diff >= 2) advText = `**Đỏ** đang hơn lực lượng (+${mat.diff} điểm).`;
    else if (mat.diff <= -2) advText = `**Đen** đang hơn lực lượng (+${Math.abs(mat.diff)} điểm).`;

    const sideText = playerSide === 'r' ? 'Đỏ' : 'Đen';
    const checkNote = inCheckNow ? `\n⚠️ Bên đang đi (**${turn === 'r' ? 'Đỏ' : 'Đen'}**) hiện **đang bị chiếu**!` : '';
    const mateNote = legalCount === 0 ? '\n🏁 Ván cờ đã kết thúc (hết nước đi hợp lệ).' : '';

    const analysis = analyze(board, turn, history);
    let engineLine = '';
    if (analysis?.depth > 0) {
      const side = turn === 'r' ? 'Đỏ' : 'Đen';
      const estimate = analysis.forcedWin ? `${side} có đường thắng` :
        analysis.forcedLoss ? `${side} đang có đường thua bắt buộc` :
        `${side} có điểm thế ${analysis.score >= 0 ? '+' : '−'}${(Math.abs(analysis.score) / 100).toFixed(1)}`;
      engineLine = `\n- Phân tích máy: ${estimate} (độ sâu ${analysis.depth}).`;
    }
    return `**Đánh giá thế cờ hiện tại:**\n- Khai cuộc: **${opening}**\n- Lực lượng: Đỏ ${mat.red} – Đen ${mat.black} (${advText})\n- Bạn đang cầm **${sideText}**, đã đi tổng cộng **${history.length} nước**.${checkNote}${mateNote}${engineLine}`;
  }

  function reviewLastMove(state) {
    const { history, playerSide } = state;
    const playerMoves = history.filter((h) => h.side === playerSide);
    if (playerMoves.length === 0) {
      return 'Bạn chưa đi nước nào cả! Hãy đi nước đầu tiên rồi hỏi mình nhận xét nhé.';
    }
    const last = playerMoves[playerMoves.length - 1];
    const lastIdx = history.lastIndexOf(last);
    const previous = history.slice(0, lastIdx);
    const bestForThatPos = analyze(last.boardBefore, playerSide, previous)?.move;
    if (!bestForThatPos) return `Nước **${last.notation}** là nước hợp lệ.`;

    const bestNote = toNotation(last.boardBefore, bestForThatPos);
    if (bestNote === last.notation) {
      return `Nước **${last.notation}** vừa rồi của bạn rất chuẩn — trùng với nước máy ưu tiên ở độ sâu đã phân tích!`;
    }
    const capBest = last.boardBefore[bestForThatPos.toR][bestForThatPos.toC];
    const extra = capBest ? ` (có cơ hội ăn **${PIECE_INFO[capBest].name}**)` : '';
    return `Nước vừa rồi bạn đi **${last.notation}**. Ngoài ra, ở thế đó bạn có thể cân nhắc **${bestNote}**${extra} theo phân tích của máy.`;
  }

  let cachedWorkingModel = null;

  async function askGeminiIfConfigured(apiKey, userText, state) {
    const fen = toFEN(state.board, state.turn);
    const opening = detectOpening(state.history);
    const playerSideName = state.playerSide === 'r' ? 'Đỏ' : 'Đen';
    const oppSide = state.playerSide === 'r' ? 'b' : 'r';
    const oppSideName = oppSide === 'r' ? 'Đỏ' : 'Đen';
    const movesStr = state.history
      .map((h, i) => `${i + 1}.[${h.side === 'r' ? 'Đỏ' : 'Đen'}]${h.notation}`)
      .join(' ');
    const playerMoves = state.history.filter((h) => h.side === state.playerSide);
    const oppMoves = state.history.filter((h) => h.side === oppSide);
    const lastPlayerNote = playerMoves.length > 0 ? playerMoves[playerMoves.length - 1].notation : '(chưa đi)';
    const lastOppNote = oppMoves.length > 0 ? oppMoves[oppMoves.length - 1].notation : '(chưa đi)';

    const lower = userText.toLowerCase();
    const isReviewAsk =
      lower.includes('nước vừa') ||
      lower.includes('nuoc vua') ||
      lower.includes('ổn không') ||
      lower.includes('nhận xét');
    const reviewHint = isReviewAsk
      ? `\nLưu ý quan trọng: Người chơi đang hỏi nhận xét về nước đi gần nhất CỦA CHÍNH HỌ (${playerSideName}: "${lastPlayerNote}"), KHÔNG PHẢI nước đáp trả của đối thủ (${oppSideName}: "${lastOppNote}").`
      : '';

    const prompt = `Bạn là huấn luyện viên Cờ Tướng (Xiangqi) nói tiếng Việt, trả lời ngắn gọn, dễ hiểu.\nNgười chơi cầm: ${playerSideName}.\nNước gần nhất của người chơi (${playerSideName}): ${lastPlayerNote}.\nNước gần nhất của đối thủ (${oppSideName}): ${lastOppNote}.\nLượt hiện tại: ${state.turn === 'r' ? 'Đỏ' : 'Đen'}.\nKhai cuộc: ${opening}.\nBiên bản: ${movesStr || '(chưa đi)'}.\nFEN: ${fen}.${reviewHint}\n\nCâu hỏi của người chơi: ${userText}`;

    const baseModels = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
    const models = cachedWorkingModel
      ? [cachedWorkingModel, ...baseModels.filter((m) => m !== cachedWorkingModel)]
      : baseModels;
    let lastError = 'Unknown error';

    for (const model of models) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                maxOutputTokens: 280,
                temperature: 0.4,
                thinkingConfig: { thinkingLevel: model === 'gemini-3.5-flash-lite' ? 'MINIMAL' : 'LOW' },
              },
            }),
          }
        );

        if (res.ok) {
          const data = await res.json();
          const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!reply) throw new Error('Empty response');
          cachedWorkingModel = model;
          return reply;
        }

        let detail = `HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          if (errJson?.error?.message) detail = `HTTP ${res.status}: ${errJson.error.message}`;
        } catch {}
        lastError = detail;

        if (res.status !== 404 && res.status !== 503 && res.status !== 429 && res.status !== 400) break;
      } catch (err) {
        lastError = err.name === 'AbortError' ? 'Timeout 6s' : err.message;
      } finally {
        clearTimeout(timer);
      }
    }

    throw new Error(lastError);
  }

  async function answerQuestion(userText, state, apiKey, analyzeOffline = localAnswer) {
    const lower = userText.toLowerCase().trim();

    // Nếu người dùng cấu hình Gemini API Key, ưu tiên gọi Gemini cho câu hỏi tự do
    if (apiKey) {
      try {
        const reply = await askGeminiIfConfigured(apiKey, userText, state);
        return { text: reply, highlightMove: null };
      } catch (err) {
        const fallback = await analyzeOffline(lower, state);
        return {
          ...fallback,
          text: `Không gọi được Gemini API (${err.message}). Mình trả lời bằng bộ phân tích tại chỗ nhé:\n\n${fallback.text}`,
        };
      }
    }

    return analyzeOffline(lower, state);
  }

  function localAnswer(lower, state) {
    if (lower.includes('gợi ý') || lower.includes('goi y') || lower.includes('đi đâu') || lower.includes('nên đi')) {
      if (state.gameOver) return { text: 'Ván cờ đã kết thúc rồi, bấm **Ván mới** để chơi tiếp nhé!', highlightMove: null };
      if (state.turn !== state.playerSide) {
        return { text: 'Hiện đang là lượt của máy, đợi máy đi xong mình gợi ý cho bạn nhé.', highlightMove: null };
      }
      const sug = suggestBestMove(
        state.board,
        state.playerSide,
        state.history
      );
      if (!sug) return { text: 'Không còn nước đi hợp lệ.', highlightMove: null };
      return { text: sug.text, highlightMove: sug.move };
    }

    if (lower.includes('đánh giá') || lower.includes('danh gia') || lower.includes('thế cờ') || lower.includes('ai thắng') || lower.includes('ưu thế')) {
      if (state.gameOver) return { text: 'Ván cờ đã kết thúc. Bạn có thể hỏi mình nhận xét nước vừa rồi.', highlightMove: null };
      return { text: evaluatePositionText(state), highlightMove: null };
    }

    if (lower.includes('nước vừa') || lower.includes('nuoc vua') || lower.includes('ổn không') || lower.includes('nhận xét')) {
      return { text: reviewLastMove(state), highlightMove: null };
    }

    for (const item of KNOWLEDGE_BASE) {
      if (item.keys.some((k) => lower.includes(k))) {
        return { text: item.answer, highlightMove: null };
      }
    }

    const opening = detectOpening(state.history);
    return {
      text: `Thế trận hiện tại đang là **${opening}** (${state.history.length} nước).\nBạn có thể hỏi mình các câu như:\n- *"Gợi ý nước đi"*\n- *"Đánh giá thế cờ"*\n- *"Nước vừa rồi ổn không?"*\n- Hoặc hỏi về các thế cờ như *"Pháo đầu"*, *"Bình phong mã"*, *"Thuận pháo"*, *"Mã hậu pháo"*, *"Trùng pháo"*...`,
      highlightMove: null,
    };
  }

  async function reactToBadMove({ actualNotation, bestNotation, drop, state, apiKey }) {
    const severity =
      drop >= 850
        ? 'nặng (nguy cơ mất Xe hoặc dính sát cục)'
        : drop >= 380
        ? 'đáng tiếc (dễ mất Pháo/Mã hoặc hở cánh)'
        : 'hơi hở (mất tiên thủ hoặc mất Tốt)';
    const templates = [
      `Ơ kìa, nước **${actualNotation}** hơi hở rồi bạn ơi! Lúc nãy mà đi **${bestNotation}** là mình khó xử hơn nhiều đấy 😅`,
      `Ui, bạn đi **${actualNotation}** thế này là tặng lợi thế cho mình rồi! Ở thế đó **${bestNotation}** chắc chắn hơn hẳn.`,
      `Khoan đã, nước **${actualNotation}** làm bạn tụt thế rõ rệt (${severity}). Lần sau gặp thế này thử soi nước **${bestNotation}** xem sao nhé!`,
      `Hehe, cảm ơn nước **${actualNotation}** nhé! Đùa thôi — thật ra vừa rồi bạn nên đi **${bestNotation}** để giữ quân và giữ thế.`,
    ];
    const fallback = templates[Math.floor(Math.random() * templates.length)];

    if (!apiKey) return fallback;

    try {
      const prompt = `Bạn đang ngồi đánh Cờ Tướng trực tiếp với một người bạn (vai 2 kỳ thủ trò chuyện tự nhiên, thân thiện, hơi trêu nhẹ nhưng hữu ích). Người chơi vừa đi nước tệ là "${actualNotation}" (làm tụt khoảng ${Math.round(drop / 100)} điểm quân, mức ${severity}), trong khi nước tốt hơn là "${bestNotation}". Hãy nhắn 1–2 câu ngắn gọn bằng tiếng Việt (tối đa 40 từ) nhận xét tự nhiên và nhắc khéo nước "${bestNotation}".`;
      const reply = await askGeminiIfConfigured(apiKey, prompt, state);
      return reply;
    } catch {
      return fallback;
    }
  }

  global.XiangqiCoach = { answerQuestion, reactToBadMove, localAnswer };
})(window);
