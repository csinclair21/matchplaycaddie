"use client";

import { useEffect, useMemo, useState } from "react";
import { resolveEventCode } from "@/lib/eventCode";

type TeamColumn = {
  key: string;
  label: string;
};

type TeamRow = {
  teamId: string;
  teamName: string;
  cells: Record<string, number | null>;
  total: number;
  totalDisplay: string;
};

type IndividualRow = {
  playerId: string;
  playerName: string;
  roundCells: Record<number, number | null>;
  total: number | null;
  totalDisplay: string;
  playedRounds: number[];
};

type LeaderboardData = {
  teamColumns: TeamColumn[];
  teamRows: TeamRow[];
  individualRounds: number[];
  individualRows: IndividualRow[];
};

type Team = {
  id: string;
  name: string;
};

function fmtMoney(value: number) {
  return value.toLocaleString(undefined, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

export default function MoneyPage() {
  const [eventCode, setEventCode] = useState("GOLF26");
  const [eventReady, setEventReady] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardData | null>(null);
  const [teamWinnerTeamId, setTeamWinnerTeamId] = useState<string | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [playerTeams, setPlayerTeams] = useState<
    Record<string, { teamId: string | null; teamName: string | null }>
  >({});
  const [error, setError] = useState<string | null>(null);

  const BUY_IN = 300;
  const TEAM_POOL = 1750;
  const DAILY_LOW_PRIZE = 50;
  const OVERALL_PRIZES = [300, 100, 50];

  useEffect(() => {
    setEventCode(resolveEventCode());
    setEventReady(true);
  }, []);

  useEffect(() => {
    if (!eventReady) return;
    if (!eventCode) return;

    Promise.all([
      fetch(`/api/leaderboard?event_code=${encodeURIComponent(eventCode)}`).then((r) =>
        r.json()
      ),
      fetch(`/api/public/team-winner?event_code=${encodeURIComponent(eventCode)}`).then(
        (r) => r.json()
      ),
      fetch(`/api/public/player-teams?event_code=${encodeURIComponent(eventCode)}`).then(
        (r) => r.json()
      ),
    ])
      .then(([leaderboardJson, teamWinnerJson, playerTeamsJson]) => {
        if (leaderboardJson.error) {
          setError(leaderboardJson.error);
          return;
        }

        if (teamWinnerJson.error) {
          setError(teamWinnerJson.error);
          return;
        }

        if (playerTeamsJson.error) {
          setError(playerTeamsJson.error);
          return;
        }

        setLeaderboard(leaderboardJson);
        setTeamWinnerTeamId(teamWinnerJson.teamWinnerTeamId ?? null);
        setTeams(teamWinnerJson.teams ?? []);

        const players = playerTeamsJson.players ?? [];
        const map: Record<string, { teamId: string | null; teamName: string | null }> = {};

        for (const p of players) {
          map[p.id] = {
            teamId: p.team_id ?? null,
            teamName: p.team_name ?? null,
          };
        }

        setPlayerTeams(map);
      })
      .catch(() => {
        setError("Failed to load money tracker");
      });
  }, [eventReady, eventCode]);

  const teamOutcome = useMemo(() => {
  if (!leaderboard || leaderboard.teamRows.length < 2) {
    return {
      winnerTeamId: null as string | null,
      winnerTeamName: null as string | null,
      teamScoreText: null as string | null,
      source: "none" as "auto" | "manual" | "tie" | "incomplete" | "none",
    };
  }

  const sortedRows = [...leaderboard.teamRows];
  const [team1, team2] = sortedRows;

  const scoreText = `${team1.totalDisplay}–${team2.totalDisplay}`;

  // Team competition is only eligible once ALL team columns are completed
  const allTeamColumnsComplete = leaderboard.teamColumns.every((col) => {
    const team1Value = team1.cells[col.key];
    const team2Value = team2.cells[col.key];
    return team1Value !== null && team1Value !== undefined &&
           team2Value !== null && team2Value !== undefined;
  });

  if (!allTeamColumnsComplete) {
    return {
      winnerTeamId: null,
      winnerTeamName: null,
      teamScoreText: scoreText,
      source: "incomplete" as const,
    };
  }

  // Manual admin override wins if present
  if (teamWinnerTeamId) {
    const winningTeam = teams.find((t) => t.id === teamWinnerTeamId) ?? null;
    return {
      winnerTeamId: teamWinnerTeamId,
      winnerTeamName: winningTeam?.name ?? null,
      teamScoreText: scoreText,
      source: "manual" as const,
    };
  }

  // Auto if clear winner after all team columns are complete
  if (team1.total > team2.total) {
    return {
      winnerTeamId: team1.teamId,
      winnerTeamName: team1.teamName,
      teamScoreText: scoreText,
      source: "auto" as const,
    };
  }

  if (team2.total > team1.total) {
    return {
      winnerTeamId: team2.teamId,
      winnerTeamName: team2.teamName,
      teamScoreText: scoreText,
      source: "auto" as const,
    };
  }

  // Tie after all rounds complete requires admin selection
  return {
    winnerTeamId: null,
    winnerTeamName: null,
    teamScoreText: scoreText,
    source: "tie" as const,
  };
}, [leaderboard, teamWinnerTeamId, teams]);

  const payoutRows = useMemo(() => {
    if (!leaderboard) return [];

    const dailyLowByPlayer = new Map<string, number>();

    for (const round of leaderboard.individualRounds) {
      const eligible = leaderboard.individualRows.filter(
        (row) => row.playedRounds.includes(round) && row.roundCells[round] !== null
      );

      if (!eligible.length) continue;

      const low = Math.min(...eligible.map((row) => row.roundCells[round] as number));
      const winners = eligible.filter((row) => row.roundCells[round] === low);
      const payout = round2(DAILY_LOW_PRIZE / winners.length);

      for (const winner of winners) {
        dailyLowByPlayer.set(
          winner.playerId,
          round2((dailyLowByPlayer.get(winner.playerId) ?? 0) + payout)
        );
      }
    }

    const overallByPlayer = new Map<string, number>();
    const eligibleOverall = leaderboard.individualRows
      .filter((row) => row.total !== null)
      .sort((a, b) => {
        if (a.total === null && b.total === null) return 0;
        if (a.total === null) return 1;
        if (b.total === null) return -1;
        return a.total - b.total;
      });

    let index = 0;
    let currentPlace = 1;

    while (index < eligibleOverall.length && currentPlace <= 3) {
      const currentTotal = eligibleOverall[index].total;
      const tieGroup: IndividualRow[] = [];

      while (
        index < eligibleOverall.length &&
        eligibleOverall[index].total === currentTotal
      ) {
        tieGroup.push(eligibleOverall[index]);
        index++;
      }

      const placesCovered = tieGroup.length;
      const prizesToSplit = OVERALL_PRIZES.slice(
        currentPlace - 1,
        currentPlace - 1 + placesCovered
      );
      const pooledPrize = prizesToSplit.reduce((sum, value) => sum + value, 0);
      const eachPrize = tieGroup.length > 0 ? round2(pooledPrize / tieGroup.length) : 0;

      for (const row of tieGroup) {
        if (eachPrize > 0) {
          overallByPlayer.set(row.playerId, eachPrize);
        }
      }

      currentPlace += placesCovered;
    }

    return leaderboard.individualRows
      .map((row) => {
        const teamInfo = playerTeams[row.playerId];
        const isWinningTeam =
          !!teamOutcome.winnerTeamId && teamInfo?.teamId === teamOutcome.winnerTeamId;

        const teamWin = isWinningTeam ? round2(TEAM_POOL / 4) : 0;
        const dailyLow = dailyLowByPlayer.get(row.playerId) ?? 0;
        const overall72 = overallByPlayer.get(row.playerId) ?? 0;
        const totalWon = round2(teamWin + dailyLow + overall72);
        const net = round2(totalWon - BUY_IN);

        return {
          playerId: row.playerId,
          playerName: row.playerName,
          teamName: teamInfo?.teamName ?? "—",
          buyIn: BUY_IN,
          teamWin,
          dailyLow,
          overall72,
          totalWon,
          net,
        };
      })
      .sort((a, b) => b.net - a.net || a.playerName.localeCompare(b.playerName));
  }, [leaderboard, playerTeams, teamOutcome]);

  if (error) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <h1 className="text-2xl font-bold">Money Tracker</h1>
        <p className="mt-4 text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6">
      <h1 className="text-2xl font-bold">Money Tracker</h1>

      <div className="mt-3 text-sm text-gray-600">
        Entry fee: {fmtMoney(BUY_IN)} per player
      </div>

      <div className="mt-1 text-sm text-gray-600">
  {teamOutcome.source === "manual" && teamOutcome.winnerTeamName
    ? `Team pool: ${teamOutcome.winnerTeamName} wins (${teamOutcome.teamScoreText}) — admin override`
    : teamOutcome.source === "auto" && teamOutcome.winnerTeamName
    ? `Team pool: ${teamOutcome.winnerTeamName} wins automatically (${teamOutcome.teamScoreText})`
    : teamOutcome.source === "tie"
    ? `Team pool: Tie (${teamOutcome.teamScoreText}) — admin selection required`
    : teamOutcome.source === "incomplete"
    ? "Team pool: Pending — all 4 rounds must be completed"
    : "Team pool: Pending team winner selection"}
</div>

      <div className="mt-6 overflow-x-auto">
        <table className="min-w-full border border-gray-300 text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="border px-3 py-2 text-left">Player</th>
              <th className="border px-3 py-2 text-left">Team</th>
              <th className="border px-3 py-2 text-center">Buy-in</th>
              <th className="border px-3 py-2 text-center">Team</th>
              <th className="border px-3 py-2 text-center">Daily Low</th>
              <th className="border px-3 py-2 text-center">72-Hole</th>
              <th className="border px-3 py-2 text-center">Total Won</th>
              <th className="border px-3 py-2 text-center">Net Won/Owed</th>
            </tr>
          </thead>
          <tbody>
            {payoutRows.map((row) => {
              const rowTone =
                row.net > 0
                  ? "bg-green-50"
                  : row.net < 0
                  ? "bg-red-50"
                  : "";

              return (
                <tr key={row.playerId} className={rowTone}>
                  <td className="border px-3 py-2 font-medium">{row.playerName}</td>
                  <td className="border px-3 py-2">{row.teamName}</td>
                  <td className="border px-3 py-2 text-center">{fmtMoney(row.buyIn)}</td>
                  <td className="border px-3 py-2 text-center">{fmtMoney(row.teamWin)}</td>
                  <td className="border px-3 py-2 text-center">{fmtMoney(row.dailyLow)}</td>
                  <td className="border px-3 py-2 text-center">{fmtMoney(row.overall72)}</td>
                  <td className="border px-3 py-2 text-center font-semibold">
                    {fmtMoney(row.totalWon)}
                  </td>
                  <td
                    className={`border px-3 py-2 text-center font-semibold ${
                      row.net > 0
                        ? "text-green-700"
                        : row.net < 0
                        ? "text-red-700"
                        : ""
                    }`}
                  >
                    {fmtMoney(row.net)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}