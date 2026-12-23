const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function seek(video, time) {
  return new Promise((resolve, reject) => {
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error("Could not seek source video.")); };
    const cleanup = () => {
      video.removeEventListener("seeked", done);
      video.removeEventListener("error", fail);
    };
    video.addEventListener("seeked", done, { once: true });
    video.addEventListener("error", fail, { once: true });
    video.currentTime = Math.max(0, time);
    if (Math.abs(video.currentTime - time) < 0.03) { cleanup(); resolve(); }
  });
}

function drawCover(ctx, source, width, height, isImage) {
  const sw = isImage ? source.naturalWidth : source.videoWidth;
  const sh = isImage ? source.naturalHeight : source.videoHeight;
  if (!sw || !sh) return;
  const scale = Math.min(width / sw, height / sh);
  const dw = sw * scale, dh = sh * scale;
  ctx.fillStyle = "#050914";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, (width - dw) / 2, (height - dh) / 2, dw, dh);
}

export async function renderTimeline({ clips, overlays, ratio, quality, onProgress }) {
  if (!clips.length) throw new Error("Add at least one video or image clip before exporting.");
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error("This browser does not support canvas video recording. Try current Chrome or Edge.");
  }
  const dimensions = ratio === "16:9" ? [16, 9] : ratio === "1:1" ? [1, 1] : [9, 16];
  const base = Number(quality);
  const width = dimensions[0] >= dimensions[1] ? base : Math.round(base * dimensions[0] / dimensions[1]);
  const height = dimensions[1] >= dimensions[0] ? base : Math.round(base * dimensions[1] / dimensions[0]);
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  const stream = canvas.captureStream(30);
  const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
  if (!mime) throw new Error("WebM recording is unavailable in this browser.");
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: base === 1080 ? 6000000 : 3500000 });
  const chunks = [];
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  const stopped = new Promise((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error("The browser stopped the export unexpectedly."));
  });
  const total = clips.reduce((sum, clip) => sum + clipLength(clip), 0);
  let elapsed = 0;
  recorder.start(250);

  try {
    for (const clip of clips) {
      const length = clipLength(clip);
      const overlay = overlays.find(item => item.enabled !== false);
      if (clip.kind === "image") {
        const image = new Image();
        image.src = clip.url;
        await image.decode();
        const frameMs = 1000 / 30;
        for (let t = 0; t < length; t += frameMs / 1000) {
          drawCover(ctx, image, width, height, true);
          drawOverlays(ctx, overlay, width, height);
          await wait(frameMs);
          onProgress?.(Math.min(99, Math.round((elapsed + t) / total * 100)));
        }
      } else {
        const video = document.createElement("video");
        video.src = clip.url;
        video.muted = true;
        video.playsInline = true;
        video.preload = "auto";
        await new Promise((resolve, reject) => {
          video.onloadedmetadata = resolve;
          video.onerror = () => reject(new Error(`Could not load ${clip.name} for export.`));
        });
        await seek(video, clip.start);
        video.playbackRate = Number(clip.speed || 1);
        const started = performance.now();
        await video.play();
        while (video.currentTime < clip.end && !video.ended) {
          drawCover(ctx, video, width, height, false);
          drawOverlays(ctx, overlay, width, height);
          onProgress?.(Math.min(99, Math.round((elapsed + (performance.now() - started) / 1000 * Number(clip.speed || 1)) / total * 100)));
          await wait(33);
        }
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      elapsed += length;
    }
    ctx.fillStyle = "#050914";
    ctx.fillRect(0, 0, width, height);
    await wait(100);
    recorder.stop();
    await stopped;
  } catch (error) {
    if (recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach(track => track.stop());
    throw error;
  }
  stream.getTracks().forEach(track => track.stop());
  onProgress?.(100);
  return new Blob(chunks, { type: mime });
}

function clipLength(clip) {
  return clip.kind === "image" ? Math.max(0.5, clip.end - clip.start) : Math.max(0.1, (clip.end - clip.start) / Number(clip.speed || 1));
}

function drawOverlays(ctx, overlay, width, height) {
  if (!overlay?.text) return;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#000000";
  ctx.shadowBlur = 14;
  const size = overlay.style === "bold" ? Math.round(height * 0.065) : Math.round(height * 0.04);
  ctx.font = `${overlay.style === "bold" ? "900" : "600"} ${size}px Arial, sans-serif`;
  ctx.fillText(overlay.text.slice(0, 80), width / 2, height * 0.5, width * 0.86);
  ctx.restore();
}
