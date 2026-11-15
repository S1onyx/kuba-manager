import {
  snapshotState,
  markGameSaved,
  getState,
  notifySubscribers,
  normalizeGroupStageLabel,
  bumpScheduleVersion,
  setTournamentCompleted,
  removeScoreEvent
} from './stateStore.js';
import { setDisplayView } from './display.js';
import { registerScoreboardSocket } from './socket.js';
import { setTeams, setMatchContext, applyScheduleMatchSelection } from './teams.js';
import { addPoints, setScoreAbsolute, resetScores } from './scoring.js';
import {
  setRemainingSeconds,
  setHalftimeSeconds,
  setHalftimePauseSeconds,
  setExtraSeconds,
  startTimer,
  pauseTimer,
  clearScoreboardTicker
} from './timer.js';
import { addPenalty, removePenalty } from './penalties.js';
import { clearGame, resetGame } from './reset.js';
import { startShootout, recordShootoutAttempt, undoShootoutAttempt, cancelShootout, ShootoutError } from './shootout.js';
import { startOvertime, cancelOvertime, OvertimeError } from './overtime.js';
import { needsOvertime } from './overtimeRules.js';
import {
  startFreeThrows,
  setFreeThrowShooter,
  recordFreeThrow,
  undoFreeThrow,
  closeFreeThrows,
  awardFreeThrowsForPenalty,
  FreeThrowError
} from './freeThrows.js';

export function getScoreboardState() {
  return snapshotState();
}

export function markGameFinished() {
  const state = getState();
  state.isFinished = true;
  // Auch "Spiel beenden" bei KO-Unentschieden führt in die Verlängerung.
  if (needsOvertime(state)) {
    startOvertime();
    return;
  }
  notifySubscribers();
}

export {
  registerScoreboardSocket,
  setTeams,
  setMatchContext,
  applyScheduleMatchSelection,
  addPoints,
  setScoreAbsolute,
  resetScores,
  setRemainingSeconds,
  setHalftimeSeconds,
  setHalftimePauseSeconds,
  setExtraSeconds,
  startTimer,
  pauseTimer,
  clearScoreboardTicker,
  addPenalty,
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
  normalizeGroupStageLabel,
  setDisplayView,
  bumpScheduleVersion,
  setTournamentCompleted,
  removeScoreEvent
};
