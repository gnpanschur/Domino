# Socket.IO Event Dokumentation - Lobby-Basis

Alle Events sind in `shared/constants/lobbyEvents.js` zentral definiert.

---

## 1. Client -> Server Events

### `create_room`
Wird gesendet, wenn ein Spieler einen neuen Raum erstellt.
- **Payload:**
  ```javascript
  {
    playerName: "Alex",
    roomConfig: { minPlayers: 2, maxPlayers: 8 } // optional
  }
  ```
- **Ack-Callback Payload:**
  ```javascript
  {
    success: true,
    roomCode: "K9X2",
    state: { /* LobbyState */ }
  }
  ```

---

### `join_room`
Wird gesendet, wenn ein Spieler einem Raum über den Code beitritt.
- **Payload:**
  ```javascript
  {
    roomCode: "K9X2",
    playerName: "Sarah"
  }
  ```

---

### `toggle_ready`
Sendet die Änderung des Bereit-Status des aktuellen Spielers.
- **Payload:** keine

---

### `start_game`
Löst den Start des Spiels aus (nur für den Host).
- **Payload:** keine
- **Ack-Callback Payload:**
  ```javascript
  {
    success: true // oder { success: false, message: "Nicht alle Spieler sind bereit" }
  }
  ```

---

### `leave_room`
Informiert den Server, dass der Spieler die Lobby bewusst verlässt.

---

## 2. Server -> Client Events

### `lobby_state`
Wird per Broadcast an alle Sockets im Raum geschickt, sobald sich die Spielerliste, der Host oder der Ready-Status ändert.
- **Payload:** `LobbyState` Object

---

### `game_started`
Wird per Broadcast an alle Sockets im Raum geschickt, wenn der Host das Spiel startet.
- **Payload:**
  ```javascript
  {
    roomCode: "K9X2",
    state: { /* LobbyState */ }
  }
  ```
