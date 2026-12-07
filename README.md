# Web Camera Tester

[![CI](https://github.com/shunichi19990314-oss/web-camera-tester/actions/workflows/ci.yml/badge.svg)](https://github.com/shunichi19990314-oss/web-camera-tester/actions/workflows/ci.yml)

Test your webcam and microphone right in the browser — no install, no upload, no account.

**Live demo:** https://shunichi19990314-oss.github.io/web-camera-tester/

## What it measures

- **Actual resolution** — the real size your camera delivers (not just what you requested), with a label like “1080p Full HD” or “4K UHD”
- **Live frame rate** — FPS measured from real frame timestamps, plus frame-interval jitter
- **Microphone level** — live dBFS meter with a plain-language verdict (Silent / Quiet / Good / Loud / Clipping risk)
- **Snapshot** — save a PNG frame from your camera
- **Report** — export a JSON report or a CSV test log

## Why this exists

Before a video call, a stream, or a recording you want to know: is my camera really giving me 1080p? Is my mic too quiet? Existing online camera testers are closed websites that show a preview and little else. This tool is open source, measures real numbers, and works offline once loaded.

## Usage

1. Open the [live demo](https://shunichi19990314-oss.github.io/web-camera-tester/) (or open `index.html` from a local server).
2. Pick a camera, a microphone, and a requested resolution.
3. Press **Start test** and allow camera/microphone access.
4. Check the actual resolution, FPS, jitter, and mic level. Take a snapshot or export a report.

No camera handy? Tick **Simulator** — an animated test pattern stands in for the camera, with a simulated mic level, so every feature works without hardware.

## Privacy

Camera and microphone streams never leave this page. Nothing is recorded or uploaded; snapshots and reports are downloaded to your device only. Works best in Chrome / Edge / Firefox over `https://` or `localhost` (browsers require a secure context for camera access).

## Development

Zero dependencies — plain HTML, CSS, and ES modules.

```sh
npm test   # node --test tests/*.test.js
```

The pure logic in `camera.js` (resolution parsing, FPS/jitter math, dB conversion, CSV export) is covered by 14 unit tests. `app.js` is the browser-only UI layer.

## License

MIT — see [LICENSE](LICENSE).
