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
const filenameWrap = $("filenameWrap");

const identifyMusicBtn = $("identifyMusicBtn");
const songSearchInput = $("songSearchInput");
const songSearchBtn = $("songSearchBtn");
const smartStatus = $("smartStatus");
const suggestionsList = $("suggestionsList");
const geminiKeyInput = $("geminiKeyInput");
const auddTokenInput = $("auddTokenInput");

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
const libraryEmpty = $("libraryEmpty");
const playAllBtn = $("playAllBtn");
const addAudioBtn = $("addAudioBtn");
const emptyAddAudioBtn = $("emptyAddAudioBtn");
const loadBirthdayDemoBtn = $("loadBirthdayDemoBtn");
const playerFileInput = $("playerFileInput");

const sortControlBar = $("sortControlBar");
const sortPillButtons = Array.from(document.querySelectorAll(".sort-pill"));
const sortDirBtn = $("sortDirBtn");
const sortDirIcon = $("sortDirIcon");
const sortDirText = $("sortDirText");

const playerDeck = $("playerDeck");
const playerAvatarWrap = $("playerAvatarWrap");
const playerStateBadge = $("playerStateBadge");
const playerTrackIndex = $("playerTrackIndex");
const playerTrackTitle = $("playerTrackTitle");
const playerTrackSub = $("playerTrackSub");
const playerSeekSlider = $("playerSeekSlider");
const playerCurrentTime = $("playerCurrentTime");
const playerTotalTime = $("playerTotalTime");
const playerPrevBtn = $("playerPrevBtn");
const playerRewBtn = $("playerRewBtn");
const playerPlayPauseBtn = $("playerPlayPauseBtn");
const playerPlayPauseIcon = $("playerPlayPauseIcon");
const playerFwdBtn = $("playerFwdBtn");
const playerNextBtn = $("playerNextBtn");
const playerLoopBtn = $("playerLoopBtn");
const playerLoopIcon = $("playerLoopIcon");
const playerLoopText = $("playerLoopText");
const playerShuffleBtn = $("playerShuffleBtn");
const playerShuffleText = $("playerShuffleText");
const mainMusicAudio = $("mainMusicAudio");

const renameDialog = $("renameDialog");
const renameForm = $("renameForm");
const renameInput = $("renameInput");
const renameExtSuffix = $("renameExtSuffix");
const renameCancelBtn = $("renameCancelBtn");
const heroProfileBtn = $("heroProfileBtn");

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
let identifiedMeta = { title: "", artist: "" };
let previewAudioEl = null;
let previewPlayingUrl = "";
let identifyingMusic = false;

// Music Player State (persisted via localStorage, matching APK v2.1.0)
const LS_PLAYER_PREFS = "video2audio-player-prefs-v1";
const ZH_COLLATOR =
  typeof Intl !== "undefined" && Intl.Collator
    ? new Intl.Collator("zh-Hant-TW", { numeric: true, sensitivity: "base" })
    : null;
let playerSortField = "date"; // "date" | "name" | "duration"
let playerSortAscending = false; // default: newest first
let playerLoopMode = "repeat_all"; // "repeat_all" | "repeat_one" | "off"
let playerShuffleEnabled = false;
let activeTrackId = null;
let isMusicPlaying = false;
let isSeekingPlayer = false;
let renameTargetTrackId = null;

// ==========================================================================
// 1. 80th Birthday Countdown (Dec. 5th) & Celebratory Rose-Gold Petal Animation
// ==========================================================================
function initBirthdayCountdown() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dec5 = new Date(now.getFullYear(), 11, 5); // Month 11 = December
  const diffDays = Math.round((dec5 - today) / 86400000);

  if (diffDays === 0) {
    countdownText.textContent =
      "🎉 今天就是 12 月 5 日！祝親愛的媽媽 Amy Chung 80 歲生日快樂！福如東海、壽比南山！";
    setTimeout(() => launchCelebration(60), 500);
  } else if (diffDays === 1) {
    countdownText.textContent =
      "🎂 明天就是 12 月 5 日媽媽 80 歲生日！提前祝親愛的 Amy Chung 平安喜樂、健康常伴！";
  } else if (diffDays > 1 && diffDays <= 30) {
    countdownText.textContent =
      `🎂 距離 12 月 5 日媽媽 80 歲生日還有 ${diffDays} 天 · 提前祝親愛的 Amy Chung 平安喜樂、健康常伴！`;
  } else {
    countdownText.textContent =
      "💐 獻給 12 月 5 日八秩華誕的親愛媽媽 Amy Chung · 願動人好音樂天天陪伴您的生活！";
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

if (heroProfileBtn) {
  heroProfileBtn.addEventListener("click", () => {
    launchCelebration(65);
  });
}

window.addEventListener("resize", () => {
  if (!celebrationCanvas || !animFrameId) return;
  const ctx = celebrationCanvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  celebrationCanvas.width = window.innerWidth * dpr;
  celebrationCanvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  stopPreviewAudio();
  if (idx < 0 || idx >= queue.length) {
    activeIndex = -1;
    identifiedMeta = { title: "", artist: "" };
    clearSmartNamingUI();
    workbench.classList.add("hidden");
    videoPreview.removeAttribute("src");
    videoPreview.load();
    renderQueue();
    return;
  }
  stopTrimPreview();
  activeIndex = idx;
  identifiedMeta = { title: "", artist: "" };
  clearSmartNamingUI();
  const item = queue[idx];
  workbench.classList.remove("hidden");
  mediaNameEl.textContent = item.name;
  mediaSpecsEl.textContent = `${item.source} · ${fmtBytes(item.file.size)} · 讀取影片資訊中…`;
  outputNameInput.value = stripExt(item.name);

  videoPreview.src = item.objectUrl;
  videoPreview.load();
  renderQueue();
  workbench.scrollIntoView({ behavior: "smooth", block: "nearest" });
  quickPreScanChineseName(item);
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

  const metaArgs = [];
  if (opts.metaTitle) {
    metaArgs.push("-metadata", `title=${opts.metaTitle}`);
  }
  if (opts.metaArtist) {
    metaArgs.push("-metadata", `artist=${opts.metaArtist}`);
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
      args.push("-c:a", "libmp3lame", "-b:a", `${opts.bitrate}k`, ...metaArgs, outFile);
      exitCode = await ff.exec(args);
      note = `MP3 · ${opts.bitrate} kbps · ${opts.channels === 1 ? "單聲道" : "立體聲"}`;
    } else if (opts.format === "m4a") {
      // Try fast lossless AAC stream copy when no DSP filter or mono conversion is requested
      if (!filters.length && opts.channels === 2) {
        const copyArgs = [...baseInputArgs, "-vn", "-c:a", "copy", ...metaArgs, "-movflags", "+faststart", outFile];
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
        encArgs.push("-c:a", "aac", "-b:a", "192k", ...metaArgs, "-movflags", "+faststart", outFile);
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
          {
            ...optsBase,
            useTrim,
            trimStart,
            trimEnd,
            metaTitle: baseName,
            metaArtist: targets.length === 1 ? identifiedMeta.artist : "",
          },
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
      const newTrack = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        filename: finalName,
        blob: result.blob,
        url: audioUrl,
        size: result.blob.size,
        note: result.note,
        duration: result.duration || 0,
        addedAt: Date.now() + i,
      };
      extractedTracks.unshift(newTrack);
      if (!activeTrackId) {
        selectTrackInPlayer(newTrack.id, false);
      }
      successCount++;
      renderLibrary();
    }

    if (successCount > 0) {
      setProgress("🎉 擷取完成！", 100, `已完成 ${successCount} 個音訊檔案，請在下方播放器立即試聽、循環排序或下載！`);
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

// ==========================================================================
// 9B. Enhanced Elder-Friendly MP3 Music Player (1:1 Parity with APK v2.1.0)
//     Loop (All / One / Off) · Shuffle · Sorting (Date / Name / Duration)
//     Prev / -10s / Play-Pause / +10s / Next · Local MP3 Loader · Rename
// ==========================================================================
function compareStringsZh(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (ZH_COLLATOR) return ZH_COLLATOR.compare(sa, sb);
  return sa.localeCompare(sb, "zh-Hant-TW", { numeric: true, sensitivity: "base" });
}

function getExtensionWithDot(filename) {
  const m = String(filename || "").match(/(\.[A-Za-z0-9]{1,6})$/);
  return m ? m[1] : ".mp3";
}

function sortPlaylistTracks(items, field, ascending) {
  const copy = [...items];
  copy.sort((a, b) => {
    let cmp = 0;
    if (field === "name") {
      cmp = compareStringsZh(stripExt(a.filename), stripExt(b.filename));
    } else if (field === "duration") {
      cmp = (Number(a.duration) || 0) - (Number(b.duration) || 0);
      if (cmp === 0) cmp = compareStringsZh(a.filename, b.filename);
    } else {
      cmp = (Number(a.addedAt) || 0) - (Number(b.addedAt) || 0);
      if (cmp === 0) cmp = compareStringsZh(a.filename, b.filename);
    }
    return ascending ? cmp : -cmp;
  });
  return copy;
}

function getSortedTracks() {
  return sortPlaylistTracks(extractedTracks, playerSortField, playerSortAscending);
}

function nextIndexOnTrackEnd(currentIndex, listSize, loopMode, shuffle) {
  if (listSize <= 0 || currentIndex < 0) return null;
  if (loopMode === "repeat_one") return currentIndex;
  if (shuffle && listSize > 1) {
    let candidate = Math.floor(Math.random() * listSize);
    if (candidate === currentIndex) candidate = (currentIndex + 1) % listSize;
    return candidate;
  }
  const next = currentIndex + 1;
  if (next < listSize) return next;
  if (loopMode === "repeat_all") return 0;
  return null;
}

function stepIndexManual(currentIndex, listSize, delta, loopMode) {
  if (listSize <= 0) return null;
  if (currentIndex < 0) return 0;
  const raw = currentIndex + delta;
  if (raw >= 0 && raw < listSize) return raw;
  if (loopMode === "repeat_all" || loopMode === "repeat_one") {
    return ((raw % listSize) + listSize) % listSize;
  }
  return raw < 0 ? 0 : listSize - 1;
}

function loadPlayerPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(LS_PLAYER_PREFS) || "{}");
    if (["date", "name", "duration"].includes(saved.sortField)) {
      playerSortField = saved.sortField;
    }
    if (typeof saved.sortAscending === "boolean") {
      playerSortAscending = saved.sortAscending;
    }
    if (["repeat_all", "repeat_one", "off"].includes(saved.loopMode)) {
      playerLoopMode = saved.loopMode;
    }
    if (typeof saved.shuffleEnabled === "boolean") {
      playerShuffleEnabled = saved.shuffleEnabled;
    }
  } catch {}
}

function savePlayerPrefs() {
  try {
    localStorage.setItem(
      LS_PLAYER_PREFS,
      JSON.stringify({
        sortField: playerSortField,
        sortAscending: playerSortAscending,
        loopMode: playerLoopMode,
        shuffleEnabled: playerShuffleEnabled,
      })
    );
  } catch {}
}

function pauseMainMusicPlayer() {
  if (mainMusicAudio && !mainMusicAudio.paused) {
    try {
      mainMusicAudio.pause();
    } catch {}
  }
}

function updateSortControlsUI() {
  sortPillButtons.forEach((btn) => {
    const isSel = btn.dataset.sort === playerSortField;
    btn.classList.toggle("active", isSel);
    btn.setAttribute("aria-pressed", String(isSel));
  });
  if (sortDirIcon) {
    sortDirIcon.textContent = playerSortAscending ? "↑" : "↓";
  }
  if (sortDirText) {
    if (playerSortField === "name") {
      sortDirText.textContent = playerSortAscending ? "A→Z" : "Z→A";
    } else if (playerSortField === "duration") {
      sortDirText.textContent = playerSortAscending ? "短到長" : "長到短";
    } else {
      sortDirText.textContent = playerSortAscending ? "舊到新" : "新到舊";
    }
  }
}

const SVG_ICON_PLAY_MAIN =
  '<svg viewBox="0 0 24 24" fill="currentColor" width="34" height="34"><path d="M8 5v14l11-7z"/></svg>';
const SVG_ICON_PAUSE_MAIN =
  '<svg viewBox="0 0 24 24" fill="currentColor" width="34" height="34"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
const SVG_ICON_PLAY_CARD =
  '<svg viewBox="0 0 24 24" fill="currentColor" width="26" height="26"><path d="M8 5v14l11-7z"/></svg>';
const SVG_ICON_PAUSE_CARD =
  '<svg viewBox="0 0 24 24" fill="currentColor" width="26" height="26"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
const SVG_ICON_REPEAT_ALL =
  '<svg viewBox="0 0 24 24" fill="currentColor" width="22" height="22"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>';
const SVG_ICON_REPEAT_ONE =
  '<svg viewBox="0 0 24 24" fill="currentColor" width="22" height="22"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z"/></svg>';
const SVG_ICON_REPEAT_OFF =
  '<svg viewBox="0 0 24 24" fill="currentColor" width="22" height="22"><path d="M22 12l-4-4v3H3v2h15v3z"/></svg>';

function updatePlayerModeButtonsUI() {
  if (playerLoopBtn && playerLoopIcon && playerLoopText) {
    const loopActive = playerLoopMode !== "off";
    playerLoopBtn.classList.toggle("active", loopActive);
    if (playerLoopMode === "repeat_all") {
      playerLoopIcon.innerHTML = SVG_ICON_REPEAT_ALL;
      playerLoopText.textContent = "全部循環";
    } else if (playerLoopMode === "repeat_one") {
      playerLoopIcon.innerHTML = SVG_ICON_REPEAT_ONE;
      playerLoopText.textContent = "單曲循環";
    } else {
      playerLoopIcon.innerHTML = SVG_ICON_REPEAT_OFF;
      playerLoopText.textContent = "播完停止";
    }
  }
  if (playerShuffleBtn && playerShuffleText) {
    playerShuffleBtn.classList.toggle("active", playerShuffleEnabled);
    playerShuffleText.textContent = playerShuffleEnabled ? "隨機播放：開" : "隨機播放：關";
  }
}

function updateMediaSessionMetadata(track) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !track) return;
  try {
    const artworkUrl = new URL("./amy-profile.jpg", window.location.href).href;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: stripExt(track.filename),
      artist: "给妈妈 Amy Chung 的 80 岁生日礼物",
      album: "我的 MP3 音樂播放器",
      artwork: [
        { src: artworkUrl, sizes: "640x640", type: "image/jpeg" },
      ],
    });
  } catch {}
}

