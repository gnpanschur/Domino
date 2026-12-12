/**
 * DominoRenderer - Rendert Domino-Steine (mit echten Pips) und das 2D-Schlangen-Spielfeld
 * mit automatischer Skalierung & Zentrierung.
 */
(function () {
  // 3x3 Pip-Positionen (Index 0..8) für Augenwerte 0..6
  const PIP_MAP = {
    0: [],
    1: [4],
    2: [2, 6],
    3: [2, 4, 6],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8]
  };

  // Basis-Dimensionen eines Domino-Steins auf dem Brett (in px)
  const LONG = 76;
  const SHORT = 40;
  const GAP = 3;

  /**
   * Erzeugt HTML für eine Hälfte eines Domino-Steins (0..6 Augen)
   */
  function createHalfHTML(value) {
    const activePips = PIP_MAP[value] || [];
    let cells = '';
    for (let i = 0; i < 9; i++) {
      const hasPip = activePips.includes(i);
      cells += `<span class="pip-cell">${hasPip ? `<span class="pip pip-v${value}"></span>` : ''}</span>`;
    }
    return `<div class="domino-half" data-val="${value}">${cells}</div>`;
  }

  /**
   * Erzeugt ein DOM-Element für einen Domino-Stein
   * @param {{ a?: number, b?: number, left?: number, right?: number, id?: string }} tile
   * @param {{ orientation?: 'horizontal'|'vertical', size?: 'board'|'hand'|'mini', reversed?: boolean }} opts
   */
  function createTileElement(tile, opts = {}) {
    const orientation = opts.orientation || 'vertical';
    const size = opts.size || 'hand';
    let firstVal = tile.left !== undefined ? tile.left : tile.a;
    let secondVal = tile.right !== undefined ? tile.right : tile.b;

    if (opts.reversed) {
      const tmp = firstVal;
      firstVal = secondVal;
      secondVal = tmp;
    }

    const el = document.createElement('div');
    el.className = `domino-tile domino-${size} domino-${orientation}`;
    if (tile.id) el.dataset.tileId = tile.id;
    el.innerHTML = `
      ${createHalfHTML(firstVal)}
      <div class="domino-divider"></div>
      ${createHalfHTML(secondVal)}
    `;
    return el;
  }

  /**
   * Berechnet die 2D-Schlangen-Positionen für alle Steine auf dem Brett.
   * Anchor-Stein (board[anchorIndex]) bleibt fix bei (0,0).
   * Rechte Kette wächst nach rechts -> biegt nach unten ab -> läuft nach links -> biegt nach unten ab -> ...
   * Linke Kette wächst nach links -> biegt nach oben ab -> läuft nach rechts -> biegt nach oben ab -> ...
   */
  function computeBoardLayout(board, anchorIndex, maxRowLength = 420) {
    if (!board || board.length === 0) {
      return { placements: [], leftSlot: null, rightSlot: null };
    }

    const placements = new Array(board.length);
    const anchor = board[anchorIndex];
    const anchorW = anchor.isDouble ? SHORT : LONG;
    const anchorH = anchor.isDouble ? LONG : SHORT;

    placements[anchorIndex] = {
      tile: anchor,
      x: 0,
      y: 0,
      w: anchorW,
      h: anchorH,
      orientation: anchor.isDouble ? 'vertical' : 'horizontal',
      reversed: false
    };

    // Hilfsfunktion: Berechnet einen Ast (branch = 'right' oder 'left')
    function layoutBranch(branch) {
      const isRightBranch = branch === 'right';
      // Start-Richtung: rechts (+1, 0) oder links (-1, 0)
      let dirX = isRightBranch ? 1 : -1;
      let dirY = 0;
      const turnDirY = isRightBranch ? 1 : -1; // rechts biegt nach unten (+1), links nach oben (-1)
      let turningStep = 0; // 0 = geradeaus, 1 = gerade vertikal gedreht (nächster geht zurück)

      // Start-Ankerpunkt am Rand des Anchor-Steins
      let cursorX = isRightBranch ? anchorW / 2 : -anchorW / 2;
      let cursorY = 0;
      let rowProgress = anchorW / 2;
      let lastTileH = anchorH;

      const indices = [];
      if (isRightBranch) {
        for (let i = anchorIndex + 1; i < board.length; i++) indices.push(i);
      } else {
        for (let i = anchorIndex - 1; i >= 0; i--) indices.push(i);
      }

      for (const idx of indices) {
        const tile = board[idx];
        const isDouble = tile.isDouble;

        let orientation;
        let w, h;
        let cx, cy;
        let reversed = false;

        if (turningStep === 1) {
          // Wir kommen aus dem vertikalen Eckstein -> jetzt horizontal in umgekehrte Richtung!
          dirX = -dirX;
          dirY = 0;
          turningStep = 0;
          rowProgress = 0;

          orientation = isDouble ? 'vertical' : 'horizontal';
          w = isDouble ? SHORT : LONG;
          h = isDouble ? LONG : SHORT;

          // Seitlich an den Eckstein anschließen
          cx = cursorX + dirX * (w / 2 + GAP);
          cy = cursorY;

          // Wert-Ausrichtung: Der anschließende Wert muss Richtung vorherigem Stein zeigen
          if (isRightBranch) {
            // tile.left schließt an den Vorgänger an
            reversed = dirX === -1;
          } else {
            // tile.right schließt an den Vorgänger an
            reversed = dirX === 1;
          }

          cursorX = cx + dirX * (w / 2);
          cursorY = cy;
          rowProgress += w + GAP;
        } else if (rowProgress >= maxRowLength && !isDouble) {
          // Kurve einleiten! Ein vertikaler Verbindungsstein nach unten (right) bzw. oben (left)
          orientation = 'vertical';
          w = SHORT;
          h = LONG;

          // Bündig am Ende der aktuellen Reihe abbiegen (Höhe des Vorgängers beachten, z. B. bei Doppelstein)
          cx = cursorX - dirX * (SHORT / 2);
          cy = cursorY + turnDirY * (lastTileH / 2 + GAP + LONG / 2);

          if (isRightBranch) {
            // tile.left ist oben (schließt an Vorgänger an), tile.right ist unten
            reversed = turnDirY === -1;
          } else {
            // tile.right ist unten (schließt an Vorgänger an), tile.left ist oben
            reversed = turnDirY === 1;
          }

          cursorX = cx - dirX * (SHORT / 2);
          cursorY = cy + turnDirY * (LONG / 2 - SHORT / 2);
          turningStep = 1;
        } else {
          // Normaler horizontaler Schritt in Richtung dirX
          orientation = isDouble ? 'vertical' : 'horizontal';
          w = isDouble ? SHORT : LONG;
          h = isDouble ? LONG : SHORT;

          cx = cursorX + dirX * (w / 2 + GAP);
          cy = cursorY;

          if (isRightBranch) {
            reversed = dirX === -1;
          } else {
            reversed = dirX === 1;
          }

          cursorX = cx + dirX * (w / 2);
          cursorY = cy;
          rowProgress += w + GAP;
        }

        lastTileH = h;

        placements[idx] = {
          tile,
          x: cx,
          y: cy,
          w,
          h,
          orientation,
          reversed
        };
      }

      // Drop-Zone (Slot) direkt am Ende dieses Astes berechnen
      let slotX, slotY, slotOrientation;
      if (turningStep === 1) {
        const nextDirX = -dirX;
        slotOrientation = 'horizontal';
        slotX = cursorX + nextDirX * (LONG / 2 + GAP + 4);
        slotY = cursorY;
      } else if (rowProgress >= maxRowLength) {
        slotOrientation = 'vertical';
        slotX = cursorX - dirX * (SHORT / 2);
        slotY = cursorY + turnDirY * (lastTileH / 2 + GAP + LONG / 2 + 4);
      } else {
        slotOrientation = 'horizontal';
        slotX = cursorX + dirX * (LONG / 2 + GAP + 4);
        slotY = cursorY;
      }

      return {
        x: slotX,
        y: slotY,
        w: slotOrientation === 'horizontal' ? LONG : SHORT,
        h: slotOrientation === 'horizontal' ? SHORT : LONG,
        orientation: slotOrientation
      };
    }

    const rightSlot = layoutBranch('right');
    const leftSlot = layoutBranch('left');

    return { placements, leftSlot, rightSlot };
  }

  /**
   * Rendert das komplette Domino-Brett inkl. optionaler Drop-Zonen und Auto-Fit-Skalierung
   */
  function renderBoard(container, state, options = {}) {
    const {
      selectedTile = null,
      onDropSide = null,
      lastPlayedTileId = null,
      winningTileId = null
    } = options;

    container.innerHTML = '';

    const stage = document.createElement('div');
    stage.className = 'board-stage';
    container.appendChild(stage);

    if (!state.board || state.board.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'board-empty-hint';
      if (state.isMyTurn) {
        emptyBox.innerHTML = `
          <div class="empty-pulse">🎲</div>
          <p>Du beginnst!</p>
          <span>Tippe auf einen Stein deiner Hand, um ihn in die Mitte zu legen.</span>
        `;
      } else {
        emptyBox.innerHTML = `
          <div class="empty-pulse">⏳</div>
          <p>${escapeText(state.currentTurnPlayerName || 'Spieler')} beginnt…</p>
          <span>Warte auf den ersten Stein.</span>
        `;
      }
      container.appendChild(emptyBox);
      return;
    }

    // Responsives Umbruch-Limit abhängig von Container-Breite & Hoch-/Querformat
    const rect = container.getBoundingClientRect();
    const isNarrowPortrait = rect.height > rect.width && rect.width < 520;
    const isPortrait = rect.height > rect.width || rect.width < 600;
    const maxRowLen = isNarrowPortrait ? 110 : (isPortrait ? 155 : 440);

    const { placements, leftSlot, rightSlot } = computeBoardLayout(
      state.board,
      state.anchorIndex || 0,
      maxRowLen
    );

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    function expandBounds(x, y, w, h) {
      minX = Math.min(minX, x - w / 2);
      maxX = Math.max(maxX, x + w / 2);
      minY = Math.min(minY, y - h / 2);
      maxY = Math.max(maxY, y + h / 2);
    }

    // Steine rendern
    placements.forEach((p) => {
      if (!p) return;
      const el = createTileElement(p.tile, {
        orientation: p.orientation,
        size: 'board',
        reversed: p.reversed
      });
      el.style.left = `${p.x - p.w / 2}px`;
      el.style.top = `${p.y - p.h / 2}px`;
      if (winningTileId && p.tile.id === winningTileId) {
        el.classList.add('winning-tile');
      } else if (lastPlayedTileId && p.tile.id === lastPlayedTileId) {
        el.classList.add('just-played');
      }
      stage.appendChild(el);
      expandBounds(p.x, p.y, p.w, p.h);
    });

    // Drop-Zonen anzeigen, wenn ein Stein ausgewählt wurde
    if (selectedTile && state.isMyTurn && Array.isArray(selectedTile.playableSides)) {
      const sides = selectedTile.playableSides;

      if (sides.includes('left') && leftSlot) {
        const dropEl = createDropSlot('left', state.openEnds.left, leftSlot, onDropSide);
        stage.appendChild(dropEl);
        expandBounds(leftSlot.x, leftSlot.y, leftSlot.w, leftSlot.h);
      }

      if (sides.includes('right') && rightSlot) {
        const dropEl = createDropSlot('right', state.openEnds.right, rightSlot, onDropSide);
        stage.appendChild(dropEl);
        expandBounds(rightSlot.x, rightSlot.y, rightSlot.w, rightSlot.h);
      }
    }

    // Auto-Fit-Skalierung & Zentrierung
    const padding = 34;
    const contentW = Math.max(120, maxX - minX + padding * 2);
    const contentH = Math.max(120, maxY - minY + padding * 2);
    const availW = Math.max(200, rect.width - 16);
    const availH = Math.max(160, rect.height - 16);

    const scale = Math.min(1.15, availW / contentW, availH / contentH);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    stage.style.transform = `translate(${availW / 2 + 8 - centerX * scale}px, ${availH / 2 + 8 - centerY * scale}px) scale(${scale})`;
  }

  function createDropSlot(side, openValue, slot, onDropSide) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `drop-slot drop-slot-${slot.orientation} drop-slot-${side}`;
    btn.style.left = `${slot.x - slot.w / 2}px`;
    btn.style.top = `${slot.y - slot.h / 2}px`;
    btn.style.width = `${slot.w}px`;
    btn.style.height = `${slot.h}px`;
    btn.title = `${side === 'left' ? 'Links' : 'Rechts'} anlegen (${openValue})`;
    btn.innerHTML = `<span>${openValue}</span>`;
    btn.addEventListener('click', () => {
      if (typeof onDropSide === 'function') onDropSide(side);
    });
    return btn;
  }

  function escapeText(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  window.DominoRenderer = {
    createTileElement,
    renderBoard
  };
})();
