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
pnpm design:render        # render tier; requires a running web server
pnpm design:lint --json   # machine-readable report for CI
```

The vendored scripts live in `tools/hallmark/`. They are Hallmark v2.0.0,
zero-dependency Node scripts, and are checked in so local audits and CI run
without installing the skill or any secret.

## CI policy

The baseline CI step is **non-blocking** (`continue-on-error: true`) and uploads
`hallmark-sloplint.json` as an artifact. It never filters or rewrites findings:

- The step still turns red when `FAIL` findings exist, so the failure is visible.
- The JSON artifact keeps every finding, including waived and answered gates.
- A PR that touches the UI either fixes each `FAIL` or adds a stamped waiver with
  a reason. Reviewers can diff the artifact.
- Once the render baselines in M0-13 are stable, the same report becomes the
  merge gate; until then, blocking on it would block unrelated work.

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

The CI step is still non-blocking until the render baselines land in M0-13; the
report is expected green and remains attached to every run.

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
