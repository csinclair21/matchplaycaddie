"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { resolveEventCode } from "@/lib/eventCode";
import GroupScorecard from "@/components/GroupScorecard";

type Match = {
  id: string;
};

type LoadedPlayer = {
  id: string;
  name: string;
  side: "A" | "B";
  slot: "a1" | "a2" | "b1" | "b2";
  handicap_index: number | null;
  course_handicap: number | null;
};

type Hole = {
  hole_number: number;
  par: number;
  stroke_index: number;
  yardage: number | null;
};

type Marker = {
  hole_number: number;
  winner: "A" | "B" | "HALVE" | null;
};

type LoadedMatch = {
  match: {
    id: string;
    round_id: string;
    round_number: number;
    date: string | null;
    ghost_team: "A" | "B" | null;
    is_locked: boolean;
    locked_at: string | null;
    handicap_allowance_pct: number;
    show_singles: boolean;
    round_format?:
      | "standard"
      | "team_only"
      | "team_only_3v3"
      | "nassau"
      | "foursome_sum2"
      | "friday_combined";
    team_status: string;
    singles1_status: string;
    singles2_status: string;
    team_markers: Marker[];
    singles1_markers: Marker[];
    singles2_markers: Marker[];
    nassau?: {
      front: { status: string; markers: Marker[] };
      back: { status: string; markers: Marker[] };
      total: { status: string; markers: Marker[] };
    } | null;
    foursome?: {
      status: string;
      markers: Marker[];
    } | null;
    course: {
      id: string;
      name: string;
      tees: string;
      slope: number;
      rating: number;
      par: number;
    };
  };
  players: LoadedPlayer[];
  course_handicaps: Record<string, number | null>;
  holes: Hole[];
  scores: Record<number, Record<string, number | null>>;
  strokes_received: Record<string, Record<number, number>>;
};

function currentHoleResult(markers: Marker[], currentHole: number) {
  const marker = markers.find((m) => m.hole_number === currentHole);
  if (!marker || marker.winner === null) return "No result yet";
  if (marker.winner === "HALVE") return "Halved";
  return marker.winner === "A" ? "Team/Side A won hole" : "Team/Side B won hole";
}

function markerSymbol(winner: "A" | "B" | "HALVE" | null) {
  if (winner === "A") return "A";
  if (winner === "B") return "B";
  if (winner === "HALVE") return "—";
  return "";
}

function MatchStrip({
  markers,
  currentHole,
}: {
  markers: Marker[];
  currentHole: number;
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {markers.map((marker) => {
        const isCurrent = marker.hole_number === currentHole;

        let bg = "bg-gray-100";
        let text = "text-gray-500";

        if (marker.winner === "A") {
          bg = "bg-blue-100";
          text = "text-blue-700";
        } else if (marker.winner === "B") {
          bg = "bg-red-100";
          text = "text-red-700";
        } else if (marker.winner === "HALVE") {
          bg = "bg-gray-200";
          text = "text-gray-700";
        }

        return (
          <div
            key={marker.hole_number}
            className={`flex h-7 min-w-7 items-center justify-center rounded border px-2 text-xs ${
              isCurrent ? "border-black font-semibold" : "border-gray-300"
            } ${bg} ${text}`}
            title={`Hole ${marker.hole_number}`}
          >
            {markerSymbol(marker.winner) || marker.hole_number}
          </div>
        );
      })}
    </div>
  );
}

