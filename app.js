// web-camera-tester — app logic (browser only).
// Pure helpers live in camera.js and are unit-tested with node --test.
import {
  clamp,
  parseResolution,
  formatResolution,
  resolutionLabel,
  fpsFromTimestamps,
  frameJitter,
  rmsToDb,
  dbToLevel,
  micStatus,
  deviceKindLabel,
  snapshotFilename,
  rowsToCsv,
  summarizeStats,
} from "./camera.js";

const $ = (id) => document.getElementById(id);
const els = {
  cameraSelect: $("camera-select"),
  micSelect: $("mic-select"),
  resolutionSelect: $("resolution-select"),
  startBtn: $("start-btn"),
  stopBtn: $("stop-btn"),
  snapshotBtn: $("snapshot-btn"),
  simulatorToggle: $("simulator-toggle"),
  video: $("preview"),
  simCanvas: $("sim-canvas"),
  status: $("status"),
  resValue: $("res-value"),
  resLabel: $("res-label"),
  fpsValue: $("fps-value"),
  jitterValue: $("jitter-value"),
  micLevel: $("mic-level"),
  micDb: $("mic-db"),
  micStatus: $("mic-status"),
  logBody: $("log-body"),
  exportJsonBtn: $("export-json-btn"),
  exportCsvBtn: $("export-csv-btn"),
  clearLogBtn: $("clear-log-btn"),
  logCount: $("log-count"),
};

let stream = null;
let audioCtx = null;
let analyser = null;
let rafId = 0;
let frameTimestamps = [];
let lastFpsSampleAt = 0;
let logRows = [];
let simTimer = 0;
let simFrame = 0;
let micSimTimer = 0;

function setStatus(text, ok = true) {
  els.status.textContent = text;
  els.status.classList.toggle("bad", !ok);
}

function download(filename, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function addLog(event, detail) {
  const row = {
    time: new Date().toLocaleTimeString(),
    event,
    detail: detail ?? "",
  };
  logRows.push(row);
  const tr = document.createElement("tr");
  for (const key of ["time", "event", "detail"]) {
    const td = document.createElement("td");
    td.textContent = row[key];
    tr.appendChild(td);
  }
  els.logBody.appendChild(tr);
  els.logCount.textContent = String(logRows.length);
}

async function refreshDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) {
    setStatus("This browser does not support media device enumeration.", false);
    return;
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  const fill = (select, kind) => {
    const prev = select.value;
    select.innerHTML = "";
    const list = devices.filter((d) => d.kind === kind);
    if (list.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = `No ${deviceKindLabel(kind).toLowerCase()} found`;
      select.appendChild(opt);
      return;
    }
    list.forEach((d, i) => {
      const opt = document.createElement("option");
      opt.value = d.deviceId;
      opt.textContent = d.label || `${deviceKindLabel(kind)} ${i + 1}`;
      select.appendChild(opt);
    });
    if (prev) select.value = prev;
  };
  fill(els.cameraSelect, "videoinput");
  fill(els.micSelect, "audioinput");
  addLog("devices", `${devices.filter((d) => d.kind === "videoinput").length} camera(s), ${devices.filter((d) => d.kind === "audioinput").length} mic(s)`);
}

