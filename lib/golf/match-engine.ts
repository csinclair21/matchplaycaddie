type Player = {
  id: string;
  name: string;
  side: "A" | "B";
  slot: "a1" | "a2" | "b1" | "b2";
};

type Hole = {
  hole_number: number;
};

type ScoresByHole = Record<number, Record<string, number>>;
type Strokes = Record<string, Record<number, number>>;

type HoleMarker = {
  hole_number: number;
  winner: "A" | "B" | "HALVE" | null;
};

type MatchStatus = {
  status: string;
  holesWonA: number;
  holesWonB: number;
  holesPlayed: number;
  markers: HoleMarker[];
};

type RoundFormat =
  | "standard"
  | "team_only"
  | "team_only_3v3"
  | "nassau"
  | "foursome_sum2"
  | "friday_combined";

function emptyMarkers(holes: Hole[]): HoleMarker[] {
  return holes.map((hole) => ({
    hole_number: hole.hole_number,
    winner: null,
  }));
}

function buildStatus(
  labelA: string,
  labelB: string,
  holesWonA: number,
  holesWonB: number,
  holesPlayed: number,
  totalHoles: number
): string {
  const diff = holesWonA - holesWonB;
  const holesRemaining = totalHoles - holesPlayed;

  if (Math.abs(diff) > holesRemaining) {
    const winner = diff > 0 ? labelA : labelB;
    return `${winner} wins ${Math.abs(diff)} & ${holesRemaining}`;
  }

  if (diff === 0) return "All Square";
  if (diff > 0) return `${labelA} ${diff} Up`;
  return `${labelB} ${Math.abs(diff)} Up`;
}

function computeBestBallMatchStatus(
  holes: Hole[],
  scores: ScoresByHole,
  strokes: Strokes,
  teamAPlayers: Player[],
  teamBPlayers: Player[],
  labelA: string,
  labelB: string
): MatchStatus {
  if (teamAPlayers.length === 0 || teamBPlayers.length === 0) {
    return {
      status: "Unavailable",
      holesWonA: 0,
      holesWonB: 0,
      holesPlayed: 0,
      markers: emptyMarkers(holes),
    };
  }

  let holesWonA = 0;
  let holesWonB = 0;
  let holesPlayed = 0;
  const markers: HoleMarker[] = [];

  for (const hole of holes) {
    const holeScores = scores[hole.hole_number];
    if (!holeScores) {
      markers.push({ hole_number: hole.hole_number, winner: null });
      continue;
    }

    let bestANet: number | null = null;
    let bestBNet: number | null = null;

    for (const p of teamAPlayers) {
      const gross = holeScores[p.id];
      if (gross == null) continue;

      const stroke = strokes[p.id]?.[hole.hole_number] ?? 0;
      const net = gross - stroke;

      if (bestANet === null || net < bestANet) {
        bestANet = net;
      }
    }

    for (const p of teamBPlayers) {
      const gross = holeScores[p.id];
      if (gross == null) continue;

      const stroke = strokes[p.id]?.[hole.hole_number] ?? 0;
      const net = gross - stroke;

      if (bestBNet === null || net < bestBNet) {
        bestBNet = net;
      }
    }

    if (bestANet === null || bestBNet === null) {
      markers.push({ hole_number: hole.hole_number, winner: null });
      continue;
    }

    holesPlayed++;

    if (bestANet < bestBNet) {
      holesWonA++;
      markers.push({ hole_number: hole.hole_number, winner: "A" });
    } else if (bestBNet < bestANet) {
      holesWonB++;
      markers.push({ hole_number: hole.hole_number, winner: "B" });
    } else {
      markers.push({ hole_number: hole.hole_number, winner: "HALVE" });
    }
  }

  const status =
    holesPlayed === 0
      ? "No scores yet"
      : buildStatus(labelA, labelB, holesWonA, holesWonB, holesPlayed, holes.length);

  return {
    status,
    holesWonA,
    holesWonB,
    holesPlayed,
    markers,
  };
}

function computeSinglesMatchStatus(
  holes: Hole[],
  scores: ScoresByHole,
  strokes: Strokes,
  playerA: Player,
  playerB: Player
): MatchStatus {
  let holesWonA = 0;
  let holesWonB = 0;
  let holesPlayed = 0;
  const markers: HoleMarker[] = [];

  for (const hole of holes) {
    const holeScores = scores[hole.hole_number];
    if (!holeScores) {
      markers.push({ hole_number: hole.hole_number, winner: null });
      continue;
    }

    const grossA = holeScores[playerA.id];
    const grossB = holeScores[playerB.id];

    if (grossA == null || grossB == null) {
      markers.push({ hole_number: hole.hole_number, winner: null });
      continue;
    }

    const strokeA = strokes[playerA.id]?.[hole.hole_number] ?? 0;
    const strokeB = strokes[playerB.id]?.[hole.hole_number] ?? 0;

    const netA = grossA - strokeA;
    const netB = grossB - strokeB;

    holesPlayed++;

    if (netA < netB) {
      holesWonA++;
      markers.push({ hole_number: hole.hole_number, winner: "A" });
    } else if (netB < netA) {
      holesWonB++;
      markers.push({ hole_number: hole.hole_number, winner: "B" });
    } else {
      markers.push({ hole_number: hole.hole_number, winner: "HALVE" });
    }
  }

  const status =
    holesPlayed === 0
      ? "No scores yet"
      : buildStatus(playerA.name, playerB.name, holesWonA, holesWonB, holesPlayed, holes.length);

  return {
    status,
    holesWonA,
    holesWonB,
    holesPlayed,
    markers,
  };
}

