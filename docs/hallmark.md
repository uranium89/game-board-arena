# Hallmark design workflow

Game Board Arena uses [Hallmark](https://github.com/hallmark) as its design
floor and visual QA process. The locked system lives in [`design.md`](../design.md)
at the repository root; Hallmark reads it before any build or redesign.

## Modes

### Build

1. Read `design.md`, `docs/PRODUCT_PLAN.md`, and the existing routes.
2. Write or update `.hallmark/preflight.json` with file/line citations: tokens,
   framework, routes, real product material, and what is preserved.
3. Reuse the `design.md` tokens. Do not introduce a second palette, font pair, or
   radius per nesting level.
4. Before hand-off run `pnpm design:lint` and fix every `FAIL`. Waive a `REFLEX`
   only in the CSS stamp with a real reason, per Hallmark gate rules.

### Redesign

1. Record the current wiring first:
   `node tools/hallmark/sloplint.mjs apps/web/src --before`.
2. Name the files you will touch and what routes, fields, handlers, and headings
   must survive.
3. Rebuild against `design.md`; keep the `--kept` comparison clean:
   `node tools/hallmark/sloplint.mjs apps/web/src --kept`.
4. Capture the before/after screenshots through the render tier (see below).

### Audit

1. `pnpm design:lint` for the mechanical Floor/Reflex gates.
2. `pnpm design:render` while the web dev server is running for the render tier
   (contrast, overflow, fold, responsive screenshots). The render tier needs a
   local Chrome/Chromium and `puppeteer-core`; no secrets are required.
3. Fix each `FAIL`. Link the fix in the PR. A waiver lives in the CSS stamp and
   must quote why the default does not apply.

## Commands

```bash
pnpm design:lint          # static Hallmark gates over the web source
pnpm design:render        # render tier against the running routes
pnpm serve:web            # serve apps/web/dist on localhost:5173
pnpm visual:qa            # Playwright screenshots, overflow, reduced motion
pnpm design:lint --json   # machine-readable report for CI
```

`design:render` and `visual:qa` expect the web app on `http://localhost:5173`.
`visual:qa` writes screenshots and `report.json` to `visual-qa/`, and defaults to
360, 768, and 1440px for the catalog, local match, and AI setup routes. At 360px
it also enables `prefers-reduced-motion: reduce` and asserts every transition
duration is `0s`.

The vendored scripts live in `tools/hallmark/`. They are Hallmark v2.0.0,
zero-dependency Node scripts, and are checked in so local audits and CI run
without installing the skill or any secret.

## CI policy

CI runs the static, render, and Playwright checks on every pull request. All
three are **blocking** now that the static and render tiers are clean:

- Static `FAIL`, render `FAIL`, horizontal overflow, or a reduced-motion
  regression blocks the merge.
- A `REFLEX` or `WARN` must be fixed or waived in the CSS stamp with a real
  reason; waivers are reviewed in the diff.
- Floor findings are never waived.
- The `hallmark-visual-qa` artifact always includes the static JSON, the render
  screenshots, the Playwright screenshots, and `visual-qa/report.json`, so a
  failed run is diagnosable without re-running locally.
- Screenshots are inspectable baselines, not pixel-diff assertions: match pages
  contain live state and generated labels, which the issue explicitly excludes
  from pixel-perfect comparison.

## Baseline findings (M0-11)

The first static run records 7 Floor `FAIL`s and 1 `REFLEX`; none are suppressed.
All seven Floor findings are the same two gates and are fixed by the M0-12
redesign (issue #78):

| Gate         | Location                                                                                   | Finding                      | Resolution                                   |
| ------------ | ------------------------------------------------------------------------------------------ | ---------------------------- | -------------------------------------------- |
| 54           | `AiMatchPage.tsx:37`, `AiMatchPage.tsx:273`, `LocalMatchPage.tsx:94`                       | Eyebrow label above the `h1` | Removed; the heading opens the section       |
| 67           | `GameCatalog.tsx:54`, `AiMatchPage.tsx:37`, `AiMatchPage.tsx:273`, `LocalMatchPage.tsx:94` | Tracked uppercase 12px label | Replaced with sentence-case body-face labels |
| 26b (Reflex) | board surfaces                                                                             | No `:active` styling         | Press state added with the Arcade surface    |

## Redesign outcome (M0-12)

The Arcade redesign resolved every baseline finding:

- `pnpm design:lint`: 0 FAIL, 0 REFLEX, 0 WARN across 26 files.
- `--kept`: links 5/5, fields 2/2, handlers 19/19 preserved; before 7 FAIL and
  1 REFLEX, now 0 and 0.
- Home, local match, and AI setup keep their routes and headings and are
  overflow-free at 360, 768, and 1440 CSS pixels.

The static, render, and Playwright checks are clean and now block merges.

## Waivers

A waiver is written in the CSS stamp directly below the critique line:

```css
/* Hallmark · waive 47b · one real terminal capture is the material · the terminal is the product */
```

Never waive a Floor gate. Never silence a finding by editing the report, piping
to `/dev/null`, or adding `|| true` to the command.

## Secrets

Nothing here needs an API key. The static linter is dependency-free. The render
tier only needs a local browser; CI uploads screenshots as artifacts rather than
calling a hosted service.
