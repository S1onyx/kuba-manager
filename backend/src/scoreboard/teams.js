import {
  getState,
  notifySubscribers,
  snapshotState,
  normalizeGroupStageLabel,
  resetPenaltyIds,
  resetScoreEventIds,
  setTeamPlayers,
  refreshTeamTotals,
  DEFAULT_DURATION_SECONDS
} from './stateStore.js';

export function setTeams({
  teamAName,
  teamBName,
  teamAId,
  teamBId,
  teamAPlayers,
  teamBPlayers
}) {
  const state = getState();
  const previousTeamAId = state.teamAId;
  const previousTeamBId = state.teamBId;
  const previousTeamAName = state.teamAName;
  const previousTeamBName = state.teamBName;
  let changed = false;
  let teamAIdChanged = false;
  let teamBIdChanged = false;
  let teamANameChanged = false;
  let teamBNameChanged = false;

  if (teamAId !== undefined) {
    const normalized = teamAId === null || teamAId === '' ? null : Number(teamAId);
    const sanitized = normalized !== null && Number.isInteger(normalized) && normalized > 0 ? normalized : null;
    if (state.teamAId !== sanitized) {
      state.teamAId = sanitized;
      changed = true;
      teamAIdChanged = true;
    }
  }

  if (typeof teamAName === 'string') {
    const trimmed = teamAName.trim();
    if (trimmed.length > 0 && trimmed !== state.teamAName) {
      state.teamAName = trimmed;
      changed = true;
      teamANameChanged = true;
    }
  }

  if (teamBId !== undefined) {
    const normalized = teamBId === null || teamBId === '' ? null : Number(teamBId);
    const sanitized = normalized !== null && Number.isInteger(normalized) && normalized > 0 ? normalized : null;
    if (state.teamBId !== sanitized) {
      state.teamBId = sanitized;
      changed = true;
      teamBIdChanged = true;
    }
  }

  if (typeof teamBName === 'string') {
    const trimmed = teamBName.trim();
    if (trimmed.length > 0 && trimmed !== state.teamBName) {
      state.teamBName = trimmed;
      changed = true;
      teamBNameChanged = true;
    }
  }

  const hasTeamAPlayers = teamAPlayers !== undefined;
  const hasTeamBPlayers = teamBPlayers !== undefined;

  if (hasTeamAPlayers) {
    const rosterArray = Array.isArray(teamAPlayers) ? teamAPlayers : [];
    const shouldReset = teamAIdChanged || rosterArray.length === 0;
    setTeamPlayers('a', rosterArray, { teamName: state.teamAName, resetStats: shouldReset });
    changed = true;
  } else if (teamAIdChanged) {
    setTeamPlayers('a', [], { teamName: state.teamAName, resetStats: true });
    changed = true;
  } else if (teamANameChanged && previousTeamAName !== state.teamAName) {
    refreshTeamTotals('a');
    changed = true;
  }

  if (hasTeamBPlayers) {
    const rosterArray = Array.isArray(teamBPlayers) ? teamBPlayers : [];
    const shouldReset = teamBIdChanged || rosterArray.length === 0;
    setTeamPlayers('b', rosterArray, { teamName: state.teamBName, resetStats: shouldReset });
    changed = true;
  } else if (teamBIdChanged) {
    setTeamPlayers('b', [], { teamName: state.teamBName, resetStats: true });
    changed = true;
  } else if (teamBNameChanged && previousTeamBName !== state.teamBName) {
    refreshTeamTotals('b');
    changed = true;
  }

  if (teamAIdChanged || teamBIdChanged) {
    state.penalties = {
      a: [],
      b: []
    };
    resetPenaltyIds();
    resetScoreEventIds();
    state.scoringLog = [];
    state.penaltyLog = [];
  }

  if (changed) {
    if (state.scheduleCode) {
      state.scheduleCode = null;
    }
    notifySubscribers();
  }

  return snapshotState();
}

