# Technical API Reference - Lobby-Basis

Dieses Dokument beschreibt die serverseitige und clientseitige JavaScript-API der zentralen Multiplayer-Lobby-Basis.

---

## 1. Serverseitige API (`LobbyManager.js` & `LobbyRoom.js`)

### `LobbyManager`

#### `new LobbyManager(io, globalConfig)`
Erstellt eine neue Instanz des Lobby-Managers.
- **Parameters:**
  - `io` (`SocketIO.Server`): Instanz des Socket.IO Servers.
  - `globalConfig` (`Object`): Globale Einstellungen (min/max Spieler, Timeouts, etc.).

#### `lobbyManager.createRoom(socketId, playerName, roomConfig)`
Erstellt einen neuen Lobby-Raum.
- **Returns:** `{ success: boolean, roomCode?: string, state?: Object, message?: string }`

#### `lobbyManager.joinRoom(socketId, roomCode, playerName)`
Tritt einem existierenden Raum bei.
- **Returns:** `{ success: boolean, roomCode?: string, state?: Object, message?: string }`

#### `lobbyManager.toggleReady(socketId)`
Umschaltet den Ready-Status eines Nicht-Host-Spielers.

#### `lobbyManager.startGame(socketId)`
Prüft Bedingungen (Min-Spieler, Ready-Status) und startet das Spiel.

#### `lobbyManager.onGameStart(handler)`
Registriert eine Callback-Funktion `(room, hostSocketId) => void`, die beim Spielstart gefeuert wird.

---

### `LobbyRoom`

#### `room.getClientState()`
Gibt den sicheren JSON-Zustand des Raums für das Frontend zurück:
```json
{
  "code": "K9X2",
  "status": "lobby",
  "players": [
    { "id": "soc_123", "name": "Alex", "isHost": true, "isReady": true }
  ],
  "hostId": "soc_123",
  "minPlayers": 2,
  "maxPlayers": 8,
  "canStart": true,
  "startReason": null,
  "config": { ... }
}
```

---

## 2. Clientseitige API (`socketClient.js`)

### `SocketClient`

#### `window.socketClient.createRoom(playerName, roomConfig, callback)`
Sendet den Wunsch zur Raum-Erstellung an den Server.

#### `window.socketClient.joinRoom(roomCode, playerName, callback)`
Tritt einem Raum über dessen 4-stelligen Raumcode bei.

#### `window.socketClient.toggleReady()`
Sendet das Ready-Toggle an den Server.

#### `window.socketClient.startGame(callback)`
Löst den Spielstart aus (nur für den Host wirksam).

#### `window.socketClient.onLobbyState(callback)`
Abonniert Zustandsänderungen der Lobby.

#### `window.socketClient.onGameStarted(callback)`
Abonniert das `game_started` Event.
