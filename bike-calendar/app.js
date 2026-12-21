/* =====================================================================
   App Controller — Biking Event .ics Generator & Taiwan Transit Advisor
   100% client-side, safe DOM construction (no untrusted innerHTML).
   ===================================================================== */
(function () {
  "use strict";

  var DATA = window.BIKE_TRANSIT_DATA;
  var PARSER = window.BIKE_EVENT_PARSER;
  var ADVISOR = window.BIKE_TRANSIT_ADVISOR;
  var ICS = window.BIKE_ICS;

  var LS_QUEUE = "shengkae-bike-cal-queue-v1";
  var LS_BIKE_TYPE = "shengkae-bike-type-v1";

  var $ = function (id) { return document.getElementById(id); };

  var els = {
    raw: $("rawEventInput"),
    sampleButtons: $("sampleButtons"),
    pasteBtn: $("pasteClipboardBtn"),
    clearBtn: $("clearTextBtn"),
    parseStatus: $("parseStatus"),

    title: $("eventTitle"),
    startDate: $("startDate"),
    endDate: $("endDate"),
    allDay: $("allDayToggle"),
    startTime: $("startTime"),
    endTime: $("endTime"),
    startTimeWrap: $("startTimeWrap"),
    endTimeWrap: $("endTimeWrap"),
    location: $("eventLocation"),
    route: $("eventRoute"),
    alarm: $("alarmSelect"),
    url: $("eventUrl"),
    desc: $("eventDesc"),
    includeTransit: $("includeTransitToggle"),

    tagTitle: $("tagTitle"),
    tagDate: $("tagDate"),
    tagTime: $("tagTime"),
    tagEndEst: $("tagEndEst"),
    tagLocation: $("tagLocation"),
    tagRoute: $("tagRoute"),

    bikeType: $("bikeTypeSelect"),
    bikeTypeHint: $("bikeTypeHint"),
    dayTypeText: $("dayTypeText"),
    dayTypeOverride: $("dayTypeOverride"),
    overallBadge: $("overallBadge"),
    alertsWrap: $("alertsWrap"),
    departTimeWrap: $("departTimeWrap"),
    usableStationsWrap: $("usableStationsWrap"),
    nearestAltsWrap: $("nearestAltsWrap"),
    routeMapWrap: $("routeMapWrap"),
    hubsWrap: $("hubsWrap"),
    operatorResults: $("operatorResults"),

    userGuide: $("userGuide"),
    stationPicker: $("stationPicker"),
    stationTrigger: $("stationTrigger"),
    stationTriggerContent: $("stationTriggerContent"),
    stationMenu: $("stationMenu"),
    stationSearch: $("stationSearch"),
    stationListbox: $("stationListbox"),
    stationClearBtn: $("stationClearBtn"),
    stationSelectedActions: $("stationSelectedActions"),
    applyStationToLocBtn: $("applyStationToLocBtn"),

    downloadIcsBtn: $("downloadIcsBtn"),
    googleCalLink: $("googleCalLink"),
    copyLineBtn: $("copyLineBtn"),
    addToQueueBtn: $("addToQueueBtn"),
    filenamePreview: $("filenamePreview"),
    icsRawPreview: $("icsRawPreview"),

    queueCard: $("queueCard"),
    queueCount: $("queueCount"),
    queueList: $("queueList"),
    downloadQueueBtn: $("downloadQueueBtn"),
    clearQueueBtn: $("clearQueueBtn"),

    refTableBody: $("refTableBody"),
    toast: $("toast")
  };

  var toastTimer = null;
  var parseTimer = null;
  var currentAdvice = null;
  var lastRawText = "";
  var selectedStation = null; // { group, station }
  var preferredDestStationId = null;
  var stationOptionButtons = [];
  var activeOptionIdx = -1;
  var queue = loadQueue();
  var LS_GUIDE_OPEN = "shengkae-bike-guide-open-v1";

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.hidden = true;
    }, 2600);
  }

  function loadQueue() {
    try {
      var raw = localStorage.getItem(LS_QUEUE);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveQueue() {
    try {
      localStorage.setItem(LS_QUEUE, JSON.stringify(queue));
    } catch (_) { /* ignore storage quota errors */ }
  }

  function loadBikeType() {
    try {
      var saved = localStorage.getItem(LS_BIKE_TYPE);
      if (saved && DATA.BIKE_TYPES.some(function (b) { return b.id === saved; })) {
        return saved;
      }
    } catch (_) {}
    return "standard";
  }

  function saveBikeType(val) {
    try {
      localStorage.setItem(LS_BIKE_TYPE, val);
    } catch (_) {}
  }

  function getDefaultUpcomingWeekend() {
    var d = new Date();
    var dow = d.getDay();
    var daysUntilSun = dow === 0 ? 7 : 7 - dow;
    var sun = new Date(d.getFullYear(), d.getMonth(), d.getDate() + daysUntilSun);
    return PARSER.toIsoDate(sun.getFullYear(), sun.getMonth() + 1, sun.getDate());
  }

  function toggleHidden(node, show) {
    node.classList.toggle("hidden", !show);
  }

  function setStatusChip(node, kind, text) {
    node.className = "status-chip status-" + kind;
    node.textContent = text;
  }

  function readEventFromForm() {
    var routeVal = els.route.value.trim();
    var locVal = els.location.value.trim();
    var origin = locVal;
    var destination = "";
    if (routeVal) {
      var segs = routeVal.split(/\s*(?:→|➔|➡|->)\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (segs.length >= 2) {
        if (!origin) origin = segs[0];
        destination = segs[segs.length - 1];
      }
    }
    return {
      title: els.title.value.trim() || "單車揪團騎行",
      startDate: els.startDate.value,
      endDate: els.endDate.value || els.startDate.value,
      isAllDay: els.allDay.checked,
      startTime: els.startTime.value || "07:00",
      endTime: els.endTime.value || "10:00",
      location: locVal,
      route: routeVal,
      origin: origin,
      destination: destination,
      alarm: els.alarm.value,
      url: els.url.value.trim(),
      description: els.desc.value.trim(),
      rawText: lastRawText
    };
  }

  function applyParsedToForm(parsed) {
    if (parsed.empty) {
      setStatusChip(els.parseStatus, "muted", "等待貼上或輸入");
      [els.tagTitle, els.tagDate, els.tagTime, els.tagEndEst, els.tagLocation, els.tagRoute].forEach(function (t) {
        toggleHidden(t, false);
      });
      return;
    }

    lastRawText = parsed.rawText || "";
    els.title.value = parsed.title;
    if (parsed.startDate) {
      els.startDate.value = parsed.startDate;
      els.endDate.value = parsed.endDate || parsed.startDate;
    } else if (!els.startDate.value) {
      var def = getDefaultUpcomingWeekend();
      els.startDate.value = def;
      els.endDate.value = def;
    }

    els.allDay.checked = Boolean(parsed.isAllDay);
    if (!parsed.isAllDay) {
      els.startTime.value = parsed.startTime;
      els.endTime.value = parsed.endTime;
    }
    els.location.value = parsed.location;
    els.route.value = parsed.route;
    els.url.value = (parsed.urls && parsed.urls[0]) || "";
    els.desc.value = parsed.description || "";

    toggleHidden(els.tagTitle, parsed.detected.title);
    toggleHidden(els.tagDate, parsed.detected.date);
    toggleHidden(els.tagTime, parsed.detected.time);
    toggleHidden(els.tagEndEst, parsed.estimatedEnd && !parsed.isAllDay);
    toggleHidden(els.tagLocation, parsed.detected.location);
    toggleHidden(els.tagRoute, parsed.detected.route);

    var foundCount = [
      parsed.detected.title,
      parsed.detected.date,
      parsed.detected.time,
      parsed.detected.location,
      parsed.detected.route
    ].filter(Boolean).length;

    if (parsed.detected.date) {
      setStatusChip(els.parseStatus, "ok", "已自動解析 " + foundCount + " 項欄位");
    } else {
      setStatusChip(els.parseStatus, "warn", "已解析 " + foundCount + " 項（請確認日期）");
    }

    syncAllDayVisibility();
    refreshOutputs();
  }

  function syncAllDayVisibility() {
    var allDay = els.allDay.checked;
    els.startTimeWrap.classList.toggle("hidden", allDay);
    els.endTimeWrap.classList.toggle("hidden", allDay);
  }

  function makeLineBadge(lineKey) {
    var color = DATA.LINE_COLORS[lineKey] || "#475569";
    var labels = {
      R: "紅線 R",
      BL: "藍線 BL",
      G: "綠線 G",
      O: "橘線 O",
      BR: "文湖 BR",
      Y: "環狀 Y",
      V: "淡海輕軌",
      K: "安坑輕軌",
      A: "機捷 A",
      TMRT: "中捷綠線",
      KR: "高捷紅線",
      KO: "高捷橘線",
      KLRT: "高雄輕軌",
      TRA: "臺鐵",
      THSR: "高鐵"
    };
    var badge = el("span", "line-badge", labels[lineKey] || lineKey);
    badge.style.backgroundColor = color;
    return badge;
  }

  function renderTransitAdvice(advice) {
    // Bike type hint
    els.bikeTypeHint.textContent = advice.bikeTypeObj.hint;

    // Day type label
    var dtLabel = advice.dayType.dowLabel ? advice.dayType.dowLabel + " · " : "";
    els.dayTypeText.textContent = dtLabel + advice.dayType.reason;

    // Overall badge
    if (advice.overallStatus === "ok") {
      setStatusChip(els.overallBadge, "ok", "✓ 有適合方案");
    } else if (advice.overallStatus === "warn") {
      setStatusChip(els.overallBadge, "warn", "△ 請留意限制");
    } else {
      setStatusChip(els.overallBadge, "no", "✗ 建議改裝袋");
    }

    // Alerts
    els.alertsWrap.innerHTML = "";
    if (advice.alerts.length > 0) {
      toggleHidden(els.alertsWrap, true);
      advice.alerts.forEach(function (al) {
        var box = el("div", "alert-box" + (al.severity === "ok" ? " is-ok" : ""));
        var prefix = al.severity === "ok" ? "✓ " : "⚠ ";
        box.appendChild(el("p", "alert-title", prefix + al.title));
        box.appendChild(el("p", "alert-msg", al.message));
        if (al.alternatives && al.alternatives.length && !advice.nearestAltBundle) {
          var ul = el("ul", "alt-list");
          al.alternatives.forEach(function (alt) {
            var li = el("li", "alt-item");
            li.appendChild(makeLineBadge(alt.line));
            var txt = el("span", null, alt.name + "（" + alt.code + "）— " + alt.note);
            li.appendChild(txt);
            ul.appendChild(li);
          });
          box.appendChild(ul);
        }
        els.alertsWrap.appendChild(box);
      });
    } else {
      toggleHidden(els.alertsWrap, false);
    }

    // Suggested departure time from start subway/train station to meet 集合 location on time
    els.departTimeWrap.innerHTML = "";
    var dp = advice.departurePlan;
    if (dp) {
      toggleHidden(els.departTimeWrap, true);
      els.departTimeWrap.classList.toggle("is-blocked", dp.boardingStatus === "no");

      var dpHead = el("div", "dp-head");
      var dpMain = el("div", "dp-main");
      var eyebrowText = dp.substitutedFromName
        ? "⏰ 建議從原站出發時間（含騎至替代站）"
        : (dp.hasTransitRide || selectedStation
          ? "⏰ 建議從出發站出發時間"
          : "⏰ 建議從目的地鄰近站出發");
      dpMain.appendChild(el("span", "dp-eyebrow", eyebrowText));

      var clockRow = el("div", "dp-clock-row");
      clockRow.appendChild(el("strong", "dp-clock", dp.departClock));
      clockRow.appendChild(el("span", "dp-lead-pill", "提前 " + dp.totalLeadText));
      dpMain.appendChild(clockRow);
      dpHead.appendChild(dpMain);

      var dpTarget = el("div", "dp-target");
      dpTarget.appendChild(el("span", "dp-target-time", "準時 " + dp.meetupClock + " 集合"));
      dpTarget.appendChild(el("span", "dp-meetup-name", "📍 " + dp.meetupName));
      dpHead.appendChild(dpTarget);
      els.departTimeWrap.appendChild(dpHead);

      // Station-to-station route line
      var routeLine = el("div", "dp-route-line");
      if (dp.substitutedFromName) {
        routeLine.appendChild(document.createTextNode("「" + dp.substitutedFromName + "」→ 改由 "));
        routeLine.appendChild(makeLineBadge(dp.fromStation.lineKey));
        routeLine.appendChild(el("strong", null, dp.fromDisplay));
        routeLine.appendChild(document.createTextNode("（" + dp.boardClock + " 進站）"));
      } else {
        routeLine.appendChild(document.createTextNode(dp.hasTransitRide ? "由 " : "於 "));
        routeLine.appendChild(makeLineBadge(dp.fromStation.lineKey));
        routeLine.appendChild(el("strong", null, dp.fromDisplay));
        routeLine.appendChild(document.createTextNode(dp.hasTransitRide ? " 進站" : " 出站出發"));
      }

      if (dp.hasTransitRide && dp.toStation) {
        routeLine.appendChild(document.createTextNode(" → "));
        routeLine.appendChild(makeLineBadge(dp.toStation.lineKey));
        routeLine.appendChild(el("strong", null, dp.toDisplay));
        routeLine.appendChild(document.createTextNode("（" + dp.exitClock + " 出站）"));
      } else if (dp.lastMileMin > 0) {
        routeLine.appendChild(document.createTextNode(" → 騎約 " + dp.lastMileKm + " km 抵集合點"));
      }
      els.departTimeWrap.appendChild(routeLine);

      // Breakdown step pills
      if (dp.steps && dp.steps.length) {
        var stepsRow = el("div", "dp-steps");
        dp.steps.forEach(function (st, idx) {
          if (idx > 0) {
            stepsRow.appendChild(el("span", "dp-step-plus", "＋"));
          }
          var stepCls = "dp-step" + (st.kind && st.kind !== "neutral" ? " is-" + st.kind : "");
          stepsRow.appendChild(el("span", stepCls, st.label + " " + st.min + "分"));
        });
        els.departTimeWrap.appendChild(stepsRow);
      }

      // Boarding time-window / first-train feasibility badge
      if (dp.boardingMessage) {
        var stCls = dp.boardingStatus === "no" ? "dp-status is-no" : "dp-status is-ok";
        var prefix = dp.boardingStatus === "no" ? "⚠ " : "✓ ";
        els.departTimeWrap.appendChild(el("p", stCls, prefix + dp.boardingMessage));
      }
    } else {
      els.departTimeWrap.classList.remove("is-blocked");
      toggleHidden(els.departTimeWrap, false);
    }

    // Clear bike-usable stations panel right below Departure Station selector
    els.usableStationsWrap.innerHTML = "";
    var plan = advice.usablePlan;
    var showUsablePanel = Boolean(
      plan && (plan.effectiveBoarding || (plan.destinationChoices && plan.destinationChoices.length) || (plan.lineUsableStations && plan.lineUsableStations.length))
    );
    toggleHidden(els.usableStationsWrap, showUsablePanel);
    if (showUsablePanel) {
      // 1. Effective usable boarding station + open stations on this route line
      if (plan.effectiveBoarding || (plan.lineGroup && plan.lineUsableStations.length)) {
        var sec1 = el("div", "us-section");
        if (plan.effectiveBoarding) {
          var eb = plan.effectiveBoarding;
          sec1.appendChild(
            el(
              "span",
              "us-label",
              eb.substitutedFrom
                ? "✓ 實際可攜車上車站（取代禁運站「" + eb.substitutedFrom.name + "」）"
                : "✓ 出發站可直接攜車上車"
            )
          );
          var row1 = el("div", "us-row");
          row1.appendChild(makeLineBadge(eb.lineKey));
          var ebName = /（[^）]+）$/.test(eb.target.station.name)
            ? eb.target.station.name.replace(/）$/, " " + eb.target.station.code + "）")
            : (eb.target.station.name + "（" + eb.target.station.code + "）");
          row1.appendChild(el("strong", null, ebName));
          if (eb.substitutedFrom) {
            row1.appendChild(el("span", "metric-pill is-closest", "距原站約 " + eb.distKm + " km・騎 " + eb.bikeMin + " 分"));
          }
          sec1.appendChild(row1);
          if (eb.note) sec1.appendChild(el("span", "us-note", eb.note));
        }

        if (plan.lineGroup && plan.lineUsableStations.length) {
          var det = document.createElement("details");
          det.className = "us-line-details";
          // Auto-expand when user explicitly selected a departure station on an MRT line (<= 20 stations)
          if (selectedStation && plan.lineUsableStations.length <= 20) {
            det.open = true;
          }
          var sum = el(
            "summary",
            null,
            "「" + plan.lineGroup.shortBadge + "」可攜車開放站點（共 " + plan.lineUsableStations.length + " 站，點選切換）"
          );
          det.appendChild(sum);

          var chips = el("div", "us-line-chips");
          plan.lineUsableStations.forEach(function (st) {
            var isCur = Boolean(plan.effectiveBoarding && plan.effectiveBoarding.target.station.id === st.id);
            var chip = el("button", "us-line-station-btn" + (isCur ? " is-current" : ""));
            chip.type = "button";
            var dot = el("span", "station-opt-dot");
            dot.style.backgroundColor = plan.lineGroup.color;
            chip.appendChild(dot);
            chip.appendChild(document.createTextNode(st.name.replace(/（.*）/, "") + " " + st.code));
            chip.addEventListener("click", function () {
              selectStartStation(plan.lineGroup, st);
            });
            chips.appendChild(chip);
          });
          det.appendChild(chips);

          if (plan.lineRestrictedStations.length) {
            var rNames = plan.lineRestrictedStations.map(function (x) {
              return x.name.replace(/（.*）/, "") + "(" + x.code + ")";
            }).join("、");
            det.appendChild(el("p", "us-restricted-note", "✗ 同線不開放未裝袋整車：" + rNames));
          }
          sec1.appendChild(det);
        }
        els.usableStationsWrap.appendChild(sec1);
      }

      // 2. Bike-allowed inter-line transfer stations
      if (plan.transitLeg) {
        var sec2 = el("div", "us-section");
        sec2.appendChild(el("span", "us-label", "🔄 途中可攜車轉乘站"));
        sec2.appendChild(el("span", "us-note", plan.transitLeg.transfer.summary));
        if (plan.transitLeg.transfer.avoidNote) {
          sec2.appendChild(el("span", "us-warn", "⚠ " + plan.transitLeg.transfer.avoidNote));
        }
        els.usableStationsWrap.appendChild(sec2);
      }

      // 3. Bike-usable stations near the cycling destination / meetup (clickable to update route map)
      if (plan.destinationChoices && plan.destinationChoices.length) {
        var sec3 = el("div", "us-section");
        sec3.appendChild(el("span", "us-label", "📍 目的地／集合點附近可攜車使用站（點選套用至下方路線圖）"));
        var destWrap = el("div", "us-dest-chips");
        plan.destinationChoices.slice(0, 6).forEach(function (item) {
          var isSel = Boolean(plan.activeAccess && plan.activeAccess.stationId === item.stationId);
          var btn = el("button", "us-dest-chip" + (isSel ? " is-selected" : ""));
          btn.type = "button";
          btn.title = item.note || "";
          var dot = el("span", "station-opt-dot");
          dot.style.backgroundColor = isSel ? "#ffffff" : item.target.group.color;
          btn.appendChild(dot);
          btn.appendChild(document.createTextNode(item.target.station.name + " " + item.target.station.code));
          if (item.distKm && item.bikeMin) {
            btn.appendChild(el("span", "us-chip-meta", item.distKm + "km/" + item.bikeMin + "分"));
          }
          btn.addEventListener("click", function () {
            preferredDestStationId = item.stationId;
            refreshOutputs();
            showToast("路線圖已更新為由「" + item.target.station.name + "」進出");
          });
          destWrap.appendChild(btn);
        });
        sec3.appendChild(destWrap);
        els.usableStationsWrap.appendChild(sec3);
      }
    }

    // Nearest bike-friendly alternative stations & time-window workaround
    els.nearestAltsWrap.innerHTML = "";
    if (advice.nearestAltBundle && advice.nearestAltBundle.alternatives.length) {
      toggleHidden(els.nearestAltsWrap, true);
      var nb = advice.nearestAltBundle;
      var nHead = el("div", "nearest-head");
      nHead.appendChild(el("h3", "nearest-title", "最近可攜車替代站（距「" + nb.fromName + "」）"));
      nHead.appendChild(el("span", "nearest-sub", "依騎行距離排序・點右側可直接切換出發站"));
      els.nearestAltsWrap.appendChild(nHead);

      var nList = el("ul", "nearest-list");
      nb.alternatives.forEach(function (alt, idx) {
        var li = el("li", "nearest-item");
        var left = el("div", "nearest-item-left");

        var topRow = el("div", "nearest-item-top");
        topRow.appendChild(makeLineBadge(alt.lineKey));
        topRow.appendChild(el("span", "nearest-item-name", alt.target.station.name + "（" + alt.target.station.code + "）"));
        left.appendChild(topRow);

        var metrics = el("div", "nearest-metrics");
        if (idx === 0) {
          metrics.appendChild(el("span", "metric-pill is-closest", "距離最近"));
        }
        metrics.appendChild(el("span", "metric-pill", "約 " + alt.distKm + " km"));
        metrics.appendChild(el("span", "metric-pill", "騎行約 " + alt.bikeMin + " 分鐘"));
        left.appendChild(metrics);

        if (alt.note) {
          left.appendChild(el("span", "nearest-note", alt.note));
        }
        li.appendChild(left);

        var swBtn = el("button", "nearest-switch-btn", "切換為此站");
        swBtn.type = "button";
        swBtn.addEventListener("click", function () {
          selectStartStation(alt.target.group, alt.target.station);
        });
        li.appendChild(swBtn);

        nList.appendChild(li);
      });
      els.nearestAltsWrap.appendChild(nList);
    } else if (advice.timeBlockedAdvice) {
      toggleHidden(els.nearestAltsWrap, true);
      var tb = advice.timeBlockedAdvice;
      var tHead = el("div", "nearest-head");
      tHead.appendChild(el("h3", "nearest-title", "⏰ 此站開放攜車，但出發時段受限"));
      els.nearestAltsWrap.appendChild(tHead);

      var tip = el("div", "time-tip-box");
      tip.appendChild(el("strong", null, tb.operatorName + "・" + tb.timeStr + " 未在開放時段："));
      tip.appendChild(document.createTextNode(tb.nextHint + "。建議可：① 改裝攜車袋（" + tb.bagRule + "）立即進站免等且免單車票；② 直接從住處或河濱騎往集合點（參考下方路線時間圖）。"));
      els.nearestAltsWrap.appendChild(tip);
    } else {
      toggleHidden(els.nearestAltsWrap, false);
    }

    // Simplified destination route map (reflecting BIKE-USABLE stations, NOT home/blocked departure point!)
    els.routeMapWrap.innerHTML = "";
    var rm = advice.routeDiagram;
    if (rm && rm.nodes && rm.nodes.length >= 2) {
      toggleHidden(els.routeMapWrap, true);
      var rmHead = el("div", "rm-head");
      rmHead.appendChild(el("h3", "rm-title", "🗺 可攜車站點路線圖與時間參考"));
      if (rm.googleMapsUrl) {
        var gm = el("a", "rm-gmap-link", "Google 地圖單車導航 ↗");
        gm.href = rm.googleMapsUrl;
        gm.target = "_blank";
        gm.rel = "noopener noreferrer";
        rmHead.appendChild(gm);
      }
      els.routeMapWrap.appendChild(rmHead);

      // Transit reference strip when user rides MRT/TRA from departure station to destination usable station
      if (rm.transitBanner) {
        var tbBar = el("div", "rm-transit-banner");
        var tbTop = el("div", "rm-tb-top");
        tbTop.appendChild(document.createTextNode("軌道搭車："));
        var bFrom = el("span", "line-badge", rm.transitBanner.fromBadge);
        bFrom.style.backgroundColor = rm.transitBanner.fromColor;
        tbTop.appendChild(bFrom);
        tbTop.appendChild(document.createTextNode(rm.transitBanner.fromName + " → "));
        var bTo = el("span", "line-badge", rm.transitBanner.toBadge);
        bTo.style.backgroundColor = rm.transitBanner.toColor;
        tbTop.appendChild(bTo);
        tbTop.appendChild(document.createTextNode(rm.transitBanner.toName + " 下車"));
        tbBar.appendChild(tbTop);

        var subParts = [rm.transitBanner.transferText, "車程約 " + rm.transitBanner.estTransitMin + " 分鐘"];
        if (rm.transitBanner.suggestBoardClock) {
          subParts.push("建議 " + rm.transitBanner.suggestBoardClock + " 進站");
        }
        tbBar.appendChild(el("div", "rm-tb-sub", subParts.join("・")));

        if (rm.transitBanner.substitutedFromName) {
          tbBar.appendChild(
            el(
              "div",
              "rm-tb-sub",
              "※ 原「" + rm.transitBanner.substitutedFromName + "」禁運，請先騎約 " + rm.transitBanner.substitutedKm + " km（" + rm.transitBanner.substitutedMin + " 分）至上述可攜車站上車。"
            )
          );
        }
        if (rm.transitBanner.avoidNote) {
          tbBar.appendChild(el("div", "rm-tb-warn", "⚠ " + rm.transitBanner.avoidNote));
        }
        els.routeMapWrap.appendChild(tbBar);
      }

      var kpis = el("div", "rm-kpis");
      if (rm.activeAccess && rm.warmUpMin > 0) {
        var kw = el("span", "rm-kpi");
        kw.appendChild(document.createTextNode("出站接駁 "));
        kw.appendChild(el("strong", null, rm.activeAccess.distKm + " km / " + rm.warmUpMin + " 分"));
        kpis.appendChild(kw);
      }
      if (rm.totalRideDistKm) {
        var kd = el("span", "rm-kpi");
        kd.appendChild(document.createTextNode("活動里程約 "));
        kd.appendChild(el("strong", null, rm.totalRideDistKm + " km"));
        kpis.appendChild(kd);
      }
      if (rm.totalMinText) {
        var kt = el("span", "rm-kpi");
        kt.appendChild(document.createTextNode("預估騎行耗時 "));
        kt.appendChild(el("strong", null, rm.totalMinText));
        kpis.appendChild(kt);
      }
      if (kpis.children.length) els.routeMapWrap.appendChild(kpis);

      var tl = el("ol", "rm-timeline");
      rm.nodes.forEach(function (node) {
        var li = el("li", "rm-node");
        var rail = el("div", "rm-rail");
        var dot = el("span", "rm-dot" + (node.kind === "retreat-station" || node.kind === "dest" ? " is-dest" : ""));
        dot.style.setProperty("--node-color", node.color || "#0f766e");
        rail.appendChild(dot);

        if (node.connector) {
          var line = el("span", "rm-line" + (node.connector.dashed ? " is-dashed" : ""));
          line.style.setProperty("--line-color", node.connector.color || "#0f766e");
          rail.appendChild(line);
        }
        li.appendChild(rail);

        var body = el("div", "rm-body");
        var nameRow = el("div", "rm-name-row");
        if (node.badge) {
          var b = el("span", "line-badge", node.badge);
          b.style.backgroundColor = node.color || "#475569";
          nameRow.appendChild(b);
        }
        nameRow.appendChild(el("span", "rm-name", node.name));
        body.appendChild(nameRow);
        if (node.sub) body.appendChild(el("div", "rm-sub", node.sub));
        if (node.connector && node.connector.label) {
          body.appendChild(el("span", "rm-leg-label", node.connector.label));
        }
        li.appendChild(body);

        li.appendChild(el("div", "rm-clock", node.clock || ""));
        tl.appendChild(li);
      });
      els.routeMapWrap.appendChild(tl);

      els.routeMapWrap.appendChild(
        el("p", "rm-disclaimer", "※ 路線圖以「自行車可進出站點」為起訖參考，時間為示意估算；實際路況與坡度請以 Google 地圖導航為準。")
      );
    } else {
      toggleHidden(els.routeMapWrap, false);
    }

    // Matched cycling hubs
    els.hubsWrap.innerHTML = "";
    if (advice.hubMatches.length > 0) {
      advice.hubMatches.forEach(function (hm) {
        var card = el("div", "hub-card");
        var head = el("div", "hub-header");
        head.appendChild(el("span", "hub-name", "📍 " + hm.hub.area));
        head.appendChild(el("span", "hub-hits", "符合：" + hm.hits.slice(0, 3).join("、")));
        card.appendChild(head);

        var ul = el("ul", "hub-opts");
        hm.hub.bestOptions.forEach(function (opt) {
          var li = el("li", "hub-opt");
          li.appendChild(makeLineBadge(opt.line));
          var body = el("div");
          body.appendChild(el("strong", null, opt.label));
          body.appendChild(el("span", null, opt.detail));
          li.appendChild(body);
          ul.appendChild(li);
        });
        card.appendChild(ul);
        els.hubsWrap.appendChild(card);
      });
    } else {
      var empty = el(
        "div",
        "hub-empty",
        "尚未偵測到特定熱門騎乘地區。輸入台灣地名或車站（例如：關渡、淡水、烏來、板橋、礁溪、福隆、豐原、高雄、旗津、花蓮）即可自動列出最佳接駁車站！"
      );
      els.hubsWrap.appendChild(empty);
    }

    // Per-operator cards
    els.operatorResults.innerHTML = "";
    advice.operatorChecks.forEach(function (item) {
      var card = el("div", "op-item");
      var top = el("div", "op-top");
      var left = el("div", "op-name-row");
      var dot = el("span", "op-dot");
      dot.style.backgroundColor = item.op.badgeColor;
      left.appendChild(dot);
      left.appendChild(el("span", "op-name", item.op.name));
      top.appendChild(left);

      var badgeText = item.status === "ok" ? "✓ " + item.verdict : item.status === "warn" ? "△ " + item.verdict : "✗ " + item.verdict;
      var chip = el("span", "status-chip status-" + item.status, badgeText);
      top.appendChild(chip);
      card.appendChild(top);

      card.appendChild(el("p", "op-detail", item.detail));
      var link = el("a", "op-meta-link", "官方攜車規定 ↗");
      link.href = item.op.officialUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      card.appendChild(link);

      els.operatorResults.appendChild(card);
    });
  }

  function renderStationTrigger() {
    els.stationTriggerContent.innerHTML = "";
    if (!selectedStation) {
      els.stationTriggerContent.appendChild(
        el("span", "station-placeholder", "自動偵測文字地點（點此指定出發站）")
      );
      toggleHidden(els.stationClearBtn, false);
      toggleHidden(els.stationSelectedActions, false);
      return;
    }
    var badge = el("span", "line-badge", selectedStation.group.shortBadge);
    badge.style.backgroundColor = selectedStation.group.color;
    els.stationTriggerContent.appendChild(badge);
    els.stationTriggerContent.appendChild(el("span", "station-trigger-name", selectedStation.station.name));
    els.stationTriggerContent.appendChild(el("span", "station-trigger-code", selectedStation.station.code));

    var bikeType = els.bikeType.value;
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    var isKhFolding = selectedStation.group.operator === "kh_mrt" && (bikeType === "folded_bag" || bikeType === "folded_unbagged");
    if (selectedStation.station.restricted) {
      var tag = el(
        "span",
        "station-opt-tag " + ((isBagged || isKhFolding) ? "is-ok" : "is-restricted"),
        (isBagged || isKhFolding) ? "✓ 目前車種可" : "⚠ 禁未裝袋"
      );
      els.stationTriggerContent.appendChild(tag);
    }
    toggleHidden(els.stationClearBtn, true);
    toggleHidden(els.stationSelectedActions, true);
  }

  function renderStationList(query) {
    var q = String(query || "").trim().toLowerCase();
    els.stationListbox.innerHTML = "";
    stationOptionButtons = [];
    activeOptionIdx = -1;

    var bikeType = els.bikeType.value;
    var isBagged = bikeType === "folded_bag" || bikeType === "dismantled_bag";
    var totalMatches = 0;

    (DATA.STATION_GROUPS || []).forEach(function (group) {
      var matches = group.stations.filter(function (st) {
        if (!q) return true;
        var hay = (group.label + " " + group.shortBadge + " " + st.name + " " + st.code + " " + (st.note || "")).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
      if (!matches.length) return;
      totalMatches += matches.length;

      var head = el("div", "station-group-head");
      head.style.setProperty("--route-color", group.color);
      head.style.setProperty("--route-bg", group.bgTint);
      var left = el("div", "station-group-head-left");
      var badge = el("span", "line-badge", group.shortBadge);
      badge.style.backgroundColor = group.color;
      left.appendChild(badge);
      left.appendChild(el("span", null, group.label));
      head.appendChild(left);
      head.appendChild(el("span", "station-group-count num", matches.length + " 站"));
      els.stationListbox.appendChild(head);

      matches.forEach(function (st) {
        var isSelected = Boolean(selectedStation && selectedStation.station.id === st.id);
        var btn = el("button", "station-opt");
        btn.type = "button";
        btn.setAttribute("role", "option");
        btn.setAttribute("aria-selected", String(isSelected));
        btn.style.setProperty("--route-color", group.color);
        btn.style.setProperty("--route-bg", group.bgTint);

        var main = el("div", "station-opt-main");
        var top = el("div", "station-opt-top");
        var dot = el("span", "station-opt-dot");
        dot.style.backgroundColor = group.color;
        top.appendChild(dot);
        top.appendChild(el("span", "station-opt-name", st.name));
        top.appendChild(el("span", "station-opt-code", st.code));
        main.appendChild(top);
        if (st.note) {
          main.appendChild(el("span", "station-opt-note", st.note));
        }
        btn.appendChild(main);

        var isKhFolding = group.operator === "kh_mrt" && (bikeType === "folded_bag" || bikeType === "folded_unbagged");
        if (st.restricted) {
          btn.appendChild(
            el(
              "span",
              "station-opt-tag " + ((isBagged || isKhFolding) ? "is-ok" : "is-restricted"),
              (isBagged || isKhFolding) ? "✓ 裝袋可" : "⚠ 限裝袋"
            )
          );
        } else {
          btn.appendChild(el("span", "station-opt-tag is-ok", "✓ 開放"));
        }

        btn.addEventListener("click", function () {
          selectStartStation(group, st);
        });

        stationOptionButtons.push({ btn: btn, group: group, station: st });
        els.stationListbox.appendChild(btn);
      });
    });

    if (totalMatches === 0) {
      els.stationListbox.appendChild(
        el("div", "station-empty", "找不到符合「" + query + "」的車站，試試站名（如：松山）或路線代碼（如：BL、R、TRA）。")
      );
    }
  }

  function setStationMenuOpen(open) {
    els.stationTrigger.setAttribute("aria-expanded", String(open));
    toggleHidden(els.stationMenu, open);
    if (open) {
      renderStationList(els.stationSearch.value);
      setTimeout(function () {
        els.stationSearch.focus();
      }, 20);
    }
  }

  function selectStartStation(group, station) {
    selectedStation = group && station ? { group: group, station: station } : null;
    renderStationTrigger();
    setStationMenuOpen(false);
    refreshOutputs();
    if (selectedStation) {
      showToast("已指定出發站：" + station.name + "（" + group.shortBadge + "）");
    }
  }

  function updateActiveOption(nextIdx) {
    if (!stationOptionButtons.length) return;
    if (activeOptionIdx >= 0 && stationOptionButtons[activeOptionIdx]) {
      stationOptionButtons[activeOptionIdx].btn.classList.remove("is-active");
    }
    activeOptionIdx = (nextIdx + stationOptionButtons.length) % stationOptionButtons.length;
    var active = stationOptionButtons[activeOptionIdx].btn;
    active.classList.add("is-active");
    active.scrollIntoView({ block: "nearest" });
  }

  function initStationPicker() {
    renderStationTrigger();

    els.stationTrigger.addEventListener("click", function () {
      var isOpen = els.stationTrigger.getAttribute("aria-expanded") === "true";
      setStationMenuOpen(!isOpen);
    });

    els.stationSearch.addEventListener("input", function () {
      renderStationList(els.stationSearch.value);
    });

    els.stationSearch.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        updateActiveOption(activeOptionIdx + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        updateActiveOption(activeOptionIdx <= 0 ? stationOptionButtons.length - 1 : activeOptionIdx - 1);
      } else if (e.key === "Enter" && activeOptionIdx >= 0 && stationOptionButtons[activeOptionIdx]) {
        e.preventDefault();
        var pick = stationOptionButtons[activeOptionIdx];
        selectStartStation(pick.group, pick.station);
      } else if (e.key === "Escape") {
        e.preventDefault();
        setStationMenuOpen(false);
        els.stationTrigger.focus();
      }
    });

    els.stationClearBtn.addEventListener("click", function () {
      els.stationSearch.value = "";
      selectStartStation(null, null);
      showToast("已改回依活動文字自動偵測地點");
    });

    els.applyStationToLocBtn.addEventListener("click", function () {
      if (!selectedStation) return;
      var stName = selectedStation.station.name;
      var codeText = selectedStation.station.code;
      var groupText = selectedStation.group.shortBadge.replace(/\s+[A-Z0-9\/]+$/, "");
      if (/（[^）]+）$/.test(stName)) {
        els.location.value = stName.replace(/）$/, " " + codeText + "）");
      } else {
        var suffix = groupText && stName.indexOf(groupText) === -1
          ? groupText + " " + codeText
          : codeText;
        els.location.value = stName + "（" + suffix + "）";
      }
      refreshOutputs();
      showToast("已同步填入「集合地點」欄位");
    });

    document.addEventListener("click", function (e) {
      if (!els.stationPicker.contains(e.target)) {
        if (els.stationTrigger.getAttribute("aria-expanded") === "true") {
          setStationMenuOpen(false);
        }
      }
    });
  }

  function refreshOutputs() {
    renderStationTrigger();
    var ev = readEventFromForm();
    var advice = ADVISOR.analyze(ev, {
      bikeType: els.bikeType.value,
      dayTypeOverride: els.dayTypeOverride.value,
      startStation: selectedStation,
      preferredDestStationId: preferredDestStationId
    });
    currentAdvice = advice;
    renderTransitAdvice(advice);

    if (els.includeTransit.checked) {
      ev.transitNote = advice.summaryText;
    }

    if (ev.startDate) {
      var icsContent = ICS.generate(ev);
      els.filenamePreview.textContent = ICS.sanitizeFilename(ev, 1);
      els.icsRawPreview.textContent = icsContent;
      els.googleCalLink.href = ICS.buildGoogleCalendarUrl(ev);
      els.googleCalLink.classList.remove("hidden");
    } else {
      els.filenamePreview.textContent = "請先選擇日期";
      els.icsRawPreview.textContent = "（選擇活動日期後即顯示 .ics 原始內容）";
      els.googleCalLink.classList.add("hidden");
    }
  }

  function renderQueue() {
    els.queueCount.textContent = String(queue.length);
    toggleHidden(els.queueCard, queue.length > 0);
    els.queueList.innerHTML = "";
    queue.forEach(function (ev, idx) {
      var li = el("li", "queue-item");
      var info = el("div");
      info.appendChild(el("div", "queue-item-title", ev.title));
      var timeStr = ev.isAllDay ? "全天" : (ev.startTime + "–" + ev.endTime);
      info.appendChild(el("div", "queue-item-meta num", ev.startDate + " · " + timeStr + (ev.location ? " · " + ev.location : "")));
      li.appendChild(info);

      var del = el("button", "btn btn-ghost btn-sm", "移除");
      del.type = "button";
      del.addEventListener("click", function () {
        queue.splice(idx, 1);
        saveQueue();
        renderQueue();
      });
      li.appendChild(del);
      els.queueList.appendChild(li);
    });
  }

  function renderReferenceTable() {
    els.refTableBody.innerHTML = "";
    DATA.COMPARISON_ROWS.forEach(function (row) {
      var tr = document.createElement("tr");
      var tdOp = document.createElement("td");
      var a = el("a", "ref-op-link");
      a.href = row.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      var dot = el("span", "op-dot");
      dot.style.backgroundColor = row.color;
      a.appendChild(dot);
      a.appendChild(el("span", null, row.operator));
      tdOp.appendChild(a);
      tr.appendChild(tdOp);

      tr.appendChild(el("td", null, row.unbagged));
      tr.appendChild(el("td", "num", row.fare));
      tr.appendChild(el("td", null, row.bagged));
      tr.appendChild(el("td", null, row.note));
      els.refTableBody.appendChild(tr);
    });
  }

  function initControls() {
    // Remember user guide open/collapsed state
    if (els.userGuide) {
      try {
        var savedGuide = localStorage.getItem(LS_GUIDE_OPEN);
        if (savedGuide === "0") els.userGuide.open = false;
      } catch (_) {}
      els.userGuide.addEventListener("toggle", function () {
        try {
          localStorage.setItem(LS_GUIDE_OPEN, els.userGuide.open ? "1" : "0");
        } catch (_) {}
      });
    }

    // Populate bike type select
    var initialBikeType = loadBikeType();
    DATA.BIKE_TYPES.forEach(function (bt) {
      var opt = document.createElement("option");
      opt.value = bt.id;
      opt.textContent = bt.label;
      if (bt.id === initialBikeType) opt.selected = true;
      els.bikeType.appendChild(opt);
    });

    initStationPicker();

    // Populate sample buttons
    DATA.SAMPLES.forEach(function (sample) {
      var btn = el("button", "sample-chip", sample.label);
      btn.type = "button";
      btn.addEventListener("click", function () {
        selectedStation = sample.startStationId && DATA.findStationById
          ? DATA.findStationById(sample.startStationId)
          : null;
        preferredDestStationId = null;
        els.stationSearch.value = "";
        els.raw.value = sample.text;
        applyParsedToForm(PARSER.parse(sample.text));
        showToast("已套用範例並完成解析");
      });
      els.sampleButtons.appendChild(btn);
    });

    // Initial default date so advisor is immediately useful
    var defDate = getDefaultUpcomingWeekend();
    els.startDate.value = defDate;
    els.endDate.value = defDate;

    // Input events
    els.raw.addEventListener("input", function () {
      clearTimeout(parseTimer);
      parseTimer = setTimeout(function () {
        preferredDestStationId = null;
        applyParsedToForm(PARSER.parse(els.raw.value));
      }, 180);
    });

    els.pasteBtn.addEventListener("click", function () {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        els.raw.focus();
        showToast("請直接按 Ctrl+V / 貼上活動文字");
        return;
      }
      navigator.clipboard.readText().then(function (txt) {
        if (!txt || !txt.trim()) {
          showToast("剪貼簿目前是空的");
          return;
        }
        preferredDestStationId = null;
        els.raw.value = txt;
        applyParsedToForm(PARSER.parse(txt));
        showToast("已從剪貼簿貼上並解析！");
      }).catch(function () {
        els.raw.focus();
        showToast("請允許剪貼簿權限，或直接按貼上");
      });
    });

    els.clearBtn.addEventListener("click", function () {
      selectedStation = null;
      preferredDestStationId = null;
      els.stationSearch.value = "";
      els.raw.value = "";
      lastRawText = "";
      els.title.value = "";
      els.location.value = "";
      els.route.value = "";
      els.url.value = "";
      els.desc.value = "";
      applyParsedToForm({ empty: true });
      refreshOutputs();
    });

    // Bidirectional live refresh on any form edit
    [
      els.title, els.startDate, els.endDate, els.startTime, els.endTime,
      els.location, els.route, els.alarm, els.url, els.desc,
      els.includeTransit, els.dayTypeOverride
    ].forEach(function (node) {
      node.addEventListener("input", refreshOutputs);
      node.addEventListener("change", refreshOutputs);
    });

    els.startDate.addEventListener("change", function () {
      if (!els.endDate.value || els.endDate.value < els.startDate.value) {
        els.endDate.value = els.startDate.value;
      }
      refreshOutputs();
    });

    els.allDay.addEventListener("change", function () {
      syncAllDayVisibility();
      refreshOutputs();
    });

    els.bikeType.addEventListener("change", function () {
      saveBikeType(els.bikeType.value);
      refreshOutputs();
    });

    // Download single .ics
    els.downloadIcsBtn.addEventListener("click", function () {
      var ev = readEventFromForm();
      if (!ev.startDate) {
        showToast("請先填寫或解析出活動日期");
        els.startDate.focus();
        return;
      }
      if (els.includeTransit.checked && currentAdvice) {
        ev.transitNote = currentAdvice.summaryText;
      }
      var content = ICS.generate(ev);
      var fname = ICS.sanitizeFilename(ev, 1);
      ICS.download(content, fname);
      showToast("已下載 " + fname);
    });

    // Copy LINE summary
    els.copyLineBtn.addEventListener("click", function () {
      var ev = readEventFromForm();
      var summary = ICS.buildLineShareText(ev, currentAdvice);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(summary).then(function () {
          showToast("已複製活動＋攜車建議摘要（可直接貼群組）");
        }).catch(function () {
          fallbackCopy(summary);
        });
      } else {
        fallbackCopy(summary);
      }
    });

    // Add to multi-event queue
    els.addToQueueBtn.addEventListener("click", function () {
      var ev = readEventFromForm();
      if (!ev.startDate) {
        showToast("請先確認活動日期再加入合輯");
        els.startDate.focus();
        return;
      }
      if (els.includeTransit.checked && currentAdvice) {
        ev.transitNote = currentAdvice.summaryText;
      }
      queue.push(ev);
      saveQueue();
      renderQueue();
      showToast("已加入合輯（目前共 " + queue.length + " 筆）");
    });

    els.downloadQueueBtn.addEventListener("click", function () {
      if (!queue.length) return;
      var content = ICS.generate(queue);
      var fname = ICS.sanitizeFilename(queue[0], queue.length);
      ICS.download(content, fname);
      showToast("已下載合輯 " + fname);
    });

    els.clearQueueBtn.addEventListener("click", function () {
      queue = [];
      saveQueue();
      renderQueue();
      showToast("已清空合輯清單");
    });

    renderReferenceTable();
    renderQueue();

    // Load default sample on first visit so user immediately sees the live magic
    if (DATA.SAMPLES.length) {
      var initialSample = DATA.SAMPLES[0];
      selectedStation = initialSample.startStationId && DATA.findStationById
        ? DATA.findStationById(initialSample.startStationId)
        : null;
      els.raw.value = initialSample.text;
      applyParsedToForm(PARSER.parse(initialSample.text));
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("已複製活動＋攜車建議摘要");
    } catch (_) {
      showToast("複製失敗，請手動選取內容");
    }
    document.body.removeChild(ta);
  }

  initControls();
})();
