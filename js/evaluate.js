// Runs the same pipeline on every labelled test photo and scores it live.
import { cvReady, toCanvas, findCoins } from './pipeline.js';
import { nameCoins, tally, dollars, COINS } from './coins.js';

const $ = (id) => document.getElementById(id);

function load(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function row(cells, tag = 'td') {
  const tr = document.createElement('tr');
  for (const text of cells) {
    const cell = document.createElement(tag);
    cell.textContent = text;
    tr.append(cell);
  }
  return tr;
}

async function main() {
  const labels = await (await fetch('tests/labels.json')).json();
  if (!labels.length) {
    $('summary').textContent = 'No test photos have been added yet.';
    $('failures').textContent = 'Nothing to show until there are test photos.';
    return;
  }
  // A typo such as "quarters" would silently score as zero, so check the labels.
  const allowed = ['file', 'note', ...Object.keys(COINS)];
  for (const label of labels) {
    const bad = Object.keys(label).find((k) => !allowed.includes(k));
    if (bad || !label.file) throw new Error(`bad entry in labels.json: ${bad || 'missing "file"'}`);
  }
  await cvReady();

  const results = [];
  for (const label of labels) {
    let img;
    try { img = await load(`tests/${label.file}`); } catch { continue; }
    const canvas = toCanvas(img, document.createElement('canvas'));
    const started = performance.now();
    const { circles, mask } = findCoins(canvas);
    mask.delete();
    const got = tally(nameCoins(canvas, circles));
    const ms = performance.now() - started;
    const want = tally(Object.keys(COINS).flatMap((t) => Array(label[t] || 0).fill({ type: t })));
    results.push({ ...label, got, want, ms, src: img.src });
  }

  const n = results.length;
  if (!n) throw new Error('none of the listed photos could be loaded');
  const pct = (k) => `${k} of ${n} (${Math.round((100 * k) / n)}%)`;
  const countRight = results.filter((r) => r.got.number === r.want.number).length;
  const valueRight = results.filter((r) => r.got.cents === r.want.cents).length;
  const countError = results.reduce((a, r) => a + Math.abs(r.got.number - r.want.number), 0) / n;
  const centsError = results.reduce((a, r) => a + Math.abs(r.got.cents - r.want.cents), 0) / n;
  const medianMs = Math.round(results.map((r) => r.ms).sort((a, b) => a - b)[n >> 1]);
  $('summary').textContent =
    `${n} test photos. Correct coin count: ${pct(countRight)}. Correct dollar total: ${pct(valueRight)}. ` +
    `Average error: ${countError.toFixed(2)} coins, ${dollars(centsError)}. Median processing time: ${medianMs} ms.` +
    (n < labels.length ? ` ${labels.length - n} listed photos failed to load.` : '');

  $('table').append(
    row(['Photo', 'True coins', 'Found', 'True total', 'Found total'], 'th'),
    ...results.map((r) => row([r.file, r.want.number, r.got.number, dollars(r.want.cents), dollars(r.got.cents)])));
  $('table').hidden = false;

  const miss = (r) => Math.abs(r.got.cents - r.want.cents) + 100 * Math.abs(r.got.number - r.want.number);
  const worst = results.filter((r) => miss(r) > 0).sort((a, b) => miss(b) - miss(a)).slice(0, 2);
  $('failures').replaceChildren(...worst.map((r) => {
    const figure = document.createElement('figure');
    const img = new Image();
    img.src = r.src;
    img.alt = `Test photo ${r.file}`;
    const caption = document.createElement('figcaption');
    caption.textContent =
      `${r.file}: found ${r.got.number} coins / ${dollars(r.got.cents)}, ` +
      `truth ${r.want.number} / ${dollars(r.want.cents)}. ${r.note || ''}`;
    figure.append(img, caption);
    return figure;
  }));
  if (!worst.length) $('failures').textContent = 'No failures in this test set. Add harder photos.';
}

main().catch((e) => { $('summary').textContent = `The test run failed: ${e.message || e}`; });
