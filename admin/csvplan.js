/*
 * Catalog rules shared by the local admin (server.js) and the hosted admin (in the browser):
 * reading CSV files, working out grade / era / types from a title, matching photos, and planning an upload.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JJPlan = factory();
})(typeof self !== 'undefined' ? self : this, function () {
const path = {
  basename: function (p, ext) { var b = String(p).split(/[\\/]/).pop(); return ext && b.slice(-ext.length) === ext ? b.slice(0, -ext.length) : b; },
  extname: function (p) { var m = String(p).split(/[\\/]/).pop().match(/\.[^.]*$/); return m ? m[0] : ''; },
};
const ERAS = { golden: 'Golden', silver: 'Silver', bronze: 'Bronze', copper: 'Copper', modern: 'Modern' };

const GRADERS = ['CGC', 'CBCS', 'PSA'];

/* Column names people actually type, mapped to one name each. */
const ALIASES = {
  sku: 'sku', 'item number': 'sku', 'item #': 'sku', 'stock number': 'sku',
  id: 'id',
  title: 'title', name: 'title', 'product name': 'title',
  series: 'series', 'series title': 'series', comic: 'series',
  issue: 'issue', 'issue number': 'issue', 'issue #': 'issue', '#': 'issue',
  grade: 'grade',
  grader: 'grader', 'grading company': 'grader', company: 'grader',
  era: 'era', age: 'era',
  types: 'types', type: 'types', 'book type': 'types', 'book types': 'types',
  signatures: 'signatures', sigs: 'signatures', 'number of signatures': 'signatures', signed: 'signatures',
  key: 'key', 'key note': 'key', 'key notes': 'key',
  price: 'price', 'regular price': 'price',
  stock: 'stock', qty: 'stock', quantity: 'stock', 'in stock': 'stock',
  image: 'image', photo: 'image', 'image url': 'image', images: 'image',
  thumb: 'thumb', thumbnail: 'thumb',
  cert: 'cert', 'cert number': 'cert', 'cert #': 'cert', certification: 'cert',
  pages: 'pages', 'page quality': 'pages',
  notes: 'notes', bullets: 'notes', details: 'notes',
  description: 'description', 'listing description': 'description', 'write up': 'description', writeup: 'description',
  'gpa last': 'gpa_last', 'gpa last sale': 'gpa_last', 'last sale': 'gpa_last',
  'gpa last date': 'gpa_last_date', 'gpa last sale date': 'gpa_last_date', 'last sale date': 'gpa_last_date',
  'gpa 90': 'gpa_90', 'gpa 90 day': 'gpa_90', 'gpa 90 day average': 'gpa_90', 'gpa 90 day avg': 'gpa_90', '90 day average': 'gpa_90', '90 day avg': 'gpa_90',
  'census total': 'census_total', census: 'census_total',
  'census grade': 'census_grade', 'census at grade': 'census_grade', 'census this grade': 'census_grade',
  'census higher': 'census_higher', 'higher grades': 'census_higher',
  'ebay low': 'ebay_low', 'ebay cheapest': 'ebay_low', 'cheapest ebay': 'ebay_low', 'ebay lowest': 'ebay_low',
  'ebay checked': 'ebay_checked', 'ebay date': 'ebay_checked',
  market: 'market', trend: 'market',
  'priced on': 'priced_on', 'last priced': 'priced_on', 'date priced': 'priced_on',
  year: 'year', 'cover year': 'year', 'publication year': 'year',
  categories: 'cats', category: 'cats', tags: 'cats', tag: 'cats', labels: 'cats',
};

const COLUMNS = ['sku', 'title', 'series', 'issue', 'grade', 'grader', 'era', 'types', 'signatures', 'key', 'price', 'stock', 'image', 'thumb', 'cert', 'pages', 'notes', 'description', 'gpa_last', 'gpa_last_date', 'gpa_90', 'census_total', 'census_grade', 'census_higher', 'ebay_low', 'ebay_checked', 'market', 'priced_on'];

