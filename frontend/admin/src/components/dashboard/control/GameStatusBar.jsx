import { useTranslation } from 'react-i18next';
import { useDashboard } from '../../../context/DashboardContext.jsx';
import { getSaveStatus } from '../../../utils/gameStatus.js';

const TONES = {
  needsSave: 'var(--warning)',
  changed: 'var(--warning)',
  blocked: 'var(--warning)',
  freeThrowsOpen: 'var(--warning)',
  saved: 'var(--success)'
};

// Ersetzt GameSaveBanner: gleicher Status, aber als schmale Leiste und inkl. Spiel
// beenden/neues Spiel (vorher doppelt in TimerControlCard).
export default function GameStatusBar() {
  const { t } = useTranslation();
  const {
    scoreboard: { scoreboard, handleSaveGame, handleFinishGame, handleNewGame },
    history,
    ui
  } = useDashboard();

  if (!scoreboard) return null;
  const status = getSaveStatus(scoreboard);
  const border = TONES[status];

  const saveAction =
    status === 'needsSave' || status === 'changed'
      ? { label: t(status === 'changed' ? 'control.saveBanner.resave' : 'control.saveBanner.save'), run: () => handleSaveGame({ onSaved: () => history.loadHistory() }) }
      : null;

  return (
    <section className="control-status-bar" style={border ? { borderColor: border } : undefined}>
      <div className="control-status-bar__info">
        {border ? <strong style={{ color: border }}>{t(`control.saveBanner.${status}Title`)}</strong> : null}
        <span>
          {scoreboard.teamAName} <strong>{scoreboard.scoreA} : {scoreboard.scoreB}</strong> {scoreboard.teamBName}
        </span>
      </div>
      <div className="control-status-bar__actions">
        {saveAction ? (
          <button type="button" className="btn-save-needed" onClick={saveAction.run}>
            {saveAction.label}
          </button>
        ) : status === 'saved' ? (
          <button type="button" disabled>
            {t('control.saveBanner.savedButton')}
          </button>
        ) : null}
        <button type="button" className="btn-danger" onClick={() => handleFinishGame()}>
          {t('control.timer.finishGame')}
        </button>
        <button
          type="button"
          onClick={() =>
            handleNewGame({
              onReset: () => {
                history.loadHistory();
                ui.setActiveTab('control');
              }
            })
          }
        >
          {t('control.timer.newGame')}
        </button>
      </div>
    </section>
  );
}
