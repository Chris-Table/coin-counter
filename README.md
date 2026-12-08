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

Other files: `js/app.js` (page controls), `js/evaluate.js` (test-set scoring), `js/history.js` (saved counts in IndexedDB).

## Run locally

```
python -m http.server 8000
```

Then open http://localhost:8000. No build step; the folder deploys to Netlify as is.

Code check: open http://localhost:8000/tests/selftest.html and every line should say PASS.

## Privacy and security

- Photos are processed in the page and never uploaded. Saved counts stay in the browser (IndexedDB).
- `netlify.toml` sets a Content-Security-Policy that blocks the page from sending data to other sites. It has to allow `'unsafe-eval'` because OpenCV.js needs it.
- OpenCV.js is loaded from docs.opencv.org, so that server sees a visitor's IP address (not their photos).
- `scripts/strip_metadata.py` removes location and camera data from test photos before they are published.

## Limits

US penny, nickel, dime and quarter only. Needs coins lying flat in one layer (stacks cannot be counted), a plain background and a top-down photo. Assumes the largest silver coin is a quarter unless changed.

## Credits

[OpenCV.js 4.10.0](https://docs.opencv.org/4.10.0/opencv.js), Apache 2.0. Built with help from Claude Code.
