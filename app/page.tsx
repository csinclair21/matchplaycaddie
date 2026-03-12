"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function Home() {
  const [playerId, setPlayerId] = useState<string | null>(null);

  useEffect(() => {
    setPlayerId(localStorage.getItem("player_id"));
  }, []);

  async function handleSignOut() {
    await supabase.auth.signOut();
    localStorage.removeItem("event_code");
    localStorage.removeItem("player_id");
    window.location.href = "/claim";
  }

  return (
    <main className="min-h-screen p-6">
      <div className="max-w-3xl mx-auto">
        <div className="rounded-xl border p-6 shadow-sm">
          <h1 className="text-3xl font-semibold">Golf Trip App</h1>

          {!playerId ? (
            <>
              <p className="mt-2 text-sm text-gray-600">
                Start by joining the event with your event code and PIN.
              </p>

              <div className="mt-6">
                <Link
                  href="/claim"
                  className="inline-block rounded-md bg-black text-white px-4 py-2"
                >
                  Join Event
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-gray-600">
                Choose where you want to go.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Link
                  href="/score-entry"
                  className="rounded-xl border p-4 hover:bg-gray-50"
                >
                  <div className="font-semibold">Enter Scores</div>
                  <div className="mt-1 text-sm text-gray-600">
                    Hole-by-hole mobile score entry
                  </div>
                </Link>

                <Link
                  href="/match-view"
                  className="rounded-xl border p-4 hover:bg-gray-50"
                >
                  <div className="font-semibold">Match View</div>
                  <div className="mt-1 text-sm text-gray-600">
                    Live team and match status
                  </div>
                </Link>

                <Link
                  href="/leaderboard"
                  className="rounded-xl border p-4 hover:bg-gray-50"
                >
                  <div className="font-semibold">Leaderboard</div>
                  <div className="mt-1 text-sm text-gray-600">
                    Team standings and individual net leaderboard
                  </div>
                </Link>

                <Link
  href="/schedule"
  className="rounded-xl border p-4 hover:bg-gray-50"
>
  <div className="font-semibold">Schedule</div>
  <div className="mt-1 text-sm text-gray-600">
    View round times, matches, and weekly scorecards
  </div>
</Link>

                <Link
                  href="/claim"
                  className="rounded-xl border p-4 hover:bg-gray-50"
                >
                  <div className="font-semibold">Claim / Switch Player</div>
                  <div className="mt-1 text-sm text-gray-600">
                    Re-open the join page for this device
                  </div>
                </Link>
              </div>

              <div className="mt-6 flex gap-3">
                <button
                  onClick={handleSignOut}
                  className="rounded-md bg-black text-white px-4 py-2"
                >
                  Switch Player
                </button>

                <Link
                  href="/admin/home"
                  className="rounded-md border px-4 py-2"
                >
                  Admin Tools
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}