import { getTournament } from './base.js';
import { shootoutSummary, overtimeSummary, halftimeSummary, resultSuffix } from '../shared/shootout.js';
import { freeThrowPct, rankFreeThrowShooters, collectTeamFreeThrows } from './freeThrowStats.js';
import { withLiveGame } from './liveGame.js';
import { listGamesByTournament } from '../gamesService.js';
import { listPlayersByTeam } from '../playersService.js';
import {
  getTournamentTeams,
  getTournamentSchedule,
  groupScheduleByPhase
} from './structure.js';
import {
  addMatchStats,
  createStatsEntry,
  collectDistinctGroupLabels,
  computeGroupStandings,
  normalizeKnockoutLabel,
  knockoutRank
} from './standings.js';
import { canonicalGroupLabel, createGroupLabels, describeStageLabel } from './helpers.js';

export async function getTournamentSummary(tournamentId, { currentSnapshot, includePrivate = false } = {}) {
  const tournament = await getTournament(tournamentId);
  if (!tournament || (!tournament.is_public && !includePrivate)) {
    return null;
  }

  const games = await listGamesByTournament(tournament.id);
  const statGames = withLiveGame(games, currentSnapshot, tournament.id);
  const participants = await getTournamentTeams(tournament.id);
  const scheduleEntries = await getTournamentSchedule(tournament.id);
  const schedule = groupScheduleByPhase(scheduleEntries);

  const makeTeamKey = (teamId, teamName) => {
    const numeric = Number(teamId);
    if (Number.isInteger(numeric) && numeric > 0) {
      return `id:${numeric}`;
    }
    const normalized = String(teamName ?? '').trim().toLowerCase();
    return `name:${normalized}`;
  };

  const playerTotals = new Map();
  const teamGameCounts = new Map();
  const placementAssignments = new Map();

  const incrementTeamGames = (teamId, teamName) => {
    const key = makeTeamKey(teamId, teamName);
    teamGameCounts.set(key, (teamGameCounts.get(key) || 0) + 1);
  };

  const accumulatePenaltySeconds = (entries = []) =>
    entries.reduce((sum, entry) => sum + (entry.totalSeconds ?? entry.remainingSeconds ?? 0), 0);

  const rosterByTeamId = new Map();
  const uniqueTeamIds = Array.from(
    new Set(
      participants
        .map((participant) => Number(participant.team_id))
        .filter((teamId) => Number.isInteger(teamId) && teamId > 0)
    )
  );
  if (uniqueTeamIds.length > 0) {
    await Promise.all(
      uniqueTeamIds.map(async (teamId) => {
        try {
          const roster = await listPlayersByTeam(teamId);
          rosterByTeamId.set(teamId, Array.isArray(roster) ? roster : []);
        } catch (error) {
          console.error('Spieler konnten nicht geladen werden:', error);
          rosterByTeamId.set(teamId, []);
        }
      })
    );
  }

  const participantLookup = new Map();
  participants.forEach((participant) => {
    const key = makeTeamKey(participant.team_id, participant.team_name || participant.placeholder);
    participantLookup.set(key, participant);
  });

  const resolveTeamIdentity = (teamId, teamName) => {
    const key = makeTeamKey(teamId, teamName);
    const participant = participantLookup.get(key);
    const resolvedName = teamName || participant?.team_name || participant?.placeholder || 'Team';
    const numericId = Number(teamId);
    const resolvedId =
      Number.isInteger(numericId) && numericId > 0
        ? numericId
        : participant?.team_id ?? null;
    return {
      key,
      teamId: resolvedId,
      teamName: resolvedName
    };
  };

  const findPlacementKey = (teamId, teamName, fallbackKey) => {
    if (teamId) {
      const idKey = makeTeamKey(teamId, null);
      if (placementAssignments.has(idKey)) {
        return idKey;
      }
    }
    const normalizedName = String(teamName ?? '').trim().toLowerCase();
    if (normalizedName) {
      for (const [key, entry] of placementAssignments.entries()) {
        const entryName = String(entry.teamName ?? '').trim().toLowerCase();
        if (entryName && entryName === normalizedName) {
          return key;
        }
      }
    }
    return fallbackKey;
  };

  const decidedByCodeFor = (decidedBy) => {
    const value = String(decidedBy ?? '').trim();
    if (!value) {
      return null;
    }
    if (value === 'Gesamtbilanz') {
      return 'overall_standings';
    }
    if (value === 'Teilnehmer') {
      return 'participant';
    }
    if (value.toLowerCase() === 'finale') {
      return 'final';
    }
    if (parsePlacementRange(value)) {
      return 'placement_match';
    }
    return null;
  };

  const registerPlacementResult = (teamIdentity, placement, meta = {}) => {
    if (!teamIdentity || !teamIdentity.key || !placement || placement <= 0) {
      return;
    }
    const actualKey = findPlacementKey(teamIdentity.teamId, teamIdentity.teamName, teamIdentity.key);
    const existing = placementAssignments.get(actualKey);
    if (existing && existing.placement <= placement) {
      return;
    }
    placementAssignments.set(actualKey, {
      placement,
      teamId: teamIdentity.teamId ?? existing?.teamId ?? null,
      teamName: teamIdentity.teamName,
      decidedBy: meta.decidedBy ?? '',
      decidedByCode: decidedByCodeFor(meta.decidedBy),
      opponent: meta.opponent ?? '',
      score: meta.score ?? ''
    });
  };

  const parsePlacementRange = (label) => {
    if (!label) return null;
    const match = label.match(/platz\s*(\d+)\s*(?:\/|\-)\s*(\d+)/i);
    if (!match) {
      return null;
    }
    const a = Number(match[1]);
    const b = Number(match[2]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      return null;
    }
    return [Math.min(a, b), Math.max(a, b)];
  };

  const determineOutcome = (game) => {
    const scoreA = Number(game.score_a ?? 0);
    const scoreB = Number(game.score_b ?? 0);
    if (scoreA === scoreB) {
      return null;
    }
    const winnerSide = scoreA > scoreB ? 'a' : 'b';
    const loserSide = winnerSide === 'a' ? 'b' : 'a';
    const winner = resolveTeamIdentity(
      winnerSide === 'a' ? game.team_a_id : game.team_b_id,
      winnerSide === 'a' ? game.team_a : game.team_b
    );
    const loser = resolveTeamIdentity(
      loserSide === 'a' ? game.team_a_id : game.team_b_id,
      loserSide === 'a' ? game.team_a : game.team_b
    );
    return {
      winner,
      loser,
      scoreLine: `${scoreA}:${scoreB}${resultSuffix(game.snapshot)}`
    };
  };

  const totals = {
    totalGames: statGames.length,
    totalGoals: 0,
    totalPenalties: 0,
    totalPenaltySeconds: 0,
    totalScoreEvents: 0
  };

  const overallStatsMap = new Map();

const makePlayerKey = (teamId, teamName, stat) => {
  if (stat.playerId != null) {
    return `id:${stat.playerId}`;
  }
  const teamSegment = teamId ?? teamName ?? 'unknown-team';
  const numberSegment = stat.jerseyNumber ?? stat.jersey_number ?? '';
  const nameSegment = (stat.name ?? stat.displayName ?? 'Unbekannt').trim();
  return `team:${teamSegment}:name:${nameSegment}:no:${numberSegment}`;
};

const registerPlayerStats = (teamId, teamName, stats = []) => {
  if (!Array.isArray(stats)) {
    return;
  }

  stats
    .filter((stat) => stat && !stat.isTeamTotal && !stat.isUnknown)
    .forEach((stat) => {
      const impact =
        (stat.points ?? 0) !== 0 ||
        (stat.scores ?? 0) !== 0 ||
        (stat.penalties ?? 0) !== 0 ||
        (stat.penaltySeconds ?? 0) !== 0 ||
        (stat.freeThrowsAttempted ?? 0) !== 0;

      if (!impact) {
        return;
      }

      const key = makePlayerKey(teamId, teamName, stat);
      const teamKey = makeTeamKey(teamId, teamName);
      let aggregate = playerTotals.get(key);
      if (!aggregate) {
        aggregate = {
          key,
          playerId: stat.playerId ?? null,
          teamId: teamId ?? null,
          teamName: teamName ?? '',
          teamKey,
          name: stat.name ?? stat.displayName ?? 'Unbekannt',
          displayName: stat.displayName ?? stat.name ?? 'Unbekannt',
          jerseyNumber: stat.jerseyNumber ?? stat.jersey_number ?? null,
          position: stat.position ?? '',
          points: 0,
          scores: 0,
          breakdown: { '1': 0, '2': 0, '3': 0 },
          penalties: 0,
          penaltySeconds: 0,
          freeThrowsAttempted: 0,
          freeThrowsMade: 0,
          games: 0,
          lastScoreAt: null
        };
        playerTotals.set(key, aggregate);
      }

      aggregate.points += stat.points ?? 0;
      aggregate.scores += stat.scores ?? 0;
      aggregate.breakdown['1'] += stat.breakdown?.['1'] ?? 0;
      aggregate.breakdown['2'] += stat.breakdown?.['2'] ?? 0;
      aggregate.breakdown['3'] += stat.breakdown?.['3'] ?? 0;
      aggregate.penalties += stat.penalties ?? 0;
      aggregate.penaltySeconds += stat.penaltySeconds ?? 0;
      aggregate.freeThrowsAttempted += stat.freeThrowsAttempted ?? 0;
      aggregate.freeThrowsMade += stat.freeThrowsMade ?? 0;
      aggregate.games += 1;

      if (stat.lastScoreAt) {
        const lastScoreAt = new Date(stat.lastScoreAt).toISOString();
        if (!aggregate.lastScoreAt || new Date(lastScoreAt) > new Date(aggregate.lastScoreAt)) {
          aggregate.lastScoreAt = lastScoreAt;
        }
      }
    });
};

  statGames.forEach((game) => {
    const penalties = game.penalties ?? { a: [], b: [] };
    totals.totalGoals += (game.score_a ?? 0) + (game.score_b ?? 0);
    totals.totalPenalties += (penalties.a?.length ?? 0) + (penalties.b?.length ?? 0);
    totals.totalPenaltySeconds += accumulatePenaltySeconds(penalties.a ?? []);
    totals.totalPenaltySeconds += accumulatePenaltySeconds(penalties.b ?? []);

    const snapshot = game.snapshot ?? {};
    totals.totalScoreEvents += snapshot.scoringLog?.length ?? 0;
    registerPlayerStats(game.team_a_id, game.team_a, snapshot.playerStats?.a ?? []);
    registerPlayerStats(game.team_b_id, game.team_b, snapshot.playerStats?.b ?? []);

    if (!overallStatsMap.has(game.team_a)) {
      overallStatsMap.set(game.team_a, createStatsEntry(game.team_a));
    }
    if (!overallStatsMap.has(game.team_b)) {
      overallStatsMap.set(game.team_b, createStatsEntry(game.team_b));
    }

    addMatchStats(
      overallStatsMap,
      game.team_a,
      game.team_b,
      game.score_a ?? 0,
      game.score_b ?? 0,
      penalties.a?.length ?? 0
    );
    addMatchStats(
      overallStatsMap,
      game.team_b,
      game.team_a,
      game.score_b ?? 0,
      game.score_a ?? 0,
      penalties.b?.length ?? 0
    );

    incrementTeamGames(game.team_a_id, game.team_a);
    incrementTeamGames(game.team_b_id, game.team_b);
  });

  // Platzierungen nur aus gespeicherten Ergebnissen – ein laufendes Spiel entscheidet noch nichts.
  games.forEach((game) => {
    const outcome = determineOutcome(game);
    if (outcome) {
      const label = game.stage_label || '';
      const range = parsePlacementRange(label);
      const metaWinner = {
        decidedBy: label,
        opponent: outcome.loser.teamName,
        score: outcome.scoreLine
      };
      const metaLoser = {
        decidedBy: label,
        opponent: outcome.winner.teamName,
        score: outcome.scoreLine
      };
      if (range) {
        registerPlacementResult(outcome.winner, range[0], metaWinner);
        registerPlacementResult(outcome.loser, range[1], metaLoser);
      } else if (
        game.stage_type === 'knockout' &&
        (label || '').trim().toLowerCase() === 'finale'
      ) {
        registerPlacementResult(outcome.winner, 1, metaWinner);
        registerPlacementResult(outcome.loser, 2, metaLoser);
      }
    }
  });

  participants.forEach((participant) => {
    const teamId = Number(participant.team_id);
    if (!Number.isInteger(teamId) || teamId <= 0) {
      return;
    }
    const roster = rosterByTeamId.get(teamId) || [];
    const teamName = participant.team_name || participant.placeholder || `Team ${participant.slot_number}`;
    const teamKey = makeTeamKey(teamId, teamName);
    roster.forEach((player) => {
      const placeholderStat = {
        playerId: player.id,
        jerseyNumber: player.jersey_number,
        name: player.name
      };
      const key = makePlayerKey(teamId, teamName, placeholderStat);
      if (!playerTotals.has(key)) {
        playerTotals.set(key, {
          key,
          playerId: player.id,
          teamId,
          teamName,
          teamKey,
          name: player.name,
          displayName: player.name,
          jerseyNumber: player.jersey_number ?? null,
          position: player.position ?? '',
          points: 0,
          scores: 0,
          breakdown: { '1': 0, '2': 0, '3': 0 },
          penalties: 0,
          penaltySeconds: 0,
          freeThrowsAttempted: 0,
          freeThrowsMade: 0,
          games: 0,
          lastScoreAt: null
        });
      }
    });
  });



const playerOverview = Array.from(playerTotals.values());
playerOverview.forEach((entry) => {
  const teamKey = entry.teamKey ?? makeTeamKey(entry.teamId, entry.teamName);
  const totalGames = teamGameCounts.get(teamKey) ?? 0;
  entry.games = totalGames;
  entry.pointsPerGame = totalGames > 0 ? entry.points / totalGames : 0;
  entry.scoresPerGame = totalGames > 0 ? entry.scores / totalGames : 0;
  entry.penaltySecondsPerGame = totalGames > 0 ? entry.penaltySeconds / totalGames : 0;
  entry.freeThrowPct = freeThrowPct(entry.freeThrowsMade, entry.freeThrowsAttempted);
  delete entry.teamKey;
});

const topScorers = playerOverview
  .filter((entry) => entry.points > 0)
  .slice()
  .sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.scores !== a.scores) return b.scores - a.scores;
    return a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });
  })
  .slice(0, 15);

