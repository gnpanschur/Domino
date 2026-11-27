/**
 * @typedef {Object} Player
 * @property {string} id - Eindeutige Socket.IO ID des Spielers
 * @property {string} name - Anzeigename des Spielers (bereinigt)
 * @property {boolean} isHost - Zeigt an, ob dieser Spieler der Raum-Host ist
 * @property {boolean} isReady - Ready-Status des Spielers
 * @property {number} joinedAt - Timestamp des Beitritts
 */

/**
 * @typedef {Object} RoomConfig
 * @property {string} gameId - Eindeutige ID des Zielspiels
 * @property {string} gameTitle - Anzeigename des Spiels
 * @property {number} minPlayers - Mindestanzahl Spieler für den Start (Default: 2)
 * @property {number} maxPlayers - Maximale Anzahl Spieler in der Lobby (Default: 8)
 * @property {boolean} requireReady - Ob alle Nicht-Host-Spieler "Bereit" sein müssen (Default: true)
 * @property {number} emptyRoomTimeoutMs - Zeit in ms bis ein leerer Raum gelöscht wird (Default: 60000)
 * @property {Object} customSettings - Spielspezifische Zusatzoptionen
 */

/**
 * @typedef {Object} LobbyState
 * @property {string} code - 4-stelliger Raumcode (z. B. "K9X2")
 * @property {string} status - Raumstatus: "lobby" | "playing" | "ended"
 * @property {Player[]} players - Liste aller aktuellen Spieler im Raum
 * @property {string} hostId - Socket-ID des Raum-Hosts
 * @property {number} minPlayers - Minimale Spieleranzahl
 * @property {number} maxPlayers - Maximale Spieleranzahl
 * @property {boolean} canStart - Zeigt an, ob der Host das Spiel jetzt starten kann
 * @property {RoomConfig} config - Raumkonfiguration
 * @property {number} createdAt - Erstellungszeitpunkt des Raums
 */

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {};
}
