"use client";

import { useEffect, useMemo, useState } from "react";
import { resolveEventCode } from "@/lib/eventCode";

type PlayerOption = {
  id: string;
  name: string;
};

type ScheduleRound = {
  roundNumber: number;
  date: string | null;
  teeTime: string | null;
  courseName: string;
  teesName: string;
  matchNumber: number | null;
  playing: boolean;
  teammates: string[];
  opponents: string[];
  individualOpponent: string | null;
  holes: { hole_number: number; par: number }[];
  grossByHole: Record<number, number | null>;
  netByHole: Record<number, number | null>;
};

type ScheduleData = {
  playerName: string;
  rounds: ScheduleRound[];
};

function sumValues(values: (number | null)[]) {
  const actual = values.filter((v): v is number => v !== null);
  return actual.length ? actual.reduce((a, b) => a + b, 0) : null;
}

export default function SchedulePage() {
  const [eventCode, setEventCode] = useState("GOLF26");
  const [eventReady, setEventReady] = useState(false);
  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState("");
  const [data, setData] = useState<ScheduleData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const playerId = localStorage.getItem("player_id") ?? "";
    setEventCode(resolveEventCode());
    setEventReady(true);
    setSelectedPlayerId(playerId);
  }, []);

  useEffect(() => {
    if (!eventReady) return;
    if (!eventCode) return;

    fetch(`/api/public/list-players?event_code=${encodeURIComponent(eventCode)}`)
      .then((r) => r.json())
      .then((json) => {
        setPlayers(json.players ?? []);
      });
  }, [eventReady, eventCode]);

  useEffect(() => {
    if (!eventReady) return;
    if (!eventCode || !selectedPlayerId) return;

    setError(null);

    fetch(
      `/api/public/player-schedule?event_code=${encodeURIComponent(
        eventCode
      )}&player_id=${encodeURIComponent(selectedPlayerId)}`
    )
      .then((r) => r.json())
      .then((json) => {
        if (json.error) {
          setError(json.error);
          setData(null);
          return;
        }
        setData(json);
      });
  }, [eventReady, eventCode, selectedPlayerId]);

  const selectedPlayerName = useMemo(
    () => players.find((p) => p.id === selectedPlayerId)?.name ?? "",
    [players, selectedPlayerId]
  );

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold">Your Schedule</h1>

      <div className="mt-4 max-w-md">
        <label className="block text-sm font-medium">View Player</label>
        <select
          className="mt-1 w-full rounded-md border px-3 py-2"
          value={selectedPlayerId}
          onChange={(e) => setSelectedPlayerId(e.target.value)}
        >
          <option value="">Select player</option>
          {players.map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}
            </option>
          ))}
        </select>
      </div>

      {selectedPlayerName ? (
        <p className="mt-3 text-sm text-gray-600">
          Viewing schedule for <span className="font-medium">{selectedPlayerName}</span>
        </p>
      ) : null}

      {error && <p className="mt-4 text-red-600">{error}</p>}

      <div className="mt-6 space-y-8">
        {data?.rounds.map((round) => {
          const grossFront = sumValues(
            round.holes.slice(0, 9).map((h) => round.grossByHole[h.hole_number] ?? null)
          );
          const grossBack = sumValues(
            round.holes.slice(9, 18).map((h) => round.grossByHole[h.hole_number] ?? null)
          );
          const grossTotal =
            grossFront !== null && grossBack !== null ? grossFront + grossBack : null;

          const netFront = sumValues(
            round.holes.slice(0, 9).map((h) => round.netByHole[h.hole_number] ?? null)
          );
          const netBack = sumValues(
            round.holes.slice(9, 18).map((h) => round.netByHole[h.hole_number] ?? null)
          );
          const netTotal =
            netFront !== null && netBack !== null ? netFront + netBack : null;

          return (
            <div key={round.roundNumber} className="rounded-xl border p-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold">Round {round.roundNumber}</h2>
                  <div className="text-sm text-gray-600">
                    {round.courseName}
                    {round.teesName ? ` • ${round.teesName}` : ""}
                  </div>
                </div>

                <div className="text-sm text-gray-600">
                  {round.date || "Date TBD"}
                  {round.teeTime ? ` • ${round.teeTime}` : " • Tee Time TBD"}
                </div>
              </div>

              <div className="mt-3 text-sm">
                {round.playing ? (
                  <>
                    <div>
                      <span className="font-medium">Match:</span>{" "}
                      {round.matchNumber ? `Match ${round.matchNumber}` : "TBD"}
                    </div>
                    <div>
                      <span className="font-medium">Teammate:</span>{" "}
                      {round.teammates.length ? round.teammates.join(", ") : "None"}
                    </div>
                    <div>
                      <span className="font-medium">Opponents:</span>{" "}
                      {round.opponents.length ? round.opponents.join(", ") : "None"}
                    </div>
                                        <div>
                      <span className="font-medium">Individual Opponent:</span>{" "}
                      {round.individualOpponent ?? "None"}
                    </div>
                  </>
                ) : (
                  <div className="font-medium text-gray-700">Not scheduled to play this round</div>
                )}
              </div>

              {round.playing && (
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-max border-collapse text-xs">
                    <thead>
                      <tr>
                        <th className="sticky left-0 z-30 min-w-[90px] border bg-white px-2 py-1 text-left">
                          Row
                        </th>

                        {round.holes.slice(0, 9).map((h) => (
                          <th
                            key={h.hole_number}
                            className="min-w-[40px] border bg-gray-50 px-2 py-1 text-center"
                          >
                            {h.hole_number}
                          </th>
                        ))}

                        <th className="min-w-[52px] border bg-gray-100 px-2 py-1 text-center font-semibold">
                          Out
                        </th>

                        {round.holes.slice(9, 18).map((h) => (
                          <th
                            key={h.hole_number}
                            className="min-w-[40px] border bg-gray-50 px-2 py-1 text-center"
                          >
                            {h.hole_number}
                          </th>
                        ))}

                        <th className="min-w-[52px] border bg-gray-100 px-2 py-1 text-center font-semibold">
                          In
                        </th>
                        <th className="min-w-[56px] border bg-gray-100 px-2 py-1 text-center font-semibold">
                          Total
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      <tr className="border-b-2 border-gray-700">
                        <td className="sticky left-0 z-20 border bg-gray-50 px-2 py-1 font-medium">
                          Par
                        </td>

                        {round.holes.slice(0, 9).map((h) => (
                          <td
                            key={`par-${round.roundNumber}-${h.hole_number}`}
                            className="border bg-gray-50 px-2 py-1 text-center font-medium"
                          >
                            {h.par}
                          </td>
                        ))}

                        <td className="border bg-gray-100 px-2 py-1 text-center font-semibold">
                          {round.holes.slice(0, 9).reduce((sum, h) => sum + h.par, 0)}
                        </td>

                        {round.holes.slice(9, 18).map((h) => (
                          <td
                            key={`par-back-${round.roundNumber}-${h.hole_number}`}
                            className="border bg-gray-50 px-2 py-1 text-center font-medium"
                          >
                            {h.par}
                          </td>
                        ))}

                        <td className="border bg-gray-100 px-2 py-1 text-center font-semibold">
                          {round.holes.slice(9, 18).reduce((sum, h) => sum + h.par, 0)}
                        </td>

                        <td className="border bg-gray-100 px-2 py-1 text-center font-semibold">
                          {round.holes.reduce((sum, h) => sum + h.par, 0)}
                        </td>
                      </tr>

                      <tr className="border-t-2 border-gray-700">
                        <td className="sticky left-0 z-10 border bg-white px-2 py-1 font-medium">
                          Gross
                        </td>

                        {round.holes.slice(0, 9).map((h) => (
                          <td
                            key={`gross-${round.roundNumber}-${h.hole_number}`}
                            className="border px-2 py-1 text-center"
                          >
                            {round.grossByHole[h.hole_number] ?? "—"}
                          </td>
                        ))}

                        <td className="border bg-gray-50 px-2 py-1 text-center font-medium">
                          {grossFront ?? "—"}
                        </td>

                        {round.holes.slice(9, 18).map((h) => (
                          <td
                            key={`gross-back-${round.roundNumber}-${h.hole_number}`}
                            className="border px-2 py-1 text-center"
                          >
                            {round.grossByHole[h.hole_number] ?? "—"}
                          </td>
                        ))}

                        <td className="border bg-gray-50 px-2 py-1 text-center font-medium">
                          {grossBack ?? "—"}
                        </td>
                        <td className="border bg-gray-100 px-2 py-1 text-center font-semibold">
                          {grossTotal ?? "—"}
                        </td>
                      </tr>

                      <tr className="border-b-2 border-gray-700">
                        <td className="sticky left-0 z-10 border bg-white px-2 py-1 font-medium">
                          Net
                        </td>

                        {round.holes.slice(0, 9).map((h) => (
                          <td
                            key={`net-${round.roundNumber}-${h.hole_number}`}
                            className="border px-2 py-1 text-center"
                          >
                            {round.netByHole[h.hole_number] ?? "—"}
                          </td>
                        ))}

                        <td className="border bg-gray-50 px-2 py-1 text-center font-medium">
                          {netFront ?? "—"}
                        </td>

                        {round.holes.slice(9, 18).map((h) => (
                          <td
                            key={`net-back-${round.roundNumber}-${h.hole_number}`}
                            className="border px-2 py-1 text-center"
                          >
                            {round.netByHole[h.hole_number] ?? "—"}
                          </td>
                        ))}

                        <td className="border bg-gray-50 px-2 py-1 text-center font-medium">
                          {netBack ?? "—"}
                        </td>
                        <td className="border bg-gray-100 px-2 py-1 text-center font-semibold">
                          {netTotal ?? "—"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}