function updatePlayerDeckUI() {
  const sorted = getSortedTracks();
  const idx = sorted.findIndex((t) => t.id === activeTrackId);
  const track = idx >= 0 ? sorted[idx] : null;

  if (!track) {
    if (playerDeck) playerDeck.classList.add("hidden");
    if (playAllBtn) playAllBtn.classList.toggle("hidden", sorted.length === 0);
    return;
  }

  if (playerDeck) playerDeck.classList.remove("hidden");
  if (playAllBtn) playAllBtn.classList.add("hidden");

  if (playerTrackTitle) playerTrackTitle.textContent = stripExt(track.filename);
  if (playerTrackIndex) playerTrackIndex.textContent = `第 ${idx + 1} / ${sorted.length} 首`;
  if (playerTrackSub) {
    const parts = [track.note, fmtBytes(track.size)].filter(Boolean);
    playerTrackSub.textContent = parts.join(" · ");
  }
  if (playerStateBadge) {
    playerStateBadge.textContent = isMusicPlaying ? "♪ 正在播放" : "♪ 已暫停・點中間大按鈕播放";
  }
  if (playerAvatarWrap) {
    playerAvatarWrap.classList.toggle("is-playing", isMusicPlaying);
  }
  if (playerPlayPauseIcon && playerPlayPauseBtn) {
    playerPlayPauseIcon.innerHTML = isMusicPlaying ? SVG_ICON_PAUSE_MAIN : SVG_ICON_PLAY_MAIN;
    playerPlayPauseBtn.setAttribute("aria-label", isMusicPlaying ? "暫停" : "播放");
  }

  const audioDur = mainMusicAudio && isFinite(mainMusicAudio.duration) && mainMusicAudio.duration > 0
    ? mainMusicAudio.duration
    : (track.duration || 0);
  const curPos = mainMusicAudio && isFinite(mainMusicAudio.currentTime) ? mainMusicAudio.currentTime : 0;

  if (playerSeekSlider && !isSeekingPlayer) {
    playerSeekSlider.max = String(Math.max(1, audioDur));
    playerSeekSlider.value = String(Math.min(curPos, Math.max(1, audioDur)));
  }
  if (playerCurrentTime && !isSeekingPlayer) {
    playerCurrentTime.textContent = fmtTimeShort(curPos);
  }
  if (playerTotalTime) {
    playerTotalTime.textContent = fmtTimeShort(audioDur);
  }

  updatePlayerModeButtonsUI();

  // Sync active state & play icon on visible track cards without full DOM thrash
  if (libraryList) {
    libraryList.querySelectorAll(".audio-card").forEach((card) => {
      const id = card.dataset.trackId;
      const isAct = id === activeTrackId;
      card.classList.toggle("is-active", isAct);
      const btn = card.querySelector(".track-play-btn");
      if (btn) {
        const playingThis = isAct && isMusicPlaying;
        btn.innerHTML = playingThis ? SVG_ICON_PAUSE_CARD : SVG_ICON_PLAY_CARD;
        btn.setAttribute("aria-label", playingThis ? "暫停此曲" : "播放此曲");
      }
      const pill = card.querySelector(".track-status-pill");
      if (pill) {
        if (isAct && isMusicPlaying) {
          pill.className = "pill pill-ruby track-status-pill";
          pill.textContent = "♪ 正在播放";
        } else if (isAct) {
          pill.className = "pill pill-gold track-status-pill";
          pill.textContent = "已選取";
        } else {
          pill.className = "pill pill-jade track-status-pill";
          pill.textContent = "✓ 可播放";
        }
      }
    });
  }
}

function selectTrackInPlayer(trackId, autoPlay = true) {
  const track = extractedTracks.find((t) => t.id === trackId);
  if (!track || !mainMusicAudio) return;

  if (autoPlay) {
    stopTrimPreview();
    stopPreviewAudio();
    if (videoPreview && !videoPreview.paused) videoPreview.pause();
  }

  const changed = activeTrackId !== track.id || mainMusicAudio.getAttribute("data-track-id") !== track.id;
  activeTrackId = track.id;

  if (changed) {
    mainMusicAudio.src = track.url;
    mainMusicAudio.setAttribute("data-track-id", track.id);
    mainMusicAudio.currentTime = 0;
    mainMusicAudio.load();
  }

  updateMediaSessionMetadata(track);

  if (autoPlay) {
    mainMusicAudio.play().catch(() => {
      isMusicPlaying = false;
      updatePlayerDeckUI();
    });
  } else {
    isMusicPlaying = false;
  }
  updatePlayerDeckUI();
}

function toggleTrackPlay(trackId) {
  if (!mainMusicAudio) return;
  if (activeTrackId === trackId) {
    if (!mainMusicAudio.paused) {
      mainMusicAudio.pause();
    } else {
      stopTrimPreview();
      stopPreviewAudio();
      if (videoPreview && !videoPreview.paused) videoPreview.pause();
      if (mainMusicAudio.ended) mainMusicAudio.currentTime = 0;
      mainMusicAudio.play().catch(() => {});
    }
  } else {
    selectTrackInPlayer(trackId, true);
  }
}

function stepMusicTrack(delta) {
  const sorted = getSortedTracks();
  if (!sorted.length) return;
  const curIdx = sorted.findIndex((t) => t.id === activeTrackId);
  const nextIdx = stepIndexManual(curIdx, sorted.length, delta, playerLoopMode);
  if (nextIdx === null || !sorted[nextIdx]) return;
  selectTrackInPlayer(sorted[nextIdx].id, true);
}

