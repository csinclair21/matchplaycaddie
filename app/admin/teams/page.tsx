"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type TeamRow = {
  id: string;
  name: string;
  event_id?: string | null;
};

type PlayerRow = {
  id: string;
  name: string;
  handicap_index: number | null;
  team_id: string | null;
};

export default function AdminTeamsPage() {
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  // IMPORTANT: do NOT read localStorage during render
  const [eventCode, setEventCode] = useState("GOLF26");

  useEffect(() => {
    const code =
      (typeof window !== "undefined"
        ? localStorage.getItem("event_code")
        : null) ?? "GOLF26";
    const normalized = code.toUpperCase().trim();
    setEventCode(normalized);
    loadAll(normalized);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadAll(code: string = eventCode) {
    setLoading(true);
    try {
      const tRes = await fetch(
        `/api/admin/list-teams?event_code=${encodeURIComponent(code)}`,
        { method: "GET", credentials: "include" }
      );
      if (!tRes.ok) {
        const t = await tRes.text();
        alert(`Load teams failed (${tRes.status}): ${t}`);
        return;
      }
      const tJson = await tRes.json().catch(() => ({}));
      setTeams((tJson?.teams ?? []) as TeamRow[]);

      const pRes = await fetch(
        `/api/admin/list-players?event_code=${encodeURIComponent(code)}`,
        { method: "GET", credentials: "include" }
      );
      if (!pRes.ok) {
        const t = await pRes.text();
        alert(`Load players failed (${pRes.status}): ${t}`);
        return;
      }
      const pJson = await pRes.json().catch(() => ({}));
      setPlayers((pJson?.players ?? []) as PlayerRow[]);
    } finally {
      setLoading(false);
    }
  }

  async function updateTeamName(teamId: string, name: string) {
    setSavingId(teamId);
    try {
      const res = await fetch("/api/admin/update-team-name", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId, name }),
      });

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        alert(`Update failed (${res.status}). ${txt || ""}`);
        return;
      }

      setTeams((prev) => prev.map((t) => (t.id === teamId ? { ...t, name } : t)));
    } finally {
      setSavingId(null);
    }
  }

  const playersByTeam = useMemo(() => {
    const map = new Map<string, PlayerRow[]>();
    for (const p of players) {
      if (!p.team_id) continue;
      const arr = map.get(p.team_id) ?? [];
      arr.push(p);
      map.set(p.team_id, arr);
    }
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => a.name.localeCompare(b.name));
      map.set(k, arr);
    }
    return map;
  }, [players]);

  const totalByTeam = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of players) {
      if (!p.team_id) continue;
      map.set(p.team_id, (map.get(p.team_id) ?? 0) + Number(p.handicap_index ?? 0));
    }
    return map;
  }, [players]);

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Admin • Teams</h1>
          <Link className="rounded-md border px-3 py-2" href="/admin/players">
            Back to players
          </Link>
        </div>

        <p className="text-sm text-gray-600 mt-2">
          Event: <span className="font-semibold">{eventCode}</span>
        </p>

        <div className="mt-6">
          <button
            onClick={() => loadAll(eventCode)}
            className="rounded-md border px-4 py-2"
            disabled={loading}
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="mt-6">Loading teams…</p>
        ) : teams.length === 0 ? (
          <p className="mt-6">No teams found.</p>
        ) : (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {teams.slice(0, 2).map((t) => {
              const teamPlayers = playersByTeam.get(t.id) ?? [];
              const total = totalByTeam.get(t.id) ?? 0;

              return (
                <div key={t.id} className="rounded-lg border p-4">
                  <div className="text-sm font-semibold mb-2">Team name</div>

                  <div className="flex gap-2">
                    <input
                      className="flex-1 rounded-md border px-3 py-2"
                      defaultValue={t.name}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const val = (e.target as HTMLInputElement).value.trim();
                          updateTeamName(t.id, val);
                        }
                      }}
                    />
                    <button
                      className="rounded-md border px-3 py-2"
                      onClick={(e) => {
                        const input = e.currentTarget.parentElement?.querySelector(
                          "input"
                        ) as HTMLInputElement | null;
                        const val = (input?.value ?? "").trim();
                        updateTeamName(t.id, val);
                      }}
                      disabled={savingId === t.id}
                    >
                      {savingId === t.id ? "Saving…" : "Save"}
                    </button>
                  </div>

                  <div className="mt-5">
                    <div className="text-sm font-semibold">Players on this team</div>
                    <div className="text-sm text-gray-600 mt-1">
                      Count: {teamPlayers.length} • Total handicap: {total.toFixed(1)}
                    </div>

                    {teamPlayers.length === 0 ? (
                      <p className="text-sm text-gray-600 mt-3">No players assigned yet.</p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {teamPlayers.map((p) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between border rounded-md px-3 py-2"
                          >
                            <span>{p.name}</span>
                            <span className="text-sm text-gray-600">
                              {p.handicap_index === null ? "—" : p.handicap_index.toFixed(1)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}