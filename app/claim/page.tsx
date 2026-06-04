"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { resolveEventCode } from "@/lib/eventCode";

type PlayerOption = {
  id: string;
  name: string;
  pin: string | null;
};

export default function ClaimPage() {
  const router = useRouter();

  const [eventCode, setEventCode] = useState("GOLF26");
  const [eventReady, setEventReady] = useState(false);
  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [loading, setLoading] = useState(false);

  const selectedPlayer = useMemo(
    () => players.find((p) => p.id === selectedPlayerId) ?? null,
    [players, selectedPlayerId]
  );

  const isFirstTimeSetup = selectedPlayer ? selectedPlayer.pin === null : false;

  // Pre-fill the event code from ?event= (or a previously saved value) on first load.
  useEffect(() => {
    setEventCode(resolveEventCode());
    setEventReady(true);
  }, []);

  useEffect(() => {
    if (!eventReady) return;

    const code = eventCode.trim().toUpperCase();

    setSelectedPlayerId("");
    setPin("");
    setConfirmPin("");
    setStatus(null);

    if (!code) {
      setPlayers([]);
      return;
    }

    const timeout = setTimeout(() => {
      void loadPlayers(code);
    }, 250);

    return () => clearTimeout(timeout);
  }, [eventReady, eventCode]);

  async function loadPlayers(code: string) {
    setLoadingPlayers(true);
    setStatus(null);

    try {
      const { data: event, error: eventErr } = await supabase
        .from("events")
        .select("id")
        .eq("event_code", code)
        .maybeSingle();

      if (eventErr) throw eventErr;

      if (!event) {
        setPlayers([]);
        setStatus("Event code not found.");
        return;
      }

      const { data: playersData, error: playersErr } = await supabase
        .from("players")
        .select("id, name, pin")
        .eq("event_id", event.id)
        .order("name");

      if (playersErr) throw playersErr;

      setPlayers((playersData ?? []) as PlayerOption[]);
    } catch (err: any) {
      setStatus(err?.message ?? "Failed to load players.");
      setPlayers([]);
    } finally {
      setLoadingPlayers(false);
    }
  }

  async function handleClaim(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);

    const code = eventCode.trim().toUpperCase();
    const pinClean = pin.trim();
    const confirmPinClean = confirmPin.trim();

    if (!code) return setStatus("Please enter an event code.");
    if (!selectedPlayerId) return setStatus("Please select your name.");
    if (!pinClean) return setStatus("Please enter a PIN.");

    if (pinClean.length < 4) {
      return setStatus("Please use at least 4 digits for your PIN.");
    }

    if (isFirstTimeSetup && pinClean !== confirmPinClean) {
      return setStatus("PIN confirmation does not match.");
    }

    setLoading(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();

      if (!sessionData.session) {
        const { error: anonErr } = await supabase.auth.signInAnonymously();
        if (anonErr) throw anonErr;
      }

      const { data: playerId, error: rpcErr } = await supabase.rpc("claim_player", {
        event_code_input: code,
        player_id_input: selectedPlayerId,
        pin_input: pinClean,
      });

      if (rpcErr) throw rpcErr;

      localStorage.setItem("event_code", code);
      localStorage.setItem("player_id", playerId);

      router.push("/");
    } catch (err: any) {
      const msg = err?.message ?? "Something went wrong.";

      if (msg.toLowerCase().includes("already")) {
        setStatus("This player is already linked to another device.");
      } else {
        setStatus(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border p-6 shadow-sm">
        <h1 className="text-2xl font-semibold">Join the event</h1>
        <p className="text-sm text-gray-600 mt-1">
          Enter the event code, choose your name, and set or enter your PIN.
        </p>

        <form onSubmit={handleClaim} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium">Event code</label>
            <input
              className="mt-1 w-full rounded-md border px-3 py-2"
              value={eventCode}
              onChange={(e) => setEventCode(e.target.value)}
            />
            <p className="mt-1 text-xs text-gray-500">
              {loadingPlayers
                ? "Loading players…"
                : players.length > 0
                ? `${players.length} players loaded`
                : "Enter an event code to load players"}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium">Your name</label>
            <select
              className="mt-1 w-full rounded-md border px-3 py-2"
              value={selectedPlayerId}
              onChange={(e) => {
                setSelectedPlayerId(e.target.value);
                setPin("");
                setConfirmPin("");
                setStatus(null);
              }}
              disabled={loadingPlayers || players.length === 0}
            >
              <option value="">Select your name</option>
              {players.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.name}
                </option>
              ))}
            </select>
          </div>

          {selectedPlayer && (
            <>
              <div>
                <label className="block text-sm font-medium">
                  {isFirstTimeSetup ? "Create your PIN" : "Enter your PIN"}
                </label>
                <input
                  className="mt-1 w-full rounded-md border px-3 py-2"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  inputMode="numeric"
                />
              </div>

              {isFirstTimeSetup && (
                <div>
                  <label className="block text-sm font-medium">Confirm your PIN</label>
                  <input
                    className="mt-1 w-full rounded-md border px-3 py-2"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    inputMode="numeric"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading || loadingPlayers}
                className="w-full rounded-md bg-black text-white py-2 disabled:opacity-60"
              >
                {loading
                  ? "Joining…"
                  : isFirstTimeSetup
                  ? "Create PIN and Join"
                  : "Join"}
              </button>
            </>
          )}

          {status && <p className="text-sm mt-2">{status}</p>}
        </form>
      </div>
    </div>
  );
}