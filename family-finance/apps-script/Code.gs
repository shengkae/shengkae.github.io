// =====================================================================
// 邱家財務管家 — Family Finance Proxy (Apps Script web app)
// Deploy: Execute as Me (sc1076@gmail.com), Who has access: Anyone
// (even anonymous). Identity is enforced IN CODE: every request must
// carry a Google ID token (GIS sign-in on the web page); the token is
// verified against Google tokeninfo and the email must be allowlisted.
// The Gemini API key lives in Script Properties as GEMINI_API_KEY —
// never in this code, never in the public web page.
// Actions (POST JSON): ping | extract | append
// =====================================================================

var ALLOWLIST = ['sc1076@gmail.com', 'pychen818@gmail.com'];
var CLIENT_ID = '1051861441495-cnq59gsrivhbrveh9g451246jrr7sf8h.apps.googleusercontent.com';
var SHEET_ID = '1qFT_zj-9MIwJYLmHlziR1oAG9y79FdyxSqktA7JUrAk';
var MODEL_DEFAULT = 'gemini-3-flash-preview';
var ALLOWED_MODELS = {
'gemini-3-flash-preview': 1, 'gemini-3.5-flash': 1, 'gemini-3.5-flash-lite': 1,
'gemini-2.5-flash': 1, 'gemini-2.5-flash-lite': 1
};
var MONTHLY_CALL_CAP = 300; // safety cap on Gemini calls per calendar month

var SYSTEM_PROMPT = 'You are a family expense extraction assistant. Extract receipt, bank statement, or credit card bill data into strict JSON.\n\nRules:\n1. Exclude internal transfers, credit card bill payments, investments, dividends, interest, and lottery/refund income: set total to 0, excluded: true, and briefly explain in excludeReason.\n2. For supermarket receipts (e.g., 全聯, 家樂福, Costco), split fresh food/groceries into 【食 (Food)】 and household supplies into 【衣/用品 (Shopping)】, distributing discounts proportionally.\n3. Use ONLY these exact category strings:\n   【食 (Food)】, 【住 (Housing)】, 【行 (Transport)】, 【衣/用品 (Shopping)】, 【醫療 (Health)】, 【教育 (Education)】, 【娛樂 (Entertainment)】, 【財務/稅務 (Finance)】, 【現金提領 (Cash)】.\n4. List each receipt line as its own item with its own amount and the item name in note; do not combine multiple lines into one item even when they share a category.\n5. Detect Apple Pay usage when indicated and set isApplePay: true.\n\nOUTPUT — return ONLY a JSON object (no markdown, no extra text):\n{"store": "store name", "date": "YYYY-MM-DD", "paymentMethod": "payment method", "isApplePay": false, "excluded": false, "excludeReason": "", "total": 0, "items": [{"category": "【食 (Food)】", "amount": 0, "note": ""}], "notes": ""}';

var EXCLUDE_KEYWORDS = ['卡款扣繳', '基金申購', '證交款', '申購款', '收益配', '存單利息', '贖回', '發票獎金', '股息'];
var CAT_RULES = [
{ kws: ['管理費', '電信', '瓦斯', '台電', '水費', '市水', '房租'], cat: '【住 (Housing)】'},
{ kws: ['學費', '補習', '書籍', '文具', '高中', '大學'], cat: '【教育 (Education)】'},
{ kws: ['人壽', '保費', '醫院', '診所', '藥局', '掛號'], cat: '【醫療 (Health)】'},
{ kws: ['ATM', '提款', '領現金'], cat: '【現金提領 (Cash)】'},
{ kws: ['牌照稅', '房屋稅', '地價稅', '綜所稅', '燃料費', '稅'], cat: '【財務/稅務 (Finance)】'},
{ kws: ['加油', '停車', '高鐵', '台鐵', '捷運', 'Uber', '計程車', '悠遊卡'], cat: '【行 (Transport)】'},
{ kws: ['早餐', '餐廳', '便當', '咖啡', '飲料', '超市', '全聯', '7-11', '全家'], cat: '【食 (Food)】'}
];
var CATEGORIES = ['【食 (Food)】', '【住 (Housing)】', '【行 (Transport)】', '【衣/用品 (Shopping)】', '【醫療 (Health)】', '【教育 (Education)】', '【娛樂 (Entertainment)】', '【財務/其他 (Finance)】', '【財務/稅務 (Finance)】', '【現金提領 (Cash)】', '【其他 (Other)】', '洗$中心'];
var CAT_TO_COL = { '【食 (Food)】': 2, '【住 (Housing)】': 3, '【行 (Transport)】': 4, '【衣/用品 (Shopping)】': 5, '【醫療 (Health)】': 6, '【教育 (Education)】': 7, '【娛樂 (Entertainment)】': 8, '【財務/其他 (Finance)】': 9, '【財務/稅務 (Finance)】': 9, '【現金提領 (Cash)】': 10, '【其他 (Other)】': 9, '洗$中心': 13};

