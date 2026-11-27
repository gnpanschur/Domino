/**
 * Lobby App UI Controller (erweitert um Domino Match-Einstellungen)
 */
document.addEventListener('DOMContentLoaded', () => {
  const config = window.GAME_LOBBY_CONFIG || {
    storageKeyName: 'domino_player_name',
    minPlayers: 2,
    maxPlayers: 4
  };

  // UI Screens
  const loginScreen = document.getElementById('login-screen');
  const lobbyScreen = document.getElementById('lobby-screen');
  const gameScreen = document.getElementById('game-screen');

  // Input Elements
  const playerNameInput = document.getElementById('player-name-input');
  const roomCodeInput = document.getElementById('room-code-input');
  const loginError = document.getElementById('login-error');

  // Buttons
  const btnCreateRoom = document.getElementById('btn-create-room');
  const btnJoinRoom = document.getElementById('btn-join-room');
  const btnToggleReady = document.getElementById('btn-toggle-ready');
  const btnStartGame = document.getElementById('btn-start-game');
  const btnLeaveLobby = document.getElementById('btn-leave-lobby');
  const btnCopyCode = document.getElementById('btn-copy-code');
  const btnShareWhatsapp = document.getElementById('btn-share-whatsapp');

  // Displays
  const displayRoomCode = document.getElementById('display-room-code');
  const playerCountDisplay = document.getElementById('player-count');
  const maxPlayersDisplay = document.getElementById('max-players-count');
  const playersList = document.getElementById('players-list');
  const targetScoreButtons = document.querySelectorAll('.score-option-btn');
  const settingsHint = document.getElementById('lobby-settings-hint');

  if (maxPlayersDisplay) {
    maxPlayersDisplay.textContent = config.maxPlayers;
  }

  // Gespeicherten Spielernamen laden
  const savedName = localStorage.getItem(config.storageKeyName);
  if (savedName && playerNameInput) {
    playerNameInput.value = savedName;
  }

  // URL-Parameter prüfen (?room=CODE oder ?code=CODE)
  const urlParams = new URLSearchParams(window.location.search);
  const roomParam = urlParams.get('room') || urlParams.get('code');
  if (roomParam && roomCodeInput) {
    const code = roomParam.trim().toUpperCase();
    roomCodeInput.value = code;

    if (btnCreateRoom) btnCreateRoom.style.display = 'none';
    const divider = document.querySelector('.divider');
    if (divider) divider.style.display = 'none';

    roomCodeInput.readOnly = true;
    roomCodeInput.style.backgroundColor = 'rgba(255, 255, 255, 0.85)';
    roomCodeInput.style.cursor = 'not-allowed';

    if (btnJoinRoom) {
      btnJoinRoom.textContent = `Raum ${code} Beitreten 🚀`;
      btnJoinRoom.classList.add('btn-glow');
    }

    if (savedName) {
      setTimeout(() => {
        if (roomCodeInput.value.trim().length === 4 && playerNameInput.value.trim()) {
          btnJoinRoom.click();
        }
      }, 300);
    } else {
      setTimeout(() => playerNameInput.focus(), 300);
    }
  }

  if (roomCodeInput) {
    roomCodeInput.addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase();
    });
  }

  function showScreen(screenName) {
    loginScreen.classList.remove('active');
    lobbyScreen.classList.remove('active');
    gameScreen.classList.remove('active');

    if (screenName === 'login') loginScreen.classList.add('active');
    if (screenName === 'lobby') lobbyScreen.classList.add('active');
    if (screenName === 'game') gameScreen.classList.add('active');
  }

  window.showAppScreen = showScreen;

  function showError(msg) {
    if (!loginError) return;
    loginError.textContent = msg;
    setTimeout(() => {
      if (loginError.textContent === msg) loginError.textContent = '';
    }, 4000);
  }

  // ================= EVENT LISTENERS =================

  if (btnCreateRoom) {
    btnCreateRoom.addEventListener('click', () => {
      const name = playerNameInput.value.trim();
      if (!name) return showError('Bitte gib einen Spielernamen ein!');

      localStorage.setItem(config.storageKeyName, name);
      window.socketClient.createRoom(name, {}, (res) => {
        if (res.success) {
          showScreen('lobby');
        } else {
          showError(res.message || 'Raum konnte nicht erstellt werden');
        }
      });
    });
  }

  if (btnJoinRoom) {
    btnJoinRoom.addEventListener('click', () => {
      const name = playerNameInput.value.trim();
      const code = roomCodeInput.value.trim().toUpperCase();
      if (!name) return showError('Bitte gib einen Spielernamen ein!');
      if (!code || code.length !== 4) return showError('Gültigen 4-stelligen Raumcode eingeben!');

      localStorage.setItem(config.storageKeyName, name);
      window.socketClient.joinRoom(code, name, (res) => {
        if (res.success) {
          if (res.state && res.state.status === 'playing') {
            showScreen('game');
            window.socketClient.requestGameState();
          } else {
            showScreen('lobby');
          }
        } else {
          showError(res.message || 'Beitritt fehlgeschlagen');
        }
      });
    });
  }

  if (playerNameInput) {
    playerNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if (roomParam || roomCodeInput.value.trim()) {
          btnJoinRoom.click();
        } else {
          btnCreateRoom.click();
        }
      }
    });
  }

  if (roomCodeInput) {
    roomCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') btnJoinRoom.click();
    });
  }

  if (btnToggleReady) {
    btnToggleReady.addEventListener('click', () => {
      window.socketClient.toggleReady();
    });
  }

  if (btnStartGame) {
    btnStartGame.addEventListener('click', () => {
      window.socketClient.startGame((res) => {
        if (res && !res.success) {
          showError(res.message);
        }
      });
    });
  }

  if (btnLeaveLobby) {
    btnLeaveLobby.addEventListener('click', () => {
      window.socketClient.leaveRoom();
      window.location.href = window.location.pathname;
    });
  }

  if (btnCopyCode) {
    btnCopyCode.addEventListener('click', () => {
      const code = displayRoomCode.textContent;
      if (!code || code === '----') return;
      navigator.clipboard.writeText(code).then(() => {
        const orig = btnCopyCode.textContent;
        btnCopyCode.textContent = '✓';
        setTimeout(() => { btnCopyCode.textContent = orig; }, 1400);
      });
    });
  }

  if (btnShareWhatsapp) {
    btnShareWhatsapp.addEventListener('click', () => {
      const code = displayRoomCode ? displayRoomCode.textContent : '';
      if (!code || code === '----') return;
      const joinUrl = `${window.location.origin}${window.location.pathname}?room=${code}`;
      const shareText = `Komm in meine Domino-Runde! 🎲\n${joinUrl}`;
      const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
      window.open(whatsappUrl, '_blank');
    });
  }

  // Match-Zielpunktzahl Auswahl (nur Host)
  targetScoreButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const targetScore = Number(btn.dataset.score);
      window.socketClient.updateRoomSettings({ targetScore }, (res) => {
        if (res && !res.success) {
          console.warn('[Lobby] Settings update failed:', res.message);
        }
      });
    });
  });

  // ================= SOCKET EVENT HANDLER =================

  window.socketClient.onLobbyState((state) => {
    if (state.status === 'lobby') {
      showScreen('lobby');
      updateLobbyUI(state);
    } else if (state.status === 'playing') {
      showScreen('game');
    }
  });

  window.socketClient.onGameStarted((payload) => {
    showScreen('game');
    if (typeof config.onGameStart === 'function') {
      config.onGameStart(payload.state);
    }
  });

  function updateLobbyUI(state) {
    if (displayRoomCode) displayRoomCode.textContent = state.code;
    if (playerCountDisplay) playerCountDisplay.textContent = state.players.length;
    if (maxPlayersDisplay && state.maxPlayers) maxPlayersDisplay.textContent = state.maxPlayers;

    if (!playersList) return;
    playersList.innerHTML = '';
    const myId = window.socketClient.socketId;
    let isHost = false;

    state.players.forEach(p => {
      if (p.id === myId && p.isHost) isHost = true;

      const li = document.createElement('li');
      li.className = 'player-card';

      let statusBadge;
      if (p.isHost) {
        statusBadge = `<span class="badge badge-host">HOST</span>`;
      } else {
        statusBadge = p.isReady
          ? `<span class="badge badge-ready">BEREIT</span>`
          : `<span class="badge badge-waiting">WARTET</span>`;
      }

      li.innerHTML = `
        <div class="player-info">
          <div class="avatar-circle">${escapeHTML(p.name.charAt(0).toUpperCase())}</div>
          <strong>${escapeHTML(p.name)}</strong>
        </div>
        <div>${statusBadge}</div>
      `;
      playersList.appendChild(li);
    });

    // Match-Einstellungen synchronisieren
    const currentTarget = state.settings ? Number(state.settings.targetScore) : 100;
    targetScoreButtons.forEach((btn) => {
      const val = Number(btn.dataset.score);
      btn.classList.toggle('active', val === currentTarget);
      btn.disabled = !isHost;
    });
    if (settingsHint) {
      settingsHint.textContent = isHost
        ? 'Du kannst den Spielmodus als Host festlegen.'
        : 'Nur der Host kann den Spielmodus ändern.';
    }

    const me = state.players.find(p => p.id === myId);

    if (isHost) {
      if (btnStartGame) {
        btnStartGame.style.display = 'inline-flex';
        btnStartGame.disabled = !state.canStart;
        btnStartGame.style.opacity = state.canStart ? '1' : '0.55';
        btnStartGame.title = state.canStart ? 'Spiel starten' : (state.startReason || '');
      }
      if (btnToggleReady) btnToggleReady.style.display = 'none';
    } else {
      if (btnStartGame) btnStartGame.style.display = 'none';
      if (btnToggleReady) {
        btnToggleReady.style.display = 'inline-flex';
        if (me) {
          btnToggleReady.textContent = me.isReady ? 'Bereit ✓ (Ändern)' : 'Ready schalten';
          btnToggleReady.className = me.isReady ? 'btn btn-success' : 'btn btn-secondary';
        }
      }
    }
  }

  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  showScreen('login');
});
