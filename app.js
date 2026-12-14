'use strict';
/*
  Przed/Po – aplikacja dla mechanika.
  Zdjęcie części PRZED demontażem + zdjęcie samej części PO demontażu.
  Wszystko zapisuje się tylko w telefonie (IndexedDB = wbudowana baza danych przeglądarki).
*/

// ================= Pomocnicze =================
const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const today = () => new Date().toISOString().slice(0, 10);
const PHOTO_KEYS = ['before', 'after', 'fasteners'];
const COLORS = ['#ff3b30', '#ffd60a', '#32d74b', '#0a84ff', '#ffffff'];

let urls = [];
function blobUrl(b) { if (!b) return ''; const u = URL.createObjectURL(b); urls.push(u); return u; }
function freeUrls() { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; }

function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

function ask(title, msg, buttons) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="dialog"><h2>${esc(title)}</h2><p>${esc(msg)}</p><div class="dialog-btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
    d.addEventListener('click', e => {
      const b = e.target.closest('button[data-i]');
      if (b) { d.remove(); res(buttons[b.dataset.i].value); }
      else if (e.target === d) { d.remove(); res(null); }
    });
    document.body.appendChild(d);
  });
}
const confirmDel = what => ask('Usunąć?', `${what} – zostanie trwale usunięte z telefonu. Tego nie da się cofnąć.`,
  [{ label: 'Usuń', value: true, cls: 'danger' }, { label: 'Anuluj', value: false }]);

const carName = c => {
  const n = [c.make, c.model].filter(Boolean).join(' ') || c.plate || 'Auto bez nazwy';
  return n + (c.year ? ` (${c.year})` : '');
};
const plAuto = n => n === 1 ? 'auto' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? 'auta' : 'aut';
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const nextStep = parts => parts.reduce((m, p) => Math.max(m, p.step || 0), 0) + 1;
const newPart = (carId, step) => ({ id: uid(), carId, step, name: `Część ${step}`, group: '', notes: '', before: null, after: null, fasteners: null, shapes: [], mounted: false, created: Date.now(), updated: Date.now() });

// ================= Baza danych (IndexedDB) =================
let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('przed-po', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('cars', { keyPath: 'id' });
      d.createObjectStore('parts', { keyPath: 'id' }).createIndex('carId', 'carId');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode); let out;
    const r = fn(t.objectStore(store));
    if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out);
    t.onerror = t.onabort = () => rej(t.error);
  });
}
const put = (st, o) => tx(st, 'readwrite', s => s.put(o));
const get = (st, id) => tx(st, 'readonly', s => s.get(id));
const del = (st, id) => tx(st, 'readwrite', s => s.delete(id));
const all = st => tx(st, 'readonly', s => s.getAll());
const partsOf = carId => tx('parts', 'readonly', s => s.index('carId').getAll(carId));
async function touchCar(id) { const c = await get('cars', id); if (c) { c.updated = Date.now(); await put('cars', c); } }
async function deleteCar(id) { for (const p of await partsOf(id)) await del('parts', p.id); await del('cars', id); }

// ================= Zdjęcia =================
function pickPhoto(camera) {
  return new Promise(res => {
    const inp = $('#pick'); inp.value = '';
    if (camera) inp.setAttribute('capture', 'environment'); else inp.removeAttribute('capture');
    inp.onchange = () => res(inp.files[0] || null);
    inp.oncancel = () => res(null);
    inp.click();
  });
}
// Zmniejsza zdjęcie do JPG o dłuższym boku max 1000 px
async function resizeImage(file, max = 1000, q = 0.82) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
  const k = Math.min(1, max / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  if (src.close) src.close();
  return new Promise(r => c.toBlob(r, 'image/jpeg', q));
}
async function getPhoto(camera) {
  const f = await pickPhoto(camera); if (!f) return null;
  try { return await resizeImage(f); } catch { toast('Nie udało się wczytać zdjęcia'); return null; }
}

