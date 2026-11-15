import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Treffer loesen Audio-Trigger aus, die die Datenbank oeffnen: eigene Wegwerf-DB statt backend/data.
process.env.KUBA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kuba-test-'));

const totalOf = (state, team) => state.playerStats[team].find((entry) => entry.isTeamTotal);
const playerOf = (state, team, playerId) => state.playerStats[team].find((entry) => entry.playerId === playerId);

async function freshGame() {
  const { clearGame } = await import('../src/scoreboard/reset.js');
  const { setTeamPlayers } = await import('../src/scoreboard/stateStore.js');
  clearGame();
  setTeamPlayers('a', [{ playerId: 1, name: 'Anna' }]);
  setTeamPlayers('b', [{ playerId: 2, name: 'Ben' }]);
}

test('Korb mit Spieler löschen hebt Score, Team- und Spielerstats exakt auf', async () => {
  const { addPoints } = await import('../src/scoreboard/scoring.js');
  const { removeScoreEvent } = await import('../src/scoreboard/stateStore.js');
  await freshGame();
  addPoints('a', 2, { playerId: 1 });
  const state = addPoints('a', 3, { playerId: 1 });
  const eventId = state.scoringLog.at(-1).id;

  const next = removeScoreEvent(eventId);

  assert.equal(next.scoreA, 2);
  assert.equal(next.scoringLog.length, 1);
  assert.deepEqual([totalOf(next, 'a').points, totalOf(next, 'a').scores], [2, 1]);
  assert.deepEqual([playerOf(next, 'a', 1).points, playerOf(next, 'a', 1).scores], [2, 1]);
});

test('Minus-Korrektur ohne Spieler löschen ändert nur den Team-Score', async () => {
  const { addPoints } = await import('../src/scoreboard/scoring.js');
  const { removeScoreEvent } = await import('../src/scoreboard/stateStore.js');
  await freshGame();
  addPoints('b', 2, { playerId: 2 });
  const state = addPoints('b', -1, { affectStats: false });
  const eventId = state.scoringLog.at(-1).id;
  assert.equal(state.scoreB, 1);

  const next = removeScoreEvent(eventId);

  assert.equal(next.scoreB, 2);
  assert.equal(totalOf(next, 'b').points, 2);
  assert.equal(playerOf(next, 'b', 2).points, 2);
});

test('Unbekannte Log-Id lässt den State unverändert', async () => {
  const { addPoints } = await import('../src/scoreboard/scoring.js');
  const { removeScoreEvent } = await import('../src/scoreboard/stateStore.js');
  await freshGame();
  addPoints('a', 2, { playerId: 1 });

  const next = removeScoreEvent('does-not-exist');

  assert.equal(next.scoreA, 2);
  assert.equal(next.scoringLog.length, 1);
});
