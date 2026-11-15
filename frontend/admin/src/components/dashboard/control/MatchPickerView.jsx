import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useDashboard } from '../../../context/DashboardContext.jsx';
import { hasActiveMatch } from '../../../utils/gameStatus.js';
import ScheduleIntegrationCard from './ScheduleIntegrationCard.jsx';
import TeamSelectionCard from './TeamSelectionCard.jsx';
import TestGameStarterCard from './TestGameStarterCard.jsx';

const matchIdentity = (scoreboard) =>
  [scoreboard?.teamAId, scoreboard?.teamBId, scoreboard?.scheduleCode, scoreboard?.teamAName, scoreboard?.teamBName].join('|');

export default function MatchPickerView({ onMatchStarted }) {
  const { t } = useTranslation();
  const {
    scoreboard: { scoreboard }
  } = useDashboard();
  // "Match wechseln" öffnet diese Ansicht, auch wenn das alte Match noch aktiv ist -
  // nur eine echte Änderung ggü. dem Stand beim Öffnen soll zurück zur Steuerung springen.
  const openedWithRef = useRef(matchIdentity(scoreboard));

  useEffect(() => {
    const current = matchIdentity(scoreboard);
    if (hasActiveMatch(scoreboard) && current !== openedWithRef.current) onMatchStarted();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoreboard?.teamAId, scoreboard?.teamBId, scoreboard?.scheduleCode, scoreboard?.teamAName, scoreboard?.teamBName]);

  return (
    <div className="tab-container">
      <header style={{ display: 'grid', gap: '0.35rem' }}>
        <h2 style={{ margin: 0 }}>{t('control.picker.title')}</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>{t('control.picker.description')}</p>
      </header>
      <ScheduleIntegrationCard />
      <TeamSelectionCard />
      <TestGameStarterCard />
    </div>
  );
}