/*
 * Pricing research kept with each book. These are private to the admin: they never go into the public catalog file.
 * gl GPA last sale, gd its date, ga GPA 90 day average, ct census total, cg census at this grade, ch census higher,
 * eb cheapest on eBay fully shipped, ed date eBay was checked, tr market call, pd date last priced.
 */
const RESEARCH = [
  { k: 'gl', col: 'gpa_last', kind: 'money', label: 'GPA last sale' },
  { k: 'gd', col: 'gpa_last_date', kind: 'date', label: 'GPA last sale date' },
  { k: 'ga', col: 'gpa_90', kind: 'money', label: 'GPA 90 day average' },
  { k: 'ct', col: 'census_total', kind: 'count', label: 'Census total' },
  { k: 'cg', col: 'census_grade', kind: 'count', label: 'Census at this grade' },
  { k: 'ch', col: 'census_higher', kind: 'count', label: 'Census higher' },
  { k: 'eb', col: 'ebay_low', kind: 'money', label: 'Cheapest on eBay, shipped' },
  { k: 'ed', col: 'ebay_checked', kind: 'date', label: 'eBay checked on' },
  { k: 'tr', col: 'market', kind: 'market', label: 'Market' },
  { k: 'pd', col: 'priced_on', kind: 'date', label: 'Last priced on' },
];
const MARKETS = { hot: 'Hot', rising: 'Hot', up: 'Hot', steady: 'Steady', stable: 'Steady', flat: 'Steady', decline: 'In decline', declining: 'In decline', 'in decline': 'In decline', down: 'In decline', cooling: 'In decline', cold: 'In decline' };
function isoDate(v) {
  v = String(v).trim();
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) { const us = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/); if (us) m = [0, us[3].length === 2 ? '20' + us[3] : us[3], us[1], us[2]]; }
  if (!m) { const d = new Date(v); if (isNaN(d) || !/[a-z]/i.test(v)) return null; m = [0, d.getFullYear(), d.getMonth() + 1, d.getDate()]; }
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
/* Reads one research value as typed. Returns { value } or { error }. An empty value clears the field. */
function readResearch(def, raw) {
  const v = String(raw === null || raw === undefined ? '' : raw).trim();
  if (v === '') return { value: '' };
  if (def.kind === 'money') { const n = money(v); return isNaN(n) || n < 0 ? { error: def.label + ' is not a dollar amount.' } : { value: n }; }
  if (def.kind === 'count') { const n = Number(v.replace(/,/g, '')); return !Number.isInteger(n) || n < 0 ? { error: def.label + ' should be a whole number.' } : { value: n }; }
  if (def.kind === 'date') { const d = isoDate(v); return d ? { value: d } : { error: def.label + ' is not a date. Use 2026-12-10 or 12/10/2026.' }; }
  const mk = MARKETS[v.toLowerCase()]; return mk ? { value: mk } : { error: 'Market should be Hot, Steady or In decline.' };
}
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

/* CSV reader: quoted cells, commas inside quotes, line breaks inside quotes, comma / semicolon / tab files. */
function parseCsv(text) {
  text = String(text).replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const delim = [',', ';', '\t'].sort(function (a, b) { return first.split(b).length - first.split(a).length; })[0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ''; }); });
}

/* Works out the comic details a listing title already states, so the file does not have to repeat them. */
function eraOfYear(y) {
  y = Number(y);
  if (!(y >= 1930 && y <= 2100)) return '';
  return y <= 1955 ? 'Golden' : y <= 1969 ? 'Silver' : y <= 1984 ? 'Bronze' : y <= 1991 ? 'Copper' : 'Modern';
}