function startFpsMeter() {
  frameTimestamps = [];
  lastFpsSampleAt = performance.now();
  const tick = (now) => {
    frameTimestamps.push(now);
    if (frameTimestamps.length > 240) frameTimestamps.shift();
    if (now - lastFpsSampleAt >= 1000) {
      const fps = fpsFromTimestamps(frameTimestamps);
      const intervals = frameTimestamps.slice(1).map((t, i) => t - frameTimestamps[i]);
      els.fpsValue.textContent = fps.toFixed(1);
      els.jitterValue.textContent = `${frameJitter(intervals).toFixed(1)} ms`;
      lastFpsSampleAt = now;
    }
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

function startMicMeter(streamForAudio) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  audioCtx = new AudioContextClass();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  const source = audioCtx.createMediaStreamSource(streamForAudio);
  source.connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  const poll = () => {
    if (!analyser) return;
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += v * v;
    const rms = Math.sqrt(sum / data.length);
    const db = rmsToDb(rms);
    els.micLevel.style.width = `${(dbToLevel(db) * 100).toFixed(1)}%`;
    els.micDb.textContent = `${db.toFixed(1)} dBFS`;
    els.micStatus.textContent = micStatus(db);
    micSimTimer = setTimeout(poll, 100);
  };
  poll();
}

function drawSimFrame() {
  const canvas = els.simCanvas;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  simFrame += 1;
  // Animated test pattern: moving color bars + bouncing ball + timestamp.
  const barW = w / 8;
  for (let i = 0; i < 8; i++) {
    const hue = (i * 45 + simFrame) % 360;
    ctx.fillStyle = `hsl(${hue} 70% 55%)`;
    ctx.fillRect(i * barW, 0, barW, h * 0.55);
  }
  ctx.fillStyle = "#111";
  ctx.fillRect(0, h * 0.55, w, h * 0.45);
  const x = ((simFrame * 4) % (w * 2) + w) % w;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x, h * 0.78, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText(`SIMULATOR  frame ${simFrame}`, 12, h - 16);
}

function startSimulator() {
  els.video.hidden = true;
  els.simCanvas.hidden = false;
  els.resValue.textContent = "1280×720";
  els.resLabel.textContent = resolutionLabel(1280, 720);
  drawSimFrame();
  simTimer = window.setInterval(drawSimFrame, 1000 / 30);
  startFpsMeter();
  // Simulated mic: gentle sine wobble between -30 and -18 dB.
  const poll = () => {
    const db = -24 + Math.sin(Date.now() / 700) * 6;
    els.micLevel.style.width = `${(dbToLevel(db) * 100).toFixed(1)}%`;
    els.micDb.textContent = `${db.toFixed(1)} dBFS (simulated)`;
    els.micStatus.textContent = micStatus(db);
    micSimTimer = setTimeout(poll, 100);
  };
  poll();
  setStatus("Simulator running — no camera or microphone needed.");
  addLog("start", "simulator mode (1280×720, 30 fps)");
}

async function startTest() {
  stopTest(true);
  if (els.simulatorToggle.checked) {
    startSimulator();
    els.startBtn.disabled = true;
    els.stopBtn.disabled = false;
    els.snapshotBtn.disabled = false;
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus("getUserMedia is not supported in this browser.", false);
    return;
  }
  const res = parseResolution(els.resolutionSelect.value);
  const videoConstraints = { deviceId: els.cameraSelect.value ? { exact: els.cameraSelect.value } : undefined };
  if (res) {
    videoConstraints.width = { ideal: res.width };
    videoConstraints.height = { ideal: res.height };
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: els.micSelect.value ? { deviceId: { exact: els.micSelect.value } } : true,
    });
  } catch (err) {
    setStatus(`Could not start camera/microphone: ${err.name || err.message}. Try the simulator instead.`, false);
    addLog("error", `getUserMedia failed: ${err.name || err.message}`);
    return;
  }
  els.video.srcObject = stream;
  els.video.hidden = false;
  els.simCanvas.hidden = true;
  await els.video.play().catch(() => {});
  const track = stream.getVideoTracks()[0];
  const settings = track?.getSettings() ?? {};
  const actual = { width: settings.width ?? els.video.videoWidth ?? 0, height: settings.height ?? els.video.videoHeight ?? 0 };
  els.resValue.textContent = actual.width ? formatResolution(actual) : "—";
  els.resLabel.textContent = actual.width ? resolutionLabel(actual.width, actual.height) : "Unknown";
  startFpsMeter();
  startMicMeter(stream);
  setStatus(`Testing ${track?.label || "camera"} — ${els.resValue.textContent} (${els.resLabel.textContent}).`);
  addLog("start", `${track?.label || "camera"} @ ${els.resValue.textContent}`);
  await refreshDevices();
  els.startBtn.disabled = true;
  els.stopBtn.disabled = false;
  els.snapshotBtn.disabled = false;
}

function stopTest(silent = false) {
  cancelAnimationFrame(rafId);
  clearInterval(simTimer);
  clearTimeout(micSimTimer);
  if (analyser) {
    analyser.disconnect();
    analyser = null;
  }
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  els.video.srcObject = null;
  els.video.hidden = true;
  els.simCanvas.hidden = true;
  els.startBtn.disabled = false;
  els.stopBtn.disabled = true;
  els.snapshotBtn.disabled = true;
  if (!silent) {
    setStatus("Stopped.");
    addLog("stop", "test stopped");
  }
}

function takeSnapshot() {
  const source = els.simulatorToggle.checked && !els.simCanvas.hidden ? els.simCanvas : els.video;
  if (source.hidden || source.videoWidth === 0 && source.width === 0) {
    setStatus("Start a test before taking a snapshot.", false);
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = source.videoWidth || source.width;
  canvas.height = source.videoHeight || source.height;
  canvas.getContext("2d").drawImage(source, 0, 0);
  canvas.toBlob((blob) => {
    if (!blob) return;
    download(snapshotFilename(new Date()), blob);
    addLog("snapshot", `${canvas.width}×${canvas.height} PNG saved`);
  }, "image/png");
}

function exportJson() {
  const stats = summarizeStats(frameTimestamps.slice(1).map((t, i) => t - frameTimestamps[i]));
  const report = {
    tool: "web-camera-tester",
    exportedAt: new Date().toISOString(),
    resolution: els.resValue.textContent,
    resolutionLabel: els.resLabel.textContent,
    fps: els.fpsValue.textContent,
    frameIntervalMs: stats,
    micDb: els.micDb.textContent,
    micStatus: els.micStatus.textContent,
    log: logRows,
  };
  download("camera-test-report.json", new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
  addLog("export", "JSON report downloaded");
}

function exportCsv() {
  if (logRows.length === 0) {
    setStatus("Nothing to export yet — start a test first.", false);
    return;
  }
  download("camera-test-log.csv", new Blob([rowsToCsv(logRows)], { type: "text/csv" }));
  addLog("export", "CSV log downloaded");
}

els.startBtn.addEventListener("click", startTest);
els.stopBtn.addEventListener("click", () => stopTest());
els.snapshotBtn.addEventListener("click", takeSnapshot);
els.exportJsonBtn.addEventListener("click", exportJson);
els.exportCsvBtn.addEventListener("click", exportCsv);
els.clearLogBtn.addEventListener("click", () => {
  logRows = [];
  els.logBody.innerHTML = "";
  els.logCount.textContent = "0";
});
els.resolutionSelect.addEventListener("change", () => {
  const res = parseResolution(els.resolutionSelect.value);
  if (res) addLog("setting", `requested resolution ${formatResolution(res)}`);
});
if (navigator.mediaDevices?.addEventListener) {
  navigator.mediaDevices.addEventListener("devicechange", refreshDevices);
}
refreshDevices();
setStatus("Ready — pick a camera and microphone, then press Start test.");