export function calculateMatchResults(
  holes: Hole[],
  scores: ScoresByHole,
  teamStrokes: Strokes,
  singles1Strokes: Strokes,
  singles2Strokes: Strokes,
  players: Player[],
  roundFormat: RoundFormat
) {
  const a1 = players.find((p) => p.slot === "a1");
  const a2 = players.find((p) => p.slot === "a2");
  const b1 = players.find((p) => p.slot === "b1");
  const b2 = players.find((p) => p.slot === "b2");

  const teamAPlayers = players.filter((p) => p.side === "A");
  const teamBPlayers = players.filter((p) => p.side === "B");

  const teamMatch = computeBestBallMatchStatus(
    holes,
    scores,
    teamStrokes,
    teamAPlayers,
    teamBPlayers,
    "Team A",
    "Team B"
  );

  if (roundFormat !== "standard") {
    return {
      teamMatch,
      singles1: {
        status: "Not used",
        holesWonA: 0,
        holesWonB: 0,
        holesPlayed: 0,
        markers: emptyMarkers(holes),
      },
      singles2: {
        status: "Not used",
        holesWonA: 0,
        holesWonB: 0,
        holesPlayed: 0,
        markers: emptyMarkers(holes),
      },
    };
  }

  const singles1 =
    a1 && b1
      ? computeSinglesMatchStatus(holes, scores, singles1Strokes, a1, b1)
      : {
          status: "Unavailable",
          holesWonA: 0,
          holesWonB: 0,
          holesPlayed: 0,
          markers: emptyMarkers(holes),
        };

  const singles2 =
    a2 && b2
      ? computeSinglesMatchStatus(holes, scores, singles2Strokes, a2, b2)
      : {
          status: "Unavailable",
          holesWonA: 0,
          holesWonB: 0,
          holesPlayed: 0,
          markers: emptyMarkers(holes),
        };

  return {
    teamMatch,
    singles1,
    singles2,
  };
}

// Nassau: the existing 2v2 best-ball match, computed three times over three
// hole ranges (front 9, back 9, total 18). Sides come from the slots
// (a1/a2 = Side A, b1/b2 = Side B); team_id is not consulted. Pass the same
// low-of-4 stroke maps the caller already computed — strokes stay allocated
// across the full 18 by stroke index; each range only scores the holes in it.
// This reuses computeBestBallMatchStatus untouched, so the live GOLF26 engine
// is unaffected.
export function calculateNassauResults(
  holes: Hole[],
  scores: ScoresByHole,
  teamStrokes: Strokes,
  players: Player[]
): { front: MatchStatus; back: MatchStatus; total: MatchStatus } {
  const teamAPlayers = players.filter((p) => p.side === "A");
  const teamBPlayers = players.filter((p) => p.side === "B");

  const frontHoles = holes.filter(
    (h) => h.hole_number >= 1 && h.hole_number <= 9
  );
  const backHoles = holes.filter(
    (h) => h.hole_number >= 10 && h.hole_number <= 18
  );

  const compute = (range: Hole[]) =>
    computeBestBallMatchStatus(
      range,
      scores,
      teamStrokes,
      teamAPlayers,
      teamBPlayers,
      "Side A",
      "Side B"
    );

  return {
    front: compute(frontHoles),
    back: compute(backHoles),
    total: compute(holes),
  };
}

// Foursome vs Foursome: one combined 18-hole match. Each hole, sum the TWO
// best (lowest) net balls per side and compare the sums (lower wins, tie =
// halve). Sides come from the slots; a hole only counts once BOTH sides have
// at least two net scores. Strokes are supplied by the caller off the
// low-of-8 baseline. Reuses the untouched buildStatus for running status,
// dormie, and closeout — the live best-ball math is not modified.
export function calculateFoursomeSumResult(
  holes: Hole[],
  scores: ScoresByHole,
  strokes: Strokes,
  players: Player[],
  labelA = "Foursome A",
  labelB = "Foursome B"
): MatchStatus {
  const teamAPlayers = players.filter((p) => p.side === "A");
  const teamBPlayers = players.filter((p) => p.side === "B");

  const sumTwoBestNet = (
    sidePlayers: Player[],
    holeNumber: number
  ): number | null => {
    const nets: number[] = [];
    for (const p of sidePlayers) {
      const gross = scores[holeNumber]?.[p.id];
      if (gross == null) continue;
      const stroke = strokes[p.id]?.[holeNumber] ?? 0;
      nets.push(gross - stroke);
    }
    if (nets.length < 2) return null;
    nets.sort((a, b) => a - b);
    return nets[0] + nets[1];
  };

  let holesWonA = 0;
  let holesWonB = 0;
  let holesPlayed = 0;
  const markers: HoleMarker[] = [];

  for (const hole of holes) {
    const sumA = sumTwoBestNet(teamAPlayers, hole.hole_number);
    const sumB = sumTwoBestNet(teamBPlayers, hole.hole_number);

    if (sumA === null || sumB === null) {
      markers.push({ hole_number: hole.hole_number, winner: null });
      continue;
    }

    holesPlayed++;

    if (sumA < sumB) {
      holesWonA++;
      markers.push({ hole_number: hole.hole_number, winner: "A" });
    } else if (sumB < sumA) {
      holesWonB++;
      markers.push({ hole_number: hole.hole_number, winner: "B" });
    } else {
      markers.push({ hole_number: hole.hole_number, winner: "HALVE" });
    }
  }

  const status =
    holesPlayed === 0
      ? "No scores yet"
      : buildStatus(labelA, labelB, holesWonA, holesWonB, holesPlayed, holes.length);

  return { status, holesWonA, holesWonB, holesPlayed, markers };
}