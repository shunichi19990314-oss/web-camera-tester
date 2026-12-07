import test from "node:test";
import assert from "node:assert/strict";
import {
  clamp,
  parseResolution,
  formatResolution,
  resolutionLabel,
  fpsFromTimestamps,
  average,
  frameJitter,
  rmsToDb,
  dbToLevel,
  micStatus,
  deviceKindLabel,
  snapshotFilename,
  csvEscape,
  rowsToCsv,
  summarizeStats,
} from "../camera.js";

test("clamp keeps values inside range and handles non-finite input", () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(99, 0, 10), 10);
  assert.equal(clamp(Number.NaN, 2, 10), 2);
  assert.equal(clamp(Infinity, 0, 10), 0);
});

test("parseResolution accepts x, × and spaces, rejects junk", () => {
  assert.deepEqual(parseResolution("1920x1080"), { width: 1920, height: 1080 });
  assert.deepEqual(parseResolution("1280×720"), { width: 1280, height: 720 });
  assert.deepEqual(parseResolution(" 640 x 480 "), { width: 640, height: 480 });
  assert.equal(parseResolution("1080p"), null);
  assert.equal(parseResolution("abc"), null);
  assert.equal(parseResolution(""), null);
  assert.equal(parseResolution(1080), null);
});

test("formatResolution renders with ×", () => {
  assert.equal(formatResolution({ width: 1920, height: 1080 }), "1920×1080");
});

test("resolutionLabel classifies common sizes", () => {
  assert.equal(resolutionLabel(3840, 2160), "4K UHD");
  assert.equal(resolutionLabel(2560, 1440), "1440p QHD");
  assert.equal(resolutionLabel(1920, 1080), "1080p Full HD");
  assert.equal(resolutionLabel(1280, 720), "720p HD");
  assert.equal(resolutionLabel(640, 480), "480p SD");
  assert.equal(resolutionLabel(320, 240), "Low resolution");
  assert.equal(resolutionLabel(0, 0), "Unknown");
});

test("fpsFromTimestamps measures 60 fps from 16.67 ms spacing", () => {
  const ts = [0, 16.67, 33.33, 50, 66.67];
  const fps = fpsFromTimestamps(ts);
  assert.ok(Math.abs(fps - 60) < 0.5, `expected ~60, got ${fps}`);
  assert.equal(fpsFromTimestamps([100]), 0);
  assert.equal(fpsFromTimestamps([]), 0);
  assert.equal(fpsFromTimestamps([100, 100]), 0);
});

test("average and summarizeStats", () => {
  assert.equal(average([10, 20, 30]), 20);
  assert.equal(average([]), 0);
  assert.deepEqual(summarizeStats([30, 10, 20]), { count: 3, min: 10, max: 30, avg: 20 });
  assert.deepEqual(summarizeStats([]), { count: 0, min: 0, max: 0, avg: 0 });
});

test("frameJitter is 0 for perfectly regular intervals", () => {
  assert.equal(frameJitter([16.7, 16.7, 16.7]), 0);
  const j = frameJitter([16, 17, 33, 16]);
  assert.ok(j > 0, `expected positive jitter, got ${j}`);
  assert.equal(frameJitter([16]), 0);
});

test("rmsToDb converts amplitude to dBFS with a -100 floor", () => {
  assert.equal(rmsToDb(1), 0);
  assert.ok(Math.abs(rmsToDb(0.5) - -6.02) < 0.01, `got ${rmsToDb(0.5)}`);
  assert.equal(rmsToDb(0), -100);
  assert.equal(rmsToDb(-1), -100);
  assert.equal(rmsToDb(Number.NaN), -100);
});

test("dbToLevel maps -60..0 dB to 0..1", () => {
  assert.equal(dbToLevel(-60), 0);
  assert.equal(dbToLevel(0), 1);
  assert.equal(dbToLevel(-30), 0.5);
  assert.equal(dbToLevel(-100), 0);
  assert.equal(dbToLevel(5), 1);
});

test("micStatus classifies levels", () => {
  assert.equal(micStatus(-80), "Silent");
  assert.equal(micStatus(-50), "Quiet");
  assert.equal(micStatus(-20), "Good");
  assert.equal(micStatus(-6), "Loud");
  assert.equal(micStatus(-1), "Clipping risk");
  assert.equal(micStatus(Number.NaN), "No signal");
});

test("deviceKindLabel names device kinds", () => {
  assert.equal(deviceKindLabel("videoinput"), "Camera");
  assert.equal(deviceKindLabel("audioinput"), "Microphone");
  assert.equal(deviceKindLabel("audiooutput"), "Speaker");
  assert.equal(deviceKindLabel("other"), "Unknown device");
});

test("snapshotFilename has the expected shape", () => {
  const name = snapshotFilename(new Date(2026, 11, 8, 7, 45, 0));
  assert.equal(name, "camera-test-2026-12-08-0745.png");
});

test("csvEscape quotes cells containing commas or quotes", () => {
  assert.equal(csvEscape("plain"), "plain");
  assert.equal(csvEscape("a,b"), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
});

test("rowsToCsv writes a header and one line per row", () => {
  const csv = rowsToCsv([
    { time: "07:45:00", fps: 30, db: -20 },
    { time: "07:45:01", fps: 29, db: -18 },
  ]);
  assert.equal(csv, "time,fps,db\n07:45:00,30,-20\n07:45:01,29,-18\n");
  assert.equal(rowsToCsv([]), "");
});
