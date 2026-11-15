import express from 'express';
import {
  addPenalty,
  addPoints,
  getScoreboardState,
  pauseTimer,
  clearScoreboardTicker,
  removePenalty,
  resetGame,
  clearGame,
  startShootout,
  recordShootoutAttempt,
  undoShootoutAttempt,
  cancelShootout,
  ShootoutError,
  startOvertime,
  cancelOvertime,
  OvertimeError,
  startFreeThrows,
  setFreeThrowShooter,
  recordFreeThrow,
  undoFreeThrow,
  closeFreeThrows,
  awardFreeThrowsForPenalty,
  FreeThrowError,
  markGameSaved,
  markGameFinished,
  resetScores,
  setExtraSeconds,
  setHalftimeSeconds,
  setHalftimePauseSeconds,
  setScoreAbsolute,
  setRemainingSeconds,
  setTeams,
  setMatchContext,
  applyScheduleMatchSelection,
  startTimer,
  normalizeGroupStageLabel,
  setDisplayView,
  bumpScheduleVersion,
  setTournamentCompleted,
  removeScoreEvent
} from '../scoreboard/index.js';
import { evaluateShootout } from '../scoreboard/shootoutRules.js';
import {
  computeGroupStandings,
  deleteGame,
  getGame,
  getTeam,
  getTournament,
  getTournamentSchedule,
  getTournamentStructureDetails,
  listGames,
  listPlayersByTeam,
  saveGame,
  updateGame,
  setTournamentCompletionStatus
} from '../services/index.js';
import { triggerAudioEvent } from '../audio/dispatcher.js';

const router = express.Router();

router.get('/', (_req, res) => {
  res.json(getScoreboardState());
});

router.post('/teams', async (req, res) => {
  try {
    const {
      teamAName,
      teamBName,
      teamAId,
      teamBId,
      teamAPlayers,
      teamBPlayers
    } = req.body ?? {};

    const payload = {};
    let provided = false;

    if (teamAId !== undefined && teamAId !== null && teamAId !== '') {
      const numeric = Number(teamAId);
      if (!Number.isInteger(numeric) || numeric <= 0) {
        return res.status(400).json({ code: 'INVALID_TEAM_A_ID', message: 'Ungültige Team-ID für Team A.' });
      }
      const team = await getTeam(numeric);
      if (!team) {
        return res.status(404).json({ code: 'TEAM_A_NOT_FOUND', message: 'Team A wurde nicht gefunden.' });
      }
      payload.teamAId = team.id;
      payload.teamAName = team.name;
      payload.teamAPlayers = await listPlayersByTeam(team.id);
      provided = true;
    } else if (typeof teamAName === 'string' && teamAName.trim().length > 0) {
      payload.teamAName = teamAName;
      payload.teamAId = null;
      payload.teamAPlayers = Array.isArray(teamAPlayers) ? teamAPlayers : [];
      provided = true;
    } else if (Array.isArray(teamAPlayers)) {
      payload.teamAPlayers = teamAPlayers;
      provided = true;
    }

    if (teamBId !== undefined && teamBId !== null && teamBId !== '') {
      const numeric = Number(teamBId);
      if (!Number.isInteger(numeric) || numeric <= 0) {
        return res.status(400).json({ code: 'INVALID_TEAM_B_ID', message: 'Ungültige Team-ID für Team B.' });
      }
      const team = await getTeam(numeric);
      if (!team) {
        return res.status(404).json({ code: 'TEAM_B_NOT_FOUND', message: 'Team B wurde nicht gefunden.' });
      }
      payload.teamBId = team.id;
      payload.teamBName = team.name;
      payload.teamBPlayers = await listPlayersByTeam(team.id);
      provided = true;
    } else if (typeof teamBName === 'string' && teamBName.trim().length > 0) {
      payload.teamBName = teamBName;
      payload.teamBId = null;
      payload.teamBPlayers = Array.isArray(teamBPlayers) ? teamBPlayers : [];
      provided = true;
    } else if (Array.isArray(teamBPlayers)) {
      payload.teamBPlayers = teamBPlayers;
      provided = true;
    }

    if (!provided) {
      return res.status(400).json({ code: 'TEAM_REQUIRED', message: 'Bitte mindestens ein Team setzen.' });
    }

    const nextState = setTeams(payload);
    res.json(nextState);
  } catch (error) {
    console.error('Teamnamen konnten nicht gesetzt werden:', error);
    res.status(500).json({ code: 'TEAM_NAMES_UPDATE_FAILED', message: 'Teamnamen konnten nicht gesetzt werden.' });
  }
});

