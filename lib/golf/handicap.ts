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
