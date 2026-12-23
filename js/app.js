import { saveProject, loadProject } from "./storage.js";
import { renderTimeline } from "./exporter.js";

const $ = id => document.getElementById(id);
const state = {
  id: "default-project", name: "Untitled project", clips: [], assets: [], audio: [],
  overlays: [], selectedId: null, ratio: "9:16", zoom: 100, playhead: 0, previewUrl: null,
  dirty: false
};
const previewVideo = $("previewVideo");
const previewImage = $("previewImage");
let toastTimer;
let audioPreview = null;

function toast(message) {
  const el = $("toast");
  el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}
function uid() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`; }
function fmt(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  return `${String(Math.floor(value / 60)).padStart(2,"0")}:${String(Math.floor(value % 60)).padStart(2,"0")}.${Math.floor(value % 1 * 10)}`;
}
function duration(clip) { return Math.max(0, clip.end - clip.start) / Number(clip.speed || 1); }
function totalDuration() { return state.clips.reduce((sum, clip) => sum + duration(clip), 0); }
function selectedClip() { return state.clips.find(clip => clip.id === state.selectedId); }
function markDirty() { state.dirty = true; $("saveState").textContent = "UNSAVED CHANGES"; }
async function persist() {
  const data = {
    id: state.id, name: state.name, ratio: state.ratio,
    clips: state.clips.map(({url, ...clip}) => clip),
    assets: state.assets.map(({url, ...asset}) => asset),
    audio: state.audio.map(({url, ...track}) => track),
    overlays: state.overlays, updatedAt: new Date().toISOString()
  };
  try { await saveProject(data); state.dirty = false; $("saveState").textContent = "SAVED LOCALLY"; }
  catch { $("saveState").textContent = "SAVE UNAVAILABLE"; }
}
function setTab(name) {
  document.querySelectorAll(".tab").forEach(tab => tab.classList.toggle("active", tab.dataset.tab === name));
  document.querySelectorAll(".tab-panel").forEach(panel => panel.classList.toggle("active", panel.id === `panel-${name}`));
}
document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => setTab(tab.dataset.tab)));

function renderAssets() {
  const list = $("assetList");
  if (!state.assets.length) { list.innerHTML = '<div class="empty-assets">Your imported assets will appear here.</div>'; return; }
  list.innerHTML = "";
  state.assets.forEach(asset => {
    const item = document.createElement("div"); item.className = "asset-item";
    item.innerHTML = `<div class="asset-thumb">${asset.kind === "video" ? "▶" : "▧"}</div><div class="asset-meta"><b></b><small>${asset.kind.toUpperCase()} · ${asset.duration ? fmt(asset.duration) : "IMAGE"}</small></div><button class="mini-btn">＋ Add</button>`;
    item.querySelector("b").textContent = asset.name;
    item.querySelector("button").addEventListener("click", () => addClip(asset));
    list.append(item);
  });
}
function renderAudio() {
  const list = $("audioList");
  if (!state.audio.length) { list.innerHTML = '<div class="empty-assets">No audio tracks added.</div>'; return; }
  list.innerHTML = "";
  state.audio.forEach(track => {
    const item = document.createElement("div"); item.className = "asset-item";
    item.innerHTML = `<div class="asset-thumb">♫</div><div class="asset-meta"><b></b><small>AUDIO TRACK</small></div><button class="mini-btn">Play</button><button class="mini-btn">＋</button>`;
    item.querySelector("b").textContent = track.name;
    item.querySelectorAll("button")[0].addEventListener("click", () => {
      if (audioPreview) { audioPreview.pause(); audioPreview = null; }
      audioPreview = new Audio(track.url); audioPreview.play().catch(() => toast("Audio preview could not start."));
    });
    item.querySelectorAll("button")[1].addEventListener("click", () => {
      track.added = true; renderTimeline(); toast("Audio added to the timeline. Export mixing is planned for a later release.");
    });
    list.append(item);
  });
}
function renderTextList() {
  const list = $("textList");
  if (!state.overlays.length) { list.innerHTML = '<div class="empty-assets">No text overlays yet.</div>'; return; }
  list.innerHTML = "";
  state.overlays.forEach(overlay => {
    const item = document.createElement("div"); item.className = "asset-item";
    item.innerHTML = `<div class="asset-thumb">T</div><div class="asset-meta"><b></b><small>${overlay.style.toUpperCase()}</small></div><button class="mini-btn">×</button>`;
    item.querySelector("b").textContent = overlay.text;
    item.querySelector("button").addEventListener("click", () => {
      state.overlays = state.overlays.filter(value => value.id !== overlay.id);
      markDirty(); renderTextList(); updatePreviewOverlay();
    });
    list.append(item);
  });
}
function renderTimeline() {
  const videoTrack = $("videoTrack"), audioTrack = $("audioTrack"), textTrack = $("textTrack");
  videoTrack.innerHTML = ""; audioTrack.innerHTML = ""; textTrack.innerHTML = "";
  if (!state.clips.length) videoTrack.innerHTML = '<span class="track-empty">Import clips to build your sequence</span>';
  let cursor = 0;
  state.clips.forEach((clip, index) => {
    const block = document.createElement("button");
    block.className = `clip-block ${clip.id === state.selectedId ? "selected" : ""}`;
    block.style.width = `${Math.max(66, duration(clip) * 17 * state.zoom / 100)}px`;
    block.textContent = `${index + 1}. ${clip.name}`;
    block.title = `${clip.name} · ${duration(clip).toFixed(1)}s`;
    block.addEventListener("click", () => { state.selectedId = clip.id; state.playhead = cursor; renderTimeline(); updateInspector(); showClip(clip); });
    videoTrack.append(block); cursor += duration(clip);
  });
  const tracks = state.audio.filter(track => track.added);
  if (!tracks.length) audioTrack.innerHTML = '<span class="track-empty">Add music or sound</span>';
  tracks.forEach(track => { const block = document.createElement("div"); block.className = "clip-block audio"; block.style.width = `${Math.max(90, totalDuration() * 17 * state.zoom / 100)}px`; block.textContent = `♫ ${track.name}`; audioTrack.append(block); });
  if (!state.overlays.length) textTrack.innerHTML = '<span class="track-empty">Add titles and captions</span>';
  state.overlays.forEach(item => { const block = document.createElement("div"); block.className = "clip-block text"; block.style.width = `${Math.max(90, totalDuration() * 17 * state.zoom / 100)}px`; block.textContent = `T ${item.text}`; textTrack.append(block); });
  $("clipCount").textContent = `${state.clips.length} clip${state.clips.length === 1 ? "" : "s"}`;
  $("totalTime").textContent = fmt(totalDuration());
  $("playhead").style.left = `${66 + state.playhead * 17 * state.zoom / 100}px`;
}
function updateInspector() {
  const clip = selectedClip();
  $("noSelection").classList.toggle("hidden", !!clip);
  $("clipControls").classList.toggle("hidden", !clip);
  if (!clip) return;
  $("selectedName").textContent = clip.name;
  $("trimStart").max = Math.max(0, clip.end - 0.2); $("trimStart").value = clip.start;
  $("trimEnd").min = Math.min(clip.duration, clip.start + 0.2); $("trimEnd").max = clip.duration; $("trimEnd").value = clip.end;
  $("startValue").textContent = `${clip.start.toFixed(1)}s`; $("endValue").textContent = `${clip.end.toFixed(1)}s`;
  $("speedSelect").value = String(clip.speed || 1);
  $("transitionSelect").value = clip.transition || "none";
  $("clipVolume").value = clip.volume ?? 1; $("volumeValue").textContent = `${Math.round((clip.volume ?? 1) * 100)}%`;
}
function updatePreviewOverlay() {
  const overlay = state.overlays.at(-1);
  const box = $("textOverlay"); box.innerHTML = "";
  if (!overlay) return;
  const span = document.createElement("span"); span.className = overlay.style; span.textContent = overlay.text; box.append(span);
}
function showClip(clip) {
  if (!clip) return;
  if (clip.kind === "image") {
    previewVideo.pause(); previewVideo.classList.remove("visible");
    previewImage.src = clip.url; previewImage.classList.add("visible");
  } else {
    previewImage.classList.remove("visible");
    if (previewVideo.src !== clip.url) previewVideo.src = clip.url;
    previewVideo.classList.add("visible"); previewVideo.currentTime = Math.min(clip.start, clip.end);
  }
  $("emptyPreview").classList.add("hidden");
  updatePreviewOverlay(); updateInspector();
}
function addClip(asset) {
  const clip = { id: uid(), assetId: asset.id, name: asset.name, kind: asset.kind, url: asset.url,
    duration: asset.duration || 5, start: 0, end: asset.duration || 5, speed: 1, volume: 1, transition: "none" };
  state.clips.push(clip); state.selectedId = clip.id; markDirty(); renderTimeline(); updateInspector(); showClip(clip); setTab("edit");
  toast("Clip added to timeline.");
}
async function importMedia(files, kind) {
  for (const file of files) {
    const url = URL.createObjectURL(file);
    if (kind === "audio") { state.audio.push({ id: uid(), name: file.name, url, file, added: false }); continue; }
    const isVideo = file.type.startsWith("video/");
    const asset = { id: uid(), name: file.name, kind: isVideo ? "video" : "image", url, file, duration: isVideo ? 0 : 5 };
    if (isVideo) {
      const probe = document.createElement("video"); probe.preload = "metadata"; probe.src = url;
      await new Promise(resolve => { probe.onloadedmetadata = () => { asset.duration = Number.isFinite(probe.duration) ? probe.duration : 5; resolve(); }; probe.onerror = resolve; });
    }
    state.assets.push(asset);
  }
  if (kind === "audio") renderAudio(); else renderAssets();
  markDirty(); toast(`${files.length} file${files.length === 1 ? "" : "s"} imported.`);
}
$("mediaInput").addEventListener("change", e => importMedia([...e.target.files], "media"));
$("audioInput").addEventListener("change", e => importMedia([...e.target.files], "audio"));
$("emptyImportBtn").addEventListener("click", () => $("mediaInput").click());
$("dropzone").addEventListener("dragover", e => { e.preventDefault(); $("dropzone").classList.add("dragging"); });
$("dropzone").addEventListener("dragleave", () => $("dropzone").classList.remove("dragging"));
$("dropzone").addEventListener("drop", e => { e.preventDefault(); $("dropzone").classList.remove("dragging"); importMedia([...e.dataTransfer.files].filter(f => f.type.startsWith("video/") || f.type.startsWith("image/")), "media"); });

$("trimStart").addEventListener("input", e => {
  const clip = selectedClip(); if (!clip) return;
  clip.start = Math.min(Number(e.target.value), clip.end - 0.2);
  $("startValue").textContent = `${clip.start.toFixed(1)}s`; markDirty(); renderTimeline();
});
$("trimEnd").addEventListener("input", e => {
  const clip = selectedClip(); if (!clip) return;
  clip.end = Math.max(Number(e.target.value), clip.start + 0.2);
  $("endValue").textContent = `${clip.end.toFixed(1)}s`; markDirty(); renderTimeline();
});
$("speedSelect").addEventListener("change", e => { const clip = selectedClip(); if (clip) { clip.speed = Number(e.target.value); markDirty(); renderTimeline(); } });
$("transitionSelect").addEventListener("change", e => { const clip = selectedClip(); if (clip) { clip.transition = e.target.value; markDirty(); } });
$("clipVolume").addEventListener("input", e => { const clip = selectedClip(); if (clip) { clip.volume = Number(e.target.value); $("volumeValue").textContent = `${Math.round(clip.volume * 100)}%`; markDirty(); } });

$("splitBtn").addEventListener("click", () => {
  const clip = selectedClip(); if (!clip) return toast("Select a clip first.");
  const midpoint = clip.start + (clip.end - clip.start) / 2;
  if (midpoint - clip.start < 0.2 || clip.end - midpoint < 0.2) return toast("Clip is too short to split.");
  const second = { ...clip, id: uid(), name: `${clip.name} (split)`, start: midpoint };
  clip.end = midpoint; state.clips.splice(state.clips.indexOf(clip) + 1, 0, second);
  state.selectedId = second.id; markDirty(); renderTimeline(); updateInspector(); showClip(second); toast("Clip split into two parts.");
});
$("duplicateBtn").addEventListener("click", () => {
  const clip = selectedClip(); if (!clip) return toast("Select a clip first.");
  const copy = { ...clip, id: uid(), name: `${clip.name} copy` };
  state.clips.splice(state.clips.indexOf(clip) + 1, 0, copy); state.selectedId = copy.id;
  markDirty(); renderTimeline(); updateInspector(); showClip(copy); toast("Clip duplicated.");
});
$("deleteBtn").addEventListener("click", () => {
  if (!state.selectedId) return toast("Select a clip first.");
  state.clips = state.clips.filter(clip => clip.id !== state.selectedId); state.selectedId = state.clips[0]?.id || null;
  markDirty(); renderTimeline(); updateInspector();
  if (selectedClip()) showClip(selectedClip()); else { previewVideo.pause(); previewVideo.classList.remove("visible"); previewImage.classList.remove("visible"); $("emptyPreview").classList.remove("hidden"); $("textOverlay").innerHTML = ""; }
  toast("Clip removed.");
});
$("addTextBtn").addEventListener("click", () => {
  const text = $("textInput").value.trim(); if (!text) return toast("Enter some text first.");
  state.overlays.push({ id: uid(), text, style: $("textStyle").value, enabled: true });
  $("textInput").value = ""; markDirty(); renderTextList(); updatePreviewOverlay(); renderTimeline(); toast("Text overlay added.");
});
document.querySelectorAll(".ratio").forEach(button => button.addEventListener("click", () => {
  state.ratio = button.dataset.ratio;
  document.querySelectorAll(".ratio").forEach(el => el.classList.toggle("active", el === button));
  $("ratioLabel").textContent = state.ratio;
  $("previewWrap").classList.toggle("ratio-vertical", state.ratio === "9:16");
  $("previewWrap").classList.toggle("ratio-square", state.ratio === "1:1");
  markDirty();
}));
$("zoomIn").addEventListener("click", () => { state.zoom = Math.min(250, state.zoom + 25); $("zoomLabel").textContent = `${state.zoom}%`; renderTimeline(); });
$("zoomOut").addEventListener("click", () => { state.zoom = Math.max(50, state.zoom - 25); $("zoomLabel").textContent = `${state.zoom}%`; renderTimeline(); });

$("playBtn").addEventListener("click", async () => {
  const clip = selectedClip(); if (!clip) return toast("Import and select a clip first.");
  if (clip.kind === "image") return toast("Image clips are still images in this preview.");
  if (previewVideo.paused) { previewVideo.currentTime = Math.max(clip.start, previewVideo.currentTime || clip.start); previewVideo.playbackRate = clip.speed; previewVideo.muted = false; previewVideo.volume = clip.volume; previewVideo.play().catch(() => toast("Playback could not start.")); $("playBtn").textContent = "Ⅱ"; }
  else { previewVideo.pause(); $("playBtn").textContent = "▶"; }
});
previewVideo.addEventListener("timeupdate", () => {
  const clip = selectedClip(); if (!clip) return;
  $("currentTime").textContent = fmt(previewVideo.currentTime - clip.start);
  if (previewVideo.currentTime >= clip.end) { previewVideo.pause(); $("playBtn").textContent = "▶"; }
});
$("backBtn").addEventListener("click", () => stepClip(-1));
$("forwardBtn").addEventListener("click", () => stepClip(1));
function stepClip(direction) {
  const index = state.clips.findIndex(clip => clip.id === state.selectedId);
  const next = state.clips[Math.max(0, Math.min(state.clips.length - 1, index + direction))];
  if (next) { state.selectedId = next.id; showClip(next); renderTimeline(); }
}
$("renameBtn").addEventListener("click", () => {
  const name = prompt("Project name", state.name);
  if (name?.trim()) { state.name = name.trim(); $("projectTitle").textContent = state.name; markDirty(); }
});
$("newProjectBtn").addEventListener("click", async () => {
  if (state.dirty && !confirm("Start a new project? Save your current project first if you need it.")) return;
  state.clips = []; state.assets = []; state.audio = []; state.overlays = []; state.selectedId = null; state.name = "Untitled project"; state.ratio = "9:16";
  $("projectTitle").textContent = state.name; $("emptyPreview").classList.remove("hidden");
  previewVideo.pause(); previewVideo.classList.remove("visible"); previewImage.classList.remove("visible");
  renderAssets(); renderAudio(); renderTextList(); renderTimeline(); updateInspector(); markDirty(); toast("New project created.");
});

$("exportBtn").addEventListener("click", () => $("exportModal").classList.remove("hidden"));
$("closeExport").addEventListener("click", () => $("exportModal").classList.add("hidden"));
$("exportModal").addEventListener("click", e => { if (e.target === $("exportModal")) $("exportModal").classList.add("hidden"); });
$("startExport").addEventListener("click", async () => {
  const button = $("startExport"), progress = $("exportProgressWrap"), bar = $("exportProgress"), status = $("exportStatus");
  button.disabled = true; button.textContent = "Rendering…"; progress.classList.remove("hidden"); bar.style.width = "0%";
  try {
    const blob = await renderTimeline({ clips: state.clips, overlays: state.overlays, ratio: state.ratio, quality: $("exportQuality").value,
      onProgress: value => { bar.style.width = `${value}%`; status.textContent = `Rendering… ${value}%`; } });
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = `${state.name.replace(/[^a-z0-9-_]/gi, "-") || "video-cut"}.webm`;
    document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    status.textContent = "Export complete."; toast("Video exported as WebM.");
  } catch (error) { status.textContent = error.message; toast(error.message); }
  finally { button.disabled = false; button.textContent = "Start export ↗"; }
});

window.addEventListener("beforeunload", event => { if (state.dirty) { event.preventDefault(); event.returnValue = ""; } });
$("projectTitle").textContent = state.name;
renderAssets(); renderAudio(); renderTextList(); renderTimeline(); updateInspector();
loadProject(state.id).then(project => {
  if (!project) return;
  state.name = project.name || state.name;
  state.ratio = project.ratio || state.ratio;
  state.overlays = project.overlays || [];
  state.assets = (project.assets || []).filter(asset => asset.file).map(asset => ({ ...asset, url: URL.createObjectURL(asset.file) }));
  state.audio = (project.audio || []).filter(track => track.file).map(track => ({ ...track, url: URL.createObjectURL(track.file) }));
  const assetUrls = new Map([...state.assets, ...state.audio].map(asset => [asset.id, asset.url]));
  state.clips = (project.clips || []).map(clip => ({ ...clip, url: assetUrls.get(clip.assetId) })).filter(clip => clip.url);
  state.selectedId = state.clips[0]?.id || null;
  $("projectTitle").textContent = state.name; $("ratioLabel").textContent = state.ratio;
  document.querySelectorAll(".ratio").forEach(el => el.classList.toggle("active", el.dataset.ratio === state.ratio));
  $("previewWrap").classList.toggle("ratio-vertical", state.ratio === "9:16");
  $("previewWrap").classList.toggle("ratio-square", state.ratio === "1:1");
  renderAssets(); renderAudio(); renderTextList(); renderTimeline(); updateInspector();
  if (selectedClip()) showClip(selectedClip());
  state.dirty = false;
  $("saveState").textContent = "PROJECT RESTORED";
}).catch(() => {});
setInterval(() => { if (state.dirty) persist(); }, 12000);
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
