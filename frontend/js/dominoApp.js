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

  // Toast für Fehlermeldungen
  const gameToast = document.getElementById('game-toast');

  let currentState = null;
  let selectedTileId = null;
  let soundEnabled = true;
  let audioCtx = null;
  let lastActionKey = '';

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
    window.DominoRenderer.renderBoard(boardViewport, state, {
      selectedTile: activeSelection,
      lastPlayedTileId: lastPlayedId,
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
      resultModal.classList.remove('active');
      return;
    }

    const res = state.lastRoundResult;
    if (!res) return;

    resultModal.classList.add('active');

    if (res.isMatchOver) {
      if (res.isTie) {
        resultTitle.textContent = '🤝 Unentschieden!';
        resultSubtitle.textContent = 'Blockade mit gleicher Augenzahl.';
      } else {
        resultTitle.textContent = `🏆 ${res.winnerName} gewinnt das Match!`;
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
        window.socketClient.leaveRoom();
        window.location.href = window.location.pathname;
      }
    });
  }

  // Bei Fenstergrößen-Änderung Spielfeld neu skalieren
  window.addEventListener('resize', () => {
    if (currentState) renderAll();
  });

  // ================= SOCKET LISTENERS =================

  window.socketClient.onGameState((gameState) => {
    const prevKey = lastActionKey;
    currentState = gameState;

    const actionKey = gameState.lastAction
      ? `${gameState.roundNumber}-${gameState.board.length}-${gameState.boneyardCount}-${gameState.lastAction.type}-${gameState.lastAction.message}`
      : '';

    if (actionKey && actionKey !== prevKey) {
      lastActionKey = actionKey;
      if (gameState.lastAction.type === 'play') playTileSound();
      else if (gameState.lastAction.type === 'draw') playDrawSound();
      else if (gameState.lastAction.type === 'round_over') playWinSound();
    }

    if (typeof window.showAppScreen === 'function') {
      window.showAppScreen('game');
    }
    renderAll();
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
      selectedTileId = null;
      window.socketClient.requestGameState();
    }
  };
});
