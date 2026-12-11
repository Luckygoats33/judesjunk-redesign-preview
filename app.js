/* Jude's Junk design preview: wires nav links, shop filters and product pages to catalog.json (scraped from the live shop). */
(function () {
  var PER = 24;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var money = function (n) { return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var qs = function (o) { var p = new URLSearchParams(); Object.keys(o).forEach(function (k) { if (o[k] !== '' && o[k] != null) p.set(k, o[k]); }); var s = p.toString(); return 'shop.html' + (s ? '?' + s : ''); };
  var ERAS = [['Golden', 'Golden Age', '1938 to 1955'], ['Silver', 'Silver Age', '1956 to 1969'], ['Bronze', 'Bronze Age', '1970 to 1984'], ['Copper', 'Copper Age', '1985 to 1991'], ['Modern', 'Modern', '1992 to now']];
  var TYPES = ['First appearance', 'Signature series', 'Newsstand', 'Variant', 'Double cover', 'Foreign edition', 'Later print', 'Magazine', 'Indie'];
  var GRADES = ['9.8', '9.6', '9.4', '9.2 and under'];
  var GRADERS = ['CGC', 'CBCS', 'PSA'];

  /* ---- 1. Point every shop link at the right filter ---- */
  var LINKS = [ // checked in order; first match on the link's text wins
    ['Under $100', { max: 100 }], ['$100 to $500', { min: 100, max: 500 }], ['$500 to $1,000', { min: 500, max: 1000 }], ['Over $1,000', { min: 1000 }],
    ['Golden Age', { era: 'Golden' }], ['Silver Age', { era: 'Silver' }], ['Bronze Age', { era: 'Bronze' }], ['Copper Age', { era: 'Copper' }], ['Modern', { era: 'Modern' }],
    ['New arrivals', { sort: 'new' }], ['Sold archive', { sold: 'only' }],
    ['First appearances', { type: 'First appearance' }], ['Signature series', { type: 'Signature series' }], ['Newsstand', { type: 'Newsstand' }],
    ['Ratio variants', { type: 'Variant' }], ['Double covers', { type: 'Double cover' }], ['Foreign editions', { type: 'Foreign edition' }],
    ['McFarlane', { q: 'McFarlane' }], ['Venom and Carnage', { q: 'Venom|Carnage' }], ['Single highest graded', { q: 'highest graded' }],
    ['All Amazing Spider-Man', { series: 'Amazing Spider-Man' }]
  ];
  var EXACT = { 'Signed': { type: 'Signature series' }, 'CGC': { grader: 'CGC' }, 'CBCS': { grader: 'CBCS' }, 'PSA': { grader: 'PSA' } };
  function wireLinks(root) {
    (root || document).querySelectorAll('a[href="shop.html"]').forEach(function (a) {
      var t = a.textContent.trim();
      if (EXACT[t]) { a.href = qs(EXACT[t]); return; }
      for (var i = 0; i < LINKS.length; i++) if (t.indexOf(LINKS[i][0]) !== -1) { a.href = qs(LINKS[i][1]); return; }
    });
    document.querySelectorAll('form[role="search"]').forEach(function (f) {
      f.action = 'shop.html'; f.method = 'get';
      var i = f.querySelector('input'); i.name = 'q';
      var b = f.querySelector('button'); if (b) b.type = 'submit';
    });
  }

  /* ---- shared pieces ---- */
  var VERIFY = { CGC: 'https://www.cgccomics.com/certlookup/', CBCS: 'https://www.cbcscomics.com/', PSA: 'https://www.psacard.com/cert' };
  function verifyUrl(p) { var u = VERIFY[p.gr] || '#'; return p.c && p.gr === 'CGC' ? u + p.c + '/' : u; }
  function gradeChip(p) { return p.g ? '<a class="g' + (p.sg ? ' ss' : '') + '" href="' + verifyUrl(p) + '" target="_blank" rel="noopener" style="text-decoration: none" aria-label="' + esc(p.gr) + ' ' + esc(p.g) + ', verify at ' + esc(p.gr) + '"><b>' + esc(p.g) + '</b>' + esc(p.gr) + (p.sg ? ' SS' : '') + '</a>' : '<span class="t">Ungraded</span>'; }
  function short(p) { return p.s && p.i ? p.s + ' #' + p.i : p.n; }
  function card(p) {
    var note = p.k || (p.sg ? 'Signature series.' : '');
    return '<article class="card"><a class="ph" href="product.html?id=' + p.id + '"><img width="300" height="480" decoding="async" loading="lazy" src="' + esc(p.th) + '" alt="' + esc(short(p)) + ', ' + esc(p.gr) + ' ' + esc(p.g) + ' slab"></a><div class="cb">' +
      '<h3 class="d"><a href="product.html?id=' + p.id + '" style="text-decoration: none">' + esc(short(p)) + '</a></h3>' +
      '<div class="meta">' + gradeChip(p) + p.t.filter(function (x) { return x !== 'Signature series'; }).slice(0, 2).map(function (x) { return '<span class="t">' + esc(x) + '</span>'; }).join('') + '</div>' +
      '<p class="l">' + esc(note.length > 90 ? note.slice(0, 88) + '…' : note) + '</p>' +
      '<div class="buy"><span class="d pr">' + money(p.p) + '</span>' + (p.st ? '<button type="button" class="btn p l" data-add="' + p.id + '">Add to cart</button>' : '<span class="cap l">Sold</span>') + '</div></div></article>';
  }
  function byIssue(a, b) { return a.s.localeCompare(b.s) || (parseInt(a.i, 10) || 0) - (parseInt(b.i, 10) || 0) || a.n.localeCompare(b.n); }

  /* ---- 2. Shop page ---- */
  function shop(all) {
    var main = document.querySelector('main'); var P = new URLSearchParams(location.search);
    var get = function (k) { return P.get(k) || ''; }; var list = function (k) { return get(k) ? get(k).split(',') : []; };
    function isYellow(p) { return p.t.indexOf('Signature series') >= 0; }
    function filtered(lab) {
      if (lab === undefined) lab = get('label');
      var era = list('era'), type = list('type'), grader = list('grader'), grade = list('grade'), min = parseFloat(get('min')), max = parseFloat(get('max')), sold = get('sold'), series = get('series');
      var words = get('q').toLowerCase().split('|').map(function (w) { return w.trim().split(/\s+/).filter(Boolean); }).filter(function (w) { return w.length; });
      var r = all.filter(function (p) {
        if (get('trending') && all.TREND.indexOf(p.id) < 0) return false;
        if (sold === 'only' ? p.st : (sold !== 'all' && !p.st)) return false;
        if (lab === 'yellow' && !isYellow(p)) return false; if (lab === 'blue' && (isYellow(p) || !p.gr)) return false;
        if (era.length && era.indexOf(p.e) < 0) return false;
        if (grader.length && grader.indexOf(p.gr) < 0) return false;
        if (type.length && !type.every(function (t) { return p.t.indexOf(t) >= 0; })) return false;
        if (grade.length && !grade.some(function (g) { return g === '9.2 and under' ? (p.g && parseFloat(p.g) <= 9.2) : p.g === g; })) return false;
        if (!isNaN(min) && p.p < min) return false; if (!isNaN(max) && p.p >= max) return false;
        if (series && p.s !== series) return false;
        var im = parseInt(get('imin'), 10), ix = parseInt(get('imax'), 10), pi = parseInt(p.i, 10);
        if (!isNaN(im) && !(pi >= im)) return false; if (!isNaN(ix) && !(pi <= ix)) return false;
        if (words.length) { var n = (p.n + ' ' + p.k + ' ' + p.sku).toLowerCase(); if (!words.some(function (ws) { return ws.every(function (w) { return n.indexOf(w) >= 0; }); })) return false; }
        return true;
      });
      var s = get('sort');
      r.sort(s === 'new' ? function (a, b) { return b.id - a.id; } : s === 'low' ? function (a, b) { return a.p - b.p; } : s === 'high' ? function (a, b) { return b.p - a.p; } : s === 'grade' ? function (a, b) { return (parseFloat(b.g) || 0) - (parseFloat(a.g) || 0) || byIssue(a, b); } : byIssue);
      return r;
    }
    function heading() {
      var era = list('era'), type = list('type'), bits = [];
      if (get('trending')) return 'Trending this week';
      if (get('q')) return 'Search: ' + get('q').replace(/\|/g, ' or ');
      if (get('series')) return get('series');
      if (get('sold') === 'only') return 'Sold archive';
      if (get('label') && (get('min') || get('max') || get('sort') === 'new') && !era.length && !type.length && !list('grader').length) return get('label') === 'yellow' ? 'Yellow label' : 'Blue label';
      if (era.length === 1) bits.push(ERAS.filter(function (e) { return e[0] === era[0]; })[0][1]);
      if (type.length === 1) bits.push(type[0] === 'Signature series' ? 'Signed books' : type[0] === 'First appearance' ? 'First appearances' : type[0] + (/s$/.test(type[0]) ? '' : 's'));
      if (list('grader').length === 1) bits.push(get('grader') + ' graded');
      if (!bits.length && (get('min') || get('max'))) return get('min') && get('max') ? money(+get('min')).replace('.00', '') + ' to ' + money(+get('max')).replace('.00', '') : get('max') ? 'Under ' + money(+get('max')).replace('.00', '') : 'Over ' + money(+get('min')).replace('.00', '');
      if (!bits.length && get('sort') === 'new') return 'New arrivals';
      var lb = get('label') === 'yellow' ? 'Yellow label' : get('label') === 'blue' ? 'Blue label' : '';
      return (lb && bits.length ? lb + ': ' : lb) + bits.join(', ') || 'All books';
    }
    function caption() { var era = list('era'); if (era.length === 1) { var e = ERAS.filter(function (x) { return x[0] === era[0]; })[0]; return e[1] + ', ' + e[2]; } return ''; }
    function set(k, v) { if (v === '' || v == null) P.delete(k); else P.set(k, v); P.delete('page'); history.replaceState(null, '', 'shop.html' + (P.toString() ? '?' + P : '')); render(); }
    function toggle(k, v) { var l = list(k), i = l.indexOf(v); if (i >= 0) l.splice(i, 1); else l.push(v); set(k, l.join(',')); }
    function checks(title, key, opts, counts) {
      return '<fieldset><legend>' + title + '</legend>' + opts.map(function (o) { var v = Array.isArray(o) ? o[0] : o, label = Array.isArray(o) ? o[1] : o; return '<label class="ck l"><input type="checkbox" data-k="' + key + '" data-v="' + esc(v) + '"' + (list(key).indexOf(v) >= 0 ? ' checked' : '') + '>' + esc(label) + (counts ? ' <span style="color: var(--color-muted)">(' + (counts[v] || 0) + ')</span>' : '') + '</label>'; }).join('') + '</fieldset>';
    }
    var SERIES = all.map(function (p) { return p.s; }).filter(function (s, i, l) { return s && l.indexOf(s) === i; }).sort().map(function (s) { return '<option value="' + esc(s) + '">'; }).join('');
    function results(items) {
      var v = get('view');
      if (v === 'covers') return '<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 16px">' + items.map(function (p) { return '<a class="panel" href="product.html?id=' + p.id + '" title="' + esc(short(p)) + ', ' + esc(p.gr) + ' ' + esc(p.g) + ', ' + money(p.p) + '" style="display: block"><img width="300" height="480" decoding="async" loading="lazy" src="' + esc(p.th) + '" alt="' + esc(short(p)) + ', ' + esc(p.gr) + ' ' + esc(p.g) + ', ' + money(p.p) + '" style="display: block; width: 100%; aspect-ratio: 5 / 8; object-fit: cover"></a>'; }).join('') + '</div>';
      if (v === 'list') return '<div style="overflow-x: auto"><table class="l jj-table" style="width: 100%; border-collapse: collapse; min-width: 640px"><thead><tr style="text-align: left; border-bottom: 3px solid var(--color-ink)"><th style="padding: 8px"></th><th style="padding: 8px">Title</th><th style="padding: 8px">Grade</th><th style="padding: 8px">Era</th><th style="padding: 8px">Type</th><th style="padding: 8px; text-align: right">Price</th></tr></thead><tbody>' + items.map(function (p) { return '<tr style="border-bottom: 1px solid var(--color-rule)"><td style="padding: 8px; width: 48px"><img width="300" height="480" decoding="async" loading="lazy" src="' + esc(p.th) + '" alt="" style="display: block; width: 40px; aspect-ratio: 5 / 8; object-fit: cover"></td><td style="padding: 8px"><a href="product.html?id=' + p.id + '"><strong>' + esc(short(p)) + '</strong></a><span class="jj-mobmeta">' + esc([p.e].concat(p.t).filter(Boolean).join(' · ')) + '</span>' + (p.k ? '<span class="jj-keyline"><br><span style="color: var(--color-muted)">' + esc(p.k.length > 80 ? p.k.slice(0, 78) + '…' : p.k) + '</span></span>' : '') + '</td><td style="padding: 8px; white-space: nowrap">' + gradeChip(p) + '</td><td style="padding: 8px">' + esc(p.e) + '</td><td style="padding: 8px">' + esc(p.t.join(', ')) + '</td><td style="padding: 8px; text-align: right; white-space: nowrap"><strong>' + money(p.p) + '</strong>' + (p.st ? '' : '<br>Sold') + '</td></tr>'; }).join('') + '</tbody></table></div>';
      return '<div class="grid">' + items.map(card).join('') + '</div>';
    }
    var mobile = window.matchMedia('(max-width: 700px)'), filtOpen = !mobile.matches;
    main.addEventListener('toggle', function (e) { if (e.target.classList && e.target.classList.contains('jj-filt')) { filtOpen = e.target.open; var s = e.target.querySelector('summary span:last-child'); if (s) s.textContent = filtOpen ? 'Hide' : 'Show'; } }, true);
    function eager() { [].slice.call(main.querySelectorAll('.card img, .jj-table img')).slice(0, 2).forEach(function (i) { i.removeAttribute('loading'); i.setAttribute('fetchpriority', 'high'); }); }
    function render() { render1(); eager(); }
    function render1() {
      var r = filtered(), page = Math.max(1, parseInt(get('page'), 10) || 1), pages = Math.max(1, Math.ceil(r.length / PER)); if (page > pages) page = pages;
      var base = all.filter(function (p) { return get('sold') === 'only' ? !p.st : get('sold') === 'all' ? true : p.st; });
      var cnt = function (f) { var c = {}; base.forEach(function (p) { [].concat(f(p)).forEach(function (v) { c[v] = (c[v] || 0) + 1; }); }); return c; };
      var chips = [];
      [['era', 'Era'], ['type', 'Type'], ['grader', 'Grader'], ['grade', 'Grade']].forEach(function (k) { list(k[0]).forEach(function (v) { chips.push([k[0], v, v]); }); });
      if (get('min') || get('max')) chips.push(['price', '', (get('min') ? '$' + get('min') : '$0') + ' to ' + (get('max') ? '$' + get('max') : 'any')]);
      if (get('q')) chips.push(['q', '', '“' + get('q').replace(/\|/g, ' or ') + '”']); if (get('series')) chips.push(['series', '', get('series')]);
      if (get('imin') || get('imax')) chips.push(['issue', '', 'Issue ' + (get('imin') || '1') + ' to ' + (get('imax') || 'latest')]);
      var cap = caption();
      main.innerHTML =
        '<nav class="l" aria-label="Breadcrumb" style="color: var(--color-muted); margin-bottom: 16px"><a href="index.html">Home</a> / <a href="shop.html">Shop</a> / ' + esc(heading()) + '</nav>' +
        '<div class="jj-split l" role="group" aria-label="Signed or unsigned">' + [['', 'All books', ''], ['blue', 'Blue label', 'Unsigned'], ['yellow', 'Yellow label', 'Signed']].map(function (x) { var on = get('label') === x[0]; return '<button type="button" data-label="' + x[0] + '" aria-pressed="' + on + '"><strong>' + (x[0] ? '<span class="jj-sw' + (x[0] === 'yellow' ? ' y' : '') + '" aria-hidden="true"></span>' : '') + x[1] + '</strong><span class="n">' + (x[2] ? x[2] + ', ' : '') + filtered(x[0]).length + '</span></button>'; }).join('') + '</div>' +
        '<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 28px">' +
        '<div style="display: flex; flex-direction: column; gap: 10px; align-items: flex-start">' + (cap ? '<span class="cap l">' + esc(cap) + '</span>' : '') + '<h1 class="d" style="font-size: clamp(40px, 5vw, 72px)">' + esc(heading()) + '</h1><p class="l" style="color: var(--color-muted)">' + r.length + (r.length === 1 ? ' book' : ' books') + '</p></div>' +
        '<div class="jj-tools" style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px"><span class="l">View</span>' + [['grid', 'Thumbnails'], ['list', 'List'], ['covers', 'Covers only']].map(function (v) { var on = (get('view') || 'grid') === v[0]; return '<button type="button" class="btn l" data-view="' + v[0] + '" aria-pressed="' + on + '"' + (on ? ' style="background: var(--color-ink); color: var(--color-on-dark)"' : '') + '>' + v[1] + '</button>'; }).join('') + '<label class="l" for="sort" style="margin-left: 12px">Sort by</label><select id="sort" class="field l">' + [['', 'Title and issue'], ['new', 'Newest listed'], ['grade', 'Grade, high to low'], ['low', 'Price, low to high'], ['high', 'Price, high to low']].map(function (o) { return '<option value="' + o[0] + '"' + (get('sort') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div></div>' +
        '<div style="display: flex; flex-wrap: wrap; gap: 32px 40px; align-items: flex-start"><aside class="jj-side" aria-label="Filters" style="flex: 1 1 220px; max-width: 280px; min-width: 0"><details class="jj-filt"' + (filtOpen ? ' open' : '') + '><summary class="btn l"><span>Search and filters' + (chips.length ? ' (' + chips.length + ' on)' : '') + '</span><span aria-hidden="true">' + (filtOpen ? 'Hide' : 'Show') + '</span></summary>' +
        checks('Era', 'era', ERAS.map(function (e) { return [e[0], e[1]]; }), cnt(function (p) { return p.e; })) +
        checks('Grade', 'grade', GRADES, null) + checks('Grader', 'grader', GRADERS, cnt(function (p) { return p.gr; })) + checks('Type', 'type', TYPES, cnt(function (p) { return p.t; })) +
        '<fieldset><legend>Title and issue</legend><div style="display: flex; flex-direction: column; gap: 8px"><input id="fq" class="field l" aria-label="Keyword" placeholder="Keyword, character or SKU" value="' + esc(get('q')) + '" style="width: 100%"><input id="fser" list="serlist" class="field l" aria-label="Series" placeholder="Series title" value="' + esc(get('series')) + '" style="width: 100%"><datalist id="serlist">' + SERIES + '</datalist><div style="display: flex; gap: 8px; align-items: center"><input id="imin" inputmode="numeric" class="field l" aria-label="From issue number" placeholder="Issue from" value="' + esc(get('imin')) + '" style="width: 100%"><span class="l">to</span><input id="imax" inputmode="numeric" class="field l" aria-label="To issue number" placeholder="to" value="' + esc(get('imax')) + '" style="width: 100%"></div></div></fieldset>' +
        '<fieldset><legend>Price</legend><div style="display: flex; gap: 8px; align-items: center"><input id="pmin" inputmode="numeric" class="field l" aria-label="Lowest price" placeholder="$ min" value="' + esc(get('min')) + '" style="width: 100%"><span class="l">to</span><input id="pmax" inputmode="numeric" class="field l" aria-label="Highest price" placeholder="$ max" value="' + esc(get('max')) + '" style="width: 100%"></div></fieldset>' +
        '<fieldset><legend>Availability</legend><label class="ck l"><input type="checkbox" id="sold"' + (get('sold') ? ' checked' : '') + '>Show sold books</label></fieldset></details></aside>' +
        '<div style="flex: 999 1 560px; min-width: 0">' +
        (chips.length ? '<div class="l" style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 20px"><span style="color: var(--color-muted)">Filtered by</span>' + chips.map(function (c) { return '<button type="button" class="t" data-rk="' + c[0] + '" data-rv="' + esc(c[1]) + '" style="cursor: pointer; background: var(--color-yellow); min-height: 32px">' + esc(c[2]) + ', remove</button>'; }).join('') + '<a href="shop.html" style="padding: 8px 0">Clear all</a></div>' : '') +
        '<h2 class="jj-sr">Results</h2>' + (r.length ? results(r.slice((page - 1) * PER, page * PER)) : '<div class="panel" style="padding: 32px"><h2 class="d" style="font-size: 32px; margin-bottom: 8px">No books match those filters</h2><p class="l">Remove a filter, or <a href="shop.html">see all books</a>.</p></div>') +
        (pages > 1 ? '<nav class="l" aria-label="Pages" style="display: flex; flex-wrap: wrap; gap: 10px; margin-top: 40px; align-items: center">' + (page > 1 ? '<button type="button" class="btn l" data-pg="' + (page - 1) + '">Previous</button>' : '') + '<span>Page ' + page + ' of ' + pages + '</span>' + (page < pages ? '<button type="button" class="btn l" data-pg="' + (page + 1) + '">Next page</button>' : '') + '</nav>' : '') +
        '</div></div>';
      document.title = heading() + ' | Jude’s Junk (design preview)';
    }
    main.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.k) toggle(t.dataset.k, t.dataset.v); else if (t.id === 'sort') set('sort', t.value); else if (t.id === 'sold') set('sold', t.checked ? 'all' : '');
      else if (t.id === 'fser') set('series', t.value.trim()); else if (t.id === 'fq') set('q', t.value.trim()); else if (t.id === 'imin') set('imin', t.value.replace(/\D/g, '')); else if (t.id === 'imax') set('imax', t.value.replace(/\D/g, ''));
      else if (t.id === 'pmin') set('min', t.value.replace(/[^0-9.]/g, '')); else if (t.id === 'pmax') set('max', t.value.replace(/[^0-9.]/g, ''));
    });
    main.addEventListener('click', function (e) {
      var lb = e.target.closest('[data-label]'); if (lb) { set('label', lb.getAttribute('data-label')); return; }
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.view) { set('view', b.dataset.view === 'grid' ? '' : b.dataset.view); return; }
      if (b.dataset.rk === 'issue') { P.delete('imin'); set('imax', ''); return; }
      if (b.dataset.pg) { P.set('page', b.dataset.pg); history.replaceState(null, '', 'shop.html?' + P); render(); scrollTo(0, 0); }
      else if (b.dataset.rk === 'price') { P.delete('min'); set('max', ''); } else if (b.dataset.rk) { if (b.dataset.rv) toggle(b.dataset.rk, b.dataset.rv); else set(b.dataset.rk, ''); }
    });
    render();
  }

  /* ---- 3. Product page ---- */
  function product(all) {
    var id = parseInt(new URLSearchParams(location.search).get('id'), 10); if (!id) return; // no id: keep the designed sample
    var p = all.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var era = ERAS.filter(function (e) { return e[0] === p.e; })[0];
    var row = function (a, b, last) { return '<div class="row"' + (last ? ' style="border-bottom: 1px solid var(--color-rule)"' : '') + '><span style="color: var(--color-muted)">' + a + '</span><span>' + b + '</span></div>'; };
    document.querySelector('main').innerHTML =
      '<nav class="l" aria-label="Breadcrumb" style="color: var(--color-muted); margin-bottom: 24px"><a href="index.html">Home</a> / ' + (era ? '<a href="' + qs({ era: era[0] }) + '">' + era[1] + '</a> / ' : '') + (p.s ? '<a href="' + qs({ series: p.s }) + '">' + esc(p.s) + '</a> / ' : '') + (p.i ? '#' + esc(p.i) : '') + '</nav>' +
      '<div style="display: flex; flex-wrap: wrap; gap: 48px 64px; align-items: flex-start">' +
      '<div style="flex: 1 1 400px; min-width: 0"><div class="panel"><img width="800" height="1280" fetchpriority="high" src="' + esc(p.im) + '" alt="' + esc(short(p)) + ' slab, front" style="display: block; width: 100%; aspect-ratio: 5 / 8; object-fit: cover"></div></div>' +
      '<div style="flex: 1 1 460px; min-width: 0; display: flex; flex-direction: column; gap: 20px; align-items: stretch">' +
      '<div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center">' + p.t.map(function (t) { return '<a class="cap l" style="text-decoration: none" href="' + qs({ type: t }) + '">' + esc(t) + '</a>'; }).join('') + '</div>' +
      '<h1 class="d" style="font-size: clamp(42px, 5vw, 72px); line-height: 0.94">' + esc(short(p)) + '</h1>' +
      (p.k ? '<p style="margin: 0; font-size: 23px; line-height: 1.3; color: var(--color-ink)">' + esc(p.k) + '</p>' : '') +
      (p.g ? '<div style="display: flex; border: 3px solid var(--color-ink); background: var(--color-' + (p.sg ? 'yellow' : 'blue') + '); color: var(--color-' + (p.sg ? 'ink' : 'on-dark') + ')"><div class="d jj-gradenum" style="background: var(--color-on-dark); font-size: 54px; padding: 10px 16px; border-right: 3px solid var(--color-ink)">' + esc(p.g) + '</div><div class="l" style="padding: 10px 16px; display: flex; flex-direction: column; justify-content: center; gap: 2px"><strong style="font-size: 18px">' + esc(p.gr) + (p.sg ? ' signature series' : ' universal grade') + '</strong><span>' + (p.sg ? p.sg + (p.sg > 1 ? ' signatures. ' : ' signature. ') : '') + (p.pq ? esc(p.pq) + ' pages. ' : '') + '<a href="' + verifyUrl(p) + '" target="_blank" rel="noopener" style="color: inherit">' + (p.c ? 'Cert ' + esc(p.c) + ', verify at ' : 'Verify at ') + esc(p.gr) + '</a></span></div></div>' : '') +
      '<div class="l">' + (era ? row('Era', '<a href="' + qs({ era: era[0] }) + '">' + era[1] + ', ' + era[2] + '</a>') : '') + (p.s ? row('Series', '<a href="' + qs({ series: p.s }) + '">' + esc(p.s) + '</a>') : '') + row('SKU', esc(p.sku), 1) + '</div>' +
      '<div class="panel" style="padding: 22px; display: flex; flex-direction: column; gap: 14px"><div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px"><span class="d" style="font-size: 54px">' + money(p.p) + '</span><span class="l">' + (p.st ? '1 in stock, one of one' : 'Sold') + '</span></div>' +
      (p.st ? '<p class="l">' + money(Math.round(p.p * 90) / 100) + ' if you pay cash at local pickup. Ships free in the US.</p><button type="button" class="btn p l" data-add="' + p.id + '" style="min-height: 56px; font-size: 17px">Add to cart</button><button type="button" class="btn l" data-buy="' + p.id + '" style="min-height: 56px; font-size: 17px">Pay with PayPal</button>' : '<a class="btn l" href="' + qs({ series: p.s }) + '">See similar books in stock</a>') + '</div></div></div>';
    var secs = document.querySelectorAll('main ~ section');
    if (secs[0]) { var ul = secs[0].querySelector('ul'); if (p.b.length && ul) ul.innerHTML = p.b.map(function (b, i) { return '<li style="padding: 14px 0; border-top: 1px solid var(--color-muted)' + (i === p.b.length - 1 ? '; border-bottom: 1px solid var(--color-muted)' : '') + '">' + esc(b) + '</li>'; }).join(''); else secs[0].remove(); }
    if (secs[1]) {
      var rel = all.filter(function (x) { return x.id !== p.id && x.st && x.s === p.s; }).sort(function (a, b) { return Math.abs((parseInt(a.i) || 0) - (parseInt(p.i) || 0)) - Math.abs((parseInt(b.i) || 0) - (parseInt(p.i) || 0)); });
      var title = 'More ' + (p.s || 'books');
      if (rel.length < 4) { rel = rel.concat(all.filter(function (x) { return x.id !== p.id && x.st && x.e === p.e && x.s !== p.s; }).sort(function (a, b) { return Math.abs(a.p - p.p) - Math.abs(b.p - p.p); })); if (!all.some(function (x) { return x.id !== p.id && x.st && x.s === p.s; })) title = 'More from the ' + (era ? era[1] : 'shop'); }
      var bundle = secs[1].querySelector('.panel'); if (bundle) bundle.remove();
      secs[1].querySelector('h2').textContent = title;
      var all2 = secs[1].querySelector('.sec a'); if (all2) { all2.textContent = p.s ? 'All ' + p.s : 'All books'; all2.href = qs(p.s ? { series: p.s } : {}); }
      secs[1].querySelector('.grid').innerHTML = rel.slice(0, 4).map(card).join('');
    }
    document.title = short(p) + ' | Jude’s Junk (design preview)';
  }

  /* ---- 4. Homepage ---- */
  function home(all) {
    var ts = document.getElementById('trending'); if (ts) { var tp = all.TREND.map(function (id) { return all.filter(function (p) { return p.id === id; })[0]; }); var seen = {}, lead = [], rest = []; tp.forEach(function (p) { var k = p.s + '#' + p.i; if (seen[k]) rest.push(p); else { seen[k] = 1; lead.push(p); } }); tp = lead.concat(rest); if (!tp.length) ts.remove(); else { ts.querySelector('.grid').innerHTML = tp.slice(0, 4).map(card).join(''); var tl = ts.querySelector('.sec a'); if (tl) tl.textContent = 'See all ' + tp.length + ' on this week’s hot lists'; } }
    var CATS = [['Golden Age', { era: 'Golden' }], ['Signed books', { type: 'Signature series' }], ['Silver Age', { era: 'Silver' }], ['First appearances', { type: 'First appearance' }], ['Bronze Age', { era: 'Bronze' }], ['Newsstand', { type: 'Newsstand' }], ['Copper Age', { era: 'Copper' }], ['Variants', { type: 'Variant' }], ['Modern', { era: 'Modern' }], ['Under $100', { max: 100 }], ['Grails over $1,000', { min: 1000 }], ['Foreign editions', { type: 'Foreign edition' }]];
    var used = {}, stock = all.filter(function (p) { return p.st && p.th; }).sort(function (a, b) { return b.p - a.p; });
    var tiles = CATS.map(function (c) {
      var f = c[1], list = stock.filter(function (p) { return !used[p.id] && (!f.era || p.e === f.era) && (!f.type || p.t.indexOf(f.type) >= 0) && (!f.max || p.p < f.max) && (!f.min || p.p >= f.min); });
      var p = list[0]; if (!p) return ''; used[p.id] = 1;
      var n = all.filter(function (q) { return q.st && (!f.era || q.e === f.era) && (!f.type || q.t.indexOf(f.type) >= 0) && (!f.max || q.p < f.max) && (!f.min || q.p >= f.min); }).length;
      return '<a class="jj-tile" href="' + qs(f) + '"><span class="panel" style="display: block"><img width="300" height="480" decoding="async" loading="lazy" src="' + esc(p.th) + '" alt="' + esc(short(p)) + '"></span><span class="cap l">' + c[0] + '</span><span class="l" style="color: var(--color-muted)">' + n + ' books</span></a>';
    }).join('');
    var hd = document.querySelector('header');
    var slot = document.getElementById('jj-rail-slot'); if (tiles && (slot || hd)) (slot || hd).insertAdjacentHTML(slot ? 'afterbegin' : 'afterend', '<style>.jj-rail{overflow:hidden;border-bottom:3px solid var(--color-ink);padding:24px 0 20px}.jj-track{display:flex;gap:28px;width:max-content;animation:jjrail 70s linear infinite}.jj-rail:hover .jj-track,.jj-rail:focus-within .jj-track{animation-play-state:paused}.jj-tile{display:flex;flex-direction:column;gap:8px;align-items:flex-start;width:150px;flex:none;text-decoration:none}.jj-tile img{display:block;width:100%;aspect-ratio:5/8;object-fit:cover}@keyframes jjrail{from{transform:translateX(-50%)}to{transform:translateX(0)}}@media (prefers-reduced-motion:reduce){.jj-rail{overflow-x:auto}.jj-track{animation:none}}</style><section class="jj-rail" aria-label="Browse by category"><div class="jj-track">' + tiles + '<span aria-hidden="true" style="display: contents">' + tiles.replace(/<a /g, '<a tabindex="-1" ') + '</span></div></section>');
    var g = document.querySelector('#arrivals .grid'); if (g) g.innerHTML = all.filter(function (p) { return p.st; }).sort(function (a, b) { return b.id - a.id; }).slice(0, 4).map(card).join('');
    document.querySelectorAll('a[href="product.html"]').forEach(function (a) { a.href = 'product.html?id=2165'; });
  }

  (function () { var f = document.querySelector('footer .wrap') || document.querySelector('footer'); if (!f) return; var r = document.documentElement, b = document.createElement('button'); b.type = 'button'; b.className = 'btn l jj-theme';
    function dark() { var t = r.getAttribute('data-theme'); return t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
    function label() { b.textContent = dark() ? 'Switch to light mode' : 'Switch to dark mode'; }
    b.addEventListener('click', function () { var t = dark() ? 'light' : 'dark'; r.setAttribute('data-theme', t); try { localStorage.setItem('jj-theme', t); } catch (e) {} label(); });
    label(); var d = document.createElement('div'); d.style.gridColumn = '1 / -1'; d.appendChild(b); f.appendChild(d); })();
  (function () { var id = new URLSearchParams(location.search).get('id'); if (!id || !/product\.html/.test(location.pathname)) return; fetch('catalog.json?v=mxk1cat902').then(function (r) { return r.json(); }).then(function (all) { var p = (all.items || all).filter(function (x) { return String(x.id) === id; })[0]; if (!p) return; var s = document.createElement('script'); s.type = 'application/ld+json'; s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: p.n, sku: p.sku, image: p.im, description: p.k || p.n, offers: { '@type': 'Offer', price: p.p, priceCurrency: 'USD', availability: 'https://schema.org/' + (p.st === 'sold' ? 'SoldOut' : 'InStock'), itemCondition: 'https://schema.org/UsedCondition' } }); document.head.appendChild(s); }).catch(function () {}); })();

  /* ---- 5. Cart, checkout and order confirmation (same flow as the Pacific Coast Chems store) ----
     The cart is a list of book ids in localStorage. Checkout posts to the create-order edge function,
     which prices the order from the database. Config comes from admin/config.js (public values only). */
  var CFG = window.JJ_CONFIG || {};
  var API = CFG.SUPABASE_URL ? CFG.SUPABASE_URL + '/functions/v1' : '';
  var CART_KEY = 'jj-cart', LAST_KEY = 'jj-last-order';
  var cents = function (n) { return Math.round(n * 100) / 100; };
  function cartIds() { try { var a = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'number' && x > 0; }) : []; } catch (e) { return []; } }
  function cartSave(a) { try { localStorage.setItem(CART_KEY, JSON.stringify(a)); } catch (e) {} cartUI(); }
  function cartAdd(id) { var a = cartIds(); if (a.indexOf(id) < 0) a.push(id); cartSave(a); }
  function cartRemove(id) { cartSave(cartIds().filter(function (x) { return x !== id; })); }
  function cartUI() {
    var a = cartIds();
    document.querySelectorAll('header a').forEach(function (l) { if (/^Cart \(\d+\)$/.test(l.textContent.trim())) { l.textContent = 'Cart (' + a.length + ')'; l.href = 'cart.html'; } });
    document.querySelectorAll('button[data-add]').forEach(function (b) { var inCart = a.indexOf(+b.dataset.add) >= 0; b.textContent = inCart ? 'In cart, view cart' : 'Add to cart'; b.classList.toggle('p', !inCart); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-add],button[data-buy]') : null; if (!b) return;
    if (b.dataset.buy) { cartAdd(+b.dataset.buy); location.href = 'checkout.html?pay=paypal'; return; }
    var id = +b.dataset.add; if (!id) return;
    if (cartIds().indexOf(id) >= 0) { location.href = 'cart.html'; return; }
    cartAdd(id);
  });
  window.addEventListener('storage', function (e) { if (e.key === CART_KEY) cartUI(); });

  function cartBooks(all) {
    var ids = cartIds(), found = ids.map(function (id) { return all.filter(function (p) { return p.id === id; })[0]; }).filter(Boolean);
    if (found.length !== ids.length) cartSave(found.map(function (p) { return p.id; })); // drop ids the catalog no longer has
    return found;
  }
  function line(p, rm) {
    return '<div class="jj-line"><a href="product.html?id=' + p.id + '"><img width="64" height="102" loading="lazy" decoding="async" src="' + esc(p.th) + '" alt=""></a>' +
      '<div style="min-width: 0; display: flex; flex-direction: column; gap: 6px; align-items: flex-start"><a class="l" href="product.html?id=' + p.id + '" style="font-size: 17px; font-weight: 700; color: var(--color-ink)">' + esc(short(p)) + '</a>' +
      '<div class="meta" style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center">' + gradeChip(p) + '<span class="l" style="color: var(--color-muted)">SKU ' + esc(p.sku) + '</span></div>' +
      (p.st ? '' : '<span class="cap l">Sold, not in your total</span>') +
      (rm ? '<button type="button" class="l" data-rm="' + p.id + '" style="background: none; border: 0; padding: 8px 0; min-height: 44px; text-decoration: underline; cursor: pointer; color: inherit" aria-label="Remove ' + esc(short(p)) + ' from cart">Remove</button>' : '') + '</div>' +
      '<strong class="d" style="font-size: 22px; white-space: nowrap' + (p.st ? '' : '; text-decoration: line-through; color: var(--color-muted)') + '">' + money(p.p) + '</strong></div>';
  }
  var crumb = function (t) { return '<nav class="l" aria-label="Breadcrumb" style="color: var(--color-muted); margin-bottom: 16px"><a href="index.html">Home</a> / ' + t + '</nav>'; };
  var testNote = '<p class="jj-msg l" data-testnote hidden>Test mode. This order is saved as a test: nothing is charged, shipped or held for you.</p>';

  function cartPage(all) {
    var main = document.querySelector('main');
    function render() {
      var items = cartBooks(all), ok = items.filter(function (p) { return p.st; }), sub = cents(ok.reduce(function (s, p) { return s + p.p; }, 0));
      document.title = 'Your cart (' + items.length + ') | Jude’s Junk (design preview)';
      if (!items.length) {
        main.innerHTML = crumb('Cart') + '<div style="display: flex; flex-direction: column; gap: 20px; align-items: flex-start; padding: 24px 0 48px"><h1 class="d" style="font-size: clamp(44px, 5vw, 72px)">Your cart is empty</h1><p style="margin: 0">Every slab is one of one. Add a book and it shows up here.</p><a class="btn p l" href="shop.html">Browse all books</a></div>';
        return;
      }
      main.innerHTML = crumb('Cart') + '<h1 class="d" style="font-size: clamp(44px, 5vw, 72px); margin-bottom: 28px">Your cart</h1>' +
        '<div style="display: flex; flex-wrap: wrap; gap: 32px 48px; align-items: flex-start">' +
        '<div style="flex: 1 1 460px; min-width: 0; border-bottom: 1px solid var(--color-rule)">' + items.map(function (p) { return line(p, 1); }).join('') + '</div>' +
        '<aside class="panel" aria-label="Order summary" style="flex: 1 1 300px; max-width: 420px; min-width: 0; padding: 22px; display: flex; flex-direction: column; gap: 4px">' +
        '<h2 class="d" style="font-size: 30px; margin-bottom: 8px">Summary</h2>' +
        '<div class="row l"><span>' + ok.length + (ok.length === 1 ? ' book' : ' books') + '</span><span>' + money(sub) + '</span></div>' +
        '<div class="row l"><span>Shipping, US</span><span>Free, double boxed and insured</span></div>' +
        '<div class="row l" style="border-bottom: 1px solid var(--color-rule)"><strong>Total</strong><strong class="d" style="font-size: 30px">' + money(sub) + '</strong></div>' +
        '<p class="l" style="margin: 10px 0">Pay cash at local pickup and the total is ' + money(cents(sub * 0.9)) + '.</p>' +
        (ok.length ? '<a class="btn p l" href="checkout.html" style="min-height: 56px; font-size: 17px">Checkout</a>' : '<p class="jj-msg l">Everything in your cart has sold. Remove it to carry on.</p>') +
        '<a class="btn l" href="shop.html">Keep shopping</a></aside></div>';
    }
    main.addEventListener('click', function (e) { var b = e.target.closest('button[data-rm]'); if (b) { cartRemove(+b.dataset.rm); render(); } });
    render();
  }

  var STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
  function checkoutPage(all) {
    var main = document.querySelector('main'), pct = 10, busy = false;
    var startPay = new URLSearchParams(location.search).get('pay') === 'cash' ? 'cash-at-pickup' : 'paypal';
    var items = cartBooks(all).filter(function (p) { return p.st; });
    document.title = 'Checkout | Jude’s Junk (design preview)';
    if (!items.length) { location.replace('cart.html'); return; }
    var f = function (id, label, attrs, opt) { return '<label class="f l" for="' + id + '"><span>' + label + (opt ? ' <span style="color: var(--color-muted)">(optional)</span>' : '') + '</span><input class="field" id="' + id + '" name="' + id + '" ' + attrs + (opt ? '' : ' required') + '></label>'; };
    main.innerHTML = crumb('<a href="cart.html">Cart</a> / Checkout') + '<h1 class="d" style="font-size: clamp(44px, 5vw, 72px); margin-bottom: 28px">Checkout</h1>' +
      '<div style="display: flex; flex-wrap: wrap; gap: 32px 48px; align-items: flex-start">' +
      '<form id="co" class="jj-form" novalidate style="flex: 1 1 460px; min-width: 0">' + testNote +
      '<fieldset><legend>Your details</legend><div class="jj-form">' +
      f('name', 'Full name', 'type="text" autocomplete="name" maxlength="120"') +
      '<div class="jj-two">' + f('email', 'Email', 'type="email" autocomplete="email" maxlength="200" inputmode="email"') + f('phone', 'Phone', 'type="tel" autocomplete="tel" maxlength="40"', 1) + '</div>' +
      '</div></fieldset>' +
      '<fieldset><legend>How you pay</legend>' +
      '<label class="ck l"><input type="radio" name="payment" value="paypal"' + (startPay === 'paypal' ? ' checked' : '') + '><span>PayPal, shipped free in the US</span></label>' +
      '<label class="ck l"><input type="radio" name="payment" value="cash-at-pickup"' + (startPay !== 'paypal' ? ' checked' : '') + '><span>Cash at local pickup, <span data-pct>10</span>% off</span></label>' +
      '<p class="l" data-paynote style="color: var(--color-muted); margin-top: 6px"></p></fieldset>' +
      '<fieldset id="ship"><legend>Ship to</legend><div class="jj-form">' +
      f('address1', 'Street address', 'type="text" autocomplete="address-line1" maxlength="200"') +
      f('address2', 'Apartment, suite', 'type="text" autocomplete="address-line2" maxlength="200"', 1) +
      '<div class="jj-two">' + f('city', 'City', 'type="text" autocomplete="address-level2" maxlength="100"') +
      '<label class="f l" for="state"><span>State</span><select class="field" id="state" name="state" autocomplete="address-level1" required><option value="">Choose</option>' + STATES.map(function (s) { return '<option>' + s + '</option>'; }).join('') + '</select></label>' +
      f('zip', 'ZIP code', 'type="text" autocomplete="postal-code" maxlength="10" inputmode="numeric"') + '</div>' +
      '<p class="l" style="color: var(--color-muted)">US addresses only for now.</p></div></fieldset>' +
      '<fieldset><legend>Anything else</legend><label class="f l" for="notes"><span>Order notes <span style="color: var(--color-muted)">(optional)</span></span><textarea class="field" id="notes" name="notes" maxlength="1000" rows="3"></textarea></label></fieldset>' +
      '<div class="jj-hp" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<p class="jj-msg err l" id="coMsg" role="alert" hidden></p>' +
      '<button type="submit" class="btn p l" id="coBtn" style="min-height: 56px; font-size: 17px">Place order</button>' +
      '</form>' +
      '<aside class="panel" aria-label="Order summary" id="coSum" style="flex: 1 1 300px; max-width: 440px; min-width: 0; padding: 22px"></aside></div>';
    var form = document.getElementById('co'), msg = document.getElementById('coMsg'), btn = document.getElementById('coBtn'), ship = document.getElementById('ship');
    function pay() { var r = form.querySelector('input[name="payment"]:checked'); return r ? r.value : 'paypal'; }
    function totals() { var sub = cents(items.reduce(function (s, p) { return s + p.p; }, 0)), disc = pay() === 'cash-at-pickup' ? cents(sub * pct / 100) : 0; return { sub: sub, disc: disc, total: cents(sub - disc) }; }
    function sync() {
      var cash = pay() === 'cash-at-pickup', t = totals();
      ship.hidden = cash; ship.querySelectorAll('input,select').forEach(function (el) { el.disabled = cash; });
      form.querySelector('[data-pct]').textContent = pct;
      form.querySelector('[data-paynote]').textContent = cash ? 'Pick up in person and pay cash. Jude will email you to set a time and place.' : 'After you place the order you get the PayPal details to pay ' + money(t.total) + '. Your books ship once payment arrives.';
      btn.textContent = busy ? 'Placing your order' : 'Place order, ' + money(t.total);
      document.getElementById('coSum').innerHTML = '<h2 class="d" style="font-size: 30px; margin-bottom: 8px">Your order</h2>' + items.map(function (p) { return line(p, 0); }).join('') +
        '<div class="row l"><span>Subtotal</span><span>' + money(t.sub) + '</span></div>' +
        (t.disc ? '<div class="row l"><span>Cash discount, ' + pct + '%</span><span>-' + money(t.disc) + '</span></div>' : '') +
        '<div class="row l"><span>' + (cash ? 'Local pickup' : 'Shipping, US') + '</span><span>Free</span></div>' +
        '<div class="row l" style="border-bottom: 1px solid var(--color-rule)"><strong>Total</strong><strong class="d" style="font-size: 30px">' + money(t.total) + '</strong></div>' +
        '<p class="l" style="margin: 12px 0 0"><a href="cart.html">Edit cart</a></p>';
    }
    function fail(t) { msg.textContent = t; msg.hidden = false; msg.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    form.addEventListener('change', function (e) { if (e.target.name === 'payment') sync(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault(); if (busy) return; msg.hidden = true;
      var v = function (n) { var el = form.elements[n]; return el && !el.disabled ? el.value.trim() : ''; };
      var bad = Array.prototype.filter.call(form.querySelectorAll('[required]'), function (el) { return !el.disabled && !el.value.trim(); })[0];
      if (bad) { fail('Please fill in: ' + bad.closest('label').querySelector('span').textContent.trim() + '.'); bad.focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v('email'))) { fail('That email address does not look right.'); form.elements.email.focus(); return; }
      if (pay() === 'paypal' && !/^\d{5}(-\d{4})?$/.test(v('zip'))) { fail('Please enter a 5 digit ZIP code.'); form.elements.zip.focus(); return; }
      if (!API) { fail('Checkout is not connected yet.'); return; }
      busy = true; btn.disabled = true; sync();
      var payload = { customer: { name: v('name'), email: v('email'), phone: v('phone') }, shipping: { address1: v('address1'), address2: v('address2'), city: v('city'), state: v('state'), zip: v('zip') },
        payment: pay(), notes: v('notes'), website: form.elements.website.value, items: items.map(function (p) { return { id: p.id }; }) };
      fetch(API + '/create-order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, b: b }; }); })
        .then(function (res) {
          var b = res.b;
          if (res.ok && b.order_number) {
            b.email = payload.customer.email; b.name = payload.customer.name;
            try { sessionStorage.setItem(LAST_KEY, JSON.stringify(b)); } catch (e2) {}
            cartSave([]); location.href = 'confirmed.html'; return;
          }
          busy = false; btn.disabled = false;
          if (b.id && (b.code === 'OUT_OF_STOCK' || b.code === 'UNKNOWN_ITEM')) {
            var gone = items.filter(function (p) { return p.id === b.id; })[0]; cartRemove(b.id); items = items.filter(function (p) { return p.id !== b.id; });
            if (!items.length) { location.replace('cart.html'); return; }
            sync(); fail((gone ? short(gone) : 'A book') + ' has just sold, so we took it out of your cart. Check the new total and place the order again.'); return;
          }
          sync(); fail(b.error || 'We could not place your order. Please try again.');
        })
        .catch(function () { busy = false; btn.disabled = false; sync(); fail('We could not reach the store. Check your connection and try again.'); });
    });
    sync();
    if (API) fetch(API + '/create-order').then(function (r) { return r.json(); }).then(function (c) {
      if (typeof c.cash_discount_pct === 'number') pct = c.cash_discount_pct;
      var tn = form.querySelector('[data-testnote]'); if (tn) tn.hidden = c.mode !== 'test';
      if (c.mode === 'off') { btn.disabled = true; fail('Ordering is paused right now. Please try again later.'); }
      sync();
    }).catch(function () {});
  }

  function confirmedPage() {
    var main = document.querySelector('main'), o = null;
    try { o = JSON.parse(sessionStorage.getItem(LAST_KEY) || 'null'); } catch (e) {}
    document.title = 'Order received | Jude’s Junk (design preview)';
    if (!o || !o.order_number) {
      main.innerHTML = crumb('Order') + '<div style="display: flex; flex-direction: column; gap: 20px; align-items: flex-start; padding: 24px 0 48px"><h1 class="d" style="font-size: clamp(44px, 5vw, 72px)">No recent order here</h1><p style="margin: 0">Order details only show in the browser that placed the order. Check your email for the confirmation.</p><a class="btn p l" href="shop.html">Browse all books</a></div>';
      return;
    }
    var paypal = o.payment === 'paypal', total = money(+o.total);
    var how = paypal
      ? (o.paypal ? '<p style="margin: 0">Send <strong>' + total + '</strong> with PayPal to <strong>' + esc(o.paypal) + '</strong>. Put only your order number, <strong>' + esc(o.order_number) + '</strong>, in the note.</p>'
        : '<p style="margin: 0">Jude will email a PayPal invoice for <strong>' + total + '</strong> to ' + esc(o.email) + '.</p>') + '<p style="margin: 0">Your books ship free in the US, double boxed and insured, once payment arrives.</p>'
      : '<p style="margin: 0">Bring <strong>' + total + '</strong> in cash to local pickup. Jude will email ' + esc(o.email) + ' to set a time and place.</p>' + (o.pickup_note ? '<p style="margin: 0">' + esc(o.pickup_note) + '</p>' : '');
    main.innerHTML = crumb('Order received') +
      '<div style="display: flex; flex-wrap: wrap; gap: 32px 48px; align-items: flex-start">' +
      '<div style="flex: 1 1 460px; min-width: 0; display: flex; flex-direction: column; gap: 18px; align-items: flex-start">' +
      (o.is_test ? '<p class="jj-msg l">Test order. Nothing was charged and no book is held or shipped.</p>' : '') +
      '<span class="cap l">Order ' + esc(o.order_number) + '</span>' +
      '<h1 class="d" style="font-size: clamp(44px, 5vw, 72px)">Thanks' + (o.name ? ', ' + esc(o.name.split(' ')[0]) : '') + '. We got your order.</h1>' +
      '<div class="panel" style="padding: 22px; display: flex; flex-direction: column; gap: 12px; align-self: stretch"><h2 class="d" style="font-size: 30px">' + (paypal ? 'How to pay' : 'Pickup and payment') + '</h2>' + how + '</div>' +
      '<a class="btn l" href="shop.html">Keep shopping</a></div>' +
      '<aside class="panel" aria-label="Order summary" style="flex: 1 1 300px; max-width: 440px; min-width: 0; padding: 22px"><h2 class="d" style="font-size: 30px; margin-bottom: 8px">Your order</h2>' +
      (o.items || []).map(function (i) { return '<div class="jj-line"><img width="64" height="102" loading="lazy" decoding="async" src="' + esc(i.thumb) + '" alt=""><span class="l" style="min-width: 0">' + esc(i.title) + '</span><strong class="d" style="font-size: 20px; white-space: nowrap">' + money(+i.price) + '</strong></div>'; }).join('') +
      '<div class="row l"><span>Subtotal</span><span>' + money(+o.subtotal) + '</span></div>' +
      (+o.discount ? '<div class="row l"><span>Cash discount</span><span>-' + money(+o.discount) + '</span></div>' : '') +
      '<div class="row l"><span>' + (paypal ? 'Shipping, US' : 'Local pickup') + '</span><span>Free</span></div>' +
      '<div class="row l" style="border-bottom: 1px solid var(--color-rule)"><strong>Total</strong><strong class="d" style="font-size: 30px">' + total + '</strong></div></aside></div>';
  }

  wireLinks(); cartUI();
  var page = (location.pathname.split('/').pop() || 'index.html').replace('.html', '') || 'index';
  function tnorm(s) { return String(s || '').toLowerCase().replace(/\((?:19|20)\d\d\)|\bvol(?:ume)?\.?\s*\d+\b/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/^\s*the\s+/, '').replace(/\s+/g, ' ').trim(); }
  function trendIds(all, t) { var ids = []; ((t && t.list) || []).forEach(function (line) { var m = String(line).replace(/^\s*(?:#?\d{1,2}\s*[.):\-]\s+|[-*•]\s+)/, '').match(/^(.+?)\s*#\s*(\d+)/); if (!m) return; var s = tnorm(m[1]), i = String(parseInt(m[2], 10)); all.forEach(function (p) { if (p.st && tnorm(p.s) === s && String(parseInt(p.i, 10)) === i && ids.indexOf(p.id) < 0) ids.push(p.id); }); }); return ids; }
  function liveStock() { // stock and prices from the store database, so the shop shows what checkout will charge
    if (!CFG.SUPABASE_URL || !CFG.SUPABASE_KEY) return Promise.resolve(null);
    var ac = window.AbortController ? new AbortController() : null; if (ac) setTimeout(function () { ac.abort(); }, 2500);
    return fetch(CFG.SUPABASE_URL + '/rest/v1/books?select=id,st,p', { headers: { apikey: CFG.SUPABASE_KEY }, signal: ac ? ac.signal : undefined }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  Promise.all([fetch('catalog.json?v=mxk1cat902').then(function (r) { return r.json(); }), fetch('trending.json').then(function (r) { return r.json(); }).catch(function () { return {}; }), liveStock()]).then(function (res) {
    var all = res[0];
    if (Array.isArray(res[2])) { var live = {}; res[2].forEach(function (b) { live[b.id] = b; }); all.forEach(function (p) { var b = live[p.id]; if (b) { p.st = b.st; p.p = +b.p; } }); }
    all.TREND = trendIds(all, res[1]);
    if (page === 'shop') shop(all); else if (page === 'product') product(all); else if (page === 'index') home(all);
    else if (page === 'cart') cartPage(all); else if (page === 'checkout') checkoutPage(all); else if (page === 'confirmed') confirmedPage();
    wireLinks(); cartUI();
  });
})();