router.post('/score', (req, res) => {
  const {
    team,
    points,
    playerId,
    shotType,
    description,
    affectStats
  } = req.body ?? {};

  if (!team || !['a', 'b', 'A', 'B'].includes(team)) {
    return res.status(400).json({ code: 'INVALID_TEAM_SIDE', message: 'Ungültiges Team. Erlaubt sind \"A\" oder \"B\".' });
  }

  const numericPoints = Number(points);
  if (!Number.isFinite(numericPoints) || ![1, 2, 3].includes(Math.abs(Math.trunc(numericPoints)))) {
    return res.status(400).json({ code: 'INVALID_POINTS', message: 'Punkte müssen 1, 2 oder 3 sein.' });
  }

  let resolvedPlayerId = null;
  if (playerId !== undefined && playerId !== null && playerId !== '') {
    const parsedPlayerId = Number(playerId);
    if (!Number.isInteger(parsedPlayerId) || parsedPlayerId <= 0) {
      return res.status(400).json({ code: 'INVALID_PLAYER_ID', message: 'Ungültige Spieler-ID.' });
    }
    const state = getScoreboardState();
    const teamKey = String(team).toLowerCase() === 'b' ? 'b' : 'a';
    const roster = teamKey === 'b' ? state.players?.b ?? [] : state.players?.a ?? [];
    const exists = roster.some((player) => player.playerId === parsedPlayerId);
    if (!exists) {
      return res.status(400).json({ code: 'PLAYER_NOT_IN_TEAM', message: 'Spieler gehört nicht zum ausgewählten Team.' });
    }
    resolvedPlayerId = parsedPlayerId;
  }

  const signedPoints = Math.sign(numericPoints || 1) * Math.abs(Math.trunc(numericPoints));
  const affectStatsNormalized =
    affectStats === undefined || affectStats === null
      ? undefined
      : !['false', '0', 'no'].includes(String(affectStats).trim().toLowerCase());

  const nextState = addPoints(team, signedPoints, {
    playerId: resolvedPlayerId,
    shotType,
    description,
    affectStats: affectStatsNormalized
  });
  res.json(nextState);
});

router.post('/score/set', (req, res) => {
  const { team, score } = req.body ?? {};

  if (!team || !['a', 'b', 'A', 'B'].includes(team)) {
    return res.status(400).json({ code: 'INVALID_TEAM_SIDE', message: 'Ungültiges Team. Erlaubt sind \"A\" oder \"B\".' });
  }

  if (!Number.isFinite(Number(score)) || Number(score) < 0) {
    return res.status(400).json({ code: 'INVALID_SCORE', message: 'score muss eine nicht-negative Zahl sein.' });
  }

  const nextState = setScoreAbsolute(team, Number(score));
  res.json(nextState);
});

router.delete('/score/log/:id', (req, res) => {
  const nextState = removeScoreEvent(req.params.id);
  res.json(nextState);
});

router.post('/score/reset', (_req, res) => {
  const nextState = resetScores();
  res.json(nextState);
});

router.post('/start', (_req, res) => {
  const nextState = startTimer();
  res.json(nextState);
});

router.post('/pause', (_req, res) => {
  const nextState = pauseTimer();
  res.json(nextState);
});

router.post('/timer', (req, res) => {
  const { seconds } = req.body ?? {};

  if (!Number.isFinite(Number(seconds))) {
    return res.status(400).json({ code: 'SECONDS_MUST_BE_NUMBER', message: 'seconds muss eine Zahl sein.' });
  }

  const nextState = setRemainingSeconds(Number(seconds));
  res.json(nextState);
});