// Rysowanie zaznaczeń (współrzędne zapisane jako 0–1, więc pasują do każdej wielkości zdjęcia)
function drawShapes(ctx, shapes, W, H) {
  const lw = Math.max(3, Math.round(Math.max(W, H) * 0.007));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of shapes || []) {
    const P = s.pts.map(([x, y]) => [x * W, y * H]);
    const stroke = path => {
      ctx.save(); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = lw + 4; path(); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = s.c; ctx.lineWidth = lw; path(); ctx.stroke();
    };
    if (s.t === 'pen' && P.length > 1) {
      stroke(() => { ctx.beginPath(); ctx.moveTo(...P[0]); for (const p of P.slice(1)) ctx.lineTo(...p); });
    } else if (s.t === 'circle' && P.length > 1) {
      const [a, b] = P;
      stroke(() => { ctx.beginPath(); ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(Math.abs(b[0] - a[0]) / 2, 2), Math.max(Math.abs(b[1] - a[1]) / 2, 2), 0, 0, Math.PI * 2); });
    } else if (s.t === 'arrow' && P.length > 1) {
      const [a, b] = P, ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = lw * 5;
      stroke(() => {
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b);
        ctx.moveTo(b[0] - hl * Math.cos(ang - 0.45), b[1] - hl * Math.sin(ang - 0.45)); ctx.lineTo(...b);
        ctx.lineTo(b[0] - hl * Math.cos(ang + 0.45), b[1] - hl * Math.sin(ang + 0.45));
      });
    } else if (s.t === 'text') {
      const fs = Math.round(Math.max(W, H) * 0.045);
      ctx.font = `bold ${fs}px system-ui, sans-serif`; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, fs / 5); ctx.strokeStyle = 'rgba(0,0,0,.85)';
      ctx.strokeText(s.text, P[0][0], P[0][1]); ctx.fillStyle = s.c; ctx.fillText(s.text, P[0][0], P[0][1]);
    }
  }
}
async function annotatedCanvas(blob, shapes) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0); drawShapes(ctx, shapes, c.width, c.height);
  if (bmp.close) bmp.close();
  return c;
}

// Edytor zaznaczeń na zdjęciu PRZED
async function annotate(blob, shapes) {
  shapes = JSON.parse(JSON.stringify(shapes || []));
  const bmp = await createImageBitmap(blob);
  return new Promise(res => {
    const m = document.createElement('div'); m.className = 'editor';
    m.innerHTML = `
      <div class="ed-tools">
        <button data-tool="arrow" class="on">➜ Strzałka</button><button data-tool="circle">◯ Kółko</button>
        <button data-tool="pen">✎ Pisak</button><button data-tool="text">T Tekst</button>
      </div>
      <div class="ed-colors">${COLORS.map((c, i) => `<button data-color="${c}" style="background:${c}" class="${i ? '' : 'on'}" aria-label="kolor ${c}"></button>`).join('')}
        <button data-act="undo">↶ Cofnij</button><button data-act="clear">Wyczyść</button></div>
      <div class="ed-stage"><canvas></canvas></div>
      <div class="ed-foot"><button class="btn" data-act="cancel">Anuluj</button><button class="btn primary" data-act="save">Zapisz zaznaczenia</button></div>`;
    document.body.appendChild(m);
    const cv = $('canvas', m), ctx = cv.getContext('2d');
    cv.width = bmp.width; cv.height = bmp.height;
    let tool = 'arrow', color = COLORS[0], cur = null;
    const redraw = () => { ctx.drawImage(bmp, 0, 0); drawShapes(ctx, cur ? [...shapes, cur] : shapes, cv.width, cv.height); };
    redraw();
    const pos = e => {
      const r = cv.getBoundingClientRect(), cl = v => Math.round(Math.min(1, Math.max(0, v)) * 1e4) / 1e4;
      return [cl((e.clientX - r.left) / r.width), cl((e.clientY - r.top) / r.height)];
    };
    cv.addEventListener('pointerdown', e => {
      e.preventDefault(); const p = pos(e);
      if (tool === 'text') {
        const t = prompt('Tekst na zdjęciu (np. „tu wtyczka”):');
        if (t && t.trim()) { shapes.push({ t: 'text', c: color, pts: [p], text: t.trim() }); redraw(); }
        return;
      }
      cv.setPointerCapture(e.pointerId);
      cur = { t: tool, c: color, pts: tool === 'pen' ? [p] : [p, p] }; redraw();
    });
    cv.addEventListener('pointermove', e => {
      if (!cur) return; const p = pos(e);
      if (cur.t === 'pen') cur.pts.push(p); else cur.pts[1] = p;
      redraw();
    });
    const end = () => {
      if (!cur) return;
      const a = cur.pts[0], b = cur.pts[cur.pts.length - 1];
      if (cur.t === 'pen' ? cur.pts.length > 2 : Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) shapes.push(cur);
      cur = null; redraw();
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    const close = val => { m.remove(); if (bmp.close) bmp.close(); res(val); };
    m.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) { tool = b.dataset.tool; m.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('on', x === b)); }
      else if (b.dataset.color) { color = b.dataset.color; m.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('on', x === b)); }
      else if (b.dataset.act === 'undo') { shapes.pop(); redraw(); }
      else if (b.dataset.act === 'clear') { shapes = []; redraw(); }
      else if (b.dataset.act === 'cancel') close(null);
      else if (b.dataset.act === 'save') close(shapes);
    });
  });
}

