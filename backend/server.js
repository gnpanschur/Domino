const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const LobbyManager = require('./lobby/LobbyManager');
const DominoGame = require('./game/DominoGame');
const DOMINO_EVENTS = require('../shared/constants/dominoEvents');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

// Statische Dateien aus frontend/ und shared/
const frontendPath = path.join(__dirname, '../frontend');
app.use(express.static(frontendPath));

const sharedPath = path.join(__dirname, '../shared');
app.use('/shared', express.static(sharedPath));

// SPA Fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// Aktive Domino-Spielinstanzen pro Raumcode
const activeGames = new Map(); // roomCode -> DominoGame

// Sendet jedem Spieler im Raum seinen personalisierten Spielzustand
function broadcastGameState(roomCode) {
  const game = activeGames.get(roomCode);
  if (!game) return;

  game.players.forEach(player => {
    if (!player.disconnected) {
      io.to(player.id).emit(DOMINO_EVENTS.GAME_STATE, game.getStateForPlayer(player.id));
    }
  });
}

// Initialisierung des Lobby-Managers (2-4 Spieler für Domino)
const lobbyManager = new LobbyManager(io, {
  gameId: 'domino_multiplayer',
  gameTitle: 'Domino Multiplayer',
  minPlayers: 2,
  maxPlayers: 4
});

// Spielstart aus der Lobby
lobbyManager.onGameStart((room, hostSocketId) => {
  console.log(`[Domino] Starting game in room ${room.code} (Host: ${hostSocketId}, Target: ${room.settings.targetScore})`);
  const game = new DominoGame(room.code, room.players, room.settings);
  activeGames.set(room.code, game);
  broadcastGameState(room.code);
});

// Reconnect während laufender Partie
lobbyManager.onPlayerReconnect((room, oldSocketId, newSocketId) => {
  const game = activeGames.get(room.code);
  if (game) {
    game.handleReconnect(oldSocketId, newSocketId);
    game.syncHosts(room.players);
    broadcastGameState(room.code);
  }
});

// Disconnect / Leave während laufender Partie
lobbyManager.onPlayerDisconnect((room, socketId) => {
  const game = activeGames.get(room.code);
  if (game) {
    game.handleDisconnect(socketId);
    game.syncHosts(room.players);
    broadcastGameState(room.code);
  }
});

// Raum-Bereinigung nach Timeout
lobbyManager.onRoomDeleted((roomCode) => {
  activeGames.delete(roomCode);
});

// Socket.IO Verbindungs-Handling
io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);
  lobbyManager.attachSocketListeners(socket);

  // Zustand anfordern (z. B. direkt nach Screen-Wechsel oder Reconnect)
  socket.on(DOMINO_EVENTS.REQUEST_STATE, () => {
    const room = lobbyManager.getRoomBySocketId(socket.id);
    if (!room) return;
    const game = activeGames.get(room.code);
    if (game) {
      socket.emit(DOMINO_EVENTS.GAME_STATE, game.getStateForPlayer(socket.id));
    }
  });

  // Domino-Stein legen
  socket.on(DOMINO_EVENTS.PLAY_TILE, ({ tileId, side } = {}, callback) => {
    const room = lobbyManager.getRoomBySocketId(socket.id);
    if (!room) return callback && callback({ success: false, message: 'Raum nicht gefunden.' });
    const game = activeGames.get(room.code);
    if (!game) return callback && callback({ success: false, message: 'Kein aktives Spiel.' });

    const res = game.playTile(socket.id, tileId, side);
    if (res.success) {
      broadcastGameState(room.code);
    } else {
      socket.emit(DOMINO_EVENTS.GAME_ERROR, { message: res.message });
    }
    if (typeof callback === 'function') callback(res);
  });

  // Stein vom Talon ziehen
  socket.on(DOMINO_EVENTS.DRAW_TILE, (callback) => {
    const room = lobbyManager.getRoomBySocketId(socket.id);
    if (!room) return callback && callback({ success: false, message: 'Raum nicht gefunden.' });
    const game = activeGames.get(room.code);
    if (!game) return callback && callback({ success: false, message: 'Kein aktives Spiel.' });

    const res = game.drawTile(socket.id);
    if (res.success) {
      broadcastGameState(room.code);
    } else {
      socket.emit(DOMINO_EVENTS.GAME_ERROR, { message: res.message });
    }
    if (typeof callback === 'function') callback(res);
  });

  // Zug passen (nur wenn Talon leer)
  socket.on(DOMINO_EVENTS.PASS_TURN, (callback) => {
    const room = lobbyManager.getRoomBySocketId(socket.id);
    if (!room) return callback && callback({ success: false, message: 'Raum nicht gefunden.' });
    const game = activeGames.get(room.code);
    if (!game) return callback && callback({ success: false, message: 'Kein aktives Spiel.' });

    const res = game.passTurn(socket.id);
    if (res.success) {
      broadcastGameState(room.code);
    } else {
      socket.emit(DOMINO_EVENTS.GAME_ERROR, { message: res.message });
    }
    if (typeof callback === 'function') callback(res);
  });

  // Nächste Runde starten (nur Host)
  socket.on(DOMINO_EVENTS.NEXT_ROUND, (callback) => {
    const room = lobbyManager.getRoomBySocketId(socket.id);
    if (!room) return callback && callback({ success: false, message: 'Raum nicht gefunden.' });
    const game = activeGames.get(room.code);
    if (!game) return callback && callback({ success: false, message: 'Kein aktives Spiel.' });

    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.isHost) {
      return callback && callback({ success: false, message: 'Nur der Host kann die nächste Runde starten.' });
    }
    if (game.status !== 'round_over') {
      return callback && callback({ success: false, message: 'Runde ist noch nicht beendet.' });
    }

    game.startNewRound();
    broadcastGameState(room.code);
    if (typeof callback === 'function') callback({ success: true });
  });

  // Neues Match starten (nur Host)
  socket.on(DOMINO_EVENTS.REMATCH, (callback) => {
    const room = lobbyManager.getRoomBySocketId(socket.id);
    if (!room) return callback && callback({ success: false, message: 'Raum nicht gefunden.' });
    const game = activeGames.get(room.code);
    if (!game) return callback && callback({ success: false, message: 'Kein aktives Spiel.' });

    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.isHost) {
      return callback && callback({ success: false, message: 'Nur der Host kann ein neues Match starten.' });
    }

    game.startRematch();
    broadcastGameState(room.code);
    if (typeof callback === 'function') callback({ success: true });
  });

  // Zurück zur Lobby (nur Host)
  socket.on(DOMINO_EVENTS.RETURN_TO_LOBBY, (callback) => {
    const room = lobbyManager.getRoomBySocketId(socket.id);
    if (!room) return callback && callback({ success: false, message: 'Raum nicht gefunden.' });

    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.isHost) {
      return callback && callback({ success: false, message: 'Nur der Host kann zur Lobby zurückkehren.' });
    }

    activeGames.delete(room.code);
    lobbyManager.resetRoomToLobby(room.code);
    if (typeof callback === 'function') callback({ success: true });
  });
});

server.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`Domino Multiplayer Server aktiv auf Port ${PORT}`);
  console.log(`Lokal erreichbar unter: http://localhost:${PORT}`);
  console.log(`====================================================`);
});