router.post('/context', async (req, res) => {
  try {
    const { tournamentId, stageType, stageLabel } = req.body ?? {};
    let resolvedTournamentId = null;
    let resolvedTournamentName = '';
    let resolvedTournamentCompleted = false;

    if (tournamentId !== null && tournamentId !== undefined && tournamentId !== '') {
      const parsedId = Number(tournamentId);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        return res.status(400).json({ code: 'INVALID_TOURNAMENT_ID', message: 'Ungültige Turnier-ID.' });
      }

      const tournament = await getTournament(parsedId);
      if (!tournament) {
        return res.status(404).json({ code: 'TOURNAMENT_NOT_FOUND', message: 'Turnier nicht gefunden.' });
      }

      resolvedTournamentId = tournament.id;
      resolvedTournamentName = tournament.name;
      resolvedTournamentCompleted = Boolean(tournament.is_completed);
    }

    if (stageType) {
      const normalizedStageType = String(stageType);
      if (!['group', 'knockout', 'placement'].includes(normalizedStageType)) {
        return res.status(400).json({ code: 'INVALID_STAGE_TYPE', message: 'Ungültiger Phasentyp.' });
      }

      const label = String(stageLabel ?? '').trim();
      if (!label) {
        return res.status(400).json({ code: 'STAGE_LABEL_REQUIRED', message: 'Phasenbezeichnung darf nicht leer sein.' });
      }

      const normalizedLabel = normalizedStageType === 'group'
        ? normalizeGroupStageLabel(label)
        : label;

      if (normalizedStageType === 'group' && !normalizedLabel) {
        return res.status(400).json({ code: 'INVALID_GROUP_LABEL', message: 'Ungültige Gruppenbezeichnung.' });
      }

      setMatchContext({
        tournamentId: resolvedTournamentId,
        tournamentName: resolvedTournamentName,
        stageType: normalizedStageType,
        stageLabel: normalizedLabel,
        tournamentCompleted: resolvedTournamentCompleted
      });
    } else {
      setMatchContext({
        tournamentId: resolvedTournamentId,
        tournamentName: resolvedTournamentName,
        stageType: null,
        stageLabel: '',
        tournamentCompleted: resolvedTournamentCompleted
      });
    }

    res.json(getScoreboardState());
  } catch (error) {
    console.error('Match-Kontext konnte nicht gesetzt werden:', error);
    res.status(500).json({ code: 'MATCH_CONTEXT_SET_FAILED', message: 'Match-Kontext konnte nicht gesetzt werden.' });
  }
});

router.post('/display', (req, res) => {
  const { view, display, callitTournamentId } = req.body ?? {};
  try {
    const nextState = setDisplayView(view, { display, callitTournamentId });
    res.json(nextState);
  } catch (error) {
    if (error?.code === 'INVALID_DISPLAY_VIEW' || error?.code === 'INVALID_DISPLAY') {
      return res.status(400).json({ code: 'INVALID_DISPLAY_VIEW', message: error.message });
    }
    console.error('Anzeige-Modus konnte nicht gesetzt werden:', error);
    res.status(500).json({ code: 'DISPLAY_MODE_SET_FAILED', message: 'Anzeige-Modus konnte nicht gesetzt werden.' });
  }
});

router.post('/tournament/completion', async (req, res) => {
  const { completed } = req.body ?? {};
  const snapshot = getScoreboardState();
  if (!snapshot.tournamentId) {
    return res.status(400).json({ code: 'NO_TOURNAMENT_IN_SCOREBOARD', message: 'Kein Turnier im Scoreboard gesetzt.' });
  }
  try {
    const desired = completed === undefined ? true : Boolean(completed);
    await setTournamentCompletionStatus(snapshot.tournamentId, desired);
    const nextState = setTournamentCompleted(desired);
    res.json(nextState);
  } catch (error) {
    console.error('Turnierstatus konnte nicht gesetzt werden:', error);
    res.status(500).json({ code: 'TOURNAMENT_STATUS_SET_FAILED', message: 'Turnierstatus konnte nicht gesetzt werden.' });
  }
});

