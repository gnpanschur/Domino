# Integrationsanleitung - Neues Multiplayer-Spiel anbinden

Diese Schritt-für-Schritt-Anleitung erklärt, wie du diese zentrale Lobby-Basis in ein neues Multiplayer-Web-Projekt einbindest.

---

## Schritt 1: Ordnerstruktur vorbereiten
Kopiere den Ordner `Lobby-Basis` oder binde die Server- und Client-Komponenten in dein neues Projekt ein:
- Backend: Binde `backend/lobby/LobbyManager.js` in deinen Node.js/Express-Server ein.
- Frontend: Binde `frontend/styles/style.css`, `frontend/js/socketClient.js` und `frontend/js/lobbyApp.js` in dein Frontend ein.

---

## Schritt 2: Server-Initialisierung
Verbinde den `LobbyManager` mit deiner Socket.IO Instanz:

```javascript
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const LobbyManager = require('./backend/lobby/LobbyManager');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Initialisiere Lobby-Manager
const lobbyManager = new LobbyManager(io, {
  gameTitle: 'Mein Super Spiel',
  minPlayers: 2,
  maxPlayers: 4
});

// Event abfangen, wenn das Spiel gestartet wird
lobbyManager.onGameStart((room, hostSocketId) => {
  console.log(`Starte Spiel-Instanz für Raum ${room.code}`);
  // Starte hier deine eigene Spiellogik!
});

io.on('connection', (socket) => {
  lobbyManager.attachSocketListeners(socket);
  // Deine eigenen Socket-Events für das Spiel anhängen...
});
```

---

## Schritt 3: Frontend-Konfiguration anpassen
Passe die Datei `frontend/js/lobbyConfig.js` für dein neues Spiel an:

```javascript
const GAME_LOBBY_CONFIG = {
  gameTitle: 'MEIN NEUES SPIEL',
  logoLetters: [
    { text: 'S', color: 'red' },
    { text: 'P', color: 'yellow' },
    { text: 'I', color: 'green' },
    { text: 'E', color: 'blue' },
    { text: 'L', color: 'red' }
  ],
  minPlayers: 2,
  maxPlayers: 4,

  onGameStart: function(roomState) {
    // Wechsel zum Spiel-Screen oder initialisiere das Spiel-Canvas
    console.log('Starte Frontend-Engine mit Spielern:', roomState.players);
  }
};
```

---

## Schritt 4: UI einbinden
Übernehme den HTML-Aufbau aus `frontend/index.html` (Screen `#login-screen` & `#lobby-screen`) oder füge die Komponenten in deine SPA ein.

---

## Schritt 5: Testen
1. Starte den Server (`node server.js`).
2. Öffne 2 Browser-Fenster unter `http://localhost:3000`.
3. Erstelle in Fenster 1 einen Raum.
4. Tritt in Fenster 2 mit dem 4-stelligen Code bei.
5. Klicke in Fenster 2 auf "Ready schalten".
6. Klicke in Fenster 1 auf "Spiel Starten 🚀".
