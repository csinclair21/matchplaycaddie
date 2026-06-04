"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { resolveEventCode } from "@/lib/eventCode";

type TeamColumn = {
  key: string;
  label: string;
  roundNumber: number;
  matchNumber: number;
  matchId: string;
};

type TeamRow = {
  teamId: string;
  teamName: string;
  cells: Record<string, number | null>;
  total: number;
  totalDisplay: string | null;
};

type IndividualRow = {
  playerId: string;
  playerName: string;
  roundCells: Record<number, number | null>;
  total: number | null;
  totalDisplay: string;
  playedRounds: number[];
};

type LeaderboardResponse = {
  teamColumns: TeamColumn[];
  teamRows: TeamRow[];
  individualRounds: number[];
  individualRows: IndividualRow[];
};

function fmtCell(value: number | null) {
  if (value === null) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export default function LeaderboardPage() {
  const [eventCode, setEventCode] = useState("GOLF26");
  const [eventReady, setEventReady] = useState(false);
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEventCode(resolveEventCode());
    setEventReady(true);
  }, []);

  useEffect(() => {
    if (!eventReady) return;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const res = await fetch(
          `/api/leaderboard?event_code=${encodeURIComponent(eventCode)}`
        );
        const json = await res.json().catch(() => ({}));

        if (!res.ok) {
          setError(json?.error ?? "Failed to load leaderboard");
          setData(null);
          return;
        }

        setData(json as LeaderboardResponse);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [eventReady, eventCode]);

  if (loading) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <h1 className="text-2xl font-bold">Leaderboard</h1>
        <p className="mt-4">Loading leaderboard...</p>
      </div>
    );
  }
const maxTeamTotal =
  data?.teamRows.length
    ? Math.max(...data.teamRows.map((row) => row.total))
    : null;

const minIndividualTotal =
  data?.individualRows.length
    ? Math.min(
        ...data.individualRows
          .map((row) => row.total)
          .filter((total): total is number => total !== null)
      )
    : null;

const bestRoundByRound: Record<number, number | null> = {};
if (data) {
  for (const round of data.individualRounds) {
    const scores = data.individualRows
      .filter((row) => row.playedRounds.includes(round))
      .map((row) => row.roundCells[round])
      .filter((score): score is number => score !== null);

    bestRoundByRound[round] = scores.length ? Math.min(...scores) : null;
  }
}

  if (error || !data) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <h1 className="text-2xl font-bold">Leaderboard</h1>
        <p className="mt-4 text-red-600">{error ?? "No data available"}</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold">Leaderboard</h1>

      <div className="mt-8">
        <h2 className="text-xl font-semibold">Team Leaderboard</h2>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full border border-gray-300 text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th className="border px-3 py-2 text-left">Team</th>
                {data.teamColumns.map((col) => (
                  <th key={col.key} className="border px-3 py-2 text-center">
                    {col.label}
                  </th>
                ))}
                <th className="border px-3 py-2 text-center">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.teamRows.map((row) => (
                <tr key={row.teamId}>
                  <td className="border px-3 py-2 font-medium">{row.teamName}</td>

                  {data.teamColumns.map((col) => (
                    <td key={col.key} className="border px-3 py-2 text-center">
                      <Link
                        href={`/match-view?round=${col.roundNumber}&match=${col.matchNumber}`}
                        className="text-blue-600 hover:underline"
                      >
                        {fmtCell(row.cells[col.key] ?? null)}
                      </Link>
                    </td>
                  ))}

                  <td className="border px-3 py-2 text-center font-semibold">
                    {row.totalDisplay ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-10">
  <h2 className="text-xl font-semibold">Individual Leaderboard</h2>

  <div className="mt-4 overflow-x-auto">
    <table className="min-w-full border border-gray-300 text-sm">
      <thead>
        <tr className="bg-gray-50">
          <th className="border px-3 py-2 text-left">Player</th>
          {data.individualRounds.map((round) => (
            <th key={round} className="border px-3 py-2 text-center">
              R{round}
            </th>
          ))}
          <th className="border px-3 py-2 text-center">Total</th>
        </tr>
      </thead>
      <tbody>
        {data.individualRows.map((row) => (
          <tr
            key={row.playerId}
            className={
              minIndividualTotal !== null && row.total === minIndividualTotal
                ? "bg-yellow-50"
                : ""
            }
          >
            <td className="border px-3 py-2 font-medium">{row.playerName}</td>

            {data.individualRounds.map((round) => (
              <td
                key={round}
                className={`border px-3 py-2 text-center ${
  row.playedRounds.includes(round) &&
  row.roundCells[round] !== null &&
  bestRoundByRound[round] !== null &&
  row.roundCells[round] === bestRoundByRound[round]
    ? "bg-green-50"
    : ""
}`}
              >
                <Link
                  href={`/scorecard?playerId=${row.playerId}&round=${round}`}
                  className="text-blue-600 hover:underline"
                >
                  {row.roundCells[round] === null ? "—" : row.roundCells[round]}
                </Link>
              </td>
            ))}

            <td className="border px-3 py-2 text-center font-semibold">
              {row.totalDisplay}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
</div>
    </div>
  );
}