router.post('/schedule/select', async (req, res) => {
  const { tournamentId, scheduleCode } = req.body ?? {};

  const numericId = Number(tournamentId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return res.status(400).json({ code: 'INVALID_TOURNAMENT_ID', message: 'Ungültige Turnier-ID.' });
  }

  const code = String(scheduleCode ?? '').trim();
  if (!code) {
    return res.status(400).json({ code: 'INVALID_MATCH_CODE', message: 'Ungültiger Spielcode.' });
  }

  try {
    const tournament = await getTournament(numericId);
    if (!tournament) {
      return res.status(404).json({ code: 'TOURNAMENT_NOT_FOUND', message: 'Turnier nicht gefunden.' });
    }

    const scheduleEntries = await getTournamentSchedule(tournament.id);
    const match = scheduleEntries.find((entry) => entry.code === code);

    if (!match) {
      return res.status(404).json({ code: 'SCHEDULE_MATCH_NOT_FOUND', message: 'Spiel konnte im Spielplan nicht gefunden werden.' });
    }

    const homePlayers = match.home?.teamId ? await listPlayersByTeam(match.home.teamId) : [];
    const awayPlayers = match.away?.teamId ? await listPlayersByTeam(match.away.teamId) : [];

    clearScoreboardTicker();
    const nextState = applyScheduleMatchSelection({
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      phase: match.phase,
      stageLabel: match.stage_label,
      scheduleCode: match.code,
      home: match.home,
      away: match.away,
      homePlayers,
      awayPlayers,
      tournamentCompleted: Boolean(tournament.is_completed)
    });

    res.json({
      scoreboard: nextState,
      match: {
        code: match.code,
        phase: match.phase,
        stage_label: match.stage_label,
        result: match.result,
        home: match.home,
        away: match.away
      }
    });
  } catch (error) {
    console.error('Spielplan-Match konnte nicht ausgewählt werden:', error);
    res.status(500).json({ code: 'SCHEDULE_MATCH_SELECT_FAILED', message: 'Spielplan-Match konnte nicht ausgewählt werden.' });
  }
});

router.get('/standings', async (_req, res) => {
  try {
    const snapshot = getScoreboardState();
    if (!snapshot.tournamentId || snapshot.stageType !== 'group' || !snapshot.stageLabel) {
      return res.json({
        standings: [],
        tournamentId: snapshot.tournamentId,
        tournamentName: snapshot.tournamentName,
        stageLabel: snapshot.stageLabel,
        recordedGamesCount: 0
      });
    }

    const { standings, recordedGamesCount } = await computeGroupStandings(snapshot.tournamentId, snapshot.stageLabel, { currentSnapshot: snapshot });
    res.json({
      standings,
      tournamentId: snapshot.tournamentId,
      tournamentName: snapshot.tournamentName,
      stageLabel: snapshot.stageLabel,
      recordedGamesCount
    });
  } catch (error) {
    console.error('Tabelle konnte nicht berechnet werden:', error);
    res.status(500).json({ code: 'STANDINGS_CALCULATION_FAILED', message: 'Tabelle konnte nicht berechnet werden.' });
  }
});

router.get('/structure', async (_req, res) => {
  try {
    const snapshot = getScoreboardState();
    if (!snapshot.tournamentId) {
      return res.json({
        tournamentId: null,
        tournamentName: snapshot.tournamentName ?? '',
        structure: null
      });
    }

    const structure = await getTournamentStructureDetails(snapshot.tournamentId);
    if (!structure) {
      return res.status(404).json({ code: 'TOURNAMENT_STRUCTURE_NOT_FOUND', message: 'Turnierstruktur nicht gefunden.' });
    }

    res.json({
      tournamentId: snapshot.tournamentId,
      tournamentName: snapshot.tournamentName || structure.tournament?.name || '',
      structure
    });
  } catch (error) {
    console.error('Turnierstruktur konnte nicht geladen werden:', error);
    res.status(500).json({ code: 'TOURNAMENT_STRUCTURE_LOAD_FAILED', message: 'Turnierstruktur konnte nicht geladen werden.' });
  }
});

router.post('/finish', (_req, res) => {
  try {
    pauseTimer();
    clearScoreboardTicker();
    markGameFinished();
    const snapshot = getScoreboardState();
    // Bei KO-Unentschieden geht es in die Verlängerung – dann kein Schluss-Signal.
    if (snapshot.isFinished) {
      triggerAudioEvent('game_end', {
        teamA: snapshot.teamAName,
        teamB: snapshot.teamBName,
        scoreA: snapshot.scoreA,
        scoreB: snapshot.scoreB
      }).catch((error) => {
        console.error('Audio-Trigger (game_end) fehlgeschlagen:', error);
      });
    }
    res.json(snapshot);
  } catch (error) {
    console.error('Spiel konnte nicht beendet werden:', error);
    res.status(500).json({ code: 'GAME_FINISH_FAILED', message: 'Spiel konnte nicht beendet werden.' });
  }
});

