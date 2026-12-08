# Coin Counter

Counts loose US coins from one photo and totals their value. Everything runs in the browser with OpenCV.js; photos never leave the device.

**Who it is for:** someone who counts loose change by hand, such as a food-cart vendor closing out the day.

## Computer vision techniques

| Technique (course lab) | What it does here | File |
| --- | --- | --- |
| Pixel arithmetic, thresholding and masks (Labs 01–02) | Separates coins from the background | `js/pipeline.js` |
| Contours, counting and shape measurement (Lab 05) | Finds, counts, measures and splits coins | `js/pipeline.js` |
| Color segmentation in HSV (Lab 03) | Tells copper pennies from silver coins | `js/coins.js` |
| Hough circle transform and area measurement | Rough range for overlapping coins | `js/estimate.js` |

Other files: `js/app.js` (page controls), `js/evaluate.js` (test-set scoring), `js/history.js` (saved counts in IndexedDB), `sw.js` and `js/offline.js` (offline use), `vendor/opencv.js` (the WebAssembly vision library).

## What you can do

- The threshold is chosen automatically; "Advanced" lets you set it yourself and see the mask.
- Save a count with its photo and settings, reopen it, and compare it with the current one.
- Export every saved count to one JSON file. The app cannot import it back.
- Processing time is shown under each result.
- After the first visit the app reopens and counts without a connection.

## Run locally

```
python -m http.server 8000
```

Then open http://localhost:8000. No build step; the folder deploys to Netlify as is.

Code check: open http://localhost:8000/tests/selftest.html and every line should say PASS.

## Privacy and security

- Photos are processed in the page and never uploaded. Saved counts stay in the browser (IndexedDB).
- `netlify.toml` sets a Content-Security-Policy that blocks the page from sending data to other sites. It has to allow `'unsafe-eval'` because OpenCV.js needs it.
- OpenCV.js is served from this site, so the app loads no code from anywhere else.
- `scripts/strip_metadata.py` removes location and camera data from test photos before they are published.

## Limits

US penny, nickel, dime and quarter only. Needs coins lying flat in one layer (stacks cannot be counted), a plain background and a top-down photo. Assumes the largest silver coin is a quarter unless changed.

## Credits

[OpenCV.js 4.10.0](https://docs.opencv.org/4.10.0/opencv.js), Apache 2.0 (`vendor/LICENSE-opencv.txt`), unmodified.

## How it was built

Built with Claude Code. The first version was built in a single session without an agent team. The offline, history, threshold, export and timing features were then reviewed in design by three expert subagents (OpenCV, WebAssembly, IndexedDB) and built by the main session. Their role files, notes and a testing skill are in `.claude/`.
