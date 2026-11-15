import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import PanelCard from '../common/PanelCard.jsx';
import TournamentScopeSelect from '../common/TournamentScopeSelect.jsx';
import TeamRosterList from '../common/TeamRosterList.jsx';
import { useDashboard } from '../../context/DashboardContext.jsx';

export default function TeamsTab() {
  const { t } = useTranslation();
  const {
    teams: {
      teams,
      teamsLoading,
      teamsError,
      teamCreateName,
      teamEdits,
      setTeamCreateName,
      handleTeamCreateSubmit,
      startTeamEdit,
      handleTeamEditChange,
      cancelTeamEdit,
      handleTeamSave,
      handleTeamDelete
    },
    players: { playersByTeam }
  } = useDashboard();
  const [expandedTeamId, setExpandedTeamId] = useState(null);

  return (
    <div className="tab-container">
      <TournamentScopeSelect />
      <PanelCard
        title={t('teams.organizeTitle')}
        description={t('teams.organizeDescription')}
      >
        <form
          onSubmit={handleTeamCreateSubmit}
          style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}
        >
          <input
            value={teamCreateName}
            onChange={(event) => setTeamCreateName(event.target.value)}
            placeholder={t('teams.namePlaceholder')}
            style={{ flex: '1 1 260px' }}
          />
          <button type="submit">{t('teams.create')}</button>
        </form>
      </PanelCard>

      <PanelCard
        title={t('teams.listTitle')}
        description={t('teams.listDescription')}
      >
        {teamsLoading ? (
          <p style={{ margin: 0 }}>{t('teams.loading')}</p>
        ) : teamsError ? (
          <p style={{ margin: 0, color: 'var(--warning)' }}>{teamsError}</p>
        ) : teams.length === 0 ? (
          <p style={{ margin: 0 }}>{t('teams.empty')}</p>
        ) : (
          <div style={{ display: 'grid', gap: '0.9rem' }}>
            {teams.map((team) => {
              const edit = teamEdits[team.id];
              const isEditing = Boolean(edit);
              const expanded = expandedTeamId === team.id;
              return (
                <div key={team.id} style={{ display: 'grid', gap: '0.5rem' }}>
                  <article className="card-item--flat">
                    {isEditing ? (
                      <input
                        value={edit.name}
                        onChange={(event) => handleTeamEditChange(team.id, event.target.value)}
                        style={{ flex: '1 1 auto' }}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setExpandedTeamId(expanded ? null : team.id)}
                        style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}
                      >
                        <strong>{team.name}</strong>
                        <span style={{ marginLeft: '0.5rem', opacity: 0.6, fontSize: '0.85rem' }}>
                          {expanded ? '▲' : '▼'} {t('teams.rosterToggle', { count: (playersByTeam.get(String(team.id)) ?? []).length })}
                        </span>
                      </button>
                    )}
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {isEditing ? (
                        <>
                          <button type="button" onClick={() => handleTeamSave(team.id)}>
                            {t('common.save')}
                          </button>
                          <button type="button" onClick={() => cancelTeamEdit(team.id)}>
                            {t('common.cancel')}
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => startTeamEdit(team)}>
                            {t('common.edit')}
                          </button>
                          <button
                            type="button"
                            className="btn-danger"
                            onClick={() => handleTeamDelete(team.id)}
                          >
                            {t('common.delete')}
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                  {expanded ? (
                    <div className="card-item" style={{ padding: '0.75rem 1rem' }}>
                      <TeamRosterList players={playersByTeam.get(String(team.id)) ?? []} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </PanelCard>
    </div>
  );
}
