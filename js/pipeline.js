// Finding the coins.
// Course techniques in this file:
//   Pixel arithmetic, thresholding and masks   (Labs 01-02)
//   Contours, counting and shape measurement   (Lab 05)

const MAX_SIDE = 1000;   // photos are shrunk to this before processing
const ROUND_ENOUGH = 0.8; // circularity: 1.0 is a perfect circle
// Multipliers on the threshold, most sensitive first. 1 is the standard setting.
const SENSITIVITIES = [0.5, 0.65, 0.8, 1, 1.2, 1.4, 1.6, 1.8];

export function cvReady(timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const check = () => {
      if (window.cv && window.cv.Mat) resolve();
      else if (window.cv && typeof window.cv.then === 'function') {
        window.cv.then((m) => { delete m.then; window.cv = m; resolve(); });
      } else if (Date.now() > deadline) reject(new Error('The vision library did not load.'));
      else setTimeout(check, 50);
    };
    check();
  });
}

// Draw an image onto a canvas, no larger than MAX_SIDE.
export function toCanvas(image, canvas) {
  const w = image.naturalWidth || image.videoWidth || image.width;
  const h = image.naturalHeight || image.videoHeight || image.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// The background color is the median of the pixels around the edge of the photo.
function backgroundColor(rgba) {
  const { data, cols, rows } = rgba;
  const samples = [[], [], []];
  const take = (x, y) => {
    const i = (y * cols + x) * 4;
    for (let c = 0; c < 3; c++) samples[c].push(data[i + c]);
  };
  for (let x = 0; x < cols; x += 4) { take(x, 0); take(x, rows - 1); }
  for (let y = 0; y < rows; y += 4) { take(0, y); take(cols - 1, y); }
  return samples.map((s) => s.sort((a, b) => a - b)[s.length >> 1]);
}

// How different each pixel is from the background (0 = same).
function differenceImage(rgba) {
  const bg = backgroundColor(rgba);
  const diff = new cv.Mat(rgba.rows, rgba.cols, cv.CV_8UC1);
  const d = rgba.data;
  for (let p = 0, i = 0; p < diff.data.length; p++, i += 4) {
    diff.data[p] = Math.max(
      Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2]));
  }
  cv.GaussianBlur(diff, diff, new cv.Size(5, 5), 0);
  return diff;
}

// Otsu picks a threshold. It is capped low so faint silver coins on white
// paper are not lost when darker objects are in the same photo.
function baseThreshold(diff) {
  const scratch = new cv.Mat();
  let otsu;
  try {
    otsu = cv.threshold(diff, scratch, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
  } finally {
    scratch.delete();
  }
  return Math.min(Math.max(otsu, 25), 40);
}

// Mask: white where a pixel differs from the background, black elsewhere.
function makeMask(diff, threshold) {
  const mask = new cv.Mat();
  cv.threshold(diff, mask, threshold, 255, cv.THRESH_BINARY);
  const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
  cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, kernel); // fill small gaps
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, kernel);  // remove specks
  kernel.delete();
  return mask;
}

