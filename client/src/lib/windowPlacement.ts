export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export type Rect = Point & Size;

const GAP = 20;
const STEP = 20;

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

export function keepOnScreen(rect: Rect, screen: Size): Point {
  return {
    x: Math.max(0, Math.min(rect.x, screen.width - rect.width)),
    y: Math.max(0, Math.min(rect.y, screen.height - rect.height)),
  };
}

function steps(from: number, to: number): number[] {
  if (to <= from) return [Math.max(0, to)];
  const values: number[] = [];
  for (let value = from; value < to; value += STEP) values.push(value);
  return [...values, to];
}

export function findFreeSpot(size: Size, others: Rect[], screen: Size, left: number): Point {
  const xs = steps(left + GAP, screen.width - size.width - GAP);
  const ys = steps(GAP, screen.height - size.height - GAP);
  const padded = others.map((o) => ({
    x: o.x - GAP / 2,
    y: o.y - GAP / 2,
    width: o.width + GAP,
    height: o.height + GAP,
  }));

  let best: Point = { x: xs[0], y: ys[0] };
  let bestOverlap = Infinity;
  for (const x of xs) {
    for (const y of ys) {
      const covered = padded.reduce((sum, other) => sum + overlap({ x, y, ...size }, other), 0);
      if (covered === 0) return { x, y };
      if (covered < bestOverlap) {
        best = { x, y };
        bestOverlap = covered;
      }
    }
  }
  return best;
}