router.post('/save', async (_req, res) => {
  try {
    const snapshot = getScoreboardState();
    if (snapshot.shootout && !evaluateShootout(snapshot.shootout).decided) {
      return res.status(409).json({ code: 'SHOOTOUT_UNDECIDED', message: 'Das Freiwurf-Stechen ist noch nicht entschieden.' });
    }
    if (snapshot.freeThrows && !snapshot.freeThrows.status.done) {
      return res.status(409).json({ code: 'FREE_THROWS_OPEN', message: 'Es sind noch Freiwürfe offen.' });
    }
    if (['knockout', 'placement'].includes(snapshot.stageType) && (snapshot.scoreA ?? 0) === (snapshot.scoreB ?? 0)) {
      return res.status(409).json({ code: 'KNOCKOUT_DRAW', message: 'Unentschieden im KO-Spiel – bitte Verlängerung bzw. Freiwurf-Stechen durchführen.' });
    }
    if (snapshot.savedGameId) {
      await deleteGame(snapshot.savedGameId);
    }
    const savedGame = await saveGame(snapshot);
    markGameSaved(savedGame?.id ?? null);
    bumpScheduleVersion();
    res.json(savedGame);
  } catch (error) {
    console.error('Spiel konnte nicht gespeichert werden:', error);
    res.status(500).json({ code: 'GAME_SAVE_FAILED', message: 'Spiel konnte nicht gespeichert werden.' });
  }
});

const shootoutAction = (action) => (req, res) => {
  try {
    res.json(action(req.body ?? {}));
  } catch (error) {
    if (error instanceof ShootoutError) {
      return res.status(409).json({ code: error.code, message: error.message });
    }
    console.error('Freiwurf-Stechen fehlgeschlagen:', error);
    res.status(500).json({ code: 'SHOOTOUT_FAILED', message: 'Freiwurf-Stechen konnte nicht aktualisiert werden.' });
  }
};

router.post('/shootout/start', shootoutAction((body) => startShootout({ firstTeam: body.firstTeam })));
router.post('/shootout/attempt', shootoutAction((body) => recordShootoutAttempt({ team: body.team, playerId: body.playerId, hit: body.hit === true })));
router.post('/shootout/undo', shootoutAction(() => undoShootoutAttempt()));
router.post('/shootout/cancel', shootoutAction(() => cancelShootout()));

const overtimeAction = (action) => (_req, res) => {
  try {
    res.json(action());
  } catch (error) {
    if (error instanceof OvertimeError) {
      return res.status(409).json({ code: error.code, message: error.message });
    }
    console.error('Verlängerung fehlgeschlagen:', error);
    res.status(500).json({ code: 'OVERTIME_FAILED', message: 'Verlängerung konnte nicht aktualisiert werden.' });
  }
};

router.post('/overtime/start', overtimeAction(() => startOvertime()));
router.post('/overtime/cancel', overtimeAction(() => cancelOvertime()));

const FREE_THROW_INPUT_ERRORS = ['INVALID_TEAM_SIDE', 'FREE_THROWS_INVALID_TOTAL', 'PLAYER_NOT_IN_TEAM'];

const freeThrowAction = (action) => (req, res) => {
  try {
    res.json(action(req.body ?? {}));
  } catch (error) {
    if (error instanceof FreeThrowError) {
      return res.status(FREE_THROW_INPUT_ERRORS.includes(error.code) ? 400 : 409).json({ code: error.code, message: error.message });
    }
    console.error('Freiwürfe fehlgeschlagen:', error);
    res.status(500).json({ code: 'FREE_THROWS_FAILED', message: 'Freiwürfe konnten nicht aktualisiert werden.' });
  }
};

router.post('/freethrows/start', freeThrowAction((body) => startFreeThrows({ team: body.team, playerId: body.playerId, total: body.total })));
router.post('/freethrows/shooter', freeThrowAction((body) => setFreeThrowShooter({ playerId: body.playerId })));
router.post('/freethrows/attempt', freeThrowAction((body) => recordFreeThrow({ hit: body.hit === true, ...('playerId' in body ? { playerId: body.playerId } : {}) })));
router.post('/freethrows/undo', freeThrowAction(() => undoFreeThrow()));
router.post('/freethrows/close', freeThrowAction(() => closeFreeThrows()));

router.post('/game/clear', (_req, res) => {
  try {
    res.json(clearGame());
  } catch (error) {
    console.error('Spiel konnte nicht zurückgesetzt werden:', error);
    res.status(500).json({ code: 'GAME_CLEAR_FAILED', message: 'Spiel konnte nicht zurückgesetzt werden.' });
  }
});

