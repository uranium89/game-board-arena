#!/usr/bin/env node
import { runBenchmark, AI_DIFFICULTIES } from '../packages/game-ai/dist/index.js';

function parseArgs(argv) {
  const options = { seed: 'arena', gamesPerPair: 4, json: false, check: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') {
      options.json = true;
    } else if (arg === '--check') {
      options.check = true;
    } else if (arg === '--seed') {
      options.seed = argv[index + 1] ?? options.seed;
      index += 1;
    } else if (arg === '--games') {
      options.gamesPerPair = Number(argv[index + 1] ?? options.gamesPerPair);
      index += 1;
    }
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));
const result = runBenchmark({
  seed: options.seed,
  gamesPerPair: options.gamesPerPair,
});

if (options.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`Bot arena benchmark — seed=${result.seed}, games/pair=${result.gamesPerPair}`);
  for (const gameId of result.gameIds) {
    console.log(`\n${gameId}`);
    const header = ['profile', ...AI_DIFFICULTIES].join('\t');
    console.log(header);
    for (const row of AI_DIFFICULTIES) {
      const cells = AI_DIFFICULTIES.map((column) => {
        if (row === column) {
          return '—';
        }
        const cell = result.matrix[gameId][row][column];
        return `${(cell.winRate * 100).toFixed(0)}% (${cell.wins}-${cell.draws}-${cell.losses})`;
      });
      console.log([row, ...cells].join('\t'));
    }
  }
  console.log(`\nHard vs Easy win rate: ${(result.hardVsEasyWinRate * 100).toFixed(1)}%`);
  console.log(`Duration: ${result.durationMs}ms`);
}

if (options.check && result.hardVsEasyWinRate < 0.9) {
  console.error('Hard profile must win at least 90% against Easy.');
  process.exitCode = 1;
}