function showFull(src) {
  const v = document.createElement('div'); v.className = 'viewer';
  v.innerHTML = `<img src="${src}" alt=""><button class="viewer-close" aria-label="Zamknij">✕</button>`;
  v.addEventListener('click', e => { if (e.target.closest('.viewer-close') || e.target === v) v.remove(); });
  document.body.appendChild(v);
}

// Pole na zdjęcie w formularzu
function slotHtml(key, label, blob, hint = '') {
  return `<div class="slot" data-slot="${key}" data-label="${esc(label)}" data-hint="${esc(hint)}">
    <div class="slot-label">${esc(label)}</div>
    <div class="slot-img">${blob ? `<img src="${blobUrl(blob)}" alt="">` : `<span>${esc(hint || 'brak zdjęcia')}</span>`}</div>
    <div class="slot-btns"><button type="button" class="btn" data-cam="1">📷 Aparat</button><button type="button" class="btn" data-cam="0">🖼 Galeria</button>${blob ? '<button type="button" class="btn ghost" data-rm aria-label="Usuń zdjęcie">✕</button>' : ''}</div>
  </div>`;
}
function bindSlots(root, draft, onChange) {
  root.addEventListener('click', async e => {
    const b = e.target.closest('.slot button'); if (!b) return;
    const slot = b.closest('.slot'), key = slot.dataset.slot;
    if (b.hasAttribute('data-rm')) draft[key] = null;
    else { const ph = await getPhoto(b.dataset.cam === '1'); if (!ph) return; draft[key] = ph; }
    slot.outerHTML = slotHtml(key, slot.dataset.label, draft[key], slot.dataset.hint);
    if (onChange) onChange(key);
  });
}

// ================= Nawigacja =================
const stack = []; let replacing = false, lastHash = null; const scrollPos = {};
function go(h, replace = false) {
  if ((location.hash || '#/') === h) return router();
  if (replace) { replacing = true; location.replace(h); } else location.hash = h;
}
function trackNav(h) {
  if (replacing) { stack[stack.length - 1] = h; replacing = false; }
  else if (stack.length > 1 && stack[stack.length - 2] === h) stack.pop();
  else if (stack[stack.length - 1] !== h) stack.push(h);
}
function goBack(to) { if (stack.length > 1 && stack[stack.length - 2] === to) history.back(); else go(to); }
function setBar(title, back, actions = '') {
  $('#title').textContent = title; document.title = back ? title + ' – Przed/Po' : title;
  const b = $('#back'); b.hidden = !back; b.onclick = () => goBack(back);
  $('#bar-actions').innerHTML = actions;
}

