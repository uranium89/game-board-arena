# Design: Game Board Arena

The locked system. Every Hallmark run reads this first and every screen shares
it. Change it on purpose; this file is the rule.

## System

- Genre: playful
- Shape: app screen (arena catalog, setup, local match, AI match)
- Theme: Arcade (deal) — aubergine CRT ground, Bungee capitals, Chivo body,
  Silkscreen figures, ember and acid player inks
- Axes: dark paper / pixel display / chromatic-ember · posture: full-palette
- Signature: a two-player console catalog where ember and acid carry player one
  and player two through the catalog, board, and results
- Material: the real product only — registered game names, descriptions, player
  counts, and live match state. No invented metrics, testimonials, or logos.

## Tokens

`apps/web/src/styles/index.css` is the source of truth. The roles:

```css
:root {
  --color-paper: oklch(14% 0.04 312);
  --color-paper-2: oklch(18.5% 0.042 312);
  --color-paper-3: oklch(23% 0.045 312);
  --color-ink: oklch(95% 0.014 315);
  --color-ink-2: oklch(87% 0.018 315);
  --color-muted: oklch(71% 0.024 315);
  --color-rule: oklch(34% 0.05 312);
  --color-accent: oklch(66% 0.215 40);
  --color-accent-2: oklch(88% 0.195 115);
  --color-accent-ink: oklch(14% 0.04 312);
  --color-focus: oklch(88% 0.195 115);
  --color-crt-r: oklch(63% 0.24 25);
  --color-crt-g: oklch(80% 0.25 140);
  --color-crt-b: oklch(60% 0.24 265);
  --color-shade: oklch(8% 0.02 315);
  --font-display: 'Bungee', 'Impact', sans-serif;
  --font-body: 'Chivo', ui-sans-serif, system-ui, sans-serif;
  --font-outlier: 'Silkscreen', monospace;
  --radius-card: 4px;
  --radius-pill: 0;
  --rule-hair: 1px;
  --rule-bar: 2px;
  --shadow-card: 6px 6px 0 var(--color-accent-2);
}
```

Spacing scale: `--space-3xs: 4px`, `2xs: 8px`, `xs: 12px`, `sm: 16px`,
`md: 24px`, `lg: 32px`, `xl: 48px`, `2xl: 64px`, `3xl: 96px`.

Type scale: `--text-label: 0.8125rem`, `--text-body: 1rem`,
`--text-head-s: 1.375rem`, `--text-head-m: 1.75rem`, `--text-head-l: 2.5rem`,
`--text-display-s: 3rem`, `--text-display: 4rem`.

## Controls

- Primary: ember fill, 2px ink border, 4px radius, 48px minimum height,
  acid hard offset shadow; hover lifts away from the shadow, active presses in.
- Secondary: transparent fill with the same border, radius, and height.
- Focus: 2px acid outline with a 2px offset, visible instantly.
- Disabled: muted ink on paper-2, no shadow, cursor not-allowed, reason shown.

## Motion

- Character: brisk. Press physics on `--dur-micro` (120ms) and `--ease-out`.
- One reveal at most, using transform and opacity only.
- `prefers-reduced-motion: reduce` removes transforms and makes every state
  change immediate; content is visible with scripting off.

## App-screen interaction rules

- Every route is reachable from the Arena; no dead ends. Catalog cards expose
  Play locally and Play vs AI, and the online placeholder explains why it is
  disabled.
- The primary action on the catalog is starting a match. Setup defaults to
  Player one and Medium, so catalog → first move is at most three actions.
- Boards use the WAI-ARIA grid pattern: one roving tab stop, arrow-key focus,
  Enter/Space activation, and 44px minimum targets at 360px.
- The board is disabled while the bot thinks; the turn indicator and polite live
  region name who moves next. Results use an assertive live region.
- Dialogs trap Tab, close on Escape, and return focus to their trigger.
- Status is never colour alone: ember/acid is paired with glyphs, labels, and
  accessible names. `X`, `O`, and disc labels carry the seat.
- Empty, loading, error, and disabled states have a visible, translated message.
- Layout is complete at 360px, tablet, and desktop; `overflow-x: clip` on `html`
  and `body`; no horizontal overflow at any supported width.

## Exports

`apps/web/src/styles/index.css` in this project. `tokens.css` extraction or a
Tailwind/DTCG export is added here on request.
