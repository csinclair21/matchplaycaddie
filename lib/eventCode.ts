// Resolves which event a public page should use.
//
// Priority: ?event= URL parameter  →  saved localStorage value  →  "GOLF26".
//
// When the URL carries ?event=FRIDAY26, we capture it into localStorage so that
// every subsequent public page on this device stays on that event without the
// parameter. The "GOLF26" fallback is intentionally unchanged: a device that
// never opens an ?event= link behaves exactly as before, so existing GOLF26
// users are completely unaffected.
export function resolveEventCode(fallback = "GOLF26"): string {
  if (typeof window === "undefined") return fallback;

  const param = new URLSearchParams(window.location.search).get("event");
  if (param && param.trim()) {
    const code = param.toUpperCase().trim();
    localStorage.setItem("event_code", code);
    return code;
  }

  const stored = localStorage.getItem("event_code");
  return (stored ?? fallback).toUpperCase().trim() || fallback;
}
