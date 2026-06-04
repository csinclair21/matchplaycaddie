export type HoleStroke = {
  hole_number: number;
  stroke_index: number; // 1 (hardest) .. 18 (easiest)
};

export function calculateCourseHandicap(
  handicapIndex: number,
  slopeRating: number,
  courseRating: number,
  coursePar: number
): number {
  const raw =
    handicapIndex * (slopeRating / 113) +
    (courseRating - coursePar);

  return Math.round(raw);
}

export function applyHandicapAllowance(
  courseHandicap: number,
  allowancePct: number = 100
): number {
  return Math.round(courseHandicap * (allowancePct / 100));
}

export function calculatePlayingHandicap(
  handicapIndex: number,
  slopeRating: number,
  courseRating: number,
  coursePar: number,
  allowancePct: number = 100
): number {
  const courseHandicap = calculateCourseHandicap(
    handicapIndex,
    slopeRating,
    courseRating,
    coursePar
  );

  return applyHandicapAllowance(courseHandicap, allowancePct);
}

export function allocateStrokesPerHole(
  courseHandicap: number,
  holes: HoleStroke[]
): Record<number, number> {
  const strokes: Record<number, number> = {};

  // Initialize all holes with 0 strokes
  for (const h of holes) {
    strokes[h.hole_number] = 0;
  }

  if (courseHandicap === 0) return strokes;

  const abs = Math.abs(courseHandicap);
  const sorted = [...holes].sort(
    (a, b) => a.stroke_index - b.stroke_index
  );

  const fullRounds = Math.floor(abs / 18);
  const remainder = abs % 18;

  for (const h of sorted) {
    strokes[h.hole_number] += fullRounds;
  }

  for (let i = 0; i < remainder; i++) {
    strokes[sorted[i].hole_number] += 1;
  }

  // Negative handicap = strokes GIVEN
  if (courseHandicap < 0) {
    for (const k in strokes) {
      strokes[k] = -strokes[k];
    }
  }

  return strokes;
}

// Builds per-hole stroke maps for a group of players off a single baseline:
// the LOWEST course handicap among the supplied players. Each player gets
// (their course handicap − that lowest), allocated across the holes by stroke
// index. Used for the foursome-vs-foursome match (pass all 8 players → low-of-8);
// callers that want a different baseline (e.g. Nassau's low-of-4) simply pass a
// different player set. Reuses calculatePlayingHandicap + allocateStrokesPerHole.
export function buildLowestBaselineStrokes(
  players: { id: string; handicap_index: number | null }[],
  holes: HoleStroke[],
  slopeRating: number,
  courseRating: number,
  coursePar: number,
  allowancePct: number = 100
): Record<string, Record<number, number>> {
  const courseHandicaps: Record<string, number | null> = {};
  for (const p of players) {
    courseHandicaps[p.id] =
      p.handicap_index === null
        ? null
        : calculatePlayingHandicap(
            p.handicap_index,
            slopeRating,
            courseRating,
            coursePar,
            allowancePct
          );
  }

  const valid = Object.values(courseHandicaps).filter(
    (v): v is number => v !== null
  );
  const lowest = valid.length > 0 ? Math.min(...valid) : 0;

  const zeroStrokeMap = Object.fromEntries(
    holes.map((h) => [h.hole_number, 0])
  ) as Record<number, number>;

  const result: Record<string, Record<number, number>> = {};
  for (const p of players) {
    const ch = courseHandicaps[p.id];
    const strokes = ch === null ? 0 : Math.max(0, ch - lowest);
    result[p.id] =
      strokes === 0 ? zeroStrokeMap : allocateStrokesPerHole(strokes, holes);
  }

  return result;
}
