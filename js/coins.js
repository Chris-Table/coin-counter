// Naming the coins (US coins).
// Course technique in this file:
//   Color segmentation in HSV   (Lab 03)
// Plus size comparison using the radius measured from each contour.

export const COINS = {
  penny:   { value: 1,  mm: 19.05, color: '#ff7a45' },
  nickel:  { value: 5,  mm: 21.21, color: '#3ddc97' },
  dime:    { value: 10, mm: 17.91, color: '#b388ff' },
  quarter: { value: 25, mm: 24.26, color: '#40c4ff' },
};

// A pixel is "copper" when its hue is orange-brown and it is clearly colored.
// OpenCV hue runs 0-179, saturation 0-255.
const COPPER = { hueMax: 25, hueWrap: 170, satMin: 80 };
export const isCopper = (h, s) => (h <= COPPER.hueMax || h >= COPPER.hueWrap) && s >= COPPER.satMin;

function copperShare(hsv, { x, y, r }) {
  let copper = 0;
  let total = 0;
  const inner = r * 0.7; // skip the rim, where background and shadow leak in
  for (let py = Math.max(0, Math.floor(y - inner)); py < Math.min(hsv.rows, y + inner); py += 2) {
    for (let px = Math.max(0, Math.floor(x - inner)); px < Math.min(hsv.cols, x + inner); px += 2) {
      if ((px - x) ** 2 + (py - y) ** 2 > inner * inner) continue;
      const i = (py * hsv.cols + px) * 3;
      if (isCopper(hsv.data[i], hsv.data[i + 1])) copper++;
      total++;
    }
  }
  return total ? copper / total : 0;
}

// Color separates pennies from silver coins. Size separates the silver coins.
// `largest` says which coin the biggest silver circle in the photo is.
export function nameCoins(canvas, circles, largest = 'quarter') {
  const rgba = cv.imread(canvas);
  const hsv = new cv.Mat();
  let coins;
  try {
    cv.cvtColor(rgba, hsv, cv.COLOR_RGBA2RGB);
    cv.cvtColor(hsv, hsv, cv.COLOR_RGB2HSV);
    coins = circles.map((c) => ({ ...c, copper: copperShare(hsv, c) > 0.5 }));
  } finally {
    rgba.delete();
    hsv.delete();
  }
  const silver = coins.filter((c) => !c.copper);
  const mmPerPixel = silver.length
    ? COINS[largest].mm / (2 * Math.max(...silver.map((c) => c.r)))
    : null;

  for (const coin of coins) {
    if (coin.copper) { coin.type = 'penny'; continue; }
    const mm = 2 * coin.r * mmPerPixel;
    coin.type = ['dime', 'nickel', 'quarter'].reduce((best, t) =>
      Math.abs(COINS[t].mm - mm) < Math.abs(COINS[best].mm - mm) ? t : best);
  }
  return coins;
}

export function tally(coins) {
  const counts = { penny: 0, nickel: 0, dime: 0, quarter: 0 };
  for (const c of coins) if (counts[c.type] !== undefined) counts[c.type]++;
  const number = Object.values(counts).reduce((a, b) => a + b, 0);
  const cents = Object.entries(counts).reduce((a, [t, n]) => a + n * COINS[t].value, 0);
  return { counts, number, cents };
}

export const dollars = (cents) => `$${(cents / 100).toFixed(2)}`;
