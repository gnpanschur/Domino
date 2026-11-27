/**
 * Zentrale Event-Konstanten für das Domino-Multiplayer-Spiel.
 */
const DOMINO_EVENTS = {
  // Client -> Server
  PLAY_TILE: 'domino_play_tile',
  DRAW_TILE: 'domino_draw_tile',
  PASS_TURN: 'domino_pass_turn',
  NEXT_ROUND: 'domino_next_round',
  REMATCH: 'domino_rematch',
  RETURN_TO_LOBBY: 'domino_return_to_lobby',
  REQUEST_STATE: 'domino_request_state',

  // Server -> Client
  GAME_STATE: 'domino_game_state',
  GAME_ACTION: 'domino_game_action',
  ROUND_OVER: 'domino_round_over',
  MATCH_OVER: 'domino_match_over',
  GAME_ERROR: 'domino_game_error'
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = DOMINO_EVENTS;
} else if (typeof window !== 'undefined') {
  window.DOMINO_EVENTS = DOMINO_EVENTS;
}
