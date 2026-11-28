(function () {
  var data = window.CONTENT || { overview: [], cases: [] };
  var cases = data.cases || [];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // ---- 今日一招：依日期輪換 ----
  (function daily() {
    var box = document.getElementById('daily');
    if (!cases.length) { box.hidden = true; return; }
    var now = new Date();
    var day = Math.floor(now.getTime() / 86400000);
    var c = cases[day % cases.length];
    var tip = (c.principles && c.principles[0]) || c.scenario || '';
    box.appendChild(el('div', 'label', '今日一招 · ' + c.title));
    box.appendChild(el('h2', null, tip));
    var p = el('p', null, c.scenario || '');
    box.appendChild(p);
  })();

  // ---- 全課心法總覽 ----
  (function overview() {
    var list = document.getElementById('overview-list');
    var btn = document.getElementById('overview-toggle');
    (data.overview || []).forEach(function (t) {
      list.appendChild(el('li', null, t));
    });
    btn.addEventListener('click', function () {
      var open = list.hidden;
      list.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    });
  })();

  // ---- 情境 chips ----
  var activeChip = '全部';
  var chipsBox = document.getElementById('chips');
  var cardsBox = document.getElementById('cards');
  var emptyBox = document.getElementById('empty');
  var searchBox = document.getElementById('search');

  function makeChip(label) {
    var b = el('button', 'chip', label);
    b.setAttribute('aria-pressed', String(label === activeChip));
    b.addEventListener('click', function () {
      activeChip = label;
      Array.prototype.forEach.call(chipsBox.children, function (c) {
        c.setAttribute('aria-pressed', String(c.textContent === label));
      });
      render();
    });
    return b;
  }
  chipsBox.appendChild(makeChip('全部'));
  cases.forEach(function (c) { chipsBox.appendChild(makeChip(c.short || c.title)); });

  // ---- SEARCH-START ----
  // 關聯字：同義詞、相關詞，搜尋時一併比對
  var KEYWORDS = {
    'case-1': ['加薪', '升遷', '升職', '調薪', '薪水', '薪資', '考績', '考核', '年終', '獎金', '離職', '跳槽', '上司', '主管', '談薪', '績效', '晉升'],
    'case-2': ['殺價', '砍價', '折扣', '優惠', '比價', '團購', '議價', '還價', '便宜', '降價', '促銷', '特價', '划算', '預算', '採購'],
    'case-3': ['報價', '定價', '售價', '成交', '客戶', '訂單', '漲價', '毛利', '報價單', '簽約', '業務', '銷售'],
    'case-4': ['退讓', '妥協', '交換', '讓步', '退一步', '各退一步', '互惠', '交換條件', '底線'],
    'case-5': ['錨定', '定錨', '開價', '先開價', '後開價', '心理價', '預期', '喊價', '出價'],
    'case-6': ['掛鉤', '議題', '雙贏', '合作', '配套', '附加', '捆綁', '組合', '價值', '創造價值'],
    'case-7': ['拖延', '期限', '死線', '截止', '趕時間', '拖', '等', '耗', '最後通牒', '限時', '催'],
    'case-8': ['生氣', '發火', '翻臉', '冷靜', '衝動', '脾氣', '委屈', '不滿', '吵架', '氣氛', '情緒化'],
    'case-9': ['談崩', '破局', '僵局', '卡住', '談不下去', '下桌', '離席', '散會', '沒共識', '中斷', '破裂'],
    'case-10': ['底牌', '王牌', '籌碼', '沒牌', '弱勢', '被動', '沒選擇', '退路', '備案', '替代方案', '底氣', 'BATNA'],
    'case-11': ['讀心', '看穿', '試探', '觀察', '動機', '意圖', '心理', '判斷', '識破', '摸底', '打聽'],
    'case-12': ['戰術', '開局', '出牌', '打法', '策略', '高開', '低開', '平開', '先手', '後手', '套路'],
    'case-13': ['流程', '步驟', '檢查清單', '準備', '上桌前', '收尾', '覆盤', '懶人包', '總整理'],
    'fw-1': ['權力', '籌碼', '物質', '資訊', '通路', '關係', '白雪公主', '想要'],
    'fw-2': ['議題', '單變多', '多變單', '掛鉤', '切割', '垂直', '水平', '發散', '收斂', '疆界'],
    'fw-3': ['成員', '觀眾', '結盟', '雙軌', '引戊入局', '明修棧道', '暗渡陳倉', '上游', '下游'],
    'fw-4': ['陣營', '授權', '老闆', '拍板', '分化', '縫隙', '請示'],
    'fw-5': ['實質', '場地', '座位', '溝通管道', '期限', '解構', '象限']
  };

  function norm(s) {
    return (s || '').toLowerCase().replace(/[\s　,，。、；：！？!?.'"「」『』（）()\[\]—\-_\/\\]+/g, '');
  }
  function haystack(c) {
    return norm([c.title, c.short, c.scenario || c.question || '']
      .concat(c.principles || c.points || [], c.steps || [], c.mistakes || [], c.examples || [])
      .concat((c.episodes || []).map(function (e) { return e.topic; }))
      .concat(KEYWORDS[c.id] || []).join(' '));
  }
  function bigrams(s) {
    var out = [];
    for (var i = 0; i + 1 < s.length; i++) out.push(s.slice(i, i + 2));
    return out;
  }
  // 關聯搜尋：整詞命中最強；中文再拆成二字詞比對，零碎關鍵詞也能找到相關情境；
  // 英文按詞比對。關聯字（KEYWORDS）命中另外加分，排得更前面。
  function searchScore(c, q) {
    var hay = haystack(c);
    var kw = norm((KEYWORDS[c.id] || []).join(' '));
    var score = 0;
    var nq = norm(q);
    if (!nq) return 0;
    if (hay.indexOf(nq) !== -1) score += 10;
    if (kw.indexOf(nq) !== -1) score += 5;
    q.trim().split(/\s+/).forEach(function (t) {
      var nt = norm(t);
      if (!nt) return;
      if (/^[a-z0-9]+$/.test(nt)) {
        if (hay.indexOf(nt) !== -1) score += 6;
        if (kw.indexOf(nt) !== -1) score += 3;
        return;
      }
      if (nt.length >= 2) {
        bigrams(nt).forEach(function (bg) {
          if (hay.indexOf(bg) !== -1) score += 2;
          if (kw.indexOf(bg) !== -1) score += 3;
        });
      } else {
        if (hay.indexOf(nt) !== -1) score += 4;
        if (kw.indexOf(nt) !== -1) score += 3;
      }
    });
    return score;
  }
  // ---- SEARCH-END ----

  // ---- 卡片 ----
  function renderCard(c) {
    var card = el('article', 'card');
    card.dataset.id = c.id;
    var head = el('button', 'card-head');
    head.setAttribute('aria-expanded', 'false');
    head.appendChild(el('span', 'icon', c.icon || '💬'));
    var h2 = el('h2', null, c.title);
    var tag = el('span', 'tag', c.scenario || '');
    h2.appendChild(tag);
    head.appendChild(h2);
    head.appendChild(el('span', 'chev', '▾'));
    var body = el('div', 'card-body');
    body.hidden = true;

    function section(title, items, ordered) {
      if (!items || !items.length) return;
      body.appendChild(el('h3', null, title));
      var list = el(ordered ? 'ol' : 'ul');
      items.forEach(function (t) { list.appendChild(el('li', null, t)); });
      body.appendChild(list);
    }
    section('核心心法', c.principles);
    section('實戰做法', c.steps, true);
    section('常見錯誤', c.mistakes);
    if (c.episodes && c.episodes.length) {
      body.appendChild(el('h3', null, '相關集數 · 談判書房'));
      var eps = el('div', 'episodes');
      c.episodes.forEach(function (ep) {
        var a = document.createElement('a');
        a.href = ep.link || 'https://player.soundon.fm/p/f01189d0-dd7c-4026-8fdd-8a096629dcbc';
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = 'EP' + ep.ep + ' ' + ep.topic;
        eps.appendChild(a);
      });
      body.appendChild(eps);
    }
    head.addEventListener('click', function () {
      var open = body.hidden;
      body.hidden = !open;
      head.setAttribute('aria-expanded', String(open));
      card.toggleAttribute('open', open);
    });
    card.appendChild(head);
    card.appendChild(body);
    return card;
  }

  // ---- 五大結構 ----
  var frameworks = data.frameworks || [];
  var fwSection = document.querySelector('.frameworks');
  var fwBox = document.getElementById('framework-cards');
  var fwIntro = document.getElementById('frameworks-intro');
  if (fwIntro) fwIntro.textContent = data.frameworks_intro || '';
  if (!frameworks.length && fwSection) fwSection.hidden = true;

  function renderFrameworkCard(f) {
    var card = el('article', 'card');
    card.dataset.id = f.id;
    var head = el('button', 'card-head');
    head.setAttribute('aria-expanded', 'false');
    head.appendChild(el('span', 'icon', f.icon || '📋'));
    var h2 = el('h2', null, f.title);
    h2.appendChild(el('span', 'tag', f.question || ''));
    head.appendChild(h2);
    head.appendChild(el('span', 'chev', '▾'));
    var body = el('div', 'card-body');
    body.hidden = true;
    function section(title, items) {
      if (!items || !items.length) return;
      body.appendChild(el('h3', null, title));
      var list = el('ul');
      items.forEach(function (t) { list.appendChild(el('li', null, t)); });
      body.appendChild(list);
    }
    section('要點', f.points);
    section('例子', f.examples);
    head.addEventListener('click', function () {
      var open = body.hidden;
      body.hidden = !open;
      head.setAttribute('aria-expanded', String(open));
      card.toggleAttribute('open', open);
    });
    card.appendChild(head);
    card.appendChild(body);
    return card;
  }

  var rendered = {};
  function render() {
    var q = (searchBox.value || '').trim();
    cardsBox.innerHTML = '';
    var list = cases.slice();
    if (q) {
      // 關聯搜尋：按相關分數排序，分數 > 0 才顯示
      list = list.map(function (c) { return { c: c, s: searchScore(c, q) }; })
        .filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s || cases.indexOf(a.c) - cases.indexOf(b.c); })
        .map(function (x) { return x.c; });
    }
    var shown = 0;
    list.forEach(function (c) {
      var chipOk = activeChip === '全部' || (c.short || c.title) === activeChip;
      if (!chipOk) return;
      var card = renderCard(c);
      cardsBox.appendChild(card);
      rendered[c.id] = card;
      shown++;
      // 搜尋時直接展開最相關的前三張，讓命中內容看得見
      if (q && shown <= 3) {
        var body = card.querySelector('.card-body');
        var head = card.querySelector('.card-head');
        body.hidden = false;
        head.setAttribute('aria-expanded', 'true');
        card.toggleAttribute('open', true);
      }
    });
    // 五大結構：同樣吃搜尋，搜尋時按相關分數排序、展開前三張
    var fwList = frameworks.slice();
    if (q) {
      fwList = fwList.map(function (f) { return { c: f, s: searchScore(f, q) }; })
        .filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s || frameworks.indexOf(a.c) - frameworks.indexOf(b.c); })
        .map(function (x) { return x.c; });
    }
    fwBox.innerHTML = '';
    var fwShown = 0;
    fwList.forEach(function (f) {
      var card = renderFrameworkCard(f);
      fwBox.appendChild(card);
      fwShown++;
      if (q && fwShown <= 3) {
        var body = card.querySelector('.card-body');
        var head = card.querySelector('.card-head');
        body.hidden = false;
        head.setAttribute('aria-expanded', 'true');
        card.toggleAttribute('open', true);
      }
    });
    if (fwSection) fwSection.hidden = q ? fwShown === 0 : false;
    emptyBox.hidden = (shown + fwShown) !== 0;
  }

  searchBox.addEventListener('input', render);
  render();
})();
