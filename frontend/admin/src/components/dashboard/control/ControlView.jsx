import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDashboard } from '../../../context/DashboardContext.jsx';
import useKeyboardShortcuts from '../../../hooks/useKeyboardShortcuts.js';
import GameStatusBar from './GameStatusBar.jsx';
import TimerControlCard from './TimerControlCard.jsx';
import ScoreControlCard from './ScoreControlCard.jsx';
import PenaltyManagerCard from './PenaltyManagerCard.jsx';
import FreeThrowCard from './FreeThrowCard.jsx';
import OvertimeCard from './OvertimeCard.jsx';
import ShootoutCard from './ShootoutCard.jsx';
import TeamSelectionCard from './TeamSelectionCard.jsx';
import DisplaySettingsCard from './DisplaySettingsCard.jsx';

export default function ControlView({ onChangeMatch }) {
  const { t } = useTranslation();
  const {
    scoreboard: { scoreboard, handleStart, handlePause, handleNewGame },
    history,
    ui
  } = useDashboard();
  const [renameOpen, setRenameOpen] = useState(false);

  const bindings = useMemo(
    () => ({
      Space: () => (scoreboard?.isRunning ? handlePause() : handleStart()),
      KeyN: () =>
        handleNewGame({
          onReset: () => {
            history.loadHistory();
            ui.setActiveTab('control');
          }
        })
    }),
    [scoreboard?.isRunning, handleStart, handlePause, handleNewGame, history, ui]
  );
  useKeyboardShortcuts(bindings);

  return (
    <div className="tab-container" style={{ gap: '0.9rem' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn-subtle" onClick={onChangeMatch}>
          {t('control.changeMatch')}
        </button>
      </div>
      <GameStatusBar />
      <div className="control-row">
        <TimerControlCard />
        <ScoreControlCard />
      </div>
      <div className="control-row">
        <PenaltyManagerCard />
        <FreeThrowCard />
        <OvertimeCard />
        <ShootoutCard />
      </div>
      <button type="button" className="btn-subtle" onClick={() => setRenameOpen((open) => !open)} style={{ justifySelf: 'start' }}>
        {t('control.teamSelection.toggleRename')}
      </button>
      {renameOpen ? <TeamSelectionCard /> : null}
      <DisplaySettingsCard />
    </div>
  );
}
