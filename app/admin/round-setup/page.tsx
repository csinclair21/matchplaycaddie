"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Player = {
  id: string;
  name: string;
  team_id: string | null;
};

type Team = {
  id: string;
  name: string;
};

type Course = {
  id: string;
  name: string;
  tees: string | null;
  slope_rating?: number | null;
  course_rating?: number | null;
};

type RoundRow = {
  id: string;
  round_number: number;
  date: string | null;
  course_name: string | null;
  tees_name: string | null;
  slope: number | null;
  rating: number | null;
  par: number | null;
  round_format: string | null;
};

type MatchState = {
  a1: string;
  a2: string;
  b1: string;
  b2: string;
  ghostTeam: "" | "A" | "B";
  teeTime: string;
};

export default function AdminRoundSetupPage() {
  const [eventCode, setEventCode] = useState("GOLF26");

  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [rounds, setRounds] = useState<RoundRow[]>([]);
  const [roundsLoaded, setRoundsLoaded] = useState(false);

  const [selectedRound, setSelectedRound] = useState(1);
  const [roundFormat, setRoundFormat] = useState("standard");
  const [roundDate, setRoundDate] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");

  const emptyMatches: MatchState[] = [
    { a1: "", a2: "", b1: "", b2: "", ghostTeam: "", teeTime: "" },
    { a1: "", a2: "", b1: "", b2: "", ghostTeam: "", teeTime: "" },
  ];

  const [matches, setMatches] = useState<MatchState[]>(emptyMatches);

  useEffect(() => {
    const code = (localStorage.getItem("event_code") ?? "GOLF26")
      .toUpperCase()
      .trim();
    setEventCode(code || "GOLF26");
  }, []);

  useEffect(() => {
    loadBase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventCode]);

  async function loadBase() {
    const [p, t, c, r] = await Promise.all([
      fetch(`/api/admin/list-players?event_code=${eventCode}`, {
        credentials: "include",
      }).then((res) => res.json()),
      fetch(`/api/admin/list-teams?event_code=${eventCode}`, {
        credentials: "include",
      }).then((res) => res.json()),
      fetch(`/api/admin/list-courses?event_code=${eventCode}`, {
        credentials: "include",
      }).then((res) => res.json()),
      fetch(`/api/admin/list-rounds?event_code=${eventCode}`, {
        credentials: "include",
      }).then((res) => res.json()),
    ]);

    setPlayers(p.players ?? []);
    setTeams(t.teams ?? []);
    setCourses(c.courses ?? []);
    setRounds(r.rounds ?? []);
    setRoundsLoaded(true);
  }

  const teamA = useMemo(() => {
    const t = teams[0];
    return players.filter((p) => p.team_id === t?.id);
  }, [players, teams]);

  const teamB = useMemo(() => {
    const t = teams[1];
    return players.filter((p) => p.team_id === t?.id);
  }, [players, teams]);

  const selectedRoundRow = useMemo(
    () => rounds.find((r) => r.round_number === selectedRound) ?? null,
    [rounds, selectedRound]
  );

  useEffect(() => {
    if (!roundsLoaded) return;
    loadRound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRound, roundsLoaded]);

  async function loadRound() {
    const res = await fetch(
      `/api/admin/get-round-matches?event_code=${eventCode}&round_number=${selectedRound}`,
      { credentials: "include" }
    );

    const j = await res.json();
    if (!res.ok) return;

    if (!j.matches || j.matches.length === 0) {
      setMatches(emptyMatches);
    } else {
      const loadedMatches = j.matches.map((m: any) => ({
        a1: m.team_a1_player_id ?? "",
        a2: m.team_a2_player_id ?? "",
        b1: m.team_b1_player_id ?? "",
        b2: m.team_b2_player_id ?? "",
        ghostTeam: m.ghost_team ?? "",
        teeTime: m.tee_time ?? "",
      }));

      setMatches([
        loadedMatches[0] ?? emptyMatches[0],
        loadedMatches[1] ?? emptyMatches[1],
      ]);
    }

    const existingRound = rounds.find((r) => r.round_number === selectedRound);

    setRoundFormat(existingRound?.round_format ?? "standard");
    setRoundDate(existingRound?.date ?? "");

    if (!existingRound?.course_name || !existingRound?.tees_name) {
      setSelectedCourseId("");
      return;
    }

    const matchingCourse = courses.find(
      (c) =>
        c.name === existingRound.course_name &&
        (c.tees ?? "") === (existingRound.tees_name ?? "")
    );

    setSelectedCourseId(matchingCourse?.id ?? "");
  }

  async function saveRound() {
    const selectedCourse = courses.find((c) => c.id === selectedCourseId);

    if (!selectedCourse) {
      alert("Please select a course before saving the round.");
      return;
    }

    // Nassau duplicate guard: a player may not occupy more than one slot in a match.
    if (roundFormat === "nassau") {
      for (let i = 0; i < matches.length; i++) {
        const m = matches[i];
        const ids = [m.a1, m.a2, m.b1, m.b2].filter((id) => id !== "");
        if (new Set(ids).size !== ids.length) {
          alert(
            `Match ${i + 1}: the same player is assigned to more than one slot. Each player can only be in one slot.`
          );
          return;
        }
      }
    }

    // Foursome-vs-foursome duplicate guard: it's one combined match across both
    // rows, so no player may appear in more than one of the 8 slots in the round.
    // friday_combined shares this rule (8 distinct players across both rows).
    if (roundFormat === "foursome_sum2" || roundFormat === "friday_combined") {
      const allIds = matches
        .flatMap((m) => [m.a1, m.a2, m.b1, m.b2])
        .filter((id) => id !== "");
      if (new Set(allIds).size !== allIds.length) {
        alert(
          "A player is assigned to more than one slot in this round. Each of the 8 players can appear only once across both matches."
        );
        return;
      }
    }

    const holesRes = await fetch(
      `/api/admin/get-course-holes?course_id=${encodeURIComponent(selectedCourse.id)}`,
      { credentials: "include" }
    );
    const holesJson = await holesRes.json();

    if (!holesRes.ok || !holesJson.holes || holesJson.holes.length !== 18) {
      alert("Selected course does not have a full 18-hole setup yet.");
      return;
    }

    const par = holesJson.holes.reduce(
      (sum: number, hole: { par: number }) => sum + Number(hole.par ?? 0),
      0
    );

    const res = await fetch("/api/admin/save-round", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventCode,
        roundNumber: selectedRound,
        roundFormat,
        date: roundDate || null,
        courseName: selectedCourse.name,
        teesName: selectedCourse.tees,
        slope: selectedCourse.slope_rating ?? 113,
        rating: selectedCourse.course_rating ?? 72,
        par,
        matches,
      }),
    });

    const j = await res.json();
    if (!res.ok) {
      alert(j.error ?? "Save failed");
      return;
    }

    await loadBase();
    await loadRound();
    alert("Round saved.");
  }

  async function clearRoundScores() {
    const confirmed = window.confirm(
      `Are you sure you want to delete all saved scores for Round ${selectedRound}? This cannot be undone.`
    );

    if (!confirmed) return;

    const res = await fetch("/api/admin/clear-round-scores", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventCode,
        roundNumber: selectedRound,
      }),
    });

    const j = await res.json();

    if (!res.ok) {
      alert(j.error ?? "Failed to clear round scores");
      return;
    }

    alert(
      j.deletedCount > 0
        ? `Cleared ${j.deletedCount} score entries for Round ${selectedRound}.`
        : `No scores existed for Round ${selectedRound}.`
    );
  }

  function playerOption(p: Player) {
    return (
      <option key={p.id} value={p.id}>
        {p.name}
      </option>
    );
  }

  function updateMatch(idx: number, field: keyof MatchState, value: string) {
    setMatches((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: value };
      return copy;
    });
  }

  // Players available for a given slot's dropdown.
  // Non-Nassau formats keep the existing team filtering (A-slots = Team A,
  // B-slots = Team B), unchanged. Nassau (Option B) shows ALL players so both
  // 2-man pairs can come from the same foursome, and excludes any player
  // already chosen in the other three slots of that match (duplicate guard).
  function slotOptions(idx: number, slot: "a1" | "a2" | "b1" | "b2") {
    if (roundFormat !== "nassau" && roundFormat !== "friday_combined") {
      return slot.startsWith("a") ? teamA : teamB;
    }

    const m = matches[idx];
    const takenByOtherSlots = (["a1", "a2", "b1", "b2"] as const)
      .filter((s) => s !== slot)
      .map((s) => m[s])
      .filter((id) => id !== "");

    return players.filter((p) => !takenByOtherSlots.includes(p.id));
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-semibold">Admin • Round Setup</h1>
          <Link href="/admin/match-play" className="border rounded-md px-4 py-2">
            Match Play
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium">Round</label>
            <select
              className="mt-1 border rounded-md px-3 py-2"
              value={selectedRound}
              onChange={(e) => setSelectedRound(Number(e.target.value))}
            >
              {[1, 2, 3, 4].map((r) => (
                <option key={r} value={r}>
                  Round {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium">Round Format</label>
            <select
              className="mt-1 w-full border rounded-md px-3 py-2"
              value={roundFormat}
              onChange={(e) => setRoundFormat(e.target.value)}
            >
              <option value="standard">Standard Ryder Format (2v2 + singles)</option>
              <option value="team_only">Team Match Only (2v2)</option>
              <option value="team_only_3v3">Team Match Only (3v3)</option>
              <option value="nassau">Nassau (2v2 best ball — F/B/Total)</option>
              <option value="foursome_sum2">Foursome vs Foursome (2 best balls)</option>
              <option value="friday_combined">Friday Combined (Nassau + Foursome match)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium">Date</label>
            <input
              type="date"
              className="mt-1 w-full border rounded-md px-3 py-2"
              value={roundDate}
              onChange={(e) => setRoundDate(e.target.value)}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium">Course</label>
            <select
              className="mt-1 w-full border rounded-md px-3 py-2"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
            >
              <option value="">Select course</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                  {course.tees ? ` • ${course.tees}` : ""}
                </option>
              ))}
            </select>

            {selectedRoundRow?.course_name && selectedRoundRow?.tees_name ? (
              <p className="mt-2 text-xs text-gray-500">
                Saved for this round: {selectedRoundRow.course_name} •{" "}
                {selectedRoundRow.tees_name}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-8 space-y-8">
          {matches.map((m, idx) => (
            <div key={idx} className="rounded-xl border p-5">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-semibold text-lg">Match {idx + 1}</h3>
                <div className="w-48">
                  <label className="block text-sm font-medium">Tee Time</label>
                  <input
                    type="text"
                    placeholder="8:12 AM"
                    className="mt-1 w-full border rounded-md px-3 py-2"
                    value={m.teeTime}
                    onChange={(e) => updateMatch(idx, "teeTime", e.target.value)}
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="font-medium">Team A</h4>

                  <select
                    className="mt-2 w-full border rounded-md px-3 py-2"
                    value={m.a1}
                    onChange={(e) => updateMatch(idx, "a1", e.target.value)}
                  >
                    <option value="">A1</option>
                    {slotOptions(idx, "a1").map(playerOption)}
                  </select>

                  <select
                    className="mt-2 w-full border rounded-md px-3 py-2"
                    value={m.a2}
                    onChange={(e) => updateMatch(idx, "a2", e.target.value)}
                  >
                    <option value="">A2</option>
                    {slotOptions(idx, "a2").map(playerOption)}
                  </select>
                </div>

                <div>
                  <h4 className="font-medium">Team B</h4>

                  <select
                    className="mt-2 w-full border rounded-md px-3 py-2"
                    value={m.b1}
                    onChange={(e) => updateMatch(idx, "b1", e.target.value)}
                  >
                    <option value="">B1</option>
                    {slotOptions(idx, "b1").map(playerOption)}
                  </select>

                  <select
                    className="mt-2 w-full border rounded-md px-3 py-2"
                    value={m.b2}
                    onChange={(e) => updateMatch(idx, "b2", e.target.value)}
                  >
                    <option value="">B2</option>
                    {slotOptions(idx, "b2").map(playerOption)}
                  </select>
                </div>
              </div>

              <div className="mt-4">
                <label className="block text-sm font-medium">
                  Ghost (if applicable)
                </label>

                <select
                  className="mt-1 border rounded-md px-3 py-2"
                  value={m.ghostTeam}
                  onChange={(e) =>
                    updateMatch(
                      idx,
                      "ghostTeam",
                      e.target.value as "" | "A" | "B"
                    )
                  }
                >
                  <option value="">No Ghost</option>
                  <option value="A">Ghost on Team A</option>
                  <option value="B">Ghost on Team B</option>
                </select>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex gap-3">
          <button onClick={saveRound} className="border rounded-md px-6 py-2">
            Save Round
          </button>

          <button
            onClick={clearRoundScores}
            className="border rounded-md px-6 py-2 text-red-600 border-red-300"
          >
            Clear Round Scores
          </button>
        </div>
      </div>
    </div>
  );
}