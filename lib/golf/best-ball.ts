export function bestBallNet(
  netsA: number[],
  netsB: number[]
): "A" | "B" | "HALVE" {
  const bestA = Math.min(...netsA);
  const bestB = Math.min(...netsB);

  if (bestA < bestB) return "A";
  if (bestB < bestA) return "B";
  return "HALVE";
}