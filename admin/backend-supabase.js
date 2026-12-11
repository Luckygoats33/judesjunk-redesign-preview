/*
 * Hosted mode. When config.js names a Supabase project, the admin talks to it instead of the local server.js.
 * Each call below answers the same address, with the same shape, that server.js answers locally,
 * so the screens in admin.js do not know which one they are using.
 * Security does not live here: the database only lets signed-in admins read or change anything.
 */
(function () {
  'use strict';
  var cfg = window.JJ_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_KEY) return;
  var P = window.JJPlan, sb = null, books = [], me = '';
  var SITE = String(cfg.SITE_BASE || '').replace(/\/?$/, '/');

  function err(message, status) { var e = new Error(message); e.status = status || 400; return e; }
  function ok(r) { if (r.error) throw err(r.error.message || 'Something went wrong.', r.status === 401 || r.status === 403 ? 401 : 400); return r.data; }
  function clean(v, max) { return String(v === null || v === undefined ? '' : v).trim().slice(0, max || 300); }
  function photoUrl(file) { return sb.storage.from('photos').getPublicUrl(file).data.publicUrl; }
  function fileOf(url) { return decodeURIComponent(String(url).split('/photos/').pop() || ''); }
  function isEmail(v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); }
  function bookRow(b) { return { id: b.id, n: b.n, s: b.s, i: String(b.i), g: b.g, gr: b.gr, e: b.e, t: b.t || [], sg: b.sg || 0, k: b.k, p: b.p, st: b.st, sku: String(b.sku || ''), im: b.im, th: b.th, b: b.b || [], c: b.c, pq: b.pq, d: b.d || '', updated_at: new Date().toISOString() }; }
  function bookOut(b) { b.p = Number(b.p); return b; }

  async function all(table, order) {
    var out = [], from = 0, page;
    do {
      page = ok(await sb.from(table).select('*').order(order.col, { ascending: order.asc !== false }).range(from, from + 999));
      out = out.concat(page); from += 1000;
    } while (page.length === 1000);
    return out;
  }
  var PRIV = P.RESEARCH.map(function (d) { return d.k; });
  function researchRow(b) { var r = { id: b.id }; PRIV.forEach(function (k) { r[k] = b[k] === '' || b[k] === undefined ? null : b[k]; }); return r; }
  async function loadBooks() {
    var r = await Promise.all([all('books', { col: 'id' }), all('book_research', { col: 'id' })]), notes = {};
    r[1].forEach(function (n) { notes[n.id] = n; });
    books = r[0].map(bookOut).map(function (b) {
      var n = notes[b.id]; if (n) PRIV.forEach(function (k) { if (n[k] !== null && n[k] !== undefined) b[k] = /^(gl|ga|eb)$/.test(k) ? Number(n[k]) : n[k]; });
      return b;
    });
    return books;
  }
  async function settingsRow() { return ok(await sb.from('settings').select('*').eq('id', 'main').single()); }
  async function media() {
    var files = [], offset = 0, page;
    do {
      page = ok(await sb.storage.from('photos').list('', { limit: 1000, offset: offset, sortBy: { column: 'created_at', order: 'desc' } }));
      files = files.concat(page.filter(function (f) { return /\.(jpe?g|png|webp)$/i.test(f.name); })); offset += 1000;
    } while (page.length === 1000);
    return files.map(function (f) {
      var url = photoUrl(f.name);
      return { file: f.name, url: url, size: (f.metadata || {}).size || 0, at: f.updated_at || f.created_at || '', used: books.filter(function (b) { return b.im === url || b.th === url; }).map(function (b) { return { id: b.id, sku: b.sku, n: b.n }; }) };
    });
  }
  async function saveBooks(next) {
    var before = {}; books.forEach(function (b) { before[b.id] = JSON.stringify(bookRow(Object.assign({}, b, { updated_at: 0 }))); });
    var beforeR = {}; books.forEach(function (b) { beforeR[b.id] = JSON.stringify(researchRow(b)); });
    var notes = next.filter(function (b) { return (beforeR[b.id] || JSON.stringify(researchRow({ id: b.id }))) !== JSON.stringify(researchRow(b)); }).map(researchRow);
    var changed = next.filter(function (b) { return before[b.id] !== JSON.stringify(bookRow(Object.assign({}, b, { updated_at: 0 }))); }).map(bookRow);
    changed.forEach(function (b) { b.updated_at = new Date().toISOString(); });
    for (var i = 0; i < changed.length; i += 200) ok(await sb.from('books').upsert(changed.slice(i, i + 200)));
    for (var j = 0; j < notes.length; j += 200) ok(await sb.from('book_research').upsert(notes.slice(j, j + 200)));
    await loadBooks();
    return changed.length;
  }
  async function adminList() {
    var rows = ok(await sb.from('admins').select('*').order('created_at'));
    return { admins: rows.map(function (a) { return { user: a.email, created: a.created_at }; }), invites: [] };
  }
  async function session() { var s = (await sb.auth.getSession()).data.session; return s ? s.user : null; }
  async function requireAdmin() {
    var isAdmin = ok(await sb.rpc('is_admin'));
    if (!isAdmin) { await sb.auth.signOut(); throw err('This email is not an admin for Jude\'s Junk. Ask an admin to invite you.', 400); }
  }

  var LISTS = { customers: ['name', 'email', 'phone', 'notes'], subscribers: ['email', 'name', 'source', 'status'], messages: ['name', 'email', 'topic', 'message', 'status'], templates: ['name', 'subject', 'body'] };

  var routes = {
    'GET /api/auth/state': async function () {
      var u = await session();
      if (u) { try { await requireAdmin(); } catch (e) { u = null; } }
      me = u ? u.email : '';
      return { setup: false, signedIn: !!u, user: me, invite: null, hosted: true };
    },
    'POST /api/auth/login': async function (d) {
      var r = await sb.auth.signInWithPassword({ email: clean(d.user).toLowerCase(), password: d.password });
      if (r.error) throw err('That email or password is not right.', 400);
      await requireAdmin(); me = r.data.user.email;
      return { ok: true, user: me };
    },
    'POST /api/auth/setup': async function (d) {
      var email = clean(d.user).toLowerCase();
      if (!isEmail(email)) throw err('Enter the email address you were invited with.');
      if (String(d.password || '').length < 10) throw err('Use at least 10 characters.');
      var r = await sb.auth.signUp({ email: email, password: d.password, options: { emailRedirectTo: location.origin + location.pathname } });
      if (r.error) throw err(/invited|saving new user/i.test(r.error.message) ? 'This email has not been invited. Ask an admin to add it under Settings, Admins.' : /registered|exists/i.test(r.error.message) ? 'This email already has a password. Use Sign in.' : r.error.message);
      if (!r.data.session) throw err('Almost there. Check your email for a confirmation link, then sign in.');
      await requireAdmin(); me = email;
      return { ok: true, user: me };
    },
    'POST /api/auth/logout': async function () { await sb.auth.signOut(); me = ''; return { ok: true }; },
    'POST /api/auth/password': async function (d) {
      if (String(d.password || '').length < 10) throw err('Use at least 10 characters.');
      var check = await sb.auth.signInWithPassword({ email: me, password: d.current });
      if (check.error) throw err('The current password is not right.');
      ok(await sb.auth.updateUser({ password: d.password }));
      return { ok: true };
    },
    'GET /api/auth/admins': adminList,
    'POST /api/auth/invite': async function (d) {
      var email = clean(d.user).toLowerCase();
      if (!isEmail(email)) throw err('Enter the new admin\'s email address.');
      var r = await sb.from('admins').insert({ email: email, invited_by: me });
      if (r.error) throw err(/duplicate/i.test(r.error.message) ? email + ' is already an admin.' : r.error.message);
      var out = await adminList();
      out.message = email + ' can now open this page, choose Create your password, and sign in.';
      return out;
    },
    'POST /api/auth/remove': async function (d) {
      var email = clean(d.user).toLowerCase();
      if (email === me.toLowerCase()) throw err('You cannot remove yourself.');
      ok(await sb.from('admins').delete().eq('email', email));
      return adminList();
    },
    'POST /api/auth/revoke': adminList,

    'GET /api/catalog': async function () {
      await loadBooks();
      /* First sign-in on an empty database: bring the books over from the site's own book file, keeping their ids. */
      if (!books.length) {
        var first = await fetch(SITE + 'catalog.json').then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
        for (var i = 0; i < first.length; i += 200) ok(await sb.from('books').upsert(first.slice(i, i + 200).map(bookRow)));
        var tr = await fetch(SITE + 'trending.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
        if (first.length && tr && Array.isArray(tr.list)) ok(await sb.from('settings').update({ trending: tr }).eq('id', 'main'));
        await loadBooks();
      }
      return { site: SITE, books: books };
    },
    'GET /api/store': async function () {
      var r = await Promise.all([settingsRow(), all('orders', { col: 'created', asc: false }), all('customers', { col: 'created', asc: false }), all('subscribers', { col: 'created', asc: false }), all('messages', { col: 'created', asc: false }), all('templates', { col: 'sort' })]);
      r[1].forEach(function (o) { ['subtotal', 'shipping', 'discount', 'total'].forEach(function (k) { o[k] = Number(o[k]); }); });
      return { settings: r[0].data, orders: r[1], customers: r[2], subscribers: r[3], messages: r[4], templates: r[5] };
    },
    'GET /api/trending': async function () { return (await settingsRow()).trending || { list: [] }; },
    'POST /api/trending': async function (d) {
      var list = String(d.text || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      ok(await sb.from('settings').update({ trending: { sample: false, updated: new Date().toISOString().slice(0, 10), list: list } }).eq('id', 'main'));
      return { list: list };
    },
    'POST /api/settings': async function (d) {
      var row = await settingsRow(), data = row.data, inp = d.settings || {};
      Object.keys(data).forEach(function (k) {
        if (inp[k] === undefined) return;
        if (k === 'next_order') { var n = parseInt(inp[k], 10); if (n > 0) data[k] = n; }
        else if (k === 'shipping_flat') { var m = P.money(inp[k]); data[k] = isNaN(m) || m < 0 ? 0 : m; }
        else data[k] = clean(inp[k], 400);
      });
      ok(await sb.from('settings').update({ data: data }).eq('id', 'main'));
      return { settings: data };
    },

    'POST /api/csv': async function (d) {
      await loadBooks();
      var files = (await media()).map(function (m) { return m.file; });
      var plan = P.planCsv(d.csv || '', books, { update: !!d.update, media: files, photoUrl: photoUrl });
      if (d.apply && !plan.report.fatal && plan.report.counts.new + plan.report.counts.update) { await saveBooks(plan.books); plan.report.saved = true; }
      plan.report.total = plan.books.length;
      return plan.report;
    },
    'POST /api/book/create': async function (d) {
      var f = d.fields || {};
      await loadBooks();
      if (f.sku && books.some(function (b) { return String(b.sku).toLowerCase() === String(f.sku).trim().toLowerCase(); })) throw err('SKU ' + f.sku + ' is already in the catalog.');
      var line = P.COLUMNS.map(P.csvCell).join(',') + '\n' + [f.sku, f.n, f.s, f.i, f.g, f.gr, f.e, f.t, f.sg, f.k, f.p, f.st, f.im, '', f.c, f.pq, String(f.b || '').replace(/\r?\n/g, ' | '), f.d].concat(P.RESEARCH.map(function (def) { return f[def.k]; })).map(P.csvCell).join(',');
      var plan = P.planCsv(line, books, { update: false, media: [], photoUrl: photoUrl }), row = plan.report.rows[0];
      if (!row || row.action !== 'new') throw err(row ? row.notes.join(' ') : 'Could not read that book.');
      var made = plan.books[plan.books.length - 1];
      await saveBooks(plan.books);
      return { book: books.filter(function (b) { return b.id === made.id; })[0] };
    },
    'POST /api/book': async function (d) {
      var book = books.filter(function (b) { return b.id === Number(d.id); })[0], f = d.fields || {}, v;
      if (!book) throw err('That book is no longer in the catalog.', 404);
      book = Object.assign({}, book);
      var oldPrice = book.p, oldDay = book.pd || '', nums = function () { return JSON.stringify(P.RESEARCH.map(function (d) { return d.k === 'pd' ? 0 : book[d.k]; })); }, oldNums = nums();
      if (f.p !== undefined) { v = P.money(f.p); if (isNaN(v) || v < 0) throw err('Price is not a number.'); book.p = v; }
      if (f.d !== undefined) book.d = String(f.d).replace(/\r\n/g, '\n').trim().slice(0, 8000);
      P.RESEARCH.forEach(function (def) { if (f[def.k] === undefined) return; var got = P.readResearch(def, f[def.k]); if (got.error) throw err(got.error); book[def.k] = got.value; });
      if ((book.p !== oldPrice || oldNums !== nums()) && (book.pd || '') === oldDay) book.pd = P.today();
      if (f.st !== undefined) { v = Number(f.st); if (!Number.isInteger(v) || v < 0) throw err('Stock should be a whole number.'); book.st = v; }
      if (f.g !== undefined && f.g !== '') { v = Number(f.g); if (!isFinite(v) || v < 0.5 || v > 10) throw err('Grade should be between 0.5 and 10.'); book.g = v.toFixed(1); }
      if (f.e !== undefined && f.e !== '' && !P.ERAS[String(f.e).toLowerCase()]) throw err('Era is not one of the five ages.');
      if (f.e !== undefined) book.e = f.e === '' ? '' : P.ERAS[String(f.e).toLowerCase()];
      ['n', 's', 'i', 'gr', 'k', 'sku', 'im', 'c', 'pq'].forEach(function (k) { if (f[k] !== undefined) book[k] = String(f[k]).trim(); });
      if (f.im !== undefined) book.th = book.im;
      if (f.t !== undefined) book.t = P.splitList(f.t);
      if (f.sg !== undefined) book.sg = Math.max(0, parseInt(f.sg, 10) || 0);
      if (f.b !== undefined) book.b = P.splitList(f.b);
      if (!book.n) throw err('A book needs a title.');
      var r = await sb.from('books').update(bookRow(book)).eq('id', book.id).select().single();
      if (r.error) throw err(/books_sku_unique/.test(r.error.message) ? 'Another book already has SKU ' + book.sku + '.' : r.error.message);
      ok(await sb.from('book_research').upsert(researchRow(book)));
      var saved = bookOut(r.data); PRIV.forEach(function (k) { if (book[k] !== undefined && book[k] !== '') saved[k] = book[k]; });
      books = books.map(function (b) { return b.id === saved.id ? saved : b; });
      return { book: saved };
    },

    'POST /api/order/create': async function (d) { var o = ok(await sb.rpc('place_order', { payload: d })); return { order: o }; },
    'POST /api/order/update': async function (d) { var o = ok(await sb.rpc('update_order', { payload: d })); return { order: o }; },
    'POST /api/order/delete': async function (d) {
      var gone = ok(await sb.from('orders').delete().eq('number', d.number).eq('status', 'cancelled').select());
      if (!gone.length) throw err('Cancel the order first, so its books go back in stock.');
      return { ok: true };
    },

    'POST /api/collection': async function (d) {
      var fields = LISTS[d.name], item = d.item || {};
      if (!fields) throw err('Unknown list.');
      if (d.op === 'delete') {
        if (d.name === 'templates') throw err('Templates cannot be deleted.');
        var del = await sb.from(d.name).delete().eq('id', item.id);
        if (del.error) throw err(d.name === 'customers' ? 'This customer has orders, so it is kept.' : del.error.message);
      } else {
        var row = {};
        fields.forEach(function (k) { if (item[k] !== undefined) row[k] = k === 'email' ? clean(item[k], 200).toLowerCase() : clean(item[k], k === 'body' || k === 'message' || k === 'notes' ? 5000 : 300); });
        if (d.name === 'subscribers' && !isEmail(row.email || '')) throw err('That email address does not look right.');
        if (d.name === 'customers' && !row.name) throw err('A customer needs a name.');
        var q = item.id ? sb.from(d.name).update(row).eq('id', item.id) : sb.from(d.name).insert(row);
        var r = await q;
        if (r.error) throw err(/duplicate|unique/i.test(r.error.message) ? (row.email || 'That entry') + ' is already on this list.' : r.error.message);
      }
      var order = d.name === 'templates' ? { col: 'sort' } : { col: 'created', asc: false };
      return { list: await all(d.name, order) };
    },
    'POST /api/subscribers/import': async function (d) {
      var found = String(d.text || '').match(/[^\s,;<>"']+@[^\s,;<>"']+\.[a-z]{2,}/gi) || [];
      var have = {}; (await all('subscribers', { col: 'created', asc: false })).forEach(function (s) { have[s.email] = 1; });
      var fresh = [];
      found.forEach(function (e) { e = e.toLowerCase(); if (!have[e]) { have[e] = 1; fresh.push({ email: e, source: 'import' }); } });
      if (fresh.length) ok(await sb.from('subscribers').insert(fresh));
      return { added: fresh.length, found: found.length, list: await all('subscribers', { col: 'created', asc: false }) };
    },

    'GET /api/media': async function () { return { files: await media() }; },
    'POST /api/media/delete': async function (d) {
      var item = (await media()).filter(function (m) { return m.file === d.file; })[0];
      if (!item) throw err('That photo was not found.', 404);
      if (item.used.length) throw err('That photo is used by ' + item.used[0].n + '. Change the book first.');
      ok(await sb.storage.from('photos').remove([d.file]));
      return { files: await media() };
    },
  };

  /* One photo. Same answer shape as the local /api/media/upload. */
  async function upload(file, attach, overwrite) {
    var ext = (file.name.match(/\.(jpe?g|png|webp)$/i) || [''])[0].toLowerCase().replace('jpeg', 'jpg');
    if (!ext || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw err(file.name + ' is not a JPG, PNG or WebP photo.');
    if (file.size > 15 * 1024 * 1024) throw err('That photo is over 15 MB.');
    var stem = file.name.replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 80) || 'photo';
    var name = stem + ext;
    ok(await sb.storage.from('photos').upload(name, file, { upsert: true, contentType: file.type, cacheControl: '3600' }));
    var url = photoUrl(name), out = { file: name, url: url, attached: null, note: '' };
    if (attach) {
      var sku = P.skuOfFile(name), n = P.flat(stem);
      var book = (sku && books.filter(function (b) { return String(b.sku).toLowerCase() === sku; })[0]) || books.filter(function (b) { return b.s && b.i && !b.im && (n === P.flat(b.s) + P.flat(b.i) || n === P.flat(b.s) + P.flat(b.i) + P.flat(b.g)); })[0];
      if (!book) out.note = 'No book matches this file name yet. It will be picked up when a CSV lists it, or names a book with this SKU.';
      else if (book.im && book.im !== url && !overwrite) out.note = 'SKU ' + book.sku + ' already has a photo, so it was left alone.';
      else {
        if (book.im !== url) { ok(await sb.from('books').update({ im: url, th: url, updated_at: new Date().toISOString() }).eq('id', book.id)); book.im = url; book.th = url; }
        out.attached = { id: book.id, sku: book.sku, n: book.n };
      }
    }
    return out;
  }

  function call(method, url, data) {
    var path = url.split('?')[0], fn = routes[method + ' ' + path];
    if (!fn) return Promise.reject(err('Not available in the hosted admin: ' + path, 404));
    return fn(data || {});
  }

  /* Downloads and links that the local server would have answered. */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
    var href = a.getAttribute('href');
    if (href === '/api/export.csv' || href === '/api/template.csv') {
      e.preventDefault();
      var text = href === '/api/template.csv' ? P.TEMPLATE : P.toCsv(books);
      var link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); link.download = href === '/api/template.csv' ? 'judesjunk-upload-template.csv' : 'judesjunk-catalog.csv'; link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
    } else if (href.charAt(0) === '/' && href.indexOf('/api/') !== 0) {
      e.preventDefault(); window.open(SITE + href.slice(1), '_blank', 'noopener');
    }
  });

  var ready = new Promise(function (resolve, reject) {
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    s.onload = function () { sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY); resolve(); };
    s.onerror = function () { reject(new Error('Could not reach the sign-in service. Check the internet connection and reload.')); };
    document.head.appendChild(s);
  });

  window.JJBackend = { hosted: true, ready: ready, call: call, upload: upload, site: SITE };
})();