// ---------------------------------------------------------------------
function doGet(e) {
return jsonOut({ ok: true, service: 'family-finance-proxy', time: new Date().toISOString()});
}

function doPost(e) {
try {
var body = JSON.parse((e.postData && e.postData.contents) || '{}');
var email = verifyIdToken(body.idToken || '');
var action = body.action || '';
if (action === 'ping') return jsonOut({ ok: true, email: email});
if (action === 'extract') return jsonOut(geminiExtract(body, email));
if (action === 'checkDuplicate') return jsonOut(checkDuplicate(body, email));
if (action === 'append') return jsonOut(appendTx(body.tx || {}, !!body.force, !!body.skipMonthly, email));
return jsonOut({ ok: false, error: 'unknown action: ' + action});
} catch (err) {
return jsonOut({ ok: false, error: String(err && err.message || err)});
}
}

// ---------------------------------------------------------------------
// Verify a Google ID token (GIS sign-in) and enforce the allowlist.
// Returns the caller's email. Throws on any failure.
// CacheService keys are capped at 250 chars, but a Google ID token is
// ~1000+ chars, so hash it (SHA-256 hex) before using it as a key.
function cacheKeyForToken(token) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token);
  var hex = '';
  for (var i = 0; i < digest.length; i++) {
    var v = digest[i] < 0 ? digest[i] + 256 : digest[i];
    hex += ('0' + v.toString(16)).slice(-2);
  }
  return 'id_' + hex;
}

function verifyIdToken(token) {
if (!token) throw new Error('missing idToken — please sign in with Google first');
var cache = CacheService.getScriptCache();
var cached = cache.get(cacheKeyForToken(token));
if (cached) {
var c = JSON.parse(cached);
if (c.email && ALLOWLIST.indexOf(c.email) >= 0) return c.email;
throw new Error('not an authorized family member');
}
var resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true});
var info = JSON.parse(resp.getContentText() || '{}');
if (info.error) throw new Error('invalid idToken: ' + info.error);
if (info.aud!== CLIENT_ID) throw new Error('token audience mismatch');
if (info.email_verified!== 'true') throw new Error('email not verified');
var now = Math.floor(Date.now() / 1000);
if (info.exp && Number(info.exp) < now) throw new Error('idToken expired');
if (ALLOWLIST.indexOf(info.email) < 0) throw new Error('not an authorized family member');
cache.put(cacheKeyForToken(token), JSON.stringify({ email: info.email}), 600);
return info.email;
}

// ---------------------------------------------------------------------
function geminiKey() {
var k = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
if (!k) throw new Error('GEMINI_API_KEY is not set in Script Properties');
return k;
}

function monthlyGuard() {
var now = new Date();
var key = 'ff_calls_' + now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2);
var props = PropertiesService.getScriptProperties();
var n = Number(props.getProperty(key) || 0);
if (n >= MONTHLY_CALL_CAP) throw new Error('monthly AI usage cap reached (' + MONTHLY_CALL_CAP + ' calls)');
props.setProperty(key, String(n + 1));
return n + 1;
}

