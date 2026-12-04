/* ==========================================================================
   給媽媽 Amy Chung 的 80 歲生日禮物 — 影片轉 MP3：擷取音訊 (Web Studio)
   100% Client-Side Extraction via ffmpeg.wasm (+ Web Audio offline fallback)
   ========================================================================== */

const FFMPEG_WRAPPER = "../transcriber/ffmpeg/index.js";
const FFMPEG_CORE_SOURCES = [
  {
    coreURL: "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.js",
    wasmURL: "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm",
  },
  {
    coreURL: "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.js",
    wasmURL: "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm",
  },
];

const $ = (id) => document.getElementById(id);

// Elements
const countdownBanner = $("countdownBanner");
const countdownText = $("countdownText");
const celebrateBtn = $("celebrateBtn");
const celebrationCanvas = $("celebrationCanvas");

const tabFileBtn = $("tabFileBtn");
const tabLinkBtn = $("tabLinkBtn");
const filePanel = $("filePanel");
const linkPanel = $("linkPanel");

const dropZone = $("dropZone");
const fileInput = $("fileInput");
const pickFileBtn = $("pickFileBtn");

const linkInput = $("linkInput");
const loadLinkBtn = $("loadLinkBtn");
const trySampleLinkBtn = $("trySampleLinkBtn");
const customApiInput = $("customApiInput");
const linkStatus = $("linkStatus");
const platformCard = $("platformCard");

const queueBar = $("queueBar");
const queueCount = $("queueCount");
const queueList = $("queueList");
const clearQueueBtn = $("clearQueueBtn");

const workbench = $("workbench");
const mediaNameEl = $("mediaName");
const mediaSpecsEl = $("mediaSpecs");
const removeCurrentBtn = $("removeCurrentBtn");
const videoPreview = $("videoPreview");

const trimBlock = $("trimBlock");
const trimRangeFill = $("trimRangeFill");
const startSlider = $("startSlider");
const endSlider = $("endSlider");
const startReadout = $("startReadout");
const endReadout = $("endReadout");
const selectedDurEl = $("selectedDur");
const previewTrimBtn = $("previewTrimBtn");
const resetTrimBtn = $("resetTrimBtn");

const formatButtons = Array.from(document.querySelectorAll(".format-option"));
const bitrateField = $("bitrateField");
const bitrateSelect = $("bitrateSelect");
const channelSelect = $("channelSelect");
const fadeInSelect = $("fadeInSelect");
const fadeOutSelect = $("fadeOutSelect");
const outputNameInput = $("outputNameInput");
const outputExtLabel = $("outputExtLabel");

const convertBtn = $("convertBtn");
const cancelBtn = $("cancelBtn");
const progressCard = $("progressCard");
const progressLabel = $("progressLabel");
const progressPct = $("progressPct");
const progressFill = $("progressFill");
const progressDetail = $("progressDetail");
const convertError = $("convertError");

const librarySection = $("librarySection");
const libraryList = $("libraryList");
const libraryCount = $("libraryCount");

// State
let queue = []; // Array<{ id, file, name, source, objectUrl, duration }>
let activeIndex = -1;
let trimStart = 0;
let trimEnd = 0;
let previewingTrim = false;
let selectedFormat = "mp3";
let busy = false;
let cancelRequested = false;
let linkAbortController = null;
let ffmpegInstance = null;
let ffmpegReady = false;
let ffmpegProgressCb = null;
let extractedTracks = [];

// ==========================================================================
// 1. 80th Birthday Countdown & Celebratory Rose-Gold Petal Animation
// ==========================================================================
function initBirthdayCountdown() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dec8 = new Date(now.getFullYear(), 11, 8); // Month 11 = December
  const diffDays = Math.round((dec8 - today) / 86400000);

  if (diffDays === 0) {
    countdownText.textContent =
      "🎉 今天是 12 月 8 日！祝親愛的媽媽 Amy Chung 80 歲生日快樂！福如東海、壽比南山！";
    setTimeout(() => launchCelebration(55), 500);
  } else if (diffDays > 0 && diffDays <= 30) {
    countdownText.textContent =
      `🎂 距離 12 月 8 日媽媽 80 歲生日還有 ${diffDays} 天 · 提前祝親愛的 Amy Chung 平安喜樂、健康常伴！`;
  } else {
    countdownText.textContent =
      "💐 獻給 12 月 8 日八秩華誕的親愛媽媽 Amy Chung · 願動人好音樂天天陪伴您的生活！";
  }
}

let particles = [];
let animFrameId = null;

function launchCelebration(count = 65) {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  const canvas = celebrationCanvas;
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = ["#c92a54", "#e65467", "#eca43a", "#f7c65e", "#f48fb1", "#ffab91", "#ffd54f"];
  const w = window.innerWidth;

  for (let i = 0; i < count; i++) {
    const isPetal = Math.random() > 0.38;
    particles.push({
      x: Math.random() * w,
      y: -20 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 2.4,
      vy: 1.8 + Math.random() * 2.8,
      size: isPetal ? 7 + Math.random() * 6 : 4 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.12,
      sway: Math.random() * Math.PI * 2,
      swaySpeed: 0.03 + Math.random() * 0.04,
      color: colors[Math.floor(Math.random() * colors.length)],
      isPetal,
      alpha: 0.92,
    });
  }

  if (!animFrameId) {
    const tick = () => {
      const cw = window.innerWidth;
      const ch = window.innerHeight;
      ctx.clearRect(0, 0, cw, ch);
      particles = particles.filter((p) => p.y < ch + 30 && p.alpha > 0.02);

      for (const p of particles) {
        p.sway += p.swaySpeed;
        p.x += p.vx + Math.sin(p.sway) * 0.85;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y > ch * 0.72) p.alpha -= 0.015;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        if (p.isPetal) {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.54, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
        }
        ctx.restore();
      }

      if (particles.length > 0) {
        animFrameId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, cw, ch);
        animFrameId = null;
      }
    };
    animFrameId = requestAnimationFrame(tick);
  }
}

