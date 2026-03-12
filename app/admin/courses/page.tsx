"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type CourseRow = {
  id: string;
  name: string;
  tees: string | null;
  total_yardage: number | null;
  course_rating: number | null;
  slope_rating: number | null;
  created_at?: string;
};

type HoleRow = {
  hole_number: number;
  par: number | null;
  stroke_index: number | null; // 1..18 (handicap / SI)
  yardage: number | null;
};

function toNumberOrNull(v: string) {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export default function AdminCoursesPage() {
  // IMPORTANT: localStorage only in effects to avoid "localStorage is not defined"
  const [eventCode, setEventCode] = useState<string>("GOLF26");

  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);

  // Create course form
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTees, setNewTees] = useState("");
  const [newTotalYardage, setNewTotalYardage] = useState("");
  const [newCourseRating, setNewCourseRating] = useState("");
  const [newSlopeRating, setNewSlopeRating] = useState("");

  // Holes editor
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [holes, setHoles] = useState<HoleRow[]>([]);
  const [loadingHoles, setLoadingHoles] = useState(false);
  const [savingHoles, setSavingHoles] = useState(false);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId),
    [courses, selectedCourseId]
  );

  useEffect(() => {
    const code = (localStorage.getItem("event_code") ?? "GOLF26").toUpperCase().trim();
    setEventCode(code || "GOLF26");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadCourses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventCode]);

  async function loadCourses() {
    setLoadingCourses(true);
    try {
      const res = await fetch(`/api/admin/list-courses?event_code=${encodeURIComponent(eventCode)}`, {
        method: "GET",
        credentials: "include",
      });

      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j?.error ?? "Failed to load courses");
        return;
      }

      setCourses((j?.courses ?? []) as CourseRow[]);
    } finally {
      setLoadingCourses(false);
    }
  }

  async function createCourse() {
    if (!newName.trim()) {
      alert("Course name is required.");
      return;
    }

    const payload = {
      eventCode,
      name: newName.trim(),
      tees: newTees.trim() || null,
      totalYardage: toNumberOrNull(newTotalYardage),
      courseRating: toNumberOrNull(newCourseRating),
      slopeRating: toNumberOrNull(newSlopeRating),
    };

    // Basic sanity checks
    if (payload.slopeRating !== null && (payload.slopeRating < 55 || payload.slopeRating > 155)) {
      alert("Slope rating should usually be between 55 and 155.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/admin/create-course", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j?.error ?? "Create course failed");
        return;
      }

      // Reload list and auto-select the new course if returned
      await loadCourses();

      const newId = j?.course?.id as string | undefined;
      if (newId) {
        setSelectedCourseId(newId);
        await loadHoles(newId);
      }

      // Clear form
      setNewName("");
      setNewTees("");
      setNewTotalYardage("");
      setNewCourseRating("");
      setNewSlopeRating("");

      alert("Course created.");
    } finally {
      setCreating(false);
    }
  }

  function ensure18Rows(rows: HoleRow[]) {
    const map = new Map<number, HoleRow>();
    for (const r of rows) map.set(r.hole_number, r);

    const out: HoleRow[] = [];
    for (let i = 1; i <= 18; i++) {
            out.push(
        map.get(i) ?? {
          hole_number: i,
          par: null,
          stroke_index: null,
          yardage: null,
        }
      );
    }
    return out;
  }

  async function loadHoles(courseId: string) {
    if (!courseId) return;
    setLoadingHoles(true);
    try {
      const res = await fetch(`/api/admin/get-course-holes?courseId=${encodeURIComponent(courseId)}`, {
        method: "GET",
        credentials: "include",
      });

      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j?.error ?? "Failed to load holes");
        return;
      }

      const rows = (j?.holes ?? []) as HoleRow[];
      setHoles(ensure18Rows(rows));
    } finally {
      setLoadingHoles(false);
    }
  }

  function updateHole(idx: number, patch: Partial<HoleRow>) {
    setHoles((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], ...patch };
      return copy;
    });
  }

  function validateHoles(rows: HoleRow[]) {
    // We only *require* stroke_index for correct per-hole stroke allocation.
    // Par is "nice to have" but also useful, so we'll gently enforce both.
    for (const h of rows) {
      if (h.stroke_index === null || !Number.isFinite(h.stroke_index)) {
        return `Missing stroke index on hole ${h.hole_number}.`;
      }
      if (h.stroke_index < 1 || h.stroke_index > 18) {
        return `Stroke index on hole ${h.hole_number} must be between 1 and 18.`;
      }
      if (h.par === null || !Number.isFinite(h.par)) {
        return `Missing par on hole ${h.hole_number}.`;
      }
            if (h.yardage === null || !Number.isFinite(h.yardage)) {
        return `Missing yardage on hole ${h.hole_number}.`;
      }
      if (h.yardage < 50 || h.yardage > 800) {
        return `Yardage on hole ${h.hole_number} looks off.`;
      }
    }

    // Make sure stroke_index is unique 1..18 (optional but strongly recommended)
    const si = rows.map((h) => h.stroke_index as number).sort((a, b) => a - b);
    const unique = new Set(si);
    if (unique.size !== 18) {
      return "Stroke Index values must be unique (1–18).";
    }
    if (si[0] !== 1 || si[17] !== 18) {
      return "Stroke Index should cover the full range 1–18.";
    }

    return null;
  }

  async function saveCourseHoles() {
    if (!selectedCourseId) return;

    const err = validateHoles(holes);
    if (err) {
      alert(err);
      return;
    }

    setSavingHoles(true);
    try {
      const res = await fetch("/api/admin/save-course-holes", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: selectedCourseId,
          holes: holes.map((h) => ({
          hole_number: h.hole_number,
          par: h.par,
          stroke_index: h.stroke_index,
          yardage: h.yardage,
          })),
        }),
      });

      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j?.error ?? "Save holes failed");
        return;
      }

      alert("Holes saved!");
      await loadHoles(selectedCourseId);
    } finally {
      setSavingHoles(false);
    }
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">Admin • Courses</h1>
            <div className="text-sm text-gray-500 mt-1">Event: {eventCode}</div>
          </div>

          <div className="flex gap-2">
            <Link className="rounded-md border px-3 py-2" href="/admin/players">
              Players
            </Link>
            <Link className="rounded-md border px-3 py-2" href="/admin/teams">
              Teams
            </Link>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            onClick={loadCourses}
            className="rounded-md border px-4 py-2"
            disabled={loadingCourses}
          >
            {loadingCourses ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* Create Course */}
        <div className="mt-8 rounded-xl border p-5">
          <div className="text-lg font-semibold">Create a course</div>
          <div className="text-sm text-gray-500 mt-1">
            Enter course-level data (tees, total yardage, rating, slope). You’ll add Par + Stroke Index per hole below.
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-5 gap-3">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium">Course name</label>
              <input
                className="mt-1 w-full rounded-md border px-3 py-2"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Bethpage Black"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Tees</label>
              <input
                className="mt-1 w-full rounded-md border px-3 py-2"
                value={newTees}
                onChange={(e) => setNewTees(e.target.value)}
                placeholder="e.g., Blue"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Total yardage</label>
              <input
                className="mt-1 w-full rounded-md border px-3 py-2"
                value={newTotalYardage}
                onChange={(e) => setNewTotalYardage(e.target.value)}
                placeholder="e.g., 6850"
                inputMode="numeric"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Course rating</label>
              <input
                className="mt-1 w-full rounded-md border px-3 py-2"
                value={newCourseRating}
                onChange={(e) => setNewCourseRating(e.target.value)}
                placeholder="e.g., 73.5"
                inputMode="decimal"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Slope rating</label>
              <input
                className="mt-1 w-full rounded-md border px-3 py-2"
                value={newSlopeRating}
                onChange={(e) => setNewSlopeRating(e.target.value)}
                placeholder="e.g., 138"
                inputMode="numeric"
              />
            </div>
          </div>

          <div className="mt-4">
            <button
              onClick={createCourse}
              className="rounded-md border px-4 py-2"
              disabled={creating}
            >
              {creating ? "Creating..." : "Create course"}
            </button>
          </div>
        </div>

        {/* Courses list + select */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border p-5">
            <div className="text-lg font-semibold">Saved courses</div>

            {loadingCourses ? (
              <p className="mt-4 text-gray-600">Loading courses…</p>
            ) : courses.length === 0 ? (
              <p className="mt-4 text-gray-600">No courses yet.</p>
            ) : (
              <div className="mt-4">
                <label className="block text-sm font-medium">Select a course</label>
                <select
                  className="mt-1 w-full rounded-md border px-3 py-2"
                  value={selectedCourseId}
                  onChange={async (e) => {
                    const id = e.target.value;
                    setSelectedCourseId(id);
                    setHoles([]);
                    if (id) await loadHoles(id);
                  }}
                >
                  <option value="">— Choose —</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.tees ? `(${c.tees})` : ""}
                    </option>
                  ))}
                </select>

                {selectedCourse && (
                  <div className="mt-4 text-sm text-gray-600">
                    <div>
                      <span className="font-medium">Rating:</span>{" "}
                      {selectedCourse.course_rating ?? "—"}{" "}
                      <span className="mx-2">•</span>
                      <span className="font-medium">Slope:</span>{" "}
                      {selectedCourse.slope_rating ?? "—"}{" "}
                      <span className="mx-2">•</span>
                      <span className="font-medium">Yardage:</span>{" "}
                      {selectedCourse.total_yardage ?? "—"}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Holes editor */}
          <div className="rounded-xl border p-5">
            <div className="text-lg font-semibold">Hole setup (Par + Yardage + Stroke Index)</div>
<div className="text-sm text-gray-500 mt-1">
  Enter each hole’s par, yardage, and stroke index. Stroke Index = handicap ranking for the hole (1 hardest … 18 easiest).
</div>

            {!selectedCourseId ? (
              <p className="mt-4 text-gray-600">Select a course to edit holes.</p>
            ) : loadingHoles ? (
              <p className="mt-4 text-gray-600">Loading holes…</p>
            ) : (
              <>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
  <tr className="border-b">
    <th className="text-left py-2 pr-2">Hole</th>
    <th className="text-left py-2 pr-2">Par</th>
    <th className="text-left py-2 pr-2">Yardage</th>
    <th className="text-left py-2 pr-2">Stroke Index</th>
  </tr>
</thead>
                    <tbody>
                      {holes.map((h, idx) => (
                        <tr key={h.hole_number} className="border-b">
  <td className="py-2 pr-2">{h.hole_number}</td>

  <td className="py-2 pr-2">
    <input
      type="number"
      min={3}
      max={6}
      className="w-20 rounded-md border px-2 py-1"
      value={h.par ?? ""}
      onChange={(e) =>
        updateHole(idx, { par: toNumberOrNull(e.target.value) as any })
      }
    />
  </td>

  <td className="py-2 pr-2">
    <input
      type="number"
      min={50}
      max={800}
      className="w-24 rounded-md border px-2 py-1"
      value={h.yardage ?? ""}
      onChange={(e) =>
        updateHole(idx, { yardage: toNumberOrNull(e.target.value) as any })
      }
    />
  </td>

  <td className="py-2 pr-2">
    <input
      type="number"
      min={1}
      max={18}
      className="w-24 rounded-md border px-2 py-1"
      value={h.stroke_index ?? ""}
      onChange={(e) =>
        updateHole(idx, { stroke_index: toNumberOrNull(e.target.value) as any })
      }
    />
  </td>
</tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex gap-3">
                  <button
                    onClick={saveCourseHoles}
                    className="rounded-md border px-4 py-2"
                    disabled={savingHoles}
                  >
                    {savingHoles ? "Saving..." : "Save holes"}
                  </button>

                  <button
                    onClick={() => loadHoles(selectedCourseId)}
                    className="rounded-md border px-4 py-2"
                    disabled={loadingHoles}
                  >
                    Reload holes
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <p className="mt-8 text-xs text-gray-500">
          Note: this page assumes your Supabase columns are <code>course_rating</code>,{" "}
          <code>slope_rating</code>, <code>total_yardage</code>, and <code>tees</code>.
        </p>
      </div>
    </div>
  );
}
