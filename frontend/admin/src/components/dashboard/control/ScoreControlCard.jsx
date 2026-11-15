import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { POINT_OPTIONS } from '../../../constants/dashboard.js';
import PanelCard from '../../common/PanelCard.jsx';
import TeamRosterList from '../../common/TeamRosterList.jsx';
import { useDashboard } from '../../../context/DashboardContext.jsx';

export default function ScoreControlCard() {
  const { t } = useTranslation();
  const {
    scoreboard: {
      scoreboard,
      selectedScorer,
      manualScores,
      handleScore,
      handleManualScoreChange,
      handleManualScoreSubmit,
      handleResetScores,
      handleRemoveScoreEvent
    },
    scoreboardState: { setSelectedScorer }
  } = useDashboard();
  const [expandedTeam, setExpandedTeam] = useState(null);
  const [logOpen, setLogOpen] = useState(false);
  const scoringLog = scoreboard.scoringLog ?? [];

  return (
    <PanelCard
      title={t('control.score.title')}
      description={t('control.score.description')}
      compact
    >
      <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', justifyContent: 'center', textAlign: 'center' }}>
        {['a', 'b'].map((teamKey) => {
          const isA = teamKey === 'a';
          const teamName = isA ? scoreboard.teamAName : scoreboard.teamBName;
          const score = isA ? scoreboard.scoreA : scoreboard.scoreB;
          return (
            <div
              key={teamKey}
              style={{
                minWidth: 'min(220px, 100%)',
                flex: '1 1 220px',
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(8, 20, 35, 0.55)',
                border: '1px solid rgba(255,255,255,0.08)',
                display: 'grid',
                gap: '0.85rem'
              }}
            >
              <header style={{ display: 'grid', gap: '0.2rem' }}>
                <span style={{ fontSize: '0.78rem', letterSpacing: '0.12em', opacity: 0.65 }}>
                  {teamKey === 'a' ? t('common.teamA') : t('common.teamB')}
                </span>
                <button
                  type="button"
                  onClick={() => setExpandedTeam((current) => (current === teamKey ? null : teamKey))}
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'center' }}
                >
                  <strong style={{ fontSize: '1.1rem' }}>
                    {teamName}: {score}
                  </strong>
                  <span style={{ marginLeft: '0.4rem', opacity: 0.6, fontSize: '0.85rem' }}>
                    {expandedTeam === teamKey ? '▲' : '▼'}
                  </span>
                </button>
                {expandedTeam === teamKey ? <TeamRosterList players={scoreboard.players?.[teamKey] ?? []} /> : null}
              </header>

              <label style={{ display: 'grid', gap: '0.3rem' }}>
                {t('control.score.scorerLabel')}
                <select
                  value={selectedScorer[teamKey]}
                  onChange={(event) =>
                    setSelectedScorer((prev) => ({ ...prev, [teamKey]: event.target.value }))
                  }
                >
                  <option value="">{t('control.score.wholeTeam')}</option>
                  {(scoreboard.players?.[teamKey] ?? []).map((player) => (
                    <option
                      key={player.id ?? player.playerId ?? player.name}
                      value={player.playerId ?? ''}
                    >
                      {player.displayName ?? player.name}
                    </option>
                  ))}
                </select>
              </label>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                {POINT_OPTIONS.map((value) => (
                  <button
                    key={`${teamKey}-${value}`}
                    type="button"
                    onClick={() => handleScore(teamKey, value)}
                  >
                    +{value}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                {POINT_OPTIONS.map((value) => (
                  <button
                    key={`${teamKey}-minus-${value}`}
                    type="button"
                    onClick={() => handleScore(teamKey, -value)}
                  >
                    -{value}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  handleManualScoreSubmit(teamKey);
                }}
                style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', justifyContent: 'center' }}
              >
                <input
                  type="number"
                  min="0"
                  value={manualScores[teamKey]}
                  onChange={(event) => handleManualScoreChange(teamKey, event.target.value)}
                  style={{ width: '5rem' }}
                />
                <button type="submit">{t('control.score.set')}</button>
              </form>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button type="button" onClick={handleResetScores}>
          {t('control.score.reset')}
        </button>
      </div>

      <div style={{ display: 'grid', gap: '0.5rem' }}>
        <button type="button" className="btn-subtle" onClick={() => setLogOpen((open) => !open)} style={{ justifySelf: 'center' }}>
          {logOpen ? '▲ ' : '▼ '}
          {t('control.score.logToggle', { count: scoringLog.length })}
        </button>
        {logOpen ? (
          scoringLog.length === 0 ? (
            <p style={{ margin: 0, textAlign: 'center', opacity: 0.7, fontSize: '0.85rem' }}>
              {t('control.score.logEmpty')}
            </p>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '0.35rem', fontSize: '0.85rem' }}>
              {[...scoringLog].reverse().map((event) => (
                <li
                  key={event.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    padding: '0.35rem 0.6rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(12, 28, 48, 0.6)',
                    border: '1px solid rgba(255,255,255,0.08)'
                  }}
                >
                  <span style={{ opacity: 0.9 }}>
                    {event.teamName} {event.points > 0 ? `+${event.points}` : event.points}
                    {event.playerName ? ` · ${event.playerName}` : ''}
                    {' · '}
                    {new Date(event.timestamp).toLocaleTimeString()}
                  </span>
                  <button
                    type="button"
                    className="btn-subtle"
                    onClick={() => handleRemoveScoreEvent(event.id)}
                  >
                    {t('control.score.logRemove')}
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </div>
    </PanelCard>
  );
}