celebrateBtn.addEventListener("click", () => {
  launchCelebration(80);
  const prev = celebrateBtn.textContent;
  celebrateBtn.textContent = "🎂 祝媽媽 Amy 80 歲生日快樂！";
  setTimeout(() => {
    celebrateBtn.textContent = prev;
  }, 2600);
});

// ==========================================================================
// 2. Formatting Helpers
// ==========================================================================
function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10 + 1e-6);
  return `${String(mins).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${tenths}`;
}

function fmtTimeShort(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const mins = Math.floor(sec / 60);
  const whole = Math.round(sec - mins * 60);
  return `${String(mins).padStart(2, "0")}:${String(whole).padStart(2, "0")}`;
}

function fmtBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2) + " GB";
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + " MB";
  if (bytes >= 1024) return Math.round(bytes / 1024) + " KB";
  return bytes + " B";
}

function stripExt(name) {
  return (name || "extracted-audio").replace(/\.[^/.]+$/, "").trim() || "extracted-audio";
}

function sanitizeFilename(name) {
  const cleaned = (name || "audio")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "audio";
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ==========================================================================
// 3. Mode Tab Switching (File Upload vs Link Upload)
// ==========================================================================
function setInputMode(mode) {
  const isFile = mode === "file";
  tabFileBtn.classList.toggle("active", isFile);
  tabLinkBtn.classList.toggle("active", !isFile);
  tabFileBtn.setAttribute("aria-selected", String(isFile));
  tabLinkBtn.setAttribute("aria-selected", String(!isFile));
  filePanel.classList.toggle("hidden", !isFile);
  linkPanel.classList.toggle("hidden", isFile);
  if (!isFile) {
    setTimeout(() => linkInput.focus(), 60);
  }
}

tabFileBtn.addEventListener("click", () => setInputMode("file"));
tabLinkBtn.addEventListener("click", () => setInputMode("link"));

// ==========================================================================
// 4. Local File Upload (Drag & Drop + Picker + Batch Queue)
// ==========================================================================
function addFilesToQueue(fileList, sourceLabel = "本機影片") {
  const incoming = Array.from(fileList || []).filter((f) => f && f.size > 0);
  if (!incoming.length) return;
  clearConvertError();

  const startIdx = queue.length;
  for (const file of incoming) {
    queue.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      file,
      name: file.name || "video.mp4",
      source: sourceLabel,
      objectUrl: URL.createObjectURL(file),
      duration: 0,
    });
  }
  renderQueue();
  selectQueueItem(startIdx);
}

dropZone.addEventListener("click", (e) => {
  if (e.target === pickFileBtn) return;
  fileInput.click();
});
pickFileBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});
dropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});

["dragenter", "dragover"].forEach((ev) => {
  dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
  });
});
["dragleave", "drop"].forEach((ev) => {
  dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
  });
});
dropZone.addEventListener("drop", (e) => {
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
    addFilesToQueue(e.dataTransfer.files, "本機影片");
  }
});
fileInput.addEventListener("change", () => {
  if (fileInput.files && fileInput.files.length) {
    addFilesToQueue(fileInput.files, "本機影片");
    fileInput.value = "";
  }
});

function renderQueue() {
  if (queue.length <= 1) {
    queueBar.classList.add("hidden");
  } else {
    queueBar.classList.remove("hidden");
    queueCount.textContent = `佇列中共有 ${queue.length} 部影片`;
    queueList.innerHTML = "";
    queue.forEach((item, idx) => {
      const chip = document.createElement("div");
      chip.className = "queue-chip" + (idx === activeIndex ? " active" : "");
      chip.innerHTML = `<span>${idx + 1}. ${escapeHtml(item.name)}</span>`;
      const del = document.createElement("button");
      del.type = "button";
      del.className = "chip-del";
      del.title = "從佇列移除";
      del.textContent = "✕";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        removeQueueItem(idx);
      });
      chip.addEventListener("click", () => selectQueueItem(idx));
      chip.appendChild(del);
      queueList.appendChild(chip);
    });
  }
  updateConvertButtonLabel();
}

