"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { resolveEventCode } from "@/lib/eventCode";

export default function Home() {
  // CRITICAL: resolveEventCode() runs on load so /?event=FRIDAY26 silently
  // captures FRIDAY26 into localStorage (same mechanism score-entry uses).
  // Without this, players drift to the GOLF26 default.
  const [eventCode, setEventCode] = useState("GOLF26");
  const [eventReady, setEventReady] = useState(false);
  const [eventName, setEventName] = useState<string | null>(null);

  useEffect(() => {
    const code = resolveEventCode();
    setEventCode(code);
    setEventReady(true);

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/public/event?event_code=${encodeURIComponent(code)}`
        );
        const json = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && json?.name) {
          setEventName(json.name as string);
        }
      } catch {
        // Ignore — the heading falls back to the event code.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Carry the resolved code on the links too, so the event propagates even if
  // localStorage is somehow not yet read on the next page.
  const withEvent = (path: string) =>
    `${path}?event=${encodeURIComponent(eventCode)}`;

  const heading = eventName ?? (eventReady ? eventCode : "Golf Trip");

  return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-50 to-white p-6">
      <div className="mx-auto flex min-h-[80vh] max-w-xl flex-col justify-center">
        <div className="rounded-2xl border border-emerald-100 bg-white p-8 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            Golf Trip
          </div>

          <h1 className="mt-2 text-3xl font-semibold leading-tight text-gray-900">
            {heading}
          </h1>

          {eventReady && eventName ? (
            <div className="mt-1 text-sm text-gray-500">{eventCode}</div>
          ) : null}

          <p className="mt-3 text-sm text-gray-600">
            Welcome — you&apos;re in the right place. Tap below to start entering
            scores for your group.
          </p>

          {/* Primary call-to-action */}
          <Link
            href={withEvent("/score-entry")}
            className="mt-6 block w-full rounded-xl bg-emerald-600 px-5 py-4 text-center text-lg font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            Enter Scores
          </Link>

          {/* Secondary links */}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Link
              href={withEvent("/match-view")}
              className="rounded-xl border border-gray-300 bg-white px-4 py-3 text-center font-medium text-gray-800 transition hover:bg-gray-50"
            >
              Match View
            </Link>
            <Link
              href={withEvent("/schedule")}
              className="rounded-xl border border-gray-300 bg-white px-4 py-3 text-center font-medium text-gray-800 transition hover:bg-gray-50"
            >
              Schedule
            </Link>
          </div>

          {/* Subtle footer — no PIN, no forced claim */}
          <div className="mt-6 flex items-center justify-between border-t pt-4 text-xs text-gray-400">
            <Link href="/claim" className="hover:text-gray-600">
              Personal schedule
            </Link>
            <Link href="/admin" className="hover:text-gray-600">
              Admin
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
