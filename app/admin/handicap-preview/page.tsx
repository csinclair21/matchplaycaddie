"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  calculateCourseHandicap,
  allocateStrokesPerHole,
} from "@/lib/golf/handicap";

type Player = {
  id: string;
  name: string;
  handicap_index: number;
};

type Course = {
  id: string;
  name: string;
  course_rating: number;
  slope_rating: number;
};

type Hole = {
  hole_number: number;
  par: number;
  stroke_index: number;
};

export default function HandicapPreviewPage() {
  const [eventCode, setEventCode] = useState("GOLF26");

  const [players, setPlayers] = useState<Player[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);

  const [selectedPlayerId, setSelectedPlayerId] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");

  const [course, setCourse] = useState<Course | null>(null);
  const [holes, setHoles] = useState<Hole[]>([]);

  // Load event code safely
  useEffect(() => {
    const code =
      (localStorage.getItem("event_code") ?? "GOLF26")
        .toUpperCase()
        .trim();

    setEventCode(code || "GOLF26");
  }, []);

  // Load players + courses
  useEffect(() => {
    if (!eventCode) return;
    loadPlayers(eventCode);
    loadCourses(eventCode);
  }, [eventCode]);

  async function loadPlayers(code: string) {
    const res = await fetch(
      `/api/admin/list-players?event_code=${encodeURIComponent(code)}`,
      { credentials: "include" }
    );
    const j = await res.json();
    setPlayers(j.players ?? []);
  }

  async function loadCourses(code: string) {
    const res = await fetch(
      `/api/admin/list-courses?event_code=${encodeURIComponent(code)}`,
      { credentials: "include" }
    );
    const j = await res.json();
    setCourses(j.courses ?? []);
  }

  async function loadCourse(courseId: string) {
    if (!courseId) {
      setCourse(null);
      setHoles([]);
      return;
    }

    const res = await fetch(
      `/api/admin/get-course-with-holes?courseId=${encodeURIComponent(courseId)}`,
      { credentials: "include" }
    );
    const j = await res.json();
    setCourse(j.course ?? null);
    setHoles(j.holes ?? []);
  }

  const player = players.find((p) => p.id === selectedPlayerId);
  const coursePar = holes.reduce((sum, h) => sum + h.par, 0);

  let courseHandicap: number | null = null;
  let strokesPerHole: Record<number, number> = {};

  if (player && course && holes.length === 18) {
    courseHandicap = calculateCourseHandicap(
      player.handicap_index,
      course.slope_rating,
      course.course_rating,
      coursePar
    );

    strokesPerHole = allocateStrokesPerHole(courseHandicap, holes);
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-semibold">Handicap Preview</h1>
          <Link className="rounded-md border px-3 py-2" href="/admin/courses">
            Courses
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl border p-5">
            <label className="block text-sm font-medium">Player</label>
            <select
              className="mt-1 w-full rounded-md border px-3 py-2"
              value={selectedPlayerId}
              onChange={(e) => setSelectedPlayerId(e.target.value)}
            >
              <option value="">— Choose —</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.handicap_index})
                </option>
              ))}
            </select>

            <label className="block text-sm font-medium mt-4">Course</label>
            <select
              className="mt-1 w-full rounded-md border px-3 py-2"
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                loadCourse(e.target.value);
              }}
            >
              <option value="">— Choose —</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {courseHandicap !== null && (
            <div className="rounded-xl border p-5">
              <div className="text-lg font-semibold">Summary</div>
              <p className="mt-2">
                <strong>Course Handicap:</strong> {courseHandicap}
              </p>
              <p>
                <strong>Course Par:</strong> {coursePar}
              </p>
            </div>
          )}
        </div>

        {courseHandicap !== null && (
          <div className="mt-8 rounded-xl border p-5">
            <div className="text-lg font-semibold mb-3">
              Strokes per hole
            </div>

            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Hole</th>
                  <th className="text-left py-2">Par</th>
                  <th className="text-left py-2">SI</th>
                  <th className="text-left py-2">Strokes</th>
                </tr>
              </thead>
              <tbody>
                {holes.map((h) => (
                  <tr key={h.hole_number} className="border-b">
                    <td className="py-2">{h.hole_number}</td>
                    <td className="py-2">{h.par}</td>
                    <td className="py-2">{h.stroke_index}</td>
                    <td className="py-2 font-medium">
                      {strokesPerHole[h.hole_number] ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}