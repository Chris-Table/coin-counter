import { cvReady, toCanvas, findCoins } from './pipeline.js';
import { COINS, nameCoins, tally, dollars } from './coins.js';
import * as history from './history.js';
import { estimatePile } from './estimate.js';

const $ = (id) => document.getElementById(id);
const source = document.createElement('canvas'); // the untouched photo
let coins = [];
let hasPhoto = false;
let skipped = false; // a large shape could not be read
let pile = null;     // rough estimate for overlapping coins
let used = null;     // threshold used for the current result

function analyze() {
  if (!hasPhoto) return;
  try {
    const manual = !$('auto').checked;
    const started = performance.now();
    const found = findCoins(source, { threshold: manual ? Number($('threshold').value) : null });
    const { circles, mask } = found;
    skipped = found.skipped;
    used = { threshold: found.threshold, manual };
    try {
      cv.imshow($('mask'), mask);
      pile = estimatePile(source, mask, circles);
    } finally {
      mask.delete();
    }
    coins = nameCoins(source, circles, $('largest').value);
    draw();
    showThreshold(found.threshold);
    $('timing').textContent = `Processed on this device in ${Math.round(performance.now() - started)} ms ` +
      `(${source.width} x ${source.height} pixels).`;
    $('status').textContent = 'Ready. Your photos stay on this device.';
  } catch (error) {
    console.error(error);
    $('results').hidden = true;
    $('status').textContent = 'Could not process that photo. Try another one.';
  }
}

const plural = (coin, n) => (n === 1 ? coin : coin === 'penny' ? 'pennies' : `${coin}s`);

function showThreshold(value) {
  $('threshold').value = value;
  $('thresholdValue').textContent = value;
}

// Draws a photo with a labelled circle around each coin.
function annotate(canvas, image, list) {
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext('2d');
  g.drawImage(image, 0, 0);
  g.lineWidth = Math.max(2, image.width / 250);
  g.font = `bold ${Math.max(12, image.width / 45)}px system-ui`;
  g.textAlign = 'center';
  for (const c of list) {
    const color = COINS[c.type]?.color ?? '#888';
    g.strokeStyle = color;
    g.beginPath();
    g.arc(c.x, c.y, c.r, 0, 2 * Math.PI);
    g.stroke();
    const label = c.type ?? 'ignored';
    g.lineWidth *= 2;
    g.strokeStyle = '#000';
    g.strokeText(label, c.x, c.y);
    g.lineWidth /= 2;
    g.fillStyle = color;
    g.fillText(label, c.x, c.y);
  }
}

function draw() {
  annotate($('result'), source, coins);
  const t = tally(coins);
  $('total').textContent = dollars(t.cents);
  $('breakdown').textContent = t.number
    ? Object.entries(t.counts).map(([k, n]) => `${n} ${plural(k, n)}`).join(' · ')
    : skipped || pile ? 'No separate coins to count exactly.' : 'No coins found. Use a plain background and even lighting.';
  $('warning').hidden = !skipped || Boolean(pile);
  $('estimate').hidden = !pile;
  if (pile) {
    $('pile').textContent = `Roughly ${pile.low} to ${pile.high} more coins in the overlapping part, ` +
      `about ${dollars(pile.lowCents)} to ${dollars(pile.highCents)}.`;
  }
  $('results').hidden = false;
}

// Tap a coin to correct it: penny, nickel, dime, quarter, ignored, penny...
$('result').addEventListener('click', (e) => {
  const canvas = $('result');
  const box = canvas.getBoundingClientRect();
  const x = (e.clientX - box.left) * (canvas.width / box.width);
  const y = (e.clientY - box.top) * (canvas.height / box.height);
  const coin = coins.find((c) => (c.x - x) ** 2 + (c.y - y) ** 2 <= c.r * c.r);
  if (!coin) return;
  const order = [...Object.keys(COINS), null];
  coin.type = order[(order.indexOf(coin.type) + 1) % order.length];
  draw();
});

function useImage(image) {
  toCanvas(image, source);
  hasPhoto = true;
  analyze();
}

for (const id of ['upload', 'camera']) {
  $(id).addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => { useImage(img); URL.revokeObjectURL(img.src); };
    img.onerror = () => { $('status').textContent = 'That file could not be read as an image.'; };
    img.src = URL.createObjectURL(file);
    e.target.value = '';
  });
}

