export type HoleScore = {
  hole_number: number;
  grossA: number | null;
  grossB: number | null;
};

export type HoleResult = {
  hole_number: number;
  netA: number | null;
  netB: number | null;
  winner: "A" | "B" | "HALVE" | null;
  matchDelta: number; // +1 A, -1 B, 0 halve
};

export function scoreMatchPlayHole(
  hole: HoleScore,
  strokesA: number,
  strokesB: number
): HoleResult {
  if (hole.grossA == null || hole.grossB == null) {
    return {
      hole_number: hole.hole_number,
      netA: null,
      netB: null,
      winner: null,
      matchDelta: 0,
    };
  }

  const netA = hole.grossA - strokesA;
  const netB = hole.grossB - strokesB;

  if (netA < netB) {
    return {
      hole_number: hole.hole_number,
      netA,
      netB,
      winner: "A",
      matchDelta: 1,
    };
  }

  if (netB < netA) {
    return {
      hole_number: hole.hole_number,
      netA,
      netB,
      winner: "B",
      matchDelta: -1,
    };
  }

  return {
    hole_number: hole.hole_number,
    netA,
    netB,
    winner: "HALVE",
    matchDelta: 0,
  };
}