// Touching coins form one blob. The distance transform peaks at each coin's
// center, so thresholding it pulls the centers apart again.
// Works inside the blob's bounding box only, which keeps busy photos fast.
function splitBlob(contour) {
  const box = cv.boundingRect(contour);
  const blob = cv.Mat.zeros(box.height + 2, box.width + 2, cv.CV_8UC1); // 1px black border
  const dist = new cv.Mat();
  const cores = new cv.Mat();
  const parts = new cv.MatVector();
  const hierarchy = new cv.Mat();
  const one = new cv.MatVector();
  const none = new cv.Mat();
  one.push_back(contour);
  try {
    cv.drawContours(blob, one, 0, new cv.Scalar(255), -1, cv.LINE_8, none, 0,
      new cv.Point(1 - box.x, 1 - box.y));
    cv.distanceTransform(blob, dist, cv.DIST_L2, 5);
    cv.threshold(dist, cores, 0.65 * cv.minMaxLoc(dist).maxVal, 255, cv.THRESH_BINARY);
    cores.convertTo(cores, cv.CV_8U);
    cv.findContours(cores, parts, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const circles = [];
    for (let i = 0; i < parts.size(); i++) {
      const only = cv.Mat.zeros(blob.rows, blob.cols, cv.CV_8UC1);
      try {
        cv.drawContours(only, parts, i, new cv.Scalar(255), -1);
        const peak = cv.minMaxLoc(dist, only);
        circles.push({ x: peak.maxLoc.x + box.x - 1, y: peak.maxLoc.y + box.y - 1, r: peak.maxVal });
      } finally {
        only.delete();
      }
    }
    return circles;
  } finally {
    [blob, dist, cores, parts, hierarchy, one, none].forEach((m) => m.delete());
  }
}

// Returns the circle for one outline, several if coins touch, or none.
export function coinsInContour(contour, minR) {
  const area = cv.contourArea(contour);
  if (area < Math.PI * minR * minR) return []; // too small to be a coin

  const parts = splitBlob(contour).filter((p) => p.r >= minR);
  // Touching coins: the circles together should cover about the same area as the blob.
  const covered = parts.reduce((a, p) => a + Math.PI * p.r * p.r, 0) / area;
  if (parts.length > 1 && covered > 0.75 && covered < 1.2) return parts;

  const perimeter = cv.arcLength(contour, true);
  const circularity = (4 * Math.PI * area) / (perimeter * perimeter);
  if (circularity < ROUND_ENOUGH) return []; // a key, a shadow, a finger
  const m = cv.moments(contour);
  return [{ x: m.m10 / m.m00, y: m.m01 / m.m00, r: Math.sqrt(area / Math.PI) }];
}

// Reads every round shape in one mask.
function readMask(mask) {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  try {
    cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const minR = 0.02 * Math.max(mask.cols, mask.rows);
    const circles = [];
    let skipped = false;
    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i); // a new Mat every call, so delete it
      try {
        const found = coinsInContour(contour, minR);
        if (!found.length && cv.contourArea(contour) > 0.05 * mask.cols * mask.rows) skipped = true;
        circles.push(...found);
      } finally {
        contour.delete();
      }
    }
    return { circles, skipped, mask };
  } finally {
    [contours, hierarchy].forEach((m) => m.delete());
  }
}

// Picks the try with the most coins that a neighboring setting agrees with.
// A count seen at only one setting is usually shadow or paper grain.
function bestTry(tries) {
  const agreed = tries.filter((t, i) => t.circles.length > 0 &&
    [tries[i - 1], tries[i + 1]].some((o) => o?.circles.length === t.circles.length));
  if (!agreed.length) return tries[SENSITIVITIES.indexOf(1)];
  const most = Math.max(...agreed.map((t) => t.circles.length));
  const winners = agreed.filter((t) => t.circles.length === most);
  return winners[winners.length >> 1]; // the middle one is the safest
}

// Tries every sensitivity and keeps the best result, unless the user picked a
// threshold (how different from the background a pixel must be, 0-255).
// Returns { circles: [{x, y, r}], skipped, threshold, mask: Mat }. The caller deletes the mask.
// `skipped` is true when a large shape could not be read as coins (a stack, a pile).
export function findCoins(canvas, { threshold = null } = {}) {
  const rgba = cv.imread(canvas);
  const tries = [];
  let diff = null;
  let best = null;
  try {
    diff = differenceImage(rgba);
    const base = threshold === null ? baseThreshold(diff) : null;
    const levels = threshold === null ? SENSITIVITIES.map((s) => base * s) : [threshold];
    for (const level of levels) {
      const mask = makeMask(diff, level);
      try {
        tries.push({ ...readMask(mask), threshold: Math.round(level) });
      } catch (error) {
        mask.delete();
        throw error;
      }
    }
    best = threshold === null ? bestTry(tries) : tries[0];
    return best;
  } finally {
    for (const t of tries) if (t !== best) t.mask.delete();
    diff?.delete();
    rgba.delete();
  }
}
