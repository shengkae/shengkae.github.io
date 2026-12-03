/* =====================================================================
   Shared client-side API usage & token telemetry for shengkae.github.io
   Stored locally in localStorage ("shengkae-api-usage-v1").
   Never stores API keys or credentials.
   ===================================================================== */
(function (global) {
  "use strict";

  var LS_USAGE = "shengkae-api-usage-v1";
  var MAX_LOGS = 500;

  // Paid-tier standard pricing (USD per 1,000,000 tokens).
  // Output rate also applies to thinking tokens.
  var PRICING = {
    "gemini-3-flash-preview": { input: 0.50, output: 3.00, freeTier: true, label: "Gemini 3 Flash Preview" },
    "gemini-3.5-flash":       { input: 1.50, output: 7.50, freeTier: false, label: "Gemini 3.5 Flash" },
    "gemini-3.5-flash-lite":  { input: 0.30, output: 2.50, freeTier: true, label: "Gemini 3.5 Flash-Lite" },
    "gemini-2.5-flash":       { input: 0.30, output: 2.50, freeTier: true, label: "Gemini 2.5 Flash" },
    "gemini-2.5-flash-lite":  { input: 0.10, output: 0.40, freeTier: true, label: "Gemini 2.5 Flash-Lite" }
  };

  var DEFAULT_CONFIG = {
    monthlyUsdCap: 5.0,
    monthlyTokenCap: 2000000,
    usdToTwd: 32.5,
    blockOnCap: true
  };

  var TOOL_REGISTRY = [
    {
      id: "family-finance",
      name: "🧾 邱家財務管家",
      href: "./family-finance/",
      usesPaidApi: true,
      providers: ["Gemini API", "Google Sheets API"],
      apiSummary: "Gemini API（收據辨識，依 Token 計費）· Sheets API（免費）",
      checkConfig: function () {
        try {
          var s = JSON.parse(localStorage.getItem("chiu-finance-v1") || "{}");
          return { hasKey: Boolean(s && s.apiKey), model: (s && s.model) || "gemini-3-flash-preview" };
        } catch (e) {
          return { hasKey: false, model: "gemini-3-flash-preview" };
        }
      }
    },
    {
      id: "ai-checker",
      name: "AI Doc Checker",
      href: "./ai-checker/",
      usesPaidApi: false,
      providers: [],
      apiSummary: "純本機瀏覽器演算法 · 無外部 API 費用"
    },
    {
      id: "screen-capture-pdf",
      name: "Continuous Screen Capture Tool",
      href: "./screen-capture-pdf/",
      usesPaidApi: false,
      providers: [],
      apiSummary: "純本機瀏覽器擷取 · 無外部 API 費用"
    },
    {
      id: "transcriber",
      name: "MP3 to Text Transcriber",
      href: "./transcriber/",
      usesPaidApi: false,
      providers: [],
      apiSummary: "本機 Whisper 模型執行 · 無外部 API 費用"
    },
    {
      id: "photo-splitter",
      name: "✂️ Photo Splitter",
      href: "./photo-splitter/",
      usesPaidApi: false,
      providers: [],
      apiSummary: "純本機圖片裁切 · 無外部 API 費用"
    },
    {
      id: "negotiation-tips",
      name: "🤝 談判實戰手冊",
      href: "./negotiation-tips/",
      usesPaidApi: false,
      providers: [],
      apiSummary: "純靜態網頁知識庫 · 無外部 API 費用"
    },
    {
      id: "video2audio",
      name: "🎁 给妈妈Amy Chung的生日礼物 (Android)",
      href: "./video2audio/",
      usesPaidApi: false,
      providers: [],
      apiSummary: "Android 本機離線 App · 無外部 API 費用"
    }
  ];

  function currentMonthStr() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    return y + "-" + m;
  }

  function loadRaw() {
    try {
      var parsed = JSON.parse(localStorage.getItem(LS_USAGE) || "{}");
      return {
        config: Object.assign({}, DEFAULT_CONFIG, parsed.config || {}),
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
        monthlyArchive: (parsed.monthlyArchive && typeof parsed.monthlyArchive === "object") ? parsed.monthlyArchive : {}
      };
    } catch (e) {
      return { config: Object.assign({}, DEFAULT_CONFIG), logs: [], monthlyArchive: {} };
    }
  }

  function saveRaw(state) {
    try {
      localStorage.setItem(LS_USAGE, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota errors cleanly
    }
  }

  function getRate(model) {
    return PRICING[model] || { input: 0.50, output: 3.00, freeTier: false, label: model || "Unknown" };
  }

  function estimateCostUsd(model, inputTokens, outputTokens, thinkingTokens) {
    var r = getRate(model);
    var inT = Math.max(0, Number(inputTokens) || 0);
    var outT = Math.max(0, Number(outputTokens) || 0) + Math.max(0, Number(thinkingTokens) || 0);
    return (inT / 1000000) * r.input + (outT / 1000000) * r.output;
  }

  function logCall(entry) {
    var state = loadRaw();
    var now = new Date();
    var month = currentMonthStr();
    var meta = entry.usageMetadata || {};

    var inputTokens = Number(entry.inputTokens != null ? entry.inputTokens : meta.promptTokenCount) || 0;
    var outputTokens = Number(entry.outputTokens != null ? entry.outputTokens : meta.candidatesTokenCount) || 0;
    var thinkingTokens = Number(entry.thinkingTokens != null ? entry.thinkingTokens : meta.thoughtsTokenCount) || 0;
    var totalTokens = Number(entry.totalTokens != null ? entry.totalTokens : meta.totalTokenCount) || (inputTokens + outputTokens + thinkingTokens);

    var isBillable = entry.provider === "Gemini API";
    var estCostUsd = isBillable ? estimateCostUsd(entry.model, inputTokens, outputTokens, thinkingTokens) : 0;

    var record = {
      id: "u_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      ts: now.toISOString(),
      month: month,
      toolId: String(entry.toolId || "unknown"),
      toolName: String(entry.toolName || entry.toolId || "Unknown"),
      provider: String(entry.provider || "API"),
      model: String(entry.model || ""),
      inputTokens: inputTokens,
      outputTokens: outputTokens,
      thinkingTokens: thinkingTokens,
      totalTokens: totalTokens,
      estCostUsd: estCostUsd,
      ok: entry.ok !== false,
      status: Number(entry.status) || 0,
      note: String(entry.note || "").slice(0, 80)
    };

    state.logs.unshift(record);

    // Archive overflow logs so monthly totals stay accurate while localStorage stays small
    while (state.logs.length > MAX_LOGS) {
      var old = state.logs.pop();
      var mk = old.month || (old.ts || "").slice(0, 7);
      if (!mk) continue;
      if (!state.monthlyArchive[mk]) {
        state.monthlyArchive[mk] = { calls: 0, errCalls: 0, inputTokens: 0, outputTokens: 0, thinkingTokens: 0, totalTokens: 0, estCostUsd: 0 };
      }
      var bucket = state.monthlyArchive[mk];
      bucket.calls += 1;
      if (!old.ok) bucket.errCalls += 1;
      bucket.inputTokens += Number(old.inputTokens) || 0;
      bucket.outputTokens += Number(old.outputTokens) || 0;
      bucket.thinkingTokens += Number(old.thinkingTokens) || 0;
      bucket.totalTokens += Number(old.totalTokens) || 0;
      bucket.estCostUsd += Number(old.estCostUsd) || 0;
    }

    saveRaw(state);
    return record;
  }

  function getAvailableMonths() {
    var state = loadRaw();
    var set = {};
    set[currentMonthStr()] = true;
    state.logs.forEach(function (l) { if (l.month) set[l.month] = true; });
    Object.keys(state.monthlyArchive || {}).forEach(function (m) { set[m] = true; });
    return Object.keys(set).sort().reverse();
  }

  function getMonthSummary(month) {
    var m = month || currentMonthStr();
    var state = loadRaw();
    var logs = state.logs.filter(function (l) { return l.month === m; });
    var arch = state.monthlyArchive[m] || null;

    var totals = {
      month: m,
      calls: arch ? arch.calls : 0,
      okCalls: arch ? (arch.calls - arch.errCalls) : 0,
      errCalls: arch ? arch.errCalls : 0,
      inputTokens: arch ? arch.inputTokens : 0,
      outputTokens: arch ? arch.outputTokens : 0,
      thinkingTokens: arch ? arch.thinkingTokens : 0,
      totalTokens: arch ? arch.totalTokens : 0,
      estCostUsd: arch ? arch.estCostUsd : 0,
      byTool: {},
      byModel: {},
      logs: logs,
      config: state.config
    };

    logs.forEach(function (l) {
      totals.calls += 1;
      if (l.ok) totals.okCalls += 1; else totals.errCalls += 1;
      totals.inputTokens += l.inputTokens || 0;
      totals.outputTokens += l.outputTokens || 0;
      totals.thinkingTokens += l.thinkingTokens || 0;
      totals.totalTokens += l.totalTokens || 0;
      totals.estCostUsd += l.estCostUsd || 0;

      if (!totals.byTool[l.toolId]) {
        totals.byTool[l.toolId] = {
          calls: 0, geminiCalls: 0, sheetsCalls: 0, errCalls: 0,
          inputTokens: 0, outputTokens: 0, thinkingTokens: 0, totalTokens: 0,
          estCostUsd: 0, lastTs: l.ts
        };
      }
      var bt = totals.byTool[l.toolId];
      bt.calls += 1;
      if (l.provider === "Gemini API") bt.geminiCalls += 1;
      if (l.provider === "Google Sheets API") bt.sheetsCalls += 1;
      if (!l.ok) bt.errCalls += 1;
      bt.inputTokens += l.inputTokens || 0;
      bt.outputTokens += l.outputTokens || 0;
      bt.thinkingTokens += l.thinkingTokens || 0;
      bt.totalTokens += l.totalTokens || 0;
      bt.estCostUsd += l.estCostUsd || 0;
      if (l.ts && (!bt.lastTs || l.ts > bt.lastTs)) bt.lastTs = l.ts;

      if (l.provider === "Gemini API" && l.model) {
        if (!totals.byModel[l.model]) {
          totals.byModel[l.model] = { calls: 0, inputTokens: 0, outputTokens: 0, thinkingTokens: 0, totalTokens: 0, estCostUsd: 0 };
        }
        var bm = totals.byModel[l.model];
        bm.calls += 1;
        bm.inputTokens += l.inputTokens || 0;
        bm.outputTokens += l.outputTokens || 0;
        bm.thinkingTokens += l.thinkingTokens || 0;
        bm.totalTokens += l.totalTokens || 0;
        bm.estCostUsd += l.estCostUsd || 0;
      }
    });

    return totals;
  }

  function checkBudgetGuard(month) {
    var sum = getMonthSummary(month);
    var cfg = sum.config;
    var pctUsd = cfg.monthlyUsdCap > 0 ? (sum.estCostUsd / cfg.monthlyUsdCap) * 100 : 0;
    var pctTokens = cfg.monthlyTokenCap > 0 ? (sum.totalTokens / cfg.monthlyTokenCap) * 100 : 0;
    var maxPct = Math.max(pctUsd, pctTokens);
    var status = maxPct >= 100 ? "over" : maxPct >= 80 ? "warn" : "ok";
    return {
      status: status,
      pctUsd: pctUsd,
      pctTokens: pctTokens,
      estCostUsd: sum.estCostUsd,
      totalTokens: sum.totalTokens,
      config: cfg
    };
  }

  function saveConfig(partial) {
    var state = loadRaw();
    var c = Object.assign({}, state.config, partial || {});
    c.monthlyUsdCap = Math.max(0.01, Number(c.monthlyUsdCap) || DEFAULT_CONFIG.monthlyUsdCap);
    c.monthlyTokenCap = Math.max(10000, Math.round(Number(c.monthlyTokenCap) || DEFAULT_CONFIG.monthlyTokenCap));
    c.usdToTwd = Math.max(1, Number(c.usdToTwd) || DEFAULT_CONFIG.usdToTwd);
    c.blockOnCap = Boolean(c.blockOnCap);
    state.config = c;
    saveRaw(state);
    return c;
  }

  function clearLogs() {
    var state = loadRaw();
    state.logs = [];
    state.monthlyArchive = {};
    saveRaw(state);
  }

  function safeCsvCell(v) {
    var s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportCsv(month) {
    var state = loadRaw();
    var list = month ? state.logs.filter(function (l) { return l.month === month; }) : state.logs;
    var rows = [["時間", "工具", "API", "模型", "輸入 Tokens", "輸出 Tokens", "思考 Tokens", "總 Tokens", "預估費用 (USD)", "狀態", "備註"]];
    list.forEach(function (l) {
      rows.push([
        l.ts, l.toolName, l.provider, l.model || "—",
        l.inputTokens, l.outputTokens, l.thinkingTokens, l.totalTokens,
        (Number(l.estCostUsd) || 0).toFixed(6),
        l.ok ? "OK" : ("ERR " + (l.status || "")),
        l.note || ""
      ]);
    });
    return "\uFEFF" + rows.map(function (r) { return r.map(safeCsvCell).join(","); }).join("\n");
  }

  global.ShengkaeApiUsage = {
    PRICING: PRICING,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    TOOL_REGISTRY: TOOL_REGISTRY,
    currentMonthStr: currentMonthStr,
    getRate: getRate,
    estimateCostUsd: estimateCostUsd,
    logCall: logCall,
    getAvailableMonths: getAvailableMonths,
    getMonthSummary: getMonthSummary,
    checkBudgetGuard: checkBudgetGuard,
    saveConfig: saveConfig,
    clearLogs: clearLogs,
    exportCsv: exportCsv
  };
})(window);
