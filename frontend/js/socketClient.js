/**
 * SocketClient - Network Interface Wrapper für Lobby & Domino Socket.IO Events
 */
class SocketClient {
  constructor() {
    const socketUrl = window.location.origin;
    this.currentRoomCode = null;
    this.currentPlayerName = null;

    this.socket = io(socketUrl, {
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000
    });

    this.onLobbyStateCallback = null;
    this.onGameStartedCallback = null;
    this.onGameStateCallback = null;
    this.onGameErrorCallback = null;

    this.initListeners();
  }

  initListeners() {
    const lobbyEvents = window.LOBBY_EVENTS || {
      LOBBY_STATE: 'lobby_state',
      GAME_STARTED: 'game_started'
    };

    const dominoEvents = window.DOMINO_EVENTS || {
      GAME_STATE: 'domino_game_state',
      GAME_ERROR: 'domino_game_error',
      REQUEST_STATE: 'domino_request_state'
    };

    this.socket.on('connect', () => {
      console.log('[Socket] Connected:', this.socket.id);
      if (this.currentRoomCode && this.currentPlayerName) {
        this.joinRoom(this.currentRoomCode, this.currentPlayerName, (res) => {
          if (res && res.success && res.state && res.state.status === 'playing') {
            this.requestGameState();
          }
        });
      }
    });

    this.socket.on(lobbyEvents.LOBBY_STATE, (state) => {
      if (typeof this.onLobbyStateCallback === 'function') {
        this.onLobbyStateCallback(state);
      }
    });

    this.socket.on(lobbyEvents.GAME_STARTED, (payload) => {
      if (typeof this.onGameStartedCallback === 'function') {
        this.onGameStartedCallback(payload);
      }
    });

    this.socket.on(dominoEvents.GAME_STATE, (gameState) => {
      if (typeof this.onGameStateCallback === 'function') {
        this.onGameStateCallback(gameState);
      }
    });

    this.socket.on(dominoEvents.GAME_ERROR, (err) => {
      if (typeof this.onGameErrorCallback === 'function') {
        this.onGameErrorCallback(err);
      }
    });

    this.socket.on('disconnect', () => {
      console.warn('[Socket] Disconnected from server');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.currentRoomCode && this.currentPlayerName) {
        if (!this.socket.connected) {
          this.socket.connect();
        } else {
          this.requestGameState();
        }
      }
    });
  }

  // ---- Lobby Callbacks & Actions ----

  onLobbyState(callback) {
    this.onLobbyStateCallback = callback;
  }

  onGameStarted(callback) {
    this.onGameStartedCallback = callback;
  }

  onGameState(callback) {
    this.onGameStateCallback = callback;
  }

  onGameError(callback) {
    this.onGameErrorCallback = callback;
  }

  createRoom(playerName, roomConfig, callback) {
    this.currentPlayerName = playerName;
    const events = window.LOBBY_EVENTS || { CREATE_ROOM: 'create_room' };
    this.socket.emit(events.CREATE_ROOM, { playerName, roomConfig }, (res) => {
      if (res && res.success) {
        this.currentRoomCode = res.roomCode;
      }
      if (typeof callback === 'function') callback(res);
    });
  }

  joinRoom(roomCode, playerName, callback) {
    this.currentRoomCode = roomCode;
    this.currentPlayerName = playerName;
    const events = window.LOBBY_EVENTS || { JOIN_ROOM: 'join_room' };
    this.socket.emit(events.JOIN_ROOM, { roomCode, playerName }, (res) => {
      if (typeof callback === 'function') callback(res);
    });
  }

  toggleReady() {
    const events = window.LOBBY_EVENTS || { TOGGLE_READY: 'toggle_ready' };
    this.socket.emit(events.TOGGLE_READY);
  }

  updateRoomSettings(settings, callback) {
    const events = window.LOBBY_EVENTS || { UPDATE_ROOM_SETTINGS: 'update_room_settings' };
    this.socket.emit(events.UPDATE_ROOM_SETTINGS, settings, (res) => {
      if (typeof callback === 'function') callback(res);
    });
  }

  startGame(callback) {
    const events = window.LOBBY_EVENTS || { START_GAME: 'start_game' };
    this.socket.emit(events.START_GAME, callback);
  }

  leaveRoom() {
    const events = window.LOBBY_EVENTS || { LEAVE_ROOM: 'leave_room' };
    this.socket.emit(events.LEAVE_ROOM);
    this.currentRoomCode = null;
  }

  // ---- Domino Actions ----

  requestGameState() {
    const events = window.DOMINO_EVENTS || { REQUEST_STATE: 'domino_request_state' };
    this.socket.emit(events.REQUEST_STATE);
  }

  playTile(tileId, side, callback) {
    const events = window.DOMINO_EVENTS || { PLAY_TILE: 'domino_play_tile' };
    this.socket.emit(events.PLAY_TILE, { tileId, side }, (res) => {
      if (typeof callback === 'function') callback(res);
    });
  }

  drawTile(callback) {
    const events = window.DOMINO_EVENTS || { DRAW_TILE: 'domino_draw_tile' };
    this.socket.emit(events.DRAW_TILE, (res) => {
      if (typeof callback === 'function') callback(res);
    });
  }

  passTurn(callback) {
    const events = window.DOMINO_EVENTS || { PASS_TURN: 'domino_pass_turn' };
    this.socket.emit(events.PASS_TURN, (res) => {
      if (typeof callback === 'function') callback(res);
    });
  }

  nextRound(callback) {
    const events = window.DOMINO_EVENTS || { NEXT_ROUND: 'domino_next_round' };
    this.socket.emit(events.NEXT_ROUND, (res) => {
      if (typeof callback === 'function') callback(res);
    });
  }

  rematch(callback) {
    const events = window.DOMINO_EVENTS || { REMATCH: 'domino_rematch' };
    this.socket.emit(events.REMATCH, (res) => {
      if (typeof callback === 'function') callback(res);
    });
  }

  returnToLobby(callback) {
    const events = window.DOMINO_EVENTS || { RETURN_TO_LOBBY: 'domino_return_to_lobby' };
    this.socket.emit(events.RETURN_TO_LOBBY, (res) => {
      if (typeof callback === 'function') callback(res);
    });
  }

  get socketId() {
    return this.socket ? this.socket.id : null;
  }
}

window.socketClient = new SocketClient();
