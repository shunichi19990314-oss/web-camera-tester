// web-camera-tester — pure, testable logic for the camera & microphone tester.
// No DOM or browser APIs here, so this module runs under node --test as well.

/** Clamp a number into [min, max]. Non-finite values fall back to min. */
export function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/** Parse "1920x1080" / "1920×1080" / "1920 x 1080" into { width, height }, else null. */
export function parseResolution(text) {
  if (typeof text !== "string") return null;
  const m = text.trim().match(/^(\d{2,5})\s*[x×]\s*(\d{2,5})$/);
  if (!m) return null;
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

/** Format { width, height } as "1920×1080". */
export function formatResolution({ width, height }) {
  return `${width}×${height}`;
}

/** Human label for a video resolution, e.g. "1080p Full HD". */
export function resolutionLabel(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return "Unknown";
  }
  const h = height;
  if (h >= 2160) return "4K UHD";
  if (h >= 1440) return "1440p QHD";
  if (h >= 1080) return "1080p Full HD";
  if (h >= 720) return "720p HD";
  if (h >= 480) return "480p SD";
  if (h >= 360) return "360p";
  return "Low resolution";
}

/** Frames per second from an array of monotonically increasing timestamps (ms). */
export function fpsFromTimestamps(timestamps) {
  if (!Array.isArray(timestamps) || timestamps.length < 2) return 0;
  const span = timestamps[timestamps.length - 1] - timestamps[0];
  if (span <= 0) return 0;
  return ((timestamps.length - 1) / span) * 1000;
}

/** Average of numbers; 0 for an empty array. */
export function average(values) {
  if (!Array.isArray(values) || values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Standard deviation of frame intervals (ms) — a jitter measure. */
export function frameJitter(intervals) {
  if (!Array.isArray(intervals) || intervals.length < 2) return 0;
  const mean = average(intervals);
  const variance = average(intervals.map((v) => (v - mean) ** 2));
  return Math.sqrt(variance);
}

/** Convert a linear RMS amplitude (0..1) to dBFS. Silence floors at -100 dB. */
export function rmsToDb(rms) {
  if (!Number.isFinite(rms) || rms <= 0) return -100;
  return Math.max(-100, 20 * Math.log10(Math.min(1, rms)));
}

/** Map dBFS (-100..0) to a 0..1 meter level. */
export function dbToLevel(db) {
  if (!Number.isFinite(db)) return 0;
  return clamp((db + 60) / 60, 0, 1);
}

/** Microphone status word for a dBFS reading. */
export function micStatus(db) {
  if (!Number.isFinite(db)) return "No signal";
  if (db <= -60) return "Silent";
  if (db <= -40) return "Quiet";
  if (db <= -12) return "Good";
  if (db <= -3) return "Loud";
  return "Clipping risk";
}

/** Friendly label for a MediaDeviceInfo kind. */
export function deviceKindLabel(kind) {
  switch (kind) {
    case "videoinput":
      return "Camera";
    case "audioinput":
      return "Microphone";
    case "audiooutput":
      return "Speaker";
    default:
      return "Unknown device";
  }
}

/** Suggested snapshot filename for a Date, e.g. "camera-test-2026-12-08-0745.png". */
export function snapshotFilename(date) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, "0");
  return `camera-test-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`;
}

/** Escape one CSV cell. */
export function csvEscape(value) {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Convert an array of row objects to CSV text with a header row. */
export function rowsToCsv(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(","));
  }
  return lines.join("\n") + "\n";
}

/** Summarize numeric samples: { count, min, max, avg }. Empty input gives zeros. */
export function summarizeStats(samples) {
  if (!Array.isArray(samples) || samples.length === 0) {
    return { count: 0, min: 0, max: 0, avg: 0 };
  }
  return {
    count: samples.length,
    min: Math.min(...samples),
    max: Math.max(...samples),
    avg: average(samples),
  };
}
