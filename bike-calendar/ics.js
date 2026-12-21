/* =====================================================================
   RFC 5545 Compliant .ics Calendar Generator
   - Explicit VTIMEZONE (Asia/Taipei, UTC+8)
   - UTF-8 byte-safe 75-octet line folding (never splits CJK characters)
   - Supports single or multi-event bundles, all-day events, VALARM
   - Google Calendar quick-add URL & LINE group share text generator
   ===================================================================== */
(function (global) {
  "use strict";

  var encoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function escapeIcsText(str) {
    return String(str == null ? "" : str)
      .replace(/\r\n?/g, "\n")
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\n/g, "\\n");
  }

  function utf8ByteLength(ch) {
    if (encoder) return encoder.encode(ch).length;
    var code = ch.codePointAt(0);
    if (code <= 0x7F) return 1;
    if (code <= 0x7FF) return 2;
    if (code <= 0xFFFF) return 3;
    return 4;
  }

  // RFC 5545 Section 3.1: fold lines at max 75 octets without breaking UTF-8 code points
  function foldLine(line) {
    var maxBytes = 75;
    var chars = Array.from(String(line));
    var out = [];
    var current = "";
    var currentBytes = 0;

    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var b = utf8ByteLength(ch);
      if (currentBytes + b > maxBytes && current.length > 0) {
        out.push(current);
        current = " " + ch;
        currentBytes = 1 + b;
      } else {
        current += ch;
        currentBytes += b;
      }
    }
    if (current.length > 0) out.push(current);
    return out.join("\r\n");
  }

  function toUtcStamp(dateObj) {
    var d = dateObj || new Date();
    return (
      d.getUTCFullYear() +
      pad2(d.getUTCMonth() + 1) +
      pad2(d.getUTCDate()) +
      "T" +
      pad2(d.getUTCHours()) +
      pad2(d.getUTCMinutes()) +
      pad2(d.getUTCSeconds()) +
      "Z"
    );
  }

  function compactDate(isoDate) {
    return String(isoDate || "").replace(/-/g, "");
  }

  function addOneDay(isoDate) {
    var p = isoDate.split("-");
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + 1);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function toLocalDateTime(isoDate, hhmm) {
    var tp = (hhmm || "07:00").split(":");
    return compactDate(isoDate) + "T" + pad2(Number(tp[0])) + pad2(Number(tp[1])) + "00";
  }

  function hashUid(seed) {
    var h = 2166136261;
    var s = String(seed || Math.random());
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function normalizeEndDateTime(ev) {
    var startDate = ev.startDate;
    var endDate = ev.endDate && ev.endDate >= startDate ? ev.endDate : startDate;
    if (ev.isAllDay) {
      return {
        allDay: true,
        startVal: compactDate(startDate),
        endVal: compactDate(addOneDay(endDate)) // Exclusive end date per RFC 5545
      };
    }
    // If same day and endTime <= startTime, roll over to next day
    if (endDate === startDate && ev.endTime && ev.startTime && ev.endTime <= ev.startTime) {
      endDate = addOneDay(startDate);
    }
    return {
      allDay: false,
      startVal: toLocalDateTime(startDate, ev.startTime || "07:00"),
      endVal: toLocalDateTime(endDate, ev.endTime || "10:00")
    };
  }

  function buildEventLines(ev, dtStamp, index) {
    var timing = normalizeEndDateTime(ev);
    var uidSeed = (ev.title || "") + "|" + ev.startDate + "|" + (ev.startTime || "") + "|" + (ev.location || "") + "|" + index;
    var uid = "bike-" + compactDate(ev.startDate) + "-" + hashUid(uidSeed) + "@shengkae.github.io";

    var lines = [
      "BEGIN:VEVENT",
      "UID:" + uid,
      "DTSTAMP:" + dtStamp
    ];

    if (timing.allDay) {
      lines.push("DTSTART;VALUE=DATE:" + timing.startVal);
      lines.push("DTEND;VALUE=DATE:" + timing.endVal);
    } else {
      lines.push("DTSTART;TZID=Asia/Taipei:" + timing.startVal);
      lines.push("DTEND;TZID=Asia/Taipei:" + timing.endVal);
    }

    lines.push("SUMMARY:" + escapeIcsText(ev.title || "單車揪團騎行"));
    if (ev.location) lines.push("LOCATION:" + escapeIcsText(ev.location));

    var descParts = [];
    if (ev.description) descParts.push(ev.description.trim());
    if (ev.transitNote) {
      if (descParts.length) descParts.push("──────────");
      descParts.push(ev.transitNote.trim());
    }
    if (descParts.length) {
      lines.push("DESCRIPTION:" + escapeIcsText(descParts.join("\n")));
    }

    if (ev.url) {
      lines.push("URL:" + ev.url.trim());
    }

    lines.push("STATUS:CONFIRMED");
    lines.push("CATEGORIES:單車,Cycling");

    // Alarm / reminder
    var alarmTrigger = ev.alarm || "";
    if (alarmTrigger && alarmTrigger !== "none") {
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push("DESCRIPTION:" + escapeIcsText("單車提醒：" + (ev.title || "準備出發騎車！")));
      lines.push("TRIGGER:" + alarmTrigger);
      lines.push("END:VALARM");
    }

    lines.push("END:VEVENT");
    return lines;
  }

  function generateIcs(events) {
    var list = Array.isArray(events) ? events : [events];
    var dtStamp = toUtcStamp(new Date());
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Shengkae//Bike Calendar TW//ZH-HANT",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:台科EMBA單車社行事曆",
      "X-WR-TIMEZONE:Asia/Taipei",
      "BEGIN:VTIMEZONE",
      "TZID:Asia/Taipei",
      "X-LIC-LOCATION:Asia/Taipei",
      "BEGIN:STANDARD",
      "TZOFFSETFROM:+0800",
      "TZOFFSETTO:+0800",
      "TZNAME:CST",
      "DTSTART:19700101T000000",
      "END:STANDARD",
      "END:VTIMEZONE"
    ];

    for (var i = 0; i < list.length; i++) {
      if (!list[i] || !list[i].startDate) continue;
      lines = lines.concat(buildEventLines(list[i], dtStamp, i));
    }

    lines.push("END:VCALENDAR");
    return lines.map(foldLine).join("\r\n") + "\r\n";
  }

  function sanitizeFilename(ev, count) {
    if (count > 1) {
      return "單車行程合輯_" + count + "筆.ics";
    }
    var datePart = ev.startDate || "event";
    var cleanTitle = String(ev.title || "bike-ride")
      .replace(/[\\/:*?"<>|【】\[\]()（）\s]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 32);
    return datePart + "_" + (cleanTitle || "單車活動") + ".ics";
  }

  function buildGoogleCalendarUrl(ev) {
    if (!ev || !ev.startDate) return "";
    var timing = normalizeEndDateTime(ev);
    var datesParam = timing.startVal + "/" + timing.endVal;
    var detailsParts = [];
    if (ev.description) detailsParts.push(ev.description.trim());
    if (ev.transitNote) {
      if (detailsParts.length) detailsParts.push("──────────");
      detailsParts.push(ev.transitNote.trim());
    }
    var params = new URLSearchParams({
      action: "TEMPLATE",
      text: ev.title || "單車揪團騎行",
      dates: datesParam,
      ctz: "Asia/Taipei"
    });
    if (ev.location) params.set("location", ev.location);
    if (detailsParts.length) params.set("details", detailsParts.join("\n"));
    return "https://calendar.google.com/calendar/render?" + params.toString();
  }

  function buildLineShareText(ev, transitAdvice) {
    var lines = [];
    lines.push("🚴 " + (ev.title || "單車揪團騎行"));
    if (ev.startDate) {
      var dateStr = ev.startDate + (transitAdvice && transitAdvice.dayType && transitAdvice.dayType.dowLabel ? "（" + transitAdvice.dayType.dowLabel + "）" : "");
      if (ev.endDate && ev.endDate > ev.startDate) dateStr += " ～ " + ev.endDate;
      lines.push("📅 " + dateStr + (ev.isAllDay ? " 全天" : " " + (ev.startTime || "") + (ev.endTime ? "–" + ev.endTime : "")));
    }
    if (ev.location) lines.push("📍 集合：" + ev.location);
    if (ev.route) lines.push("🗺 路線：" + ev.route);
    if (transitAdvice && transitAdvice.summaryText) {
      lines.push("");
      lines.push(transitAdvice.summaryText);
    }
    return lines.join("\n");
  }

  function downloadIcs(content, filename) {
    var blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
  }

  global.BIKE_ICS = {
    generate: generateIcs,
    download: downloadIcs,
    sanitizeFilename: sanitizeFilename,
    buildGoogleCalendarUrl: buildGoogleCalendarUrl,
    buildLineShareText: buildLineShareText,
    foldLine: foldLine
  };
})(window);
