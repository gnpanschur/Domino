# Design-Dokumentation - Visuelles System der UNO-Lobby

Dieses Dokument hält die visuellen Vorgaben und Spezifikationen der UNO-Referenzlobby fest, um ein konsistentes Erscheinungsbild für alle zukünftigen Spiele zu garantieren.

---

## 1. Farbpalette & CSS-Variablen

| Element / Eigenschaft | CSS-Variable | Farbwert / Spezifikation |
| :--- | :--- | :--- |
| **Dunkler Hintergrund** | `--bg-dark` | `#0b0f19` |
| **Glassmorphism Karte** | `--bg-card` | `rgba(23, 31, 51, 0.75)` |
| **Karten-Rahmen** | `--bg-card-border` | `rgba(255, 255, 255, 0.12)` |
| **Akzent Rot** | `--accent-red` | `#ff3838` |
| **Akzent Gelb** | `--accent-yellow` | `#ffb142` |
| **Akzent Grün** | `--accent-green` | `#32ff7e` |
| **Akzent Blau / Neon** | `--accent-blue` | `#18dcff` |
| **Schriftfarbe Haupt** | `--text-main` | `#ffffff` |
| **Schriftfarbe Muted** | `--text-muted` | `#a0aec0` |

---

## 2. Typografie & Fonts

- **Primary Font Family:** `'Outfit', -apple-system, BlinkMacSystemFont, sans-serif` (Google Fonts: 400, 600, 800, 900)
- **Logo Titel:** `font-size: 2.2rem; font-weight: 900; letter-spacing: -1px;`
- **Überschriften H2 (Lobby):** `font-size: 1.2rem; font-weight: 800;`
- **Spielernamen:** `font-size: 0.95rem; font-weight: 600;`

---

## 3. Glassmorphic UI-Komponenten

- **Container (`.card-glass`):**
  - `backdrop-filter: blur(16px);`
  - `-webkit-backdrop-filter: blur(16px);`
  - `border-radius: 24px;`
  - `box-shadow: 0 15px 35px rgba(0, 0, 0, 0.4);`

- **Raumcode-Badge (`.room-code-badge`):**
  - `background: rgba(24, 220, 255, 0.15);`
  - `border: 1px solid rgba(24, 220, 255, 0.4);`
  - `border-radius: 8px;`

- **Spieler-Karte (`.player-card`):**
  - `background: rgba(0, 0, 0, 0.25);`
  - `border: 1px solid rgba(255, 255, 255, 0.1);`
  - `border-radius: 10px;`

---

## 4. Animationen & Effekte

- **Logo Floating:** `@keyframes floatLetter` verschiebt Buchstaben vertikal um 8px in 3 Sekunden.
- **Button Glow (`.btn-glow`):** Hover-Effekt mit Neon-Box-Shadow `0 0 25px rgba(24, 220, 255, 0.6)` und leichtem Anheben (`translateY(-2px)`).