export function setMatchContext(
  { tournamentId, tournamentName, stageType, stageLabel, tournamentCompleted },
  options = {}
) {
  const state = getState();
  const normalizedId = tournamentId != null && tournamentId !== '' ? Number(tournamentId) : null;
  if (normalizedId !== null && (!Number.isInteger(normalizedId) || normalizedId <= 0)) {
    throw new Error('Invalid tournamentId');
  }

  const normalizedStageType = stageType ? String(stageType) : null;
  if (normalizedStageType && !['group', 'knockout', 'placement'].includes(normalizedStageType)) {
    throw new Error('Invalid stageType');
  }

  const normalizedLabel = stageLabel ? String(stageLabel).trim() : '';
  let finalLabel = normalizedLabel;
  if (normalizedStageType === 'group') {
    finalLabel = normalizeGroupStageLabel(normalizedLabel);
  } else if (normalizedStageType) {
    finalLabel = normalizedLabel;
  } else {
    finalLabel = '';
  }

  if (normalizedStageType === 'group' && !finalLabel) {
    throw new Error('Invalid group label');
  }

  state.tournamentId = normalizedId;
  state.tournamentName = normalizedId ? (tournamentName ?? '') : '';
  state.stageType = normalizedStageType;
  state.stageLabel = normalizedStageType ? finalLabel : '';
  state.tournamentCompleted = Boolean(tournamentCompleted) && Boolean(normalizedId);

  if (!options.preserveScheduleCode && state.scheduleCode) {
    state.scheduleCode = null;
  }

  notifySubscribers();
  return snapshotState();
}

function resolveDisplayName(entry, fallbackLabel, defaultName) {
  if (!entry) {
    return fallbackLabel || defaultName;
  }

  if (entry.teamName) {
    return entry.teamName;
  }

  if (entry.placeholder) {
    return entry.placeholder;
  }

  if (entry.label) {
    return entry.label;
  }

  if (fallbackLabel) {
    return fallbackLabel;
  }

  return defaultName;
}

export function applyScheduleMatchSelection({
  tournamentId,
  tournamentName,
  phase,
  stageLabel,
  scheduleCode,
  home,
  away,
  homePlayers = [],
  awayPlayers = [],
  tournamentCompleted = false
}) {
  const state = getState();
  const normalizedTournamentId =
    tournamentId != null && tournamentId !== '' ? Number(tournamentId) : null;

  state.tournamentId =
    normalizedTournamentId !== null && Number.isInteger(normalizedTournamentId) && normalizedTournamentId > 0
      ? normalizedTournamentId
      : null;
  state.tournamentName = state.tournamentId ? tournamentName ?? '' : '';

  const normalizedPhase = phase && ['group', 'knockout', 'placement'].includes(phase) ? phase : null;
  state.stageType = normalizedPhase;

  if (normalizedPhase === 'group') {
    const labelSource = stageLabel ?? home?.metadata?.group ?? away?.metadata?.group ?? '';
    state.stageLabel = normalizeGroupStageLabel(labelSource);
  } else if (normalizedPhase) {
    state.stageLabel = stageLabel ? String(stageLabel).trim() : '';
  } else {
    state.stageLabel = '';
  }

  state.teamAId = home?.teamId ?? null;
  state.teamAName = resolveDisplayName(home, home?.label, 'Team A');

  state.teamBId = away?.teamId ?? null;
  state.teamBName = resolveDisplayName(away, away?.label, 'Team B');

  setTeamPlayers('a', homePlayers, { teamName: state.teamAName });
  setTeamPlayers('b', awayPlayers, { teamName: state.teamBName });

  state.scheduleCode = scheduleCode ?? null;
  state.tournamentCompleted = Boolean(tournamentCompleted);

  state.scoreA = 0;
  state.scoreB = 0;
  state.shootout = null;
  state.overtime = null;
  state.halftime = null;
  state.isFinished = false;
  state.savedGameId = null;
  state.savedSignature = null;
  state.durationSeconds = DEFAULT_DURATION_SECONDS;
  state.remainingSeconds = DEFAULT_DURATION_SECONDS;
  state.isRunning = false;
  state.currentHalf = 1;
  state.halftimeTriggered = false;
  state.isHalftimeBreak = false;
  state.halftimePauseRemaining = state.halftimePauseSeconds;
  state.extraElapsedSeconds = 0;
  state.isExtraTime = false;
  state.penalties = {
    a: [],
    b: []
  };
  resetPenaltyIds();
  resetScoreEventIds();
  state.scoringLog = [];
  state.penaltyLog = [];
  state.tournamentCompleted = false;

  notifySubscribers();
  return snapshotState();
}
