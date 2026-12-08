---
name: verify-app
description: Check Coin Counter before committing or deploying.
---
1. `python -m http.server 8765` in the project folder.
2. Open /tests/selftest.html: every line must say PASS.
3. Count a photo, change the threshold, save, reload, reopen it, export.
4. Stop the server and reload: the app must still open and count.
5. `python scripts/strip_metadata.py --check` before committing photos.
6. Check the browser console for errors.
