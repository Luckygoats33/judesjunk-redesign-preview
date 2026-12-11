/* CapraFlo Commerce admin for Jude's Junk. Local copy only: everything is saved through server.js on this computer. */
(function () {
  'use strict';
  var S = { books: [], store: null, trending: { list: [] } };
  var view = document.getElementById('view'), dlg = document.getElementById('dlg');
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function usd(n) { return '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function day(iso) { return iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; }
  function when(iso) { return iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
  function badge(v) { return '<span class="badge b-' + esc(String(v).replace(/\s+/g, '-')) + '">' + esc(v) + '</span>'; }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 3200); }
  function signedOut() { document.getElementById('app').hidden = true; showLogin(false); }
  var BE = window.JJBackend || null;
  function img(src) { return /^https?:/.test(src) ? src : (BE ? BE.site : '/') + src; }
  function get(url) {
    if (BE) return BE.call('GET', url).catch(function (e) { if (e.status === 401) signedOut(); throw e; });
    return fetch(url).then(function (r) { if (r.status === 401) { signedOut(); throw new Error('Please sign in.'); } return r.json(); });
  }
  function post(url, data) {
    if (BE) return BE.call('POST', url, data).catch(function (e) { if (e.status === 401 && url.indexOf('/api/auth/') !== 0) signedOut(); throw e; });
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-JJ-Admin': '1' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().then(function (j) { if (r.status === 401 && url.indexOf('/api/auth/') !== 0) signedOut(); if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; }); });
  }
  function fail(err) { toast(err.message || String(err)); }
  function formData(form) { var o = {}; $$('[name]', form).forEach(function (el) { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; }); return o; }
  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' })); a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function csvLine(cells) { return cells.map(function (v) { v = v === null || v === undefined ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }
  function openDlg(html) { dlg.innerHTML = html; dlg.showModal(); $$('[data-close]', dlg).forEach(function (b) { b.onclick = function () { dlg.close(); }; }); return dlg; }
  function field(label, name, value, attrs) { return '<label>' + esc(label) + '<input name="' + name + '" value="' + esc(value === undefined ? '' : value) + '" ' + (attrs || '') + '></label>'; }
  function select(label, name, value, options) {
    return '<label>' + esc(label) + '<select name="' + name + '">' + options.map(function (o) { var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(v) === String(value) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>';
  }
  function reload() {
    return Promise.all([get('/api/catalog'), get('/api/store'), get('/api/trending')]).then(function (r) { S.books = r[0].books; S.store = r[1]; S.trending = r[2]; });
  }

  /* ---------- Dashboard ---------- */
  function dashboard() {
    var inStock = S.books.filter(function (b) { return b.st > 0; });
    var orders = S.store.orders, live = orders.filter(function (o) { return o.status !== 'cancelled'; });
    var month = new Date().toISOString().slice(0, 7);
    var thisMonth = live.filter(function (o) { return o.created.slice(0, 7) === month; });
    var open = live.filter(function (o) { return o.status !== 'delivered'; });
    var stat = function (v, l) { return '<div class="card stat"><div class="l">' + esc(l) + '</div><div class="v">' + esc(v) + '</div></div>'; };
    var todo = [
      [open.filter(function (o) { return o.status === 'new'; }).length, 'new orders to confirm', '#/orders'],
      [live.filter(function (o) { return !o.paid; }).length, 'orders not paid yet', '#/orders'],
      [S.books.filter(function (b) { return b.st > 0 && !b.im; }).length, 'in-stock books without a photo', '#/books'],
      [S.books.filter(function (b) { return b.st > 0 && !b.g; }).length, 'in-stock books without a grade', '#/books'],
      [S.store.messages.filter(function (m) { return m.status === 'open'; }).length, 'open messages', '#/messages'],
    ].filter(function (t) { return t[0]; });
    view.innerHTML = '<div class="grid g4">' + stat(inStock.length, 'Books in stock') + stat(usd(inStock.reduce(function (s, b) { return s + b.p * b.st; }, 0)), 'In-stock value') + stat(thisMonth.length, 'Orders this month') + stat(usd(thisMonth.reduce(function (s, o) { return s + o.total; }, 0)), 'Sales this month') + '</div>' +
      '<div class="grid g3"><div class="card"><h2>Recent orders</h2>' + (orders.length ? ordersTable(orders.slice(0, 8)) : '<p class="muted">No orders yet. Record a sale under Orders and it shows here.</p>') + '</div>' +
      '<div class="card"><h2>Needs attention</h2>' + (todo.length ? '<ul class="timeline">' + todo.map(function (t) { return '<li><a href="' + t[2] + '"><strong>' + t[0] + '</strong> ' + esc(t[1]) + '</a></li>'; }).join('') + '</ul>' : '<p class="muted">Nothing waiting.</p>') +
      '<h2 style="margin-top:20px">Catalog</h2><div class="kv"><div>All books</div><div>' + S.books.length + '</div><div>Sold</div><div>' + (S.books.length - inStock.length) + '</div><div>Customers</div><div>' + S.store.customers.length + '</div><div>Subscribers</div><div>' + S.store.subscribers.filter(function (s) { return s.status === 'subscribed'; }).length + '</div></div></div></div>';
    bindOrderRows();
  }

  /* ---------- Orders ---------- */
  var orderFilter = { q: '', status: '' };
  function ordersTable(list, manage) {
    return '<div class="tw"><table class="t"><thead><tr>' + (manage ? '<th class="nc" style="width:40px"><input type="checkbox" id="oall" aria-label="Select all orders shown"></th>' : '') + '<th>Order</th><th>Date</th><th>Customer</th><th class="hide-m">Books</th><th class="num">Total</th><th>Paid</th><th>Status</th>' + (manage ? '<th><span class="sr">Delete</span></th>' : '') + '</tr></thead><tbody>' + list.map(function (o) {
      return '<tr class="click" data-order="' + esc(o.number) + '" tabindex="0">' + (manage ? '<td class="nc"><input type="checkbox" class="osel" value="' + esc(o.number) + '" aria-label="Select order ' + esc(o.number) + '"></td>' : '') + '<td class="nowrap"><strong>' + esc(o.number) + '</strong>' + (o.is_test ? ' ' + badge('test') : '') + '</td><td class="nowrap">' + day(o.created) + '</td><td>' + esc(o.customer.name) + '</td><td class="hide-m">' + esc(o.items.length === 1 ? o.items[0].title : o.items.length + ' books') + '</td><td class="num">' + usd(o.total) + '</td><td>' + badge(o.paid ? 'paid' : 'unpaid') + '</td><td>' + badge(o.status) + '</td>' + (manage ? '<td class="nc right"><button class="btn sm danger" type="button" data-del="' + esc(o.number) + '" aria-label="Delete order ' + esc(o.number) + '">Delete</button></td>' : '') + '</tr>';
    }).join('') + '</tbody></table></div>';
  }
  /* Delete one or many orders in one step (hosted admin). Real orders that were not cancelled put their books back in stock. */
  function deleteOrders(numbers, then) {
    var list = S.store.orders.filter(function (o) { return numbers.indexOf(o.number) >= 0; });
    var back = list.filter(function (o) { return !o.is_test && o.status !== 'cancelled'; }).length;
    var msg = (numbers.length === 1 ? 'Delete order ' + numbers[0] : 'Delete ' + numbers.length + ' orders') + ' for good? This cannot be undone.' +
      (back ? '\n\n' + (numbers.length === 1 ? 'Its books go back in stock.' : 'Books in ' + back + ' of them go back in stock.') : '');
    if (!confirm(msg)) return;
    post('/api/orders/delete', { numbers: numbers }).then(reload).then(function () { toast(numbers.length === 1 ? 'Order ' + numbers[0] + ' deleted.' : numbers.length + ' orders deleted.'); if (then) then(); }).catch(fail);
  }
  function bindOrderRows() {
    $$('[data-order]', view).forEach(function (tr) {
      var go = function () { location.hash = '#/orders/' + encodeURIComponent(tr.getAttribute('data-order')); };
      tr.onclick = function (e) { if (!e.target.closest('.nc')) go(); }; tr.onkeydown = function (e) { if (e.key === 'Enter' && e.target === tr) go(); };
    });
  }
  function orders(arg) {
    if (arg === 'new') return orderNew();
    if (arg) return orderDetail(decodeURIComponent(arg));
    view.innerHTML = '<div class="filters"><label class="sr" for="oq">Search orders</label><input id="oq" type="search" placeholder="Search order number or customer" value="' + esc(orderFilter.q) + '">' +
      '<label class="sr" for="os">Status</label><select id="os"><option value="">All statuses</option>' + ['new', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].map(function (s) { return '<option' + (orderFilter.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
      '<a class="btn primary" href="#/orders/new">New order</a><button class="btn" id="oexp" type="button">Download CSV</button>' + (BE ? '<button class="btn danger" id="odelsel" type="button" disabled>Delete selected</button>' : '') + '</div><div class="card" id="olist"></div>';
    var draw = function () {
      var q = orderFilter.q.toLowerCase();
      var list = S.store.orders.filter(function (o) { return (!orderFilter.status || o.status === orderFilter.status) && (!q || (o.number + ' ' + o.customer.name + ' ' + o.customer.email).toLowerCase().indexOf(q) >= 0); });
      $('#olist').innerHTML = list.length ? ordersTable(list, !!BE) : '<p class="muted">' + (S.store.orders.length ? 'No orders match.' : 'No orders yet. Press New order to record a sale. The books in it are taken out of stock on the local site.') + '</p>';
      bindOrderRows();
      var picked = function () { return $$('.osel:checked', view).map(function (c) { return c.value; }); };
      var sync = function () {
        var n = picked().length, total = $$('.osel', view).length, b = $('#odelsel'), all = $('#oall');
        if (b) { b.disabled = !n; b.textContent = n ? 'Delete selected (' + n + ')' : 'Delete selected'; }
        if (all) { all.checked = n > 0 && n === total; all.indeterminate = n > 0 && n < total; }
      };
      $$('.osel', view).forEach(function (c) { c.onchange = sync; });
      if ($('#oall')) $('#oall').onchange = function () { var on = this.checked; $$('.osel', view).forEach(function (c) { c.checked = on; }); sync(); };
      $$('[data-del]', view).forEach(function (b) { b.onclick = function () { deleteOrders([b.getAttribute('data-del')], draw); }; });
      if ($('#odelsel')) $('#odelsel').onclick = function () { var n = picked(); if (n.length) deleteOrders(n, draw); };
      sync();
    };
    $('#oq').oninput = function () { orderFilter.q = this.value; draw(); };
    $('#os').onchange = function () { orderFilter.status = this.value; draw(); };
    $('#oexp').onclick = function () {
      download('judesjunk-orders.csv', [csvLine(['order', 'date', 'status', 'paid', 'customer', 'email', 'phone', 'books', 'subtotal', 'shipping', 'discount', 'total', 'carrier', 'tracking'])].concat(S.store.orders.map(function (o) {
        return csvLine([o.number, o.created.slice(0, 10), o.status, o.paid ? 'yes' : 'no', o.customer.name, o.customer.email, o.customer.phone, o.items.map(function (i) { return i.title; }).join(' | '), o.subtotal, o.shipping, o.discount, o.total, o.carrier, o.tracking]);
      })).join('\r\n'));
    };
    draw();
  }
  function orderNew() {
    var cart = [];
    view.innerHTML = '<p><a href="#/orders">Back to orders</a></p><form id="of"><div class="grid g2"><div class="card"><h2>Books</h2>' +
      '<label>Find a book in stock<input id="bq" type="search" placeholder="Title, series or SKU" autocomplete="off"></label><div class="pick" id="bpick" hidden></div>' +
      '<div class="tw"><table class="t" style="margin-top:12px"><thead><tr><th>Book</th><th class="num">Sale price</th><th><span class="sr">Remove</span></th></tr></thead><tbody id="cart"></tbody></table></div>' +
      '<div class="form2" style="margin-top:14px">' + field('Shipping ($)', 'shipping_cost', S.store.settings.shipping_flat, 'inputmode="decimal"') + field('Discount ($)', 'discount', '', 'inputmode="decimal"') + '</div><p id="tot" style="font-weight:700"></p></div>' +
      '<div class="card"><h2>Customer</h2><div class="form2">' + field('Name', 'name', '', 'required') + field('Email', 'email', '', 'type="email"') + field('Phone', 'phone', '') + select('Sold through', 'source', 'Website', ['Website', 'Whatnot', 'Facebook', 'Instagram', 'Vinted', 'In person', 'Other']) +
      '<div class="wide">' + field('Address', 'address1', '') + '</div>' + field('Apartment or suite', 'address2', '') + field('City', 'city', '') + field('State', 'state', '') + field('ZIP', 'zip', '') +
      select('Paid with', 'payment', '', [['', 'Not set'], 'PayPal', 'Venmo', 'Zelle', 'Card', 'Cash', 'Check', 'Financing', 'Other']) + '<label class="check" style="align-self:end"><input type="checkbox" name="paid">Already paid</label>' +
      '<label class="wide">Notes<textarea name="notes"></textarea></label></div><button class="btn primary" type="submit">Create order</button></div></div></form>';
    var draw = function () {
      $('#cart').innerHTML = cart.map(function (c, i) { return '<tr><td>' + esc(c.book.n) + '<br><span class="muted">SKU ' + esc(c.book.sku) + ', listed at ' + usd(c.book.p) + '</span></td><td class="num"><label class="sr" for="pr' + i + '">Sale price</label><input id="pr' + i + '" data-price="' + i + '" value="' + esc(c.price) + '" inputmode="decimal" style="width:110px"></td><td><button class="btn sm" type="button" data-rm="' + i + '">Remove</button></td></tr>'; }).join('') || '<tr><td colspan="3" class="muted">No books added yet.</td></tr>';
      var sub = cart.reduce(function (s, c) { return s + (Number(c.price) || 0); }, 0), f = formData($('#of'));
      $('#tot').textContent = 'Total: ' + usd(sub + (Number(f.shipping_cost) || 0) - (Number(f.discount) || 0));
      $$('[data-rm]', view).forEach(function (b) { b.onclick = function () { cart.splice(Number(b.getAttribute('data-rm')), 1); draw(); }; });
      $$('[data-price]', view).forEach(function (inp) { inp.oninput = function () { cart[Number(inp.getAttribute('data-price'))].price = inp.value; var s2 = cart.reduce(function (s, c) { return s + (Number(c.price) || 0); }, 0), f2 = formData($('#of')); $('#tot').textContent = 'Total: ' + usd(s2 + (Number(f2.shipping_cost) || 0) - (Number(f2.discount) || 0)); }; });
    };
    $('#bq').oninput = function () {
      var q = this.value.trim().toLowerCase(), box = $('#bpick');
      if (q.length < 2) { box.hidden = true; return; }
      var hits = S.books.filter(function (b) { return b.st > 0 && !cart.some(function (c) { return c.book.id === b.id; }) && (b.n + ' ' + b.sku).toLowerCase().indexOf(q) >= 0; }).slice(0, 20);
      box.hidden = false;
      box.innerHTML = hits.map(function (b) { return '<button type="button" data-add="' + b.id + '"><span class="grow">' + esc(b.n) + '</span><strong>' + usd(b.p) + '</strong></button>'; }).join('') || '<p class="muted" style="padding:10px;margin:0">No in-stock book matches.</p>';
      $$('[data-add]', box).forEach(function (btn) { btn.onclick = function () { var b = S.books.filter(function (x) { return x.id === Number(btn.getAttribute('data-add')); })[0]; cart.push({ book: b, price: b.p }); $('#bq').value = ''; box.hidden = true; draw(); }; });
    };
    $$('[name=shipping_cost],[name=discount]', view).forEach(function (i) { i.oninput = draw; });
    $('#of').onsubmit = function (e) {
      e.preventDefault();
      var f = formData(this);
      post('/api/order/create', { customer: { name: f.name, email: f.email, phone: f.phone }, shipping: f, items: cart.map(function (c) { return { id: c.book.id, qty: 1, price: c.price }; }), shipping_cost: f.shipping_cost, discount: f.discount, payment: f.payment, paid: f.paid, source: f.source, notes: f.notes })
        .then(function (d) { return reload().then(function () { toast('Order ' + d.order.number + ' created.'); location.hash = '#/orders/' + encodeURIComponent(d.order.number); }); }).catch(fail);
    };
    draw();
  }
  function fillTemplate(t, o) {
    var map = { order_number: o.number, name: o.customer.name.split(' ')[0], total: usd(o.total), carrier: o.carrier, tracking: o.tracking, store_name: S.store.settings.store_name, items: o.items.map(function (i) { return '- ' + i.title + ' (' + usd(i.price) + ')'; }).join('\n') };
    var f = function (s) { return String(s).replace(/\{\{\s*(\w+)\s*\}\}/g, function (m, k) { return map[k] === undefined ? m : map[k]; }); };
    return { subject: f(t.subject), body: f(t.body) };
  }
  function orderDetail(number) {
    var o = S.store.orders.filter(function (x) { return x.number === number; })[0];
    if (!o) { view.innerHTML = '<p>That order was not found. <a href="#/orders">Back to orders</a></p>'; return; }
    var a = o.shipping_address, flow = ['new', 'confirmed', 'packed', 'shipped', 'delivered'], next = flow[flow.indexOf(o.status) + 1];
    var update = function (data, msg) { data.number = o.number; post('/api/order/update', data).then(function () { return reload(); }).then(function () { toast(msg); orderDetail(number); }).catch(fail); };
    view.innerHTML = '<p><a href="#/orders">Back to orders</a></p><div class="row" style="margin-bottom:16px"><h2 style="margin:0">' + esc(o.number) + '</h2>' + (o.is_test ? badge('test') : '') + badge(o.status) + badge(o.paid ? 'paid' : 'unpaid') + '<span class="muted">' + when(o.created) + (o.source ? ', sold through ' + esc(o.source) : '') + '</span></div>' +
      '<div class="grid g3"><div><div class="card"><h3>Books</h3><div class="tw"><table class="t"><tbody>' + o.items.map(function (i) { return '<tr><td style="width:52px">' + (i.thumb ? '<img class="thumb" alt="" src="' + esc(img(i.thumb)) + '">' : '') + '</td><td>' + esc(i.title) + '<br><span class="muted">SKU ' + esc(i.sku) + '</span></td><td class="num">' + usd(i.price) + '</td></tr>'; }).join('') +
      '<tr><td></td><td class="right">Subtotal</td><td class="num">' + usd(o.subtotal) + '</td></tr><tr><td></td><td class="right">Shipping</td><td class="num">' + usd(o.shipping) + '</td></tr>' + (o.discount ? '<tr><td></td><td class="right">Discount</td><td class="num">-' + usd(o.discount) + '</td></tr>' : '') + '<tr><td></td><td class="right"><strong>Total</strong></td><td class="num"><strong>' + usd(o.total) + '</strong></td></tr></tbody></table></div></div>' +
      '<div class="card"><h3>Next step</h3><div class="row">' + (o.status === 'cancelled' ? '<span class="muted">This order is cancelled and its books are back in stock.</span><button class="btn danger" id="odel" type="button">Delete order</button>' : (next ? '<button class="btn primary" id="onext" type="button">Mark ' + next + '</button>' : '<span class="muted">Delivered. Nothing left to do.</span>') + '<button class="btn" id="opaid" type="button">' + (o.paid ? 'Mark not paid' : 'Mark paid') + '</button><button class="btn" id="oprint" type="button">Print packing slip</button><button class="btn danger" id="ocancel" type="button">Cancel order</button>' + (BE ? '<button class="btn danger" id="odel" type="button">Delete order</button>' : '')) + '</div></div>' +
      '<div class="card"><h3>Tracking</h3><form id="otrack" class="row"><label class="sr" for="oc">Carrier</label><select id="oc" name="carrier" style="width:auto">' + ['', 'USPS', 'UPS', 'FedEx', 'DHL', 'Other'].map(function (c) { return '<option' + (o.carrier === c ? ' selected' : '') + ' value="' + c + '">' + (c || 'Carrier') + '</option>'; }).join('') + '</select><label class="sr" for="ot">Tracking number</label><input id="ot" class="grow" name="tracking" placeholder="Tracking number" value="' + esc(o.tracking) + '"><button class="btn" type="submit">Save tracking</button></form></div>' +
      '<div class="card"><h3>Email to the customer</h3><p class="muted">This admin does not send email. Pick a template, copy it, and paste it into your own email.</p><div class="row"><label class="sr" for="otpl">Template</label><select id="otpl" style="width:auto">' + S.store.templates.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === (o.status === 'new' ? 'order_received' : o.status) ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select><button class="btn" id="ocopy" type="button">Copy email</button></div><div class="pre" id="omail" style="margin-top:12px"></div></div></div>' +
      '<div><div class="card"><h3>Customer</h3><div class="kv"><div>Name</div><div>' + esc(o.customer.name) + '</div><div>Email</div><div>' + (o.customer.email ? '<a href="mailto:' + esc(o.customer.email) + '">' + esc(o.customer.email) + '</a>' : '<span class="muted">None</span>') + '</div><div>Phone</div><div>' + (esc(o.customer.phone) || '<span class="muted">None</span>') + '</div><div>Ship to</div><div>' + (a.address1 ? esc(a.address1) + (a.address2 ? '<br>' + esc(a.address2) : '') + '<br>' + esc(a.city) + ', ' + esc(a.state) + ' ' + esc(a.zip) : '<span class="muted">No address</span>') + '</div><div>Paid with</div><div>' + (esc(o.payment) || '<span class="muted">Not set</span>') + '</div></div></div>' +
      '<div class="card"><h3>Notes</h3><form id="onotes"><label class="sr" for="on">Notes</label><textarea id="on" name="notes">' + esc(o.notes) + '</textarea><button class="btn sm" type="submit" style="margin-top:8px">Save notes</button></form></div>' +
      '<div class="card"><h3>Timeline</h3><ul class="timeline">' + o.events.slice().reverse().map(function (e) { return '<li>' + esc(e.text) + '<br><span class="muted">' + when(e.at) + '</span></li>'; }).join('') + '</ul></div></div></div>';
    var mail = function () { var t = S.store.templates.filter(function (x) { return x.id === $('#otpl').value; })[0], m = fillTemplate(t, o); $('#omail').textContent = 'Subject: ' + m.subject + '\n\n' + m.body; };
    mail(); $('#otpl').onchange = mail;
    $('#ocopy').onclick = function () { navigator.clipboard.writeText($('#omail').textContent).then(function () { toast('Email copied.'); }, function () { toast('Could not copy. Select the text and copy it by hand.'); }); };
    if ($('#onext')) $('#onext').onclick = function () { update({ status: next }, 'Marked ' + next + '.'); };
    if ($('#opaid')) $('#opaid').onclick = function () { update({ paid: !o.paid }, o.paid ? 'Marked not paid.' : 'Marked paid.'); };
    if ($('#ocancel')) $('#ocancel').onclick = function () { if (confirm('Cancel ' + o.number + '? Its books go back in stock. A cancelled order cannot be reopened.')) update({ status: 'cancelled' }, 'Order cancelled.'); };
    if ($('#odel')) $('#odel').onclick = function () {
      if (BE) return deleteOrders([o.number], function () { location.hash = '#/orders'; });
      if (confirm('Delete ' + o.number + ' for good? This cannot be undone.')) post('/api/order/delete', { number: o.number }).then(reload).then(function () { toast('Order deleted.'); location.hash = '#/orders'; }).catch(fail);
    };
    $('#otrack').onsubmit = function (e) { e.preventDefault(); update(formData(this), 'Tracking saved.'); };
    $('#onotes').onsubmit = function (e) { e.preventDefault(); update(formData(this), 'Notes saved.'); };
    if ($('#oprint')) $('#oprint').onclick = function () {
      $('#printArea').innerHTML = '<div class="slip"><img src="logo.svg" alt=""><h1>' + esc(S.store.settings.store_name) + '</h1><p>Packing slip, order ' + esc(o.number) + ', ' + day(o.created) + '</p><div class="box"><strong>Ship to</strong><br>' + esc(o.customer.name) + '<br>' + esc(a.address1) + (a.address2 ? '<br>' + esc(a.address2) : '') + '<br>' + esc(a.city) + ', ' + esc(a.state) + ' ' + esc(a.zip) + '</div><table><thead><tr><th>SKU</th><th>Book</th><th>Qty</th></tr></thead><tbody>' + o.items.map(function (i) { return '<tr><td>' + esc(i.sku) + '</td><td>' + esc(i.title) + '</td><td>' + i.qty + '</td></tr>'; }).join('') + '</tbody></table><p>' + esc(S.store.settings.slip_note) + '</p></div>';
      window.print();
    };
  }

  /* ---------- Books ---------- */
  var bookFilter = { q: '', show: '', shown: 100 };
  var RES = window.JJPlan.RESEARCH;
  var BOOK_FIELDS = ['n', 's', 'i', 'g', 'gr', 'e', 'sg', 'p', 'st', 'sku', 'c', 'pq', 'k', 'im', 't', 'b', 'd'].concat(RES.map(function (d) { return d.k; }));
  function has(v) { return v !== undefined && v !== null && v !== ''; }
  function researchForm(b) {
    return '<fieldset class="research"><legend>Pricing research <span class="muted">private, never shown to customers</span></legend><div class="form2">' + RES.map(function (d) {
      if (d.kind === 'market') return select(d.label, d.k, b[d.k] || '', [['', 'Not set'], 'Hot', 'Steady', 'In decline']);
      if (d.kind === 'date') return field(d.label + (d.k === 'pd' ? ' (set to today when the price or research changes)' : ''), d.k, b[d.k] || '', 'type="date"');
      return field(d.label + (d.kind === 'money' ? ' ($)' : ''), d.k, has(b[d.k]) ? b[d.k] : '', d.kind === 'money' ? 'inputmode="decimal"' : 'inputmode="numeric"');
    }).join('') + '</div><p class="muted" id="rsum"></p></fieldset>';
  }
  /* Shows your asking price against your own numbers. It does not suggest a price. */
  function researchSummary(form) {
    var f = formData(form), p = parseFloat(String(f.p).replace(/[$,]/g, '')), out = [];
    [['gl', 'GPA last sale'], ['ga', 'the 90 day average'], ['eb', 'the cheapest on eBay']].forEach(function (r) {
      var v = parseFloat(String(f[r[0]]).replace(/[$,]/g, ''));
      if (p > 0 && v > 0) { var pct = Math.round((p - v) / v * 100); out.push(pct === 0 ? 'the same as ' + r[1] : Math.abs(pct) + '% ' + (pct > 0 ? 'above ' : 'below ') + r[1]); }
    });
    $('#rsum').textContent = out.length ? 'Your price is ' + out.join(', ') + '.' : '';
  }
  function bookForm(b) {
    return '<div class="form2"><div class="wide">' + field('Title (leave empty on a new book to build it from the details)', 'n', b.n) + '</div>' + field('Series', 's', b.s) + field('Issue', 'i', b.i) + field('Grade', 'g', b.g, 'inputmode="decimal"') + select('Grader', 'gr', b.gr, [['', 'None'], 'CGC', 'CBCS', 'PSA']) +
      select('Era', 'e', b.e, [['', 'None'], 'Golden', 'Silver', 'Bronze', 'Copper', 'Modern']) + field('Signatures', 'sg', b.sg, 'inputmode="numeric"') + field('Price ($)', 'p', b.p, 'inputmode="decimal" required') + field('Stock (0 means sold)', 'st', b.st, 'inputmode="numeric" required') +
      field('SKU', 'sku', b.sku) + field('Cert number', 'c', b.c) + field('Page quality', 'pq', b.pq) + field('Types, separated with |', 't', (b.t || []).join(' | ')) + '<div class="wide">' + field('Key note', 'k', b.k) + field('Photo address, or a file such as img/uploads/2465.jpg', 'im', b.im) + '<label>Product page bullet points, one per line<textarea name="b">' + esc((b.b || []).join('\n')) + '</textarea></label><label>Description, shown on the book\'s page exactly as written<textarea name="d" rows="8">' + esc(b.d || '') + '</textarea></label></div></div>' + researchForm(b);
  }
  function books() {
    $('#topActions').innerHTML = '<button class="btn primary sm" id="badd" type="button">Add a book</button>';
    view.innerHTML = '<div class="filters"><label class="sr" for="bq2">Search books</label><input id="bq2" class="grow" type="search" placeholder="Search title, series, SKU or cert number" value="' + esc(bookFilter.q) + '"><label class="sr" for="bs">Show</label><select id="bs">' + [['', 'All books'], ['in', 'In stock'], ['out', 'Sold'], ['nophoto', 'No photo'], ['nograde', 'No grade'], ['nodesc', 'No description'], ['noresearch', 'Never priced'], ['stale', 'Priced over 90 days ago'], ['hot', 'Market: Hot'], ['decline', 'Market: In decline']].map(function (o) { return '<option value="' + o[0] + '"' + (bookFilter.show === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select><a class="btn" href="/api/export.csv">Download CSV</a></div><p class="muted" id="bcount" aria-live="polite"></p><div class="card"><div class="tw"><table class="t"><thead><tr><th>Photo</th><th>SKU</th><th>Book</th><th class="hide-m">Grade</th><th class="hide-m">Era</th><th class="num">Price</th><th class="hide-m">Market</th><th class="hide-m">Priced</th><th class="num">Stock</th><th><span class="sr">Edit</span></th></tr></thead><tbody id="brows"></tbody></table></div><div class="row" style="margin-top:12px"><button class="btn" id="bmore" type="button" hidden>Show 100 more</button></div></div>';
    var draw = function () {
      var q = bookFilter.q.trim().toLowerCase(), f = bookFilter.show, staleDay = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
      var list = S.books.filter(function (b) { return !(f === 'in' && !(b.st > 0)) && !(f === 'out' && b.st > 0) && !(f === 'nophoto' && b.im) && !(f === 'nograde' && b.g) && !(f === 'nodesc' && b.d) && !(f === 'noresearch' && b.pd) && !(f === 'stale' && !(b.pd && b.pd < staleDay)) && !(f === 'hot' && b.tr !== 'Hot') && !(f === 'decline' && b.tr !== 'In decline') && (!q || (b.n + ' ' + b.s + ' ' + b.sku + ' ' + b.c).toLowerCase().indexOf(q) >= 0); });
      $('#bcount').textContent = list.length + (list.length === 1 ? ' book' : ' books') + (list.length > bookFilter.shown ? ', showing the first ' + bookFilter.shown : '');
      $('#brows').innerHTML = list.slice(0, bookFilter.shown).map(function (b) { var src = b.th || b.im; return '<tr><td>' + (src ? '<img class="thumb" loading="lazy" alt="" width="36" height="58" src="' + esc(img(src)) + '">' : '<span class="muted">None</span>') + '</td><td>' + esc(b.sku) + '</td><td>' + esc(b.n) + '</td><td class="hide-m nowrap">' + esc(b.g) + ' ' + esc(b.gr) + '</td><td class="hide-m">' + esc(b.e) + '</td><td class="num">' + usd(b.p) + '</td><td class="hide-m nowrap">' + esc(b.tr || '') + '</td><td class="hide-m nowrap">' + esc(b.pd || '') + '</td><td class="num">' + (b.st > 0 ? b.st : badge('sold')) + '</td><td><button class="btn sm" type="button" data-edit="' + b.id + '" aria-label="Edit ' + esc(b.n) + '">Edit</button></td></tr>'; }).join('') || '<tr><td colspan="10">No books match.</td></tr>';
      $('#bmore').hidden = list.length <= bookFilter.shown;
      $$('[data-edit]', view).forEach(function (btn) { btn.onclick = function () { editBook(S.books.filter(function (b) { return b.id === Number(btn.getAttribute('data-edit')); })[0], draw); }; });
    };
    $('#bq2').oninput = function () { bookFilter.q = this.value; bookFilter.shown = 100; draw(); };
    $('#bs').onchange = function () { bookFilter.show = this.value; bookFilter.shown = 100; draw(); };
    $('#bmore').onclick = function () { bookFilter.shown += 100; draw(); };
    $('#badd').onclick = function () { editBook(null, draw); };
    draw();
  }
  function editBook(book, done) {
    var b = book || { n: '', s: '', i: '', g: '', gr: 'CGC', e: '', sg: 0, p: '', st: 1, sku: '', c: '', pq: '', k: '', im: '', t: [], b: [] };
    openDlg('<h2>' + (book ? 'Edit book' : 'Add a book') + '</h2><form id="bf">' + bookForm(b) + '<p class="banner bad" id="berr" hidden></p><div class="row"><button class="btn primary" type="submit">Save book</button><button class="btn" type="button" data-close>Cancel</button></div></form>');
    $('#bf').oninput = function () { researchSummary(this); }; researchSummary($('#bf'));
    $('#bf').onsubmit = function (e) {
      e.preventDefault();
      var fields = {}, f = formData(this); BOOK_FIELDS.forEach(function (k) { fields[k] = f[k]; });
      (book ? post('/api/book', { id: book.id, fields: fields }) : post('/api/book/create', { fields: fields })).then(function (d) {
        if (book) Object.assign(book, d.book); else S.books.push(d.book);
        dlg.close(); toast('Saved ' + d.book.n.slice(0, 50)); done();
      }).catch(function (err) { $('#berr').textContent = err.message; $('#berr').hidden = false; });
    };
  }

  /* ---------- Bulk upload (CSV) ---------- */
  var NAMES = { n: 'title', s: 'series', i: 'issue', g: 'grade', gr: 'grader', e: 'era', t: 'types', sg: 'signatures', k: 'key', p: 'price', st: 'stock', im: 'image', th: 'thumb', c: 'cert', pq: 'pages', b: 'notes', d: 'description', gl: 'GPA last sale', gd: 'GPA last sale date', ga: 'GPA 90 day average', ct: 'census total', cg: 'census at grade', ch: 'census higher', eb: 'cheapest on eBay', ed: 'eBay checked', tr: 'market', pd: 'last priced' };
  function dropZone(id, label, accept, multiple) {
    return '<div class="drop" id="' + id + '"><p>Drop ' + label + ' here, or</p><label class="btn primary" for="' + id + 'f">Choose ' + label + '</label><input id="' + id + 'f" type="file" class="sr" accept="' + accept + '"' + (multiple ? ' multiple' : '') + '><p class="muted" id="' + id + 'n" style="margin:12px auto 0"></p></div>';
  }
  function bindDrop(id, onFiles) {
    var drop = $('#' + id);
    ['dragenter', 'dragover'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { onFiles([].slice.call(e.dataTransfer.files)); });
    $('#' + id + 'f').onchange = function () { onFiles([].slice.call(this.files)); this.value = ''; };
  }
  function upload() {
    var csvText = '', last = null;
    view.innerHTML = '<p>Add or change many books at once from a spreadsheet saved as CSV. Upload the photos under Photos first and each book finds its own photo. Grade, grader, era, types, signatures and key note are read from the title when the sheet leaves them out. Nothing is saved until you have seen the check results and pressed Save.</p>' +
      '<div class="card"><h2>1. Get your file ready</h2><p>One book per line. Books are matched by <strong>SKU</strong>: a SKU already in the catalog is updated, a new SKU is added. When updating, empty cells are left alone, so a file with only <code>sku</code> and <code>price</code> changes prices and nothing else.</p><div class="row"><a class="btn" href="/api/template.csv">Download blank template</a><a class="btn" href="/api/export.csv">Download current catalog to edit</a></div>' +
      '<details style="margin-top:14px"><summary><strong>Columns you can use</strong></summary><div class="tw"><table class="t"><tbody>' + [['sku', 'Your item number. Used to match books.'], ['title', 'Full listing title. Leave empty and it is built from series, issue, grade, grader and key.'], ['series, issue', 'For example Amazing Spider-Man and 300.'], ['grade, grader', 'For example 9.8 and CGC, CBCS or PSA.'], ['era', 'Golden, Silver, Bronze, Copper or Modern.'], ['types', 'Separate with | such as First appearance | Signature series. Signature series puts the book under Yellow label.'], ['signatures', 'How many signatures, 0 if none.'], ['key', 'One line on why the book matters.'], ['price, stock', 'Price in dollars. Stock is 1 for available, 0 for sold. New books default to 1.'], ['image', 'The photo file name, such as hulk181.jpg, for a photo uploaded under Photos. A full web address also works. Leave it empty and the photo is found by SKU (2465.jpg) or by series and issue (incredible-hulk-181.jpg).'], ['year', 'Cover year. Used to work out the era when there is no era column.'], ['categories or tags', 'Any mix of era and type words, such as Bronze, Signed, Newsstand, Variant. They are sorted into era and types for you.'], ['cert, pages', 'Cert number and page quality, such as White.'], ['notes', 'Extra bullet points for the product page, separated with |.'], ['description', 'Your written description for the book, kept exactly as typed.'], ['gpa_last, gpa_last_date, gpa_90', 'GPA last sale, its date, and the 90 day average. Private.'], ['census_total, census_grade, census_higher', 'Census counts. Private.'], ['ebay_low, ebay_checked', 'Cheapest on eBay fully shipped, and the date you checked. Private.'], ['market', 'Hot, Steady or In decline. Private.'], ['priced_on', 'Date you last priced the book. Filled in with today when a price changes and this is empty. Private.']].map(function (r) { return '<tr><td class="nowrap"><strong>' + r[0] + '</strong></td><td>' + r[1] + '</td></tr>'; }).join('') + '</tbody></table></div></details></div>' +
      '<div class="card"><h2>2. Choose the file</h2>' + dropZone('cd', 'a CSV file', '.csv,text/csv,text/plain', false) + '<details style="margin-top:12px"><summary>Or paste rows copied from a spreadsheet</summary><label class="sr" for="paste">CSV text</label><textarea id="paste" class="mono" style="margin-top:8px" placeholder="sku,series,issue,grade,grader,price"></textarea></details><label class="check" style="margin-top:12px"><input type="checkbox" id="upd" checked>Update books that are already in the catalog</label><button class="btn primary" id="check" type="button">Check the file</button></div><div id="result" aria-live="polite"></div>';
    bindDrop('cd', function (files) { var file = files[0]; if (!file) return; var r = new FileReader(); r.onload = function () { csvText = String(r.result); $('#cdn').textContent = file.name + ' is ready. Press Check the file.'; $('#paste').value = ''; }; r.readAsText(file); });
    var show = function (v) { return Array.isArray(v) ? v.join(' | ') : String(v); };
    var report = function (r, saved) {
      if (r.fatal) { $('#result').innerHTML = '<p class="banner bad">' + esc(r.fatal) + '</p>'; return; }
      var c = r.counts, will = c.new + c.update, order = { error: 0, new: 1, update: 2, skip: 3, same: 4 }, label = { new: 'added', update: 'update', same: 'same', skip: 'skip', error: 'error' }, text = { new: 'New', update: 'Update', same: 'No change', skip: 'Skipped', error: 'Problem' };
      var rows = r.rows.slice().sort(function (a, b) { return order[a.action] - order[b.action] || a.line - b.line; });
      $('#result').innerHTML = (saved ? '<p class="banner ok">Saved. ' + c.new + ' added and ' + c.update + ' updated. The catalog now has ' + r.total + ' books. A copy from before this upload is in the backups folder.</p><div class="row" style="margin-bottom:14px"><a class="btn" href="/shop.html" target="_blank" rel="noopener">See the local shop</a></div>'
        : '<p class="banner ' + (c.error ? 'bad' : 'ok') + '">Checked, nothing saved yet. ' + c.new + ' new, ' + c.update + ' to update, ' + c.same + ' with no change, ' + c.skip + ' skipped, ' + c.error + ' with a problem.</p><div class="row" style="margin-bottom:14px"><button class="btn primary" id="apply" type="button"' + (will ? '' : ' disabled') + '>Save ' + will + (will === 1 ? ' book' : ' books') + ' to the catalog</button>' + (c.error ? '<span>Lines with a problem are left out. Fix them in the file and upload it again.</span>' : '') + '</div>') +
        (r.unknownColumns.length ? '<p>These columns are not used and were ignored: <strong>' + esc(r.unknownColumns.join(', ')) + '</strong>.</p>' : '') +
        '<div class="card"><div class="tw"><table class="t"><thead><tr><th class="num">Line</th><th>Result</th><th>SKU</th><th>Book</th><th>Details</th></tr></thead><tbody>' + rows.slice(0, 500).map(function (x) { return '<tr><td class="num">' + x.line + '</td><td><span class="badge b-' + label[x.action] + '">' + text[x.action] + '</span></td><td>' + esc(x.sku) + '</td><td>' + esc(x.title) + '</td><td>' + x.changes.map(function (ch) { return esc(NAMES[ch.field] || ch.field) + ': ' + (esc(show(ch.from)) || 'empty') + ' &rarr; <strong>' + esc(show(ch.to)) + '</strong>'; }).concat(x.notes.map(esc)).join('<br>') + '</td></tr>'; }).join('') + '</tbody></table></div>' + (rows.length > 500 ? '<p class="muted">Showing the first 500 of ' + rows.length + ' lines, problems first.</p>' : '') + '</div>';
      if ($('#apply')) $('#apply').onclick = function () { this.disabled = true; run(true); };
    };
    var run = function (apply) {
      var payload = apply ? last : { csv: $('#paste').value.trim() || csvText, update: $('#upd').checked };
      if (!payload || !payload.csv) { $('#result').innerHTML = '<p class="banner bad">Choose a CSV file or paste some rows first.</p>'; return; }
      last = payload;
      post('/api/csv', { csv: payload.csv, update: payload.update, apply: apply }).then(function (r) {
        report(r, apply && r.saved);
        if (apply && r.saved) { csvText = ''; last = null; $('#cdn').textContent = ''; return reload(); }
      }).then(function () { $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' }); }).catch(function (err) { $('#result').innerHTML = '<p class="banner bad">' + esc(err.message) + '</p>'; });
    };
    $('#check').onclick = function () { run(false); };
  }

  /* ---------- Photos (mass upload) ---------- */
  function media() {
    view.innerHTML = '<p>Upload many photos at once. A photo whose file name starts with a book\'s SKU is attached to that book: <code>2465.jpg</code>, <code>2465-front.jpg</code> and <code>2465_hulk.png</code> all go to SKU 2465. A name made of the series and issue, such as <code>incredible-hulk-181.jpg</code>, also works. Photos for books that are not in the catalog yet wait here, and the CSV upload picks them up when it adds those books.</p>' +
      '<div class="card">' + dropZone('md', 'photos', 'image/jpeg,image/png,image/webp', true) + '<label class="check" style="margin-top:12px"><input type="checkbox" id="mattach" checked>Attach each photo to the book with the matching SKU</label><label class="check"><input type="checkbox" id="mover">Replace the photo on books that already have one</label><p class="muted" style="margin:8px 0 0">JPG, PNG or WebP, up to 15 MB each. Uploading a file with the same name replaces the old file.</p></div>' +
      '<div id="mresult" aria-live="polite"></div><div class="card"><div class="row" style="margin-bottom:12px"><h2 style="margin:0" class="grow">Uploaded photos</h2><label class="sr" for="mq">Search photos</label><input id="mq" type="search" placeholder="Search file name" style="width:auto"></div><div class="media" id="mgrid"></div></div>';
    var files = [];
    var draw = function () {
      var q = $('#mq').value.trim().toLowerCase(), list = files.filter(function (f) { return !q || f.file.toLowerCase().indexOf(q) >= 0; });
      $('#mgrid').innerHTML = list.slice(0, 300).map(function (f) { return '<figure><img loading="lazy" alt="" src="' + esc(img(f.url)) + '?v=' + encodeURIComponent(f.at) + '"><strong>' + esc(f.file) + '</strong><span class="muted">' + (f.used.length ? 'Used by SKU ' + esc(f.used.map(function (u) { return u.sku; }).join(', ')) : 'Not attached to a book') + '</span><div class="row"><button class="btn sm" type="button" data-copy="' + esc(f.url) + '">Copy path</button>' + (f.used.length ? '' : '<button class="btn sm danger" type="button" data-del="' + esc(f.file) + '">Delete</button>') + '</div></figure>'; }).join('') || '<p class="muted">No photos uploaded yet.</p>';
      $$('[data-copy]', view).forEach(function (b) { b.onclick = function () { navigator.clipboard.writeText(b.getAttribute('data-copy')).then(function () { toast('Path copied. Paste it into a book\'s photo field or a CSV image column.'); }); }; });
      $$('[data-del]', view).forEach(function (b) { b.onclick = function () { if (confirm('Delete ' + b.getAttribute('data-del') + '?')) post('/api/media/delete', { file: b.getAttribute('data-del') }).then(function (d) { files = d.files; draw(); toast('Photo deleted.'); }).catch(fail); }; });
    };
    var refresh = function () { return get('/api/media').then(function (d) { files = d.files; draw(); }); };
    $('#mq').oninput = draw;
    bindDrop('md', function (picked) {
      if (!picked.length) return;
      var attach = $('#mattach').checked, over = $('#mover').checked, done = [], i = 0;
      var paint = function (finished) {
        var att = done.filter(function (d) { return d.attached; }).length, bad = done.filter(function (d) { return d.error; }).length;
        $('#mresult').innerHTML = '<p class="banner ' + (finished ? (bad ? 'bad' : 'ok') : 'info') + '">' + (finished ? 'Finished. ' : 'Uploading ' + Math.min(i + 1, picked.length) + ' of ' + picked.length + '. ') + (done.length - bad) + ' uploaded, ' + att + ' attached to a book, ' + bad + ' failed.</p>' +
          (done.length ? '<div class="card"><div class="tw"><table class="t"><thead><tr><th>File</th><th>Result</th><th>Details</th></tr></thead><tbody>' + done.map(function (d) { return '<tr><td>' + esc(d.name) + '</td><td>' + (d.error ? '<span class="badge b-error">Failed</span>' : d.attached ? '<span class="badge b-added">Attached</span>' : '<span class="badge b-skip">Uploaded</span>') + '</td><td>' + esc(d.error || (d.attached ? d.attached.n : d.note) || '') + '</td></tr>'; }).join('') + '</tbody></table></div></div>' : '');
      };
      var next = function () {
        if (i >= picked.length) { paint(true); return reload().then(refresh); }
        var file = picked[i]; paint(false);
        (BE ? BE.upload(file, attach, over) : fetch('/api/media/upload?name=' + encodeURIComponent(file.name) + '&attach=' + (attach ? 1 : 0) + '&overwrite=' + (over ? 1 : 0), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-JJ-Admin': '1' }, body: file })
          .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Upload failed.'); return j; }); }))
          .then(function (j) { j.name = file.name; done.push(j); }, function (err) { done.push({ name: file.name, error: err.message }); })
          .then(function () { i++; next(); });
      };
      next();
    });
    refresh();
  }

  /* ---------- Trending ---------- */
  function trending() {
    var t = S.trending;
    view.innerHTML = '<div class="card"><p>Paste this week\'s hot list, one book per line, such as <code>Amazing Spider-Man #300</code>. In-stock books that match show in the Trending row on the homepage.</p>' + (t.sample ? '<p class="banner info">This is still the sample list made for the preview.</p>' : t.updated ? '<p class="muted">Last saved ' + esc(t.updated) + '.</p>' : '') + '<label class="sr" for="trend">Hot list</label><textarea id="trend" class="mono" style="min-height:260px">' + esc((t.list || []).join('\n')) + '</textarea><div class="row" style="margin-top:12px"><button class="btn primary" id="tsave" type="button">Save list</button><a class="btn" href="/shop.html?trending=1" target="_blank" rel="noopener">See matches on the local site</a></div></div>';
    $('#tsave').onclick = function () { post('/api/trending', { text: $('#trend').value }).then(reload).then(function () { toast('Trending list saved.'); trending(); }).catch(fail); };
  }

  /* ---------- Customers, subscribers, messages ---------- */
  function listView(cfg) {
    var q = '';
    view.innerHTML = '<div class="filters"><label class="sr" for="lq">Search</label><input id="lq" class="grow" type="search" placeholder="Search"><button class="btn primary" id="ladd" type="button">' + cfg.addLabel + '</button>' + (cfg.extra || '') + '<button class="btn" id="lexp" type="button">Download CSV</button></div><div class="card" id="lbody"></div>';
    var save = function (op, item) { return post('/api/collection', { name: cfg.name, op: op, item: item }).then(function (d) { S.store[cfg.name] = d.list; draw(); }); };
    var edit = function (item) {
      openDlg('<h2>' + (item ? 'Edit' : cfg.addLabel) + '</h2><form id="lf">' + cfg.form(item || {}) + '<p class="banner bad" id="lerr" hidden></p><div class="row"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-close>Cancel</button>' + (item && cfg.canDelete !== false ? '<button class="btn danger" type="button" id="ldel">Delete</button>' : '') + '</div></form>');
      var bad = function (err) { $('#lerr').textContent = err.message; $('#lerr').hidden = false; };
      $('#lf').onsubmit = function (e) { e.preventDefault(); var data = formData(this); if (item) data.id = item.id; save('upsert', data).then(function () { dlg.close(); toast('Saved.'); }).catch(bad); };
      if ($('#ldel')) $('#ldel').onclick = function () { if (confirm('Delete this for good?')) save('delete', { id: item.id }).then(function () { dlg.close(); toast('Deleted.'); }).catch(bad); };
    };
    var draw = function () {
      var list = S.store[cfg.name].filter(function (x) { return !q || JSON.stringify(x).toLowerCase().indexOf(q) >= 0; });
      $('#lbody').innerHTML = list.length ? '<div class="tw"><table class="t"><thead><tr>' + cfg.head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + list.map(function (x) { return '<tr class="click" tabindex="0" data-id="' + esc(x.id) + '">' + cfg.row(x).map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">' + (S.store[cfg.name].length ? 'Nothing matches.' : cfg.empty) + '</p>';
      $$('[data-id]', view).forEach(function (tr) { var go = function () { edit(S.store[cfg.name].filter(function (x) { return x.id === tr.getAttribute('data-id'); })[0]); }; tr.onclick = go; tr.onkeydown = function (e) { if (e.key === 'Enter') go(); }; });
    };
    $('#lq').oninput = function () { q = this.value.trim().toLowerCase(); draw(); };
    $('#ladd').onclick = function () { edit(null); };
    $('#lexp').onclick = function () { download('judesjunk-' + cfg.name + '.csv', [csvLine(cfg.csvHead)].concat(S.store[cfg.name].map(function (x) { return csvLine(cfg.csvRow(x)); })).join('\r\n')); };
    if (cfg.bind) cfg.bind(draw);
    draw();
  }
  function customers() {
    var spent = function (c) { return S.store.orders.filter(function (o) { return o.customer_id === c.id && o.status !== 'cancelled'; }); };
    listView({ name: 'customers', addLabel: 'Add customer', empty: 'No customers yet. They are added when you create an order, or you can add one by hand.',
      head: ['Name', 'Email', 'Phone', 'Orders', 'Spent', 'Since'],
      row: function (c) { var o = spent(c); return ['<strong>' + esc(c.name) + '</strong>', esc(c.email), esc(c.phone), o.length, usd(o.reduce(function (s, x) { return s + x.total; }, 0)), day(c.created)]; },
      form: function (c) { return '<div class="form2">' + field('Name', 'name', c.name, 'required') + field('Email', 'email', c.email, 'type="email"') + field('Phone', 'phone', c.phone) + '<label class="wide">Notes, such as want list or favourite characters<textarea name="notes">' + esc(c.notes) + '</textarea></label></div>'; },
      csvHead: ['name', 'email', 'phone', 'orders', 'spent', 'notes'], csvRow: function (c) { var o = spent(c); return [c.name, c.email, c.phone, o.length, o.reduce(function (s, x) { return s + x.total; }, 0), c.notes]; } });
  }
  function subscribers() {
    listView({ name: 'subscribers', addLabel: 'Add subscriber', empty: 'No subscribers yet. Add them one at a time or paste a list.',
      extra: '<button class="btn" id="simp" type="button">Paste a list</button>',
      head: ['Email', 'Name', 'Source', 'Status', 'Added'],
      row: function (s) { return ['<strong>' + esc(s.email) + '</strong>', esc(s.name), esc(s.source), badge(s.status), day(s.created)]; },
      form: function (s) { return '<div class="form2">' + field('Email', 'email', s.email, 'type="email" required') + field('Name', 'name', s.name) + field('Source, such as Whatnot or a show', 'source', s.source) + select('Status', 'status', s.status || 'subscribed', ['subscribed', 'unsubscribed']) + '</div>'; },
      csvHead: ['email', 'name', 'source', 'status', 'added'], csvRow: function (s) { return [s.email, s.name, s.source, s.status, (s.created || '').slice(0, 10)]; },
      bind: function (draw) {
        $('#simp').onclick = function () {
          openDlg('<h2>Paste a list of emails</h2><p>Paste emails in any layout: one per line, separated with commas, or copied from a spreadsheet. Addresses already on the list are skipped.</p><form id="sf"><label class="sr" for="st">Emails</label><textarea id="st" name="text" class="mono" style="min-height:220px"></textarea><div class="row" style="margin-top:12px"><button class="btn primary" type="submit">Add them</button><button class="btn" type="button" data-close>Cancel</button></div></form>');
          $('#sf').onsubmit = function (e) { e.preventDefault(); post('/api/subscribers/import', formData(this)).then(function (d) { S.store.subscribers = d.list; dlg.close(); draw(); toast(d.added + ' added, ' + (d.found - d.added) + ' already on the list.'); }).catch(fail); };
        };
      } });
  }
  function messages() {
    listView({ name: 'messages', addLabel: 'Log a message', empty: 'No messages logged. The local site has no contact form yet, so log messages here by hand to keep track of them.',
      head: ['From', 'Topic', 'Message', 'Status', 'Date'],
      row: function (m) { return ['<strong>' + esc(m.name) + '</strong><br><span class="muted">' + esc(m.email) + '</span>', esc(m.topic), esc(String(m.message || '').slice(0, 90)), badge(m.status), day(m.created)]; },
      form: function (m) { return '<div class="form2">' + field('From', 'name', m.name, 'required') + field('Email', 'email', m.email) + field('Topic', 'topic', m.topic) + select('Status', 'status', m.status || 'open', ['open', 'handled']) + '<label class="wide">Message<textarea name="message">' + esc(m.message) + '</textarea></label></div>'; },
      csvHead: ['from', 'email', 'topic', 'message', 'status', 'date'], csvRow: function (m) { return [m.name, m.email, m.topic, m.message, m.status, (m.created || '').slice(0, 10)]; } });
  }

  /* ---------- Email templates ---------- */
  function emails() {
    var sample = S.store.orders[0] || { number: S.store.settings.order_prefix + '1001', customer: { name: 'Sample Customer' }, total: 2494.99, carrier: 'USPS', tracking: '9400 1000 0000 0000 0000 00', items: [{ title: 'Amazing Spider-Man #300 9.8 CGC', price: 2494.99 }] };
    view.innerHTML = '<p>Wording for the emails you send about an order. This admin does not send email: open an order, pick a template and copy it into your own email. Use <code>{{name}}</code>, <code>{{order_number}}</code>, <code>{{items}}</code>, <code>{{total}}</code>, <code>{{carrier}}</code>, <code>{{tracking}}</code> and <code>{{store_name}}</code>.</p><div class="grid g2"><div class="card"><form id="ef"><label>Template<select name="id">' + S.store.templates.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>'; }).join('') + '</select></label><label>Subject<input name="subject"></label><label>Message<textarea name="body" style="min-height:300px"></textarea></label><button class="btn primary" type="submit">Save template</button></form></div><div class="card"><h2>Preview</h2><div class="pre" id="eprev"></div></div></div>';
    var f = $('#ef');
    var prev = function () { var m = fillTemplate({ subject: f.elements.subject.value, body: f.elements.body.value }, sample); $('#eprev').textContent = 'Subject: ' + m.subject + '\n\n' + m.body; };
    var load = function () { var t = S.store.templates.filter(function (x) { return x.id === f.elements.id.value; })[0]; f.elements.subject.value = t.subject; f.elements.body.value = t.body; prev(); };
    f.elements.id.onchange = load; f.elements.subject.oninput = prev; f.elements.body.oninput = prev;
    f.onsubmit = function (e) { e.preventDefault(); var d = formData(f); post('/api/collection', { name: 'templates', op: 'upsert', item: d }).then(function (r) { S.store.templates = r.list; toast('Template saved.'); }).catch(fail); };
    load();
  }

  /* ---------- Settings ---------- */
  function settings() {
    var s = S.store.settings;
    view.innerHTML = '<form id="sf2"><div class="grid g2"><div class="card"><h2>Store</h2>' + field('Store name', 'store_name', s.store_name) + field('Contact email', 'email', s.email, 'type="email"') + field('Phone', 'phone', s.phone) + field('City and state', 'city', s.city) + '<h2 style="margin-top:18px">Orders</h2><div class="form2">' + field('Order number prefix', 'order_prefix', s.order_prefix) + field('Next order number', 'next_order', s.next_order, 'inputmode="numeric"') + field('Usual shipping charge ($)', 'shipping_flat', s.shipping_flat, 'inputmode="decimal"') + '</div><label>Note printed on packing slips<textarea name="slip_note">' + esc(s.slip_note) + '</textarea></label></div>' +
      '<div class="card"><h2>Social profiles</h2><p class="muted">Kept here for reference. The header and footer links on the local site are set when the site is built, so changing these does not change the site yet.</p>' + [['facebook', 'Facebook shop'], ['facebook_profile', 'Facebook, Jude'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['x', 'X'], ['whatnot', 'Whatnot'], ['vinted', 'Vinted']].map(function (k) { return field(k[1], k[0], s[k[0]], 'type="url"'); }).join('') + '</div></div><button class="btn primary" type="submit">Save settings</button></form>' +
      '<div class="card" style="margin-top:18px"><h2>Admins</h2><div id="admins"></div><form id="invf" class="row" style="margin-top:12px"><label class="sr" for="invu">Username or email for the new admin</label><input id="invu" name="user" class="grow" required placeholder="' + (BE ? 'Email address of the new admin' : 'Username or email for the new admin') + '" autocapitalize="none"><button class="btn" type="submit">Invite admin</button></form><p class="muted" style="margin-top:10px">' + (BE ? 'Add the new admin\'s email here, then send them the address of this page. They choose Create your password, enter that email, and pick their own password.' : 'An invite makes a link that works once, for 48 hours. The new admin opens it and chooses their own password. The link only opens where this admin can be reached, which today means this computer.') + '</p></div>' +
      '<div class="card" style="margin-top:18px"><h2>Change password</h2><form id="pf" class="form2"><label>Current password<input name="current" type="password" required autocomplete="current-password"></label><span></span><label>New password, at least 10 characters<input name="password" type="password" required autocomplete="new-password"></label><label>New password again<input name="again" type="password" required autocomplete="new-password"></label><div class="wide"><button class="btn" type="submit">Change password</button></div></form></div>' +
      (BE ? '<div class="card" style="margin-top:18px"><h2>Where everything is kept</h2><p>Books, photos, orders, customers and settings are kept in the Jude\'s Junk online database. Only signed-in admins can read or change them.</p></div>' : '') +
      '<div class="card" style="margin-top:18px"' + (BE ? ' hidden' : '') + '><h2>Where everything is kept</h2><div class="kv"><div>Books</div><div><code>catalog.json</code> in the local site folder. A dated copy is saved in <code>judesjunk-admin/backups</code> before every change, newest 30 kept.</div><div>Photos</div><div><code>img/uploads</code> in the local site folder.</div><div>Orders and lists</div><div><code>judesjunk-admin/data/store.json</code>: orders, customers, subscribers, messages, templates and these settings.</div><div>Sign-in</div><div><code>judesjunk-admin/data/auth.json</code>. The password itself is not stored, only a scrambled check value. If you forget it, delete that file and start the admin again to choose a new one.</div></div></div>';
    var drawAdmins = function (d) {
      $('#admins').innerHTML = '<div class="tw"><table class="t"><thead><tr><th>Admin</th><th>Status</th><th><span class="sr">Actions</span></th></tr></thead><tbody>' + d.admins.map(function (a) { return '<tr><td><strong>' + esc(a.user) + '</strong>' + (a.user === S.user ? ' (you)' : '') + '</td><td>' + badge('active') + ' since ' + day(a.created) + '</td><td>' + (a.user === S.user ? '' : '<button class="btn sm danger" type="button" data-rmadmin="' + esc(a.user) + '">Remove</button>') + '</td></tr>'; }).join('') +
        d.invites.map(function (i) { return '<tr><td><strong>' + esc(i.user) + '</strong></td><td>' + badge('invited') + ' link good until ' + when(i.expires) + '</td><td><div class="row"><button class="btn sm" type="button" data-copyinv="' + esc(i.token) + '">Copy invite link</button><button class="btn sm danger" type="button" data-revoke="' + esc(i.token) + '">Cancel invite</button></div></td></tr>'; }).join('') + '</tbody></table></div>';
      $$('[data-copyinv]', view).forEach(function (b) { b.onclick = function () { navigator.clipboard.writeText(location.origin + '/admin/?invite=' + b.getAttribute('data-copyinv')).then(function () { toast('Invite link copied.'); }, function () { toast('Could not copy the link.'); }); }; });
      $$('[data-revoke]', view).forEach(function (b) { b.onclick = function () { post('/api/auth/revoke', { token: b.getAttribute('data-revoke') }).then(drawAdmins).catch(fail); }; });
      $$('[data-rmadmin]', view).forEach(function (b) { b.onclick = function () { if (confirm('Remove ' + b.getAttribute('data-rmadmin') + '? They are signed out and can no longer sign in.')) post('/api/auth/remove', { user: b.getAttribute('data-rmadmin') }).then(drawAdmins).catch(fail); }; });
    };
    get('/api/auth/admins').then(drawAdmins);
    $('#invf').onsubmit = function (e) { e.preventDefault(); var form = this; post('/api/auth/invite', formData(form)).then(function (d) { form.reset(); drawAdmins(d); toast(d.message || 'Invite made. Copy the link and send it to them.'); }).catch(fail); };
    $('#pf').onsubmit = function (e) { e.preventDefault(); var f = formData(this), form = this; if (f.password !== f.again) return toast('The two new passwords do not match.'); post('/api/auth/password', { current: f.current, password: f.password }).then(function () { form.reset(); toast('Password changed.'); }).catch(fail); };
    $('#sf2').onsubmit = function (e) { e.preventDefault(); post('/api/settings', { settings: formData(this) }).then(function (d) { S.store.settings = d.settings; toast('Settings saved.'); }).catch(fail); };
  }

  /* ---------- Router ---------- */
  var ROUTES = { dashboard: [dashboard, 'Dashboard'], orders: [orders, 'Orders'], books: [books, 'Books'], upload: [upload, 'Bulk upload (CSV)'], media: [media, 'Photos'], trending: [trending, 'Trending this week'], customers: [customers, 'Customers'], subscribers: [subscribers, 'Subscribers'], messages: [messages, 'Messages'], emails: [emails, 'Email templates'], settings: [settings, 'Settings'] };
  function route() {
    var parts = location.hash.replace(/^#\/?/, '').split('/'), r = ROUTES[parts[0]] ? parts[0] : 'dashboard';
    $$('#sidebar nav a').forEach(function (a) { var on = a.getAttribute('data-r') === r; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('#pageTitle').textContent = r === 'orders' && parts[1] ? (parts[1] === 'new' ? 'New order' : 'Order ' + decodeURIComponent(parts[1])) : ROUTES[r][1];
    document.title = $('#pageTitle').textContent + ' · CapraFlo Commerce · Jude\'s Junk';
    $('#topActions').innerHTML = '';
    $('#sidebar').classList.remove('open');
    ROUTES[r][0](parts[1]);
    window.scrollTo(0, 0);
  }
  if (BE) { var sf = $('.side-foot span'); if (sf) sf.textContent = 'Online admin. Changes here are saved for every admin.'; var sl = $('.side-foot a'); if (sl) sl.textContent = 'Open the site'; }
  $('#menuBtn').onclick = function () { $('#sidebar').classList.toggle('open'); };
  $('#themeBtn').onclick = function () { var dark = document.documentElement.getAttribute('data-theme') === 'dark'; if (dark) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', 'dark'); localStorage.setItem('jj_admin_theme', dark ? 'light' : 'dark'); };
  window.addEventListener('hashchange', route);
  /* ---------- Sign-in ---------- */
  var setupMode = false, inviteToken = new URLSearchParams(location.search).get('invite');
  function showLogin(setup, invite) {
    setupMode = setup || !!invite;
    if (BE) { $('#loginUser').previousSibling.textContent = 'Email'; $('#loginUser').type = 'email'; $('#loginSwitch').hidden = false; $('#loginSwitch').textContent = setupMode ? 'I already have a password' : 'First time? Create your password'; }
    $('#login').hidden = false;
    $('#loginTitle').textContent = setup ? 'Create your sign-in' : 'Sign in';
    $('#loginHelp').textContent = BE ? (setupMode ? 'Enter the email address you were invited with and choose a password of at least 10 characters.' : '') : invite ? 'You have been invited as an admin. Choose a password of at least 10 characters.' : setup ? 'First time here. Choose a username and a password of at least 10 characters. They are kept on this computer only.' : '';
    if (invite) { $('#loginTitle').textContent = 'Accept your invite'; $('#loginUser').value = invite.user; $('#loginUser').readOnly = true; } else $('#loginUser').readOnly = false;
    $('#loginAgainWrap').hidden = !setupMode;
    $('#loginPass').setAttribute('autocomplete', setupMode ? 'new-password' : 'current-password');
    $('#loginBtn').textContent = setupMode ? 'Create sign-in' : 'Sign in';
    $('#loginMsg').textContent = '';
    $('#loginPass').value = ''; $('#loginAgain').value = '';
    (invite ? $('#loginPass') : $('#loginUser')).focus();
  }
  function start() {
    $('#login').hidden = true; document.getElementById('app').hidden = false;
    var g = !!(BE && BE.isGuest()); $('#guestBar').hidden = !g; $('#logoutBtn').textContent = g ? 'Leave guest view' : 'Sign out';
    return reload().then(route).catch(function (err) { if (!$('#login').hidden) return; view.innerHTML = '<p class="banner bad">Could not load the catalog: ' + esc(err.message) + '</p>'; });
  }
  $('#loginForm').onsubmit = function (e) {
    e.preventDefault();
    var f = formData(this);
    if (setupMode && f.password !== f.again) { $('#loginMsg').textContent = 'The two passwords do not match.'; return; }
    var acting = inviteToken && $('#loginUser').readOnly;
    post(acting ? '/api/auth/accept' : setupMode ? '/api/auth/setup' : '/api/auth/login', { user: f.user, password: f.password, token: inviteToken }).then(function (d) { S.user = d.user; if (acting) { inviteToken = null; history.replaceState(null, '', '/admin/'); } return start(); }).catch(function (err) { $('#loginMsg').textContent = err.message; });
  };
  $('#loginSwitch').onclick = function () { showLogin(!setupMode); };
  $('#loginGuest').hidden = !BE;
  $('#loginGuest').onclick = function () { post('/api/auth/guest', {}).then(function (d) { S.user = d.user; return start(); }).catch(function (err) { $('#loginMsg').textContent = err.message; }); };
  $('#logoutBtn').onclick = function () { post('/api/auth/logout', {}).then(function () { signedOut(); }).catch(fail); };
  (BE ? BE.ready.then(function () { return BE.call('GET', '/api/auth/state'); }) : fetch('/api/auth/state' + (inviteToken ? '?invite=' + encodeURIComponent(inviteToken) : '')).then(function (r) { return r.json(); })).then(function (s) {
    S.user = s.user;
    if (s.invite && s.invite.user) return showLogin(false, s.invite);
    if (s.signedIn) return start();
    showLogin(s.setup);
    if (s.invite && s.invite.expired) $('#loginMsg').textContent = 'That invite link has been used or has run out. Ask for a new one.';
  }).catch(function (e) { $('#login').hidden = false; $('#loginMsg').textContent = e.message; });
})();
