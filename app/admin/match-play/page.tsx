"use client";

import { useEffect, useMemo, useState } from "react";

type RoundMatch = {
  id: string;
  ghost_team: "A" | "B" | null;
  tee_time: string | null;
  is_locked?: boolean | null;
  locked_at?: string | null;
  team_a1_player_id: string | null;
  team_a2_player_id: string | null;
  team_b1_player_id: string | null;
  team_b2_player_id: string | null;
  team_a1?: { id: string; name: string } | null;
  team_a2?: { id: string; name: string } | null;
  team_b1?: { id: string; name: string } | null;
  team_b2?: { id: string; name: string } | null;
};

type RoundRow = {
  id: string;
  round_number: number;
  date: string | null;
  course_name: string | null;
  tees_name: string | null;
  round_format: string | null;
};

export default function AdminMatchPlayPage() {
  const [eventCode, setEventCode] = useState("GOLF26");
  const [rounds, setRounds] = useState<RoundRow[]>([]);
  const [selectedRoundNumber, setSelectedRoundNumber] = useState(1);
  const [matches, setMatches] = useState<RoundMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const code =
      localStorage.getItem("event_code")?.toUpperCase().trim() || "GOLF26";
    setEventCode(code);
  }, []);

  useEffect(() => {
    if (!eventCode) return;
    void loadRounds();
  }, [eventCode]);

  useEffect(() => {
    if (!eventCode || !selectedRoundNumber) return;
    void loadMatches(selectedRoundNumber);
  }, [eventCode, selectedRoundNumber]);

  async function loadRounds() {
    const res = await fetch(
      `/api/admin/list-rounds?event_code=${encodeURIComponent(eventCode)}`,
      { credentials: "include" }
    );

    const j = await res.json().catch(() => ({}));
    const loadedRounds = (j.rounds ?? []) as RoundRow[];

    setRounds(loadedRounds);

    if (loadedRounds.length > 0) {
      setSelectedRoundNumber((prev) => {
        const exists = loadedRounds.some((r) => r.round_number === prev);
        return exists ? prev : loadedRounds[0].round_number;
      });
    }
  }

  async function loadMatches(roundNumber: number) {
    setLoading(true);
    setStatus(null);

    try {
      const res = await fetch(
        `/api/admin/get-round-matches?event_code=${encodeURIComponent(
          eventCode
        )}&round_number=${roundNumber}`,
        { credentials: "include" }
      );

      const j = await res.json().catch(() => ({}));
      setMatches((j.matches ?? []) as RoundMatch[]);
    } finally {
      setLoading(false);
    }
  }

  async function unlockMatch(matchId: string) {
    const confirmed = window.confirm(
      "Unlock this match and allow score edits again?"
    );

    if (!confirmed) return;

    setStatus(null);

    const res = await fetch("/api/admin/unlock-match", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ matchId }),
    });

    const j = await res.json().catch(() => ({}));

    if (!res.ok) {
      setStatus(j.error ?? "Failed to unlock match");
      return;
    }

    setStatus("Match unlocked.");
    await loadMatches(selectedRoundNumber);
  }

  const selectedRound = useMemo(
    () => rounds.find((r) => r.round_number === selectedRoundNumber) ?? null,
    [rounds, selectedRoundNumber]
  );

  function renderPlayer(player: { name: string } | null | undefined) {
    return player?.name ?? "—";
  }

  return (
    <div className="min-h-screen p-6">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-3xl font-semibold">Admin • Match Play</h1>

        <div className="mt-6 flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-sm font-medium">Round</label>
            <select
              className="mt-1 rounded-md border px-3 py-2"
              value={selectedRoundNumber}
              onChange={(e) => setSelectedRoundNumber(Number(e.target.value))}
            >
              {rounds.map((r) => (
                <option key={r.id} value={r.round_number}>
                  Round {r.round_number}
                </option>
              ))}
            </select>
          </div>

          {selectedRound ? (
            <div className="text-sm text-gray-600">
              <div>
                {selectedRound.course_name ?? "Course TBD"}
                {selectedRound.tees_name ? ` • ${selectedRound.tees_name}` : ""}
              </div>
              <div>
                {selectedRound.date ?? "Date TBD"}
                {selectedRound.round_format
                  ? ` • ${selectedRound.round_format}`
                  : ""}
              </div>
            </div>
          ) : null}
        </div>

        {status ? (
          <div className="mt-4 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700">
            {status}
          </div>
        ) : null}

        {loading ? (
          <p className="mt-6 text-gray-600">Loading matches…</p>
        ) : matches.length === 0 ? (
          <p className="mt-6 text-gray-600">No matches found for this round.</p>
        ) : (
          <div className="mt-6 space-y-6">
            {matches.map((match, index) => (
              <div key={match.id} className="rounded-xl border p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Match {index + 1}</h2>
                    <div className="mt-1 text-sm text-gray-600">
                      {match.tee_time ? `Tee Time: ${match.tee_time}` : "Tee Time TBD"}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        match.is_locked
                          ? "bg-red-100 text-red-700"
                          : "bg-green-100 text-green-700"
                      }`}
                    >
                      {match.is_locked ? "Locked" : "Open"}
                    </div>

                    {match.is_locked ? (
                      <button
                        onClick={() => unlockMatch(match.id)}
                        className="rounded-md border border-red-300 px-4 py-2 text-sm text-red-700"
                      >
                        Unlock Match
                      </button>
                    ) : null}
                  </div>
                </div>

                {match.locked_at ? (
                  <div className="mt-2 text-xs text-gray-500">
                    Locked at: {match.locked_at}
                  </div>
                ) : null}

                <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
                  <div>
                    <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                      Team A
                    </div>
                    <div className="mt-2 space-y-2">
                      <div className="rounded-md border px-3 py-2">
                        {renderPlayer(match.team_a1)}
                      </div>
                      <div className="rounded-md border px-3 py-2">
                        {renderPlayer(match.team_a2)}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                      Team B
                    </div>
                    <div className="mt-2 space-y-2">
                      <div className="rounded-md border px-3 py-2">
                        {renderPlayer(match.team_b1)}
                      </div>
                      <div className="rounded-md border px-3 py-2">
                        {renderPlayer(match.team_b2)}
                      </div>
                    </div>
                  </div>
                </div>

                {match.ghost_team ? (
                  <div className="mt-4 text-sm text-gray-600">
                    Ghost team: Team {match.ghost_team}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}