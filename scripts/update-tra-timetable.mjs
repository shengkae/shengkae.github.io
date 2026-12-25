#!/usr/bin/env node
/**
 * Fetches official Taiwan Railways Corporation (TRA) daily JSON timetables
 * from ods.railway.gov.tw (free OpenData, no API key) and builds a compact,
 * deduplicated static bundle at bike-calendar/tra-timetable.js.
 *
 * Run manually: node scripts/update-tra-timetable.mjs
 * Automated daily via .github/workflows/update-tra-timetable.yml
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.resolve(__dirname, "../bike-calendar/tra-timetable.js");
const LIST_URL = "https://ods.railway.gov.tw/tra-ods-web/ods/download/dataResource/railway_schedule/JSON/list";

// 44 official 4-digit TRA station codes verified against TRA OpenData master station list
export const TRACKED_STATIONS = [
  { id: "tra_kl", code: "0900", name: "基隆" },
  { id: "tra_qd", code: "0930", name: "七堵" },
  { id: "tra_sz", code: "0960", name: "汐止" },
  { id: "tra_nk", code: "0980", name: "南港" },
  { id: "tra_ss", code: "0990", name: "松山" },
  { id: "tra_tp", code: "1000", name: "臺北" },
  { id: "tra_wh", code: "1010", name: "萬華" },
  { id: "tra_bq", code: "1020", name: "板橋" },
  { id: "tra_sl", code: "1040", name: "樹林" },
  { id: "tra_yg", code: "1070", name: "鶯歌" },
  { id: "tra_ty", code: "1080", name: "桃園" },
  { id: "tra_zl", code: "1100", name: "中壢" },
  { id: "tra_hc", code: "1210", name: "新竹" },
  { id: "tra_ml", code: "3160", name: "苗栗" },
  { id: "tra_hl_tc", code: "3220", name: "后里" },
  { id: "tra_fy", code: "3230", name: "豐原" },
  { id: "tra_sz_tc", code: "3270", name: "松竹" },
  { id: "tra_tc", code: "3300", name: "臺中" },
  { id: "tra_dq_tc", code: "3320", name: "大慶" },
  { id: "tra_nwr", code: "3340", name: "新烏日" },
  { id: "tra_ch", code: "3360", name: "彰化" },
  { id: "tra_cy", code: "4080", name: "嘉義" },
  { id: "tra_tn", code: "4220", name: "臺南" },
  { id: "tra_qt_kh", code: "4320", name: "橋頭" },
  { id: "tra_xzy", code: "4340", name: "新左營" },
  { id: "tra_kh", code: "4400", name: "高雄" },
  { id: "tra_pt", code: "5000", name: "屏東" },
  { id: "tra_cz", code: "5050", name: "潮州" },
  { id: "tra_fl_pt", code: "5120", name: "枋寮" },
  { id: "tra_tt", code: "6000", name: "臺東" },
  { id: "tra_gs", code: "6050", name: "關山" },
  { id: "tra_cs", code: "6070", name: "池上" },
  { id: "tra_yli", code: "6110", name: "玉里" },
  { id: "tra_hl", code: "7000", name: "花蓮" },
  { id: "tra_xc", code: "7030", name: "新城" },
  { id: "tra_sax", code: "7130", name: "蘇澳新" },
  { id: "tra_ld", code: "7160", name: "羅東" },
  { id: "tra_yl", code: "7190", name: "宜蘭" },
  { id: "tra_jx", code: "7210", name: "礁溪" },
  { id: "tra_tc_yl", code: "7230", name: "頭城" },
  { id: "tra_fl", code: "7290", name: "福隆" },
  { id: "tra_sx", code: "7310", name: "雙溪" },
  { id: "tra_hd", code: "7350", name: "猴硐" },
  { id: "tra_rf", code: "7360", name: "瑞芳" }
];

const CLASSES = [
  "區間車",       // 0
  "區間快",       // 1
  "區間車(兩鐵)", // 2
  "莒光",         // 3
  "莒光(兩鐵)",   // 4
  "自強",         // 5
  "自強(兩鐵)",   // 6
  "自強3000",     // 7
  "普悠瑪",       // 8
  "太魯閣",       // 9
  "復興/快車"     // 10
];

const SKIP_CAR_CLASSES = new Set([
  "1152", "1270", "1280", "1281", "1282", "12A0", "12A1", "12B0", "4200", "5230"
]);

function mapCarClass(code) {
  const c = String(code || "").toUpperCase();
  if (c === "1131" || c === "1130") return 0;
  if (c === "1132") return 1;
  if (c === "1135" || c === "1134") return 2;
  if (c === "1114" || c === "1115") return 4;
  if (c === "1110" || c === "1111" || c === "1112" || c === "1113") return 3;
  if (c === "1102") return 6;
  if (c === "110G" || c === "110H") return 7;
  if (c === "1107") return 8;
  if (c === "1101") return 9;
  if (c.startsWith("110")) return 5;
  return 10;
}

function hhmmssToMin(str) {
  const m = String(str || "").match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function yyyymmddToIso(ymd) {
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
}

function isoDow(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

async function fetchWithRetry(url, retries = 3) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "shengkae-bike-calendar-updater/1.0" },
        signal: AbortSignal.timeout(25000)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return res;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function runOne() {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, runOne);
  await Promise.all(runners);
  return results;
}

async function main() {
  console.log("Fetching TRA OpenData JSON file list...");
  const listRes = await fetchWithRetry(LIST_URL);
  const html = await listRes.text();

  const fileEntries = [];
  for (const m of html.matchAll(/href="([^"]+)">(\d{8})\.json</g)) {
    fileEntries.push({
      url: m[1].startsWith("http") ? m[1] : `https://ods.railway.gov.tw${m[1]}`,
      ymd: m[2],
      iso: yyyymmddToIso(m[2])
    });
  }
  if (!fileEntries.length) {
    throw new Error("No YYYYMMDD.json links found on ods.railway.gov.tw");
  }
  fileEntries.sort((a, b) => a.ymd.localeCompare(b.ymd));
  console.log(`Found ${fileEntries.length} daily schedules: ${fileEntries[0].iso} .. ${fileEntries[fileEntries.length - 1].iso}`);

  const codeToIdx = new Map(TRACKED_STATIONS.map((s, idx) => [s.code, idx]));
  const trainPool = [];
  const trainKeyToIdx = new Map();
  const dailyTrainIdxMap = new Map(); // iso -> number[]
  let latestUpdateTime = "";

  await runPool(fileEntries, 6, async (entry) => {
    const res = await fetchWithRetry(entry.url);
    const data = await res.json();
    if (data.UpdateTime && data.UpdateTime > latestUpdateTime) {
      latestUpdateTime = data.UpdateTime;
    }

    const dayIndices = [];
    for (const tr of data.TrainInfos || []) {
      const carClass = String(tr.CarClass || "").toUpperCase();
      if (SKIP_CAR_CLASSES.has(carClass)) continue;
      const typeStr = String(tr.Type || "1");
      if (typeStr === "3" || typeStr === "4") continue; // skip cruise/charter specials

      const timeInfos = (tr.TimeInfos || []).slice().sort((a, b) => Number(a.Order) - Number(b.Order));
      const flatStops = [];
      let prevMin = -1;
      let dayOffset = 0;

      for (const ti of timeInfos) {
        const stIdx = codeToIdx.get(ti.Station);
        if (stIdx == null) continue;
        let arr = hhmmssToMin(ti.ARRTime);
        let dep = hhmmssToMin(ti.DEPTime);
        if (arr == null && dep == null) continue;
        if (arr == null) arr = dep;
        if (dep == null) dep = arr;
        // Handle trains crossing midnight smoothly
        if (prevMin >= 0 && arr + dayOffset < prevMin - 120) {
          dayOffset += 1440;
        }
        arr += dayOffset;
        if (dep + dayOffset < arr) {
          dep += dayOffset + 1440;
          dayOffset += 1440;
        } else {
          dep += dayOffset;
        }
        prevMin = dep;
        flatStops.push(stIdx, arr, dep);
      }

      if (flatStops.length < 6) continue; // need at least 2 tracked stops (2 * 3)

      const clsIdx = mapCarClass(carClass);
      const bikeFlag = tr.Bike === "Y" ? 1 : 0;
      const trainNo = String(tr.Train || "").trim();
      const key = `${trainNo}|${clsIdx}|${bikeFlag}|${flatStops.join(",")}`;
      let poolIdx = trainKeyToIdx.get(key);
      if (poolIdx == null) {
        poolIdx = trainPool.length;
        trainKeyToIdx.set(key, poolIdx);
        trainPool.push([trainNo, clsIdx, bikeFlag, flatStops]);
      }
      dayIndices.push(poolIdx);
    }

    dayIndices.sort((a, b) => a - b);
    dailyTrainIdxMap.set(entry.iso, dayIndices);
  });

  // Compute representative day-of-week schedule (most frequent signature per dow)
  const byDow = {};
  const dowCanonicalSig = {};
  for (let dow = 0; dow < 7; dow++) {
    const counts = new Map();
    const sigToArr = new Map();
    for (const entry of fileEntries) {
      if (isoDow(entry.iso) !== dow) continue;
      const arr = dailyTrainIdxMap.get(entry.iso) || [];
      const sig = arr.join(",");
      counts.set(sig, (counts.get(sig) || 0) + 1);
      sigToArr.set(sig, arr);
    }
    let bestSig = "";
    let bestCount = -1;
    for (const [sig, cnt] of counts.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        bestSig = sig;
      }
    }
    byDow[String(dow)] = sigToArr.get(bestSig) || [];
    dowCanonicalSig[String(dow)] = bestSig;
  }

  // Only store exact date overrides when a date differs from its canonical day-of-week schedule
  const byDate = {};
  let overrideCount = 0;
  for (const entry of fileEntries) {
    const dow = String(isoDow(entry.iso));
    const arr = dailyTrainIdxMap.get(entry.iso) || [];
    const sig = arr.join(",");
    if (sig !== dowCanonicalSig[dow]) {
      byDate[entry.iso] = arr;
      overrideCount++;
    }
  }

  const todayTaipei = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const payload = {
    source: "國營臺灣鐵路股份有限公司 OpenData (ods.railway.gov.tw)",
    updatedAt: todayTaipei,
    traUpdateTime: latestUpdateTime,
    dateRange: [fileEntries[0].iso, fileEntries[fileEntries.length - 1].iso],
    stations: TRACKED_STATIONS,
    classes: CLASSES,
    trains: trainPool,
    byDow,
    byDate
  };

  const jsContent =
    `/* Auto-generated from official TRA OpenData (${todayTaipei}, range ${payload.dateRange[0]}..${payload.dateRange[1]}) */\n` +
    `window.BIKE_TRA_TIMETABLE = ${JSON.stringify(payload)};\n`;

  fs.writeFileSync(OUT_FILE, jsContent, "utf8");
  const kb = (Buffer.byteLength(jsContent, "utf8") / 1024).toFixed(1);
  console.log(`Wrote ${OUT_FILE} (${kb} KB): ${trainPool.length} unique trains, ${fileEntries.length} days (${overrideCount} date overrides).`);
}

main().catch((err) => {
  console.error("Failed to update TRA timetable:", err);
  process.exit(1);
});