function seekMusicRelative(deltaSec) {
  if (!mainMusicAudio || !activeTrackId) return;
  const track = extractedTracks.find((t) => t.id === activeTrackId);
  const maxDur =
    isFinite(mainMusicAudio.duration) && mainMusicAudio.duration > 0
      ? mainMusicAudio.duration
      : (track && track.duration) || 0;
  const target = Math.max(0, Math.min(maxDur || Infinity, (mainMusicAudio.currentTime || 0) + deltaSec));
  mainMusicAudio.currentTime = target;
  updatePlayerDeckUI();
}

function selectSortField(field) {
  if (playerSortField === field) {
    playerSortAscending = !playerSortAscending;
  } else {
    playerSortField = field;
    playerSortAscending = field === "name"; // Name defaults A->Z; Date & Duration default Desc
  }
  savePlayerPrefs();
  renderLibrary();
}

function toggleSortDirection() {
  playerSortAscending = !playerSortAscending;
  savePlayerPrefs();
  renderLibrary();
}

function cycleLoopMode() {
  if (playerLoopMode === "repeat_all") playerLoopMode = "repeat_one";
  else if (playerLoopMode === "repeat_one") playerLoopMode = "off";
  else playerLoopMode = "repeat_all";
  savePlayerPrefs();
  updatePlayerModeButtonsUI();
}

function toggleShuffleMode() {
  playerShuffleEnabled = !playerShuffleEnabled;
  savePlayerPrefs();
  updatePlayerModeButtonsUI();
}

function probeTrackDuration(track) {
  const probe = new Audio();
  probe.preload = "metadata";
  const cleanup = () => {
    probe.removeAttribute("src");
    probe.load();
  };
  probe.addEventListener("loadedmetadata", () => {
    if (isFinite(probe.duration) && probe.duration > 0) {
      track.duration = probe.duration;
      renderLibrary();
    }
    cleanup();
  });
  probe.addEventListener("error", cleanup);
  probe.src = track.url;
}

