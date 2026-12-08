# WebAssembly notes (masterclass slides 4, 5, 9)
- OpenCV.js is C++ compiled to Wasm plus JavaScript bindings; 4.10.0 ships as one file.
- Benchmark the whole pipeline, not one call. Startup and buffer copies cost time.
- Offline needs HTML, JS and Wasm assets cached by a service worker (Cache API).
- The CSP in netlify.toml starts from default-src 'none' and needs 'unsafe-eval' for OpenCV.js.