function readTitle(name) {
  const out = { types: [] };
  const gm = name.match(/\b(10(?:\.0)?|[0-9]\.[0-9])\s+(?:[A-Za-z!]+\s+){0,3}?(CGC|CBCS|PSA)\b/i) || name.match(/\b(CGC|CBCS|PSA)\s*(10(?:\.0)?|[0-9]\.[0-9])\b/i);
  if (gm) { const first = /^[0-9]/.test(gm[1]); out.g = Number(first ? gm[1] : gm[2]).toFixed(1); out.gr = (first ? gm[2] : gm[1]).toUpperCase(); }
  const km = name.match(/KEY:?\s*[-\u2013]?\s*(.*)$/i);
  if (km && km[1].trim()) out.k = km[1].trim();
  const signed = /\bSS\b|signed|signature|sketch/i.test(name);
  if (signed) { out.types.push('Signature series'); const sx = name.match(/\b(\d)X\b/i); out.sg = sx ? Number(sx[1]) : 1; }
  if (/news\s?s?tand/i.test(name)) out.types.push('Newsstand');
  if (/double cover/i.test(name)) out.types.push('Double cover');
  if (/foreign|canadian|german|dutch|pence/i.test(name)) out.types.push('Foreign edition');
  if (/variant|\b1:\d+|ratio|exclusive/i.test(name)) out.types.push('Variant');
  if (/1st (full |cameo |cover )?app/i.test(name)) out.types.push('First appearance');
  if (/2nd print|second print|reprint|3rd print/i.test(name)) out.types.push('Later print');
  const ym = name.match(/\b(19[3-9]\d|20[0-4]\d)\b/);
  if (ym) out.year = ym[1];
  return out;
}

/* Category and tag words from a spreadsheet, sorted into era and book types. */

const CAT_TYPES = [[/^sign|^ss$|signature/i, 'Signature series'], [/newsstand/i, 'Newsstand'], [/double/i, 'Double cover'], [/foreign|canadian|international/i, 'Foreign edition'], [/variant/i, 'Variant'], [/first app|1st app|^key/i, 'First appearance'], [/print|reprint/i, 'Later print'], [/^mag/i, 'Magazine'], [/^ind(y|ie)/i, 'Indie']];

function readCats(text) {
  const out = { era: '', types: [] };
  String(text).split(/\s*[|,;>\/]\s*/).map(function (c) { return c.trim(); }).filter(Boolean).forEach(function (c) {
    const era = ERAS[c.toLowerCase().replace(/\s*age$/, '')];
    if (era) { out.era = era; return; }
    if (/^(comics?|comic books?|graded|slabs?|uncategori[sz]ed|all|shop|books?)$/i.test(c)) return;
    const hit = CAT_TYPES.filter(function (t) { return t[0].test(c); })[0];
    const type = hit ? hit[1] : c;
    if (out.types.indexOf(type) < 0) out.types.push(type);
  });
  return out;
}

function flat(v) { return String(v || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ''); }

