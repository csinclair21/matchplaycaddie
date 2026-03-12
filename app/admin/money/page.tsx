"use client";

import { useEffect, useState } from "react";

type Team = {
  id: string;
  name: string;
};

export default function AdminMoneyPage() {
  const [eventCode, setEventCode] = useState("GOLF26");
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamWinnerTeamId, setTeamWinnerTeamId] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const code = (localStorage.getItem("event_code") ?? "GOLF26")
      .toUpperCase()
      .trim();
    setEventCode(code || "GOLF26");
  }, []);

  useEffect(() => {
    if (!eventCode) return;

    fetch(`/api/admin/team-winner?event_code=${encodeURIComponent(eventCode)}`, {
      credentials: "include",
    })
      .then((r) => r.json())
      .then((json) => {
        setTeams(json.teams ?? []);
        setTeamWinnerTeamId(json.teamWinnerTeamId ?? "");
      });
  }, [eventCode]);

  async function saveWinner() {
    setStatus(null);

    const res = await fetch("/api/admin/team-winner", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventCode,
        teamWinnerTeamId: teamWinnerTeamId || null,
      }),
    });

    const json = await res.json().catch(() => ({}));

    if (!res.ok) {
      setStatus(json.error ?? "Failed to save");
      return;
    }

    setStatus("Saved.");
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-semibold">Admin • Money</h1>

        <div className="mt-6 rounded-xl border p-5">
          <h2 className="text-lg font-semibold">Team Winner Override</h2>
          <p className="mt-2 text-sm text-gray-600">
            Use this only if the team competition winner needs to be set manually
            after an offline playoff or tiebreaker.
          </p>

          <div className="mt-4 max-w-md">
            <label className="block text-sm font-medium">Winning Team</label>
            <select
              className="mt-1 w-full rounded-md border px-3 py-2"
              value={teamWinnerTeamId}
              onChange={(e) => setTeamWinnerTeamId(e.target.value)}
            >
              <option value="">Pending / Not Set</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={saveWinner}
              className="rounded-md border px-4 py-2"
            >
              Save Winner
            </button>

            {status ? (
              <span className="text-sm text-gray-600">{status}</span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}