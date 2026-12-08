// Regression checks on drawn coins.
import { cvReady, findCoins } from '../js/pipeline.js';
import { COINS, nameCoins, tally } from '../js/coins.js';
import { estimatePile } from '../js/estimate.js';

const PAINT = { penny: '#a8623a', nickel: '#a9a9a4', dime: '#b4b4b0', quarter: '#9d9d99' };
const LIGHT = '#ece9e2';
const spread = [['penny', 150, 150], ['penny', 350, 150], ['nickel', 550, 150],
  ['dime', 750, 150], ['quarter', 200, 400], ['quarter', 500, 400]];
const touching = [['quarter', 300, 300], ['quarter', 419, 300], ['dime', 600, 500], ['penny', 691, 500]];

const box = (g, ...rect) => { g.fillStyle = '#555'; g.fillRect(...rect); };
const cases = [
  ['light background', LIGHT, spread],
  ['dark background', '#1d2733', spread],
  ['touching coins', LIGHT, touching],
  ['a key in frame', LIGHT, spread, (g) => box(g, 650, 450, 260, 40)],
  ['an L-shaped object', LIGHT, spread, (g) => { box(g, 650, 400, 90, 280); box(g, 650, 590, 280, 90); }],
  ['empty sheet', LIGHT, []],
  ['very faint coins', LIGHT, [['quarter', 300, 300], ['quarter', 600, 300]], null, '#d8d5ce'],
];

function run([name, background, coins, extra, paint]) {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 750;
  const g = canvas.getContext('2d');
  g.fillStyle = background;
  g.fillRect(0, 0, 1000, 750);
  for (const [type, x, y] of coins) {
    g.fillStyle = paint || PAINT[type];
    g.beginPath();
    g.arc(x, y, COINS[type].mm * 2.5, 0, 2 * Math.PI);
    g.fill();
  }
  extra?.(g);
  const { circles, mask } = findCoins(canvas);
  mask.delete();
  const got = tally(nameCoins(canvas, circles));
  const want = tally(coins.map(([type]) => ({ type })));
  const pass = JSON.stringify(got) === JSON.stringify(want);
  return `${pass ? 'PASS' : 'FAIL'}  ${name}: ${got.number} coins, ${got.cents}c (want ${want.number}, ${want.cents}c)`;
}

// A big merged shape must be reported, not silently ignored.
function stackWarning() {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 750;
  const g = canvas.getContext('2d');
  g.fillStyle = LIGHT;
  g.fillRect(0, 0, 1000, 750);
  box(g, 250, 150, 500, 450);
  const { circles, skipped, mask } = findCoins(canvas);
  mask.delete();
  return `${skipped && !circles.length ? 'PASS' : 'FAIL'}  a stack is reported as not countable`;
}

// 25 overlapping coins must give an estimate; a key or odd shape must not.
function pileCheck(name, draw, wantPile) {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 750;
  const g = canvas.getContext('2d');
  g.fillStyle = LIGHT;
  g.fillRect(0, 0, 1000, 750);
  draw(g);
  const { circles, mask } = findCoins(canvas);
  const pile = estimatePile(canvas, mask, circles);
  mask.delete();
  const ok = wantPile ? pile && pile.low >= 10 && pile.low <= 30 && pile.high >= 25 : !pile;
  return `${ok ? 'PASS' : 'FAIL'}  ${name}: ${pile ? `${pile.low}-${pile.high} coins` : 'no estimate'}, ${circles.length} counted`;
}

function dumped(g) {
  for (let i = 0; i < 25; i++) { // 5 x 5 grid, closer than one coin width, slightly jittered
    const type = Object.keys(PAINT)[i % 4];
    g.beginPath();
    g.arc(300 + (i % 5) * 78 + (i * 37) % 23, 200 + Math.floor(i / 5) * 78 + (i * 53) % 19,
      COINS[type].mm * 2.5, 0, 2 * Math.PI);
    g.fillStyle = PAINT[type];
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#4a3a30';
    g.stroke();
  }
}

// A manual threshold must be used as given.
function manualThreshold(name, threshold, wanted) {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 750;
  const g = canvas.getContext('2d');
  g.fillStyle = LIGHT;
  g.fillRect(0, 0, 1000, 750);
  g.fillStyle = '#d8d5ce'; // two very faint coins
  for (const x of [300, 600]) {
    g.beginPath();
    g.arc(x, 300, 60, 0, 2 * Math.PI);
    g.fill();
  }
  const found = findCoins(canvas, { threshold });
  found.mask.delete();
  const ok = found.circles.length === wanted && found.threshold === threshold;
  return `${ok ? 'PASS' : 'FAIL'}  ${name}: ${found.circles.length} coins at threshold ${found.threshold}`;
}

const extras = () => [
  manualThreshold('low manual threshold finds faint coins', 10, 2),
  manualThreshold('high manual threshold ignores them', 100, 0),
  stackWarning(),
  pileCheck('25 dumped coins', dumped, true),
  pileCheck('an L-shaped object alone', (g) => { box(g, 300, 150, 120, 400); box(g, 300, 430, 400, 120); }, false),
  pileCheck('a solid block', (g) => box(g, 250, 150, 500, 450), false),
];

cvReady()
  .then(() => { document.getElementById('out').textContent = [...cases.map(run), ...extras()].join('\n'); })
  .catch((e) => { document.getElementById('out').textContent = `FAIL  ${e.message || e}`; });
