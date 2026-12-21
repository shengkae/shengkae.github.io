/* =====================================================================
   Client-side Biking Event Text Parser (Traditional Chinese / English)
   Handles LINE group posts, Facebook events, Strava notes, Accupass text.
   Zero external APIs — runs 100% locally in browser.
   ===================================================================== */
(function (global) {
  "use strict";

  var WEEKDAY_MAP = {
    "日": 0, "天": 0, "sun": 0, "sunday": 0,
    "一": 1, "mon": 1, "monday": 1,
    "二": 2, "tue": 2, "tues": 2, "tuesday": 2,
    "三": 3, "wed": 3, "wednesday": 3,
    "四": 4, "thu": 4, "thur": 4, "thurs": 4, "thursday": 4,
    "五": 5, "fri": 5, "friday": 5,
    "六": 6, "sat": 6, "saturday": 6
  };

  var EN_MONTHS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9,
    oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  };

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function toIsoDate(y, m, d) {
    return y + "-" + pad2(m) + "-" + pad2(d);
  }

  function isValidDate(y, m, d) {
    if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    var dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  // Normalize full-width punctuation/digits to ASCII for cleaner regex parsing
  function normalizeText(raw) {
    return String(raw || "")
      .replace(/\r\n?/g, "\n")
      .replace(/[\uFF10-\uFF19]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/：/g, ":")
      .replace(/（/g, "(")
      .replace(/）/g, ")")
      .replace(/[～〜–—]/g, "~");
  }

  function inferYear(month, day, refDate) {
    var base = refDate || new Date();
    var y = base.getFullYear();
    var candidate = new Date(y, month - 1, day);
    // If date passed by more than 45 days, assume next year
    var diffDays = (candidate.getTime() - base.getTime()) / 86400000;
    if (diffDays < -45) y += 1;
    return y;
  }

  function addDays(dateObj, days) {
    var d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + days);
    return d;
  }

  function parseDateInfo(text, refDate) {
    var now = refDate || new Date();
    var startDate = null;
    var endDate = null;
    var matchedSource = null;

    // 1. Multi-day range with full/ROC year: 2026/12/26 ~ 2026/12/27 or 2026/12/26-27
    var mFullRange = text.match(/\b(\d{3,4})\s*[\/.\-年]\s*(\d{1,2})\s*[\/.\-月]\s*(\d{1,2})\s*日?(?:\s*\([^)]{1,6}\))?\s*(?:[~-]|至|到)\s*(?:(\d{3,4})\s*[\/.\-年]\s*)?(?:(\d{1,2})\s*[\/.\-月]\s*)?(\d{1,2})\s*日?/);
    if (mFullRange) {
      var y1 = Number(mFullRange[1]);
      if (y1 < 1900) y1 += 1911;
      var mo1 = Number(mFullRange[2]);
      var d1 = Number(mFullRange[3]);
      var y2 = mFullRange[4] ? Number(mFullRange[4]) : y1;
      if (y2 < 1900) y2 += 1911;
      var mo2 = mFullRange[5] ? Number(mFullRange[5]) : mo1;
      var d2 = Number(mFullRange[6]);
      // Avoid matching clock times like "2026/12/23 07:30 - 11:30" (guarded by check below)
      if (!/[:：]/.test(mFullRange[0]) && isValidDate(y1, mo1, d1) && isValidDate(y2, mo2, d2) && (mFullRange[4] || mFullRange[5] || d2 > d1)) {
        // Ensure the trailing number isn't followed by ":" (hour)
        var afterIdx = mFullRange.index + mFullRange[0].length;
        if (text.charAt(afterIdx) !== ":") {
          startDate = toIsoDate(y1, mo1, d1);
          endDate = toIsoDate(y2, mo2, d2);
          matchedSource = mFullRange[0].trim();
        }
      }
    }

    // 2. Single full or ROC year date: 2026/12/27, 2026-12-27, 2026年12月27日, 115/12/25
    if (!startDate) {
      var mFull = text.match(/\b(20\d{2}|1[01]\d)\s*[\/.\-年]\s*(\d{1,2})\s*[\/.\-月]\s*(\d{1,2})\s*日?/);
      if (mFull) {
        var yr = Number(mFull[1]);
        if (yr < 1900) yr += 1911;
        var mo = Number(mFull[2]);
        var dy = Number(mFull[3]);
        if (isValidDate(yr, mo, dy)) {
          startDate = toIsoDate(yr, mo, dy);
          matchedSource = mFull[0].trim();
        }
      }
    }

    // 3. Short range: 12/26 ~ 12/27 or 12月26日~27日
    if (!startDate) {
      var mShortRange = text.match(/(?:^|[^\d:])(\d{1,2})\s*[\/月]\s*(\d{1,2})\s*日?(?:\s*\([^)]{1,6}\))?\s*(?:[~-]|至|到)\s*(?:(\d{1,2})\s*[\/月]\s*)?(\d{1,2})\s*日?(?![\d:])/);
      if (mShortRange && !/[:：]/.test(mShortRange[0])) {
        var sm1 = Number(mShortRange[1]), sd1 = Number(mShortRange[2]);
        var sm2 = mShortRange[3] ? Number(mShortRange[3]) : sm1;
        var sd2 = Number(mShortRange[4]);
        var sy1 = inferYear(sm1, sd1, now);
        var sy2 = sm2 < sm1 ? sy1 + 1 : sy1;
        if (isValidDate(sy1, sm1, sd1) && isValidDate(sy2, sm2, sd2) && (mShortRange[3] || sd2 > sd1)) {
          startDate = toIsoDate(sy1, sm1, sd1);
          endDate = toIsoDate(sy2, sm2, sd2);
          matchedSource = mShortRange[0].trim();
        }
      }
    }

    // 4. Short single date: 12/27 or 12月27日 (avoid matching ratios or times like 24/26km or 10:00)
    if (!startDate) {
      var shortRe = /(?:^|[^\d:\/])(\d{1,2})\s*([\/月])\s*(\d{1,2})\s*(日)?(?![\d:])/g;
      var sm;
      while ((sm = shortRe.exec(text)) !== null) {
        var mNum = Number(sm[1]), dNum = Number(sm[3]);
        var hasMonthChar = sm[2] === "月" || sm[4] === "日";
        var trailing = text.slice(sm.index + sm[0].length, sm.index + sm[0].length + 4).toLowerCase();
        // Skip "24/26 km" or "1/2" fractions
        if (!hasMonthChar && /^\s*(?:km|m|公里|人|輛|折)/.test(trailing)) continue;
        var sYear = inferYear(mNum, dNum, now);
        if (isValidDate(sYear, mNum, dNum)) {
          startDate = toIsoDate(sYear, mNum, dNum);
          matchedSource = sm[0].replace(/^[^\d]/, "").trim();
          break;
        }
      }
    }

    // 5. English date: Dec 27, 2026 / December 27 / 27 Dec
    if (!startDate) {
      var mEn1 = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(20\d{2}))?\b/i);
      if (mEn1) {
        var em = EN_MONTHS[mEn1[1].toLowerCase()];
        var ed = Number(mEn1[2]);
        var ey = mEn1[3] ? Number(mEn1[3]) : inferYear(em, ed, now);
        if (isValidDate(ey, em, ed)) {
          startDate = toIsoDate(ey, em, ed);
          matchedSource = mEn1[0];
        }
      }
    }
    if (!startDate) {
      var mEn2 = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s*,?\s*(20\d{2}))?\b/i);
      if (mEn2) {
        var em2 = EN_MONTHS[mEn2[2].toLowerCase()];
        var ed2 = Number(mEn2[1]);
        var ey2 = mEn2[3] ? Number(mEn2[3]) : inferYear(em2, ed2, now);
        if (isValidDate(ey2, em2, ed2)) {
          startDate = toIsoDate(ey2, em2, ed2);
          matchedSource = mEn2[0];
        }
      }
    }

    // 6. Relative Chinese dates: 今天/明天/後天/這週六/本週日/下週六/下星期日
    if (!startDate) {
      if (/明天|明日/.test(text)) {
        var tmr = addDays(now, 1);
        startDate = toIsoDate(tmr.getFullYear(), tmr.getMonth() + 1, tmr.getDate());
        matchedSource = "明天";
      } else if (/後天/.test(text)) {
        var dat = addDays(now, 2);
        startDate = toIsoDate(dat.getFullYear(), dat.getMonth() + 1, dat.getDate());
        matchedSource = "後天";
      } else if (/今天|今日/.test(text)) {
        startDate = toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
        matchedSource = "今天";
      } else {
        var mRel = text.match(/(下下|下|這|本)?\s*(?:週|星期|禮拜)\s*([一二三四五六日天])/);
        if (mRel) {
          var targetDow = WEEKDAY_MAP[mRel[2]];
          var todayDow = now.getDay();
          // Convert JS Sunday=0 to Monday-based offset (Mon=0..Sun=6) for Taiwan weeks
          var todayMon = (todayDow + 6) % 7;
          var targetMon = (targetDow + 6) % 7;
          var delta = targetMon - todayMon;
          var prefix = mRel[1] || "";
          if (prefix === "下") {
            delta += 7;
          } else if (prefix === "下下") {
            delta += 14;
          } else if (delta < 0) {
            delta += 7;
          }
          var rd = addDays(now, delta);
          startDate = toIsoDate(rd.getFullYear(), rd.getMonth() + 1, rd.getDate());
          matchedSource = mRel[0];
        }
      }
    }

    return {
      startDate: startDate || "",
      endDate: endDate || startDate || "",
      source: matchedSource
    };
  }

  function applyAmPm(hour, ampm) {
    if (!ampm) return hour;
    var a = ampm.toLowerCase();
    if (/下午|晚上|晚間|pm/.test(a)) {
      if (hour < 12) return hour + 12;
      return hour;
    }
    if (/上午|早上|清晨|凌晨|am/.test(a)) {
      if (hour === 12) return 0;
      return hour;
    }
    if (/中午/.test(a)) {
      if (hour < 11) return hour + 12;
      return hour;
    }
    return hour;
  }

  function extractSingleTime(str) {
    if (!str) return null;
    // Matches "06:30", "早上 7 點半", "下午2:15", "PM 2:30", "0630"
    var m = str.match(/(上午|早上|清晨|凌晨|中午|下午|晚上|晚間|am|pm)?\s*(\d{1,2})\s*(?:[:點時])\s*(\d{1,2}|半)?\s*(am|pm)?/i);
    if (!m) return null;
    var ampm = m[1] || m[4] || "";
    var h = Number(m[2]);
    var min = m[3] === "半" ? 30 : (m[3] ? Number(m[3]) : 0);
    if (h > 23 || min > 59) return null;
    h = applyAmPm(h, ampm);
    if (h > 23) return null;
    return pad2(h) + ":" + pad2(min);
  }

  function timeToMin(hhmm) {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
    var p = hhmm.split(":");
    return Number(p[0]) * 60 + Number(p[1]);
  }

  function minToTime(total) {
    var wrapped = ((total % 1440) + 1440) % 1440;
    return pad2(Math.floor(wrapped / 60)) + ":" + pad2(wrapped % 60);
  }

  function parseTimes(text) {
    var startTime = "";
    var endTime = "";
    var departTime = "";

    // Explicit range on any line: 07:30 - 11:30, 06:30~13:00, 下午 2:00 至 5:00, 10:30 AM - 2:00 PM
    var mRange = text.match(/(上午|早上|清晨|中午|下午|晚上|晚間|am|pm)?\s*(\d{1,2})\s*[:點時]\s*(\d{2}|半)?\s*(am|pm)?\s*(?:[~-]|至|到)\s*(上午|早上|清晨|中午|下午|晚上|晚間|am|pm)?\s*(\d{1,2})\s*[:點時]\s*(\d{2}|半)?\s*(am|pm)?/i);
    if (mRange) {
      var ap1 = mRange[1] || mRange[4] || "";
      var ap2 = mRange[5] || mRange[8] || ap1;
      var h1 = applyAmPm(Number(mRange[2]), ap1);
      var min1 = mRange[3] === "半" ? 30 : (mRange[3] ? Number(mRange[3]) : 0);
      var h2 = applyAmPm(Number(mRange[6]), ap2);
      var min2 = mRange[7] === "半" ? 30 : (mRange[7] ? Number(mRange[7]) : 0);
      if (h1 <= 23 && min1 <= 59 && h2 <= 23 && min2 <= 59) {
        startTime = pad2(h1) + ":" + pad2(min1);
        endTime = pad2(h2) + ":" + pad2(min2);
      }
    }

    // Look for labeled meetup / depart / end times (override if clearer)
    var lines = text.split("\n");
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      // Meetup / start / report
      if (/(?:集合時間|報到時間|集合|報到|開騎|開始)/.test(line)) {
        // Handle "06:30 集合，07:00 準時出發"
        var mPair = line.match(/(\d{1,2}[:點時]\d{0,2}半?)\s*(?:集合|報到).*?(\d{1,2}[:點時]\d{0,2}半?)\s*(?:準時)?(?:出發|開騎)/);
        if (mPair) {
          var t1 = extractSingleTime(mPair[1]);
          var t2 = extractSingleTime(mPair[2]);
          if (t1) startTime = t1;
          if (t2) departTime = t2;
        } else if (!startTime) {
          var afterLabel = line.replace(/.*?(?:集合時間|報到時間|集合|報到|開騎|開始)[:\s]*/, "");
          var ts = extractSingleTime(afterLabel) || extractSingleTime(line);
          if (ts) startTime = ts;
        }
      }
      // End time
      if (!endTime && /(?:預計結束|結束時間|解散時間|返程|預計.*回|結束|解散)/.test(line)) {
        var afterEnd = line.replace(/.*?(?:預計結束|結束時間|解散時間|結束|解散|預計)/, "");
        var te = extractSingleTime(afterEnd) || extractSingleTime(line);
        if (te) endTime = te;
      }
      // Depart time if separate line
      if (!departTime && /(?:出發時間|出發)/.test(line) && !/(?:集合時間|集合)/.test(line)) {
        var afterDep = line.replace(/.*?(?:出發時間|出發)[:\s]*/, "");
        var td = extractSingleTime(afterDep) || extractSingleTime(line);
        if (td) departTime = td;
      }
    }

    // Fallback: any standalone HH:MM or X點半
    if (!startTime) {
      if (departTime) {
        startTime = departTime;
      } else {
        var mAny = text.match(/(?:^|[^\d:])(上午|早上|清晨|中午|下午|晚上|晚間)?\s*(\d{1,2}):(\d{2})(?!\d)/);
        if (mAny) {
          var ha = applyAmPm(Number(mAny[2]), mAny[1] || "");
          var ma = Number(mAny[3]);
          if (ha <= 23 && ma <= 59) startTime = pad2(ha) + ":" + pad2(ma);
        }
      }
    }

    return { startTime: startTime, endTime: endTime, departTime: departTime };
  }

  function cleanValue(val) {
    return String(val || "").replace(/^[\s:、\-–]+/, "").replace(/[。\s]+$/, "").trim();
  }

  function stripLeadingSymbols(str) {
    return String(str || "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  }

  function parseLabeledFields(lines) {
    var result = {
      title: "",
      location: "",
      route: "",
      distanceKm: null,
      elevationM: null,
      pace: "",
      organizer: "",
      notes: [],
      urls: []
    };

    var urlMatches = lines.join("\n").match(/https?:\/\/[^\s<>()]+/g);
    if (urlMatches) {
      // dedupe
      var seen = {};
      for (var u = 0; u < urlMatches.length; u++) {
        var cleanUrl = urlMatches[u].replace(/[),.;!?]+$/, "");
        if (!seen[cleanUrl]) { seen[cleanUrl] = true; result.urls.push(cleanUrl); }
      }
    }

    var arrowRoute = "";
    var descriptiveRoute = "";

    for (var i = 0; i < lines.length; i++) {
      var rawLine = lines[i].trim();
      if (!rawLine) continue;
      var line = stripLeadingSymbols(rawLine);

      // Capture arrow-separated route line with highest priority
      if (!arrowRoute && /[→➔➡]|->/.test(rawLine) && !/^https?:/.test(rawLine)) {
        arrowRoute = cleanValue(line.replace(/^(?:騎乘路線|路線|行程|途經|路徑)[:\s]*/, ""));
      }

      var m;
      if (!result.title && (m = line.match(/^(?:活動名稱|活動標題|活動|主題|標題|團名)[:\s]+(.+)$/))) {
        result.title = cleanValue(m[1]);
        continue;
      }
      if (!result.location && (m = line.match(/^(?:集合地點|報到地點|集合處|集合點|報到處|集合|地點|起點|報到)[:\s]+(.+)$/))) {
        // Avoid catching "集合：06:30 準時" or "報到：08:00 板橋火車站大廳"
        var locVal = cleanValue(m[1]).replace(/^\d{1,2}:\d{2}\s*/, "").trim();
        if (locVal && !/^\d{1,2}[:點時]/.test(locVal) && !/^(?:準時|出發)/.test(locVal)) {
          result.location = locVal;
        }
        continue;
      }
      if ((m = line.match(/^(?:騎乘路線|路線|行程|途經|路徑|終點|方向)[:\s]+(.+)$/))) {
        var rVal = cleanValue(m[1]);
        if (/[→➔➡]|->/.test(rVal)) {
          if (!arrowRoute) arrowRoute = rVal;
        } else if (!descriptiveRoute) {
          descriptiveRoute = rVal;
        }
        continue;
      }
      if (!result.pace && (m = line.match(/^(?:配速|均速|強度|難度|挑戰指數|速度)[:\s]+(.+)$/))) {
        result.pace = cleanValue(m[1]);
        continue;
      }
      if (!result.organizer && (m = line.match(/^(?:主揪|領騎|主辦|帶隊|召集人|聯絡人)[:\s]+(.+)$/))) {
        result.organizer = cleanValue(m[1]);
        continue;
      }
      if ((m = line.match(/^(解散地點|備註|提醒|注意事項|攜帶|費用|報名費|裝備提醒|裝備)[:\s]+(.+)$/))) {
        result.notes.push(m[1] + "：" + cleanValue(m[2]));
        continue;
      }
      // Section header like "🎒 裝備提醒" followed by paragraph on next non-empty line
      if (/^(?:裝備提醒|注意事項|備註)$/.test(line)) {
        for (var nextIdx = i + 1; nextIdx < Math.min(lines.length, i + 4); nextIdx++) {
          var nextLn = lines[nextIdx].trim();
          if (nextLn) {
            result.notes.push(line + "：" + nextLn);
            break;
          }
        }
        continue;
      }
      // Inline location after time inside "報到：08:00 板橋火車站大廳"
      if (!result.location && (m = line.match(/(?:於|在)\s*([^\s，,。；;]{2,20}(?:站|碼頭|門口|門|廣場|公園|路口|便利商店|7-11|全家|大橋|橋|廟|國小|國中|學校|大廳|風景區|老街))/))) {
        result.location = m[1];
      }
    }

    if (arrowRoute) {
      result.route = arrowRoute;
      if (descriptiveRoute) {
        result.notes.unshift("路線說明：" + descriptiveRoute);
      }
    } else if (descriptiveRoute) {
      result.route = descriptiveRoute;
    }

    // Extract distance (e.g. "約 68 km", "58km", "約4公里", "100K")
    var full = lines.join("\n");
    var mDist = full.match(/(?:距離|全長|全程|總長|里程|約)?[:\s約~]*(\d{1,4}(?:\.\d)?)\s*(?:km|公里|(?<![a-zA-Z])k(?![a-zA-Z]))/i);
    if (mDist) {
      var dVal = Number(mDist[1]);
      if (dVal >= 1 && dVal <= 1500) result.distanceKm = dVal;
    }

    // Extract elevation (e.g. "總爬升 480 m", "爬升約231公尺")
    var mElev = full.match(/(?:總爬升|總攀升|爬升|攀升|海拔)[:\s約~]*([\d,]{2,6})\s*(?:m|公尺)?/i);
    if (mElev) {
      var eVal = Number(mElev[1].replace(/,/g, ""));
      if (eVal >= 10 && eVal <= 15000) result.elevationM = eVal;
    }

    // Extract pace fallback
    if (!result.pace) {
      var mPace = full.match(/(?:均速|配速)\s*[\d~–-]+\s*(?:km\/h)?|(?:休閒騎|輕鬆騎|新手友善|進階|LSD|快腿)/i);
      if (mPace) result.pace = mPace[0].trim();
    }

    // Infer location from route first stop if still empty
    if (!result.location && result.route) {
      var segs = result.route.split(/\s*(?:→|➔|➡|->|－|至|到)\s*/);
      if (segs[0] && segs[0].length <= 28) {
        result.location = segs[0].trim();
      }
    }

    // Infer title from first meaningful non-metadata line
    if (!result.title) {
      for (var k = 0; k < lines.length; k++) {
        var ln = lines[k].trim();
        if (!ln) continue;
        if (/^https?:/.test(ln)) continue;
        var stripped = stripLeadingSymbols(ln);
        if (/^(?:日期|時間|集合|地點|報到|出發|路線|行程|距離|全長|爬升|均速|配速|主揪|領騎|備註|提醒|費用|預計|聯絡|解散)/.test(stripped)) continue;
        if (/^\d{2,4}[\/.\-年]\d{1,2}/.test(stripped)) continue;
        result.title = ln.length > 60 ? ln.slice(0, 60) + "…" : ln;
        break;
      }
    }

    return result;
  }

  function extractRouteEndpoints(location, route) {
    var origin = location || "";
    var destination = "";
    if (route) {
      var parts = route
        .split(/\s*(?:→|➔|➡|->)\s*/)
        .map(function (s) { return s.replace(/[（(][^）)]*[）)]/g, "").trim(); })
        .filter(Boolean);
      if (parts.length >= 2) {
        if (!origin) origin = parts[0];
        destination = parts[parts.length - 1];
      } else if (parts.length === 1 && !origin) {
        origin = parts[0];
      }
    }
    return { origin: origin, destination: destination };
  }

  function parseBikingEvent(rawText, refDate) {
    var normalized = normalizeText(rawText);
    var trimmed = normalized.trim();
    if (!trimmed) {
      return { empty: true };
    }
    var lines = trimmed.split("\n");
    var dateInfo = parseDateInfo(trimmed, refDate);
    var timeInfo = parseTimes(trimmed);
    var fields = parseLabeledFields(lines);

    var isAllDay = !timeInfo.startTime;
    var startTime = timeInfo.startTime || "07:00";
    var endTime = timeInfo.endTime;

    // Estimate end time smartly if missing
    var estimatedEnd = false;
    if (!isAllDay && !endTime) {
      var startMin = timeToMin(startTime);
      var durationMin = 180; // default 3h
      if (fields.distanceKm) {
        // Assume ~18 km/h group riding avg + 30 min stops/briefing, rounded to 30m
        var rawDur = Math.round((fields.distanceKm / 18) * 60 + 30);
        if (fields.elevationM) rawDur += Math.round((fields.elevationM / 500) * 20);
        durationMin = Math.max(120, Math.min(720, Math.ceil(rawDur / 30) * 30));
      }
      endTime = minToTime(startMin + durationMin);
      estimatedEnd = true;
    }

    var endpoints = extractRouteEndpoints(fields.location, fields.route);

    // Build clean extra description summary
    var descLines = [];
    if (fields.route) descLines.push("路線：" + fields.route);
    if (timeInfo.departTime && timeInfo.departTime !== startTime) {
      descLines.push("出發時間：" + timeInfo.departTime);
    }
    var stats = [];
    if (fields.distanceKm) stats.push("距離約 " + fields.distanceKm + " km");
    if (fields.elevationM) stats.push("總爬升 " + fields.elevationM + " m");
    if (fields.pace) stats.push("配速／難度：" + fields.pace);
    if (stats.length) descLines.push(stats.join(" · "));
    if (fields.organizer) descLines.push("主揪／領騎：" + fields.organizer);
    if (fields.notes.length) {
      for (var n = 0; n < fields.notes.length; n++) descLines.push(fields.notes[n]);
    }
    if (fields.urls.length) {
      descLines.push("相關連結：" + fields.urls.join(" "));
    }

    // Track which fields were detected for subtle UI confidence tags
    return {
      empty: false,
      title: fields.title || "單車揪團騎行",
      startDate: dateInfo.startDate,
      endDate: dateInfo.endDate,
      isAllDay: isAllDay,
      startTime: startTime,
      endTime: endTime,
      departTime: timeInfo.departTime,
      estimatedEnd: estimatedEnd,
      location: fields.location,
      route: fields.route,
      origin: endpoints.origin,
      destination: endpoints.destination,
      distanceKm: fields.distanceKm,
      elevationM: fields.elevationM,
      pace: fields.pace,
      organizer: fields.organizer,
      urls: fields.urls,
      description: descLines.join("\n"),
      rawText: rawText.trim(),
      detected: {
        title: Boolean(fields.title),
        date: Boolean(dateInfo.startDate),
        time: Boolean(timeInfo.startTime),
        location: Boolean(fields.location),
        route: Boolean(fields.route),
        stats: Boolean(fields.distanceKm || fields.elevationM || fields.pace)
      }
    };
  }

  global.BIKE_EVENT_PARSER = {
    parse: parseBikingEvent,
    timeToMin: timeToMin,
    minToTime: minToTime,
    toIsoDate: toIsoDate,
    pad2: pad2
  };
})(window);
