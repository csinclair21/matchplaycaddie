"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Player = {
  id: string;
  name: string;
  handicap_index: number | null;
  team_id: string | null;
};

type Team = {
  id: string;
  name: string;
};

export default function AdminPlayersPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const eventCode = useMemo(() => {
    if (typeof window === "undefined") return "GOLF26";
    return (localStorage.getItem("event_code") ?? "GOLF26").toUpperCase().trim();
  }, []);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadAll() {
    setLoading(true);
    try {
      const [pRes, tRes] = await Promise.all([
        fetch(`/api/admin/list-players?event_code=${encodeURIComponent(eventCode)}`, {
          credentials: "include",
        }),
        fetch(`/api/admin/list-teams?event_code=${encodeURIComponent(eventCode)}`, {
          credentials: "include",
        }),
      ]);

      const pj = await pRes.json().catch(() => ({}));
      const tj = await tRes.json().catch(() => ({}));

      if (!pRes.ok) {
        alert(pj?.error ?? "Failed to load players");
        return;
      }
      if (!tRes.ok) {
        alert(tj?.error ?? "Failed to load teams");
        return;
      }

      setPlayers(pj.players ?? []);
      setTeams(tj.teams ?? []);
    } finally {
      setLoading(false);
    }
  }

  function teamNameFor(teamId: string | null) {
    if (!teamId) return "—";
    return teams.find((t) => t.id === teamId)?.name ?? "—";
  }

  async function updateHandicap(playerId: string, value: string) {
    const handicapIndex = value === "" ? null : Number(value);

    const res = await fetch("/api/admin/update-handicap", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId, handicapIndex }),
    });

    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(`Update failed: ${j?.error ?? "Unknown error"}`);
      return;
    }

    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, handicap_index: handicapIndex } : p))
    );
  }

  async function updatePlayerTeam(playerId: string, teamId: string) {
    const res = await fetch("/api/admin/update-player-team", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId, teamId: teamId === "" ? null : teamId }),
    });

    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(`Update failed: ${j?.error ?? "Unknown error"}`);
      return;
    }

    setPlayers((prev) => prev.map((p) => (p.id === playerId ? { ...p, team_id: teamId || null } : p)));
  }

  async function generateTeams() {
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/generate-teams", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventCode }),
      });

      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j?.error ?? "Generate failed");
        return;
      }

      alert(
        `Teams generated!\n\n${j.teamA?.name ?? "Team A"} total: ${j.teamA?.totalHandicap}\n${
          j.teamB?.name ?? "Team B"
        } total: ${j.teamB?.totalHandicap}`
      );

      await loadAll();
    } finally {
      setGenerating(false);
    }
  }

  // Totals (side-by-side)
  const totals = useMemo(() => {
    const byTeam: Record<string, { name: string; total: number; count: number }> = {};
    for (const t of teams) byTeam[t.id] = { name: t.name, total: 0, count: 0 };

    for (const p of players) {
      if (!p.team_id) continue;
      const h = Number(p.handicap_index ?? 0);
      if (!byTeam[p.team_id]) {
        byTeam[p.team_id] = { name: teamNameFor(p.team_id), total: 0, count: 0 };
      }
      byTeam[p.team_id].total += h;
      byTeam[p.team_id].count += 1;
    }

    return Object.entries(byTeam).map(([id, v]) => ({ id, ...v }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, teams]);

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Admin • Players</h1>
            <div className="text-xs text-gray-600 mt-1">Event: {eventCode}</div>
          </div>

          <div className="flex gap-2">
            <Link className="rounded-md border px-3 py-2" href="/admin/teams">
              Edit teams
            </Link>
            <Link className="rounded-md border px-3 py-2" href="/admin/courses">
              Courses
            </Link>
            <Link className="rounded-md border px-3 py-2" href="/admin/logout">
              Log out
            </Link>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={loadAll} className="rounded-md border px-4 py-2" disabled={loading}>
            Refresh
          </button>

          <button
            onClick={generateTeams}
            className="rounded-md border px-4 py-2"
            disabled={loading || generating}
          >
            {generating ? "Generating..." : "Generate teams"}
          </button>
        </div>

        {loading ? (
          <p className="mt-6">Loading players…</p>
        ) : players.length === 0 ? (
          <p className="mt-6">No players found for this event.</p>
        ) : (
          <table className="mt-6 w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2">Player</th>
                <th className="text-left py-2">Handicap Index</th>
                <th className="text-left py-2">Team</th>
              </tr>
            </thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.id} className="border-b">
                  <td className="py-2">{p.name}</td>
                  <td className="py-2">
                    <input
                      type="number"
                      step="0.1"
                      className="w-24 rounded-md border px-2 py-1"
                      value={p.handicap_index ?? ""}
                      onChange={(e) => updateHandicap(p.id, e.target.value)}
                    />
                  </td>
                  <td className="py-2">
                    <select
                      className="rounded-md border px-2 py-1"
                      value={p.team_id ?? ""}
                      onChange={(e) => updatePlayerTeam(p.id, e.target.value)}
                    >
                      <option value="">—</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {teams.length > 0 && (
          <div className="mt-8 rounded-md border p-4">
            <div className="text-sm font-semibold mb-3">Team totals (handicap)</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {totals.slice(0, 2).map((t) => (
                <div key={t.id} className="rounded-md border p-4">
                  <div className="text-sm font-semibold">{t.name}</div>
                  <div className="text-xs text-gray-600 mt-1">Players assigned: {t.count}</div>
                  <div className="text-xl font-semibold mt-2">Total: {t.total.toFixed(1)}</div>
                </div>
              ))}
            </div>

            {totals.length > 2 && (
              <div className="text-xs text-gray-600 mt-3">
                Note: showing only the first 2 teams.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}