function getDetailSheet() {
var ss = SpreadsheetApp.openById(SHEET_ID);
var detail = ss.getSheetByName('明細');
if (!detail) throw new Error('找不到試算表分頁「明細」。');
var headers = detail.getRange(1, 9, 1, 2).getValues()[0];
if (headers[0] !== '上傳者 Gmail' || headers[1] !== '收據指紋') {
detail.getRange(1, 9, 1, 2).setValues([['上傳者 Gmail', '收據指紋']]);
}
return { ss: ss, detail: detail };
}

function findDuplicate(detail, tx) {
var last = detail.getLastRow();
if (last < 2) return null;
var vals = detail.getRange(2, 1, last - 1, 10).getValues();
var groups = {};
var hashHit = null;
vals.forEach(function (r) {
var d = normDate(r[0]), s = String(r[1] || '');
if (!d || !s) return;
var k = d + '|' + s;
if (!groups[k]) groups[k] = { date: d, store: s, total: 0, uploaderEmail: String(r[8] || '') };
groups[k].total += Number(r[3]) || 0;
if (!groups[k].uploaderEmail && r[8]) groups[k].uploaderEmail = String(r[8]);
if (tx.receiptHash && String(r[9] || '') === String(tx.receiptHash)) hashHit = groups[k];
});
if (hashHit) return { duplicate: true, reason: 'same-receipt', existing: hashHit };
if (tx.date && tx.store && Number(tx.total) > 0) {
var hit = groups[normDate(tx.date) + '|' + tx.store];
if (hit && Math.abs(hit.total - Number(tx.total || 0)) < 0.01) {
return { duplicate: true, reason: 'same-transaction', existing: hit };
}
}
return null;
}

function checkDuplicate(body, email) {
var tx = applyRules(body.tx || {});
if (body.receiptHash && !tx.receiptHash) tx.receiptHash = body.receiptHash;
var dup = findDuplicate(getDetailSheet().detail, tx);
return {
ok: true,
duplicate: !!dup,
reason: dup ? dup.reason : '',
existing: dup ? dup.existing : null,
by: email
};
}