function money(v) {
  const n = Number(String(v).replace(/[$,\s]/g, ''));
  return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

function splitList(v) {
  v = String(v);
  /* Semicolons only separate items when nothing else does, so a bullet may contain one. */
  return v.split(/[|\n]/.test(v) ? /\s*\|\s*|\r?\n/ : /\s*;\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
}

/*
 * Checks a CSV against the catalog and works out what each line would do.
 * Returns the report and the catalog as it would be afterwards. Saves nothing.
 */
function planCsv(text, books, opts) {
  const table = parseCsv(text);
  const report = { rows: [], counts: { new: 0, update: 0, same: 0, skip: 0, error: 0 }, unknownColumns: [], columns: [] };
  if (table.length < 2) {
    report.fatal = 'This file has no book rows. The first line must be the column names and each line after it one book.';
    return { report: report, books: books };
  }
  const header = table[0].map(function (h) {
    const k = h.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    if (!ALIASES[k] && k) report.unknownColumns.push(h.trim());
    return ALIASES[k] || null;
  });
  report.columns = header.filter(Boolean);
  if (header.indexOf('sku') < 0 && header.indexOf('title') < 0 && header.indexOf('series') < 0) {
    report.fatal = 'No usable columns found. The file needs at least a "sku" column, or "title", or "series" and "issue".';
    return { report: report, books: books };
  }
  const next = books.map(function (b) { return Object.assign({}, b); });
  const bySku = {}, byId = {};
  next.forEach(function (b) { if (b.sku) bySku[String(b.sku).trim().toLowerCase()] = b; byId[b.id] = b; });
  const media = opts.media || [];
  const taken = {};
  next.forEach(function (b) { if (b.im) taken[b.im] = 1; });
  /* Finds the uploaded photo for a book: by the file name the sheet gives, then by SKU, then by series and issue. */
  const findPhoto = function (asked, sku, set, out) {
    const pick = opts.photoUrl || function (f) { return 'img/uploads/' + f; };
    if (asked) {
      const want = path.basename(asked).toLowerCase(), stem = want.replace(/\.(jpe?g|png|webp)$/, '');
      const hit = media.filter(function (f) { const l = f.toLowerCase(); return l === want || l.replace(/\.[a-z]+$/, '') === stem; })[0];
      if (hit) return pick(hit);
      out.notes.push('Photo "' + asked + '" is not in Photos yet. Upload it there, then upload this file again.');
      return '';
    }
    let hit = sku ? media.filter(function (f) { return skuOfFile(f) === sku.toLowerCase(); })[0] : null;
    if (!hit && set.s && set.i) {
      const a = flat(set.s) + flat(set.i), b = a + flat(set.g);
      hit = media.filter(function (f) { const n = flat(f.replace(/\.[a-z]+$/i, '')); return (n === a || n === b) && !taken[pick(f)]; })[0];
    }
    if (hit) { out.notes.push('Photo matched automatically: ' + hit + '.'); return pick(hit); }
    return '';
  };
  let maxId = next.reduce(function (m, b) { return Math.max(m, Number(b.id) || 0); }, 0);
  const seen = {};

  table.slice(1).forEach(function (cells, idx) {
    const r = {};
    header.forEach(function (name, i) { if (name && r[name] === undefined) r[name] = (cells[i] || '').trim(); });
    const out = { line: idx + 2, sku: r.sku || '', title: '', action: '', notes: [], changes: [] };
    const fail = function (msg) { out.action = 'error'; out.notes.push(msg); report.counts.error++; report.rows.push(out); };
    const skuKey = (r.sku || '').toLowerCase();
    if (skuKey) {
      if (seen[skuKey]) return fail('SKU ' + r.sku + ' is also on line ' + seen[skuKey] + '. Only the first one is used.');
      seen[skuKey] = out.line;
    }
    let book = (skuKey && bySku[skuKey]) || (r.id && byId[Number(r.id)]) || null;
    const isNew = !book;

    /* Read and check each cell. Empty cells are ignored, so an update only changes what the file fills in. */
    const set = {};
    if (r.title) set.n = r.title;
    if (r.series) set.s = r.series;
    if (r.issue) set.i = r.issue.replace(/^#/, '');
    if (r.grade) {
      const g = Number(r.grade);
      if (!isFinite(g) || g < 0.5 || g > 10) return fail('Grade "' + r.grade + '" is not a number between 0.5 and 10.');
      set.g = g.toFixed(1);
    }
    if (r.grader) {
      const g = r.grader.toUpperCase();
      if (GRADERS.indexOf(g) < 0) out.notes.push('Grader "' + r.grader + '" is not CGC, CBCS or PSA. Kept as typed.');
      set.gr = GRADERS.indexOf(g) < 0 ? r.grader : g;
    }
    if (r.era) {
      const e = ERAS[r.era.toLowerCase().replace(/\s*age$/, '').trim()];
      if (!e) return fail('Era "' + r.era + '" is not Golden, Silver, Bronze, Copper or Modern.');
      set.e = e;
    }
    if (r.types) set.t = splitList(r.types);
    if (r.signatures) {
      const n = /^(yes|y|true)$/i.test(r.signatures) ? 1 : /^(no|n|false)$/i.test(r.signatures) ? 0 : Number(r.signatures);
      if (!Number.isInteger(n) || n < 0) return fail('Signatures "' + r.signatures + '" should be a whole number, such as 0 or 2.');
      set.sg = n;
    }
    if (r.key) set.k = r.key;
    if (r.price) {
      const p = money(r.price);
      if (isNaN(p) || p < 0) return fail('Price "' + r.price + '" is not a number.');
      set.p = p;
    }
    if (r.stock) {
      const n = Number(r.stock);
      if (!Number.isInteger(n) || n < 0) return fail('Stock "' + r.stock + '" should be a whole number, such as 1 or 0.');
      set.st = n;
    }
    if (r.image) {
      if (/^https?:\/\/|^img\//i.test(r.image)) set.im = r.image;
      else { const found = findPhoto(r.image, '', set, out); if (found) set.im = found; }
    }
    if (r.thumb) set.th = r.thumb;
    if (r.cert) set.c = r.cert.replace(/\D/g, '');
    if (r.pages) set.pq = r.pages;
    if (r.notes) set.b = splitList(r.notes);
    if (r.description) set.d = r.description.replace(/\r\n/g, '\n');
    let badResearch = '';
    RESEARCH.forEach(function (def) {
      if (!r[def.col]) return;
      const got = readResearch(def, r[def.col]);
      if (got.error) badResearch = badResearch || got.error; else set[def.k] = got.value;
    });
    if (badResearch) return fail(badResearch);
    const cats = r.cats ? readCats(r.cats) : { era: '', types: [] };
    if (!set.e && cats.era) set.e = cats.era;
    if (!set.e && r.year && eraOfYear(r.year)) set.e = eraOfYear(r.year);
    if (cats.types.length) set.t = (set.t || []).concat(cats.types.filter(function (t) { return (set.t || []).indexOf(t) < 0; }));

    if (isNew) {
      if (!set.n && set.s && set.i) {
        set.n = set.s + ' #' + set.i + (set.g ? ' ' + set.g : '') + (set.gr ? ' ' + set.gr : '') + (set.k ? ' KEY: ' + set.k : '');
      }
      if (set.n && (!set.s || !set.i)) {
        const m = set.n.match(/^(.*?)\s+#\s*([\w.\-\/]+)/);
        if (m) { if (!set.s) set.s = m[1]; if (!set.i) set.i = m[2]; }
      }
      if (!set.n) return fail('A new book needs a title, or a series and issue.');
      /* Fill in whatever the sheet left out from the title, and say so. */
      const seen2 = readTitle(set.n), auto = [];
      if (!set.g && seen2.g) { set.g = seen2.g; auto.push('grade ' + set.g); }
      if (!set.gr && seen2.gr) { set.gr = seen2.gr; auto.push('grader ' + set.gr); }
      if (!set.k && seen2.k) { set.k = seen2.k; auto.push('key note'); }
      if (set.sg === undefined && seen2.sg) { set.sg = seen2.sg; auto.push(set.sg + (set.sg === 1 ? ' signature' : ' signatures')); }
      const addTypes = seen2.types.filter(function (t) { return (set.t || []).indexOf(t) < 0; });
      if (set.sg > 0 && (set.t || []).concat(addTypes).indexOf('Signature series') < 0) addTypes.push('Signature series');
      if (addTypes.length) { set.t = (set.t || []).concat(addTypes); auto.push('types ' + addTypes.join(', ')); }
      if (!set.e && seen2.year) { set.e = eraOfYear(seen2.year); if (set.e) auto.push('era ' + set.e + ' from the year ' + seen2.year); }
      if (!set.e && set.s && set.i) {
        const twin = next.filter(function (b) { return b.e && flat(b.s) === flat(set.s) && String(b.i) === String(set.i); })[0];
        if (twin) { set.e = twin.e; auto.push('era ' + set.e + ' from another copy in the catalog'); }
      }
      if (!set.im) { const found = findPhoto('', r.sku || '', set, out); if (found) set.im = found; }
      if (auto.length) out.notes.unshift('Filled in from the title: ' + auto.join('; ') + '.');
      if (!set.e) out.notes.push('No era. Add an era or year column, or set it on the book afterwards.');
      if (set.p === undefined) return fail('A new book needs a price.');
      if (!r.sku) out.notes.push('No SKU, so this line is always added as a new book. Uploading the file twice would add it twice.');
      if (!set.im && !r.image) out.notes.push('No photo yet. Upload one named ' + (r.sku ? r.sku + '.jpg' : 'with the SKU') + ' under Photos and it attaches itself.');
      if (!set.g) out.notes.push('No grade.');
      book = { id: ++maxId, n: '', s: '', i: '', g: '', gr: '', e: '', t: [], sg: 0, k: '', p: 0, st: 1, sku: r.sku || '', im: '', th: '', b: [], c: '', pq: '' };
      if (set.pd === undefined && RESEARCH.some(function (def) { return set[def.k] !== undefined; })) set.pd = today();
      Object.assign(book, set);
      if (!book.th) book.th = book.im;
      if (book.im) taken[book.im] = 1;
      if (book.sg > 0 && book.t.indexOf('Signature series') < 0) out.notes.push('Has signatures but the type is not "Signature series", so it will not show under Yellow label.');
      next.push(book);
      if (skuKey) bySku[skuKey] = book;
      out.action = 'new';
      report.counts.new++;
    } else if (!opts.update) {
      out.action = 'skip';
      out.notes.push('Already in the catalog. Tick "Update books that are already in the catalog" to change it.');
      report.counts.skip++;
    } else {
      if (!book.im && !set.im) { const found = findPhoto('', book.sku || '', { s: book.s, i: book.i, g: book.g }, out); if (found) { set.im = found; set.th = found; } }
      if (set.im && !set.th && r.image) set.th = set.im;
      if (set.pd === undefined && set.p !== undefined && set.p !== book.p) set.pd = today();
      Object.keys(set).forEach(function (k) {
        if (JSON.stringify(book[k]) !== JSON.stringify(set[k])) {
          out.changes.push({ field: k, from: book[k], to: set[k] });
          book[k] = set[k];
        }
      });
      out.action = out.changes.length ? 'update' : 'same';
      report.counts[out.action]++;
    }
    out.title = book.n;
    out.sku = book.sku || '';
    report.rows.push(out);
  });
  return { report: report, books: next };
}

function csvCell(v) {
  v = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

function toCsv(books) {
  const lines = [COLUMNS.join(',')];
  books.forEach(function (b) {
    lines.push([b.sku, b.n, b.s, b.i, b.g, b.gr, b.e, (b.t || []).join(' | '), b.sg, b.k, b.p, b.st, b.im, b.th, b.c, b.pq, (b.b || []).join(' | '), b.d].concat(RESEARCH.map(function (def) { return b[def.k]; })).map(csvCell).join(','));
  });
  return '﻿' + lines.join('\r\n') + '\r\n';
}

const TEMPLATE = '﻿' + [
  COLUMNS.join(','),
  '3001,,Incredible Hulk,181,9.4,CGC,Bronze,First appearance,0,1st full app of Wolverine!,8994.99,1,hulk181.jpg,,4043283001,White,1st full app of Wolverine | Herb Trimpe cover and art,"Your written description goes here, exactly as you want it on the page.",8500,2026-11-28,8720,13500,912,2204,8650,2026-12-09,Hot,2026-12-10',
  '3002,Amazing Spider-Man #300 9.8 CGC SS Signed by Todd McFarlane KEY: 1st full app of Venom!,,,,,Copper,,,,2494.99,1,,,,White,,,,,,,,,,,,',
].join('\r\n') + '\r\n';

/* "2465.jpg", "2465-front.jpg" and "2465_hulk181.png" all belong to SKU 2465. */
function skuOfFile(name) {
  const m = path.basename(name, path.extname(name)).match(/^([A-Za-z0-9]+)(?=$|[\s._\-(])/);
  return m ? m[1].toLowerCase() : '';
}

return { RESEARCH: RESEARCH, readResearch: readResearch, today: today, ERAS: ERAS, GRADERS: GRADERS, COLUMNS: COLUMNS, TEMPLATE: TEMPLATE, parseCsv: parseCsv, planCsv: planCsv, toCsv: toCsv, csvCell: csvCell, money: money, splitList: splitList, flat: flat, skuOfFile: skuOfFile, eraOfYear: eraOfYear, readTitle: readTitle, readCats: readCats };
});
