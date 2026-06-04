"use client";

import { useEffect, useState } from "react";
import { resolveEventCode } from "@/lib/eventCode";

type TeamPlayer = {
  id: string;
  name: string;
  handicapIndex: number | null;
  roundsPlaying: number;
};

type TeamGroup = {
  id: string;
  name: string;
  players: TeamPlayer[];
};

function fmtHandicap(value: number | null) {
  if (value === null) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export default function TeamsPage() {
  const [eventCode, setEventCode] = useState("GOLF26");
  const [eventReady, setEventReady] = useState(false);
  const [teams, setTeams] = useState<TeamGroup[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEventCode(resolveEventCode());
    setEventReady(true);
  }, []);

  useEffect(() => {
    if (!eventReady) return;
    if (!eventCode) return;

    fetch(`/api/public/teams?event_code=${encodeURIComponent(eventCode)}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.error) {
          setError(json.error);
          return;
        }
        setTeams(json.teams ?? []);
      })
      .catch(() => {
        setError("Failed to load teams");
      });
  }, [eventReady, eventCode]);

  if (error) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <h1 className="text-2xl font-bold">Teams</h1>
        <p className="mt-4 text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl p-6">
      <h1 className="text-2xl font-bold">Teams</h1>

      <div className="mt-6 space-y-8">
        {teams.map((team) => (
          <div key={team.id} className="rounded-xl border">
            <div className="border-b bg-gray-50 px-4 py-3 text-lg font-semibold">
              {team.name}
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="bg-white">
                    <th className="border-b px-4 py-3 text-left">Player</th>
                    <th className="border-b px-4 py-3 text-center">Handicap Index</th>
                    <th className="border-b px-4 py-3 text-center">Rounds Playing</th>
                  </tr>
                </thead>
                <tbody>
                  {team.players.map((player) => (
                    <tr key={player.id}>
                      <td className="border-b px-4 py-3 font-medium">{player.name}</td>
                      <td className="border-b px-4 py-3 text-center">
                        {fmtHandicap(player.handicapIndex)}
                      </td>
                      <td className="border-b px-4 py-3 text-center">
                        {player.roundsPlaying}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}