router.post('/game/new', (_req, res) => {
  try {
    const freshState = resetGame();
    res.json(freshState);
  } catch (error) {
    console.error('Neues Spiel konnte nicht vorbereitet werden:', error);
    res.status(500).json({ code: 'GAME_PREPARE_FAILED', message: 'Neues Spiel konnte nicht vorbereitet werden.' });
  }
});

router.get('/history', async (_req, res) => {
  try {
    const games = await listGames();
    res.json(games);
  } catch (error) {
    console.error('Historie konnte nicht geladen werden:', error);
    res.status(500).json({ code: 'GAME_HISTORY_LOAD_FAILED', message: 'Historie konnte nicht geladen werden.' });
  }
});

router.get('/history/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ code: 'INVALID_GAME_ID', message: 'Ungültige Spiel-ID.' });
  }

  try {
    const game = await getGame(id);
    if (!game) {
      return res.status(404).json({ code: 'GAME_NOT_FOUND', message: 'Spiel nicht gefunden.' });
    }
    res.json(game);
  } catch (error) {
    console.error('Spiel konnte nicht geladen werden:', error);
    res.status(500).json({ code: 'GAME_LOAD_FAILED', message: 'Spiel konnte nicht geladen werden.' });
  }
});

router.put('/history/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ code: 'INVALID_GAME_ID', message: 'Ungültige Spiel-ID.' });
  }

  const {
    team_a,
    team_b,
    score_a,
    score_b,
    extra_seconds,
    extra_elapsed_seconds,
    penalties
  } = req.body ?? {};

  const patch = {};

  if (team_a !== undefined) {
    const trimmed = String(team_a).trim();
    if (!trimmed) {
      return res.status(400).json({ code: 'TEAM_A_NAME_REQUIRED', message: 'team_a darf nicht leer sein.' });
    }
    patch.team_a = trimmed;
  }

  if (team_b !== undefined) {
    const trimmed = String(team_b).trim();
    if (!trimmed) {
      return res.status(400).json({ code: 'TEAM_B_NAME_REQUIRED', message: 'team_b darf nicht leer sein.' });
    }
    patch.team_b = trimmed;
  }

  if (score_a !== undefined) {
    const numeric = Number(score_a);
    if (!Number.isFinite(numeric) || numeric < 0) {
      return res.status(400).json({ code: 'INVALID_SCORE_A', message: 'score_a muss >= 0 sein.' });
    }
    patch.score_a = Math.trunc(numeric);
  }

  if (score_b !== undefined) {
    const numeric = Number(score_b);
    if (!Number.isFinite(numeric) || numeric < 0) {
      return res.status(400).json({ code: 'INVALID_SCORE_B', message: 'score_b muss >= 0 sein.' });
    }
    patch.score_b = Math.trunc(numeric);
  }

  if (extra_seconds !== undefined) {
    const numeric = Number(extra_seconds);
    if (!Number.isFinite(numeric) || numeric < 0) {
      return res.status(400).json({ code: 'INVALID_EXTRA_SECONDS', message: 'extra_seconds muss >= 0 sein.' });
    }
    patch.extra_seconds = Math.trunc(numeric);
  }

  if (extra_elapsed_seconds !== undefined) {
    const numeric = Number(extra_elapsed_seconds);
    if (!Number.isFinite(numeric) || numeric < 0) {
      return res.status(400).json({ code: 'INVALID_EXTRA_ELAPSED_SECONDS', message: 'extra_elapsed_seconds muss >= 0 sein.' });
    }
    patch.extra_elapsed_seconds = Math.trunc(numeric);
  }

  if (penalties !== undefined) {
    if (typeof penalties !== 'object' || penalties === null) {
      return res.status(400).json({ code: 'INVALID_PENALTIES', message: 'penalties muss ein Objekt sein.' });
    }
    patch.penalties = penalties;
  }

  try {
    const updatedGame = await updateGame(id, patch);
    if (!updatedGame) {
      return res.status(404).json({ code: 'GAME_NOT_FOUND', message: 'Spiel nicht gefunden.' });
    }
    bumpScheduleVersion();
    res.json(updatedGame);
  } catch (error) {
    console.error('Spiel konnte nicht aktualisiert werden:', error);
    res.status(500).json({ code: 'GAME_UPDATE_FAILED', message: 'Spiel konnte nicht aktualisiert werden.' });
  }
});