function MatchViewInner() {
  const [eventCode, setEventCode] = useState("GOLF26");
  const [eventReady, setEventReady] = useState(false);
  const [round, setRound] = useState(1);
  const [matchIndex, setMatchIndex] = useState(0);
  const [currentHole, setCurrentHole] = useState(1);
  const [showMatchProgress, setShowMatchProgress] = useState(true);
  const [showScorecard, setShowScorecard] = useState(false);

  const [matches, setMatches] = useState<Match[]>([]);
  const [matchData, setMatchData] = useState<LoadedMatch | null>(null);

  const [loadingMatches, setLoadingMatches] = useState(false);
  const [loadingMatch, setLoadingMatch] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const searchParams = useSearchParams();
  const queryRound = Number(searchParams.get("round") ?? "1");
  const queryMatch = Number(searchParams.get("match") ?? "1");

  useEffect(() => {
    setEventCode(resolveEventCode());
    setEventReady(true);
  }, []);

  useEffect(() => {
    if (!eventReady) return;
    void loadMatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventReady, eventCode, round]);

  useEffect(() => {
    if (matchIndex >= matches.length) {
      setMatchIndex(0);
    }
  }, [matchIndex, matches.length]);

  useEffect(() => {
    const selectedMatch = matches[matchIndex];
    if (!selectedMatch) {
      setMatchData(null);
      return;
    }

    void loadMatch(selectedMatch.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchIndex, matches]);

  useEffect(() => {
    if (queryRound >= 1 && queryRound <= 4) {
      setRound(queryRound);
    }
  }, [queryRound]);

  useEffect(() => {
    if (matches.length > 0 && queryMatch >= 1 && queryMatch <= matches.length) {
      setMatchIndex(queryMatch - 1);
    }
  }, [matches.length, queryMatch]);

  async function loadMatches() {
    setLoadingMatches(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/public/get-round-matches?event_code=${encodeURIComponent(
          eventCode
        )}&round=${round}`
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setMatches([]);
        setMatchData(null);
        setError(data?.error ?? "Failed to load matches");
        return;
      }

      setMatches(
        (data.matches || []).map((m: any) => ({
          id: m.id ?? m.match_id,
        }))
      );
      setCurrentHole(1);
    } finally {
      setLoadingMatches(false);
    }
  }

  async function loadMatch(matchId: string) {
    setLoadingMatch(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/score-entry/load-match?match_id=${encodeURIComponent(matchId)}`
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setMatchData(null);
        setError(data?.error ?? "Failed to load match");
        return;
      }

      setMatchData(data as LoadedMatch);
    } finally {
      setLoadingMatch(false);
    }
  }

  const selectedMatch = matches[matchIndex];
  const hole = matchData?.holes.find((h) => h.hole_number === currentHole) ?? null;
  const holeScores = matchData?.scores[currentHole] ?? {};
  const teamAPlayers = matchData?.players.filter((p) => p.side === "A") ?? [];
  const teamBPlayers = matchData?.players.filter((p) => p.side === "B") ?? [];

  function grossFor(playerId: string) {
    const value = holeScores[playerId];
    return value == null ? "—" : String(value);
  }

  function strokesFor(playerId: string) {
    return matchData?.strokes_received[playerId]?.[currentHole] ?? 0;
  }

  function netFor(playerId: string) {
    const gross = holeScores[playerId];
    if (gross == null) return "—";
    return String(gross - strokesFor(playerId));
  }

  if (loadingMatches) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold">Match View</h1>
        <p className="mt-4">Loading matches...</p>
      </div>
    );
  }

  if (!selectedMatch) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold">Match View</h1>
        <p className="mt-4">No matches found for this round.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl p-4">
      <h1 className="text-2xl font-bold">Match View</h1>

      <div className="mt-6 flex gap-4">
        <div>
          <label className="mb-1 block text-sm">Round</label>
          <select
            value={round}
            onChange={(e) => setRound(Number(e.target.value))}
            className="rounded border px-3 py-2"
          >
            {[1, 2, 3, 4].map((roundNumber) => (
              <option key={roundNumber} value={roundNumber}>
                Round {roundNumber}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm">Match</label>
          <select
            value={matchIndex}
            onChange={(e) => setMatchIndex(Number(e.target.value))}
            className="rounded border px-3 py-2"
          >
            {matches.map((_, index) => (
              <option key={index} value={index}>
                Match {index + 1}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loadingMatch || !matchData || !hole ? (
        <p className="mt-6">Loading match details...</p>
      ) : (
        <>
          <div className="mt-6 rounded-xl border p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-sm text-gray-500">
                  {matchData.match.course.name}{" "}
                  {matchData.match.course.tees ? `• ${matchData.match.course.tees}` : ""}
                </div>

                <div className="mt-1 text-2xl font-semibold">Hole {hole.hole_number}</div>

                <div className="mt-1 text-sm text-gray-600">
                  Par {hole.par}
                  {hole.yardage ? ` • ${hole.yardage} yds` : ""}
                  {" • "}
                  Stroke Index {hole.stroke_index}
                </div>

                {(matchData.match.round_format === "nassau" ||
                  matchData.match.round_format === "friday_combined") &&
                matchData.match.nassau ? (
                  <>
                    <div className="mt-2 space-y-0.5">
                      <div className="text-sm font-semibold text-blue-600">
                        Front 9: {matchData.match.nassau.front.status}
                      </div>
                      <div className="text-sm font-semibold text-blue-600">
                        Back 9: {matchData.match.nassau.back.status}
                      </div>
                      <div className="text-sm font-semibold text-blue-600">
                        Total 18: {matchData.match.nassau.total.status}
                      </div>
                    </div>

                    {matchData.match.round_format === "friday_combined" &&
                    matchData.match.foursome ? (
                      <div className="mt-2 text-sm font-semibold text-purple-700">
                        Foursome Match (2 best balls):{" "}
                        {matchData.match.foursome.status}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div className="mt-2 text-sm font-semibold text-blue-600">
                    {matchData.match.round_format === "foursome_sum2"
                      ? "Foursome Match (2 best balls): "
                      : "Team Match: "}
                    {matchData.match.team_status}
                  </div>
                )}

                {matchData.match.show_singles && (
                  <>
                    <div className="text-sm text-gray-600">
                      {teamAPlayers[0]?.name} vs {teamBPlayers[0]?.name}:{" "}
                      {matchData.match.singles1_status}
                    </div>
                    <div className="text-sm text-gray-600">
                      {teamAPlayers[1]?.name} vs {teamBPlayers[1]?.name}:{" "}
                      {matchData.match.singles2_status}
                    </div>
                  </>
                )}
              </div>
            </div>

            {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setShowMatchProgress((prev) => !prev)}
                className="text-xs font-semibold uppercase tracking-wide text-blue-600"
              >
                {showMatchProgress ? "Hide Match Progress" : "Show Match Progress"}
              </button>

              <button
                type="button"
                onClick={() => setShowScorecard((prev) => !prev)}
                className="text-xs font-semibold uppercase tracking-wide text-blue-600"
              >
                {showScorecard ? "Hide Scorecard" : "View Scorecard"}
              </button>
            </div>

            {showScorecard && (
              <GroupScorecard
                holes={matchData.holes}
                players={matchData.players}
                scores={matchData.scores}
                strokesReceived={matchData.strokes_received}
                netLabel={
                  matchData.match.round_format === "friday_combined"
                    ? "Net (Nassau)"
                    : "Net"
                }
              />
            )}

            {showMatchProgress && (
              <>
                <div className="mt-3 text-xs text-gray-600">
                  Hole {currentHole} result:
                </div>
                {matchData.match.round_format === "nassau" &&
                matchData.match.nassau ? (
                  <div className="text-xs text-gray-600">
                    This hole:{" "}
                    {currentHoleResult(
                      matchData.match.nassau.total.markers,
                      currentHole
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-gray-600">
                    Team Match:{" "}
                    {currentHoleResult(matchData.match.team_markers, currentHole)}
                  </div>
                )}
                {matchData.match.show_singles && (
                  <>
                    <div className="text-xs text-gray-600">
                      {teamAPlayers[0]?.name} vs {teamBPlayers[0]?.name}:{" "}
                      {currentHoleResult(matchData.match.singles1_markers, currentHole)}
                    </div>
                    <div className="text-xs text-gray-600">
                      {teamAPlayers[1]?.name} vs {teamBPlayers[1]?.name}:{" "}
                      {currentHoleResult(matchData.match.singles2_markers, currentHole)}
                    </div>
                  </>
                )}

                {matchData.match.round_format === "nassau" &&
                matchData.match.nassau ? (
                  <>
                    <div className="mt-4">
                      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Front 9
                      </div>
                      <MatchStrip
                        markers={matchData.match.nassau.front.markers}
                        currentHole={currentHole}
                      />
                    </div>
                    <div className="mt-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Back 9
                      </div>
                      <MatchStrip
                        markers={matchData.match.nassau.back.markers}
                        currentHole={currentHole}
                      />
                    </div>
                    <div className="mt-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Total 18
                      </div>
                      <MatchStrip
                        markers={matchData.match.nassau.total.markers}
                        currentHole={currentHole}
                      />
                    </div>
                  </>
                ) : (
                  <div className="mt-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Team Match Progress
                    </div>
                    <MatchStrip
                      markers={matchData.match.team_markers}
                      currentHole={currentHole}
                    />
                  </div>
                )}

                {matchData.match.show_singles && (
                  <>
                    <div className="mt-3">
                      <div className="text-xs font-semibold uppercase tracking-wide">
                        <span className="text-blue-600">
                          {teamAPlayers[0]?.name} (A)
                        </span>
                        {" vs "}
                        <span className="text-red-600">
                          {teamBPlayers[0]?.name} (B)
                        </span>
                      </div>
                      <MatchStrip
                        markers={matchData.match.singles1_markers}
                        currentHole={currentHole}
                      />
                    </div>

                    <div className="mt-3">
                      <div className="text-xs font-semibold uppercase tracking-wide">
                        <span className="text-blue-600">
                          {teamAPlayers[1]?.name} (A)
                        </span>
                        {" vs "}
                        <span className="text-red-600">
                          {teamBPlayers[1]?.name} (B)
                        </span>
                      </div>
                      <MatchStrip
                        markers={matchData.match.singles2_markers}
                        currentHole={currentHole}
                      />
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4">
            <div className="rounded-xl border p-4">
              <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                Team A
              </div>
              <div className="mt-3 space-y-3">
                {teamAPlayers.map((player) => (
                  <div key={player.id} className="flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium">{player.name}</div>
                      <div
                        className={`text-xs ${
                          strokesFor(player.id) > 0
                            ? "font-semibold text-gray-900"
                            : "text-gray-500"
                        }`}
                      >
                        Gross {grossFor(player.id)} • Net {netFor(player.id)} • CH{" "}
                        {player.course_handicap ?? "—"} •{" "}
                        {strokesFor(player.id) > 0
                          ? `Gets ${strokesFor(player.id)}`
                          : "No stroke here"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border p-4">
              <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                Team B
              </div>
              <div className="mt-3 space-y-3">
                {teamBPlayers.map((player) => (
                  <div key={player.id} className="flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium">{player.name}</div>
                      <div
                        className={`text-xs ${
                          strokesFor(player.id) > 0
                            ? "font-semibold text-gray-900"
                            : "text-gray-500"
                        }`}
                      >
                        Gross {grossFor(player.id)} • Net {netFor(player.id)} • CH{" "}
                        {player.course_handicap ?? "—"} •{" "}
                        {strokesFor(player.id) > 0
                          ? `Gets ${strokesFor(player.id)}`
                          : "No stroke here"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6">
            <div className="flex gap-3">
              <button
                onClick={() => setCurrentHole((prev) => Math.max(1, prev - 1))}
                className="flex-1 rounded border px-4 py-3"
                disabled={currentHole === 1}
              >
                Previous Hole
              </button>

              <button
                onClick={() =>
                  setCurrentHole((prev) =>
                    Math.min(
                      matchData.holes[matchData.holes.length - 1]?.hole_number ?? 18,
                      prev + 1
                    )
                  )
                }
                className="flex-1 rounded border px-4 py-3"
                disabled={
                  currentHole ===
                  (matchData.holes[matchData.holes.length - 1]?.hole_number ?? 18)
                }
              >
                Next Hole
              </button>
            </div>

            <div className="mt-3 overflow-x-auto">
              <div className="flex min-w-max gap-2">
                {matchData.holes.map((h) => {
                  const holeScores = matchData.scores[h.hole_number] ?? {};
                  const hasAnyScores = Object.values(holeScores).some(
                    (value) => value !== null && value !== undefined
                  );

                  return (
                    <button
                      key={h.hole_number}
                      type="button"
                      onClick={() => setCurrentHole(h.hole_number)}
                      className={`relative h-8 min-w-[28px] rounded border text-sm ${
                        currentHole === h.hole_number
                          ? "border-black bg-black text-white"
                          : "border-gray-300 bg-white text-gray-700"
                      }`}
                    >
                      {h.hole_number}

                      {hasAnyScores && (
                        <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-white bg-green-500" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function MatchViewPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8">
          <h1 className="text-2xl font-bold">Match View</h1>
          <p className="mt-4">Loading match view...</p>
        </div>
      }
    >
      <MatchViewInner />
    </Suspense>
  );
}