function geminiExtract(body, email) {
if (!body.data) throw new Error('missing image data');
var isStatement = !!body.isStatement;
// Receipts use the fast lite model with minimal thinking (measured
// ~1.5s vs ~30s for flash-preview); statements keep the chosen model.
var model = isStatement? (ALLOWED_MODELS[body.model]? body.model: MODEL_DEFAULT): 'gemini-3.5-flash-lite';
var mime = body.mimeType || 'image/jpeg';
if (!isStatement && body.receiptHash) {
var dup = findDuplicate(getDetailSheet().detail, { receiptHash: body.receiptHash });
if (dup) return { ok: true, duplicateUpload: true, reason: dup.reason, existing: dup.existing, by: email };
}
monthlyGuard();
var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
var payload = {
system_instruction: { parts: [{ text: SYSTEM_PROMPT}]},
contents: [{ parts: [
{ text: '請依系統提示擷取這份單據並只回傳 JSON。'},
{ inline_data: { mime_type: mime, data: body.data}}
]}],
generationConfig: { temperature: 0.1, response_mime_type: 'application/json'}
};
if (!isStatement) payload.generationConfig.thinkingConfig = { thinkingLevel: 'minimal'};
var resp = UrlFetchApp.fetch(url, {
method: 'post',
contentType: 'application/json',
headers: { 'x-goog-api-key': geminiKey()},
payload: JSON.stringify(payload),
muteHttpExceptions: true
});
var data = JSON.parse(resp.getContentText() || '{}');
if (resp.getResponseCode()!== 200) {
throw new Error((data.error && data.error.message) || ('Gemini API error HTTP ' + resp.getResponseCode()));
}
var text = ((data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || []).map(function (p) { return p.text || '';}).join('');
if (!text) throw new Error('AI 沒有回傳內容。');
var parsed;
try { parsed = JSON.parse(text.replace(/```json|```/g, '').trim());}
catch (err) { parsed = { store: '', date: todayStr(), paymentMethod: '現金', isApplePay: false, excluded: false, total: 0, items: [], notes: '辨識格式異常，請手動確認金額。'};}
parsed = applyRules(parsed);
parsed.sourceType = isStatement? 'statement': 'receipt';
return { ok: true, result: parsed, usage: data.usageMetadata || null, model: model};
}

// ---------------------------------------------------------------------
// Append one transaction to 明細!A:J and update the 2026 Expense monthly
// row. Columns I/J record the verified uploader Gmail and receipt hash.
function appendTx(tx, force, skipMonthly, email) {
tx = applyRules(tx || {});
if (tx.excluded) return { ok: true, skipped: 'excluded'};
var sheetRef = getDetailSheet();
var ss = sheetRef.ss;
var detail = sheetRef.detail;
var sourceLabel = tx.sourceType === 'statement'? '信用卡帳單': tx.sourceType === 'manual'? '手動輸入': '收據';
var items = (tx.items || []).filter(function (i) { return (Number(i.amount) || 0) > 0;});
if (!items.length) return { ok: false, error: 'no positive-amount items to sync'};

  // Statement overwrites the matching receipt rows (same date + store):
  // remove them first so 明細 never double-counts the same expense.
  if (tx.sourceType === 'statement') removeReceiptRows(detail, tx);

var dup = !force ? findDuplicate(detail, tx) : null;
if (dup) {
return {
ok: false,
duplicate: true,
reason: dup.reason,
existing: dup.existing,
error: dup.reason === 'same-receipt'
? '這張收據已上傳過，未重複存入。'
: '已有相同商店、金額與日期的紀錄，未重複存入。'
};
}

var note = [tx.notes || ''].filter(Boolean).join('｜');
var rows = items.map(function (it) {
return [tx.date || '', tx.store || '', it.category || '', Number(it.amount) || 0,
tx.paymentMethod || '現金', tx.isApplePay? '是': '否', sourceLabel,
[it.note || '', note].filter(Boolean).join('｜'), email, tx.receiptHash || ''];
});
var startRow = detail.getLastRow() + 1;
detail.getRange(startRow, 1, rows.length, 10).setValues(rows);
if (!skipMonthly) updateMonthly(ss, tx, items);
return { ok: true, rows: rows.length, by: email};
}

// Delete 明細 rows from an earlier receipt of the same expense (same date
// + store, source '收據'), so a statement import replaces rather than
// duplicates them. Returns the number of rows removed.
function removeReceiptRows(detail, tx) {
  var last = detail.getLastRow();
  if (last < 2) return 0;
  var vals = detail.getRange(2, 1, last - 1, 7).getValues(); // date..source
  var removed = 0;
  for (var i = vals.length - 1; i >= 0; i--) {
    var r = vals[i];
    if (normDate(r[0]) === normDate(tx.date) && String(r[1] || '') === (tx.store || '') && String(r[6] || '') === '收據') {
      detail.deleteRow(i + 2);
      removed++;
    }
  }
  return removed;
}

function updateMonthly(ss, tx, items) {
var sheet = ss.getSheetByName('2026 Expense');
if (!sheet) return;
var monthLabel = String(tx.date || '').slice(0, 7).replace('-', '/');
var vals = sheet.getRange('A2:N100').getValues();
var rowIdx = -1, rollingIdx = -1;
vals.forEach(function (r, i) {
var b = String(r[1] || '');
if (monthOf(r[1]) === monthLabel) rowIdx = i;
if (b.trim() === '1Y Rolling $') rollingIdx = i;
});
var catAmt = {};
items.forEach(function (it) {
var ci = CAT_TO_COL[it.category];
if (ci!= null) catAmt[ci] = (catAmt[ci] || 0) + (Number(it.amount) || 0);
});
var num = function (v) { return Number(String(v == null? '': v).replace(/[^0-9.\-]/g, '')) || 0;};
// 洗$中心 (column N) is tracked separately in the sheet and is not part
// of 總消費支出, so exclude it from the total / Apple Pay additions.
var countedTotal = Number(tx.total || 0) - (catAmt[13] || 0);
if (rowIdx >= 0) {
var sheetRow = rowIdx + 2;
var cur = vals[rowIdx];
var newVals = [];
for (var c = 2; c <= 13; c++) {
var add = c === 11? countedTotal: c === 12? (tx.isApplePay? countedTotal: 0): (catAmt[c] || 0);
newVals.push(num(cur[c]) + add);
}
sheet.getRange(sheetRow, 3, 1, 12).setValues([newVals]);
return;
}
  // Insert a new month row just before the "1Y Rolling $" row (or append
  // at the end when there is no rolling row).
  var newRow;
  if (rollingIdx >= 0) {
    var rollingSheetRow = rollingIdx + 2;
    sheet.insertRowsAfter(rollingSheetRow - 1, 1);
    newRow = rollingSheetRow;
  } else {
    newRow = sheet.getLastRow() + 1;
  }
var rowVals = new Array(14).fill('');
rowVals[1] = monthLabel;
for (var c2 = 2; c2 <= 11; c2++) rowVals[c2] = c2 === 11? countedTotal: (catAmt[c2] || 0);
rowVals[12] = tx.isApplePay? countedTotal: 0;
rowVals[13] = catAmt[13] || 0;
sheet.getRange(newRow, 1, 1, 14).setValues([rowVals]);
}

// ---------------------------------------------------------------------
// Same post-processing as the web page (categories, exclusions, totals).
function categoryFor(text) {
var t = text || '';
for (var i = 0; i < CAT_RULES.length; i++) {
var r = CAT_RULES[i];
for (var j = 0; j < r.kws.length; j++) if (t.indexOf(r.kws[j]) >= 0) return r.cat;
}
return null;
}

function applyRules(d) {
var out = JSON.parse(JSON.stringify(d || {}));
out.store = out.store || '';
out.paymentMethod = out.paymentMethod || '現金';
out.items = Array.isArray(out.items)? out.items: [];
if (/Apple Pay/i.test(out.paymentMethod + ' ' + (out.notes || ''))) out.isApplePay = true;
var hay = out.store + ' ' + (out.notes || '') + ' ' + out.items.map(function (i) { return (i.note || '') + (i.category || '');}).join(' ');
var hit = null;
EXCLUDE_KEYWORDS.forEach(function (k) { if (!hit && hay.indexOf(k) >= 0) hit = k;});
if (hit) {
out.excluded = true;
out.excludeReason = '含有「' + hit + '」，不計入日常支出。';
out.total = 0;
out.items = out.items.map(function (i) { i.amount = 0; return i;});
}
out.items = out.items.map(function (i) {
if ((i.amount == null || i.amount === '') && i.price != null) i.amount = i.price;
if (!i.note && i.name) i.note = i.name;
if (!i.category || CATEGORIES.indexOf(i.category) < 0) {
i.category = categoryFor(out.store + ' ' + (i.note || '')) || '【食 (Food)】';
}
return i;
});
if (!out.items.length && Number(out.total) > 0) {
out.items = [{ category: categoryFor(out.store) || '【食 (Food)】', amount: Number(out.total), note: ''}];
}
if (out.excluded) out.total = 0;
else if (out.items.length) out.total = out.items.reduce(function (s, i) { return s + (Number(i.amount) || 0);}, 0);
return out;
}

function fmtDate(v) {
if (Object.prototype.toString.call(v) === '[object Date]') {
return v.getFullYear() + '-' + ('0' + (v.getMonth() + 1)).slice(-2) + '-' + ('0' + v.getDate()).slice(-2);
}
return String(v || '').slice(0, 10);
}
function normDate(v) {
if (Object.prototype.toString.call(v) === '[object Date]') {
return v.getFullYear() + '-' + ('0' + (v.getMonth() + 1)).slice(-2) + '-' + ('0' + v.getDate()).slice(-2);
}
return String(v || '').replace(/\//g, '-').slice(0, 10);
}
function monthOf(v) {
if (Object.prototype.toString.call(v) === '[object Date]') {
return v.getFullYear() + '/' + ('0' + (v.getMonth() + 1)).slice(-2);
}
return String(v || '').replace(/-/g, '/').slice(0, 7);
}

function todayStr() {
var d = new Date();
return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}

function jsonOut(obj) {
return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
