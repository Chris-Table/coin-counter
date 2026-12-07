// Finding the coins.
// Course techniques in this file:
//   Pixel arithmetic, thresholding and masks   (Labs 01-02)
//   Contours, counting and shape measurement   (Lab 05)

const MAX_SIDE = 1000;   // photos are shrunk to this before processing
const ROUND_ENOUGH = 0.8; // circularity: 1.0 is a perfect circle

export function cvReady() {
  return new Promise((resolve) => {
    const check = () => {
      if (window.cv && window.cv.Mat) resolve();
      else if (window.cv && typeof window.cv.then === 'function') {
        window.cv.then((m) => { delete m.then; window.cv = m; resolve(); });
      } else setTimeout(check, 50);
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

// Mask: white where a pixel differs from the background, black elsewhere.
function makeMask(rgba, sensitivity) {
  const bg = backgroundColor(rgba);
  const diff = new cv.Mat(rgba.rows, rgba.cols, cv.CV_8UC1);
  const d = rgba.data;
  for (let p = 0, i = 0; p < diff.data.length; p++, i += 4) {
    diff.data[p] = Math.max(
      Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2]));
  }
  cv.GaussianBlur(diff, diff, new cv.Size(5, 5), 0);

  const mask = new cv.Mat();
  // Otsu picks a threshold. It is capped so faint silver coins are not lost
  // when much stronger copper coins are in the same photo.
  const otsu = cv.threshold(diff, mask, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
  const t = Math.min(Math.max(otsu, 25), 60) * sensitivity;
  cv.threshold(diff, mask, t, 255, cv.THRESH_BINARY);

  const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
  cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, kernel); // fill small gaps
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, kernel);  // remove specks
  kernel.delete();
  diff.delete();
  return mask;
}

// Touching coins form one blob. The distance transform peaks at each coin's
// center, so thresholding it pulls the centers apart again.
function splitBlob(contours, index, mask) {
  const blob = cv.Mat.zeros(mask.rows, mask.cols, cv.CV_8UC1);
  cv.drawContours(blob, contours, index, new cv.Scalar(255), -1);
  const dist = new cv.Mat();
  cv.distanceTransform(blob, dist, cv.DIST_L2, 5);
  const max = cv.minMaxLoc(dist).maxVal;

  const cores = new cv.Mat();
  cv.threshold(dist, cores, 0.65 * max, 255, cv.THRESH_BINARY);
  cores.convertTo(cores, cv.CV_8U);
  const parts = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(cores, parts, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

  const circles = [];
  for (let i = 0; i < parts.size(); i++) {
    const only = cv.Mat.zeros(mask.rows, mask.cols, cv.CV_8UC1);
    cv.drawContours(only, parts, i, new cv.Scalar(255), -1);
    const peak = cv.minMaxLoc(dist, only);
    circles.push({ x: peak.maxLoc.x, y: peak.maxLoc.y, r: peak.maxVal });
    only.delete();
  }
  [blob, dist, cores, parts, hierarchy].forEach((m) => m.delete());
  return circles;
}

// Returns { circles: [{x, y, r}], mask: Mat }. The caller deletes the mask.
export function findCoins(canvas, sensitivity = 1) {
  const rgba = cv.imread(canvas);
  const mask = makeMask(rgba, sensitivity);
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

  const minR = 0.02 * Math.max(canvas.width, canvas.height);
  const circles = [];
  for (let i = 0; i < contours.size(); i++) {
    const c = contours.get(i);
    const area = cv.contourArea(c);
    const perimeter = cv.arcLength(c, true);
    c.delete();
    if (area < Math.PI * minR * minR) continue; // too small to be a coin

    const circularity = (4 * Math.PI * area) / (perimeter * perimeter);
    const found = splitBlob(contours, i, mask).filter((p) => p.r >= minR);
    if (found.length > 1) circles.push(...found);
    else if (circularity >= ROUND_ENOUGH) {
      const m = cv.moments(contours.get(i));
      circles.push({ x: m.m10 / m.m00, y: m.m01 / m.m00, r: Math.sqrt(area / Math.PI) });
    } // otherwise it is not round (a key, a shadow, a finger): ignore it
  }
  [rgba, contours, hierarchy].forEach((m) => m.delete());
  return { circles, mask };
}
