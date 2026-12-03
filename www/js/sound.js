// Tổng hợp âm thanh gỗ cờ Tướng chân thực bằng Web Audio API
(function (global) {
  let ctx = null;
  let masterOut = null;
  let muted = localStorage.getItem('xiangqi_muted') === 'true';
  let chatMuted = localStorage.getItem('xiangqi_chat_muted') === 'true';
  let profile = 'wood'; // 'wood' | 'stone'

  function setProfile(nextProfile) {
    profile = nextProfile === 'stone' ? 'stone' : 'wood';
  }

  function getCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      // Master gain + limiter giúp âm thanh to, rõ mà không bị rè
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 6;
      const master = ctx.createGain();
      master.gain.value = 1.9;
      master.connect(comp);
      comp.connect(ctx.destination);
      masterOut = master;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function getOut(audio) {
    return masterOut || audio.destination;
  }

  const bufferCache = {};

  function getNoiseBuffer(audio, duration) {
    const key = String(duration);
    if (bufferCache[key]) return bufferCache[key];
    const len = Math.floor(audio.sampleRate * duration);
    const buffer = audio.createBuffer(1, len, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / audio.sampleRate;
      const env = Math.exp(-t / (duration * 0.18));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    bufferCache[key] = buffer;
    return buffer;
  }

  function unlock() {
    getCtx();
  }

  // Tạo xung gỗ ngắn chân thực (không có tiếng "boing" điện tử)
  function playWoodImpact({ bodyFreq = 260, snapFreq = 1150, duration = 0.045, volume = 0.45, delay = 0 }) {
    const audio = getCtx();
    if (!audio) return;
    const now = audio.currentTime + delay;

    // 1. Tiếng va chạm bề mặt gỗ (dùng buffer đã cache sẵn, không trễ)
    const noise = audio.createBufferSource();
    noise.buffer = getNoiseBuffer(audio, duration);

    const bp = audio.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(snapFreq, now);
    bp.Q.setValueAtTime(2.4, now);

    const nGain = audio.createGain();
    nGain.gain.setValueAtTime(volume * 0.9, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(getOut(audio));
    noise.start(now);

    // 2. Độ vang trầm của mặt bàn gỗ (tắt nhanh trong ~30ms)
    const osc = audio.createOscillator();
    const oGain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(bodyFreq, now);
    osc.frequency.exponentialRampToValueAtTime(bodyFreq * 0.65, now + 0.03);

    oGain.gain.setValueAtTime(volume * 0.55, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(oGain);
    oGain.connect(getOut(audio));
    osc.start(now);
    osc.stop(now + 0.04);
  }

  // Tiếng đá va chạm (nặng, đanh, trầm ấm) cho theme Cổ điển Hán Sở
  function playStoneImpact({ bodyFreq = 135, snapFreq = 1950, duration = 0.075, volume = 0.72, delay = 0 }) {
    const audio = getCtx();
    if (!audio) return;
    const now = audio.currentTime + delay;

    // 1. Tiếng va chạm khoáng chất sắc đanh
    const noise = audio.createBufferSource();
    noise.buffer = getNoiseBuffer(audio, duration);

    const bp = audio.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(snapFreq, now);
    bp.Q.setValueAtTime(3.2, now);

    const nGain = audio.createGain();
    nGain.gain.setValueAtTime(volume * 0.78, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(getOut(audio));
    noise.start(now);

    // 2. Độ nặng trầm ấm của khối đá va lên phiến đá
    const osc = audio.createOscillator();
    const oGain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(bodyFreq, now);
    osc.frequency.exponentialRampToValueAtTime(bodyFreq * 0.52, now + 0.065);

    oGain.gain.setValueAtTime(volume * 0.75, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(oGain);
    oGain.connect(getOut(audio));
    osc.start(now);
    osc.stop(now + 0.08);
  }

  function playForestStoneTap() {
    playStoneImpact({ bodyFreq: 205, snapFreq: 2470, duration: 0.052, volume: 0.37 });
  }

  function playPickup() {
    if (profile === 'stone') {
      playStoneImpact({ bodyFreq: 190, snapFreq: 2300, duration: 0.032, volume: 0.22 });
      return;
    }
    // Tiếng nhấc quân khẽ
    playWoodImpact({ bodyFreq: 340, snapFreq: 1600, duration: 0.022, volume: 0.16 });
  }

  function playMove() {
    if (profile === 'stone') {
      playStoneImpact({ bodyFreq: 138, snapFreq: 1850, duration: 0.07, volume: 0.58 });
      return;
    }
    // Tiếng đặt quân "cạch!" đanh gọn lên bàn gỗ
    playWoodImpact({ bodyFreq: 250, snapFreq: 1100, duration: 0.048, volume: 0.5 });
  }

  function playCapture() {
    if (profile === 'stone') {
      // Tiếng đá va đập mạnh + vụn đá vỡ
      playStoneImpact({ bodyFreq: 165, snapFreq: 2400, duration: 0.065, volume: 0.65, delay: 0 });
      playStoneImpact({ bodyFreq: 105, snapFreq: 1300, duration: 0.09, volume: 0.6, delay: 0.045 });
      return;
    }
    // Tiếng ăn quân: hai quân gỗ va vào nhau rồi đặt xuống bàn
    playWoodImpact({ bodyFreq: 310, snapFreq: 1450, duration: 0.04, volume: 0.55, delay: 0 });
    playWoodImpact({ bodyFreq: 195, snapFreq: 880, duration: 0.055, volume: 0.5, delay: 0.038 });
  }

  function playCheck() {
    if (profile === 'stone') {
      playStoneImpact({ bodyFreq: 115, snapFreq: 980, duration: 0.11, volume: 0.65, delay: 0 });
      playStoneImpact({ bodyFreq: 155, snapFreq: 1420, duration: 0.09, volume: 0.6, delay: 0.14 });
      return;
    }
    // Tiếng trống / mõ cảnh báo chiếu tướng ấm, không chói tai
    playWoodImpact({ bodyFreq: 170, snapFreq: 720, duration: 0.075, volume: 0.6, delay: 0 });
    playWoodImpact({ bodyFreq: 220, snapFreq: 950, duration: 0.065, volume: 0.55, delay: 0.12 });
  }

  function playBell(freq, duration, volume, delay = 0) {
    const audio = getCtx();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(getOut(audio));
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playChatPing() {
    if (chatMuted || muted) return;
    // Tiếng chuông nhỏ êm tai báo AI vừa nhắn tin
    playBell(783.99, 0.14, 0.24, 0);
    playBell(1046.5, 0.22, 0.28, 0.08);
  }

  function playWin() {
    // Ngũ cung (Pentatonic) thắng trận
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => playBell(f, 0.35, 0.16, i * 0.1));
  }

  function playLose() {
    const notes = [440.0, 392.0, 329.63, 261.63];
    notes.forEach((f, i) => playBell(f, 0.35, 0.14, i * 0.14));
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    localStorage.setItem('xiangqi_muted', String(muted));
    return muted;
  }

  function isChatMuted() {
    return chatMuted;
  }

  function toggleChatMute() {
    chatMuted = !chatMuted;
    localStorage.setItem('xiangqi_chat_muted', String(chatMuted));
    return chatMuted;
  }

  global.XiangqiSound = {
    unlock,
    setProfile,
    playPickup,
    playForestStoneTap,
    playMove,
    playCapture,
    playCheck,
    playWin,
    playLose,
    playChatPing,
    isMuted,
    toggleMute,
    isChatMuted,
    toggleChatMute,
  };
})(window);
