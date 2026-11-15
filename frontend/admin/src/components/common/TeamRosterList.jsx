import { useTranslation } from 'react-i18next';

// Spielerliste eines Teams - Felder unterscheiden sich je Quelle (DB-Teams
// snake_case, Scoreboard-Roster camelCase), daher beide Varianten abgefangen.
export default function TeamRosterList({ players }) {
  const { t } = useTranslation();
  if (!players || players.length === 0) {
    return <p style={{ margin: 0, opacity: 0.7, fontSize: '0.85rem' }}>{t('teams.noPlayers')}</p>;
  }
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '0.3rem', fontSize: '0.88rem' }}>
      {players.map((player) => {
        const name = player.name ?? player.displayName ?? '';
        const jersey = player.jersey_number ?? player.jerseyNumber;
        return (
          <li key={player.id ?? player.playerId ?? name} style={{ display: 'flex', gap: '0.5rem', opacity: 0.9 }}>
            {jersey != null ? <span style={{ opacity: 0.6, minWidth: '1.8rem' }}>#{jersey}</span> : null}
            <span>{name}</span>
            {player.position ? <span style={{ opacity: 0.6 }}>{player.position}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}
