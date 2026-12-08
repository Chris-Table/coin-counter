// Rough estimate for overlapping coins (a dumped jar), which cannot be counted.
// Idea: coins that cover an area A need at least A / (area of one coin) coins.
// Hidden coins underneath only push the real number higher.
// Course techniques: contours and area measurement, Hough circle transform,
// HSV color segmentation.

import { coinsInContour } from './pipeline.js';
import { isCopper } from './coins.js';

const DEPTH = 2;                          // high end assumes about two layers
const SILVER_CENTS = (5 + 10 + 25) / 3;   // assumes an even mix of silver coins

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

// Circle edges visible inside one blob: the faces and rims of the top coins.
function visibleCircles(gray, blob, box, minR, maxR) {
  const roi = gray.roi(box);
  const found = new cv.Mat();
  const circles = [];
  try {
    cv.HoughCircles(roi, found, cv.HOUGH_GRADIENT, 1, 1.4 * minR, 80, 30,
      Math.round(minR), Math.round(maxR));
    for (let i = 0; i < found.cols; i++) {
      const [x, y, r] = found.data32F.slice(i * 3, i * 3 + 3);
      // A circle's center can round to just outside the box, so clamp it.
      const px = Math.min(Math.round(x), box.width - 1) + box.x;
      const py = Math.min(Math.round(y), box.height - 1) + box.y;
      if (blob.ucharAt(py, px)) circles.push({ r });
    }
  } finally {
    roi.delete();
    found.delete();
  }
  return circles;
}

function copperPixels(hsv, blob, box) {
  let copper = 0;
  let total = 0;
  for (let y = box.y; y < box.y + box.height; y += 3) {
    for (let x = box.x; x < box.x + box.width; x += 3) {
      if (!blob.ucharAt(y, x)) continue;
      const i = (y * hsv.cols + x) * 3;
      if (isCopper(hsv.data[i], hsv.data[i + 1])) copper++;
      total++;
    }
  }
  return { copper, total };
}

// `loose` are the coins already counted. Returns null when there is no pile.
export function estimatePile(canvas, mask, loose) {
  const rgba = cv.imread(canvas);
  const gray = new cv.Mat();
  const hsv = new cv.Mat();
  cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
  cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 1.5);
  cv.cvtColor(rgba, hsv, cv.COLOR_RGBA2RGB);
  cv.cvtColor(hsv, hsv, cv.COLOR_RGB2HSV);

  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

  const side = Math.max(canvas.width, canvas.height);
  const looseR = loose.length > 1 ? median(loose.map((c) => c.r)) : null;
  const minR = looseR ? 0.75 * looseR : 0.025 * side;
  const maxR = looseR ? 1.3 * looseR : 0.15 * side;

  let coins = 0;
  let copper = 0;
  let total = 0;
  try {
    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      const area = cv.contourArea(contour);
      // Only shapes the counter rejected, and big enough to hold two coins.
      if (area > 1.5 * Math.PI * minR * minR && !coinsInContour(contour, 0.02 * side).length) {
        const blob = cv.Mat.zeros(mask.rows, mask.cols, cv.CV_8UC1);
        cv.drawContours(blob, contours, i, new cv.Scalar(255), -1);
        const box = cv.boundingRect(contour);
        const seen = visibleCircles(gray, blob, box, minR, maxR);
        // No circle edges means it is probably not coins (a key, a phone).
        if (seen.length >= 2) {
          const r = looseR ?? median(seen.map((c) => c.r));
          coins += Math.max(seen.length, Math.round(area / (Math.PI * r * r)));
          const share = copperPixels(hsv, blob, box);
          copper += share.copper;
          total += share.total;
        }
        blob.delete();
      }
      contour.delete();
    }
  } finally { // free OpenCV memory even if something above fails
    [rgba, gray, hsv, contours, hierarchy].forEach((m) => m.delete());
  }
  if (!coins) return null;

  const pennies = total ? copper / total : 0;
  const each = pennies * 1 + (1 - pennies) * SILVER_CENTS; // average cents per coin
  const high = coins * DEPTH;
  return { low: coins, high, lowCents: Math.round(coins * each), highCents: Math.round(high * each) };
}