function selectQueueItem(idx) {
  if (idx < 0 || idx >= queue.length) {
    activeIndex = -1;
    workbench.classList.add("hidden");
    videoPreview.removeAttribute("src");
    videoPreview.load();
    renderQueue();
    return;
  }
  stopTrimPreview();
  activeIndex = idx;
  const item = queue[idx];
  workbench.classList.remove("hidden");
  mediaNameEl.textContent = item.name;
  mediaSpecsEl.textContent = `${item.source} · ${fmtBytes(item.file.size)} · 讀取影片資訊中…`;
  outputNameInput.value = stripExt(item.name);

  videoPreview.src = item.objectUrl;
  videoPreview.load();
  renderQueue();
  workbench.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function removeQueueItem(idx) {
  if (busy) return;
  const [removed] = queue.splice(idx, 1);
  if (removed && removed.objectUrl) URL.revokeObjectURL(removed.objectUrl);
  if (queue.length === 0) {
    selectQueueItem(-1);
  } else {
    const nextIdx = Math.min(idx, queue.length - 1);
    selectQueueItem(nextIdx);
  }
}

removeCurrentBtn.addEventListener("click", () => {
  if (activeIndex >= 0) removeQueueItem(activeIndex);
});

clearQueueBtn.addEventListener("click", () => {
  if (busy) return;
  queue.forEach((it) => it.objectUrl && URL.revokeObjectURL(it.objectUrl));
  queue = [];
  selectQueueItem(-1);
});

// ==========================================================================
// 5. Video Link Upload (Direct URL + Dropbox/GitHub/Drive + Platform Smart Detection)
// ==========================================================================
function setLinkStatus(kind, html) {
  linkStatus.className = `link-status ${kind}`;
  linkStatus.innerHTML = html;
  linkStatus.classList.remove("hidden");
}

function clearLinkStatus() {
  linkStatus.classList.add("hidden");
  linkStatus.innerHTML = "";
  platformCard.classList.add("hidden");
  platformCard.innerHTML = "";
}

function detectPlatform(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl, window.location.href);
  } catch {
    return { kind: "invalid" };
  }
  const host = u.hostname.toLowerCase();
  const path = u.pathname;

  // YouTube
  if (host.includes("youtube.com") || host === "youtu.be" || host.includes("youtube-nocookie.com")) {
    let vid = null;
    if (host === "youtu.be") {
      vid = path.split("/").filter(Boolean)[0] || null;
    } else if (path.startsWith("/shorts/")) {
      vid = path.split("/")[2] || null;
    } else if (path.startsWith("/embed/")) {
      vid = path.split("/")[2] || null;
    } else {
      vid = u.searchParams.get("v");
    }
    return {
      kind: "platform",
      platform: "YouTube",
      url: u.href,
      thumb: vid ? `https://i.ytimg.com/vi/${encodeURIComponent(vid)}/hqdefault.jpg` : null,
      videoId: vid,
    };
  }

  // Other social platforms
  const socials = [
    ["tiktok.com", "TikTok"],
    ["facebook.com", "Facebook"],
    ["fb.watch", "Facebook"],
    ["instagram.com", "Instagram"],
    ["bilibili.com", "Bilibili"],
    ["b23.tv", "Bilibili"],
    ["vimeo.com", "Vimeo"],
    ["x.com", "X (Twitter)"],
    ["twitter.com", "X (Twitter)"],
  ];
  for (const [domain, label] of socials) {
    if (host === domain || host.endsWith("." + domain)) {
      return { kind: "platform", platform: label, url: u.href, thumb: null };
    }
  }

  // Dropbox -> direct dl.dropboxusercontent.com
  if (host.endsWith("dropbox.com")) {
    const direct = new URL(u.href);
    direct.hostname = "dl.dropboxusercontent.com";
    direct.searchParams.delete("dl");
    direct.searchParams.set("raw", "1");
    return { kind: "direct", fetchUrl: direct.href, displayUrl: u.href, hint: "Dropbox" };
  }

  // GitHub blob -> raw.githubusercontent.com
  if (host === "github.com" && path.includes("/blob/")) {
    const parts = path.split("/").filter(Boolean);
    if (parts.length >= 5 && parts[2] === "blob") {
      const rawUrl = `https://raw.githubusercontent.com/${parts[0]}/${parts[1]}/${parts.slice(3).join("/")}`;
      return { kind: "direct", fetchUrl: rawUrl, displayUrl: u.href, hint: "GitHub" };
    }
  }

  // Google Drive share link
  if (host === "drive.google.com") {
    const m = path.match(/\/file\/d\/([^/]+)/) || [null, u.searchParams.get("id")];
    if (m && m[1]) {
      const directUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(m[1])}`;
      return { kind: "gdrive", fetchUrl: directUrl, downloadUrl: directUrl, displayUrl: u.href };
    }
  }

  return { kind: "direct", fetchUrl: u.href, displayUrl: u.href, hint: "影片連結" };
}

function guessNameFromUrl(urlStr, contentType = "", contentDisp = "") {
  if (contentDisp) {
    const mStar = contentDisp.match(/filename\*=UTF-8''([^;\r\n]+)/i);
    if (mStar) return decodeURIComponent(mStar[1]);
    const mBasic = contentDisp.match(/filename="?([^";\r\n]+)"?/i);
    if (mBasic) return mBasic[1];
  }
  try {
    const u = new URL(urlStr, window.location.href);
    const seg = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "");
    if (seg && seg.includes(".")) return seg;
    if (seg) return seg + extFromMime(contentType);
  } catch {}
  return "linked-video" + extFromMime(contentType);
}

function extFromMime(mime) {
  const m = (mime || "").toLowerCase();
  if (m.includes("mp4")) return ".mp4";
  if (m.includes("webm")) return ".webm";
  if (m.includes("quicktime")) return ".mov";
  if (m.includes("matroska")) return ".mkv";
  if (m.includes("mpeg")) return ".mp3";
  if (m.includes("wav")) return ".wav";
  if (m.includes("aac") || m.includes("m4a")) return ".m4a";
  return ".mp4";
}

function showPlatformGuidance(info, customMessage) {
  platformCard.innerHTML = "";
  if (info.thumb) {
    const img = document.createElement("img");
    img.src = info.thumb;
    img.alt = `${info.platform} 影片預覽縮圖`;
    img.className = "platform-thumb";
    img.onerror = () => img.remove();
    platformCard.appendChild(img);
  }
  const body = document.createElement("div");
  body.className = "platform-body";
  body.innerHTML = `
    <strong>偵測到 ${escapeHtml(info.platform || "網頁")} 連結</strong>
    <div>${customMessage}</div>
    <div class="platform-actions">
      <a class="btn btn-outline btn-sm" href="${escapeHtml(info.downloadUrl || info.url)}" target="_blank" rel="noopener noreferrer">↗ 在新分頁開啟原連結</a>
      <button type="button" class="btn btn-subtle btn-sm" id="switchToFileFromCard">📁 改用上傳影片檔案</button>
    </div>
  `;
  platformCard.appendChild(body);
  platformCard.classList.remove("hidden");

  const swBtn = $("switchToFileFromCard");
  if (swBtn) {
    swBtn.addEventListener("click", () => setInputMode("file"));
  }
}

async function fetchViaCustomParser(apiBase, mediaUrl) {
  const endpoint = apiBase.trim().replace(/\/+$/, "");
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ url: mediaUrl }),
  });
  if (!res.ok) throw new Error(`自訂解析伺服器回應 HTTP ${res.status}`);
  const data = await res.json();
  const streamUrl = data.url || (data.picker && data.picker[0] && data.picker[0].url);
  if (!streamUrl) throw new Error(data.text || "自訂解析伺服器未回傳可用的媒體串流網址");
  return { streamUrl, filename: data.filename || "" };
}

async function fetchMediaFromUrl(fetchUrl, label = "影片連結", preferredName = "") {
  if (linkAbortController) linkAbortController.abort();
  linkAbortController = new AbortController();

  loadLinkBtn.disabled = true;
  loadLinkBtn.textContent = "讀取中…";
  setLinkStatus("info", "正在從連結讀取影片檔案，請稍候…");

  try {
    const res = await fetch(fetchUrl, {
      mode: "cors",
      signal: linkAbortController.signal,
    });
    if (!res.ok) {
      throw new Error(`無法讀取此連結（HTTP ${res.status}）`);
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html")) {
      throw new Error("HTML_PAGE");
    }

    const total = Number(res.headers.get("content-length") || 0);
    let blob;

    if (res.body && res.body.getReader) {
      const reader = res.body.getReader();
      const chunks = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.byteLength;
        if (total > 0) {
          const pct = Math.min(100, Math.round((loaded / total) * 100));
          setLinkStatus("info", `正在下載影片連結… ${pct}%（${fmtBytes(loaded)} / ${fmtBytes(total)}）`);
        } else {
          setLinkStatus("info", `正在下載影片連結… 已讀取 ${fmtBytes(loaded)}`);
        }
      }
      blob = new Blob(chunks, { type: contentType || "video/mp4" });
    } else {
      blob = await res.blob();
    }

    if (!blob || blob.size < 256) {
      throw new Error("下載到的檔案內容過小，可能不是有效的影片檔。");
    }

    const disp = res.headers.get("content-disposition") || "";
    const fileName = preferredName || guessNameFromUrl(fetchUrl, contentType, disp);
    const file = new File([blob], fileName, { type: blob.type || "video/mp4" });

    setLinkStatus(
      "success",
      `✅ 已成功讀取影片連結「<strong>${escapeHtml(fileName)}</strong>」（${fmtBytes(file.size)}），現在可直接剪輯或點擊下方「開始擷取音訊」！`
    );
    addFilesToQueue([file], label);
  } catch (err) {
    if (err && err.name === "AbortError") {
      setLinkStatus("info", "已取消讀取連結。");
      return;
    }
    throw err;
  } finally {
    loadLinkBtn.disabled = false;
    loadLinkBtn.textContent = "讀取影片連結";
    linkAbortController = null;
  }
}

async function handleLoadLink() {
  clearLinkStatus();
  clearConvertError();
  const raw = linkInput.value.trim();
  if (!raw) {
    setLinkStatus("error", "請先貼上影片連結網址（例如 .mp4、.mov、Dropbox、GitHub 或點選「試用生日賀曲範例連結」）。");
    linkInput.focus();
    return;
  }

  const info = detectPlatform(raw);
  if (info.kind === "invalid") {
    setLinkStatus("error", "網址格式不正確，請確認以 <code>https://</code> 開頭。");
    return;
  }

  const customApi = (customApiInput && customApiInput.value || "").trim();

  if (info.kind === "platform") {
    if (customApi) {
      try {
        setLinkStatus("info", `正在透過自訂解析伺服器解析 ${escapeHtml(info.platform)} 連結…`);
        const resolved = await fetchViaCustomParser(customApi, info.url);
        await fetchMediaFromUrl(resolved.streamUrl, `${info.platform} 連結`, resolved.filename);
        return;
      } catch (err) {
        setLinkStatus("error", `自訂解析伺服器讀取失敗：${escapeHtml(err.message || err)}`);
      }
    }
    showPlatformGuidance(
      info,
      `由於 ${escapeHtml(info.platform)} 的跨網域（CORS）與平台保護限制，純靜態網頁無法直接從瀏覽器抓取串流。建議先將影片儲存到手機／電腦，再點選「上傳影片檔案」即可 100% 離線擷取 MP3；或在下方「進階設定」填入自架解析伺服器。`
    );
    return;
  }

  if (info.kind === "gdrive") {
    try {
      await fetchMediaFromUrl(info.fetchUrl, "Google Drive 連結");
    } catch {
      showPlatformGuidance(
        { platform: "Google Drive", downloadUrl: info.downloadUrl, url: info.displayUrl },
        "Google Drive 啟用了跨網域保護或大檔病毒掃描確認頁，瀏覽器無法直接讀取檔案內容。請點擊左側「在新分頁開啟原連結」下載影片後，拖入「上傳影片檔案」分頁即可立即轉 MP3！"
      );
    }
    return;
  }

  // Direct link (including Dropbox / GitHub normalized URLs & same-origin sample)
  try {
    await fetchMediaFromUrl(info.fetchUrl, info.hint || "影片連結");
  } catch (err) {
    if (err && err.message === "HTML_PAGE") {
      showPlatformGuidance(
        { platform: "一般網頁", url: info.displayUrl },
        "這個網址回傳的是一個網頁（HTML）而非直接的影片檔案。請貼上結尾為 <code>.mp4</code> / <code>.mov</code> / <code>.webm</code> 的直連網址，或先將影片存檔後切換至「上傳影片檔案」。"
      );
    } else {
      showPlatformGuidance(
        { platform: "外部網站", url: info.displayUrl },
        `瀏覽器無法直接讀取此網址（原因：${escapeHtml(err.message || "目標網站未開放 CORS 跨網域讀取")}）。請點擊「在新分頁開啟原連結」將影片另存到裝置，再切回「上傳影片檔案」即可轉成 MP3！`
      );
    }
  }
}

loadLinkBtn.addEventListener("click", handleLoadLink);
linkInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    handleLoadLink();
  }
});

trySampleLinkBtn.addEventListener("click", () => {
  setInputMode("link");
  const sampleUrl = new URL("./happy-birthday-sample.mp4", window.location.href).href;
  linkInput.value = sampleUrl;
  handleLoadLink();
});

// ==========================================================================
// 6. Video Metadata & 0.1s Precision Trimming
// ==========================================================================
videoPreview.addEventListener("loadedmetadata", () => {
  const item = queue[activeIndex];
  if (!item) return;
  const dur = isFinite(videoPreview.duration) && videoPreview.duration > 0 ? videoPreview.duration : 0;
  item.duration = dur;
  mediaSpecsEl.textContent = `${item.source} · ${fmtBytes(item.file.size)}${dur > 0 ? " · 片長 " + fmtTime(dur) : ""}`;

  if (dur > 0) {
    trimBlock.classList.remove("hidden");
    trimStart = 0;
    trimEnd = Math.round(dur * 10) / 10;
    startSlider.min = "0";
    startSlider.max = String(trimEnd);
    startSlider.step = "0.1";
    startSlider.value = "0";

    endSlider.min = "0";
    endSlider.max = String(trimEnd);
    endSlider.step = "0.1";
    endSlider.value = String(trimEnd);
    updateTrimUI();
  } else {
    trimBlock.classList.add("hidden");
    trimStart = 0;
    trimEnd = 0;
  }
});

videoPreview.addEventListener("error", () => {
  const item = queue[activeIndex];
  if (!item) return;
  mediaSpecsEl.textContent = `${item.source} · ${fmtBytes(item.file.size)} · 此瀏覽器不支援直接預覽此封裝格式，但仍可嘗試用擷取引擎轉成 MP3`;
  trimBlock.classList.add("hidden");
});

function updateTrimUI() {
  const item = queue[activeIndex];
  const dur = item ? item.duration : 0;
  startReadout.textContent = fmtTime(trimStart);
  endReadout.textContent = fmtTime(trimEnd);
  const clip = Math.max(0, trimEnd - trimStart);
  selectedDurEl.textContent = `選取長度：${fmtTime(clip)}`;

  if (dur > 0) {
    const leftPct = (trimStart / dur) * 100;
    const widthPct = Math.max(1, ((trimEnd - trimStart) / dur) * 100);
    trimRangeFill.style.left = `${leftPct}%`;
    trimRangeFill.style.width = `${Math.min(100 - leftPct, widthPct)}%`;
  }
}

function clampTrim(newStart, newEnd) {
  const item = queue[activeIndex];
  const dur = item ? Math.round(item.duration * 10) / 10 : 0;
  if (dur <= 0) return;
  const minGap = Math.min(0.2, dur);
  let s = Math.max(0, Math.min(dur - minGap, Math.round(newStart * 10) / 10));
  let e = Math.max(s + minGap, Math.min(dur, Math.round(newEnd * 10) / 10));
  trimStart = s;
  trimEnd = e;
  startSlider.value = String(trimStart);
  endSlider.value = String(trimEnd);
  updateTrimUI();
}

startSlider.addEventListener("input", () => {
  const v = parseFloat(startSlider.value);
  clampTrim(v, Math.max(trimEnd, v + 0.2));
  videoPreview.currentTime = trimStart;
});

endSlider.addEventListener("input", () => {
  const v = parseFloat(endSlider.value);
  clampTrim(Math.min(trimStart, v - 0.2), v);
  videoPreview.currentTime = trimEnd;
});

document.querySelectorAll(".nudge-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.target;
    const delta = parseFloat(btn.dataset.delta || "0");
    if (target === "start") {
      clampTrim(trimStart + delta, trimEnd);
      videoPreview.currentTime = trimStart;
    } else {
      clampTrim(trimStart, trimEnd + delta);
      videoPreview.currentTime = trimEnd;
    }
  });
});

resetTrimBtn.addEventListener("click", () => {
  const item = queue[activeIndex];
  if (!item || !item.duration) return;
  clampTrim(0, item.duration);
});

function stopTrimPreview() {
  previewingTrim = false;
  previewTrimBtn.textContent = "▶ 試聽選取片段";
  if (!videoPreview.paused) videoPreview.pause();
}

previewTrimBtn.addEventListener("click", () => {
  if (previewingTrim) {
    stopTrimPreview();
    return;
  }
  previewingTrim = true;
  previewTrimBtn.textContent = "⏹ 停止試聽";
  videoPreview.currentTime = trimStart;
  videoPreview.play().catch(() => stopTrimPreview());
});

videoPreview.addEventListener("timeupdate", () => {
  if (previewingTrim && trimEnd > 0 && videoPreview.currentTime >= trimEnd) {
    stopTrimPreview();
  }
});

videoPreview.addEventListener("pause", () => {
  if (previewingTrim) {
    previewingTrim = false;
    previewTrimBtn.textContent = "▶ 試聽選取片段";
  }
});

// ==========================================================================
// 7. Output Format & Settings
// ==========================================================================
formatButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedFormat = btn.dataset.format;
    formatButtons.forEach((b) => b.classList.toggle("active", b === btn));
    bitrateField.classList.toggle("hidden", selectedFormat !== "mp3");
    outputExtLabel.textContent = `.${selectedFormat}`;
  });
});

function updateConvertButtonLabel() {
  if (queue.length > 1) {
    convertBtn.textContent = `🎵 批次擷取全部音訊 (${queue.length} 部影片)`;
  } else {
    convertBtn.textContent = "🎵 開始擷取音訊";
  }
}

function setProgress(label, pct, detail = "") {
  progressCard.classList.remove("hidden");
  progressLabel.textContent = label;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  progressPct.textContent = `${clamped}%`;
  progressFill.style.width = `${clamped}%`;
  progressDetail.textContent = detail;
}

function hideProgress() {
  progressCard.classList.add("hidden");
}

function showConvertError(msg) {
  convertError.textContent = msg;
  convertError.classList.remove("hidden");
}

function clearConvertError() {
  convertError.textContent = "";
  convertError.classList.add("hidden");
}

function setBusy(state) {
  busy = state;
  convertBtn.disabled = state;
  cancelBtn.classList.toggle("hidden", !state);
  removeCurrentBtn.disabled = state;
  clearQueueBtn.disabled = state;
  loadLinkBtn.disabled = state;
}

// ==========================================================================
// 8. Conversion Engine (ffmpeg.wasm + Web Audio API Offline Fallback)
// ==========================================================================
async function ensureFfmpeg() {
  if (ffmpegReady && ffmpegInstance) return ffmpegInstance;
  setProgress(
    "首次載入音訊轉換引擎…",
    8,
    "正在下載本機 ffmpeg.wasm 元件（約 30 MB，僅首次載入，之後自動快取離線可用）"
  );
  const { FFmpeg } = await import(FFMPEG_WRAPPER);
  let lastErr = null;

  for (const src of FFMPEG_CORE_SOURCES) {
    try {
      const ff = new FFmpeg();
      ff.on("progress", ({ progress }) => {
        if (typeof ffmpegProgressCb === "function" && isFinite(progress)) {
          ffmpegProgressCb(Math.max(0, Math.min(1, progress)));
        }
      });
      await ff.load({ coreURL: src.coreURL, wasmURL: src.wasmURL });
      ffmpegInstance = ff;
      ffmpegReady = true;
      return ff;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("無法載入 ffmpeg.wasm");
}

async function extractWithFfmpeg(item, opts, onPct) {
  const ff = await ensureFfmpeg();
  const extMatch = (item.name || "").match(/\.([A-Za-z0-9]+)$/);
  const inExt = extMatch ? extMatch[1].toLowerCase() : "mp4";
  const inFile = `in_${Date.now()}.${inExt}`;
  const outFile = `out_${Date.now()}.${opts.format}`;

  const data = new Uint8Array(await item.file.arrayBuffer());
  await ff.writeFile(inFile, data);

  const isTrimmed = opts.useTrim && item.duration > 0 && (opts.trimStart > 0.05 || opts.trimEnd < item.duration - 0.05);
  const clipDuration = isTrimmed ? Math.max(0.2, opts.trimEnd - opts.trimStart) : item.duration;

  const filters = [];
  if (opts.fadeIn > 0) {
    filters.push(`afade=t=in:st=0:d=${opts.fadeIn}`);
  }
  if (opts.fadeOut > 0 && clipDuration > opts.fadeOut + 0.1) {
    const fadeStart = Math.max(0, clipDuration - opts.fadeOut);
    filters.push(`afade=t=out:st=${fadeStart.toFixed(2)}:d=${opts.fadeOut}`);
  }

  const baseInputArgs = [];
  if (isTrimmed) {
    baseInputArgs.push("-ss", opts.trimStart.toFixed(2));
  }
  baseInputArgs.push("-i", inFile);
  if (isTrimmed) {
    baseInputArgs.push("-t", clipDuration.toFixed(2));
  }

  ffmpegProgressCb = (ratio) => onPct(ratio * 100);
  let exitCode = -1;
  let note = "";

  try {
    if (opts.format === "mp3") {
      const args = [
        ...baseInputArgs,
        "-vn",
        "-ac", String(opts.channels),
        "-ar", "44100",
      ];
      if (filters.length) args.push("-af", filters.join(","));
      args.push("-c:a", "libmp3lame", "-b:a", `${opts.bitrate}k`, outFile);
      exitCode = await ff.exec(args);
      note = `MP3 · ${opts.bitrate} kbps · ${opts.channels === 1 ? "單聲道" : "立體聲"}`;
    } else if (opts.format === "m4a") {
      // Try fast lossless AAC stream copy when no DSP filter or mono conversion is requested
      if (!filters.length && opts.channels === 2) {
        const copyArgs = [...baseInputArgs, "-vn", "-c:a", "copy", "-movflags", "+faststart", outFile];
        exitCode = await ff.exec(copyArgs);
        if (exitCode === 0) {
          note = "M4A · 無損極速複製";
        }
      }
      if (exitCode !== 0) {
        try { await ff.deleteFile(outFile); } catch {}
        const encArgs = [
          ...baseInputArgs,
          "-vn",
          "-ac", String(opts.channels),
          "-ar", "44100",
        ];
        if (filters.length) encArgs.push("-af", filters.join(","));
        encArgs.push("-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", outFile);
        exitCode = await ff.exec(encArgs);
        note = `M4A · AAC 192 kbps · ${opts.channels === 1 ? "單聲道" : "立體聲"}`;
      }
    } else {
      const args = [
        ...baseInputArgs,
        "-vn",
        "-ac", String(opts.channels),
        "-ar", "44100",
      ];
      if (filters.length) args.push("-af", filters.join(","));
      args.push("-c:a", "pcm_s16le", outFile);
      exitCode = await ff.exec(args);
      note = `WAV 無壓縮 · ${opts.channels === 1 ? "單聲道" : "立體聲"}`;
    }

    if (exitCode !== 0) {
      throw new Error(`音訊擷取失敗（FFmpeg 代碼 ${exitCode}），請確認影片內含有音訊軌道。`);
    }

    const outBytes = await ff.readFile(outFile);
    const mime =
      opts.format === "mp3" ? "audio/mpeg" : opts.format === "m4a" ? "audio/mp4" : "audio/wav";
    return {
      blob: new Blob([outBytes.buffer], { type: mime }),
      ext: opts.format,
      note,
      duration: clipDuration || item.duration,
    };
  } finally {
    ffmpegProgressCb = null;
    try { await ff.deleteFile(inFile); } catch {}
    try { await ff.deleteFile(outFile); } catch {}
  }
}

// Pure Web Audio API offline fallback -> WAV (zero CDN required!)
function encodeWavFromAudioBuffer(audioBuffer) {
  const numCh = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length;
  const dataBytes = length * numCh * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  const channels = [];
  for (let c = 0; c < numCh; c++) channels.push(audioBuffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buf], { type: "audio/wav" });
}

async function extractWithWebAudioFallback(item, opts, onPct) {
  onPct(20);
  const arrBuf = await item.file.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const decoded = await ctx.decodeAudioData(arrBuf);
  await ctx.close();
  onPct(55);

  const start = opts.useTrim ? Math.max(0, Math.min(opts.trimStart, decoded.duration)) : 0;
  const end = opts.useTrim && opts.trimEnd > start ? Math.min(opts.trimEnd, decoded.duration) : decoded.duration;
  const clipDur = Math.max(0.1, end - start);
  const sr = decoded.sampleRate;
  const outCh = opts.channels === 1 ? 1 : Math.min(2, decoded.numberOfChannels);
  const offline = new OfflineAudioContext(outCh, Math.ceil(clipDur * sr), sr);

  const src = offline.createBufferSource();
  src.buffer = decoded;
  const gain = offline.createGain();
  if (opts.fadeIn > 0) {
    gain.gain.setValueAtTime(0.0001, 0);
    gain.gain.linearRampToValueAtTime(1.0, Math.min(opts.fadeIn, clipDur * 0.5));
  } else {
    gain.gain.setValueAtTime(1.0, 0);
  }
  if (opts.fadeOut > 0 && clipDur > opts.fadeOut) {
    gain.gain.setValueAtTime(1.0, clipDur - opts.fadeOut);
    gain.gain.linearRampToValueAtTime(0.0001, clipDur);
  }
  src.connect(gain);
  gain.connect(offline.destination);
  src.start(0, start, clipDur);

  const rendered = await offline.startRendering();
  onPct(90);
  const wavBlob = encodeWavFromAudioBuffer(rendered);
  onPct(100);
  return {
    blob: wavBlob,
    ext: "wav",
    note: `WAV 離線備援模式 · ${outCh === 1 ? "單聲道" : "立體聲"}`,
    duration: clipDur,
  };
}

// ==========================================================================
// 9. Run Extraction & Render Completed Audio Library
// ==========================================================================
convertBtn.addEventListener("click", async () => {
  if (busy || queue.length === 0) return;
  clearConvertError();
  stopTrimPreview();
  cancelRequested = false;
  setBusy(true);

  const optsBase = {
    format: selectedFormat,
    bitrate: Number(bitrateSelect.value) || 192,
    channels: Number(channelSelect.value) || 2,
    fadeIn: Number(fadeInSelect.value) || 0,
    fadeOut: Number(fadeOutSelect.value) || 0,
  };

  const targets = queue.length > 1 ? [...queue] : [queue[activeIndex]];
  let successCount = 0;

  try {
    for (let i = 0; i < targets.length; i++) {
      if (cancelRequested) break;
      const item = targets[i];
      const useTrim = targets.length === 1;
      const stepLabel =
        targets.length > 1
          ? `批次擷取中 (${i + 1}/${targets.length})：${item.name}`
          : `正在擷取音訊：${item.name}`;
      const baseName =
        targets.length === 1 && outputNameInput.value.trim()
          ? sanitizeFilename(outputNameInput.value.trim())
          : sanitizeFilename(stripExt(item.name));

      setProgress(stepLabel, 5, "準備音訊資料中，全程於您的裝置本機完成…");

      let result;
      try {
        result = await extractWithFfmpeg(
          item,
          { ...optsBase, useTrim, trimStart, trimEnd },
          (pct) => {
            const overall = ((i + pct / 100) / targets.length) * 100;
            setProgress(stepLabel, overall, `正在轉換為 ${optsBase.format.toUpperCase()}…`);
          }
        );
      } catch (ffErr) {
        if (cancelRequested) break;
        // Fallback to pure browser Web Audio WAV if FFmpeg WASM fails to load
        if (!ffmpegReady) {
          setProgress(
            `${stepLabel}（切換至本機備援引擎）`,
            25,
            "無法連上 ffmpeg 轉換元件，改用瀏覽器內建音訊解碼輸出 WAV…"
          );
          result = await extractWithWebAudioFallback(
            item,
            { ...optsBase, useTrim, trimStart, trimEnd },
            (pct) => setProgress(`${stepLabel}（WAV 備援）`, pct, "正在本機合成音訊…")
          );
        } else {
          throw ffErr;
        }
      }

      if (cancelRequested) break;

      const finalName = `${baseName}.${result.ext}`;
      const audioUrl = URL.createObjectURL(result.blob);
      extractedTracks.unshift({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        filename: finalName,
        blob: result.blob,
        url: audioUrl,
        size: result.blob.size,
        note: result.note,
        duration: result.duration,
      });
      successCount++;
      renderLibrary();
    }

    if (successCount > 0) {
      setProgress("🎉 擷取完成！", 100, `已完成 ${successCount} 個音訊檔案，請在下方立即試聽或下載！`);
      launchCelebration(45);
      librarySection.scrollIntoView({ behavior: "smooth", block: "nearest" });
      setTimeout(hideProgress, 3500);
    } else {
      hideProgress();
    }
  } catch (err) {
    hideProgress();
    showConvertError(err && err.message ? err.message : "音訊擷取過程發生錯誤，請重新嘗試。");
  } finally {
    setBusy(false);
  }
});

cancelBtn.addEventListener("click", () => {
  cancelRequested = true;
  if (ffmpegInstance) {
    try {
      ffmpegInstance.terminate();
    } catch {}
    ffmpegInstance = null;
    ffmpegReady = false;
  }
  hideProgress();
  setBusy(false);
});

function renderLibrary() {
  if (!extractedTracks.length) {
    librarySection.classList.add("hidden");
    return;
  }
  librarySection.classList.remove("hidden");
  libraryCount.textContent = `共 ${extractedTracks.length} 首已擷取音訊`;
  libraryList.innerHTML = "";

  const canShareFiles =
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function";

  extractedTracks.forEach((track) => {
    const card = document.createElement("article");
    card.className = "audio-card";

    const durText = track.duration > 0 ? `片長 ${fmtTimeShort(track.duration)} · ` : "";
    card.innerHTML = `
      <div class="audio-card-top">
        <div>
          <h3 class="audio-title">🎵 ${escapeHtml(track.filename)}</h3>
          <div class="audio-meta">${escapeHtml(track.note)} · ${durText}${fmtBytes(track.size)}</div>
        </div>
        <span class="pill pill-jade">✓ 已完成</span>
      </div>
      <audio controls preload="metadata" src="${track.url}"></audio>
      <div class="audio-actions">
        <a class="btn btn-ruby btn-sm" href="${track.url}" download="${escapeHtml(track.filename)}">⬇️ 下載音訊</a>
      </div>
    `;

    const actions = card.querySelector(".audio-actions");
    if (canShareFiles) {
      const shareFile = new File([track.blob], track.filename, { type: track.blob.type });
      if (navigator.canShare({ files: [shareFile] })) {
        const shareBtn = document.createElement("button");
        shareBtn.type = "button";
        shareBtn.className = "btn btn-gold btn-sm";
        shareBtn.textContent = "📤 分享音訊";
        shareBtn.addEventListener("click", async () => {
          try {
            await navigator.share({
              title: track.filename,
              text: "來自「给妈妈Amy Chung的生日礼物」擷取的音訊",
              files: [shareFile],
            });
          } catch {}
        });
        actions.appendChild(shareBtn);
      }
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-outline btn-sm";
    delBtn.textContent = "移除";
    delBtn.addEventListener("click", () => {
      URL.revokeObjectURL(track.url);
      extractedTracks = extractedTracks.filter((t) => t.id !== track.id);
      renderLibrary();
    });
    actions.appendChild(delBtn);

    libraryList.appendChild(card);
  });
}

// Init
initBirthdayCountdown();
