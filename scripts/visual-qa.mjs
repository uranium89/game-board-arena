#!/usr/bin/env node
/* Hallmark visual QA: captures the shell/catalog and match routes at
 * mobile, tablet, and desktop widths, checks horizontal overflow, and verifies
 * the reduced-motion rendering. Run against a built app or the dev server. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const baseUrl = arg('base-url', 'http://localhost:5173').replace(/\/$/, '');
const outDir = resolve(arg('out', 'visual-qa'));
const routes = [
  { name: 'catalog', path: '/' },
  { name: 'local-match', path: '/games/tic-tac-toe/local' },
  { name: 'ai-setup', path: '/games/tic-tac-toe/ai' },
];
const widths = [360, 768, 1440];

mkdirSync(outDir, { recursive: true });

async function launch() {
  const attempts = [
    { channel: 'chrome' },
    { channel: 'chromium' },
    ...(process.env.CHROME_PATH ? [{ executablePath: process.env.CHROME_PATH }] : []),
  ];
  let lastError;
  for (const options of attempts) {
    try {
      return await chromium.launch({ headless: true, ...options });
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error('No Chrome/Chromium found for Playwright');
}

const browser = await launch();
const captures = [];
const failures = [];

try {
  for (const route of routes) {
    for (const width of widths) {
      const reduced = width === 360;
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: reduced ? 'reduce' : 'no-preference',
      });
      const url = `${baseUrl}${route.path}`;
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(async () => {
        await Promise.race([
          document.fonts?.ready ?? Promise.resolve(),
          new Promise((resolveFonts) => setTimeout(resolveFonts, 3000)),
        ]);
      });

      const metrics = await page.evaluate(() => {
        const root = document.documentElement;
        const button = document.querySelector('.btn');
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        return {
          scrollWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
          bodyScrollWidth: document.body.scrollWidth,
          prefersReduced,
          transitionDuration: button ? getComputedStyle(button).transitionDuration : null,
          heading: document.querySelector('h1')?.textContent?.trim() ?? '',
        };
      });

      const suffix = reduced ? '-reduced' : '';
      const file = join(outDir, `${route.name}-${width}${suffix}.png`);
      await page.screenshot({ path: file, fullPage: true });

      const overflow = metrics.scrollWidth > metrics.clientWidth;
      if (overflow) {
        failures.push(
          `${route.name} at ${width}px overflows horizontally (${metrics.scrollWidth}px)`,
        );
      }
      if (reduced && (!metrics.prefersReduced || metrics.transitionDuration !== '0s')) {
        failures.push(`${route.name} at ${width}px does not disable motion for reduced motion`);
      }

      captures.push({
        route: route.name,
        path: route.path,
        width,
        reducedMotion: reduced,
        file,
        heading: metrics.heading,
        overflow,
        scrollWidth: metrics.scrollWidth,
        clientWidth: metrics.clientWidth,
        transitionDuration: metrics.transitionDuration,
      });

      await page.close();
    }
  }
} finally {
  await browser.close();
}

const report = {
  baseUrl,
  capturedAt: new Date().toISOString(),
  routes,
  widths,
  captures,
  failures,
};
writeFileSync(join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);

if (failures.length > 0) {
  console.error(`Visual QA failed with ${failures.length} finding(s):`);
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exitCode = 1;
} else {
  console.log(
    `Visual QA passed: ${captures.length} captures across ${routes.length} routes and ${widths.length} widths.`,
  );
  console.log(`Screenshots and report: ${outDir}`);
}