function addLocalAudioFilesToLibrary(fileList) {
  const files = Array.from(fileList || []).filter((f) => {
    if (!f || f.size <= 0) return false;
    if (f.type && f.type.startsWith("audio/")) return true;
    return /\.(mp3|m4a|wav|ogg|aac|flac|opus|webm|mp4)$/i.test(f.name || "");
  });
  if (!files.length) return;

  let firstNewId = null;
  const now = Date.now();
  files.forEach((file, idx) => {
    const id = `${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
    const url = URL.createObjectURL(file);
    const extLabel = getExtensionWithDot(file.name).replace(".", "").toUpperCase();
    const track = {
      id,
      filename: file.name || `我的音樂_${idx + 1}.mp3`,
      blob: file,
      url,
      size: file.size,
      note: `本機 ${extLabel} 音訊`,
      duration: 0,
      addedAt: file.lastModified || now + idx,
    };
    extractedTracks.unshift(track);
    if (!firstNewId) firstNewId = id;
    probeTrackDuration(track);
  });

  renderLibrary();
  if (firstNewId && !activeTrackId) {
    selectTrackInPlayer(firstNewId, true);
  }
}

async function loadBirthdayDemoTrack() {
  const existing = extractedTracks.find((t) => t.isBirthdayDemo);
  if (existing) {
    selectTrackInPlayer(existing.id, true);
    return;
  }
  if (loadBirthdayDemoBtn) {
    loadBirthdayDemoBtn.disabled = true;
    loadBirthdayDemoBtn.textContent = "載入中…";
  }
  try {
    const res = await fetch("./happy-birthday-sample.mp4");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const track = {
      id: `demo_${Date.now()}`,
      filename: "祝媽媽 Amy Chung 80 歲生日快樂（賀曲範例）.mp4",
      blob,
      url,
      size: blob.size,
      note: "🎂 80歲生日專屬範例",
      duration: 0,
      addedAt: Date.now(),
      isBirthdayDemo: true,
    };
    extractedTracks.unshift(track);
    probeTrackDuration(track);
    renderLibrary();
    selectTrackInPlayer(track.id, true);
    launchCelebration(40);
  } catch {
    if (loadBirthdayDemoBtn) loadBirthdayDemoBtn.textContent = "載入失敗，請改選本機 MP3";
  } finally {
    if (loadBirthdayDemoBtn) {
      loadBirthdayDemoBtn.disabled = false;
      if (loadBirthdayDemoBtn.textContent === "載入中…") {
        loadBirthdayDemoBtn.textContent = "🎂 載入生日賀曲試聽";
      }
    }
  }
}

function openRenameTrackDialog(track) {
  if (!track) return;
  const ext = getExtensionWithDot(track.filename);
  const stem = stripExt(track.filename);

  if (renameDialog && typeof renameDialog.showModal === "function") {
    renameTargetTrackId = track.id;
    if (renameInput) renameInput.value = stem;
    if (renameExtSuffix) renameExtSuffix.textContent = ext;
    renameDialog.showModal();
    setTimeout(() => {
      if (renameInput) {
        renameInput.focus();
        renameInput.select();
      }
    }, 40);
  } else {
    const entered = window.prompt("修改歌曲名稱：", stem);
    if (entered && entered.trim()) {
      applyRenameTrack(track.id, entered.trim());
    }
  }
}

function applyRenameTrack(trackId, newStem) {
  const track = extractedTracks.find((t) => t.id === trackId);
  if (!track) return;
  const cleaned = sanitizeFilename(newStem);
  if (!cleaned) return;
  const ext = getExtensionWithDot(track.filename);
  track.filename = `${cleaned}${ext}`;
  if (activeTrackId === track.id) {
    updateMediaSessionMetadata(track);
  }
  renderLibrary();
}

function removeTrackFromLibrary(trackId) {
  const target = extractedTracks.find((t) => t.id === trackId);
  if (!target) return;
  if (activeTrackId === trackId) {
    pauseMainMusicPlayer();
    if (mainMusicAudio) {
      mainMusicAudio.removeAttribute("src");
      mainMusicAudio.removeAttribute("data-track-id");
      mainMusicAudio.load();
    }
    activeTrackId = null;
    isMusicPlaying = false;
  }
  if (target.url) {
    try {
      URL.revokeObjectURL(target.url);
    } catch {}
  }
  extractedTracks = extractedTracks.filter((t) => t.id !== trackId);
  renderLibrary();
}

function renderLibrary() {
  const sorted = getSortedTracks();
  const count = sorted.length;

  if (libraryCount) {
    libraryCount.textContent = `共 ${count} 首音樂`;
  }
  if (sortControlBar) {
    sortControlBar.classList.toggle("hidden", count === 0);
  }
  if (libraryEmpty) {
    libraryEmpty.classList.toggle("hidden", count > 0);
  }
  updateSortControlsUI();
  updatePlayerModeButtonsUI();

  if (!libraryList) return;
  libraryList.innerHTML = "";

  if (!count) {
    activeTrackId = null;
    isMusicPlaying = false;
    updatePlayerDeckUI();
    return;
  }

  const canShareFiles =
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function";

  sorted.forEach((track, idx) => {
    const isAct = activeTrackId === track.id;
    const playingThis = isAct && isMusicPlaying;

    const card = document.createElement("article");
    card.className = "audio-card" + (isAct ? " is-active" : "");
    card.dataset.trackId = track.id;

    const durText = track.duration > 0 ? `${fmtTimeShort(track.duration)} · ` : "";
    const statusPillClass = playingThis
      ? "pill pill-ruby track-status-pill"
      : isAct
        ? "pill pill-gold track-status-pill"
        : "pill pill-jade track-status-pill";
    const statusPillText = playingThis ? "♪ 正在播放" : isAct ? "已選取" : "✓ 可播放";

    card.innerHTML = `
      <div class="audio-card-row">
        <button type="button" class="track-play-btn" aria-label="${playingThis ? "暫停此曲" : "播放此曲"}">${playingThis ? SVG_ICON_PAUSE_CARD : SVG_ICON_PLAY_CARD}</button>
        <div class="audio-card-info">
          <div class="audio-card-head">
            <h3 class="audio-title">${idx + 1}. ${escapeHtml(stripExt(track.filename))}</h3>
            <span class="${statusPillClass}">${statusPillText}</span>
          </div>
          <div class="audio-meta">${durText}${fmtBytes(track.size)} · ${escapeHtml(track.note || "MP3 音訊")}</div>
        </div>
      </div>
      <div class="audio-actions">
        <button type="button" class="btn btn-outline btn-sm btn-rename-track">✏️ 更名</button>
        <a class="btn btn-ruby btn-sm" href="${track.url}" download="${escapeHtml(track.filename)}">⬇️ 下載音訊</a>
      </div>
    `;

    const playBtn = card.querySelector(".track-play-btn");
    if (playBtn) {
      playBtn.addEventListener("click", () => toggleTrackPlay(track.id));
    }

    const renameBtn = card.querySelector(".btn-rename-track");
    if (renameBtn) {
      renameBtn.addEventListener("click", () => openRenameTrackDialog(track));
    }

    const actions = card.querySelector(".audio-actions");
    if (canShareFiles && track.blob) {
      try {
        const shareFile = new File([track.blob], track.filename, {
          type: track.blob.type || "audio/mpeg",
        });
        if (navigator.canShare({ files: [shareFile] })) {
          const shareBtn = document.createElement("button");
          shareBtn.type = "button";
          shareBtn.className = "btn btn-gold btn-sm";
          shareBtn.textContent = "📤 分享音訊";
          shareBtn.addEventListener("click", async () => {
            try {
              await navigator.share({
                title: track.filename,
                text: "來自「给妈妈Amy Chung的生日礼物」的音樂",
                files: [shareFile],
              });
            } catch {}
          });
          actions.appendChild(shareBtn);
        }
      } catch {}
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-outline btn-sm";
    delBtn.textContent = "移除";
    delBtn.addEventListener("click", () => removeTrackFromLibrary(track.id));
    actions.appendChild(delBtn);

    libraryList.appendChild(card);
  });

  updatePlayerDeckUI();
}

function initMusicPlayer() {
  loadPlayerPrefs();
  updateSortControlsUI();
  updatePlayerModeButtonsUI();

  sortPillButtons.forEach((btn) => {
    btn.addEventListener("click", () => selectSortField(btn.dataset.sort));
  });
  if (sortDirBtn) sortDirBtn.addEventListener("click", toggleSortDirection);

  if (playAllBtn) {
    playAllBtn.addEventListener("click", () => {
      const sorted = getSortedTracks();
      if (sorted.length) selectTrackInPlayer(sorted[0].id, true);
    });
  }
  if (addAudioBtn && playerFileInput) {
    addAudioBtn.addEventListener("click", () => playerFileInput.click());
  }
  if (emptyAddAudioBtn && playerFileInput) {
    emptyAddAudioBtn.addEventListener("click", () => playerFileInput.click());
  }
  if (loadBirthdayDemoBtn) {
    loadBirthdayDemoBtn.addEventListener("click", loadBirthdayDemoTrack);
  }
  if (playerFileInput) {
    playerFileInput.addEventListener("change", () => {
      if (playerFileInput.files && playerFileInput.files.length) {
        addLocalAudioFilesToLibrary(playerFileInput.files);
        playerFileInput.value = "";
      }
    });
  }

  // Drag & Drop local MP3s directly onto the music player panel
  if (librarySection) {
    ["dragenter", "dragover"].forEach((ev) => {
      librarySection.addEventListener(ev, (e) => {
        e.preventDefault();
        librarySection.classList.add("drag-over");
      });
    });
    ["dragleave", "drop"].forEach((ev) => {
      librarySection.addEventListener(ev, (e) => {
        e.preventDefault();
        librarySection.classList.remove("drag-over");
      });
    });
    librarySection.addEventListener("drop", (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        addLocalAudioFilesToLibrary(e.dataTransfer.files);
      }
    });
  }

  // Transport controls
  if (playerPlayPauseBtn) {
    playerPlayPauseBtn.addEventListener("click", () => {
      if (activeTrackId) {
        toggleTrackPlay(activeTrackId);
      } else {
        const sorted = getSortedTracks();
        if (sorted.length) selectTrackInPlayer(sorted[0].id, true);
      }
    });
  }
  if (playerPrevBtn) playerPrevBtn.addEventListener("click", () => stepMusicTrack(-1));
  if (playerNextBtn) playerNextBtn.addEventListener("click", () => stepMusicTrack(1));
  if (playerRewBtn) playerRewBtn.addEventListener("click", () => seekMusicRelative(-10));
  if (playerFwdBtn) playerFwdBtn.addEventListener("click", () => seekMusicRelative(10));
  if (playerLoopBtn) playerLoopBtn.addEventListener("click", cycleLoopMode);
  if (playerShuffleBtn) playerShuffleBtn.addEventListener("click", toggleShuffleMode);

  // Seek slider interactions
  if (playerSeekSlider && mainMusicAudio) {
    const startSeek = () => {
      isSeekingPlayer = true;
    };
    const commitSeek = () => {
      const val = parseFloat(playerSeekSlider.value);
      if (isFinite(val)) {
        mainMusicAudio.currentTime = val;
      }
      isSeekingPlayer = false;
      updatePlayerDeckUI();
    };
    playerSeekSlider.addEventListener("pointerdown", startSeek);
    playerSeekSlider.addEventListener("mousedown", startSeek);
    playerSeekSlider.addEventListener("touchstart", startSeek, { passive: true });
    playerSeekSlider.addEventListener("input", () => {
      const val = parseFloat(playerSeekSlider.value);
      if (playerCurrentTime && isFinite(val)) {
        playerCurrentTime.textContent = fmtTimeShort(val);
      }
    });
    playerSeekSlider.addEventListener("change", commitSeek);
    playerSeekSlider.addEventListener("pointerup", commitSeek);
  }

  // Unified HTMLAudioElement events
  if (mainMusicAudio) {
    mainMusicAudio.addEventListener("play", () => {
      isMusicPlaying = true;
      updatePlayerDeckUI();
    });
    mainMusicAudio.addEventListener("pause", () => {
      isMusicPlaying = false;
      updatePlayerDeckUI();
    });
    const syncDuration = () => {
      if (isFinite(mainMusicAudio.duration) && mainMusicAudio.duration > 0) {
        const track = extractedTracks.find((t) => t.id === activeTrackId);
        if (track && (!track.duration || Math.abs(track.duration - mainMusicAudio.duration) > 0.5)) {
          track.duration = mainMusicAudio.duration;
          renderLibrary();
          return;
        }
      }
      updatePlayerDeckUI();
    };
    mainMusicAudio.addEventListener("loadedmetadata", syncDuration);
    mainMusicAudio.addEventListener("durationchange", syncDuration);
    mainMusicAudio.addEventListener("timeupdate", () => {
      if (isSeekingPlayer) return;
      const cur = mainMusicAudio.currentTime || 0;
      const dur = isFinite(mainMusicAudio.duration) && mainMusicAudio.duration > 0 ? mainMusicAudio.duration : 0;
      if (playerSeekSlider && dur > 0) {
        playerSeekSlider.max = String(dur);
        playerSeekSlider.value = String(Math.min(cur, dur));
      }
      if (playerCurrentTime) playerCurrentTime.textContent = fmtTimeShort(cur);
      if (playerTotalTime && dur > 0) playerTotalTime.textContent = fmtTimeShort(dur);
    });
    mainMusicAudio.addEventListener("ended", () => {
      const sorted = getSortedTracks();
      const curIdx = sorted.findIndex((t) => t.id === activeTrackId);
      const nextIdx = nextIndexOnTrackEnd(curIdx, sorted.length, playerLoopMode, playerShuffleEnabled);
      if (nextIdx !== null && sorted[nextIdx]) {
        if (nextIdx === curIdx) {
          mainMusicAudio.currentTime = 0;
          mainMusicAudio.play().catch(() => {});
        } else {
          selectTrackInPlayer(sorted[nextIdx].id, true);
        }
      } else {
        isMusicPlaying = false;
        mainMusicAudio.currentTime = 0;
        updatePlayerDeckUI();
      }
    });
  }

  // Media Session controls (lock screen & Bluetooth headset integration)
  if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", () => {
        if (activeTrackId) toggleTrackPlay(activeTrackId);
      });
      navigator.mediaSession.setActionHandler("pause", () => pauseMainMusicPlayer());
      navigator.mediaSession.setActionHandler("previoustrack", () => stepMusicTrack(-1));
      navigator.mediaSession.setActionHandler("nexttrack", () => stepMusicTrack(1));
      navigator.mediaSession.setActionHandler("seekbackward", () => seekMusicRelative(-10));
      navigator.mediaSession.setActionHandler("seekforward", () => seekMusicRelative(10));
    } catch {}
  }

  // Rename Dialog handlers
  if (renameCancelBtn && renameDialog) {
    renameCancelBtn.addEventListener("click", () => {
      renameTargetTrackId = null;
      renameDialog.close();
    });
  }
  if (renameForm && renameDialog) {
    renameForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = renameInput ? renameInput.value.trim() : "";
      if (renameTargetTrackId && val) {
        applyRenameTrack(renameTargetTrackId, val);
      }
      renameTargetTrackId = null;
      renameDialog.close();
    });
  }

  // Prevent overlap when studio video preview plays
  if (videoPreview) {
    videoPreview.addEventListener("play", () => pauseMainMusicPlayer());
  }

  renderLibrary();
}

// ==========================================================================
// 10. Smart Music Identification & Chinese Filename Suggestion Engine
//     (Acoustic Fingerprint AudD + Optional Gemini AI Audio + Embedded Tags
//      + Apple iTunes Taiwan Catalog + Wikidata zh-Hant Chinese Resolver)
// ==========================================================================
const LS_SMART_KEYS = "video2audio-smart-keys-v1";

function loadSmartKeys() {
  try {
    const saved = JSON.parse(localStorage.getItem(LS_SMART_KEYS) || "{}");
    if (geminiKeyInput && saved.geminiKey) geminiKeyInput.value = saved.geminiKey;
    if (auddTokenInput && saved.auddToken) auddTokenInput.value = saved.auddToken;
  } catch {}
}

function saveSmartKeys() {
  try {
    localStorage.setItem(
      LS_SMART_KEYS,
      JSON.stringify({
        geminiKey: (geminiKeyInput && geminiKeyInput.value || "").trim(),
        auddToken: (auddTokenInput && auddTokenInput.value || "").trim(),
      })
    );
  } catch {}
}

if (geminiKeyInput) geminiKeyInput.addEventListener("change", saveSmartKeys);
if (auddTokenInput) auddTokenInput.addEventListener("change", saveSmartKeys);

function setSmartStatus(kind, html) {
  smartStatus.className = `smart-status ${kind}`;
  smartStatus.innerHTML = html;
  smartStatus.classList.remove("hidden");
}

function clearSmartNamingUI() {
  smartStatus.classList.add("hidden");
  smartStatus.innerHTML = "";
  suggestionsList.classList.add("hidden");
  suggestionsList.innerHTML = "";
  if (songSearchInput) songSearchInput.value = "";
}

function stopPreviewAudio() {
  if (previewAudioEl) {
    try {
      previewAudioEl.pause();
    } catch {}
    previewAudioEl = null;
  }
  previewPlayingUrl = "";
  document.querySelectorAll(".btn-preview-song").forEach((b) => {
    b.textContent = "▶ 試聽";
  });
}

function togglePreviewSong(url, btn) {
  if (!url) return;
  if (previewPlayingUrl === url && previewAudioEl && !previewAudioEl.paused) {
    stopPreviewAudio();
    return;
  }
  stopPreviewAudio();
  pauseMainMusicPlayer();
  previewAudioEl = new Audio(url);
  previewPlayingUrl = url;
  btn.textContent = "⏹ 停止";
  previewAudioEl.onended = () => stopPreviewAudio();
  previewAudioEl.onerror = () => stopPreviewAudio();
  previewAudioEl.play().catch(() => stopPreviewAudio());
}

function hasChineseChars(str) {
  return /[\u4e00-\u9fff]/.test(str || "");
}

// Built-in beloved birthday & classic song Chinese dictionary for instant localization
const CLASSIC_CHINESE_SONGS = [
  {
    match: /happy\s*80th?\s*birthday.*amy|amy\s*chung.*birthday/i,
    zhName: "祝媽媽 Amy Chung 80 歲生日快樂",
    artist: "80歲生日賀曲",
    note: "12月5日八秩華誕專屬生日歌",
  },
  {
    match: /happy\s*birthday|birthday\s*song|祝你生日快樂|生日快樂歌/i,
    zhName: "祝你生日快樂（生日快樂歌）",
    artist: "經典生日賀曲",
    note: "經典生日快樂旋律",
  },
  {
    match: /moon\s*represents?\s*my\s*heart|yue\s*liang\s*dai\s*biao|月亮代表我的心/i,
    zhName: "月亮代表我的心 - 鄧麗君",
    artist: "鄧麗君",
    note: "經典華語金曲",
  },
  {
    match: /tian\s*mi\s*mi|甜蜜蜜/i,
    zhName: "甜蜜蜜 - 鄧麗君",
    artist: "鄧麗君",
    note: "經典華語金曲",
  },
  {
    match: /xiao\s*cheng\s*gu\s*shi|小城故事/i,
    zhName: "小城故事 - 鄧麗君",
    artist: "鄧麗君",
    note: "經典華語金曲",
  },
  {
    match: /wo\s*zhi\s*zai\s*hu\s*ni|我只在乎你/i,
    zhName: "我只在乎你 - 鄧麗君",
    artist: "鄧麗君",
    note: "經典華語金曲",
  },
  {
    match: /yi\s*jian\s*mei|一剪梅/i,
    zhName: "一剪梅 - 費玉清",
    artist: "費玉清",
    note: "經典華語金曲",
  },
  {
    match: /amazing\s*grace/i,
    zhName: "奇異恩典（Amazing Grace）",
    artist: "經典聖詩",
    note: "經典名曲中文譯名",
  },
  {
    match: /yesterday\s*once\s*more/i,
    zhName: "昨日重現（Yesterday Once More）- 木匠兄妹",
    artist: "木匠兄妹",
    note: "西洋經典中文譯名",
  },
  {
    match: /my\s*heart\s*will\s*go\s*on/i,
    zhName: "我心永恆（My Heart Will Go On）- 席琳狄翁",
    artist: "席琳狄翁",
    note: "西洋經典中文譯名",
  },
  {
    match: /canon\s*in\s*d|pachelbel.*canon/i,
    zhName: "帕海貝爾卡農（Canon in D）",
    artist: "古典名曲",
    note: "古典名曲中文譯名",
  },
  {
    match: /auld\s*lang\s*syne/i,
    zhName: "友誼萬歲（驪歌）",
    artist: "經典民謠",
    note: "經典民謠中文譯名",
  },
  {
    match: /fly\s*me\s*to\s*the\s*moon/i,
    zhName: "帶我飛向月球（Fly Me to the Moon）",
    artist: "經典爵士",
    note: "經典英文名曲中文譯名",
  },
  {
    match: /over\s*the\s*rainbow/i,
    zhName: "彩虹之上（Over the Rainbow）",
    artist: "經典電影名曲",
    note: "經典電影名曲中文譯名",
  },
  {
    match: /what\s*a\s*wonderful\s*world/i,
    zhName: "多美好的世界（What a Wonderful World）",
    artist: "路易阿姆斯壯",
    note: "經典名曲中文譯名",
  },
];

function matchClassicChineseHints(text) {
  if (!text) return [];
  const hits = [];
  for (const entry of CLASSIC_CHINESE_SONGS) {
    if (entry.match.test(text)) {
      hits.push({
        suggestedName: entry.zhName,
        title: entry.zhName,
        artist: entry.artist,
        source: "🎂 經典中文曲名推薦",
        badgeClass: "badge-gold",
        subtitle: entry.note,
        artwork: "",
        previewUrl: "",
      });
    }
  }
  return hits;
}

// Clean noisy camera filenames & video suffixes to extract searchable song hints
function cleanQueryHint(rawName) {
  if (!rawName) return "";
  let s = stripExt(rawName);
  // Ignore meaningless auto-generated camera / LINE / WhatsApp filenames
  if (/^(IMG|VID|MOV|MVI|DSC|PXL|WP|VIDEO|AUDIO|REC|RECORDING|LINE_MOVIE|WhatsApp\s*Video|Screen_?Recording|RPReplay)[_\-\s0-9]*$/i.test(s)) {
    return "";
  }
  s = s
    .replace(/\[[^\]]*(official|mv|hd|4k|1080p|720p|lyrics?|audio|video|full|hq|live|sub|繁體|歌詞|高音質)[^\]]*\]/gi, " ")
    .replace(/\([^)]*(official|mv|hd|4k|1080p|720p|lyrics?|audio|video|full|hq)[^)]*\)/gi, " ")
    .replace(/\b(official\s*music\s*video|official\s*video|official\s*audio|music\s*video|lyric\s*video|1080p|720p|4k|hd|hq|sample|clip|demo)\b/gi, " ")
    .replace(/[_\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^\d{4,}$/.test(s)) return "";
  return s;
}

// Fast binary scanner for embedded MP4/MOV (©nam / ©ART) and MP3 ID3v2 (TIT2 / TPE1) tags
async function extractEmbeddedMediaMeta(file) {
  const result = { title: "", artist: "", album: "" };
  try {
    const SLICE = 384 * 1024;
    const chunks = [];
    chunks.push(new Uint8Array(await file.slice(0, Math.min(file.size, SLICE)).arrayBuffer()));
    if (file.size > SLICE) {
      chunks.push(new Uint8Array(await file.slice(Math.max(SLICE, file.size - SLICE), file.size).arrayBuffer()));
    }

    const utf8 = new TextDecoder("utf-8", { fatal: false });

    // 1. Parse ID3v2 header if present at start of file
    const head = chunks[0];
    if (head.length > 20 && head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
      const size =
        ((head[6] & 0x7f) << 21) |
        ((head[7] & 0x7f) << 14) |
        ((head[8] & 0x7f) << 7) |
        (head[9] & 0x7f);
      const limit = Math.min(head.length, 10 + size);
      let pos = 10;
      const majorVer = head[3];
      while (pos + 10 < limit) {
        const fid = String.fromCharCode(head[pos], head[pos + 1], head[pos + 2], head[pos + 3]);
        if (!/^[A-Z0-9]{4}$/.test(fid)) break;
        const fsize =
          majorVer === 4
            ? ((head[pos + 4] & 0x7f) << 21) | ((head[pos + 5] & 0x7f) << 14) | ((head[pos + 6] & 0x7f) << 7) | (head[pos + 7] & 0x7f)
            : (head[pos + 4] << 24) | (head[pos + 5] << 16) | (head[pos + 6] << 8) | head[pos + 7];
        if (fsize <= 0 || pos + 10 + fsize > limit) break;
        if (fid === "TIT2" || fid === "TPE1" || fid === "TALB") {
          const enc = head[pos + 10];
          const raw = head.subarray(pos + 11, pos + 10 + fsize);
          let val = "";
          if (enc === 3) val = utf8.decode(raw);
          else if (enc === 1 || enc === 2) {
            const isLe = enc === 1 && raw.length >= 2 && raw[0] === 0xff && raw[1] === 0xfe;
            val = new TextDecoder(isLe ? "utf-16le" : "utf-16be", { fatal: false }).decode(
              raw.length >= 2 && ((raw[0] === 0xff && raw[1] === 0xfe) || (raw[0] === 0xfe && raw[1] === 0xff))
                ? raw.subarray(2)
                : raw
            );
          } else {
            val = new TextDecoder("iso-8859-1").decode(raw);
          }
          val = val.replace(/\0+/g, "").trim();
          if (fid === "TIT2" && val) result.title = val;
          if (fid === "TPE1" && val) result.artist = val;
          if (fid === "TALB" && val) result.album = val;
        }
        pos += 10 + fsize;
      }
    }

    // 2. Scan MP4/MOV atoms for ©nam, ©ART, ©alb -> nested "data" box
    const targets = [
      { key: "title", bytes: [0xa9, 0x6e, 0x61, 0x6d] }, // ©nam
      { key: "artist", bytes: [0xa9, 0x41, 0x52, 0x54] }, // ©ART
      { key: "album", bytes: [0xa9, 0x61, 0x6c, 0x62] }, // ©alb
    ];
    for (const buf of chunks) {
      for (const t of targets) {
        if (result[t.key]) continue;
        for (let i = 0; i < buf.length - 24; i++) {
          if (
            buf[i] === t.bytes[0] &&
            buf[i + 1] === t.bytes[1] &&
            buf[i + 2] === t.bytes[2] &&
            buf[i + 3] === t.bytes[3]
          ) {
            // Look ahead up to 16 bytes for "data"
            for (let j = i + 4; j < Math.min(buf.length - 12, i + 20); j++) {
              if (buf[j] === 0x64 && buf[j + 1] === 0x61 && buf[j + 2] === 0x74 && buf[j + 3] === 0x61) {
                const atomSize =
                  (buf[j - 4] << 24) | (buf[j - 3] << 16) | (buf[j - 2] << 8) | buf[j - 1];
                const textStart = j + 12; // skip "data"(4) + type(4) + locale(4)
                const textLen = atomSize - 16;
                if (textLen > 0 && textLen < 512 && textStart + textLen <= buf.length) {
                  const val = utf8.decode(buf.subarray(textStart, textStart + textLen)).replace(/\0+/g, "").trim();
                  if (val) result[t.key] = val;
                }
                break;
              }
            }
          }
        }
      }
    }
  } catch {}
  return result;
}

// Query Apple iTunes Taiwan Store (CORS *, free, official Traditional Chinese catalog!)
async function searchItunesTaiwan(term, limit = 6) {
  const q = (term || "").trim();
  if (!q) return [];
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&country=tw&lang=zh_tw&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.results || []).map((r) => ({
    trackName: (r.trackName || "").trim(),
    artistName: (r.artistName || "").trim(),
    collectionName: (r.collectionName || "").trim(),
    artwork: (r.artworkUrl100 || r.artworkUrl60 || "").replace("http://", "https://"),
    previewUrl: (r.previewUrl || "").replace("http://", "https://"),
    releaseYear: r.releaseDate ? String(r.releaseDate).slice(0, 4) : "",
  }));
}

// Query Wikidata for authentic Traditional Chinese (zh-tw / zh-hant) title of a song
async function lookupWikidataChineseTitle(term) {
  const q = (term || "").trim();
  if (!q || hasChineseChars(q)) return null;
  try {
    const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&format=json&limit=5&origin=*`;
    const sRes = await fetch(searchUrl);
    if (!sRes.ok) return null;
    const sData = await sRes.json();
    const candidates = (sData.search || []).filter((item) => {
      const desc = (item.description || "").toLowerCase();
      return /song|single|ballad|melody|composition|hymn|anthem|piece|music|aria|lullaby|carol/.test(desc);
    });
    const pick = candidates[0] || (sData.search && sData.search[0]);
    if (!pick || !pick.id) return null;

    const entUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(pick.id)}&props=labels&languages=zh-tw|zh-hant|zh-hk|zh|zh-cn&format=json&origin=*`;
    const eRes = await fetch(entUrl);
    if (!eRes.ok) return null;
    const eData = await eRes.json();
    const labels = eData.entities && eData.entities[pick.id] && eData.entities[pick.id].labels;
    if (!labels) return null;
    const chosen = labels["zh-tw"] || labels["zh-hant"] || labels["zh-hk"] || labels["zh"] || labels["zh-cn"];
    return chosen && chosen.value && hasChineseChars(chosen.value) ? chosen.value.trim() : null;
  } catch {
    return null;
  }
}

// Extract a ~12s 16kHz mono WAV snippet (~380 KB) for acoustic identification
async function extractAudioSnippetForId(item) {
  const clipDur = 12;
  const startHint =
    item.duration > 20
      ? Math.max(trimStart, Math.min(item.duration - clipDur, trimStart + Math.min(12, (trimEnd - trimStart) * 0.2)))
      : trimStart || 0;

  // Fast path: Web Audio API decode (works in ~0.2s without waiting for ffmpeg.wasm)
  if (item.file.size <= 45 * 1024 * 1024) {
    try {
      const buf = await item.file.arrayBuffer();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(buf);
      await ctx.close();

      const start = Math.max(0, Math.min(startHint, Math.max(0, decoded.duration - 2)));
      const dur = Math.min(clipDur, Math.max(1, decoded.duration - start));
      const targetSr = 16000;
      const offline = new OfflineAudioContext(1, Math.ceil(dur * targetSr), targetSr);
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(offline.destination);
      src.start(0, start, dur);
      const rendered = await offline.startRendering();
      return { blob: encodeWavFromAudioBuffer(rendered), mime: "audio/wav", ext: "wav" };
    } catch {}
  }

  // Fallback path for large or exotic containers: ffmpeg.wasm 12s 64kbps mono MP3 (~96 KB)
  const ff = await ensureFfmpeg();
  const extMatch = (item.name || "").match(/\.([A-Za-z0-9]+)$/);
  const inExt = extMatch ? extMatch[1].toLowerCase() : "mp4";
  const inFile = `id_in_${Date.now()}.${inExt}`;
  const outFile = `id_clip_${Date.now()}.mp3`;
  try {
    await ff.writeFile(inFile, new Uint8Array(await item.file.arrayBuffer()));
    const code = await ff.exec([
      "-ss", String(startHint.toFixed(1)),
      "-i", inFile,
      "-t", String(clipDur),
      "-vn", "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "64k",
      outFile,
    ]);
    if (code !== 0) throw new Error("無法擷取辨識音訊片段");
    const bytes = await ff.readFile(outFile);
    return { blob: new Blob([bytes.buffer], { type: "audio/mpeg" }), mime: "audio/mpeg", ext: "mp3" };
  } finally {
    try { await ff.deleteFile(inFile); } catch {}
    try { await ff.deleteFile(outFile); } catch {}
  }
}

// Layer 1: AudD.io Acoustic Fingerprint Recognition
async function identifyWithAudD(clip) {
  const token = (auddTokenInput && auddTokenInput.value || "").trim() || "test";
  const form = new FormData();
  form.append("api_token", token);
  form.append("return", "apple_music");
  form.append("file", clip.blob, `snippet.${clip.ext}`);

  const res = await fetch("https://api.audd.io/", { method: "POST", body: form });
  if (!res.ok) return null;
  const data = await res.json();
  if (data.status === "success" && data.result && data.result.title) {
    return {
      title: data.result.title,
      artist: data.result.artist || "",
      album: data.result.album || "",
      appleMusic: data.result.apple_music || null,
    };
  }
  return null;
}

// Layer 2: Optional Gemini 2.5 Flash Multimodal Audio Listening
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const s = String(reader.result || "");
      resolve(s.includes(",") ? s.split(",")[1] : s);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function identifyWithGemini(clip, apiKey) {
  const b64 = await blobToBase64(clip.blob);
  const model = "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt =
    "請仔細聆聽這段音訊片段，辨識它可能是哪一首歌曲、演奏曲或旋律。" +
    "請僅回傳純 JSON（不要 markdown 圍欄），格式為：" +
    '{"zhTitle":"繁體中文歌名（若是外文歌請給出台灣常用中文譯名）","zhArtist":"歌手或演奏者中文名（若無法確定請留空）","originalTitle":"原曲名","note":"簡短說明（例如曲風、樂器或特色，15字內）","suggestions":["最推薦的繁體中文存檔檔名1","備選繁體中文檔名2"]}';

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: clip.mime, data: b64 } },
          ],
        },
      ],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
  const data = await res.json();
  if (window.ShengkaeApiUsage && typeof window.ShengkaeApiUsage.recordGemini === "function") {
    try {
      window.ShengkaeApiUsage.recordGemini("video2audio", model, data.usageMetadata || {});
    } catch {}
  }
  const text =
    data.candidates &&
    data.candidates[0] &&
    data.candidates[0].content &&
    data.candidates[0].content.parts &&
    data.candidates[0].content.parts[0] &&
    data.candidates[0].content.parts[0].text;
  if (!text) return null;
  const parsed = JSON.parse(text.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim());
  return parsed;
}

// Build clean Traditional Chinese filename suggestions from an iTunes TW result
async function buildSuggestionsFromItunes(results, sourceLabel, badgeClass = "badge-jade") {
  const out = [];
  for (const r of results.slice(0, 6)) {
    let zhTitle = r.trackName;
    let zhArtist = r.artistName;
    let subtitle = [r.artistName, r.collectionName, r.releaseYear].filter(Boolean).join(" · ");
    let zhScore = hasChineseChars(zhTitle) ? 2 : hasChineseChars(zhArtist) ? 1 : 0;

    // If iTunes returned an English title, try quick classic dictionary or Wikidata zh-Hant translation
    if (!hasChineseChars(zhTitle)) {
      const classic = matchClassicChineseHints(`${zhTitle} ${zhArtist}`);
      if (classic.length) {
        out.push({
          suggestedName: classic[0].suggestedName,
          title: classic[0].title,
          artist: classic[0].artist || zhArtist,
          source: sourceLabel,
          badgeClass,
          subtitle: `${r.trackName} · ${subtitle}`,
          artwork: r.artwork,
          previewUrl: r.previewUrl,
          _zhScore: 3,
        });
        continue;
      }
      const wikiZh = await lookupWikidataChineseTitle(zhTitle);
      if (wikiZh) {
        zhTitle = `${wikiZh}（${r.trackName}）`;
        zhScore = 2;
      }
    }

    const combined = zhArtist ? `${zhTitle} - ${zhArtist}` : zhTitle;
    out.push({
      suggestedName: sanitizeFilename(combined),
      title: zhTitle,
      artist: zhArtist,
      source: sourceLabel,
      badgeClass,
      subtitle: subtitle || "Apple Music 台灣曲庫",
      artwork: r.artwork,
      previewUrl: r.previewUrl,
      _zhScore: zhScore,
    });
  }
  // Prefer results with Chinese song titles first
  out.sort((a, b) => (b._zhScore || 0) - (a._zhScore || 0));
  return out;
}

function dedupeSuggestions(list) {
  const seen = new Set();
  const out = [];
  for (const s of list) {
    const key = sanitizeFilename(s.suggestedName).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

function applySuggestedName(suggestedName, artist = "", cardEl = null) {
  const clean = sanitizeFilename(suggestedName);
  outputNameInput.value = clean;
  identifiedMeta = { title: clean, artist: artist || "" };

  filenameWrap.classList.remove("applied-flash");
  void filenameWrap.offsetWidth;
  filenameWrap.classList.add("applied-flash");
  setTimeout(() => filenameWrap.classList.remove("applied-flash"), 1400);

  document.querySelectorAll(".suggestion-card").forEach((c) => {
    c.classList.toggle("is-applied", c === cardEl);
  });
  setSmartStatus(
    "success",
    `✅ 已套用中文檔名：「<strong>${escapeHtml(clean)}.${escapeHtml(selectedFormat)}</strong>」` +
      (artist ? `（歌手／來源：${escapeHtml(artist)}）` : "") +
      "，儲存 MP3 時將自動寫入歌曲標題！"
  );
}

function renderSuggestions(suggestions, autoApplyTop = false) {
  const unique = dedupeSuggestions(suggestions);
  suggestionsList.innerHTML = "";
  if (!unique.length) {
    suggestionsList.classList.add("hidden");
    return;
  }

  let firstCard = null;
  unique.slice(0, 6).forEach((s, idx) => {
    const card = document.createElement("div");
    card.className = "suggestion-card";

    if (s.artwork) {
      const img = document.createElement("img");
      img.src = s.artwork;
      img.alt = s.title || s.suggestedName;
      img.className = "suggestion-art";
      img.onerror = () => {
        const ph = document.createElement("div");
        ph.className = "suggestion-art";
        ph.textContent = "🎵";
        img.replaceWith(ph);
      };
      card.appendChild(img);
    } else {
      const ph = document.createElement("div");
      ph.className = "suggestion-art";
      ph.setAttribute("aria-hidden", "true");
      ph.textContent = idx === 0 ? "🎼" : "🎵";
      card.appendChild(ph);
    }

    const info = document.createElement("div");
    info.className = "suggestion-info";
    info.innerHTML = `
      <div class="suggestion-name">${escapeHtml(s.suggestedName)}</div>
      <div class="suggestion-meta">
        <span class="suggestion-badge ${escapeHtml(s.badgeClass || "")}">${escapeHtml(s.source)}</span>
        ${s.subtitle ? `<span>${escapeHtml(s.subtitle)}</span>` : ""}
      </div>
    `;
    card.appendChild(info);

    const actions = document.createElement("div");
    actions.className = "suggestion-actions";

    if (s.previewUrl) {
      const prevBtn = document.createElement("button");
      prevBtn.type = "button";
      prevBtn.className = "btn btn-outline btn-sm btn-preview-song";
      prevBtn.textContent = "▶ 試聽";
      prevBtn.title = "試聽曲庫 30 秒片段確認是否為同一首歌";
      prevBtn.addEventListener("click", () => togglePreviewSong(s.previewUrl, prevBtn));
      actions.appendChild(prevBtn);
    }

    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.className = "btn btn-subtle btn-sm btn-apply-name";
    applyBtn.textContent = "✓ 套用檔名";
    applyBtn.addEventListener("click", () => applySuggestedName(s.suggestedName, s.artist, card));
    actions.appendChild(applyBtn);

    card.appendChild(actions);
    suggestionsList.appendChild(card);
    if (idx === 0) firstCard = card;
  });

  suggestionsList.classList.remove("hidden");
  if (autoApplyTop && unique[0] && firstCard) {
    applySuggestedName(unique[0].suggestedName, unique[0].artist, firstCard);
  }
}

// Fast offline pre-scan when a file is loaded (embedded tags + classic song hints)
async function quickPreScanChineseName(item) {
  if (!item || !item.file) return;
  const meta = await extractEmbeddedMediaMeta(item.file);
  item.embeddedMeta = meta;
  const rawHint = [meta.title, meta.artist, cleanQueryHint(item.name)].filter(Boolean).join(" ");
  const cleanSearch = cleanQueryHint(meta.title || item.name);
  if (cleanSearch && songSearchInput) {
    songSearchInput.value = cleanSearch;
  }

  const quickHits = matchClassicChineseHints(rawHint);
  if (meta.title && hasChineseChars(meta.title)) {
    quickHits.unshift({
      suggestedName: meta.artist ? `${meta.title} - ${meta.artist}` : meta.title,
      title: meta.title,
      artist: meta.artist,
      source: "🏷️ 影片內嵌中文曲名",
      badgeClass: "badge-jade",
      subtitle: "直接讀取自影片中繼資料",
      artwork: "",
      previewUrl: "",
    });
  }

  if (quickHits.length) {
    setSmartStatus(
      "info",
      "✨ 已根據影片資訊偵測到推薦中文檔名，可直接點擊「套用檔名」，或點上方「🎧 聆聽並辨識曲名」進行線上搜歌！"
    );
    renderSuggestions(quickHits, false);
  }
}

// Full 4-layer Music Identification ("🎧 聆聽並辨識曲名")
async function runFullMusicIdentification() {
  const item = queue[activeIndex];
  if (!item || identifyingMusic) return;
  identifyingMusic = true;
  identifyMusicBtn.disabled = true;
  identifyMusicBtn.textContent = "🎧 正在聆聽辨識…";
  stopPreviewAudio();

  const suggestions = [];
  let acousticMatched = false;

  try {
    // Step 1: Extract 12-second audio clip
    setSmartStatus("info", "🎵 步驟 1/3：正在擷取約 12 秒音訊片段以辨識旋律與歌聲…");
    let clip = null;
    try {
      clip = await extractAudioSnippetForId(item);
    } catch {}

    // Step 2a: AudD Acoustic Fingerprint Recognition
    if (clip) {
      setSmartStatus("info", "🎧 步驟 2/3：正在透過音樂指紋曲庫聆聽辨識曲名…");
      try {
        const auddHit = await identifyWithAudD(clip);
        if (auddHit) {
          acousticMatched = true;
          const query = [auddHit.title, auddHit.artist].filter(Boolean).join(" ");
          setSmartStatus("info", `🎯 辨識到原曲「${escapeHtml(query)}」，正在查詢繁體中文歌名…`);
          const itunesHits = await searchItunesTaiwan(query, 4);
          if (itunesHits.length) {
            suggestions.push(...(await buildSuggestionsFromItunes(itunesHits, "🎧 聽歌辨識・中文曲名", "badge-jade")));
          }
          // Also add Wikidata zh-Hant translation if original is non-Chinese
          if (!hasChineseChars(auddHit.title)) {
            const wikiZh = await lookupWikidataChineseTitle(auddHit.title);
            if (wikiZh) {
              suggestions.unshift({
                suggestedName: auddHit.artist ? `${wikiZh} - ${auddHit.artist}` : wikiZh,
                title: wikiZh,
                artist: auddHit.artist,
                source: "🎧 聽歌辨識・中文譯名",
                badgeClass: "badge-jade",
                subtitle: `原曲：${auddHit.title}${auddHit.artist ? " / " + auddHit.artist : ""}`,
                artwork: "",
                previewUrl: "",
              });
            }
          }
          // Fallback raw AudD match if nothing else localized it
          suggestions.push({
            suggestedName: auddHit.artist ? `${auddHit.title} - ${auddHit.artist}` : auddHit.title,
            title: auddHit.title,
            artist: auddHit.artist,
            source: "🎧 聽歌辨識",
            badgeClass: "badge-jade",
            subtitle: auddHit.album || "AudD 音訊指紋辨識",
            artwork: "",
            previewUrl: "",
          });
        }
      } catch {}
    }

    // Step 2b: Optional Gemini Multimodal Audio Listening (if user entered Gemini API Key)
    const geminiKey = (geminiKeyInput && geminiKeyInput.value || "").trim();
    if (clip && geminiKey) {
      setSmartStatus("info", "🤖 步驟 2/3：正在請 Gemini AI 直接聆聽樂曲並推薦中文檔名…");
      try {
        const gem = await identifyWithGemini(clip, geminiKey);
        if (gem && (gem.zhTitle || (gem.suggestions && gem.suggestions.length))) {
          acousticMatched = true;
          const names = Array.isArray(gem.suggestions) && gem.suggestions.length
            ? gem.suggestions
            : [gem.zhArtist ? `${gem.zhTitle} - ${gem.zhArtist}` : gem.zhTitle];
          names.forEach((n, idx) => {
            if (!n) return;
            suggestions.push({
              suggestedName: sanitizeFilename(n),
              title: gem.zhTitle || n,
              artist: gem.zhArtist || "",
              source: idx === 0 ? "🤖 AI 聽歌推薦中文檔名" : "🤖 AI 備選中文檔名",
              badgeClass: "badge-gold",
              subtitle: [gem.originalTitle, gem.note].filter(Boolean).join(" · "),
              artwork: "",
              previewUrl: "",
            });
          });
        }
      } catch (gErr) {
        console.warn("Gemini audio ID failed:", gErr);
      }
    }

    // Step 3: Embedded metadata + cleaned filename -> Classic Chinese + iTunes TW + Wikidata
    setSmartStatus("info", "🔎 步驟 3/3：正在結合影片內嵌資訊、台灣華語音樂庫與維基中文曲名比對…");
    const meta = item.embeddedMeta || (await extractEmbeddedMediaMeta(item.file));
    const combinedRaw = [meta.title, meta.artist, cleanQueryHint(item.name)].filter(Boolean).join(" ");
    const searchQuery = (songSearchInput && songSearchInput.value.trim()) || cleanQueryHint(meta.title || item.name);

    // Classic Chinese & birthday song matches
    suggestions.push(...matchClassicChineseHints(combinedRaw));

    if (searchQuery) {
      try {
        const itunesHits = await searchItunesTaiwan(searchQuery, 5);
        if (itunesHits.length) {
          suggestions.push(...(await buildSuggestionsFromItunes(itunesHits, "🎵 台灣華語曲庫", "badge-gold")));
        }
      } catch {}

      if (!hasChineseChars(searchQuery)) {
        const wikiZh = await lookupWikidataChineseTitle(searchQuery);
        if (wikiZh) {
          suggestions.push({
            suggestedName: wikiZh,
            title: wikiZh,
            artist: meta.artist || "",
            source: "📚 維基繁體中文曲名",
            badgeClass: "badge-gold",
            subtitle: `由「${searchQuery}」對應中文曲名`,
            artwork: "",
            previewUrl: "",
          });
        }
      }
    }

    const finalList = dedupeSuggestions(suggestions).sort((a, b) => {
      const aZh = hasChineseChars(a.suggestedName) ? 1 : 0;
      const bZh = hasChineseChars(b.suggestedName) ? 1 : 0;
      return bZh - aZh;
    });
    if (finalList.length) {
      const topIsChinese = hasChineseChars(finalList[0].suggestedName);
      const shouldAutoApply = topIsChinese && (acousticMatched || finalList[0].source.includes("經典中文") || finalList[0].source.includes("AI"));
      renderSuggestions(finalList, shouldAutoApply);
      if (!shouldAutoApply) {
        setSmartStatus(
          "success",
          `✨ 找到 ${finalList.length} 個推薦檔名！點擊任一項右側「✓ 套用檔名」即可填入，或點「▶ 試聽」確認曲目。`
        );
      }
    } else {
      suggestionsList.classList.add("hidden");
      setSmartStatus(
        "info",
        "未能從此段音訊自動比對出商業發行曲目（例如現場清唱、家族影片或純伴奏）。您可以直接在上方搜尋欄輸入<strong>一句歌詞、歌手名或曲名關鍵字</strong>（如「鄧麗君」、「生日快樂」），或展開下方設定填入 Gemini API Key 啟用 AI 聽歌辨識！"
      );
    }
  } catch (err) {
    setSmartStatus("error", `辨識過程發生錯誤：${escapeHtml(err && err.message ? err.message : String(err))}`);
  } finally {
    identifyingMusic = false;
    identifyMusicBtn.disabled = false;
    identifyMusicBtn.textContent = "🎧 聆聽並辨識曲名";
  }
}

// Manual keyword / lyrics / artist Chinese song search ("🔎 搜尋中文歌名")
async function runChineseSongSearch() {
  const q = (songSearchInput && songSearchInput.value || "").trim();
  if (!q) {
    setSmartStatus("error", "請先輸入歌名、歌手或歌詞關鍵字（例如：鄧麗君、月亮代表我的心、Happy Birthday）。");
    songSearchInput.focus();
    return;
  }
  stopPreviewAudio();
  songSearchBtn.disabled = true;
  songSearchBtn.textContent = "搜尋中…";
  setSmartStatus("info", `🔎 正在華語曲庫與中文百科搜尋「<strong>${escapeHtml(q)}</strong>」…`);

  try {
    const suggestions = [];
    suggestions.push(...matchClassicChineseHints(q));

    const [itunesHits, wikiZh] = await Promise.all([
      searchItunesTaiwan(q, 6).catch(() => []),
      hasChineseChars(q) ? Promise.resolve(null) : lookupWikidataChineseTitle(q),
    ]);

    if (wikiZh) {
      suggestions.push({
        suggestedName: wikiZh,
        title: wikiZh,
        artist: "",
        source: "📚 繁體中文譯名",
        badgeClass: "badge-gold",
        subtitle: `對應關鍵字「${q}」`,
        artwork: "",
        previewUrl: "",
      });
    }

    if (itunesHits.length) {
      suggestions.push(...(await buildSuggestionsFromItunes(itunesHits, "🎵 台灣華語曲庫", "badge-jade")));
    }

    const finalList = dedupeSuggestions(suggestions);
    if (finalList.length) {
      renderSuggestions(finalList, false);
      setSmartStatus(
        "success",
        `🎶 找到 ${finalList.length} 筆中文歌名建議！可點「▶ 試聽」確認旋律，點「✓ 套用檔名」立即帶入存檔名稱。`
      );
    } else {
      suggestionsList.classList.add("hidden");
      setSmartStatus("info", `查無「${escapeHtml(q)}」的相關歌曲，建議縮短關鍵字（例如只輸入歌名或歌手姓名）再試一次。`);
    }
  } catch (err) {
    setSmartStatus("error", `搜尋失敗：${escapeHtml(err && err.message ? err.message : String(err))}`);
  } finally {
    songSearchBtn.disabled = false;
    songSearchBtn.textContent = "🔎 搜尋中文歌名";
  }
}

if (identifyMusicBtn) identifyMusicBtn.addEventListener("click", runFullMusicIdentification);
if (songSearchBtn) songSearchBtn.addEventListener("click", runChineseSongSearch);
if (songSearchInput) {
  songSearchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runChineseSongSearch();
    }
  });
}

// ==========================================================================
// 11. Uploadable Birthday Cover Photo (Click / Drag-and-Drop / Local Persist)
// ==========================================================================
const LS_COVER_PHOTO = "video2audio-cover-photo-v1";
const DEFAULT_COVER_SRC = "./birthday-gift-art.jpg";
const DEFAULT_COVER_CAPTION = "祝親愛的媽媽福壽安康";
const COVER_POSITIONS = [
  { css: "center 22%", label: "構圖：偏上" },
  { css: "center 50%", label: "構圖：置中" },
  { css: "center 78%", label: "構圖：偏下" },
];

const coverDropZone = $("coverDropZone");
const coverArtFrame = $("coverArtFrame");
const coverPhotoImg = $("coverPhotoImg");
const coverPhotoInput = $("coverPhotoInput");
const uploadCoverBtn = $("uploadCoverBtn");
const cycleCoverPosBtn = $("cycleCoverPosBtn");
const resetCoverBtn = $("resetCoverBtn");
const coverCaptionText = $("coverCaptionText");

let coverPosIdx = 0;
let coverCaptionTimer = null;

function flashCoverCaption(msg) {
  if (!coverCaptionText) return;
  if (coverCaptionTimer) clearTimeout(coverCaptionTimer);
  coverCaptionText.textContent = msg;
  coverCaptionTimer = setTimeout(() => {
    coverCaptionText.textContent = DEFAULT_COVER_CAPTION;
  }, 3200);
}

function applyCoverPhotoState(dataUrl, posIdx = 0) {
  if (!coverPhotoImg) return;
  if (dataUrl) {
    coverPosIdx = ((posIdx % COVER_POSITIONS.length) + COVER_POSITIONS.length) % COVER_POSITIONS.length;
    coverPhotoImg.src = dataUrl;
    coverPhotoImg.style.objectPosition = COVER_POSITIONS[coverPosIdx].css;
    if (cycleCoverPosBtn) {
      cycleCoverPosBtn.textContent = `↕ ${COVER_POSITIONS[coverPosIdx].label}`;
      cycleCoverPosBtn.classList.remove("hidden");
    }
    if (resetCoverBtn) resetCoverBtn.classList.remove("hidden");
  } else {
    coverPosIdx = 1;
    coverPhotoImg.src = DEFAULT_COVER_SRC;
    coverPhotoImg.style.objectPosition = "center";
    if (cycleCoverPosBtn) cycleCoverPosBtn.classList.add("hidden");
    if (resetCoverBtn) resetCoverBtn.classList.add("hidden");
  }
}

function loadSavedCoverPhoto() {
  try {
    const raw = localStorage.getItem(LS_COVER_PHOTO);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && typeof saved.dataUrl === "string" && saved.dataUrl.startsWith("data:image/")) {
      applyCoverPhotoState(saved.dataUrl, Number(saved.posIdx) || 0);
    }
  } catch {}
}

function saveCoverPhotoData(dataUrl, posIdx) {
  try {
    localStorage.setItem(LS_COVER_PHOTO, JSON.stringify({ dataUrl, posIdx }));
    return true;
  } catch {
    return false;
  }
}

function resizeCoverImageToDataUrl(file, maxDim = 1400, quality = 0.88) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) throw new Error("無法讀取圖片尺寸");
        const scale = Math.min(1, maxDim / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fbf5e6";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("無法讀取這張圖片，請改用 JPG、PNG 或 WebP 照片。"));
    };
    img.src = url;
  });
}

async function handleCoverPhotoFile(file) {
  if (!file || !file.type || !file.type.startsWith("image/")) {
    flashCoverCaption("請選擇圖片檔案（JPG / PNG / WebP）");
    return;
  }
  try {
    let dataUrl = await resizeCoverImageToDataUrl(file, 1400, 0.88);
    let saved = saveCoverPhotoData(dataUrl, 0);
    // If localStorage quota is tight, retry with a more compact resolution
    if (!saved) {
      dataUrl = await resizeCoverImageToDataUrl(file, 960, 0.8);
      saved = saveCoverPhotoData(dataUrl, 0);
    }
    applyCoverPhotoState(dataUrl, 0);
    launchCelebration(35);
    flashCoverCaption(saved ? "✨ 已套用並儲存專屬封面照片！" : "✨ 已套用專屬封面照片！");
  } catch (err) {
    flashCoverCaption(err && err.message ? err.message : "無法載入封面照片");
  }
}

if (uploadCoverBtn && coverPhotoInput) {
  uploadCoverBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    coverPhotoInput.click();
  });
}

if (coverArtFrame && coverPhotoInput) {
  coverArtFrame.addEventListener("click", (e) => {
    if (e.target && e.target.closest && e.target.closest(".cover-tools")) return;
    coverPhotoInput.click();
  });
  coverArtFrame.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      coverPhotoInput.click();
    }
  });
}

if (coverPhotoInput) {
  coverPhotoInput.addEventListener("change", () => {
    const f = coverPhotoInput.files && coverPhotoInput.files[0];
    if (f) handleCoverPhotoFile(f);
    coverPhotoInput.value = "";
  });
}

if (cycleCoverPosBtn) {
  cycleCoverPosBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const nextIdx = (coverPosIdx + 1) % COVER_POSITIONS.length;
    applyCoverPhotoState(coverPhotoImg.src, nextIdx);
    saveCoverPhotoData(coverPhotoImg.src, nextIdx);
    flashCoverCaption(`已切換為「${COVER_POSITIONS[nextIdx].label}」`);
  });
}

if (resetCoverBtn) {
  resetCoverBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    try {
      localStorage.removeItem(LS_COVER_PHOTO);
    } catch {}
    applyCoverPhotoState(null);
    flashCoverCaption("已恢復預設牡丹生日插畫");
  });
}

if (coverDropZone) {
  ["dragenter", "dragover"].forEach((ev) => {
    coverDropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      coverDropZone.classList.add("drag-over");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    coverDropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      coverDropZone.classList.remove("drag-over");
    });
  });
  coverDropZone.addEventListener("drop", (e) => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleCoverPhotoFile(f);
  });
}

// Init
loadSmartKeys();
loadSavedCoverPhoto();
initBirthdayCountdown();
initMusicPlayer();