router.delete('/history/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ code: 'INVALID_GAME_ID', message: 'Ungültige Spiel-ID.' });
  }

  try {
    const deleted = await deleteGame(id);
    if (!deleted) {
      return res.status(404).json({ code: 'GAME_NOT_FOUND', message: 'Spiel nicht gefunden.' });
    }
    bumpScheduleVersion();
    res.status(204).end();
  } catch (error) {
    console.error('Spiel konnte nicht gelöscht werden:', error);
    res.status(500).json({ code: 'GAME_DELETE_FAILED', message: 'Spiel konnte nicht gelöscht werden.' });
  }
});

router.post('/penalties', (req, res) => {
  const { team, name, seconds, playerId, description, freeThrows = 0 } = req.body ?? {};

  if (!team || !['a', 'b', 'A', 'B'].includes(team)) {
    return res.status(400).json({ code: 'INVALID_TEAM_SIDE', message: 'Ungültiges Team. Erlaubt sind \"A\" oder \"B\".' });
  }

  const freeThrowCount = Number(freeThrows);
  if (![0, 1, 2].includes(freeThrowCount)) {
    return res.status(400).json({ code: 'FREE_THROWS_INVALID_TOTAL', message: 'freeThrows muss 0, 1 oder 2 sein.' });
  }

  if (!Number.isFinite(Number(seconds)) || Number(seconds) <= 0) {
    return res.status(400).json({ code: 'SECONDS_MUST_BE_POSITIVE', message: 'seconds muss größer als 0 sein.' });
  }

  let resolvedPlayerId = null;
  if (playerId !== undefined && playerId !== null && playerId !== '') {
    const parsedPlayerId = Number(playerId);
    if (!Number.isInteger(parsedPlayerId) || parsedPlayerId <= 0) {
      return res.status(400).json({ code: 'INVALID_PLAYER_ID', message: 'Ungültige Spieler-ID.' });
    }
    const state = getScoreboardState();
    const teamKey = String(team).toLowerCase() === 'b' ? 'b' : 'a';
    const roster = teamKey === 'b' ? state.players?.b ?? [] : state.players?.a ?? [];
    const exists = roster.some((player) => player.playerId === parsedPlayerId);
    if (!exists) {
      return res.status(400).json({ code: 'PLAYER_NOT_IN_TEAM', message: 'Spieler gehört nicht zum ausgewählten Team.' });
    }
    resolvedPlayerId = parsedPlayerId;
  }

  const label = typeof name === 'string' && name.trim().length > 0 ? name.trim() : undefined;
  const nextState = addPenalty(team, label, Number(seconds), {
    playerId: resolvedPlayerId,
    description
  });
  if (freeThrowCount === 0) {
    return res.json(nextState);
  }
  const { skipped, state } = awardFreeThrowsForPenalty(team, freeThrowCount);
  res.json({ ...state, freeThrowsSkipped: skipped });
});

router.delete('/penalties/:id', (req, res) => {
  const { id } = req.params;
  const nextState = removePenalty(id);
  res.json(nextState);
});

router.post('/halftime', (req, res) => {
  const { seconds } = req.body ?? {};

  if (!Number.isFinite(Number(seconds)) || Number(seconds) < 0) {
    return res.status(400).json({ code: 'SECONDS_MUST_BE_NON_NEGATIVE', message: 'seconds muss >= 0 sein.' });
  }

  const nextState = setHalftimeSeconds(Number(seconds));
  res.json(nextState);
});

router.post('/extra-time', (req, res) => {
  const { seconds } = req.body ?? {};

  if (!Number.isFinite(Number(seconds)) || Number(seconds) < 0) {
    return res.status(400).json({ code: 'SECONDS_MUST_BE_NON_NEGATIVE', message: 'seconds muss >= 0 sein.' });
  }

  const nextState = setExtraSeconds(Number(seconds));
  res.json(nextState);
});

router.post('/halftime/pause', (req, res) => {
  const { seconds } = req.body ?? {};

  if (!Number.isFinite(Number(seconds)) || Number(seconds) < 0) {
    return res.status(400).json({ code: 'SECONDS_MUST_BE_NON_NEGATIVE', message: 'seconds muss >= 0 sein.' });
  }

  const nextState = setHalftimePauseSeconds(Number(seconds));
  res.json(nextState);
});

export default router;
