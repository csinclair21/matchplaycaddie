"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

type ScorecardRow = {
  hole_number: number;
  par: number;
  stroke_index: number;
  gross: number | null;
  strokes: number;
  net: number | null;
};

type ScorecardResponse = {
  player: {
    id: string;
    name: string;
    handicap_index: number | null;
    course_handicap: number | null;
  };
  round: {
    id: string;
    round_number: number;
    course_name: string;
    tees_name: string;
    slope: number;
    rating: number;
    par: number;
    handicap_allowance_pct: number;
  };
  rows: ScorecardRow[];
  totals: {
    front: { gross: number; net: number; par: number };
    back: { gross: number; net: number; par: number };
    total: { gross: number; net: number; par: number };
  };
};

function display(value: number | null) {
  return value === null ? "—" : value;
}

function scoreCellClass(score: number | null, par: number) {
  if (score === null) return "";
  if (score < par) return "bg-green-50";
  if (score > par) return "bg-red-50";
  return "";
}

function ScorecardInner() {
  const searchParams = useSearchParams();
  const playerId = searchParams.get("playerId");
  const round = searchParams.get("round");

  const [data, setData] = useState<ScorecardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (!playerId || !round) {
        setError("Missing player or round");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const res = await fetch(
          `/api/scorecard?playerId=${encodeURIComponent(playerId)}&round=${encodeURIComponent(round)}`
        );
        const json = await res.json().catch(() => ({}));

        if (!res.ok) {
          setError(json?.error ?? "Failed to load scorecard");
          setData(null);
          return;
        }

        setData(json as ScorecardResponse);
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [playerId, round]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <h1 className="text-2xl font-bold">Player Scorecard</h1>
        <p className="mt-4">Loading scorecard...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <h1 className="text-2xl font-bold">Player Scorecard</h1>
        <p className="mt-4 text-red-600">{error ?? "No scorecard found"}</p>
      </div>
    );
  }

  const front = data.rows.filter((r) => r.hole_number <= 9);
  const back = data.rows.filter((r) => r.hole_number >= 10);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <h1 className="text-2xl font-bold">Player Scorecard</h1>

      <div className="mt-4 rounded-xl border p-4">
        <div className="text-lg font-semibold">{data.player.name}</div>
        <div className="mt-1 text-sm text-gray-600">
          Round {data.round.round_number} • {data.round.course_name} • {data.round.tees_name}
        </div>
        <div className="mt-1 text-sm text-gray-600">
          HI {data.player.handicap_index ?? "—"} • CH {data.player.course_handicap ?? "—"}
        </div>
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="min-w-full border border-gray-300 text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="border px-2 py-2 text-left">Hole</th>

              {data.rows.slice(0, 9).map((row) => (
                <th key={row.hole_number} className="border px-2 py-2 text-center">
                  {row.hole_number}
                </th>
              ))}

              <th className="border-r-2 border-gray-300 px-2 py-2 text-center">Out</th>

              {data.rows.slice(9).map((row) => (
                <th key={row.hole_number} className="border px-2 py-2 text-center">
                  {row.hole_number}
                </th>
              ))}

              <th className="border px-2 py-2 text-center">In</th>
              <th className="border px-2 py-2 text-center">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border px-2 py-2 font-medium">Par</td>

              {front.map((row) => (
                <td key={row.hole_number} className="border px-2 py-2 text-center">
                  {row.par}
                </td>
              ))}

              <td className="border-r-2 border-gray-300 px-2 py-2 text-center">
                {data.totals.front.par}
              </td>

              {back.map((row) => (
                <td key={row.hole_number} className="border px-2 py-2 text-center">
                  {row.par}
                </td>
              ))}

              <td className="border px-2 py-2 text-center">{data.totals.back.par}</td>
              <td className="border px-2 py-2 text-center">{data.totals.total.par}</td>
            </tr>

            <tr>
              <td className="border px-2 py-2 font-medium">Handicap</td>

              {front.map((row) => (
                <td key={row.hole_number} className="border px-2 py-2 text-center">
                  {row.stroke_index}
                </td>
              ))}

              <td className="border-r-2 border-gray-300 px-2 py-2 text-center">—</td>

              {back.map((row) => (
                <td key={row.hole_number} className="border px-2 py-2 text-center">
                  {row.stroke_index}
                </td>
              ))}

              <td className="border px-2 py-2 text-center">—</td>
              <td className="border px-2 py-2 text-center">—</td>
            </tr>

            <tr className="bg-gray-50">
              <td className="border px-2 py-2 font-medium">Gross</td>

              {front.map((row) => (
                <td
                  key={row.hole_number}
                  className={`border px-2 py-2 text-center ${scoreCellClass(row.gross, row.par)}`}
                >
                  {display(row.gross)}
                </td>
              ))}

              <td className="border-r-2 border-gray-300 px-2 py-2 text-center">
                {data.totals.front.gross}
              </td>

              {back.map((row) => (
                <td
                  key={row.hole_number}
                  className={`border px-2 py-2 text-center ${scoreCellClass(row.gross, row.par)}`}
                >
                  {display(row.gross)}
                </td>
              ))}

              <td className="border px-2 py-2 text-center">{data.totals.back.gross}</td>
              <td className="border px-2 py-2 text-center">{data.totals.total.gross}</td>
            </tr>

            <tr>
              <td className="border px-2 py-2 font-medium">Net</td>

              {front.map((row) => (
                <td
                  key={row.hole_number}
                  className={`border px-2 py-2 text-center ${scoreCellClass(row.net, row.par)}`}
                >
                  {display(row.net)}
                </td>
              ))}

              <td className="border-r-2 border-gray-300 px-2 py-2 text-center">
                {data.totals.front.net}
              </td>

              {back.map((row) => (
                <td
                  key={row.hole_number}
                  className={`border px-2 py-2 text-center ${scoreCellClass(row.net, row.par)}`}
                >
                  {display(row.net)}
                </td>
              ))}

              <td className="border px-2 py-2 text-center">{data.totals.back.net}</td>

              <td className="border px-2 py-2 text-center font-semibold">
                {data.totals.total.net}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ScorecardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-6">
          <h1 className="text-2xl font-bold">Player Scorecard</h1>
          <p className="mt-4">Loading scorecard...</p>
        </div>
      }
    >
      <ScorecardInner />
    </Suspense>
  );
}