const routes = [
  [/^#\/?$/, viewHome],
  [/^#\/newcar$/, () => viewCarForm(null)],
  [/^#\/car\/([^/]+)$/, viewCar],
  [/^#\/car\/([^/]+)\/edit$/, id => viewCarForm(id)],
  [/^#\/car\/([^/]+)\/newpart$/, id => viewPartForm(null, id)],
  [/^#\/car\/([^/]+)\/mount$/, viewMount],
  [/^#\/car\/([^/]+)\/report$/, viewReport],
  [/^#\/part\/([^/]+)$/, viewPart],
  [/^#\/part\/([^/]+)\/edit$/, id => viewPartForm(id)],
];
async function router() {
  const h = location.hash || '#/';
  trackNav(h);
  if (lastHash !== null) scrollPos[lastHash] = window.scrollY;
  const y = scrollPos[h] || 0;
  document.querySelectorAll('.modal,.editor,.viewer').forEach(x => x.remove());
  freeUrls();
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) {
      try { await fn(m[1]); }
      catch (e) { console.error(e); app.innerHTML = `<p class="empty">Coś poszło nie tak: ${esc(e.message)}</p>`; }
      lastHash = h; requestAnimationFrame(() => window.scrollTo(0, y));
      return;
    }
  }
  go('#/', true);
}

// ================= Ekran: lista aut =================
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; const b = $('#inst'); if (b) b.hidden = false; });

async function viewHome() {
  setBar('Przed/Po – warsztat', null);
  const cars = (await all('cars')).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  let list = '';
  for (const c of cars) {
    const ps = await partsOf(c.id), pend = ps.filter(p => !p.after).length;
    list += `<a class="car" href="#/car/${c.id}">${c.photo ? `<img src="${blobUrl(c.photo)}" alt="">` : '<span class="ph">🚗</span>'}
      <div><b>${esc(carName(c))}</b><small>${esc([c.plate, c.vin].filter(Boolean).join(' · '))}</small><br>
      <small>${ps.length} ${ps.length === 1 ? 'część' : 'części'}${pend ? ` · <span class="warn">${pend} czeka na zdjęcie PO</span>` : ''}</small></div></a>`;
  }
  app.innerHTML = `
    <a class="btn primary big" href="#/newcar">＋ Nowe auto</a>
    <h2 class="sec">Auta</h2>
    ${cars.length ? `<div class="cars">${list}</div>` : '<p class="empty">Nie masz jeszcze żadnego auta.<br>Dodaj pierwsze przyciskiem powyżej.</p>'}
    <h2 class="sec">Kopia i udostępnianie</h2>
    <div class="stack">
      <button class="btn" id="imp">📥 Wczytaj plik (auto od kolegi lub kopię)</button>
      ${cars.length ? '<button class="btn" id="bak">💾 Zapisz kopię wszystkich aut</button>' : ''}
      <button class="btn primary" id="inst" ${installEvt ? '' : 'hidden'}>📲 Zainstaluj na telefonie</button>
    </div>
    <p class="meta" id="store"></p>`;
  $('#imp').onclick = importFile;
  if (cars.length) $('#bak').onclick = () => exportCars(cars, `przed-po-kopia-${today()}.json`);
  $('#inst').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#inst') && ($('#inst').hidden = true); };
  if (navigator.storage && navigator.storage.estimate) {
    const e = await navigator.storage.estimate(), el = $('#store');
    if (el) el.textContent = `Zajęte miejsce: ${(e.usage / 1048576).toFixed(1)} MB. Dane są tylko w tym telefonie – co jakiś czas zapisz kopię.`;
  }
}

// ================= Ekran: nowe / edycja auta =================
async function viewCarForm(id) {
  const car = id ? await get('cars', id) : { id: uid(), make: '', model: '', year: '', plate: '', vin: '', notes: '', photo: null, created: Date.now() };
  if (!car) return go('#/', true);
  const draft = { photo: car.photo };
  setBar(id ? 'Edytuj auto' : 'Nowe auto', id ? `#/car/${id}` : '#/');
  app.innerHTML = `<form id="f" autocomplete="off">
    <label class="f"><span>Marka</span><input name="make" value="${esc(car.make)}" placeholder="np. Volkswagen"></label>
    <label class="f"><span>Model / silnik</span><input name="model" value="${esc(car.model)}" placeholder="np. Golf IV 1.9 TDI"></label>
    <div class="row2">
      <label class="f"><span>Rok</span><input name="year" inputmode="numeric" value="${esc(car.year)}"></label>
      <label class="f"><span>Nr rejestracyjny</span><input name="plate" value="${esc(car.plate)}" autocapitalize="characters"></label>
    </div>
    <label class="f"><span>VIN (opcjonalnie)</span><input name="vin" value="${esc(car.vin)}" autocapitalize="characters"></label>
    <label class="f"><span>Notatki (klient, zlecenie…)</span><textarea name="notes">${esc(car.notes)}</textarea></label>
    ${slotHtml('photo', 'Zdjęcie auta (opcjonalnie)', draft.photo)}
    <button class="btn primary big" type="submit">Zapisz auto</button>
    ${id ? '<button class="btn danger big" type="button" id="delCar" style="margin-top:28px">🗑 Usuń auto i wszystkie jego części</button>' : ''}
  </form>`;
  const f = $('#f'); bindSlots(f, draft);
  f.onsubmit = async e => {
    e.preventDefault(); const fd = new FormData(f);
    for (const k of ['make', 'model', 'year', 'plate', 'vin', 'notes']) car[k] = (fd.get(k) || '').trim();
    if (!car.make && !car.model && !car.plate) return toast('Wpisz markę, model albo numer rejestracyjny');
    car.photo = draft.photo; car.updated = Date.now();
    await put('cars', car); go(`#/car/${car.id}`, true);
  };
  if (id) $('#delCar').onclick = async () => {
    if (await confirmDel(`Auto „${carName(car)}” razem ze wszystkimi częściami i zdjęciami`)) { await deleteCar(id); toast('Auto usunięte'); go('#/', true); }
  };
}

// ================= Ekran: auto (lista części) =================
const carFilter = {};
function partCard(p) {
  const img = p.after || p.before;
  return `<div class="part ${p.after ? '' : 'pending'}" data-href="#/part/${p.id}">
    <div class="img">${img ? `<img src="${blobUrl(img)}" alt="" loading="lazy">` : ''}
      <span class="step">${p.step}</span>${p.mounted ? '<span class="done">✓</span>' : ''}
      ${p.after ? '' : `<button class="btn primary addpo" data-addpo="${p.id}">📷 Zdjęcie PO</button>`}</div>
    <div class="cap"><div>${esc(p.name)}</div><small>${p.after ? esc(p.group || ' ') : 'czeka na zdjęcie PO'}</small></div></div>`;
}
async function viewCar(id) {
  const car = await get('cars', id); if (!car) return go('#/', true);
  const parts = (await partsOf(id)).sort((a, b) => a.step - b.step);
  setBar(carName(car), '#/', `<a class="icon" href="#/car/${id}/edit" aria-label="Edytuj auto">✎</a>`);
  const groups = [...new Set(parts.map(p => p.group).filter(Boolean))];
  const pend = parts.filter(p => !p.after).length, mounted = parts.filter(p => p.mounted).length;
  let flt = carFilter[id] || 'all';
  if (flt === 'pending' && !pend) flt = 'all';
  const show = parts.filter(p => flt === 'all' || (flt === 'pending' ? !p.after : 'g:' + p.group === flt));
  const chips = [['all', `Wszystkie (${parts.length})`], ...(pend ? [['pending', `Czeka na PO (${pend})`]] : []),
    ...groups.map(g => ['g:' + g, `${g} (${parts.filter(p => p.group === g).length})`])];
  app.innerHTML = `
    <div class="stack">
      <button class="btn primary big" id="qb">📷 Zdjęcie PRZED demontażem</button>
      <div class="row"><a class="btn" href="#/car/${id}/newpart">＋ Część z opisem</a><a class="btn" href="#/car/${id}/mount">🔧 Montaż ${mounted}/${parts.length}</a></div>
    </div>
    <p class="hint">Szybko: zrób zdjęcie PRZED, odkręć część, potem kliknij przy niej „📷 Zdjęcie PO”. Nazwę i notatki dopiszesz później.</p>
    ${parts.length ? `<div class="chips">${chips.map(([v, l]) => `<button class="chip ${v === flt ? 'on' : ''}" data-f="${esc(v)}">${esc(l)}</button>`).join('')}</div>
      <div class="grid">${show.map(partCard).join('')}</div>`
      : '<p class="empty">Brak części. Zacznij od zdjęcia PRZED demontażem.</p>'}
    <h2 class="sec">Udostępnianie i raport</h2>
    <div class="row"><button class="btn" id="exp">📤 Wyślij / zapisz to auto</button><a class="btn" href="#/car/${id}/report">📄 Raport PDF</a></div>`;
  $('#qb').onclick = () => quickBefore(id);
  $('#exp').onclick = () => exportCars([car], `auto-${slug(carName(car)) || 'bez-nazwy'}-${today()}.json`);
  app.querySelectorAll('.chip').forEach(c => c.onclick = () => { carFilter[id] = c.dataset.f; router(); });
  app.querySelector('.grid')?.addEventListener('click', e => {
    const b = e.target.closest('[data-addpo]');
    if (b) { quickAfter(b.dataset.addpo); return; }
    const card = e.target.closest('.part'); if (card) go(card.dataset.href);
  });
}
async function quickBefore(carId) {
  const ph = await getPhoto(true); if (!ph) return;
  const p = newPart(carId, nextStep(await partsOf(carId))); p.before = ph;
  await put('parts', p); await touchCar(carId);
  toast(`Zapisano krok ${p.step}. Po wymontowaniu zrób zdjęcie PO.`, 3500); router();
}
async function quickAfter(partId) {
  const ph = await getPhoto(true); if (!ph) return;
  const p = await get('parts', partId); if (!p) return;
  p.after = ph; p.updated = Date.now(); await put('parts', p); await touchCar(p.carId);
  toast(`Dodano zdjęcie PO do kroku ${p.step}`); router();
}

// ================= Ekran: dodawanie / edycja części =================
async function viewPartForm(id, carId) {
  let part;
  if (id) { part = await get('parts', id); if (!part) return go('#/', true); carId = part.carId; }
  const car = await get('cars', carId); if (!car) return go('#/', true);
  const siblings = await partsOf(carId);
  if (!part) part = newPart(carId, nextStep(siblings));
  const draft = { before: part.before, after: part.after, fasteners: part.fasteners };
  const groups = [...new Set(siblings.map(p => p.group).filter(Boolean))];
  setBar(id ? 'Edytuj część' : 'Nowa część', id ? `#/part/${id}` : `#/car/${carId}`);
  app.innerHTML = `<form id="f" autocomplete="off">
    ${slotHtml('before', '1. PRZED demontażem – część na swoim miejscu', draft.before, 'Zrób zdjęcie, zanim cokolwiek odkręcisz')}
    ${slotHtml('after', '2. PO demontażu – sama część', draft.after, 'Możesz dodać później')}
    ${slotHtml('fasteners', '3. Śruby, nakrętki, podkładki (opcjonalnie)', draft.fasteners, 'Połóż śruby obok siebie i zrób zdjęcie')}
    <div class="row2">
      <label class="f" style="flex:0 0 92px"><span>Krok nr</span><input name="step" type="number" min="1" inputmode="numeric" value="${part.step}"></label>
      <label class="f"><span>Nazwa części</span><input name="name" value="${esc(part.name)}" placeholder="np. Obudowa filtra powietrza"></label>
    </div>
    <label class="f"><span>Grupa (opcjonalnie)</span><input name="group" list="groups" value="${esc(part.group)}" placeholder="np. Zawieszenie przód">
      <datalist id="groups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
    <label class="f"><span>Notatki</span><textarea name="notes" placeholder="np. 4 śruby M8, klucz 13, 25 Nm, podkładka pod spodem">${esc(part.notes)}</textarea></label>
    <button class="btn primary big" type="submit">Zapisz część</button>
  </form>`;
  const f = $('#f');
  bindSlots(f, draft, key => {
    if (key === 'before' && part.shapes && part.shapes.length) { part.shapes = []; toast('Zdjęcie PRZED zmienione – zaznaczenia zostaną usunięte'); }
  });
  f.onsubmit = async e => {
    e.preventDefault(); const fd = new FormData(f);
    if (!draft.before && !draft.after) return toast('Dodaj przynajmniej zdjęcie PRZED');
    Object.assign(part, draft);
    part.step = parseInt(fd.get('step'), 10) || part.step;
    part.name = (fd.get('name') || '').trim() || `Część ${part.step}`;
    part.group = (fd.get('group') || '').trim();
    part.notes = (fd.get('notes') || '').trim();
    part.updated = Date.now();
    await put('parts', part); await touchCar(carId);
    toast('Zapisano'); go(`#/part/${part.id}`, true);
  };
}

// ================= Ekran: część (zdjęcie PRZED na górze) =================
function thumb(key, label, blob) {
  return blob
    ? `<button class="thumb has" data-full="${key}"><img src="${blobUrl(blob)}" alt=""><span class="tag">${label}</span></button>`
    : `<button class="thumb" data-add="${key}"><span class="add">📷 Dodaj zdjęcie:<br>${label}</span></button>`;
}
async function viewPart(id) {
  const p = await get('parts', id); if (!p) return go('#/', true);
  const car = await get('cars', p.carId); if (!car) return go('#/', true);
  const sib = (await partsOf(p.carId)).sort((a, b) => a.step - b.step);
  const i = sib.findIndex(x => x.id === id), prev = sib[i - 1], next = sib[i + 1];
  setBar(`${p.step}. ${p.name}`, `#/car/${p.carId}`, `<a class="icon" href="#/part/${id}/edit" aria-label="Edytuj część">✎</a>`);
  app.innerHTML = `
    <div class="photo-main" id="pm">${p.before ? '<span class="tag acc">PRZED – tak ma być zamontowane</span>' : '<p class="empty">Brak zdjęcia PRZED</p>'}</div>
    ${p.before ? `<button class="btn" id="ann" style="width:100%;margin-top:8px">✎ Zaznacz na zdjęciu (strzałka, kółko, tekst)</button>` : ''}
    <div class="thumbs">${thumb('after', 'PO – sama część', p.after)}${thumb('fasteners', 'Śruby', p.fasteners)}</div>
    ${p.notes ? `<div class="card notes" style="margin-top:12px">${esc(p.notes)}</div>` : ''}
    <p class="meta">${esc(carName(car))}${p.group ? ` · ${esc(p.group)}` : ''} · krok ${p.step} z ${sib.length}</p>
    <button class="btn big ${p.mounted ? 'ok' : ''}" id="mnt">${p.mounted ? '✓ Zamontowane' : 'Oznacz jako zamontowane'}</button>
    <div class="row" style="margin-top:10px">
      ${prev ? `<button class="btn" data-nav="${prev.id}">← Krok ${prev.step}</button>` : ''}
      ${next ? `<button class="btn" data-nav="${next.id}">Krok ${next.step} →</button>` : ''}
    </div>
    <button class="btn danger" id="del" style="width:100%;margin-top:30px">🗑 Usuń tę część</button>`;

  if (p.before) {
    const cv = await annotatedCanvas(p.before, p.shapes);
    const pm = $('#pm'); if (!pm) return;
    pm.prepend(cv);
    cv.onclick = () => showFull(cv.toDataURL('image/jpeg', 0.9));
    $('#ann').onclick = async () => {
      const s = await annotate(p.before, p.shapes);
      if (s) { p.shapes = s; p.updated = Date.now(); await put('parts', p); toast('Zaznaczenia zapisane'); router(); }
    };
  }
  app.querySelectorAll('[data-full]').forEach(b => b.onclick = () => showFull(blobUrl(p[b.dataset.full])));
  app.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => {
    const ph = await getPhoto(true); if (!ph) return;
    p[b.dataset.add] = ph; p.updated = Date.now(); await put('parts', p); await touchCar(p.carId); router();
  });
  app.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => go(`#/part/${b.dataset.nav}`, true));
  $('#mnt').onclick = async () => { p.mounted = !p.mounted; await put('parts', p); router(); };
  $('#del').onclick = async () => {
    if (await confirmDel(`Część „${p.name}” i jej zdjęcia`)) { await del('parts', id); await touchCar(p.carId); toast('Część usunięta'); go(`#/car/${p.carId}`, true); }
  };
}

// ================= Ekran: tryb montażu =================
async function viewMount(carId) {
  const car = await get('cars', carId); if (!car) return go('#/', true);
  const parts = (await partsOf(carId)).sort((a, b) => b.step - a.step);
  const done = parts.filter(p => p.mounted).length, n = parts.length;
  setBar('Montaż: ' + carName(car), `#/car/${carId}`);
  app.innerHTML = `
    <div class="card"><b>Zamontowano ${done} z ${n}</b>
      <div class="progress"><i style="width:${n ? done / n * 100 : 0}%"></i></div>
      <div class="meta">Montuj od góry listy – to odwrotna kolejność demontażu. Kliknij część, żeby zobaczyć zdjęcie PRZED.</div></div>
    ${n && done === n ? '<div class="card ok-box">✓ Wszystko zamontowane. Sprawdź, czy na stole nie zostały żadne śruby!</div>' : ''}
    <div style="margin-top:12px">${parts.map(p => {
      const img = p.after || p.before;
      return `<div class="mrow ${p.mounted ? 'done' : ''}"><button class="chk" data-t="${p.id}" aria-label="Zamontowane">${p.mounted ? '✓' : ''}</button>
        ${img ? `<img src="${blobUrl(img)}" alt="" loading="lazy">` : ''}
        <a href="#/part/${p.id}"><b>${p.step}. ${esc(p.name)}</b><div class="meta">${esc([p.group, p.notes].filter(Boolean).join(' · ')) || '&nbsp;'}</div></a></div>`;
    }).join('') || '<p class="empty">Brak części.</p>'}</div>
    ${done ? '<button class="btn ghost" id="rst" style="width:100%;margin-top:16px">Wyzeruj montaż (odznacz wszystko)</button>' : ''}`;
  app.querySelectorAll('[data-t]').forEach(b => b.onclick = async () => {
    const p = parts.find(x => x.id === b.dataset.t); p.mounted = !p.mounted; await put('parts', p); router();
  });
  const rst = $('#rst');
  if (rst) rst.onclick = async () => {
    if (await ask('Wyzerować montaż?', 'Wszystkie części zostaną odznaczone jako niezamontowane. Zdjęcia zostają.', [{ label: 'Wyzeruj', value: true, cls: 'primary' }, { label: 'Anuluj', value: false }])) {
      for (const p of parts) if (p.mounted) { p.mounted = false; await put('parts', p); }
      router();
    }
  };
}

// ================= Ekran: raport PDF =================
const fig = (src, cap) => src ? `<figure><img src="${src}" alt=""><figcaption>${cap}</figcaption></figure>` : '';
async function viewReport(carId) {
  const car = await get('cars', carId); if (!car) return go('#/', true);
  const parts = (await partsOf(carId)).sort((a, b) => a.step - b.step);
  setBar('Raport', `#/car/${carId}`);
  app.innerHTML = '<p class="empty">Przygotowuję raport…</p>';
  let html = '';
  for (const p of parts) {
    const before = p.before ? (p.shapes && p.shapes.length ? (await annotatedCanvas(p.before, p.shapes)).toDataURL('image/jpeg', 0.85) : blobUrl(p.before)) : '';
    html += `<section class="rp"><h3>${p.step}. ${esc(p.name)}${p.group ? ` <small>· ${esc(p.group)}</small>` : ''}</h3>
      ${p.notes ? `<p class="notes">${esc(p.notes)}</p>` : ''}
      <div class="rp-imgs">${fig(before, 'Przed demontażem')}${fig(p.after && blobUrl(p.after), 'Po demontażu')}${fig(p.fasteners && blobUrl(p.fasteners), 'Śruby / elementy złączne')}</div></section>`;
  }
  app.innerHTML = `
    <div class="noprint"><button class="btn primary big" id="pr">🖨 Zapisz jako PDF / drukuj</button>
    <p class="hint">W oknie drukowania wybierz drukarkę „Zapisz jako PDF”.</p></div>
    <div class="report"><h1>${esc(carName(car))}</h1>
      <p class="meta2">${esc([car.plate, car.vin && 'VIN: ' + car.vin].filter(Boolean).join(' · '))}${car.plate || car.vin ? '<br>' : ''}Raport z dnia ${new Date().toLocaleDateString('pl-PL')} · liczba części: ${parts.length}</p>
      ${car.notes ? `<p class="notes">${esc(car.notes)}</p>` : ''}
      ${html || '<p>Brak części.</p>'}</div>`;
  $('#pr').onclick = () => window.print();
}

// ================= Eksport / import (kopia i wymiana między mechanikami) =================
const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
const dataURLToBlob = async d => d ? (await fetch(d)).blob() : null;

async function exportCars(cars, fname) {
  toast('Przygotowuję plik…');
  const data = { app: 'przed-po', version: 1, exported: new Date().toISOString(), cars: [] };
  for (const car of cars) {
    const c = { ...car, photo: car.photo ? await blobToDataURL(car.photo) : null };
    const parts = [];
    for (const p of await partsOf(car.id)) {
      const q = { ...p };
      for (const k of PHOTO_KEYS) q[k] = p[k] ? await blobToDataURL(p[k]) : null;
      parts.push(q);
    }
    data.cars.push({ car: c, parts });
  }
  const file = new File([JSON.stringify(data)], fname, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: fname }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  toast(`Plik zapisany w „Pobranych” (${(file.size / 1048576).toFixed(1)} MB). Możesz go wysłać np. WhatsAppem.`, 5000);
}

async function importFile() {
  const inp = $('#importFile'); inp.value = '';
  const f = await new Promise(res => { inp.onchange = () => res(inp.files[0] || null); inp.oncancel = () => res(null); inp.click(); });
  if (!f) return;
  toast('Wczytuję…');
  let data = null;
  try { data = JSON.parse(await f.text()); } catch { }
  if (!data || data.app !== 'przed-po' || !Array.isArray(data.cars)) return toast('To nie jest plik z tej aplikacji');
  let n = 0;
  for (const entry of data.cars) {
    const car = { ...entry.car };
    let parts = (entry.parts || []).map(p => ({ ...p }));
    // najpierw zamiana zdjęć z tekstu na pliki – dopiero potem cokolwiek nadpisujemy
    car.photo = await dataURLToBlob(car.photo);
    for (const p of parts) for (const k of PHOTO_KEYS) p[k] = await dataURLToBlob(p[k]);
    if (await get('cars', car.id)) {
      const ch = await ask('To auto już jest w telefonie', `„${carName(car)}” jest już zapisane. Co zrobić z wersją z pliku?`, [
        { label: 'Zastąp moją wersję wersją z pliku', value: 'replace', cls: 'danger' },
        { label: 'Dodaj jako osobne auto (kopia)', value: 'copy' },
        { label: 'Pomiń', value: 'skip' }]);
      if (!ch || ch === 'skip') continue;
      if (ch === 'replace') await deleteCar(car.id);
      else { car.id = uid(); car.model = (car.model || '') + ' (kopia)'; parts = parts.map(p => ({ ...p, id: uid(), carId: car.id })); }
    }
    car.updated = Date.now();
    await put('cars', car);
    for (const p of parts) await put('parts', p);
    n++;
  }
  toast(n ? `Wczytano ${n} ${plAuto(n)}` : 'Nic nie wczytano', 3500);
  router();
}

// ================= Start =================
window.addEventListener('hashchange', router);
router();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
