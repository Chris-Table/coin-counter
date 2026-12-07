import { cvReady, toCanvas, findCoins } from './pipeline.js';
import { COINS, nameCoins, tally, dollars } from './coins.js';
import * as history from './history.js';

const $ = (id) => document.getElementById(id);
const source = document.createElement('canvas'); // the untouched photo
let coins = [];
let hasPhoto = false;

function analyze() {
  if (!hasPhoto) return;
  const { circles, mask } = findCoins(source, Number($('sensitivity').value));
  cv.imshow($('mask'), mask);
  mask.delete();
  coins = nameCoins(source, circles, $('largest').value);
  draw();
}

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
    ? Object.entries(t.counts).map(([k, n]) => `${n} ${k}`).join(' · ')
    : 'No coins found. Use a plain background, or move the sensitivity slider.';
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

$('sensitivity').addEventListener('change', analyze);
$('largest').addEventListener('change', analyze);

async function showHistory() {
  const rows = await history.all();
  $('history').replaceChildren(...rows.reverse().map((r) => {
    const li = document.createElement('li');
    li.textContent = `${new Date(r.when).toLocaleString()}: ${dollars(r.cents)} (${r.number} coins)`;
    return li;
  }));
}
$('save').addEventListener('click', async () => {
  const { number, cents } = tally(coins);
  await history.save({ when: Date.now(), number, cents });
  showHistory();
});
$('clear').addEventListener('click', async () => { await history.clear(); showHistory(); });

showHistory();
cvReady().then(() => {
  $('status').textContent = 'Ready. Your photos stay on this device.';
  for (const id of ['upload', 'camera', 'webcam']) $(id).disabled = false;
});