const mostPenalized = playerOverview
  .filter((entry) => entry.penalties > 0 || entry.penaltySeconds > 0)
  .slice()
  .sort((a, b) => {
    if (b.penaltySeconds !== a.penaltySeconds) return b.penaltySeconds - a.penaltySeconds;
    if (b.penalties !== a.penalties) return b.penalties - a.penalties;
    return a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });
  })
  .slice(0, 15);

const topThreePointers = playerOverview
  .filter((entry) => (entry.breakdown?.['3'] ?? 0) > 0)
  .slice()
  .sort((a, b) => {
    const aThrees = a.breakdown?.['3'] ?? 0;
    const bThrees = b.breakdown?.['3'] ?? 0;
    if (bThrees !== aThrees) return bThrees - aThrees;
    if (b.points !== a.points) return b.points - a.points;
    return a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });
  })
  .slice(0, 15);

const topFreeThrowShooters = rankFreeThrowShooters(playerOverview);

  const usedPlacements = new Set();
  placementAssignments.forEach((entry) => {
    usedPlacements.add(entry.placement);
  });

  const claimPlacement = () => {
    let candidate = 1;
    while (usedPlacements.has(candidate)) {
      candidate += 1;
    }
    usedPlacements.add(candidate);
    return candidate;
  };

  const ensurePlacementForKey = (key, teamName, teamId, sourceLabel) => {
    const actualKey = findPlacementKey(teamId, teamName, key);
    if (placementAssignments.has(actualKey)) {
      return;
    }
    const placement = claimPlacement();
    placementAssignments.set(actualKey, {
      placement,
      teamId: Number.isInteger(Number(teamId)) && Number(teamId) > 0 ? Number(teamId) : null,
      teamName: teamName || 'Team',
      decidedBy: sourceLabel,
      decidedByCode: decidedByCodeFor(sourceLabel),
      opponent: '',
      score: ''
    });
  };

  const overallStats = Array.from(overallStatsMap.values());
  overallStats.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.team.localeCompare(b.team, 'de', { sensitivity: 'base' });
  });

  const teamFreeThrows = collectTeamFreeThrows(statGames);
  overallStats.forEach((entry) => {
    const { freeThrowsAttempted = 0, freeThrowsMade = 0 } = teamFreeThrows.get(entry.team) ?? {};
    Object.assign(entry, { freeThrowsAttempted, freeThrowsMade, freeThrowPct: freeThrowPct(freeThrowsMade, freeThrowsAttempted) });
  });

  overallStats.forEach((entry) => {
    const key = makeTeamKey(null, entry.team);
    ensurePlacementForKey(key, entry.team, null, 'Gesamtbilanz');
  });

  participants.forEach((participant) => {
    const name = participant.team_name || participant.placeholder || `Team ${participant.slot_number}`;
    const key = makeTeamKey(participant.team_id, name);
    ensurePlacementForKey(key, name, participant.team_id, 'Teilnehmer');
  });

  const finalPlacements = Array.from(placementAssignments.values()).sort(
    (a, b) => a.placement - b.placement
  );

  const groupLabelMap = new Map();
  const distinctFromGames = collectDistinctGroupLabels(games);
  distinctFromGames.forEach((raw, canonical) => {
    if (!groupLabelMap.has(canonical)) {
      groupLabelMap.set(canonical, raw || canonical);
    }
  });

  scheduleEntries
    .filter((entry) => entry.phase === 'group')
    .forEach((entry) => {
      const canonical = canonicalGroupLabel(entry.stage_label);
      if (!canonical) {
        return;
      }
      if (!groupLabelMap.has(canonical)) {
        groupLabelMap.set(canonical, entry.stage_label || canonical);
      }
    });

  const groupCount = Number(tournament.group_count ?? 0);
  const configuredLabels = groupCount > 0 ? createGroupLabels(groupCount) : [];
  configuredLabels.forEach((label) => {
    if (!groupLabelMap.has(label)) {
      groupLabelMap.set(label, `Gruppe ${label}`);
    }
  });

  const groups = [];
  const orderedCanonicals = Array.from(groupLabelMap.keys()).sort((a, b) =>
    a.localeCompare(b, 'de', { numeric: true, sensitivity: 'base' })
  );

  for (const canonical of orderedCanonicals) {
    const display = groupLabelMap.get(canonical) || `Gruppe ${canonical}`;
    const { standings, recordedGamesCount } = await computeGroupStandings(tournament.id, canonical, { currentSnapshot });
    groups.push({
      label: display,
      labelI18n: describeStageLabel('group', display, { group: canonical }),
      canonicalLabel: canonical,
      recordedGamesCount,
      standings
    });
  }

  const knockoutGames = games
    .filter((game) => game.stage_type === 'knockout')
    .map((game) => ({
      id: game.id,
      stageLabel: normalizeKnockoutLabel(game.stage_label),
      stageLabelI18n: describeStageLabel('knockout', game.stage_label, {}),
      teamA: game.team_a,
      teamB: game.team_b,
      scoreA: game.score_a,
      scoreB: game.score_b,
      shootout: shootoutSummary(game.snapshot),
      overtime: overtimeSummary(game.snapshot),
      halftime: halftimeSummary(game.snapshot),
      created_at: game.created_at
    }))
    .sort((a, b) => {
      const rankDiff = knockoutRank(a.stageLabel) - knockoutRank(b.stageLabel);
      if (rankDiff !== 0) return rankDiff;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });

  const recentGames = games
    .slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map((game) => ({
      id: game.id,
      stageType: game.stage_type,
      stageLabel: game.stage_label,
      stageLabelI18n: describeStageLabel(game.stage_type, game.stage_label, {}),
      teamA: game.team_a,
      teamB: game.team_b,
      scoreA: game.score_a,
      scoreB: game.score_b,
      shootout: shootoutSummary(game.snapshot),
      overtime: overtimeSummary(game.snapshot),
      halftime: halftimeSummary(game.snapshot),
      created_at: game.created_at
    }));

  return {
    tournament,
    totals: {
      ...totals,
      totalTeams: Math.max(participants.length, overallStats.length),
      totalPlayers: playerOverview.length,
      scheduledGames: scheduleEntries.length
    },
    overallStats,
    groupStandings: groups,
    knockoutGames,
    recentGames,
    playerStats: {
      totalPlayers: playerOverview.length,
      leaders: {
        topScorers,
        mostPenalized,
        topThreePointers,
        topFreeThrowShooters
      },
      players: playerOverview
    },
    finalPlacements,
    participants: participants.map((participant) => ({
      slot: participant.slot_number,
      name: participant.team_name,
      placeholder: participant.placeholder
    })),
    schedule
  };
}
