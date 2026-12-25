/* =====================================================================
   Taiwan MRT / Train Bicycle Eligibility & Recommendation Engine
   Evaluates date (holiday/weekday), time window, bike type, and route.
   ===================================================================== */
(function (global) {
  "use strict";

  var DATA = global.BIKE_TRANSIT_DATA;
  var PARSER = global.BIKE_EVENT_PARSER;

  var DOW_NAMES = ["日", "一", "二", "三", "四", "五", "六"];

  function parseIsoDateLocal(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
    var p = isoDate.split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function getDayType(isoDate, overrideType) {
    var dt = parseIsoDateLocal(isoDate);
    if (!dt) {
      return {
        isHoliday: true,
        dowLabel: "",
        reason: "未指定日期（暫以假日規則預估）",
        autoIsHoliday: true
      };
    }
    var dow = dt.getDay();
    var dowLabel = "週" + DOW_NAMES[dow];
    var holidayName = DATA.TAIWAN_HOLIDAYS[isoDate] || "";
    var isWeekend = dow === 0 || dow === 6;
    var autoIsHoliday = isWeekend || Boolean(holidayName);
    var reason = holidayName
      ? "國定假日・" + holidayName
      : isWeekend
        ? "週末例假日"
        : "一般上班日（平日）";

    var isHoliday = autoIsHoliday;
    if (overrideType === "holiday") {
      isHoliday = true;
      if (!autoIsHoliday) reason = "手動切換為假日／國定假日";
    } else if (overrideType === "weekday") {
      isHoliday = false;
      if (autoIsHoliday) reason = "手動切換為平日／補班日";
    }

    return {
      isHoliday: isHoliday,
      autoIsHoliday: autoIsHoliday,
      dow: dow,
      dowLabel: dowLabel,
      holidayName: holidayName,
      reason: reason
    };
  }

  function isMinuteInWindows(min, windows) {
    if (min == null) return null;
    for (var i = 0; i < windows.length; i++) {
      if (min >= windows[i].start && min <= windows[i].end) {
        return windows[i];
      }
      // Handle after-midnight wrap (00:00–01:00 counts as end of previous day's 24:00–25:00)
      if (min < 60 && windows[i].end >= 1440 && (min + 1440) <= windows[i].end) {
        return windows[i];
      }
    }
    return null;
  }

  function nextWindowHint(min, windows) {
    if (min == null || !windows.length) return "";
    for (var i = 0; i < windows.length; i++) {
      if (windows[i].start > min) {
        return "最近開放時段為 " + windows[i].label;
      }
    }
    return "本日剩餘時段已過開放時間";
  }

  // Evaluate a specific operator for bikeType + dayType + meetup/return minute
  function evaluateOperator(opId, bikeType, dayType, startMin, endMin) {
    var op = DATA.OPERATORS[opId];
    if (!op) return null;

    var status = "ok"; // ok | warn | no
    var verdict = "";
    var detail = "";

    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";

    if (opId === "thsr") {
      if (bikeType === "standard" || bikeType === "folded_unbagged") {
        status = "no";
        verdict = "不開放整車未裝袋";
        detail = "須拆前後輪裝軟式攜車袋或硬殼車箱（單邊 ≤ 150 cm、總和 ≤ 220 cm、重 ≤ 40 kg 免費）。";
      } else if (bikeType === "ebike_assist") {
        status = "warn";
        verdict = "規定未明載電輔車";
        detail = "高鐵僅規範拆解裝袋／車箱尺寸，出發前請先向高鐵客服確認電輔車電池規範。";
      } else {
        status = "ok";
        verdict = "可免費搭乘（須合規裝袋）";
        detail = "單邊 ≤ 150 cm、長+寬+高 ≤ 220 cm、≤ 40 kg 免費放大型行李區；超規 ≤ 240 cm 須臨櫃加購座位。";
      }
      return { op: op, status: status, verdict: verdict, detail: detail };
    }

    if (opId === "kh_lrt") {
      if (bikeType === "folded_bag" || bikeType === "folded_unbagged") {
        status = "ok";
        verdict = "免費搭乘（限非動力折疊車）";
        detail = "上車前於不妨礙動線處收折固定，營運時間內皆可。";
      } else {
        status = "no";
        verdict = "僅限非動力折疊車";
        detail = "不可收折之一般單車、拆車裝袋與電輔車皆不受理。";
      }
      return { op: op, status: status, verdict: verdict, detail: detail };
    }

    if (opId === "nt_circular") {
      if (isBagged) {
        status = "ok";
        verdict = "裝袋免費搭乘";
        detail = "摺疊或拆一輪＋座管完整包裝，由站務人員協助走公務門進出。";
      } else {
        status = "no";
        verdict = "不開放未裝袋整車";
        detail = "環狀線不販售自行車票，須摺疊或拆一輪＋座管裝袋，或改搭交會的板南／綠／橘線。";
      }
      return { op: op, status: status, verdict: verdict, detail: detail };
    }

    if (opId === "tra") {
      if (isBagged) {
        status = "ok";
        verdict = "各級列車皆可・免加收費";
        detail = "完整裝入無外露攜車袋（最長邊 ≤ 150 cm、總和 ≤ 220 cm、≤ 40 kg），禁塑膠袋/布袋替代。連假留意公告。";
      } else if (bikeType === "ebike_assist") {
        status = "warn";
        verdict = "限非鉛酸電輔車＋兩鐵班次";
        detail = "僅限 143 處兩鐵車站與指定班次，自行車票為全票 5 折；須拆電池或關電。";
      } else {
        status = "warn";
        verdict = "限兩鐵班次與 143 開放站";
        detail = "自行車票＝全票 5 折。對號兩鐵 28 天前訂票（每班 10 輛），區間兩鐵於 4 日前窗口購票。臺北車站不開放兩鐵！";
      }
      return { op: op, status: status, verdict: verdict, detail: detail };
    }

    // Metro systems: tp_mrt, nt_lrt, ty_mrt, tc_mrt, kh_mrt
    // Special rule: Kaohsiung MRT allows unbagged non-electric folding bikes <= 220cm for free!
    if (opId === "kh_mrt" && (bikeType === "folded_bag" || bikeType === "folded_unbagged")) {
      status = "ok";
      verdict = "免裝袋免費・全站全時段";
      detail = "高捷獨家：非電動折疊車收折妥當且長+寬+高 ≤ 220 cm，不需裝袋即可免費搭乘紅橘線各站。";
      return { op: op, status: status, verdict: verdict, detail: detail };
    }

    if (isBagged) {
      if (opId === "tc_mrt" && bikeType === "dismantled_bag") {
        status = "warn";
        verdict = "裝袋建議先洽中捷確認";
        detail = "中捷明文列「摺疊式自行車裝袋」比照行李（≤ 165/220 cm）；非摺疊拆輪裝袋出發前建議電洽確認。";
      } else if (opId === "kh_mrt" && bikeType === "dismantled_bag") {
        status = "warn";
        verdict = "拆解裝袋建議先洽高捷";
        detail = "高捷規定主要針對非動力折疊車；一般車拆輪裝袋未明文列為免票行李，建議先確認。";
      } else {
        status = "ok";
        verdict = "免費・全站全時段可搭";
        detail = op.maxDimsBagged + "，比照一般隨身行李免加收費用、不限車廂。";
      }
      return { op: op, status: status, verdict: verdict, detail: detail };
    }

    // E-bike exclusions
    if (bikeType === "ebike_assist" && (opId === "nt_lrt" || opId === "kh_mrt")) {
      status = "no";
      verdict = "不接受電動輔助車";
      detail = op.shortName + "規定僅限非動力式腳踏自行車。";
      return { op: op, status: status, verdict: verdict, detail: detail };
    }

    // Unbagged bike (standard, folded_unbagged, or eligible e-bike): check time window!
    var windows = dayType.isHoliday ? op.holidayWindows : op.weekdayWindows;
    var goHit = isMinuteInWindows(startMin, windows);
    var retHit = isMinuteInWindows(endMin, windows);

    if (startMin == null) {
      status = "warn";
      verdict = "開放時段內可搭（" + op.fareUnbagged.split("（")[0] + "）";
      detail = (dayType.isHoliday ? "假日：" : "平日：") + windows.map(function (w) { return w.label; }).join("、") + "。";
    } else if (goHit) {
      if (retHit === false) {
        status = "warn";
        verdict = "去程可搭，回程時段受限";
        detail = "出發 " + PARSER.minToTime(startMin) + " 在開放時段（" + goHit.label + "），但預計結束 " + PARSER.minToTime(endMin) + " 不在開放時段內。" + nextWindowHint(endMin, windows) + "。";
      } else {
        status = "ok";
        verdict = "可攜整車搭乘（" + op.fareUnbagged.split("（")[0] + "）";
        detail = "集合時間落在" + (dayType.isHoliday ? "假日" : "平日") + "開放時段「" + goHit.label + "」。" + op.carInfo;
      }
    } else {
      status = "no";
      verdict = "集合時段不開放整車";
      detail = PARSER.minToTime(startMin) + " 為" + (dayType.isHoliday ? "假日" : "平日") + "非開放時段。" + nextWindowHint(startMin, windows) + "；建議裝攜車袋免受時段限制，或騎往集合點。";
    }

    if (bikeType === "ebike_assist" && status !== "no") {
      detail += " 須貼合格閃電認證標章並關閉電源。";
    }

    return { op: op, status: status, verdict: verdict, detail: detail };
  }

  function findRestrictedAlerts(searchText, eventDate, bikeType) {
    var alerts = [];
    var text = String(searchText || "");
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    var dt = parseIsoDateLocal(eventDate);

    for (var i = 0; i < DATA.RESTRICTED_STATION_ALERTS.length; i++) {
      var rule = DATA.RESTRICTED_STATION_ALERTS[i];
      var hitKeyword = null;
      for (var k = 0; k < rule.match.length; k++) {
        if (text.indexOf(rule.match[k]) !== -1) {
          hitKeyword = rule.match[k];
          break;
        }
      }
      if (!hitKeyword) continue;

      // Seasonal alert filter (e.g., Banqiao Christmasland TRA restriction)
      if (rule.seasonalDateRange) {
        if (!eventDate) continue;
        if (eventDate < rule.seasonalDateRange[0] || eventDate > rule.seasonalDateRange[1]) continue;
        if (rule.seasonalWeekdaysOnly && dt) {
          if (rule.seasonalWeekdaysOnly.indexOf(dt.getDay()) === -1) continue;
        }
      }

      // Check severity for this bike type
      var severity = "danger";
      var message = rule.unbaggedNote;
      if (rule.operator === "kh_mrt" && (bikeType === "folded_bag" || bikeType === "folded_unbagged")) {
        severity = "ok";
        message = "高捷開放非電動折疊車收折後（≤ 220 cm）免費進出全站，不受 7 站禁令影響。";
      } else if (isBagged && !rule.seasonalDateRange) {
        severity = "ok";
        message = "您已選擇裝攜車袋：符合尺寸限制即可比照一般行李正常進出此站（免收單車票、不限時段）。";
      } else if (isBagged && rule.seasonalDateRange) {
        severity = "ok";
        message = "已裝攜車袋（≤ 150/220 cm）可搭各級臺鐵列車，不受兩鐵人車同行暫停影響。";
      }

      alerts.push({
        stationName: rule.stationName,
        title: rule.title,
        hitKeyword: hitKeyword,
        severity: severity,
        message: message,
        alternatives: severity === "ok" ? [] : rule.alternatives
      });
    }
    return alerts;
  }

  function matchHubs(text) {
    var src = String(text || "");
    var scored = [];
    for (var i = 0; i < DATA.ROUTE_HUBS.length; i++) {
      var hub = DATA.ROUTE_HUBS[i];
      var hits = [];
      for (var k = 0; k < hub.keywords.length; k++) {
        if (src.indexOf(hub.keywords[k]) !== -1) {
          hits.push(hub.keywords[k]);
        }
      }
      if (hits.length > 0) {
        scored.push({ hub: hub, score: hits.length, hits: hits });
      }
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, 3);
  }

  function getRelevantOperators(hubMatches, allText) {
    var ids = [];
    function add(id) {
      if (ids.indexOf(id) === -1) ids.push(id);
    }

    // Add operators from matched hubs first
    for (var i = 0; i < hubMatches.length; i++) {
      var opts = hubMatches[i].hub.bestOptions;
      for (var j = 0; j < opts.length; j++) {
        add(opts[j].op);
      }
    }

    // Mentioned explicitly
    if (/機捷|機場捷運|桃捷|桃園捷運|青埔|A\d{1,2}\b/.test(allText)) add("ty_mrt");
    if (/淡海輕軌|安坑輕軌|輕軌.*新北/.test(allText)) add("nt_lrt");
    if (/環狀線|十四張|景安|中和|頭前庄|新埔民生/.test(allText)) add("nt_circular");
    if (/中捷|台中捷運|臺中捷運/.test(allText)) add("tc_mrt");
    if (/高捷|高雄捷運|高雄|左營|旗津|駁二|蓮池潭|哈瑪星/.test(allText)) {
      add("kh_mrt");
      add("kh_lrt");
    }
    if (/高鐵/.test(allText)) add("thsr");
    if (/台鐵|臺鐵|兩鐵|火車|區間車|自強|普悠瑪|福隆|礁溪|宜蘭|基隆|花蓮|台東|瑞芳|豐原|新竹|台南/.test(allText)) add("tra");

    // Default helpful trio for Taiwan riders if nothing specific matched
    if (ids.length === 0) {
      add("tp_mrt");
      add("tra");
      add("thsr");
    } else if (ids.indexOf("tra") === -1) {
      // Always include TRA as fallback / retreat option if distance seems long
      add("tra");
    }
    return ids;
  }

  // Map group id to LINE_COLORS key for badges
  var GROUP_LINE_KEY = {
    tp_r: "R", tp_bl: "BL", tp_g: "G", tp_o: "O", tp_br: "BR",
    nt_y: "Y", nt_lrt: "V", ty_a: "A", tc_mrt: "TMRT",
    kh_kr: "KR", kh_ko: "KO", kh_lrt: "KLRT", tra: "TRA", thsr: "THSR"
  };

  function inferBlockedStationId(startStation, alerts, bikeType, eventDate, originText) {
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    if (startStation) {
      var st = startStation.station;
      var gr = startStation.group;
      var isKhFold = gr.operator === "kh_mrt" && (bikeType === "folded_bag" || bikeType === "folded_unbagged");
      var isKhLrtOk = gr.operator === "kh_lrt" && (bikeType === "folded_bag" || bikeType === "folded_unbagged");

      if (st.id === "tra_bq" && !isBagged && eventDate >= "2026-11-13" && eventDate <= "2026-12-27") {
        var dt = parseIsoDateLocal(eventDate);
        if (dt && [5, 6, 0].indexOf(dt.getDay()) !== -1) {
          return { id: "tra_bq_seasonal", fromName: st.name, fromBadge: gr.shortBadge, fromColor: gr.color, reason: "耶誕城週末暫停兩鐵人車同行" };
        }
      }
      if (gr.operator === "kh_lrt" && !isKhLrtOk && DATA.STATION_NEAREST_ALTS[st.id]) {
        return { id: st.id, fromName: st.name, fromBadge: gr.shortBadge, fromColor: gr.color, reason: "高雄輕軌僅開放非動力折疊車" };
      }
      if (st.restricted && !isBagged && !isKhFold && DATA.STATION_NEAREST_ALTS[st.id]) {
        return { id: st.id, fromName: st.name, fromBadge: gr.shortBadge, fromColor: gr.color, reason: st.note || "不開放未裝袋整車進出" };
      }
      return null;
    }

    // Fallback: only infer blocked departure station when the restriction keyword appears in the ORIGIN/MEETING POINT!
    if (isBagged || !originText) return null;
    var danger = alerts.find(function (a) {
      return a.severity === "danger" && a.hitKeyword && originText.indexOf(a.hitKeyword) !== -1;
    });
    if (!danger) return null;
    var sn = danger.stationName || "";
    var kw = danger.hitKeyword || "";
    if (sn.indexOf("台北車站") !== -1) return { id: "tp_r10", fromName: "台北車站", fromBadge: "紅/藍/臺鐵", fromColor: "#e3002c", reason: "北車全日禁未裝袋整車，也無臺鐵兩鐵" };
    if (sn.indexOf("淡水") !== -1) return { id: "tp_r28", fromName: "淡水站", fromBadge: "紅線 R", fromColor: "#e3002c", reason: "淡水站不開放未裝袋自行車進出" };
    if (sn.indexOf("中山") !== -1) return { id: "tp_r11", fromName: "中山站", fromBadge: "紅/綠線", fromColor: "#e3002c", reason: "中山站不開放未裝袋自行車進出或轉乘" };
    if (sn.indexOf("忠孝新生") !== -1) return { id: "tp_bl14", fromName: "忠孝新生站", fromBadge: "藍/橘線", fromColor: "#0070bd", reason: "忠孝新生站禁未裝袋自行車進出" };
    if (sn.indexOf("忠孝復興") !== -1) return { id: "tp_bl15", fromName: "忠孝復興站", fromBadge: "藍/文湖", fromColor: "#0070bd", reason: "忠孝復興站禁未裝袋自行車進出" };
    if (sn.indexOf("南京復興") !== -1) return { id: "tp_g16", fromName: "南京復興站", fromBadge: "綠/文湖", fromColor: "#008659", reason: "南京復興站禁未裝袋自行車進出" };
    if (sn.indexOf("大安站") !== -1) return { id: "tp_r05", fromName: "大安站", fromBadge: "紅/文湖", fromColor: "#e3002c", reason: "大安站禁未裝袋自行車進出" };
    if (sn.indexOf("文湖線") !== -1) {
      var brMap = { "動物園": "tp_br01", "木柵": "tp_br01", "科技大樓": "tp_br08", "大直": "tp_br14", "劍南路": "tp_br15", "內湖": "tp_br19", "南港展覽館": "tp_br24" };
      var brId = brMap[kw] || "tp_br01";
      var brFound = DATA.findStationById(brId);
      return { id: brId, fromName: brFound ? brFound.station.name : "文湖線車站", fromBadge: "文湖 BR", fromColor: "#a66c1a", reason: "文湖線全線不開放未裝袋整車" };
    }
    if (sn.indexOf("環狀線") !== -1) {
      var yMap = { "十四張": "nt_y08", "景安": "nt_y11", "板橋": "nt_y16", "頭前庄": "nt_y18", "新北產業園區": "nt_y20" };
      var yId = yMap[kw] || "nt_y16";
      var yFound = DATA.findStationById(yId);
      return { id: yId, fromName: yFound ? yFound.station.name : "環狀線車站", fromBadge: "環狀 Y", fromColor: "#b89c00", reason: "環狀線不開放未裝袋整車" };
    }
    if (sn.indexOf("板橋站") !== -1) return { id: "tra_bq_seasonal", fromName: "臺鐵板橋站", fromBadge: "臺鐵", fromColor: "#1d4ed8", reason: "耶誕城週末暫停兩鐵人車同行" };
    if (sn.indexOf("高鐵臺中") !== -1) return { id: "tc_g17", fromName: "高鐵臺中站 (中捷)", fromBadge: "中捷綠線", fromColor: "#4f8f47", reason: "中捷高鐵臺中站不開放一般單車" };
    if (sn.indexOf("左營") !== -1) return { id: "kh_r16", fromName: "高捷左營站", fromBadge: "高捷紅線", fromColor: "#d11a3c", reason: "2026 新制禁一般整車進出" };
    if (sn.indexOf("高捷") !== -1) {
      var khMap = { "高雄車站": "kh_r11", "高雄火車站": "kh_r11", "美麗島": "kh_o05", "凹子底": "kh_r13", "巨蛋": "kh_r14", "高雄巨蛋": "kh_r14", "凱旋": "kh_r06", "哈瑪星": "kh_o01", "西子灣": "kh_o01" };
      var khId = khMap[kw] || "kh_r11";
      var khFound = DATA.findStationById(khId);
      return { id: khId, fromName: khFound ? khFound.station.name : "高捷管制站", fromBadge: "高捷", fromColor: "#d11a3c", reason: "2026 新制禁一般整車進出" };
    }
    return null;
  }

  function resolveNearestAlternatives(startStation, alerts, bikeType, eventDate, originText) {
    var blocked = inferBlockedStationId(startStation, alerts, bikeType, eventDate, originText);
    if (!blocked || !DATA.STATION_NEAREST_ALTS || !DATA.findStationById) return null;
    var rawAlts = DATA.STATION_NEAREST_ALTS[blocked.id] || [];
    var items = [];
    for (var i = 0; i < rawAlts.length; i++) {
      var a = rawAlts[i];
      var found = DATA.findStationById(a.targetId);
      if (!found) continue;
      items.push({
        targetId: a.targetId,
        target: found,
        lineKey: GROUP_LINE_KEY[found.group.id] || "TRA",
        distKm: a.distKm,
        bikeMin: a.bikeMin,
        note: a.note
      });
    }
    items.sort(function (x, y) { return x.distKm - y.distKm; });
    if (!items.length) return null;
    return {
      fromName: blocked.fromName,
      fromBadge: blocked.fromBadge,
      fromColor: blocked.fromColor,
      reason: blocked.reason,
      alternatives: items
    };
  }

  function formatDurationMin(mins) {
    if (mins == null || isNaN(mins) || mins <= 0) return "";
    if (mins < 60) return mins + " 分鐘";
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    return m ? h + " 小時 " + m + " 分" : h + " 小時";
  }

  function formatClock(totalMin) {
    if (totalMin == null) return "";
    return PARSER.minToTime(totalMin);
  }

  function buildGoogleMapsBikeUrl(stops) {
    if (!stops || stops.length < 2) return "";
    var clean = stops.map(function (s) {
      return String(s).replace(/[（(][^）)]*[）)]/g, "").trim();
    }).filter(Boolean);
    if (clean.length < 2) return "";
    var params = new URLSearchParams({
      api: "1",
      travelmode: "bicycling",
      origin: clean[0],
      destination: clean[clean.length - 1]
    });
    if (clean.length > 2) {
      params.set("waypoints", clean.slice(1, clean.length - 1).slice(0, 6).join("|"));
    }
    return "https://www.google.com/maps/dir/?" + params.toString();
  }

  function parseRouteStops(eventState) {
    var route = String(eventState.route || "").trim();
    var loc = String(eventState.location || "").trim();
    var rawStops = [];
    if (route) {
      rawStops = route
        .split(/\s*(?:→|➔|➡|->)\s*/)
        .map(function (s) { return s.replace(/^[起終]點[:：\s]*/, "").trim(); })
        .filter(Boolean);
    }
    if (!rawStops.length && loc) {
      rawStops = [loc];
    }
    return rawStops;
  }

  function parseDistanceFromDesc(eventState) {
    var hay = [eventState.description, eventState.rawText, eventState.route].filter(Boolean).join(" ");
    var m = hay.match(/(?:距離|全長|全程|總長|里程|約)?[:：\s~]*(\d{1,4}(?:\.\d)?)\s*(?:km|公里)/i);
    if (!m) return null;
    var val = Number(m[1]);
    return (val >= 1 && val <= 1500) ? val : null;
  }

  function parseElevationFromDesc(eventState) {
    var hay = [eventState.description, eventState.rawText, eventState.route].filter(Boolean).join(" ");
    var m = hay.match(/(?:總?爬升|海拔|落差)[^\d]{0,6}(\d{2,5})\s*(?:m|公尺|米)/i);
    if (!m) return null;
    var val = Number(m[1]);
    return (val >= 20 && val <= 10000) ? val : null;
  }

  function isMultiLapRoute(eventState) {
    var hay = [eventState.description, eventState.rawText, eventState.route].filter(Boolean).join(" ");
    return /(?:[1-9]\s*[~～\-]\s*[2-9]\s*[趟圈]|依分組重複|重複騎|折返多趟|單趟)/.test(hay);
  }

  function extractScheduleMilestones(eventState) {
    var source = eventState.rawText || eventState.description || "";
    if (!source) return [];
    var lines = String(source).replace(/\r\n?/g, "\n").split("\n");
    var out = [];
    var seen = {};

    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i].trim();
      if (!raw) continue;
      // Ignore header lines containing an overall time range (e.g. 08:00–11:00)
      if (/\d{1,2}:\d{2}\s*[-–—~～至到]\s*\d{1,2}:\d{2}/.test(raw)) continue;

      // Bullet / timeline line: "▪️ 08:15 正式出發、暖身騎乘" or "08:30 中社路爬坡開始"
      var m = raw.match(/^[^\d\w\u4e00-\u9fff]{0,6}(\d{1,2}:\d{2})(?:前|左右|後)?[\s:：\-–—]+(.+)$/);
      if (m) {
        var mins = PARSER.timeToMin(m[1]);
        var label = m[2].replace(/[。.\s]+$/, "").trim();
        if (mins != null && label && !/^(?:https?:|www\.)/i.test(label)) {
          var key = mins + "|" + label;
          if (!seen[key]) {
            seen[key] = true;
            out.push({ min: mins, clock: formatClock(mins), text: label });
          }
        }
      }
    }

    out.sort(function (a, b) { return a.min - b.min; });
    return out;
  }

  function scoreStopMilestoneMatch(stopName, milestoneText) {
    var sClean = String(stopName || "")
      .replace(/[（(][^）)]*[）)]/g, "")
      .replace(/(?:集合|地點|時間|活動|起點|終點|解散|騎乘|路線|依分組|重複|門市)/g, "")
      .trim();
    var mClean = String(milestoneText || "").trim();
    if (!sClean || !mClean) return 0;

    // Extract contiguous CJK / alphanumeric segments from stop name
    var chunks = sClean.match(/[\u4e00-\u9fff]{2,}|[A-Za-z0-9]{2,}/g) || [];
    var best = 0;
    var stopWords = { "開始": 1, "正式": 1, "出發": 1, "抵達": 1, "集合": 1, "結束": 1, "解散": 1, "騎車": 1, "騎乘": 1 };
    for (var c = 0; c < chunks.length; c++) {
      var chunk = chunks[c];
      if (chunk.length >= 3 && mClean.indexOf(chunk) !== -1) {
        best += 4;
        continue;
      }
      var matched2 = {};
      for (var k = 0; k <= chunk.length - 2; k++) {
        var bi = chunk.slice(k, k + 2);
        if (stopWords[bi] || matched2[bi]) continue;
        if (mClean.indexOf(bi) !== -1) {
          matched2[bi] = true;
          best += 2;
        }
      }
    }
    return best;
  }

  function matchMilestonesToStops(filteredStops, milestones, startMin, endMin, skippedFirstAsStation) {
    var assigned = {};
    if (!milestones || !milestones.length || filteredStops.length < 3) return assigned;

    var startIdx = skippedFirstAsStation ? 0 : 1;
    var endIdx = filteredStops.length - 2;
    var used = {};
    var prevMin = startMin != null ? startMin : -1;

    for (var i = startIdx; i <= endIdx; i++) {
      var bestIdx = -1;
      var bestScore = 0;
      for (var j = 0; j < milestones.length; j++) {
        if (used[j]) continue;
        var ms = milestones[j];
        if (startMin != null && !skippedFirstAsStation && ms.min <= startMin) continue;
        if (endMin != null && ms.min >= endMin) continue;
        if (ms.min < prevMin) continue;

        var sc = scoreStopMilestoneMatch(filteredStops[i], ms.text);
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = j;
        }
      }
      if (bestIdx !== -1 && bestScore >= 2) {
        used[bestIdx] = true;
        prevMin = milestones[bestIdx].min;
        assigned[i] = milestones[bestIdx];
      }
    }
    return assigned;
  }

  function isStationUsableForBike(group, station, bikeType) {
    if (!group || !station) return false;
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    if (group.operator === "thsr") return isBagged;
    if (group.operator === "kh_lrt") return bikeType === "folded_bag" || bikeType === "folded_unbagged";
    if (group.operator === "nt_circular") return isBagged;
    if ((group.operator === "nt_lrt" || group.operator === "kh_mrt") && bikeType === "ebike_assist") return false;
    if (group.operator === "kh_mrt" && (bikeType === "folded_bag" || bikeType === "folded_unbagged")) return true;
    return !station.restricted || isBagged;
  }

  function cleanStationCoreName(name) {
    return String(name || "")
      .replace(/^臺鐵\s*|^高鐵\s*|^捷運\s*|^北捷\s*|^高捷\s*|^中捷\s*|^機捷\s*/, "")
      .replace(/[（(][^）)]*[）)]/g, "")
      .replace(/火車站$|車站$|站$/, "")
      .trim();
  }

  function isStopRestrictedForBike(stopText, bikeType) {
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    if (isBagged || !stopText) return false;
    for (var i = 0; i < DATA.RESTRICTED_STATION_ALERTS.length; i++) {
      var rule = DATA.RESTRICTED_STATION_ALERTS[i];
      if (rule.seasonalDateRange) continue;
      if (rule.operator === "kh_mrt" && bikeType === "folded_unbagged") continue;
      for (var k = 0; k < rule.match.length; k++) {
        if (stopText.indexOf(rule.match[k]) !== -1) return true;
      }
    }
    return false;
  }

  function collectHubUsableStations(hubMatchList, bikeType) {
    var out = [];
    var seen = {};
    for (var i = 0; i < hubMatchList.length; i++) {
      var hub = hubMatchList[i].hub;
      var list = hub.usableStations || [];
      for (var j = 0; j < list.length; j++) {
        var entry = list[j];
        if (seen[entry.stationId]) continue;
        var found = DATA.findStationById ? DATA.findStationById(entry.stationId) : null;
        if (!found) continue;
        if (!isStationUsableForBike(found.group, found.station, bikeType)) continue;
        seen[entry.stationId] = true;
        out.push({
          stationId: entry.stationId,
          target: found,
          lineKey: GROUP_LINE_KEY[found.group.id] || "TRA",
          distKm: entry.distKm,
          bikeMin: entry.bikeMin,
          role: entry.role || "both",
          note: entry.note || found.station.note || "",
          hubArea: hub.area
        });
      }
    }
    return out;
  }

  function resolveTransferInfo(boardingGroupId, destGroupId, bikeType) {
    if (!boardingGroupId || !destGroupId) return null;
    if (boardingGroupId === destGroupId) {
      return {
        sameLine: true,
        estMin: 18,
        stations: [],
        avoidNote: "",
        summary: "同路線直達免轉乘（車程約 15–25 分鐘）"
      };
    }
    var pairKey = [boardingGroupId, destGroupId].sort().join("|");
    var info = DATA.BIKE_LINE_TRANSFERS ? DATA.BIKE_LINE_TRANSFERS[pairKey] : null;
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    if (!info) return null;
    if (isBagged) {
      return {
        sameLine: false,
        estMin: Math.max(15, info.estMin - 5),
        stations: info.stations,
        avoidNote: "",
        summary: "已裝攜車袋：任一交會轉乘站皆可正常站內轉乘（免繞道禁運站）"
      };
    }
    return {
      sameLine: false,
      estMin: info.estMin,
      stations: info.stations,
      avoidNote: info.avoidNote || "",
      summary: info.summary
    };
  }

  function buildUsableStationsPlan(eventState, advice, opts) {
    var bikeType = advice.bikeType;
    var stops = parseRouteStops(eventState);
    var firstStop = stops[0] || "";
    var lastStop = stops.length > 1 ? stops[stops.length - 1] : "";

    var startStopHubs = matchHubs(firstStop || eventState.location || "");
    var endStopHubs = matchHubs(lastStop);
    var startUsablePool = collectHubUsableStations(startStopHubs, bikeType);
    var endUsablePool = collectHubUsableStations(endStopHubs, bikeType);
    var allRouteUsable = collectHubUsableStations(advice.hubMatches, bikeType);

    // Effective bike-usable boarding station (either selected open station, or nearest usable alternative)
    var effectiveBoarding = null;
    if (advice.nearestAltBundle && advice.nearestAltBundle.alternatives.length) {
      var topAlt = advice.nearestAltBundle.alternatives[0];
      effectiveBoarding = {
        target: topAlt.target,
        lineKey: topAlt.lineKey,
        substitutedFrom: {
          name: advice.nearestAltBundle.fromName,
          badge: advice.nearestAltBundle.fromBadge,
          color: advice.nearestAltBundle.fromColor,
          reason: advice.nearestAltBundle.reason
        },
        distKm: topAlt.distKm,
        bikeMin: topAlt.bikeMin,
        note: topAlt.note
      };
    } else if (advice.startStation && isStationUsableForBike(advice.startStation.group, advice.startStation.station, bikeType)) {
      effectiveBoarding = {
        target: advice.startStation,
        lineKey: GROUP_LINE_KEY[advice.startStation.group.id] || "TRA",
        substitutedFrom: null,
        distKm: 0,
        bikeMin: 0,
        note: advice.startStation.station.note || "此站開放攜車進站"
      };
    }

    // All bike-usable stations on the boarding line (for clear listing right after start station dropdown)
    var lineGroup = effectiveBoarding
      ? effectiveBoarding.target.group
      : (advice.startStation ? advice.startStation.group : null);
    var lineUsableStations = [];
    var lineRestrictedStations = [];
    if (lineGroup) {
      for (var i = 0; i < lineGroup.stations.length; i++) {
        var st = lineGroup.stations[i];
        if (isStationUsableForBike(lineGroup, st, bikeType)) {
          lineUsableStations.push(st);
        } else {
          lineRestrictedStations.push(st);
        }
      }
    }

    // Determine active bike-usable access station near the cycling route's start
    var activeAccess = null;
    var routeOriginHasHub = startUsablePool.length > 0;
    if (opts && opts.preferredDestStationId) {
      activeAccess =
        startUsablePool.find(function (x) { return x.stationId === opts.preferredDestStationId; }) ||
        allRouteUsable.find(function (x) { return x.stationId === opts.preferredDestStationId; }) ||
        null;
    }
    if (!activeAccess && routeOriginHasHub) {
      // If user explicitly switched start station to a station already in startUsablePool, honor it!
      if (effectiveBoarding && !effectiveBoarding.substitutedFrom) {
        var matchedOwn = startUsablePool.find(function (x) {
          return x.stationId === effectiveBoarding.target.station.id;
        });
        if (matchedOwn) activeAccess = matchedOwn;
      }
      // If event location or first stop explicitly names one of the hub's usable stations (e.g. 瑞芳火車站, 汐止, 宜蘭)
      if (!activeAccess) {
        var locHay = [eventState.location, firstStop].filter(Boolean).join(" ");
        var namedAccess = startUsablePool.find(function (x) {
          var core = cleanStationCoreName(x.target.station.name);
          return core && core.length >= 2 && locHay.indexOf(core) !== -1;
        });
        if (namedAccess) activeAccess = namedAccess;
      }
      if (!activeAccess) {
        activeAccess =
          startUsablePool.find(function (x) { return x.role === "access" || x.role === "both"; }) ||
          startUsablePool[0];
      }
    }
    if (!activeAccess && effectiveBoarding) {
      activeAccess = {
        stationId: effectiveBoarding.target.station.id,
        target: effectiveBoarding.target,
        lineKey: effectiveBoarding.lineKey,
        distKm: effectiveBoarding.distKm,
        bikeMin: effectiveBoarding.bikeMin,
        role: "access",
        note: effectiveBoarding.substitutedFrom
          ? "替代原禁運站「" + effectiveBoarding.substitutedFrom.name + "」（騎行約 " + effectiveBoarding.distKm + " km・" + effectiveBoarding.bikeMin + " 分）"
          : effectiveBoarding.note,
        fromBoarding: true
      };
    }

    // Determine bike-usable retreat / return station near the cycling route's end
    var retreatStation = null;
    if (endUsablePool.length > 0) {
      // Prefer explicit retreat role, or station whose name matches lastStop, else activeAccess if same hub
      var endNamed = endUsablePool.find(function (x) {
        var core = cleanStationCoreName(x.target.station.name);
        return core && lastStop.indexOf(core) !== -1;
      });
      var endRetreat = endUsablePool.find(function (x) { return x.role === "retreat"; });
      if (endNamed) {
        retreatStation = endNamed;
      } else if (endRetreat) {
        retreatStation = endRetreat;
      } else if (activeAccess && endUsablePool.some(function (x) { return x.stationId === activeAccess.stationId; })) {
        retreatStation = activeAccess;
      } else {
        retreatStation = endUsablePool[0];
      }
    } else if (activeAccess && stops.length >= 2) {
      // Check if event looks like a loop returning to same region
      var sameHubEnd = startStopHubs.length && allRouteUsable.some(function (x) { return x.stationId === activeAccess.stationId; });
      if (sameHubEnd) retreatStation = activeAccess;
    }

    // Inter-line transit transfer plan when boarding station != activeAccess station
    var transitLeg = null;
    if (effectiveBoarding && activeAccess && effectiveBoarding.target.station.id !== activeAccess.target.station.id) {
      var transfer = resolveTransferInfo(effectiveBoarding.target.group.id, activeAccess.target.group.id, bikeType);
      if (transfer) {
        transitLeg = {
          from: effectiveBoarding,
          to: activeAccess,
          transfer: transfer
        };
      }
    }

    // Combined destination usable station choices (deduped)
    var destinationChoices = [];
    var seenChoice = {};
    startUsablePool.concat(endUsablePool, allRouteUsable).forEach(function (item) {
      if (!seenChoice[item.stationId]) {
        seenChoice[item.stationId] = true;
        destinationChoices.push(item);
      }
    });

    return {
      effectiveBoarding: effectiveBoarding,
      lineGroup: lineGroup,
      lineUsableStations: lineUsableStations,
      lineRestrictedStations: lineRestrictedStations,
      activeAccess: activeAccess,
      retreatStation: retreatStation,
      destinationChoices: destinationChoices,
      transitLeg: transitLeg
    };
  }

  function formatStationTitle(station) {
    if (!station) return "";
    var name = station.name || "";
    var code = station.code || "";
    if (!code) return name;
    if (/（[^）]+）$/.test(name)) {
      return name.replace(/）$/, " " + code + "）");
    }
    return name + "（" + code + "）";
  }

  function stationStopNum(code) {
    var m = String(code || "").match(/(\d+)/);
    return m ? Number(m[1]) : null;
  }

  function stationIndexInGroup(group, stationId) {
    if (!group || !group.stations) return -1;
    for (var i = 0; i < group.stations.length; i++) {
      if (group.stations[i].id === stationId) return i;
    }
    return -1;
  }

  function estimateTransitMinutes(fromTarget, toTarget, transferInfo) {
    if (!fromTarget || !toTarget) return 0;
    if (fromTarget.station.id === toTarget.station.id) return 0;
    var gA = fromTarget.group;
    var gB = toTarget.group;
    var nA = stationStopNum(fromTarget.station.code);
    var nB = stationStopNum(toTarget.station.code);

    if (gA.id === gB.id) {
      var idxA = stationIndexInGroup(gA, fromTarget.station.id);
      var idxB = stationIndexInGroup(gB, toTarget.station.id);
      var stopDiff = (nA != null && nB != null) ? Math.abs(nA - nB) : Math.abs(idxA - idxB);
      if (gA.id === "tra") return Math.max(12, Math.min(180, Math.abs(idxA - idxB) * 10));
      if (gA.id === "thsr") return Math.max(12, Math.min(100, Math.abs(idxA - idxB) * 14));
      if (gA.id === "ty_a") return Math.max(8, Math.min(60, Math.round(stopDiff * 3.2 + 2)));
      if (gA.id === "nt_lrt" || gA.id === "kh_lrt") return Math.max(8, Math.min(40, Math.round(stopDiff * 2.5 + 2)));
      return Math.max(6, Math.min(48, Math.round(stopDiff * 2.3 + 2)));
    }

    // Refine Taipei MRT cross-line estimates using actual bike-allowed transfer hub stop counts
    var pairKey = [gA.id, gB.id].sort().join("|");
    var byGroup = {};
    byGroup[gA.id] = nA;
    byGroup[gB.id] = nB;

    if (pairKey === "tp_o|tp_r" && byGroup.tp_o != null && byGroup.tp_r != null) {
      var viaDongmen = Math.abs(byGroup.tp_o - 6) + Math.abs(byGroup.tp_r - 7);
      var viaMinquan = Math.abs(byGroup.tp_o - 11) + Math.abs(byGroup.tp_r - 13);
      var minStopsOR = Math.min(viaDongmen, viaMinquan);
      return Math.max(14, Math.min(55, Math.round(minStopsOR * 2.3) + 6));
    }
    if (pairKey === "tp_g|tp_o" && byGroup.tp_g != null && byGroup.tp_o != null) {
      var viaGuting = Math.abs(byGroup.tp_g - 9) + Math.abs(byGroup.tp_o - 5);
      var viaSongjiang = Math.abs(byGroup.tp_g - 15) + Math.abs(byGroup.tp_o - 8);
      return Math.max(12, Math.min(50, Math.round(Math.min(viaGuting, viaSongjiang) * 2.3) + 6));
    }
    if (pairKey === "tp_g|tp_r" && byGroup.tp_g != null && byGroup.tp_r != null) {
      var viaCks = Math.abs(byGroup.tp_g - 10) + Math.abs(byGroup.tp_r - 8);
      return Math.max(12, Math.min(50, Math.round(viaCks * 2.3) + 6));
    }
    if (pairKey === "tp_bl|tp_g" && byGroup.tp_bl != null && byGroup.tp_g != null) {
      var viaXimen = Math.abs(byGroup.tp_bl - 11) + Math.abs(byGroup.tp_g - 12);
      return Math.max(10, Math.min(48, Math.round(viaXimen * 2.3) + 5));
    }
    if (pairKey === "tp_bl|tp_r" && byGroup.tp_bl != null && byGroup.tp_r != null) {
      var viaXimenCks = Math.abs(byGroup.tp_bl - 11) + 2 + Math.abs(byGroup.tp_r - 8);
      return Math.max(18, Math.min(60, Math.round(viaXimenCks * 2.3) + 10));
    }
    if (pairKey === "tp_bl|tp_o" && byGroup.tp_bl != null && byGroup.tp_o != null) {
      var viaXimenGuting = Math.abs(byGroup.tp_bl - 11) + 3 + Math.abs(byGroup.tp_o - 5);
      return Math.max(18, Math.min(60, Math.round(viaXimenGuting * 2.3) + 10));
    }

    if (transferInfo && transferInfo.estMin) return transferInfo.estMin;
    if (gA.id === "tra" || gB.id === "tra") return 50;
    return 35;
  }

  var FIRST_TRAIN_MAP = {
    tp_mrt: 360, nt_lrt: 360, nt_circular: 360, ty_mrt: 330,
    tc_mrt: 360, kh_mrt: 360, kh_lrt: 390, tra: 300, thsr: 360
  };

  function isBanqiaoChristmasland(isoDate) {
    if (!isoDate) return false;
    var mmdd = isoDate.slice(5);
    if (mmdd < "11-13" || mmdd > "12-27") return false;
    var dt = parseIsoDateLocal(isoDate);
    if (!dt) return false;
    var dow = dt.getDay();
    return dow === 5 || dow === 6 || dow === 0;
  }

  function checkMrtWindow(opId, bikeType, dayType, boardMin) {
    var op = DATA.OPERATORS[opId];
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    var firstTrainMin = FIRST_TRAIN_MAP[opId] != null ? FIRST_TRAIN_MAP[opId] : 360;
    var wrapped = ((boardMin % 1440) + 1440) % 1440;
    if (wrapped >= 60 && wrapped < firstTrainMin) {
      return {
        ok: false,
        reason: "early_first_train",
        firstTrainClock: formatClock(firstTrainMin),
        message: "須於 " + formatClock(boardMin) + " 進" + (op ? op.shortName : "捷運") + "，早於首班車（約 " + formatClock(firstTrainMin) + "）"
      };
    }
    if (op && !isBagged && opId !== "tra" && opId !== "thsr") {
      var isKhFoldFree = opId === "kh_mrt" && bikeType === "folded_unbagged";
      var windows = dayType.isHoliday ? op.holidayWindows : op.weekdayWindows;
      if (!isKhFoldFree && windows && windows.length && !isMinuteInWindows(wrapped, windows)) {
        return {
          ok: false,
          reason: "outside_window",
          firstTrainClock: formatClock(firstTrainMin),
          message: formatClock(boardMin) + " 非" + op.shortName + (dayType.isHoliday ? "假日" : "平日") + "未裝袋開放時段（開放：" + windows.map(function (w) { return w.label; }).join("、") + "）"
        };
      }
    }
    return {
      ok: true,
      reason: "ok",
      firstTrainClock: formatClock(firstTrainMin),
      message: formatClock(boardMin) + " 在" + (op ? op.shortName : "捷運") + (isBagged ? "裝袋全時段" : (dayType.isHoliday ? "假日開放" : "平日離峰開放")) + "時段內"
    };
  }

  function getTraStationIdxMap(tt) {
    var map = {};
    if (!tt || !tt.stations) return map;
    for (var i = 0; i < tt.stations.length; i++) {
      map[tt.stations[i].id] = i;
    }
    return map;
  }

  function queryTraTrainsForDate(isoDate, fromTraId, toTraId, bikeType) {
    var tt = global.BIKE_TRA_TIMETABLE;
    if (!tt || !tt.trains || !tt.stations) {
      return { available: false, all: [], eligible: [], isExactDate: false, updatedAt: "" };
    }
    var idxMap = getTraStationIdxMap(tt);
    var fromIdx = idxMap[fromTraId];
    var toIdx = idxMap[toTraId];
    if (fromIdx == null || toIdx == null || fromIdx === toIdx) {
      return { available: false, all: [], eligible: [], isExactDate: false, updatedAt: tt.updatedAt || "" };
    }

    var dt = parseIsoDateLocal(isoDate);
    var dow = dt ? dt.getDay() : 0;
    var inRange = Boolean(isoDate && tt.dateRange && isoDate >= tt.dateRange[0] && isoDate <= tt.dateRange[1]);
    var trainIdxs = (isoDate && tt.byDate && tt.byDate[isoDate])
      ? tt.byDate[isoDate]
      : (tt.byDow && tt.byDow[String(dow)]) || [];

    var all = [];
    for (var i = 0; i < trainIdxs.length; i++) {
      var tr = tt.trains[trainIdxs[i]];
      if (!tr) continue;
      var stops = tr[3];
      var depMin = null;
      var arrMin = null;
      var fromPos = -1;
      for (var k = 0; k < stops.length; k += 3) {
        if (stops[k] === fromIdx) {
          fromPos = k;
          depMin = stops[k + 2];
        } else if (fromPos !== -1 && stops[k] === toIdx) {
          arrMin = stops[k + 1];
          break;
        }
      }
      if (depMin == null || arrMin == null || arrMin <= depMin) continue;
      all.push({
        trainNo: tr[0],
        classIdx: tr[1],
        className: (tt.classes && tt.classes[tr[1]]) || "臺鐵",
        bikeFlag: tr[2] === 1,
        depMin: depMin,
        arrMin: arrMin,
        depClock: formatClock(depMin),
        arrClock: formatClock(arrMin),
        durationMin: arrMin - depMin,
        isLocal: tr[1] <= 2
      });
    }

    all.sort(function (a, b) { return a.depMin - b.depMin || a.arrMin - b.arrMin; });
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    var eligible = isBagged ? all.slice() : all.filter(function (t) { return t.bikeFlag; });

    return {
      available: true,
      isExactDate: inRange,
      dateNote: inRange
        ? (isoDate + " 臺鐵官方班表")
        : ("同星期定期班表參考（同步：" + (tt.updatedAt || "2026") + "）"),
      updatedAt: tt.updatedAt || "",
      dateRange: tt.dateRange || [],
      all: all,
      eligible: eligible
    };
  }

  function getAllowedInterchanges(mrtGroupId, bikeType, isoDate) {
    var list = DATA.MRT_TRA_INTERCHANGES || [];
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    var xmas = isBanqiaoChristmasland(isoDate);
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var hub = list[i];
      if (!hub.mrtGroups || hub.mrtGroups.indexOf(mrtGroupId) === -1) continue;
      if (hub.baggedOnly && !isBagged && !(hub.khFoldAllowed && bikeType === "folded_unbagged")) continue;
      if (hub.christmaslandRestricted && !isBagged && xmas) continue;
      var mrtTarget = DATA.findStationById ? DATA.findStationById(hub.mrtId) : null;
      var traTarget = DATA.findStationById ? DATA.findStationById(hub.traId) : null;
      if (!mrtTarget || !traTarget) continue;
      out.push({
        hub: hub,
        mrtTarget: mrtTarget,
        traTarget: traTarget,
        transferMin: isBagged ? hub.transferMinBagged : hub.transferMinUnbagged
      });
    }
    return out;
  }

  function queryReturnTraTrains(isoDate, fromTraId, toTraId, bikeType, earliestDepMin) {
    if (!fromTraId || !toTraId || fromTraId === toTraId || earliestDepMin == null) return [];
    var q = queryTraTrainsForDate(isoDate, fromTraId, toTraId, bikeType);
    if (!q.available || !q.eligible.length) return [];
    var out = [];
    for (var i = 0; i < q.eligible.length; i++) {
      if (q.eligible[i].depMin >= earliestDepMin) {
        out.push(q.eligible[i]);
        if (out.length >= 3) break;
      }
    }
    return out;
  }

  function buildTraConnectionPlan(eventState, advice, opts) {
    if (eventState.isAllDay) return null;
    if (!global.BIKE_TRA_TIMETABLE) return null;
    var startMin = PARSER.timeToMin(eventState.startTime);
    var endMin = PARSER.timeToMin(eventState.endTime);
    if (startMin == null) return null;
    var plan = advice.usablePlan;
    if (!plan) return null;

    var fromStation = plan.effectiveBoarding || plan.activeAccess;
    var toStation = plan.activeAccess || plan.effectiveBoarding;
    if (!fromStation || !toStation) return null;
    if (fromStation.target.station.id === toStation.target.station.id) return null;

    var fromOp = fromStation.target.group.operator;
    var toOp = toStation.target.group.operator;
    var fromIsTra = fromOp === "tra";
    var toIsTra = toOp === "tra";
    if (!fromIsTra && !toIsTra) return null;

    var isBagged = advice.bikeType === "folded_bag" || advice.bikeType === "dismantled_bag";
    var isoDate = eventState.startDate;
    var altBridgeMin = fromStation.substitutedFrom ? (fromStation.bikeMin || 0) : 0;
    var lastMileMin = (toStation.bikeMin > 0 && !toStation.fromBoarding) ? toStation.bikeMin : 0;
    var lastMileKm = lastMileMin > 0 ? toStation.distKm : 0;
    var traExitMin = 5;
    var traBoardBuf = isBagged ? 10 : 15;
    var selectedKey = (opts && opts.selectedTrainKey) || "";
    var earliestAllowedDep = startMin >= 360 ? 240 : 0; // avoid 01:00 overnight trains for daytime rides

    var mode = (fromIsTra && toIsTra) ? "tra_direct" : (!fromIsTra && toIsTra ? "mrt_to_tra" : "tra_to_mrt");
    var candidates = [];
    var baggedHint = null;
    var dateNote = "";
    var isExactDate = false;
    var updatedAt = global.BIKE_TRA_TIMETABLE.updatedAt || "";

    if (mode === "tra_direct") {
      var qDirect = queryTraTrainsForDate(isoDate, fromStation.target.station.id, toStation.target.station.id, advice.bikeType);
      if (!qDirect.available) return null;
      dateNote = qDirect.dateNote;
      isExactDate = qDirect.isExactDate;

      var latestArr = startMin - lastMileMin - traExitMin;
      var onTime = qDirect.eligible.filter(function (t) { return t.depMin >= earliestAllowedDep && t.arrMin <= latestArr; });
      var afterList = qDirect.eligible.filter(function (t) { return t.depMin >= earliestAllowedDep && t.arrMin > latestArr; });

      // Pick up to 3 best on-time trains (latest departures) + 1 next train if helpful
      var picked = onTime.slice(-3);
      if (afterList.length && (picked.length < 3 || !onTime.length)) {
        picked.push(afterList[0]);
      }

      for (var d = 0; d < picked.length; d++) {
        var tr = picked[d];
        var arriveMeetupMin = tr.arrMin + traExitMin + lastMileMin;
        var slackMin = startMin - arriveMeetupMin;
        var boardMin = tr.depMin - traBoardBuf;
        var departMin = boardMin - altBridgeMin;
        var key = fromStation.target.station.id + ":" + tr.trainNo;
        candidates.push({
          key: key,
          mode: mode,
          train: tr,
          hub: null,
          traFromTarget: fromStation.target,
          traToTarget: toStation.target,
          mrtMin: 0,
          mrtBoardBuf: 0,
          hubTransferMin: 0,
          traBoardBuf: traBoardBuf,
          traExitMin: traExitMin,
          departMin: departMin,
          boardMin: boardMin,
          exitMin: tr.arrMin + traExitMin,
          arriveMeetupMin: arriveMeetupMin,
          slackMin: slackMin,
          onTime: slackMin >= 0,
          feasible: slackMin >= 0,
          mrtCheck: { ok: true, message: "" },
          score: (slackMin >= 0 ? 10000 : -5000) + departMin
        });
      }

      if (!isBagged && !onTime.length) {
        var baggedOnTime = qDirect.all.filter(function (t) { return !t.bikeFlag && t.depMin >= earliestAllowedDep && t.arrMin <= latestArr; });
        if (baggedOnTime.length) {
          var bt = baggedOnTime[baggedOnTime.length - 1];
          baggedHint = "若改裝攜車袋，可搭 " + bt.trainNo + " 次" + bt.className + "（" + bt.depClock + " → " + bt.arrClock + "）準時抵達。";
        }
      }
    } else if (mode === "mrt_to_tra") {
      var hubsM2T = getAllowedInterchanges(fromStation.target.group.id, advice.bikeType, isoDate);
      if (!hubsM2T.length) return null;
      var latestArrM2T = startMin - lastMileMin - traExitMin;
      var rawOpts = [];
      var baggedBest = null;

      for (var h = 0; h < hubsM2T.length; h++) {
        var item = hubsM2T[h];
        var qH = queryTraTrainsForDate(isoDate, item.hub.traId, toStation.target.station.id, advice.bikeType);
        if (!qH.available) continue;
        dateNote = qH.dateNote;
        isExactDate = qH.isExactDate;

        var sameAsHubMrt = fromStation.target.station.id === item.mrtTarget.station.id;
        var mrtTfInfo = sameAsHubMrt ? null : resolveTransferInfo(fromStation.target.group.id, item.mrtTarget.group.id, advice.bikeType);
        var mrtMin = sameAsHubMrt ? 0 : estimateTransitMinutes(fromStation.target, item.mrtTarget, mrtTfInfo);
        var mrtBoardBuf = sameAsHubMrt ? 0 : (isBagged ? 5 : 8);
        var hubTransferMin = item.transferMin;

        var hubOnTime = qH.eligible.filter(function (t) { return t.depMin >= earliestAllowedDep && t.arrMin <= latestArrM2T; });
        var hubAfter = qH.eligible.filter(function (t) { return t.depMin >= earliestAllowedDep && t.arrMin > latestArrM2T; });
        var poolH = hubOnTime.slice(-3);
        if (hubAfter.length) poolH.push(hubAfter[0]);

        for (var j = 0; j < poolH.length; j++) {
          var trH = poolH[j];
          var mrtArrHubMin = trH.depMin - hubTransferMin;
          var mrtRideDepMin = mrtArrHubMin - mrtMin;
          var mrtBoardMin = mrtRideDepMin - mrtBoardBuf;
          var departMinH = mrtBoardMin - altBridgeMin;
          var arriveMeetupMinH = trH.arrMin + traExitMin + lastMileMin;
          var slackMinH = startMin - arriveMeetupMinH;
          var mrtCheck = sameAsHubMrt
            ? { ok: true, reason: "ok", message: "已於 " + item.hub.name + "，免搭捷運直接轉乘臺鐵" }
            : checkMrtWindow(fromOp, advice.bikeType, advice.dayType, mrtBoardMin);

          var feasible = slackMinH >= 0 && mrtCheck.ok;
          var sameLineBonus = fromStation.target.group.id === item.mrtTarget.group.id ? 6 : 0;
          var score = (feasible ? 20000 : (slackMinH >= 0 ? 5000 : (mrtCheck.ok ? 2000 : -5000))) + departMinH + sameLineBonus;

          rawOpts.push({
            key: item.hub.traId + ":" + trH.trainNo,
            mode: mode,
            train: trH,
            hub: item,
            mrtTfInfo: mrtTfInfo,
            traFromTarget: item.traTarget,
            traToTarget: toStation.target,
            sameAsHubMrt: sameAsHubMrt,
            mrtMin: mrtMin,
            mrtBoardBuf: mrtBoardBuf,
            hubTransferMin: hubTransferMin,
            traBoardBuf: 0,
            traExitMin: traExitMin,
            departMin: departMinH,
            boardMin: mrtBoardMin,
            mrtRideDepMin: mrtRideDepMin,
            mrtArrHubMin: mrtArrHubMin,
            exitMin: trH.arrMin + traExitMin,
            arriveMeetupMin: arriveMeetupMinH,
            slackMin: slackMinH,
            onTime: slackMinH >= 0,
            feasible: feasible,
            mrtCheck: mrtCheck,
            score: score
          });
        }

        if (!isBagged && !hubOnTime.length) {
          var bagList = qH.all.filter(function (t) { return !t.bikeFlag && t.depMin >= earliestAllowedDep && t.arrMin <= latestArrM2T; });
          if (bagList.length) {
            var bLast = bagList[bagList.length - 1];
            if (!baggedBest || bLast.depMin > baggedBest.train.depMin) {
              baggedBest = { hubName: item.hub.name, train: bLast };
            }
          }
        }
      }

      if (baggedBest) {
        baggedHint = "若改裝攜車袋，可於" + baggedBest.hubName + "改搭 " + baggedBest.train.trainNo + " 次" + baggedBest.train.className + "（" + baggedBest.train.depClock + " → " + baggedBest.train.arrClock + "）。";
      }

      // Deduplicate by trainNo (keep highest-scoring hub for each train), then keep top 4 options sorted by departure time
      var bestByTrain = {};
      for (var r = 0; r < rawOpts.length; r++) {
        var ro = rawOpts[r];
        if (!bestByTrain[ro.train.trainNo] || ro.score > bestByTrain[ro.train.trainNo].score) {
          bestByTrain[ro.train.trainNo] = ro;
        }
      }
      var deduped = Object.keys(bestByTrain).map(function (k) { return bestByTrain[k]; });
      deduped.sort(function (a, b) { return b.score - a.score; });
      candidates = deduped.slice(0, 4).sort(function (a, b) { return a.train.depMin - b.train.depMin; });
    } else if (mode === "tra_to_mrt") {
      var hubsT2M = getAllowedInterchanges(toStation.target.group.id, advice.bikeType, isoDate);
      if (!hubsT2M.length) return null;
      var rawT2M = [];

      for (var h2 = 0; h2 < hubsT2M.length; h2++) {
        var item2 = hubsT2M[h2];
        var qH2 = queryTraTrainsForDate(isoDate, fromStation.target.station.id, item2.hub.traId, advice.bikeType);
        if (!qH2.available) continue;
        dateNote = qH2.dateNote;
        isExactDate = qH2.isExactDate;

        var sameAsDestMrt = toStation.target.station.id === item2.mrtTarget.station.id;
        var mrtTf2 = sameAsDestMrt ? null : resolveTransferInfo(item2.mrtTarget.group.id, toStation.target.group.id, advice.bikeType);
        var mrtMin2 = sameAsDestMrt ? 0 : estimateTransitMinutes(item2.mrtTarget, toStation.target, mrtTf2);
        var hubTransferMin2 = item2.transferMin;
        var afterTraMin = hubTransferMin2 + mrtMin2 + lastMileMin;
        var latestTraArr2 = startMin - afterTraMin;

        var onTime2 = qH2.eligible.filter(function (t) { return t.depMin >= earliestAllowedDep && t.arrMin <= latestTraArr2; });
        var after2 = qH2.eligible.filter(function (t) { return t.depMin >= earliestAllowedDep && t.arrMin > latestTraArr2; });
        var pool2 = onTime2.slice(-3);
        if (after2.length) pool2.push(after2[0]);

        for (var j2 = 0; j2 < pool2.length; j2++) {
          var tr2 = pool2[j2];
          var mrtBoardMin2 = tr2.arrMin + hubTransferMin2 - 4;
          var mrtExitMin2 = tr2.arrMin + hubTransferMin2 + mrtMin2;
          var arriveMeetupMin2 = mrtExitMin2 + lastMileMin;
          var slackMin2 = startMin - arriveMeetupMin2;
          var traBoardMin2 = tr2.depMin - traBoardBuf;
          var departMin2 = traBoardMin2 - altBridgeMin;
          var mrtCheck2 = sameAsDestMrt
            ? { ok: true, reason: "ok", message: "" }
            : checkMrtWindow(toOp, advice.bikeType, advice.dayType, mrtBoardMin2);

          var feasible2 = slackMin2 >= 0 && mrtCheck2.ok;
          var score2 = (feasible2 ? 20000 : (slackMin2 >= 0 ? 5000 : -5000)) + departMin2;

          rawT2M.push({
            key: item2.hub.traId + ":" + tr2.trainNo,
            mode: mode,
            train: tr2,
            hub: item2,
            mrtTfInfo: mrtTf2,
            traFromTarget: fromStation.target,
            traToTarget: item2.traTarget,
            sameAsDestMrt: sameAsDestMrt,
            mrtMin: mrtMin2,
            mrtBoardBuf: 0,
            hubTransferMin: hubTransferMin2,
            traBoardBuf: traBoardBuf,
            traExitMin: 0,
            departMin: departMin2,
            boardMin: traBoardMin2,
            mrtBoardMin: mrtBoardMin2,
            exitMin: mrtExitMin2,
            arriveMeetupMin: arriveMeetupMin2,
            slackMin: slackMin2,
            onTime: slackMin2 >= 0,
            feasible: feasible2,
            mrtCheck: mrtCheck2,
            score: score2
          });
        }
      }

      var bestByTrain2 = {};
      for (var r2 = 0; r2 < rawT2M.length; r2++) {
        var ro2 = rawT2M[r2];
        if (!bestByTrain2[ro2.train.trainNo] || ro2.score > bestByTrain2[ro2.train.trainNo].score) {
          bestByTrain2[ro2.train.trainNo] = ro2;
        }
      }
      var deduped2 = Object.keys(bestByTrain2).map(function (k) { return bestByTrain2[k]; });
      deduped2.sort(function (a, b) { return b.score - a.score; });
      candidates = deduped2.slice(0, 4).sort(function (a, b) { return a.train.depMin - b.train.depMin; });
    }

    // Choose active candidate (user-selected if valid, else highest score)
    var active = null;
    if (selectedKey && candidates.length) {
      active = candidates.find(function (c) { return c.key === selectedKey; }) || null;
    }
    if (!active && candidates.length) {
      active = candidates.reduce(function (best, cur) {
        return (!best || cur.score > best.score) ? cur : best;
      }, null);
    }

    // Query return TRA trains after the ride ends
    var returnTrains = [];
    var returnFromName = "";
    var returnToName = "";
    if (active && endMin != null) {
      var retSt = plan.retreatStation || toStation;
      var retBikeMin = (retSt && retSt.bikeMin > 0) ? retSt.bikeMin : 0;
      if (mode === "tra_direct" && retSt && retSt.target.group.operator === "tra") {
        returnTrains = queryReturnTraTrains(isoDate, retSt.target.station.id, fromStation.target.station.id, advice.bikeType, endMin + retBikeMin + 12);
        returnFromName = cleanStationCoreName(retSt.target.station.name);
        returnToName = cleanStationCoreName(fromStation.target.station.name);
      } else if (mode === "mrt_to_tra" && active.hub && retSt && retSt.target.group.operator === "tra") {
        returnTrains = queryReturnTraTrains(isoDate, retSt.target.station.id, active.hub.hub.traId, advice.bikeType, endMin + retBikeMin + 12);
        returnFromName = cleanStationCoreName(retSt.target.station.name);
        returnToName = cleanStationCoreName(active.hub.traTarget.station.name);
      } else if (mode === "tra_to_mrt" && active.hub) {
        var retMrtDur = active.mrtMin + active.hubTransferMin;
        returnTrains = queryReturnTraTrains(isoDate, active.hub.hub.traId, fromStation.target.station.id, advice.bikeType, endMin + retBikeMin + retMrtDur);
        returnFromName = cleanStationCoreName(active.hub.traTarget.station.name);
        returnToName = cleanStationCoreName(fromStation.target.station.name);
      }
    }

    return {
      mode: mode,
      isBagged: isBagged,
      isExactDate: isExactDate,
      dateNote: dateNote,
      updatedAt: updatedAt,
      candidates: candidates,
      active: active,
      baggedHint: baggedHint,
      returnTrains: returnTrains,
      returnFromName: returnFromName,
      returnToName: returnToName,
      officialUrl: isBagged
        ? "https://www.trc.com.tw/tra-tip-web/tip/tip001/tip112/gobytime"
        : "https://www.trc.com.tw/tra-tip-web/tip/tip00D/tipD11/view22"
    };
  }

  function buildDeparturePlan(eventState, advice) {
    if (eventState.isAllDay) return null;
    var startMin = PARSER.timeToMin(eventState.startTime);
    if (startMin == null) return null;
    var plan = advice.usablePlan;
    if (!plan) return null;

    var fromStation = plan.effectiveBoarding || plan.activeAccess;
    var toStation = plan.activeAccess || plan.effectiveBoarding;
    if (!fromStation && !toStation) return null;

    var stops = parseRouteStops(eventState);
    var meetupName = eventState.location || stops[0] || "集合地點";
    var isBagged = advice.bikeType === "folded_bag" || advice.bikeType === "dismantled_bag";
    var altBridgeMin = (fromStation && fromStation.substitutedFrom) ? (fromStation.bikeMin || 0) : 0;
    var lastMileMin = (toStation && toStation.bikeMin > 0 && !toStation.fromBoarding) ? toStation.bikeMin : 0;
    var lastMileKm = lastMileMin > 0 ? toStation.distKm : 0;

    // Real TRA / MRT+TRA timetable-anchored departure plan!
    var traConn = advice.traConnection;
    if (traConn && traConn.active) {
      var act = traConn.active;
      var tr = act.train;
      var totalLeadMinT = startMin - act.departMin;
      var traLabel = tr.trainNo + " 次" + tr.className + (tr.bikeFlag && !isBagged ? "（兩鐵）" : "");
      var fromTraShort = cleanStationCoreName(act.traFromTarget.station.name);
      var toTraShort = cleanStationCoreName(act.traToTarget.station.name);

      var stepsT = [];
      if (altBridgeMin > 0) stepsT.push({ label: "改騎至可用站", min: altBridgeMin, kind: "warn" });
      if (act.mode === "tra_direct") {
        stepsT.push({ label: isBagged ? "臺鐵候車" : "購兩鐵票/電梯", min: act.traBoardBuf, kind: "neutral" });
        stepsT.push({ label: tr.trainNo + "次 " + tr.depClock + "→" + tr.arrClock, min: tr.durationMin, kind: "transit" });
        if (lastMileMin > 0) stepsT.push({ label: "出站騎往集合點", min: lastMileMin + act.traExitMin, kind: "bike" });
      } else if (act.mode === "mrt_to_tra") {
        if (act.mrtMin > 0) {
          stepsT.push({ label: "搭捷運至" + act.hub.hub.name, min: act.mrtMin + act.mrtBoardBuf, kind: "transit" });
        }
        stepsT.push({ label: act.hub.hub.name + "轉乘購票", min: act.hubTransferMin, kind: "neutral" });
        stepsT.push({ label: tr.trainNo + "次 " + tr.depClock + "→" + tr.arrClock, min: tr.durationMin, kind: "transit" });
        if (lastMileMin > 0) stepsT.push({ label: "出站騎往集合點", min: lastMileMin + act.traExitMin, kind: "bike" });
      } else if (act.mode === "tra_to_mrt") {
        stepsT.push({ label: isBagged ? "臺鐵候車" : "購兩鐵票/電梯", min: act.traBoardBuf, kind: "neutral" });
        stepsT.push({ label: tr.trainNo + "次 " + tr.depClock + "→" + tr.arrClock, min: tr.durationMin, kind: "transit" });
        stepsT.push({ label: act.hub.hub.name + "轉捷運", min: act.hubTransferMin, kind: "neutral" });
        if (act.mrtMin > 0) stepsT.push({ label: "搭捷運至終點站", min: act.mrtMin, kind: "transit" });
        if (lastMileMin > 0) stepsT.push({ label: "出站騎往集合點", min: lastMileMin, kind: "bike" });
      }

      var statusT = act.feasible ? "ok" : "no";
      var msgT = "";
      if (!act.onTime) {
        msgT = "最近可搭 " + traLabel + "（" + fromTraShort + " " + tr.depClock + " → " + toTraShort + " " + tr.arrClock + "）將晚集合點約 " + Math.abs(act.slackMin) + " 分鐘。" + (traConn.baggedHint || "建議提早或改裝攜車袋。");
      } else if (!act.mrtCheck.ok) {
        msgT = "欲銜接 " + traLabel + "（" + fromTraShort + " " + tr.depClock + " 開），" + act.mrtCheck.message + "；建議直接騎至" + act.hub.hub.name + "搭車或選下方較晚班次。";
      } else {
        var slackText = act.slackMin > 0 ? "（提早 " + act.slackMin + " 分抵集合點）" : "（準時抵集合點）";
        msgT = "銜接 " + traLabel + "（" + fromTraShort + " " + tr.depClock + " → " + toTraShort + " " + tr.arrClock + "）" + slackText;
      }

      return {
        fromStation: fromStation,
        toStation: toStation,
        fromDisplay: formatStationTitle(fromStation.target.station),
        toDisplay: formatStationTitle(toStation.target.station),
        substitutedFromName: fromStation.substitutedFrom ? fromStation.substitutedFrom.name : "",
        hasTransitRide: true,
        hasTraSchedule: true,
        traActive: act,
        meetupName: meetupName,
        meetupClock: formatClock(startMin),
        departClock: formatClock(act.departMin),
        boardClock: formatClock(act.boardMin),
        exitClock: formatClock(act.exitMin),
        arriveMeetupClock: formatClock(act.arriveMeetupMin),
        altBridgeMin: altBridgeMin,
        bufferMin: act.traBoardBuf || act.mrtBoardBuf,
        transitMin: tr.durationMin + (act.mrtMin || 0) + (act.hubTransferMin || 0),
        lastMileMin: lastMileMin,
        lastMileKm: lastMileKm,
        totalLeadMin: totalLeadMinT,
        totalLeadText: formatDurationMin(totalLeadMinT),
        steps: stepsT,
        boardingStatus: statusT,
        boardingMessage: msgT
      };
    }

    var hasTransitRide = Boolean(
      fromStation && toStation && fromStation.target.station.id !== toStation.target.station.id
    );
    var transferInfo = (plan.transitLeg && plan.transitLeg.transfer) ? plan.transitLeg.transfer : null;
    var transitMin = hasTransitRide ? estimateTransitMinutes(fromStation.target, toStation.target, transferInfo) : 0;

    var opId = fromStation.target.group.operator;
    var op = DATA.OPERATORS[opId];
    var isRail = opId === "tra" || opId === "thsr";
    var bufferMin = hasTransitRide
      ? (isRail ? 15 : (isBagged ? 5 : 8))
      : 5;

    var totalLeadMin = altBridgeMin + bufferMin + transitMin + lastMileMin;
    var departMin = startMin - totalLeadMin;
    var boardMin = startMin - (bufferMin + transitMin + lastMileMin);
    var exitMin = startMin - lastMileMin;

    // Check first train & bike-allowed boarding window at boardMin
    var firstTrainMin = FIRST_TRAIN_MAP[opId] != null ? FIRST_TRAIN_MAP[opId] : 360;
    var wrappedBoardMin = ((boardMin % 1440) + 1440) % 1440;

    var boardingStatus = "ok";
    var boardingMessage = "";
    if (traConn && !traConn.active) {
      boardingStatus = "no";
      boardingMessage = "此區間目前查無" + (isBagged ? "直達臺鐵班次" : "開放兩鐵人車同行之直達班次") + "。" + (traConn.baggedHint || "建議改裝攜車袋或於臺鐵官網查轉乘班次。");
    } else if (hasTransitRide && wrappedBoardMin >= 60 && wrappedBoardMin < firstTrainMin) {
      boardingStatus = "no";
      boardingMessage = "建議進站時間 " + formatClock(boardMin) + " 早於" + (op ? op.shortName : "軌道") + "首班車（約 " + formatClock(firstTrainMin) + "），可能趕不上集合，建議改直接騎往集合點或共乘。";
    } else if (op && !isBagged && opId !== "tra" && opId !== "thsr") {
      var isKhFoldFree = opId === "kh_mrt" && advice.bikeType === "folded_unbagged";
      var windows = advice.dayType.isHoliday ? op.holidayWindows : op.weekdayWindows;
      if (!isKhFoldFree && windows && windows.length && !isMinuteInWindows(wrappedBoardMin, windows)) {
        boardingStatus = "no";
        boardingMessage = "建議進站時間 " + formatClock(boardMin) + " 尚未開放未裝袋整車進站（" + (advice.dayType.isHoliday ? "假日" : "平日") + "開放：" + windows.map(function (w) { return w.label; }).join("、") + "），建議改裝攜車袋。";
      } else if (hasTransitRide) {
        boardingMessage = formatClock(boardMin) + " 在" + op.shortName + (advice.dayType.isHoliday ? "假日" : "平日離峰") + "開放攜車時段內";
      }
    } else if (hasTransitRide && op) {
      boardingMessage = isBagged
        ? formatClock(boardMin) + " 裝攜車袋比照一般行李全時段可進站"
        : formatClock(boardMin) + " 請確認" + op.shortName + "對應班次時刻與兩鐵名額";
    }

    var steps = [];
    if (altBridgeMin > 0) {
      steps.push({ label: "改騎至可用站", min: altBridgeMin, kind: "warn" });
    }
    if (hasTransitRide) {
      steps.push({ label: isRail ? "購票候車緩衝" : (isBagged ? "進站候車" : "購票/電梯候車"), min: bufferMin, kind: "neutral" });
      steps.push({ label: (transferInfo && !transferInfo.sameLine ? "搭車＋轉乘" : "搭車時間"), min: transitMin, kind: "transit" });
    } else {
      steps.push({ label: "出站整裝緩衝", min: bufferMin, kind: "neutral" });
    }
    if (lastMileMin > 0) {
      steps.push({ label: "出站騎往集合點", min: lastMileMin, kind: "bike" });
    }

    return {
      fromStation: fromStation,
      toStation: toStation,
      fromDisplay: formatStationTitle(fromStation.target.station),
      toDisplay: formatStationTitle(toStation.target.station),
      substitutedFromName: fromStation.substitutedFrom ? fromStation.substitutedFrom.name : "",
      hasTransitRide: hasTransitRide,
      hasTraSchedule: false,
      traActive: null,
      meetupName: meetupName,
      meetupClock: formatClock(startMin),
      departClock: formatClock(departMin),
      boardClock: formatClock(boardMin),
      exitClock: formatClock(exitMin),
      altBridgeMin: altBridgeMin,
      bufferMin: bufferMin,
      transitMin: transitMin,
      lastMileMin: lastMileMin,
      lastMileKm: lastMileKm,
      totalLeadMin: totalLeadMin,
      totalLeadText: formatDurationMin(totalLeadMin),
      steps: steps,
      boardingStatus: boardingStatus,
      boardingMessage: boardingMessage
    };
  }

  function buildRouteDiagram(eventState, advice) {
    var stops = parseRouteStops(eventState);
    var plan = advice.usablePlan;
    var depPlan = advice.departurePlan;
    var activeAccess = plan ? plan.activeAccess : null;
    var retreatStation = plan ? plan.retreatStation : null;
    if (!stops.length && !activeAccess) return null;

    var startMin = eventState.isAllDay ? null : PARSER.timeToMin(eventState.startTime);
    var endMin = eventState.isAllDay ? null : PARSER.timeToMin(eventState.endTime);
    var totalRideDistKm = parseDistanceFromDesc(eventState);
    var elevationM = parseElevationFromDesc(eventState);
    var multiLap = isMultiLapRoute(eventState);

    var rideWindowMin = null;
    if (startMin != null && endMin != null) {
      var diff = endMin - startMin;
      if (diff <= 0) diff += 1440;
      if (diff >= 30 && diff <= 960) rideWindowMin = diff;
    }
    var estRideMin = rideWindowMin != null
      ? rideWindowMin
      : (totalRideDistKm ? Math.max(60, Math.round((totalRideDistKm / 18) * 60)) : null);

    // Filter cycling stops: only skip stops[0] if it is literally the same station/town name (e.g. 福隆) or a blocked station name (e.g. 台北車站)
    var filteredStops = stops.slice();
    var skippedFirstAsStation = false;
    if (filteredStops.length && activeAccess) {
      var accessCore = cleanStationCoreName(activeAccess.target.station.name);
      var firstClean = filteredStops[0].replace(/[（(][^）)]*[）)]/g, "").trim();
      var firstIsSameAsAccess = Boolean(
        accessCore &&
        (firstClean === accessCore || firstClean === accessCore + "站" || firstClean === accessCore + "車站" || firstClean === accessCore + "火車站" || firstClean === activeAccess.target.station.name)
      );
      var firstLooksLikeStation = /(?:車站|火車站|捷運|北車|站$)/.test(firstClean);
      var firstIsBlockedOrigin = firstLooksLikeStation && isStopRestrictedForBike(firstClean, advice.bikeType) &&
        (activeAccess.fromBoarding || (advice.nearestAltBundle && firstClean.indexOf(cleanStationCoreName(advice.nearestAltBundle.fromName)) !== -1));
      if ((firstIsSameAsAccess || firstIsBlockedOrigin) && filteredStops.length >= 2) {
        filteredStops.shift();
        skippedFirstAsStation = true;
      }
    }

    // Match real schedule timestamps from the pasted announcement instead of faking equal splits
    var milestones = extractScheduleMilestones(eventState);
    var matchedMilestones = matchMilestonesToStops(filteredStops, milestones, startMin, endMin, skippedFirstAsStation);
    var singleDirectLeg = filteredStops.length === 2 && !skippedFirstAsStation && !multiLap;

    var nodes = [];
    var warmUpMin = 0;

    // Anchor Node 1: The BIKE-USABLE station (NOT the user's home or blocked departure point!)
    if (activeAccess) {
      var accessSt = activeAccess.target.station;
      var accessGr = activeAccess.target.group;
      var hasWarmUp = !skippedFirstAsStation && filteredStops.length > 0 && activeAccess.bikeMin > 0;
      warmUpMin = hasWarmUp ? activeAccess.bikeMin : 0;

      var exitClock = (depPlan && depPlan.hasTraSchedule && depPlan.exitClock)
        ? depPlan.exitClock
        : (startMin != null ? formatClock(hasWarmUp ? (startMin - warmUpMin) : startMin) : "");

      var accessSub = activeAccess.fromBoarding
        ? ("可攜車出發站・" + activeAccess.note)
        : ("近集合點可攜車使用站・" + activeAccess.note);

      var connLabel = "";
      if (filteredStops.length > 0) {
        if (hasWarmUp) {
          connLabel = "出站暖身騎往集合點・約 " + activeAccess.distKm + " km・" + activeAccess.bikeMin + " 分鐘";
        } else {
          connLabel = "由此可攜車站出發進入路線";
        }
      }

      nodes.push({
        kind: "usable-station",
        name: formatStationTitle(accessSt),
        badge: accessGr.shortBadge,
        color: accessGr.color,
        sub: accessSub,
        clock: exitClock ? (hasWarmUp ? exitClock + " 出站" : exitClock) : "",
        connector: filteredStops.length ? { dashed: hasWarmUp, color: accessGr.color, label: connLabel } : null
      });
    }

    // Middle Cycling Route Stops
    var hasSeparateRetreat = Boolean(
      retreatStation &&
      filteredStops.length > 0 &&
      !(activeAccess && filteredStops.length === 1 && retreatStation.stationId === activeAccess.stationId)
    );

    for (var i = 0; i < filteredStops.length; i++) {
      var isFirst = i === 0;
      var isLast = i === filteredStops.length - 1;
      var matchedMs = matchedMilestones[i] || null;
      var eta = null;
      if (startMin != null) {
        if (isFirst && !skippedFirstAsStation) eta = startMin;
        else if (isLast && endMin != null) eta = endMin;
        else if (matchedMs) eta = matchedMs.min;
      }

      var stopNum = skippedFirstAsStation ? i + 1 : i;
      var roleLabel = isFirst
        ? (skippedFirstAsStation ? "騎行首段" : "活動集合／起點")
        : isLast
          ? "騎行終點"
          : (matchedMs ? ("途經站 " + stopNum + "・" + matchedMs.text) : ("途經站 " + stopNum));

      var conn = null;
      if (!isLast) {
        var legLabel = "";
        if (singleDirectLeg && totalRideDistKm) {
          legLabel = "全程約 " + totalRideDistKm + " km" + (elevationM ? "・爬升 " + elevationM + " m" : "");
        }
        conn = {
          dashed: false,
          color: "#0f766e",
          label: legLabel
        };
      } else if (hasSeparateRetreat) {
        var rDist = retreatStation.distKm;
        var rMin = retreatStation.bikeMin;
        conn = {
          dashed: true,
          color: retreatStation.target.group.color,
          label: (rDist && rMin)
            ? "騎往回程可攜車站・約 " + rDist + " km・" + rMin + " 分鐘"
            : "前往回程可攜車撤退站"
        };
      }

      nodes.push({
        kind: isFirst ? "origin" : isLast ? "dest" : "stop",
        name: filteredStops[i],
        badge: "",
        color: isLast ? "#15803d" : "#0f766e",
        sub: roleLabel,
        clock: eta != null ? formatClock(eta) : "",
        connector: conn
      });
    }

    // Final Node: Bike-usable retreat/return station
    var retreatMin = 0;
    if (hasSeparateRetreat) {
      var retSt = retreatStation.target.station;
      var retGr = retreatStation.target.group;
      retreatMin = retreatStation.bikeMin || 0;
      var retClock = endMin != null ? formatClock(endMin + retreatMin) : "";
      nodes.push({
        kind: "retreat-station",
        name: formatStationTitle(retSt),
        badge: retGr.shortBadge,
        color: retGr.color,
        sub: "回程可攜車撤退站・" + (retreatStation.note || "可攜車搭車返程"),
        clock: retClock ? retClock + " 進站" : "",
        connector: null
      });
    }

    // Transit summary banner (synced 100% with departurePlan & real TRA timetable!)
    var transitBanner = null;
    var traAct = (advice.traConnection && advice.traConnection.active) ? advice.traConnection.active : null;
    if (traAct) {
      var trInfo = traAct.train;
      var fromStB = (plan && plan.effectiveBoarding) ? plan.effectiveBoarding : (depPlan && depPlan.fromStation);
      var toStB = activeAccess || (depPlan && depPlan.toStation);
      var trDesc = trInfo.trainNo + " 次" + trInfo.className + (trInfo.bikeFlag && !advice.traConnection.isBagged ? "（兩鐵）" : "");
      var tfSummary = "";
      if (traAct.mode === "tra_direct") {
        tfSummary = "直達 " + trDesc + "：" + cleanStationCoreName(traAct.traFromTarget.station.name) + " " + trInfo.depClock + " 開 → " + cleanStationCoreName(traAct.traToTarget.station.name) + " " + trInfo.arrClock + " 抵（" + trInfo.durationMin + " 分）";
      } else if (traAct.mode === "mrt_to_tra") {
        tfSummary = "於「" + traAct.hub.hub.name + "」轉乘 " + trDesc + "（" + trInfo.depClock + " 開 → " + trInfo.arrClock + " 抵，含轉乘購票 " + traAct.hubTransferMin + " 分）";
      } else {
        tfSummary = "搭 " + trDesc + "（" + trInfo.depClock + " → " + trInfo.arrClock + "）於「" + traAct.hub.hub.name + "」轉捷運（" + traAct.hubTransferMin + " 分）";
      }
      transitBanner = {
        fromName: formatStationTitle(fromStB.target.station),
        fromBadge: fromStB.target.group.shortBadge,
        fromColor: fromStB.target.group.color,
        substitutedFromName: fromStB.substitutedFrom ? fromStB.substitutedFrom.name : "",
        substitutedKm: fromStB.substitutedFrom ? fromStB.distKm : 0,
        substitutedMin: fromStB.substitutedFrom ? fromStB.bikeMin : 0,
        toName: formatStationTitle(toStB.target.station),
        toBadge: toStB.target.group.shortBadge,
        toColor: toStB.target.group.color,
        transferText: tfSummary,
        avoidNote: (plan && plan.transitLeg && plan.transitLeg.transfer && plan.transitLeg.transfer.avoidNote) || "",
        estTransitMin: depPlan ? depPlan.transitMin : trInfo.durationMin,
        suggestBoardClock: depPlan ? depPlan.boardClock : ""
      };
    } else if (plan && plan.transitLeg) {
      var tl = plan.transitLeg;
      var estTransitMin = (depPlan && depPlan.transitMin) ? depPlan.transitMin : (tl.transfer.estMin || 25);
      var suggestBoardClock = depPlan ? depPlan.boardClock : (startMin != null ? formatClock(startMin - warmUpMin - estTransitMin - 8) : "");
      transitBanner = {
        fromName: formatStationTitle(tl.from.target.station),
        fromBadge: tl.from.target.group.shortBadge,
        fromColor: tl.from.target.group.color,
        substitutedFromName: tl.from.substitutedFrom ? tl.from.substitutedFrom.name : "",
        substitutedKm: tl.from.substitutedFrom ? tl.from.distKm : 0,
        substitutedMin: tl.from.substitutedFrom ? tl.from.bikeMin : 0,
        toName: formatStationTitle(tl.to.target.station),
        toBadge: tl.to.target.group.shortBadge,
        toColor: tl.to.target.group.color,
        transferText: tl.transfer.summary,
        avoidNote: tl.transfer.avoidNote,
        estTransitMin: estTransitMin,
        suggestBoardClock: suggestBoardClock
      };
    }

    // Build Google Maps bicycling URL anchored on BIKE-USABLE stations (NOT home/blocked departure!)
    var gStops = filteredStops.slice();
    if (activeAccess) {
      gStops.unshift(activeAccess.target.station.name);
    }
    if (hasSeparateRetreat) {
      var lastG = gStops[gStops.length - 1] || "";
      var retCore = cleanStationCoreName(retreatStation.target.station.name);
      if (!retCore || lastG.indexOf(retCore) === -1) {
        gStops.push(retreatStation.target.station.name);
      }
    }

    var totalMin = (estRideMin || 0) + warmUpMin + retreatMin;
    var distanceSummary = "";
    if (totalRideDistKm) {
      distanceSummary = (multiLap ? "單趟約 " : "約 ") + totalRideDistKm + " km" + (elevationM ? "／爬升 " + elevationM + " m" : "");
    } else if (elevationM) {
      distanceSummary = "爬升約 " + elevationM + " m";
    }

    return {
      nodes: nodes,
      transitBanner: transitBanner,
      activeAccess: activeAccess,
      retreatStation: hasSeparateRetreat ? retreatStation : null,
      warmUpMin: warmUpMin,
      totalRideDistKm: totalRideDistKm,
      elevationM: elevationM,
      isMultiLap: multiLap,
      distanceSummary: distanceSummary,
      estRideMin: estRideMin,
      totalMin: totalMin > 0 ? totalMin : null,
      totalMinText: totalMin > 0 ? formatDurationMin(totalMin) : "",
      googleMapsUrl: buildGoogleMapsBikeUrl(gStops),
      hasMultiStops: nodes.length >= 2,
      textRoute: nodes.map(function (n) { return n.name + (n.clock ? "(" + n.clock + ")" : ""); }).join(" → ")
    };
  }

  function buildCalendarSummaryLines(advice) {
    var lines = [];
    lines.push("【大眾運輸攜車建議（" + advice.bikeTypeObj.shortLabel + "｜" + advice.dayType.reason + "）】");
    var dp = advice.departurePlan;
    var traConn = advice.traConnection;
    if (dp) {
      var leadLine = "⏰ 建議出發時間：" + dp.departClock + "（從 " + (dp.substitutedFromName || dp.fromDisplay) + " 出發，共提前 " + dp.totalLeadText + "，準時 " + dp.meetupClock + " 抵「" + dp.meetupName + "」）";
      lines.push(leadLine);
      if (dp.steps && dp.steps.length) {
        lines.push("  時間估算：" + dp.steps.map(function (s) { return s.label + " " + s.min + " 分"; }).join(" ＋ "));
      }
    }
    if (traConn && traConn.active) {
      var ta = traConn.active;
      var t = ta.train;
      var tName = t.trainNo + " 次" + t.className + (t.bikeFlag && !traConn.isBagged ? "（兩鐵）" : "");
      lines.push("🚆 銜接臺鐵班次：" + tName + "｜" + cleanStationCoreName(ta.traFromTarget.station.name) + " " + t.depClock + " 開 → " + cleanStationCoreName(ta.traToTarget.station.name) + " " + t.arrClock + " 抵（" + t.durationMin + " 分）");
      if (ta.hub) {
        lines.push("  轉乘樞紐：" + ta.hub.hub.name + "（預留轉乘購票 " + ta.hubTransferMin + " 分）");
      }
      if (traConn.returnTrains && traConn.returnTrains.length) {
        var retStr = traConn.returnTrains.map(function (rt) { return rt.trainNo + "次 " + rt.depClock + "→" + rt.arrClock; }).join("、");
        lines.push("  回程班次（" + traConn.returnFromName + "→" + traConn.returnToName + "）：" + retStr);
      }
    }
    var plan = advice.usablePlan;
    if (plan && plan.effectiveBoarding) {
      var eb = plan.effectiveBoarding;
      if (eb.substitutedFrom) {
        lines.push("⚠ 原站「" + eb.substitutedFrom.name + "」禁未裝袋整車，建議改由最近可用站上車：");
        lines.push("  ▸ [" + eb.target.group.shortBadge + "] " + formatStationTitle(eb.target.station) + " 約 " + eb.distKm + " km・騎 " + eb.bikeMin + " 分");
      } else {
        lines.push("▸ 可攜車上車站：[" + eb.target.group.shortBadge + "] " + formatStationTitle(eb.target.station));
      }
    }
    if (plan && plan.transitLeg && !(traConn && traConn.active)) {
      lines.push("▸ 軌道轉乘建議：" + plan.transitLeg.transfer.summary + "（約 " + (dp ? dp.transitMin : plan.transitLeg.transfer.estMin) + " 分）");
      if (plan.transitLeg.transfer.avoidNote) {
        lines.push("  ⚠ " + plan.transitLeg.transfer.avoidNote);
      }
    }
    if (plan && plan.activeAccess && (!plan.effectiveBoarding || plan.activeAccess.stationId !== plan.effectiveBoarding.target.station.id)) {
      var aa = plan.activeAccess;
      lines.push("▸ 活動附近可攜車下車站：[" + aa.target.group.shortBadge + "] " + formatStationTitle(aa.target.station) + (aa.distKm ? "・距起點約 " + aa.distKm + " km / " + aa.bikeMin + " 分" : ""));
    }
    if (advice.routeDiagram && advice.routeDiagram.nodes.length >= 2) {
      lines.push("▸ 可攜車站點路線與時間參考：" + advice.routeDiagram.textRoute);
      if (advice.routeDiagram.totalMinText) {
        lines.push("  活動含接駁：" + advice.routeDiagram.totalMinText + (advice.routeDiagram.distanceSummary ? "（" + advice.routeDiagram.distanceSummary + "）" : ""));
      }
    }
    if (advice.hubMatches.length) {
      for (var h = 0; h < Math.min(2, advice.hubMatches.length); h++) {
        var hm = advice.hubMatches[h];
        lines.push("▸ " + hm.hub.area + "：");
        for (var o = 0; o < hm.hub.bestOptions.length; o++) {
          var opt = hm.hub.bestOptions[o];
          lines.push("  - " + opt.label + "：" + opt.detail);
        }
      }
    }
    for (var e = 0; e < advice.operatorChecks.length; e++) {
      var ec = advice.operatorChecks[e];
      var icon = ec.status === "ok" ? "✓" : ec.status === "warn" ? "△" : "✗";
      lines.push(icon + " " + ec.op.shortName + "：" + ec.verdict);
    }
    lines.push("※ 規定與時刻依 2026 官方公告／臺鐵 OpenData 整理，連假或大型活動請出發前再確認。");
    return lines.join("\n");
  }

  function buildCompactTransitNote(advice) {
    var dp = advice.departurePlan;
    var plan = advice.usablePlan;
    var traConn = advice.traConnection;
    if (!dp && (!plan || (!plan.effectiveBoarding && !plan.activeAccess))) return "";

    var titlePrefix = (traConn && traConn.active)
      ? (traConn.mode === "tra_direct" ? "臺鐵兩鐵行程" : "捷運＋臺鐵行程")
      : "捷運／兩鐵行程";
    var lines = ["【" + titlePrefix + "（" + advice.bikeTypeObj.shortLabel + "）】"];

    if (dp && traConn && traConn.active) {
      var ta = traConn.active;
      var t = ta.train;
      var tLabel = t.trainNo + " 次" + t.className + (t.bikeFlag && !traConn.isBagged ? "（兩鐵）" : "");
      var fromTraName = cleanStationCoreName(ta.traFromTarget.station.name);
      var toTraName = cleanStationCoreName(ta.traToTarget.station.name);

      lines.push("建議出發：" + dp.departClock + "（提前 " + dp.totalLeadText + "，" + dp.meetupClock + " 集合）");
      if (ta.mode === "mrt_to_tra") {
        if (ta.mrtMin > 0) {
          lines.push("捷運段：[" + dp.fromStation.target.group.shortBadge + "] " + dp.fromDisplay + " " + formatClock(ta.mrtRideDepMin) + " → " + ta.hub.hub.name + " " + formatClock(ta.mrtArrHubMin) + " 抵（轉乘購票 " + ta.hubTransferMin + " 分）");
        } else {
          lines.push("轉乘站：" + ta.hub.hub.name + "（預留購票/電梯 " + ta.hubTransferMin + " 分）");
        }
        lines.push("臺鐵班次：" + tLabel + "｜" + fromTraName + " " + t.depClock + " 開 → " + toTraName + " " + t.arrClock + " 抵（" + t.durationMin + " 分）");
      } else if (ta.mode === "tra_to_mrt") {
        lines.push("臺鐵班次：" + tLabel + "｜" + fromTraName + " " + t.depClock + " 開 → " + toTraName + " " + t.arrClock + " 抵（" + t.durationMin + " 分）");
        lines.push("轉乘捷運：於 " + ta.hub.hub.name + " 轉乘（" + ta.hubTransferMin + " 分）→ " + dp.toDisplay + "（" + dp.exitClock + " 出站）");
      } else {
        lines.push("臺鐵班次：" + tLabel + "｜" + fromTraName + " " + t.depClock + " 開 → " + toTraName + " " + t.arrClock + " 抵（" + t.durationMin + " 分）");
      }
      if (dp.lastMileMin > 0) {
        lines.push("出站接駁：" + dp.exitClock + " 出站，騎約 " + dp.lastMileKm + " km / " + dp.lastMileMin + " 分 → " + dp.arriveMeetupClock + " 抵集合點");
      }
      if (traConn.returnTrains && traConn.returnTrains.length) {
        lines.push("回程參考（" + traConn.returnFromName + "→" + traConn.returnToName + "）：" + traConn.returnTrains.slice(0, 2).map(function (rt) { return rt.trainNo + "次 " + rt.depClock + "→" + rt.arrClock; }).join(" / "));
      }
      if (dp.boardingStatus === "no" && dp.boardingMessage) {
        lines.push("⚠ 注意：" + dp.boardingMessage);
      }
      return lines.join("\n");
    }

    if (dp) {
      lines.push("建議出發：" + dp.departClock + "（提前 " + dp.totalLeadText + "，" + dp.meetupClock + " 集合）");
      var fromBadge = dp.fromStation ? "[" + dp.fromStation.target.group.shortBadge + "] " : "";
      var toBadge = dp.toStation ? "[" + dp.toStation.target.group.shortBadge + "] " : "";
      if (dp.substitutedFromName && dp.hasTransitRide) {
        lines.push("起訖站：「" + dp.substitutedFromName + "」改至 " + fromBadge + dp.fromDisplay + "（" + dp.boardClock + " 進站）→ " + toBadge + dp.toDisplay + "（" + dp.exitClock + " 出站）");
      } else if (dp.substitutedFromName) {
        lines.push("可攜車站：「" + dp.substitutedFromName + "」改至 " + fromBadge + dp.fromDisplay + "（騎約 " + dp.altBridgeMin + " 分）");
      } else if (dp.hasTransitRide) {
        lines.push("起訖站：" + fromBadge + dp.fromDisplay + " → " + toBadge + dp.toDisplay + "（" + dp.exitClock + " 出站）");
      } else {
        lines.push("鄰近站：" + fromBadge + dp.fromDisplay + (dp.lastMileMin > 0 ? "（" + dp.exitClock + " 出站，騎約 " + dp.lastMileKm + " km / " + dp.lastMileMin + " 分抵集合點）" : ""));
      }
    } else if (plan) {
      if (plan.effectiveBoarding && plan.activeAccess && plan.effectiveBoarding.target.station.id !== plan.activeAccess.target.station.id) {
        lines.push("起訖站：[" + plan.effectiveBoarding.target.group.shortBadge + "] " + formatStationTitle(plan.effectiveBoarding.target.station) + " → [" + plan.activeAccess.target.group.shortBadge + "] " + formatStationTitle(plan.activeAccess.target.station));
      } else if (plan.effectiveBoarding) {
        lines.push("出發站：[" + plan.effectiveBoarding.target.group.shortBadge + "] " + formatStationTitle(plan.effectiveBoarding.target.station));
      } else if (plan.activeAccess) {
        lines.push("鄰近站：[" + plan.activeAccess.target.group.shortBadge + "] " + formatStationTitle(plan.activeAccess.target.station));
      }
    }

    if (plan && plan.transitLeg && plan.transitLeg.transfer) {
      var tfLine = "轉乘：" + plan.transitLeg.transfer.summary;
      if (plan.transitLeg.transfer.avoidNote) tfLine += "（⚠ " + plan.transitLeg.transfer.avoidNote + "）";
      lines.push(tfLine);
    }

    if (dp && dp.steps && dp.steps.length) {
      lines.push("耗時：" + dp.steps.map(function (s) { return s.label + " " + s.min + "分"; }).join(" ＋ "));
    }

    if (plan && plan.retreatStation && (!plan.activeAccess || plan.retreatStation.stationId !== plan.activeAccess.stationId)) {
      lines.push("回程撤退站：[" + plan.retreatStation.target.group.shortBadge + "] " + formatStationTitle(plan.retreatStation.target.station));
    }

    if (dp && dp.boardingStatus === "no" && dp.boardingMessage) {
      lines.push("⚠ 注意：" + dp.boardingMessage);
    }

    return lines.join("\n");
  }

  function buildCompactTransitPreview(advice) {
    var dp = advice.departurePlan;
    var plan = advice.usablePlan;
    var traConn = advice.traConnection;
    if (dp && traConn && traConn.active) {
      var ta = traConn.active;
      var t = ta.train;
      var hubBit = ta.hub ? ("→ " + ta.hub.hub.name + "轉 ") : "搭 ";
      return dp.departClock + " " + dp.fromDisplay + " " + hubBit + t.trainNo + "次" + t.className + "（" + t.depClock + "→" + t.arrClock + "）";
    }
    if (dp) {
      if (dp.substitutedFromName && dp.hasTransitRide) {
        return dp.departClock + " 改由 " + dp.fromDisplay + " → " + dp.toDisplay + "（" + dp.exitClock + " 出站・提前 " + dp.totalLeadText + "）";
      }
      if (dp.hasTransitRide) {
        return dp.departClock + " " + dp.fromDisplay + " → " + dp.toDisplay + "（" + dp.exitClock + " 出站・提前 " + dp.totalLeadText + "）";
      }
      return dp.departClock + " 由 " + dp.fromDisplay + (dp.lastMileMin > 0 ? " 出站騎 " + dp.lastMileKm + " km（" + dp.lastMileMin + " 分）抵集合點" : " 出發");
    }
    if (plan && plan.effectiveBoarding && plan.activeAccess && plan.effectiveBoarding.target.station.id !== plan.activeAccess.target.station.id) {
      return formatStationTitle(plan.effectiveBoarding.target.station) + " → " + formatStationTitle(plan.activeAccess.target.station);
    }
    if (plan && (plan.effectiveBoarding || plan.activeAccess)) {
      var st = (plan.effectiveBoarding || plan.activeAccess).target.station;
      return "鄰近可攜車站：" + formatStationTitle(st);
    }
    return "";
  }

  function analyzeEvent(eventState, options) {
    var opts = options || {};
    var bikeType = opts.bikeType || "standard";
    var startStation = opts.startStation || null; // { group, station }
    var dayType = getDayType(eventState.startDate, opts.dayTypeOverride || "auto");
    var bikeTypeObj = DATA.BIKE_TYPES.find(function (b) { return b.id === bikeType; }) || DATA.BIKE_TYPES[0];

    var startMin = eventState.isAllDay ? null : PARSER.timeToMin(eventState.startTime);
    var endMin = eventState.isAllDay ? null : PARSER.timeToMin(eventState.endTime);

    var selectedStationText = startStation ? (startStation.station.name + " " + startStation.group.label) : "";
    var locationAndRoute = [selectedStationText, eventState.location, eventState.route, eventState.title].filter(Boolean).join(" ");
    var fullSearchText = [locationAndRoute, eventState.rawText].filter(Boolean).join(" ");

    var originHubs = matchHubs([selectedStationText, eventState.origin, eventState.location].filter(Boolean).join(" "));
    var destHubs = matchHubs(eventState.destination || "");
    var hubMatches = matchHubs(locationAndRoute || fullSearchText);

    var alerts = findRestrictedAlerts(fullSearchText, eventState.startDate, bikeType);

    // Explicit start station restriction guard (ensures selected station always reports accurately)
    if (startStation && startStation.station.restricted) {
      var st = startStation.station;
      var gr = startStation.group;
      var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
      var isKhFolding = gr.operator === "kh_mrt" && (bikeType === "folded_bag" || bikeType === "folded_unbagged");
      var alreadyCovered = alerts.some(function (a) {
        return a.stationName.indexOf(st.name.replace(/（.*）/, "").replace(/站$/, "")) !== -1;
      });
      if (!alreadyCovered) {
        alerts.unshift({
          stationName: gr.shortBadge + " " + st.name,
          title: (isBagged || isKhFolding)
            ? "已選出發站「" + st.name + "」：目前車種可正常進出！"
            : "已選出發站「" + st.name + "（" + st.code + "）」限制攜帶未裝袋整車",
          hitKeyword: st.name,
          severity: (isBagged || isKhFolding) ? "ok" : "danger",
          message: (isBagged || isKhFolding)
            ? "符合尺寸限制即可比照一般行李／折疊車進出，免收自行車票。"
            : (st.note || "此站不開放未裝袋整車進出，建議改搭鄰近開放站或裝攜車袋。"),
          alternatives: []
        });
      }
    }

    var opIds = getRelevantOperators(hubMatches, fullSearchText);
    if (startStation && startStation.group.operator) {
      var prioOp = startStation.group.operator;
      opIds = opIds.filter(function (id) { return id !== prioOp; });
      opIds.unshift(prioOp);
    }

    var operatorChecks = [];
    for (var i = 0; i < opIds.length; i++) {
      var evaluated = evaluateOperator(opIds[i], bikeType, dayType, startMin, endMin);
      if (evaluated) operatorChecks.push(evaluated);
    }

    // Sort operator checks: prioritized start station operator first, then ok -> warn -> no
    var rank = { ok: 0, warn: 1, no: 2 };
    var prioId = startStation ? startStation.group.operator : "";
    operatorChecks.sort(function (a, b) {
      if (prioId) {
        if (a.op.id === prioId && b.op.id !== prioId) return -1;
        if (b.op.id === prioId && a.op.id !== prioId) return 1;
      }
      return rank[a.status] - rank[b.status];
    });

    // Nearest bike-friendly alternative stations (with distances & cycling times)
    var originTextForFallback = [eventState.location, eventState.origin].filter(Boolean).join(" ");
    var nearestAltBundle = resolveNearestAlternatives(startStation, alerts, bikeType, eventState.startDate, originTextForFallback);

    // Check if the chosen station is open structurally but blocked by TIME window
    var timeBlockedAdvice = null;
    if (!nearestAltBundle && startStation) {
      var prioCheck = operatorChecks.find(function (c) { return c.op.id === startStation.group.operator; });
      if (prioCheck && prioCheck.status === "no") {
        var windows = dayType.isHoliday ? prioCheck.op.holidayWindows : prioCheck.op.weekdayWindows;
        var hint = nextWindowHint(startMin, windows);
        timeBlockedAdvice = {
          operatorName: prioCheck.op.name,
          timeStr: startMin != null ? formatClock(startMin) : "",
          nextHint: hint || "此時段不開放整車進出",
          bagRule: prioCheck.op.maxDimsBagged
        };
      }
    }

    // Generate concise actionable status
    var overallStatus = "ok";
    var hasDangerAlert = alerts.some(function (a) { return a.severity === "danger"; });
    var anyOk = operatorChecks.some(function (c) { return c.status === "ok"; });
    var anyNo = operatorChecks.some(function (c) { return c.status === "no"; });
    if (hasDangerAlert || timeBlockedAdvice || (!anyOk && anyNo)) {
      overallStatus = "warn";
    }
    if (!anyOk && operatorChecks.length && operatorChecks.every(function (c) { return c.status === "no"; })) {
      overallStatus = "no";
    }

    var advice = {
      bikeType: bikeType,
      bikeTypeObj: bikeTypeObj,
      startStation: startStation,
      dayType: dayType,
      alerts: alerts,
      nearestAltBundle: nearestAltBundle,
      timeBlockedAdvice: timeBlockedAdvice,
      originHubs: originHubs,
      destHubs: destHubs,
      hubMatches: hubMatches,
      operatorChecks: operatorChecks,
      overallStatus: overallStatus
    };
    advice.usablePlan = buildUsableStationsPlan(eventState, advice, opts);
    advice.traConnection = buildTraConnectionPlan(eventState, advice, opts);
    if (advice.traConnection && ((advice.traConnection.active && !advice.traConnection.active.feasible) || !advice.traConnection.active)) {
      if (advice.overallStatus === "ok") advice.overallStatus = "warn";
    }
    advice.departurePlan = buildDeparturePlan(eventState, advice);
    advice.routeDiagram = buildRouteDiagram(eventState, advice);
    advice.summaryText = buildCalendarSummaryLines(advice);
    advice.compactTransitNote = buildCompactTransitNote(advice);
    advice.compactTransitPreview = buildCompactTransitPreview(advice);
    return advice;
  }

  global.BIKE_TRANSIT_ADVISOR = {
    analyze: analyzeEvent,
    getDayType: getDayType
  };
})(window);
