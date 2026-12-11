# Vendored Hallmark scripts

These scripts are copied from the Hallmark skill (v2.0.0) so every contributor
and CI can run the same mechanical gates without installing the skill.

- `sloplint.mjs` — static Floor/Reflex gate checker over HTML/CSS/TSX and
  Tailwind class strings.
- `sloplint-render.mjs` — render tier used by `--render`/`--url`; needs a local
  Chrome/Chromium and `puppeteer-core`.
- `capture.mjs` — captures the running product for design review.

Run them through the root scripts:

```bash
pnpm design:lint
pnpm design:render
```

Sources: Hallmark skill `scripts/` directory. The Hallmark license is included in
this directory. Do not edit the vendored scripts; update them from the skill and
record the version in the commit message.
