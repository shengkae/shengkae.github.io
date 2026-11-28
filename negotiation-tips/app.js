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

  var rendered = {};
  function render() {
    var q = (searchBox.value || '').trim();
    cardsBox.innerHTML = '';
    var shown = 0;
    cases.forEach(function (c) {
      var chipOk = activeChip === '全部' || (c.short || c.title) === activeChip;
      var hay = [c.title, c.scenario].concat(c.principles || [], c.steps || [], c.mistakes || []).join(' ');
      var qOk = !q || hay.toLowerCase().indexOf(q.toLowerCase()) !== -1;
      if (!chipOk || !qOk) return;
      var card = renderCard(c);
      cardsBox.appendChild(card);
      rendered[c.id] = card;
      shown++;
      // 搜尋時直接展開，讓命中內容看得見
      if (q) {
        var body = card.querySelector('.card-body');
        var head = card.querySelector('.card-head');
        body.hidden = false;
        head.setAttribute('aria-expanded', 'true');
        card.toggleAttribute('open', true);
      }
    });
    emptyBox.hidden = shown !== 0;
  }

  searchBox.addEventListener('input', render);
  render();
})();
