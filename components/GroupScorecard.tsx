"use client";

import { useState } from "react";

type Hole = { hole_number: number; par: number };
type Player = { id: string; name: string };

// Group scorecard for the current match's players, modeled on the Schedule
// page's grid. Reads the data load-match already returns and recomputes
// nothing: Gross shows the entered gross; Net applies the per-format strokes
// (gross - strokes_received[player][hole]) that load-match already allocated
// off that format's baseline (low-of-4 or low-of-8). The net label is supplied
// by the caller (e.g. "Net (Nassau)" for friday_combined).
export default function GroupScorecard({
  holes,
  players,
  scores,
  strokesReceived,
  netLabel = "Net",
}: {
  holes: Hole[];
  players: Player[];
  scores: Record<number, Record<string, number | null>>;
  strokesReceived: Record<string, Record<number, number>>;
  netLabel?: string;
}) {
  const [view, setView] = useState<"gross" | "net">("gross");

  const front = holes.filter((h) => h.hole_number <= 9);
  const back = holes.filter((h) => h.hole_number >= 10);

  const cellValue = (playerId: string, holeNumber: number): number | null => {
    const gross = scores[holeNumber]?.[playerId];
    if (gross == null) return null;
    if (view === "gross") return gross;
    const strokes = strokesReceived[playerId]?.[holeNumber] ?? 0;
    return gross - strokes;
  };

  const sumOver = (playerId: string, hs: Hole[]): number | null => {
    let total = 0;
    let any = false;
    for (const h of hs) {
      const v = cellValue(playerId, h.hole_number);
      if (v == null) continue;
      total += v;
      any = true;
    }
    return any ? total : null;
  };

  const parSum = (hs: Hole[]) => hs.reduce((s, h) => s + h.par, 0);
  const show = (v: number | null) => (v == null ? "—" : v);

  const headCell =
    "min-w-[40px] border bg-gray-50 px-2 py-1 text-center";
  const totCell =
    "min-w-[52px] border bg-gray-100 px-2 py-1 text-center font-semibold";

  return (
    <div className="mt-3">
      <div className="mb-2 inline-flex overflow-hidden rounded-md border text-xs">
        <button
          type="button"
          onClick={() => setView("gross")}
          className={`px-3 py-1 ${
            view === "gross" ? "bg-black text-white" : "bg-white text-gray-700"
          }`}
        >
          Gross
        </button>
        <button
          type="button"
          onClick={() => setView("net")}
          className={`px-3 py-1 ${
            view === "net" ? "bg-black text-white" : "bg-white text-gray-700"
          }`}
        >
          {netLabel}
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-max border-collapse text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-30 min-w-[110px] border bg-white px-2 py-1 text-left">
                Player
              </th>
              {front.map((h) => (
                <th key={`h-${h.hole_number}`} className={headCell}>
                  {h.hole_number}
                </th>
              ))}
              <th className={totCell}>Out</th>
              {back.map((h) => (
                <th key={`h-${h.hole_number}`} className={headCell}>
                  {h.hole_number}
                </th>
              ))}
              <th className={totCell}>In</th>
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
              {front.map((h) => (
                <td
                  key={`par-f-${h.hole_number}`}
                  className="border bg-gray-50 px-2 py-1 text-center font-medium"
                >
                  {h.par}
                </td>
              ))}
              <td className={totCell}>{parSum(front)}</td>
              {back.map((h) => (
                <td
                  key={`par-b-${h.hole_number}`}
                  className="border bg-gray-50 px-2 py-1 text-center font-medium"
                >
                  {h.par}
                </td>
              ))}
              <td className={totCell}>{parSum(back)}</td>
              <td className={totCell}>{parSum(holes)}</td>
            </tr>

            {players.map((p) => (
              <tr key={p.id}>
                <td className="sticky left-0 z-10 border bg-white px-2 py-1 font-medium">
                  {p.name}
                </td>
                {front.map((h) => (
                  <td
                    key={`${p.id}-f-${h.hole_number}`}
                    className="border px-2 py-1 text-center"
                  >
                    {show(cellValue(p.id, h.hole_number))}
                  </td>
                ))}
                <td className="border bg-gray-50 px-2 py-1 text-center font-medium">
                  {show(sumOver(p.id, front))}
                </td>
                {back.map((h) => (
                  <td
                    key={`${p.id}-b-${h.hole_number}`}
                    className="border px-2 py-1 text-center"
                  >
                    {show(cellValue(p.id, h.hole_number))}
                  </td>
                ))}
                <td className="border bg-gray-50 px-2 py-1 text-center font-medium">
                  {show(sumOver(p.id, back))}
                </td>
                <td className="min-w-[56px] border bg-gray-100 px-2 py-1 text-center font-semibold">
                  {show(sumOver(p.id, holes))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
