"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
    status: string;
    team_status: string;
    singles1_status: string;
    singles2_status: string;
    show_singles: boolean;
    round_format?:
      | "standard"
      | "team_only"
      | "team_only_3v3"
      | "nassau"
      | "foursome_sum2"
      | "friday_combined";
    team_markers: { hole_number: number; winner: "A" | "B" | "HALVE" | null }[];
    singles1_markers: { hole_number: number; winner: "A" | "B" | "HALVE" | null }[];
    singles2_markers: { hole_number: number; winner: "A" | "B" | "HALVE" | null }[];
    nassau?: {
      front: { status: string; markers: { hole_number: number; winner: "A" | "B" | "HALVE" | null }[] };
      back: { status: string; markers: { hole_number: number; winner: "A" | "B" | "HALVE" | null }[] };
      total: { status: string; markers: { hole_number: number; winner: "A" | "B" | "HALVE" | null }[] };
    } | null;
    foursome?: {
      status: string;
      markers: { hole_number: number; winner: "A" | "B" | "HALVE" | null }[];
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
  foursome_strokes_received?: Record<string, Record<number, number>> | null;
};

export default function ScoreEntryPage() {
  const [eventCode, setEventCode] = useState("GOLF26");
  const [eventReady, setEventReady] = useState(false);
  const [round, setRound] = useState(1);
  const [matchIndex, setMatchIndex] = useState(0);
  const [currentHole, setCurrentHole] = useState(1);
  const [showMatchProgress, setShowMatchProgress] = useState(false);
  const [showScorecard, setShowScorecard] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchData, setMatchData] = useState<LoadedMatch | null>(null);
  const [draftScores, setDraftScores] = useState<
    Record<number, Record<string, number | null>>
  >({});

  const [loadingMatches, setLoadingMatches] = useState(false);
  const [loadingMatch, setLoadingMatch] = useState(false);
  const [savingHole, setSavingHole] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveRequestId = useRef(0);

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
      setDraftScores({});
      return;
    }

    void loadMatch(selectedMatch.id);
  }, [matchIndex, matches]);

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

  async function loadMatch(
    matchId: string,
    options?: { preserveHole?: boolean; silent?: boolean }
  ) {
    if (!options?.silent) {
      setLoadingMatch(true);
    }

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
      setDraftScores({});

      if (options?.preserveHole) {
        setCurrentHole((prev) => {
          const loaded = data as LoadedMatch;
          const holeExists = loaded.holes.some(
            (loadedHole) => loadedHole.hole_number === prev
          );
          return holeExists ? prev : 1;
        });
      } else {
        setCurrentHole(1);
      }
    } finally {
      if (!options?.silent) {
        setLoadingMatch(false);
      }
    }
  }

  async function saveHoleScores(
    holeNumber: number,
    nextScores: Record<string, number | null>
  ) {
    if (!matchData) return;

    const requestId = ++saveRequestId.current;
    setSavingHole(true);
    setError(null);

    const payloadScores = Object.fromEntries(
      matchData.players.map((player) => [player.id, nextScores[player.id] ?? null])
    );

    try {
      const res = await fetch("/api/score-entry/save-hole", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          match_id: matchData.match.id,
          hole_number: holeNumber,
          scores: payloadScores,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (saveRequestId.current === requestId) {
          setError(data?.error ?? "Failed to save hole");
        }
        return;
      }

      if (saveRequestId.current !== requestId) return;

      await loadMatch(matchData.match.id, {
        preserveHole: true,
        silent: true,
      });
    } finally {
      if (saveRequestId.current === requestId) {
        setSavingHole(false);
      }
    }
  }

  function updateScore(playerId: string, value: string) {
    if (!matchData) return;

    const trimmed = value.trim();
    const parsed = trimmed === "" ? null : Number(trimmed);

    if (
      parsed !== null &&
      (!Number.isInteger(parsed) || parsed < 1 || parsed > 20)
    ) {
      setError("Scores must be whole numbers between 1 and 20.");
      return;
    }

    setError(null);

    setDraftScores((prev) => ({
      ...prev,
      [currentHole]: {
        ...(prev[currentHole] ?? {}),
        [playerId]: parsed,
      },
    }));
  }

  async function handleSaveHole() {
    if (!matchData || matchData.match.is_locked) return;

    const mergedScores = Object.fromEntries(
      matchData.players.map((player) => {
        const savedValue = matchData.scores[currentHole]?.[player.id] ?? null;
        const draftValue =
          draftScores[currentHole] &&
          Object.prototype.hasOwnProperty.call(draftScores[currentHole], player.id)
            ? draftScores[currentHole][player.id]
            : undefined;

        return [player.id, draftValue !== undefined ? draftValue : savedValue];
      })
    ) as Record<string, number | null>;

    await saveHoleScores(currentHole, mergedScores);
  }

  const hole = useMemo(() => {
    return matchData?.holes.find((item) => item.hole_number === currentHole) ?? null;
  }, [currentHole, matchData?.holes]);

  const teamAPlayers = matchData?.players.filter((player) => player.side === "A") ?? [];
  const teamBPlayers = matchData?.players.filter((player) => player.side === "B") ?? [];

  function currentHoleDraftOrSavedScores() {
    if (!matchData) return {};

    return Object.fromEntries(
      matchData.players.map((player) => {
        const savedValue = matchData.scores[currentHole]?.[player.id] ?? null;
        const draftValue =
          draftScores[currentHole] &&
          Object.prototype.hasOwnProperty.call(draftScores[currentHole], player.id)
            ? draftScores[currentHole][player.id]
            : undefined;

        return [player.id, draftValue !== undefined ? draftValue : savedValue];
      })
    ) as Record<string, number | null>;
  }

  const holeScores = currentHoleDraftOrSavedScores();

  function scoreValue(playerId: string) {
    const value = holeScores[playerId];
    return value === null || typeof value === "undefined" ? "" : String(value);
  }

  function strokesFor(playerId: string) {
    return matchData?.strokes_received[playerId]?.[currentHole] ?? 0;
  }

  function foursomeStrokesFor(playerId: string) {
    return matchData?.foursome_strokes_received?.[playerId]?.[currentHole] ?? 0;
  }

  function currentHoleResult(
    markers: { hole_number: number; winner: "A" | "B" | "HALVE" | null }[]
  ) {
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
    markers: { hole_number: number; winner: "A" | "B" | "HALVE" | null }[];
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

  const selectedMatch = matches[matchIndex];

  function savedHoleStatus(holeNumber: number) {
    if (!matchData) return "none";

    const savedScores = matchData.scores[holeNumber] ?? {};
    const requiredPlayerCount = matchData.players.length;

    const savedCount = matchData.players.filter((player) => {
      const value = savedScores[player.id];
      return value !== null && value !== undefined;
    }).length;

    if (savedCount === 0) return "none";
    if (savedCount < requiredPlayerCount) return "partial";
    return "complete";
  }

  const hasUnsavedChanges = useMemo(() => {
    if (!matchData) return false;
    return !!draftScores[currentHole] && Object.keys(draftScores[currentHole]).length > 0;
  }, [currentHole, draftScores, matchData]);

  if (loadingMatches) {
    return (
      <div className="p-8">
        <h1 className="text-xl font-bold">Score Entry</h1>
        <p className="mt-4">Loading matches…</p>
      </div>
    );
  }

  if (!selectedMatch) {
    return (
      <div className="p-8">
        <h1 className="text-xl font-bold">Score Entry</h1>
        <p className="mt-4">No matches found for this round.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl p-4">
      <h1 className="text-2xl font-bold">Score Entry</h1>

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
        <p className="mt-6">Loading match details…</p>
      ) : (
        <>
          <div className="mt-6 rounded-xl border p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-sm text-gray-500">
                  {matchData.match.course.name}{" "}
                  {matchData.match.course.tees ? `• ${matchData.match.course.tees}` : ""}
                </div>

                <div className="mt-1 text-2xl font-semibold">
  Hole {hole.hole_number}
</div>

<div className="mt-1 text-sm text-gray-600">
  Par {hole.par}
  {hole.yardage ? ` • ${hole.yardage} yds` : ""}
  {" • "}
  Index {hole.stroke_index}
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
        Foursome Match (2 best balls): {matchData.match.foursome.status}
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

              <div className="text-right text-sm">
                {savingHole ? <div>Saving…</div> : <div>Manual save</div>}
                {matchData.match.is_locked && (
                  <div className="mt-1 font-medium text-red-600">Match locked</div>
                )}
              </div>
            </div>

            {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

            <div className="mt-3 text-xs text-gray-500">
              {hasUnsavedChanges && !matchData.match.is_locked
                ? "Unsaved changes on this hole"
                : "Saved scores shown in hole dots below"}
            </div>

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

                {matchData.match.round_format === "nassau" && matchData.match.nassau ? (
                  <div className="text-xs text-gray-600">
                    This hole: {currentHoleResult(matchData.match.nassau.total.markers)}
                  </div>
                ) : (
                  <div className="text-xs text-gray-600">
                    Team Match: {currentHoleResult(matchData.match.team_markers)}
                  </div>
                )}

                {matchData.match.show_singles && (
                  <>
                    <div className="text-xs text-gray-600">
                      {teamAPlayers[0]?.name} vs {teamBPlayers[0]?.name}:{" "}
                      {currentHoleResult(matchData.match.singles1_markers)}
                    </div>

                    <div className="text-xs text-gray-600">
                      {teamAPlayers[1]?.name} vs {teamBPlayers[1]?.name}:{" "}
                      {currentHoleResult(matchData.match.singles2_markers)}
                    </div>
                  </>
                )}

                {matchData.match.round_format === "nassau" && matchData.match.nassau ? (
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
                      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        {teamAPlayers[0]?.name} vs {teamBPlayers[0]?.name}
                      </div>
                      <MatchStrip
                        markers={matchData.match.singles1_markers}
                        currentHole={currentHole}
                      />
                    </div>

                    <div className="mt-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        {teamAPlayers[1]?.name} vs {teamBPlayers[1]?.name}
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

          <div className="mt-6 space-y-4">
            <div className="rounded-xl border p-4">
              <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                Team A
              </div>
              <div className="mt-3 space-y-3">
                {teamAPlayers.map((player) => (
                  <div
                    key={player.id}
                    className="flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-medium">{player.name}</div>
                      {matchData.match.round_format === "friday_combined" ? (
                        <div className="text-xs">
                          <div className="text-gray-600">
                            CH {player.course_handicap ?? "—"}
                          </div>
                          <div
                            className={
                              strokesFor(player.id) > 0
                                ? "font-semibold text-gray-900"
                                : "text-gray-500"
                            }
                          >
                            Nassau:{" "}
                            {strokesFor(player.id) > 0
                              ? `Gets ${strokesFor(player.id)}`
                              : "No stroke here"}
                          </div>
                          <div
                            className={
                              foursomeStrokesFor(player.id) > 0
                                ? "font-semibold text-gray-900"
                                : "text-gray-500"
                            }
                          >
                            Team Match:{" "}
                            {foursomeStrokesFor(player.id) > 0
                              ? `Gets ${foursomeStrokesFor(player.id)}`
                              : "No stroke here"}
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`text-xs ${
                            strokesFor(player.id) > 0
                              ? "font-semibold text-gray-900"
                              : "text-gray-500"
                          }`}
                        >
                          CH {player.course_handicap ?? "—"} •{" "}
                          {strokesFor(player.id) > 0
                            ? `Gets ${strokesFor(player.id)}`
                            : "No stroke here"}
                        </div>
                      )}
                    </div>

                    <input
                      type="number"
                      min={1}
                      max={20}
                      inputMode="numeric"
                      className="w-20 rounded border px-3 py-2 text-center"
                      value={scoreValue(player.id)}
                      onChange={(e) => updateScore(player.id, e.target.value)}
                      disabled={matchData.match.is_locked}
                    />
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
                  <div
                    key={player.id}
                    className="flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-medium">{player.name}</div>
                      {matchData.match.round_format === "friday_combined" ? (
                        <div className="text-xs">
                          <div className="text-gray-600">
                            CH {player.course_handicap ?? "—"}
                          </div>
                          <div
                            className={
                              strokesFor(player.id) > 0
                                ? "font-semibold text-gray-900"
                                : "text-gray-500"
                            }
                          >
                            Nassau:{" "}
                            {strokesFor(player.id) > 0
                              ? `Gets ${strokesFor(player.id)}`
                              : "No stroke here"}
                          </div>
                          <div
                            className={
                              foursomeStrokesFor(player.id) > 0
                                ? "font-semibold text-gray-900"
                                : "text-gray-500"
                            }
                          >
                            Team Match:{" "}
                            {foursomeStrokesFor(player.id) > 0
                              ? `Gets ${foursomeStrokesFor(player.id)}`
                              : "No stroke here"}
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`text-xs ${
                            strokesFor(player.id) > 0
                              ? "font-semibold text-gray-900"
                              : "text-gray-500"
                          }`}
                        >
                          CH {player.course_handicap ?? "—"} •{" "}
                          {strokesFor(player.id) > 0
                            ? `Gets ${strokesFor(player.id)}`
                            : "No stroke here"}
                        </div>
                      )}
                    </div>

                    <input
                      type="number"
                      min={1}
                      max={20}
                      inputMode="numeric"
                      className="w-20 rounded border px-3 py-2 text-center"
                      value={scoreValue(player.id)}
                      onChange={(e) => updateScore(player.id, e.target.value)}
                      disabled={matchData.match.is_locked}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 flex gap-3">
            <button
              onClick={handleSaveHole}
              className="flex-1 rounded border bg-blue-600 px-4 py-3 text-white disabled:opacity-60"
              disabled={savingHole || matchData.match.is_locked}
            >
              {savingHole ? "Saving…" : "Save Hole"}
            </button>
          </div>

          <div className="mt-3">
            <div className="flex gap-3">
              <button
                onClick={() => setCurrentHole((prev) => Math.max(1, prev - 1))}
                className="flex-1 rounded border px-4 py-3"
                disabled={currentHole === 1}
              >
                Previous Hole
              </button>

              {currentHole <
              (matchData.holes[matchData.holes.length - 1]?.hole_number ?? 18) ? (
                <button
                  onClick={() =>
                    setCurrentHole((prev) =>
                      Math.min(
                        matchData.holes[matchData.holes.length - 1]?.hole_number ??
                          18,
                        prev + 1
                      )
                    )
                  }
                  className="flex-1 rounded border px-4 py-3"
                >
                  Next Hole
                </button>
              ) : (
                <button
                  onClick={async () => {
                    if (!matchData) return;

                    if (hasUnsavedChanges) {
                      alert("Please save this hole before completing the match.");
                      return;
                    }

                    const confirmLock = confirm(
                      "Complete this match and lock the scores?"
                    );

                    if (!confirmLock) return;

                    const res = await fetch("/api/score-entry/lock-match", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify({
                        matchId: matchData.match.id,
                      }),
                    });

                    if (res.ok) {
                      alert("Match locked.");
                      window.location.reload();
                    } else {
                      alert("Failed to lock match.");
                    }
                  }}
                  className="flex-1 rounded border bg-green-600 px-4 py-3 text-white"
                  disabled={matchData.match.is_locked}
                >
                  {matchData.match.is_locked ? "Match Locked" : "Complete Match"}
                </button>
              )}
            </div>

            <div className="mt-3 overflow-x-auto">
              <div className="flex min-w-max gap-2">
                {matchData.holes.map((h) => {
                  const status = savedHoleStatus(h.hole_number);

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

                      {status === "complete" && (
                        <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-white bg-green-500" />
                      )}

                      {status === "partial" && (
                        <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-white bg-orange-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-2 text-center text-xs text-gray-500">
              Tip: Use one device per match for score entry.
            </div>
          </div>
        </>
      )}
    </div>
  );
}