let stream = null;
function stopWebcam() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('live').hidden = true;
}
$('webcam').addEventListener('click', async () => {
  stopWebcam(); // never hold two camera streams
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    $('video').srcObject = stream;
    $('live').hidden = false;
  } catch {
    $('status').textContent = 'No camera available. Upload a photo instead.';
  }
});
$('snap').addEventListener('click', () => {
  if (!$('video').videoWidth) return;
  useImage($('video'));
  stopWebcam();
});
$('cancel').addEventListener('click', stopWebcam);
window.addEventListener('pagehide', stopWebcam); // release the camera

$('largest').addEventListener('change', analyze);
$('auto').addEventListener('change', () => {
  $('threshold').disabled = $('auto').checked;
  analyze();
});
$('threshold').addEventListener('input', () => { $('thresholdValue').textContent = $('threshold').value; });
$('threshold').addEventListener('change', analyze);

const count = (n) => `${n} ${Math.abs(n) === 1 ? 'coin' : 'coins'}`;
const describe = (r) => `${dollars(r.cents)} (${count(r.number)})`;
const setting = (r) => (r.threshold ? `threshold ${r.threshold}, ${r.manual ? 'manual' : 'automatic'}` : '');
const date = (r) => new Date(r.createdAt).toLocaleString();

// Reopens a saved count next to the current one, without changing the current one.
async function openSaved(record) {
  const image = await createImageBitmap(record.image);
  annotate($('savedCanvas'), image, record.coins);
  image.close();
  let text = `Saved ${date(record)}: ${describe(record)}, ${setting(record)}.`;
  if (hasPhoto && !$('results').hidden) {
    const now = tally(coins);
    const gap = now.cents - record.cents;
    text += ` Current result: ${describe(now)}, ${setting(used)}. ` +
      `Difference: ${gap < 0 ? '-' : '+'}${dollars(Math.abs(gap))}, ${count(now.number - record.number)}.`;
  }
  $('comparison').textContent = text;
  $('saved').hidden = false;
  $('saved').scrollIntoView({ behavior: 'smooth' });
}

function listItem(record) {
  const li = document.createElement('li');
  li.textContent = `${date(record)}: ${describe(record)} `;
  if (record.image) {
    const button = document.createElement('button');
    button.textContent = 'Open';
    button.addEventListener('click', () => openSaved(record).catch((error) => {
      console.error(error);
      $('storage').textContent = 'That saved photo could not be opened.';
    }));
    li.append(button);
  }
  return li;
}

// Storage can be blocked (some private windows). Counting still works without it.
async function withHistory(action) {
  try {
    await action();
    $('storage').textContent = '';
  } catch (error) {
    console.error(error);
    $('storage').textContent = error?.name === 'QuotaExceededError'
      ? 'Storage is full. Export your counts, then clear them.'
      : 'Saving is not available in this browser window.';
  }
  try {
    const rows = await history.all();
    $('history').replaceChildren(...rows.reverse().map(listItem));
    $('export').disabled = !rows.length;
  } catch (error) {
    console.error(error);
    $('storage').textContent = 'Saved counts are not available in this browser window.';
  }
}

const photoBlob = () => new Promise((resolve, reject) => {
  source.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not copy the photo.'))),
    'image/jpeg', 0.85);
});

$('save').addEventListener('click', async () => {
  $('save').disabled = true;
  // Copy everything first, so a new photo cannot mix into this record.
  const { number, cents } = tally(coins);
  const record = {
    createdAt: Date.now(), number, cents, ...used, largest: $('largest').value,
    coins: coins.map(({ x, y, r, type }) => ({ x, y, r, type })),
  };
  const photo = photoBlob();
  await withHistory(async () => history.save({ ...record, image: await photo }));
  $('save').disabled = false;
});

const dataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

// One JSON file holding every saved count and its photo.
$('export').addEventListener('click', () => withHistory(async () => {
  const counts = await Promise.all((await history.all()).map(async (r) => (
    { ...r, image: r.image ? await dataUrl(r.image) : null })));
  const file = new Blob([JSON.stringify({ app: 'coin-counter', version: 1, counts }, null, 2)],
    { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'coin-counts.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}));

$('clear').addEventListener('click', () => {
  if (!confirm('Delete all saved counts?')) return;
  $('saved').hidden = true;
  withHistory(history.clear);
});

withHistory(() => {});
cvReady().then(() => {
  $('status').textContent = 'Ready. Your photos stay on this device.';
  for (const id of ['upload', 'camera', 'webcam']) $(id).disabled = false;
}).catch(() => {
  $('status').textContent = 'The vision library did not load. Check your connection and reload.';
});
