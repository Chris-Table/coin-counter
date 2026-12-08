# OpenCV.js notes (CAI 2840 masterclass slides 6-7, course labs)
- Wait for both the image and the runtime before processing.
- Delete every Mat and MatVector, also when an error is thrown. MatVector.get() returns a new Mat.
- Functions available depend on the build.
- Pipeline here: difference from background -> threshold -> morphology -> contours -> HSV color -> size.
- Thresholds are tried automatically (SENSITIVITIES); a manual value is an optional override.
