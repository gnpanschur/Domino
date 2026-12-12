/**
 * DominoApp - Client-Controller für das Domino Multiplayer-Spiel
 */
document.addEventListener('DOMContentLoaded', () => {
  // DOM Elemente
  const boardViewport = document.getElementById('domino-board-viewport');
  const boardWrapper = document.querySelector('.board-wrapper');
  const playersBar = document.getElementById('game-players-bar');
  const handContainer = document.getElementById('player-hand');
  const roundBadge = document.getElementById('game-round-badge');
  const roomBadge = document.getElementById('game-room-badge');
  const turnBanner = document.getElementById('turn-status-banner');
  const actionLog = document.getElementById('last-action-text');

  const btnDraw = document.getElementById('btn-draw-tile');
  const btnPass = document.getElementById('btn-pass-turn');
  const btnPlaceLeft = document.getElementById('btn-place-left');
  const btnPlaceRight = document.getElementById('btn-place-right');
  const boneyardBadge = document.getElementById('boneyard-count-badge');
  const btnSound = document.getElementById('btn-toggle-sound');
  const btnLeaveGame = document.getElementById('btn-leave-game');
  const fullscreenButtons = document.querySelectorAll('.btn-fullscreen-toggle');

  // Ergebnis-Modal Elemente
  const resultModal = document.getElementById('round-result-modal');
  const resultTitle = document.getElementById('result-modal-title');
  const resultSubtitle = document.getElementById('result-modal-subtitle');
  const resultList = document.getElementById('result-breakdown-list');
  const btnNextRound = document.getElementById('btn-next-round');
  const btnRematch = document.getElementById('btn-rematch');
  const btnBackToLobby = document.getElementById('btn-back-to-lobby');
  const waitingHostHint = document.getElementById('result-waiting-host');
  const fireworksCanvas = document.getElementById('victory-fireworks-canvas');

  // Toast für Fehlermeldungen
  const gameToast = document.getElementById('game-toast');

  const WINNING_TILE_DELAY_MS = 3000;

  let currentState = null;
  let selectedTileId = null;
  let soundEnabled = true;
  let audioCtx = null;
  let lastActionKey = '';
  let resultRevealTimer = null;
  let pendingRevealKey = null;
  let revealedResultKey = null;

  function clearResultRevealTimer() {
    if (resultRevealTimer) {
      clearTimeout(resultRevealTimer);
      resultRevealTimer = null;
    }
    pendingRevealKey = null;
  }

  function getRoundResultKey(state) {
    const res = state && state.lastRoundResult;
    if (!res) return '';
    return `${state.roundNumber}-${res.reason}-${res.winningTileId || 'none'}`;
  }

  function playRoundOverSound(res) {
    if (res && res.isMatchOver && !res.isTie) {
      playVictoryFanfare();
    } else {
      playWinSound();
    }
  }

  // ================= WEB AUDIO EFFEKTE =================
  function playTone(freq, duration = 0.08, type = 'triangle', gainVal = 0.08) {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!audioCtx) audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {
      // Audio optional
    }
  }

  function playTileSound() {
    playTone(280, 0.06, 'triangle', 0.12);
    setTimeout(() => playTone(420, 0.05, 'sine', 0.07), 35);
  }

  function playDrawSound() {
    playTone(340, 0.07, 'sine', 0.08);
  }

  function playWinSound() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => playTone(f, 0.16, 'triangle', 0.1), idx * 95);
    });
  }

  function playVictoryFanfare() {
    // Festliche Fanfare + dezente Feuerwerks-Pops
    const notes = [
      { f: 523.25, t: 0, d: 0.16, g: 0.11 },
      { f: 659.25, t: 110, d: 0.16, g: 0.11 },
      { f: 783.99, t: 220, d: 0.18, g: 0.12 },
      { f: 1046.5, t: 340, d: 0.35, g: 0.13 },
      { f: 783.99, t: 540, d: 0.14, g: 0.1 },
      { f: 1046.5, t: 680, d: 0.52, g: 0.14 }
    ];
    notes.forEach((n) => {
      setTimeout(() => playTone(n.f, n.d, 'triangle', n.g), n.t);
    });
  }

  function playFireworkPop() {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!audioCtx) audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const bufferSize = Math.floor(audioCtx.sampleRate * 0.16);
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2.4);
      }

      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(550 + Math.random() * 700, now);
      filter.Q.setValueAtTime(1.1, now);

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      noise.start(now);
    } catch (_) {
      // Audio optional
    }
  }

  // ================= SIEGES- & RUNDEN-FEUERWERK =================
  const fireworksState = {
    running: false,
    mode: null, // 'small' | 'large'
    rafId: null,
    launchTimer: null,
    burstTimers: [],
    rockets: [],
    particles: [],
    width: 0,
    height: 0,
    dpr: 1
  };

  const FIREWORK_PALETTES = [
    ['#ffd700', '#fff4b8', '#ffae00', '#ffffff'],
    ['#ff3b5c', '#ff9f1c', '#ffd700', '#fff2a6'],
    ['#18dcff', '#7efff5', '#ffd700', '#ffffff'],
    ['#32ff7e', '#b8ff66', '#ffd700', '#fff7cc'],
    ['#ff4dff', '#ff85d0', '#ffd700', '#ffffff'],
    ['#ff6b35', '#ffd700', '#fff3a0', '#ff2e63']
  ];

  function resizeFireworksCanvas() {
    if (!fireworksCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    fireworksState.width = w;
    fireworksState.height = h;
    fireworksState.dpr = dpr;
    fireworksCanvas.width = Math.floor(w * dpr);
    fireworksCanvas.height = Math.floor(h * dpr);
  }

  function spawnFireworkBurst(x, y, scale = 1) {
    const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
    const styleRoll = Math.random();
    const isWillow = styleRoll < 0.28;
    const isDoubleRing = styleRoll >= 0.28 && styleRoll < 0.55;
    const count = Math.floor((isDoubleRing ? 72 : 95) * scale);

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
      const baseSpeed = isWillow
        ? (2.4 + Math.random() * 4.4) * scale
        : (2.8 + Math.random() * 6.8) * scale;
      const color = isWillow
        ? (Math.random() < 0.7 ? '#ffd700' : '#fff4b8')
        : palette[Math.floor(Math.random() * palette.length)];

      fireworksState.particles.push({
        x,
        y,
        vx: Math.cos(angle) * baseSpeed,
        vy: Math.sin(angle) * baseSpeed,
        drag: isWillow ? 0.962 : 0.955,
        gravity: isWillow ? 0.085 : 0.06,
        alpha: 1,
        decay: isWillow ? (0.008 + Math.random() * 0.008) : (0.011 + Math.random() * 0.012),
        size: (2.2 + Math.random() * 2.8) * Math.min(scale, 1.3),
        color,
        twinkle: Math.random() < 0.5,
        trail: []
      });
    }

    if (isDoubleRing) {
      const innerColor = '#ffd700';
      const innerCount = Math.floor(42 * scale);
      for (let i = 0; i < innerCount; i++) {
        const angle = (Math.PI * 2 * i) / innerCount;
        const speed = (2.2 + Math.random() * 1.4) * scale;
        fireworksState.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: 0.96,
          gravity: 0.045,
          alpha: 1,
          decay: 0.014 + Math.random() * 0.008,
          size: 2.4,
          color: innerColor,
          twinkle: true,
          trail: []
        });
      }
    }

    // Heller Kernblitz
    fireworksState.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      drag: 1,
      gravity: 0,
      alpha: 0.95,
      decay: 0.08,
      size: 26 * scale,
      color: '#fff8cc',
      isFlash: true,
      trail: []
    });

    if (Math.random() < 0.55) {
      playFireworkPop();
    }
  }

  function launchFireworkRocket(forcedX) {
    const w = fireworksState.width || window.innerWidth;
    const h = fireworksState.height || window.innerHeight;
    const startX = typeof forcedX === 'number' ? forcedX : w * (0.1 + Math.random() * 0.8);
    const targetY = h * (0.12 + Math.random() * 0.42);
    const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];

    fireworksState.rockets.push({
      x: startX,
      y: h + 10,
      vx: (Math.random() - 0.5) * 2.6,
      vy: -(10.5 + Math.random() * 5.0),
      targetY,
      color: palette[0],
      scale: 0.95 + Math.random() * 0.55,
      trail: []
    });
  }

  function renderFireworksFrame() {
    if (!fireworksState.running || !fireworksCanvas) return;
    const gameScreen = document.getElementById('game-screen');
    if (gameScreen && !gameScreen.classList.contains('active')) {
      stopFireworks();
      return;
    }
    const ctx = fireworksCanvas.getContext('2d');
    if (!ctx) return;

    const { width, height, dpr } = fireworksState;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    // Raketen bewegen & zeichnen
    for (let i = fireworksState.rockets.length - 1; i >= 0; i--) {
      const r = fireworksState.rockets[i];
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 8) r.trail.shift();

      r.x += r.vx;
      r.y += r.vy;
      r.vy += 0.13;

      if (r.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(r.trail[0].x, r.trail[0].y);
        for (let t = 1; t < r.trail.length; t++) {
          ctx.lineTo(r.trail[t].x, r.trail[t].y);
        }
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.6;
        ctx.globalAlpha = 0.85;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(r.x, r.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#fff9d6';
      ctx.globalAlpha = 1;
      ctx.fill();

      if (r.y <= r.targetY || r.vy >= -1.2) {
        spawnFireworkBurst(r.x, r.y, r.scale);
        fireworksState.rockets.splice(i, 1);
      }
    }

    // Partikel bewegen & zeichnen
    for (let i = fireworksState.particles.length - 1; i >= 0; i--) {
      const p = fireworksState.particles[i];
      if (!p.isFlash) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 6) p.trail.shift();
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
      }

      p.alpha -= p.decay;
      if (p.alpha <= 0.01) {
        fireworksState.particles.splice(i, 1);
        continue;
      }

      const flicker = p.twinkle ? (0.6 + Math.random() * 0.4) : 1;
      const drawAlpha = Math.max(0, Math.min(1, p.alpha * flicker));

      if (p.isFlash) {
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        grad.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
        grad.addColorStop(0.5, 'rgba(255, 215, 0, 0.45)');
        grad.addColorStop(1, 'rgba(255, 165, 0, 0)');
        ctx.globalAlpha = drawAlpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (p.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (let t = 1; t < p.trail.length; t++) {
          ctx.lineTo(p.trail[t].x, p.trail[t].y);
        }
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, p.size * 0.72);
        ctx.lineCap = 'round';
        ctx.globalAlpha = drawAlpha * 0.72;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = drawAlpha;
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    fireworksState.rafId = requestAnimationFrame(renderFireworksFrame);
  }

  function scheduleNextFireworkSalvo() {
    if (!fireworksState.running) return;
    const delay = 360 + Math.random() * 440;
    fireworksState.launchTimer = setTimeout(() => {
      if (!fireworksState.running) return;
      launchFireworkRocket();
      if (Math.random() < 0.45) {
        setTimeout(() => {
          if (fireworksState.running) launchFireworkRocket();
        }, 120);
      }
      scheduleNextFireworkSalvo();
    }, delay);
  }

  function scheduleFireworkTimeout(fn, delay) {
    const id = setTimeout(() => {
      fireworksState.burstTimers = fireworksState.burstTimers.filter(t => t !== id);
      if (fireworksState.running) fn();
    }, delay);
    fireworksState.burstTimers.push(id);
  }

  function startSmallFireworks() {
    if (!fireworksCanvas) return;
    stopFireworks();
    resizeFireworksCanvas();
    fireworksCanvas.classList.add('active');
    fireworksState.running = true;
    fireworksState.mode = 'small';
    fireworksState.rockets = [];
    fireworksState.particles = [];

    const w = fireworksState.width || window.innerWidth;
    const h = fireworksState.height || window.innerHeight;

    // Zentrum möglichst direkt auf dem gold umrandeten Sieger-Stein
    let originX = w * 0.5;
    let originY = h * 0.45;
    const winningEl = boardViewport && boardViewport.querySelector('.domino-board.winning-tile');
    if (winningEl) {
      const r = winningEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        originX = r.left + r.width / 2;
        originY = r.top + r.height / 2;
      }
    }

    const clampX = (x) => Math.max(w * 0.14, Math.min(w * 0.86, x));
    const clampY = (y) => Math.max(h * 0.16, Math.min(h * 0.72, y));

    // Kleines, festliches Feuerwerk rund um den Sieger-Stein während der 3 Sekunden
    spawnFireworkBurst(originX, originY, 0.72);
    scheduleFireworkTimeout(() => {
      spawnFireworkBurst(clampX(originX - 110), clampY(originY - 55), 0.58);
    }, 320);
    scheduleFireworkTimeout(() => {
      spawnFireworkBurst(clampX(originX + 115), clampY(originY - 45), 0.62);
    }, 700);
    scheduleFireworkTimeout(() => {
      spawnFireworkBurst(clampX(originX + (Math.random() - 0.5) * 140), clampY(originY - 75), 0.66);
    }, 1250);
    scheduleFireworkTimeout(() => {
      spawnFireworkBurst(clampX(originX - 80), clampY(originY + 35), 0.54);
      spawnFireworkBurst(clampX(originX + 85), clampY(originY + 25), 0.54);
    }, 1850);

    fireworksState.rafId = requestAnimationFrame(renderFireworksFrame);
  }

  function startFireworks() {
    if (!fireworksCanvas) return;
    if (fireworksState.running && fireworksState.mode === 'large') return;
    if (fireworksState.running) stopFireworks();
    resizeFireworksCanvas();
    fireworksCanvas.classList.add('active');
    fireworksState.running = true;
    fireworksState.mode = 'large';
    fireworksState.rockets = [];
    fireworksState.particles = [];

    // Großes Eröffnungs-Feuerwerk sofort beim Gewinnen
    const w = fireworksState.width || window.innerWidth;
    const h = fireworksState.height || window.innerHeight;
    spawnFireworkBurst(w * 0.22, h * 0.26, 1.35);
    spawnFireworkBurst(w * 0.78, h * 0.26, 1.35);
    scheduleFireworkTimeout(() => {
      spawnFireworkBurst(w * 0.5, h * 0.18, 1.5);
    }, 180);
    scheduleFireworkTimeout(() => {
      launchFireworkRocket(w * 0.32);
      launchFireworkRocket(w * 0.68);
    }, 320);

    scheduleNextFireworkSalvo();
    fireworksState.rafId = requestAnimationFrame(renderFireworksFrame);
  }

  function stopFireworks() {
    fireworksState.running = false;
    fireworksState.mode = null;
    if (fireworksState.rafId) {
      cancelAnimationFrame(fireworksState.rafId);
      fireworksState.rafId = null;
    }
    if (fireworksState.launchTimer) {
      clearTimeout(fireworksState.launchTimer);
      fireworksState.launchTimer = null;
    }
    if (fireworksState.burstTimers.length > 0) {
      fireworksState.burstTimers.forEach((id) => clearTimeout(id));
      fireworksState.burstTimers = [];
    }
    fireworksState.rockets = [];
    fireworksState.particles = [];
    if (fireworksCanvas) {
      fireworksCanvas.classList.remove('active');
      const ctx = fireworksCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, fireworksCanvas.width, fireworksCanvas.height);
    }
  }

  function showToast(msg) {
    if (!gameToast) return;
    gameToast.textContent = msg;
    gameToast.classList.add('visible');
    clearTimeout(gameToast._timer);
    gameToast._timer = setTimeout(() => {
      gameToast.classList.remove('visible');
    }, 3000);
  }

  // ================= RENDERING =================

  function renderAll() {
    if (!currentState) return;
    const state = currentState;

    // Auswahl zurücksetzen, wenn Stein nicht mehr auf Hand oder nicht am Zug
    const selectedTile = state.myHand.find(t => t.id === selectedTileId) || null;
    if (!state.isMyTurn || !selectedTile || selectedTile.playableSides.length === 0) {
      selectedTileId = null;
    }
    const activeSelection = state.myHand.find(t => t.id === selectedTileId) || null;

    // Top-Bar Badges
    if (roundBadge) {
      const targetText = state.targetScore > 0 ? `Ziel: ${state.targetScore}` : 'Einzelrunde';
      roundBadge.textContent = `Runde ${state.roundNumber} · ${targetText}`;
    }
    if (roomBadge) {
      roomBadge.textContent = `Raum ${state.roomCode}`;
    }

    // Spieler-Leiste
    renderPlayersBar(state);

    // Status-Banner
    if (turnBanner) {
      if (state.status !== 'playing') {
        turnBanner.className = 'turn-banner banner-finished';
        turnBanner.textContent = state.status === 'match_over' ? '🏆 Match beendet!' : '🎉 Runde beendet!';
      } else if (state.isMyTurn) {
        turnBanner.className = 'turn-banner banner-my-turn';
        turnBanner.textContent = '✨ Du bist am Zug!';
      } else {
        turnBanner.className = 'turn-banner banner-wait';
        turnBanner.textContent = `⏳ ${state.currentTurnPlayerName} ist am Zug…`;
      }
    }

    if (actionLog && state.lastAction && state.lastAction.message) {
      actionLog.textContent = state.lastAction.message;
    }

    // Spielfeld-Farbe: Casino-Grün wenn ich am Zug bin, sonst Casino-Rot
    if (boardWrapper) {
      boardWrapper.classList.toggle('turn-my-board', state.status === 'playing' && !!state.isMyTurn);
    }

    // Spielfeld rendern
    const lastPlayedId = state.lastAction && state.lastAction.type === 'play' ? state.lastAction.tileId : null;
    const winningTileId =
      (state.status === 'round_over' || state.status === 'match_over') &&
      state.lastRoundResult &&
      state.lastRoundResult.winningTileId
        ? state.lastRoundResult.winningTileId
        : null;
    window.DominoRenderer.renderBoard(boardViewport, state, {
      selectedTile: activeSelection,
      lastPlayedTileId: lastPlayedId,
      winningTileId,
      onDropSide: (side) => {
        if (!activeSelection) return;
        submitPlayTile(activeSelection.id, side);
      }
    });

    // Aktions-Buttons & Hinweise
    updateActionControls(state, activeSelection);

    // Spieler-Hand rendern
    renderHand(state, activeSelection);

    // Ergebnis-Modal anzeigen / verstecken
    renderResultModal(state);
  }

  function renderPlayersBar(state) {
    if (!playersBar) return;
    playersBar.innerHTML = '';

    state.players.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'game-player-pill';
      if (p.isCurrentTurn) card.classList.add('active-turn');
      if (p.id === state.myId) card.classList.add('is-me');
      if (p.disconnected) card.classList.add('is-disconnected');

      card.innerHTML = `
        <div class="gp-top">
          <span class="gp-name">${escapeHTML(p.name)}${p.id === state.myId ? ' (Du)' : ''}</span>
          <span class="gp-score">${p.score} Pkt</span>
        </div>
        <div class="gp-meta">
          <span class="gp-tiles" title="Steine auf der Hand">🁣 ${p.tileCount}</span>
          ${p.disconnected ? '<span class="gp-offline">Offline</span>' : ''}
        </div>
      `;
      playersBar.appendChild(card);
    });
  }

  function updateActionControls(state, activeSelection) {
    if (boneyardBadge) {
      boneyardBadge.textContent = state.boneyardCount;
    }

    if (btnDraw) {
      btnDraw.disabled = !state.canDraw;
      btnDraw.classList.toggle('btn-pulse-action', !!state.canDraw);
    }

    if (btnPass) {
      btnPass.style.display = state.canPass ? 'inline-flex' : 'none';
      btnPass.disabled = !state.canPass;
      btnPass.classList.toggle('btn-pulse-action', !!state.canPass);
    }

    const showSideButtons =
      activeSelection &&
      state.isMyTurn &&
      state.board.length > 0 &&
      activeSelection.playableSides.length === 2;

    if (btnPlaceLeft) {
      btnPlaceLeft.style.display = showSideButtons ? 'inline-flex' : 'none';
      if (showSideButtons) {
        btnPlaceLeft.textContent = `← Links (${state.openEnds.left})`;
      }
    }
    if (btnPlaceRight) {
      btnPlaceRight.style.display = showSideButtons ? 'inline-flex' : 'none';
      if (showSideButtons) {
        btnPlaceRight.textContent = `Rechts (${state.openEnds.right}) →`;
      }
    }
  }

  function renderHand(state, activeSelection) {
    if (!handContainer) return;
    handContainer.innerHTML = '';

    if (!state.myHand || state.myHand.length === 0) {
      handContainer.innerHTML = '<div class="empty-hand-msg">Keine Steine mehr auf der Hand! 🎉</div>';
      return;
    }

    state.myHand.forEach((tile) => {
      const el = window.DominoRenderer.createTileElement(tile, {
        orientation: 'vertical',
        size: 'hand'
      });

      const isPlayable = state.isMyTurn && tile.playableSides && tile.playableSides.length > 0;
      const isSelected = activeSelection && activeSelection.id === tile.id;

      if (isPlayable) {
        el.classList.add('playable');
      } else if (state.isMyTurn) {
        el.classList.add('unplayable');
      }

      if (isSelected) {
        el.classList.add('selected');
      }

      el.addEventListener('click', () => {
        if (!state.isMyTurn) return;
        if (!isPlayable) {
          showToast('Dieser Stein passt aktuell nicht an die offenen Enden.');
          return;
        }

        // Brett leer oder nur 1 eindeutige Seite (oder beide Enden haben denselben Wert) -> sofort legen!
        const sameEnds = state.board.length > 0 && state.openEnds.left === state.openEnds.right;
        if (state.board.length === 0 || tile.playableSides.length === 1 || sameEnds) {
          submitPlayTile(tile.id, tile.playableSides[0]);
        } else {
          // Passt an 2 unterschiedliche Enden -> Auswahl umschalten & Drop-Zonen zeigen
          selectedTileId = selectedTileId === tile.id ? null : tile.id;
          renderAll();
        }
      });

      handContainer.appendChild(el);
    });
  }

  function renderResultModal(state) {
    if (!resultModal) return;

    if (state.status !== 'round_over' && state.status !== 'match_over') {
      resultModal.classList.remove('active', 'match-victory');
      resultTitle.classList.remove('result-title-gold-blink');
      stopFireworks();
      return;
    }

    const res = state.lastRoundResult;
    if (!res) return;

    // Sieger-Stein erst 3 Sekunden gold umrandet auf dem Brett zeigen, bevor das Ergebnis-Modal erscheint
    const resultKey = getRoundResultKey(state);
    if (res.reason === 'domino' && res.winningTileId && revealedResultKey !== resultKey) {
      resultModal.classList.remove('active', 'match-victory');
      resultTitle.classList.remove('result-title-gold-blink');
      return;
    }

    resultModal.classList.add('active');
    const isMatchVictory = !!(res.isMatchOver && !res.isTie && res.winnerName);
    resultModal.classList.toggle('match-victory', isMatchVictory);
    resultTitle.classList.toggle('result-title-gold-blink', isMatchVictory);

    if (isMatchVictory) {
      startFireworks();
    } else {
      stopFireworks();
    }

    if (res.isMatchOver) {
      if (res.isTie) {
        resultTitle.textContent = '🤝 Unentschieden!';
        resultSubtitle.textContent = 'Blockade mit gleicher Augenzahl.';
      } else {
        resultTitle.textContent = `🏆 ${res.winnerName} gewinnt das Spiel!`;
        resultSubtitle.textContent = res.reason === 'domino'
          ? `Domino in Runde ${res.roundNumber} (+${res.pointsAwarded} Punkte)`
          : `Blockade gewonnen in Runde ${res.roundNumber} (+${res.pointsAwarded} Punkte)`;
      }
    } else {
      if (res.isTie) {
        resultTitle.textContent = `🤝 Runde ${res.roundNumber}: Unentschieden`;
        resultSubtitle.textContent = 'Blockade – gleiche Restaugen, 0 Punkte vergeben.';
      } else {
        resultTitle.textContent = `🎉 ${res.winnerName} gewinnt Runde ${res.roundNumber}!`;
        resultSubtitle.textContent = res.reason === 'domino'
          ? `Alle Steine abgelegt · +${res.pointsAwarded} Punkte`
          : `Blockade (wenigste Augen) · +${res.pointsAwarded} Punkte`;
      }
    }

    resultList.innerHTML = '';
    const sorted = [...res.breakdown].sort((a, b) => b.totalScore - a.totalScore);
    sorted.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'result-row';
      if (entry.id === res.winnerId) row.classList.add('result-winner');

      const miniTilesDiv = document.createElement('div');
      miniTilesDiv.className = 'result-mini-tiles';
      if (entry.hand.length === 0) {
        miniTilesDiv.innerHTML = '<span class="domino-cleared-tag">DOMINO!</span>';
      } else {
        entry.hand.forEach((t) => {
          const mini = window.DominoRenderer.createTileElement(t, {
            orientation: 'horizontal',
            size: 'mini'
          });
          miniTilesDiv.appendChild(mini);
        });
      }

      row.innerHTML = `
        <div class="result-row-header">
          <strong>${escapeHTML(entry.name)} ${entry.id === res.winnerId ? '👑' : ''}</strong>
          <div class="result-row-scores">
            <span class="result-pips">Rest: ${entry.pips} Augen</span>
            <span class="result-total">${entry.totalScore} Pkt</span>
          </div>
        </div>
      `;
      row.appendChild(miniTilesDiv);
      resultList.appendChild(row);
    });

    // Host vs. Nicht-Host Buttons
    if (state.isHost) {
      if (waitingHostHint) waitingHostHint.style.display = 'none';
      if (btnNextRound) btnNextRound.style.display = state.status === 'round_over' ? 'inline-flex' : 'none';
      if (btnRematch) btnRematch.style.display = state.status === 'match_over' ? 'inline-flex' : 'none';
      if (btnBackToLobby) btnBackToLobby.style.display = 'inline-flex';
    } else {
      if (waitingHostHint) {
        waitingHostHint.style.display = 'block';
        waitingHostHint.textContent = state.status === 'round_over'
          ? 'Warte darauf, dass der Host die nächste Runde startet…'
          : 'Warte darauf, dass der Host ein neues Match startet…';
      }
      if (btnNextRound) btnNextRound.style.display = 'none';
      if (btnRematch) btnRematch.style.display = 'none';
      if (btnBackToLobby) btnBackToLobby.style.display = 'none';
    }
  }

  // ================= AKTIONEN =================

  function submitPlayTile(tileId, side) {
    selectedTileId = null;
    window.socketClient.playTile(tileId, side, (res) => {
      if (res && !res.success && res.message) {
        showToast(res.message);
      }
    });
  }

  if (btnDraw) {
    btnDraw.addEventListener('click', () => {
      window.socketClient.drawTile((res) => {
        if (res && !res.success && res.message) {
          showToast(res.message);
        }
      });
    });
  }

  if (btnPass) {
    btnPass.addEventListener('click', () => {
      window.socketClient.passTurn((res) => {
        if (res && !res.success && res.message) {
          showToast(res.message);
        }
      });
    });
  }

  if (btnPlaceLeft) {
    btnPlaceLeft.addEventListener('click', () => {
      if (selectedTileId) submitPlayTile(selectedTileId, 'left');
    });
  }

  if (btnPlaceRight) {
    btnPlaceRight.addEventListener('click', () => {
      if (selectedTileId) submitPlayTile(selectedTileId, 'right');
    });
  }

  if (btnNextRound) {
    btnNextRound.addEventListener('click', () => {
      window.socketClient.nextRound((res) => {
        if (res && !res.success && res.message) showToast(res.message);
      });
    });
  }

  if (btnRematch) {
    btnRematch.addEventListener('click', () => {
      window.socketClient.rematch((res) => {
        if (res && !res.success && res.message) showToast(res.message);
      });
    });
  }

  if (btnBackToLobby) {
    btnBackToLobby.addEventListener('click', () => {
      clearResultRevealTimer();
      revealedResultKey = null;
      stopFireworks();
      releaseWakeLock();
      window.socketClient.returnToLobby((res) => {
        if (res && !res.success && res.message) showToast(res.message);
      });
    });
  }

  if (btnSound) {
    btnSound.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      btnSound.textContent = soundEnabled ? '🔊' : '🔇';
      btnSound.title = soundEnabled ? 'Ton ausschalten' : 'Ton einschalten';
    });
  }

  // Vollbild (Fullscreen) Umschalter für Lobby & Spiel
  const canFullscreen = !!(
    document.documentElement.requestFullscreen ||
    document.documentElement.webkitRequestFullscreen
  );

  function isFullscreenActive() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function updateFullscreenIcons() {
    const active = isFullscreenActive();
    fullscreenButtons.forEach((btn) => {
      btn.textContent = active ? '⤢' : '⛶';
      btn.title = active ? 'Vollbild beenden' : 'Vollbild aktivieren';
    });
  }

  if (!canFullscreen) {
    fullscreenButtons.forEach((btn) => { btn.style.display = 'none'; });
  } else {
    fullscreenButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isFullscreenActive()) {
          const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
          if (exitFn) Promise.resolve(exitFn.call(document)).catch(() => {});
        } else {
          const reqFn = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
          if (reqFn) Promise.resolve(reqFn.call(document.documentElement)).catch(() => {});
        }
      });
    });

    document.addEventListener('fullscreenchange', () => {
      updateFullscreenIcons();
      if (currentState) setTimeout(renderAll, 80);
    });
    document.addEventListener('webkitfullscreenchange', () => {
      updateFullscreenIcons();
      if (currentState) setTimeout(renderAll, 80);
    });
  }

  if (btnLeaveGame) {
    btnLeaveGame.addEventListener('click', () => {
      if (confirm('Möchtest du das Spiel wirklich verlassen?')) {
        releaseWakeLock();
        window.socketClient.leaveRoom();
        window.location.href = window.location.pathname;
      }
    });
  }

  // ================= SCREEN WAKE LOCK (KEIN STANDBY IM SPIEL) =================
  const gameScreenEl = document.getElementById('game-screen');
  let wakeLockSentinel = null;
  let wakeLockWanted = false;

  function isGameScreenActive() {
    return !!(gameScreenEl && gameScreenEl.classList.contains('active'));
  }

  async function requestWakeLock() {
    if (!wakeLockWanted || !isGameScreenActive()) return;
    if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
    if (document.visibilityState !== 'visible') return;
    if (wakeLockSentinel && !wakeLockSentinel.released) return;

    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (wakeLockSentinel === sentinel) {
          wakeLockSentinel = null;
        }
      });
    } catch (_) {
      // Z. B. Energiesparmodus oder Browser verlangt zuerst Nutzerinteraktion
    }
  }

  async function releaseWakeLock() {
    wakeLockWanted = false;
    if (wakeLockSentinel) {
      const sentinel = wakeLockSentinel;
      wakeLockSentinel = null;
      try {
        await sentinel.release();
      } catch (_) {
        // Bereits freigegeben
      }
    }
  }

  function enableWakeLock() {
    wakeLockWanted = true;
    requestWakeLock();
  }

  // Nach Tab-Wechsel oder Rückkehr aus dem Hintergrund Wake Lock erneut anfordern
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (wakeLockWanted && isGameScreenActive()) {
        requestWakeLock();
      } else if (!isGameScreenActive() && wakeLockSentinel) {
        releaseWakeLock();
      }
    }
  });

  window.addEventListener('focus', () => {
    if (wakeLockWanted && isGameScreenActive()) {
      requestWakeLock();
    }
  });

  // Fallback: Falls automatischer Request vor Nutzerinteraktion blockiert wurde
  document.addEventListener('pointerdown', () => {
    if (wakeLockWanted && isGameScreenActive() && (!wakeLockSentinel || wakeLockSentinel.released)) {
      requestWakeLock();
    }
  }, { passive: true });

  window.addEventListener('pagehide', () => {
    releaseWakeLock();
  });

  // Automatisch aktivieren/freigeben, sobald der Spielbildschirm ein- oder ausgeblendet wird
  if (gameScreenEl && typeof MutationObserver !== 'undefined') {
    const screenObserver = new MutationObserver(() => {
      if (isGameScreenActive()) {
        enableWakeLock();
      } else {
        releaseWakeLock();
      }
    });
    screenObserver.observe(gameScreenEl, { attributes: true, attributeFilter: ['class'] });
  }

  // Bei Fenstergrößen-Änderung oder Drehung Spielfeld & Feuerwerk neu skalieren
  window.addEventListener('resize', () => {
    if (fireworksState.running) resizeFireworksCanvas();
    if (currentState) renderAll();
  });
  window.addEventListener('orientationchange', () => {
    setTimeout(() => {
      if (fireworksState.running) resizeFireworksCanvas();
      if (currentState) renderAll();
    }, 120);
  });

  // ================= SOCKET LISTENERS =================

  window.socketClient.onGameState((gameState) => {
    const prevKey = lastActionKey;
    currentState = gameState;

    const actionKey = gameState.lastAction
      ? `${gameState.roundNumber}-${gameState.board.length}-${gameState.boneyardCount}-${gameState.lastAction.type}-${gameState.lastAction.message}`
      : '';
    const isNewAction = !!(actionKey && actionKey !== prevKey);
    if (isNewAction) {
      lastActionKey = actionKey;
    }

    let shouldStartSmallFireworks = false;

    if (gameState.status === 'round_over' || gameState.status === 'match_over') {
      const res = gameState.lastRoundResult;
      const resultKey = getRoundResultKey(gameState);

      if (res && res.reason === 'domino' && res.winningTileId) {
        if (revealedResultKey !== resultKey && pendingRevealKey !== resultKey) {
          clearResultRevealTimer();
          pendingRevealKey = resultKey;
          shouldStartSmallFireworks = true;
          playTileSound();
          resultRevealTimer = setTimeout(() => {
            resultRevealTimer = null;
            pendingRevealKey = null;
            revealedResultKey = resultKey;
            if (currentState && (currentState.status === 'round_over' || currentState.status === 'match_over')) {
              playRoundOverSound(currentState.lastRoundResult);
              renderResultModal(currentState);
            }
          }, WINNING_TILE_DELAY_MS);
        }
      } else {
        clearResultRevealTimer();
        revealedResultKey = resultKey;
        if (isNewAction && gameState.lastAction && gameState.lastAction.type === 'round_over') {
          playRoundOverSound(res);
        }
      }
    } else {
      clearResultRevealTimer();
      revealedResultKey = null;
      if (isNewAction && gameState.lastAction) {
        if (gameState.lastAction.type === 'play') playTileSound();
        else if (gameState.lastAction.type === 'draw') playDrawSound();
      }
    }

    if (typeof window.showAppScreen === 'function') {
      window.showAppScreen('game');
    }
    enableWakeLock();
    renderAll();

    if (shouldStartSmallFireworks) {
      requestAnimationFrame(() => startSmallFireworks());
    }
  });

  window.socketClient.onGameError((err) => {
    if (err && err.message) showToast(err.message);
  });

  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Öffentliche Schnittstelle für lobbyConfig.js
  window.dominoApp = {
    onGameStarted: () => {
      clearResultRevealTimer();
      revealedResultKey = null;
      stopFireworks();
      selectedTileId = null;
      enableWakeLock();
      window.socketClient.requestGameState();
    }
  };
});
