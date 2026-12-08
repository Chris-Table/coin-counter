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

function analyze() {
  if (!hasPhoto) return;
  try {
    const found = findCoins(source);
    const { circles, mask } = found;
    skipped = found.skipped;
    cv.imshow($('mask'), mask);
    try {
      pile = estimatePile(source, mask, circles);
    } finally {
      mask.delete();
    }
    coins = nameCoins(source, circles, $('largest').value);
    draw();
    $('status').textContent = 'Ready. Your photos stay on this device.';
  } catch (error) {
    console.error(error);
    $('results').hidden = true;
    $('status').textContent = 'Could not process that photo. Try another one.';
  }
}

const plural = (coin, n) => (n === 1 ? coin : coin === 'penny' ? 'pennies' : `${coin}s`);

function draw() {
  const canvas = $('result');
  canvas.width = source.width;
  canvas.height = source.height;
  const g = canvas.getContext('2d');
  g.drawImage(source, 0, 0);
  g.lineWidth = Math.max(2, source.width / 250);
  g.font = `bold ${Math.max(12, source.width / 45)}px system-ui`;
  g.textAlign = 'center';
  for (const c of coins) {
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

// Storage can be blocked (some private windows). Counting still works without it.
async function withHistory(action) {
  try {
    await action();
    const rows = await history.all();
    $('history').replaceChildren(...rows.reverse().map((r) => {
      const li = document.createElement('li');
      li.textContent = `${new Date(r.when).toLocaleString()}: ${dollars(r.cents)} (${r.number} coins)`;
      return li;
    }));
  } catch (error) {
    console.error(error);
    $('history').textContent = 'Saved counts are not available in this browser window.';
  }
}
$('save').addEventListener('click', () => withHistory(() => {
  const { number, cents } = tally(coins);
  return history.save({ when: Date.now(), number, cents });
}));
$('clear').addEventListener('click', () => {
  if (confirm('Delete all saved counts?')) withHistory(history.clear);
});

withHistory(() => {});
cvReady().then(() => {
  $('status').textContent = 'Ready. Your photos stay on this device.';
  for (const id of ['upload', 'camera', 'webcam']) $(id).disabled = false;
}).catch(() => {
  $('status').textContent = 'The vision library did not load. Check your connection and reload.';
});
