# Adding the test photos

1. Take at least 20 photos of US coins. Straight above, plain background, no faces or personal items in frame.
2. Name them `01.jpg`, `02.jpg`, ... and put them in this folder. JPG or PNG (iPhone: set Camera to "Most Compatible", not HEIC).
3. **Before every commit**, remove the hidden GPS location and phone data (this repo is public):
   `python scripts/strip_metadata.py`
   Add photos with `git`, not GitHub's web upload, so this step is not skipped.
4. List each one in `labels.json` with the true counts, counted by hand:

```json
[
  { "file": "01.jpg", "penny": 2, "nickel": 1, "dime": 0, "quarter": 3, "note": "" }
]
```

Vary them: different backgrounds, lighting, coin mixes. Include a few hard ones (touching coins, shadow, patterned cloth, angled shot, no quarter) so there are real failures to explain. For the two worst, write the reason in `note`.
