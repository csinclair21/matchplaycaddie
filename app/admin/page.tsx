"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginPage() {
  const router = useRouter();
  const [eventCode, setEventCode] = useState("GOLF26");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const storedCode =
      (typeof window !== "undefined" && localStorage.getItem("event_code")) ||
      "GOLF26";
    setEventCode(storedCode);

    async function checkSession() {
      try {
        const res = await fetch("/api/admin/session", {
          credentials: "include",
        });
        const json = await res.json().catch(() => ({}));

        if (json?.isAdmin) {
          router.replace("/admin/home");
          return;
        }
      } finally {
        setCheckingSession(false);
      }
    }

    void checkSession();
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password }),
      });

      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j?.error ?? "Login failed");
        return;
      }

      localStorage.setItem("event_code", (eventCode ?? "GOLF26").toUpperCase());
      localStorage.setItem("admin_ok", "true");

      router.push("/admin/home");
    } finally {
      setLoading(false);
    }
  }

  async function resetLocal() {
    localStorage.removeItem("admin_ok");
    localStorage.removeItem("event_code");
    await fetch("/api/admin/logout", { method: "POST", credentials: "include" });
    window.location.href = "/admin";
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen p-6">
        <div className="mx-auto max-w-md">
          <h1 className="text-2xl font-semibold">Admin Login</h1>
          <p className="mt-6 text-sm text-gray-600">Checking admin session…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6">
      <div className="mx-auto max-w-md">
        <h1 className="text-2xl font-semibold">Admin Login</h1>

        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <div>
            <label className="block text-sm font-medium">Event Code</label>
            <input
              className="mt-1 w-full rounded-md border px-3 py-2"
              value={eventCode}
              onChange={(e) => setEventCode(e.target.value)}
              placeholder="GOLF26"
            />
            <p className="mt-1 text-xs text-gray-500">
              Enter the event code for this trip.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium">Admin Password</label>
            <input
              type="password"
              className="mt-1 w-full rounded-md border px-3 py-2"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <button
            disabled={loading}
            className="w-full rounded-md border px-3 py-2"
            type="submit"
          >
            {loading ? "Logging in…" : "Log in"}
          </button>
        </form>

        <button
          className="mt-4 w-full rounded-md border px-3 py-2"
          onClick={resetLocal}
          type="button"
        >
          Reset login (if stuck)
        </button>
      </div>
    </div>
  );
}