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
const VIEWS = ['after','side','rear'];
const PHOTO_KEYS = ['before', ...VIEWS, 'fasteners'];
const COLORS = ['#ff3b30', '#ffd60a', '#32d74b', '#0a84ff', '#ffffff'];

// ================= Ikony (rysowane liniami, styl jak w nowoczesnych aplikacjach) =================
const ICONS = {
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/>',
  tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 18h.01"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-1"/>',
  arrow: '<path d="M7 17 17 7M8 7h9v9"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  flash: '<path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z"/><path d="M6 6h12M12 12v2"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3.5"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
};
const svg = n => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const ic = n => `<span class="tile">${svg(n)}</span>`;

// ================= Przycisk „Wstecz” w Androidzie a okna na ekranie =================
// Każde okno (aparat, wyniki, nagrywanie, edytor, podgląd) dostaje własny krok w historii,
// więc „Wstecz” najpierw je zamyka, zamiast wychodzić z bieżącego ekranu.
const ovStack = []; let popWaiters = [];
function ovOpen(onBack) { history.pushState({ ov: ovStack.length + 1 }, ''); ovStack.push(onBack); }
// zamknięcie okna przyciskiem w aplikacji: zdejmujemy jego krok z historii (czekamy, aż się zdejmie)
function ovClose() {
  if (!ovStack.length) return Promise.resolve();
  ovStack.pop();
  return new Promise(r => { popWaiters.push(r); history.back(); });
}
// z okna prosto na inny ekran: krok okna zamieniamy na nowy ekran
function ovNavigate(h) { ovStack.pop(); location.replace(h); }
window.addEventListener('popstate', () => {
  if (popWaiters.length) { popWaiters.shift()(); return; }
  const fn = ovStack.pop(); if (fn) fn();
});
// dla okien bez własnego zamykania (wyniki, podgląd, pytania): Wstecz = usuń okno
function ovModal(el, onBack) {
  ovOpen(() => { el.remove(); if (onBack) onBack(); });
  return () => { if (el.isConnected) { el.remove(); return ovClose(); } return Promise.resolve(); };
}

let urls = [];
function blobUrl(b) { if (!b) return ''; const u = URL.createObjectURL(b); urls.push(u); return u; }
function freeUrls() { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; }

function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

function ask(title, msg, buttons, preview) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="dialog" style="max-height:88dvh;overflow:auto;overflow-wrap:anywhere;white-space:pre-line"><h2>${esc(title)}</h2><p>${esc(msg)}</p><div class="dialog-btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
    if (preview) $('.dialog-btns',d).before(preview);
    const close = ovModal(d, () => res(null));
    d.addEventListener('click', async e => {
      const b = e.target.closest('button[data-i]');
      if (b) { await close(); res(buttons[b.dataset.i].value); }
      else if (e.target === d) { await close(); res(null); }
    });
    document.body.appendChild(d);
  });
}
const confirmDel = what => ask('Usunąć?', `${what} – ${workspace ? 'zmiana obejmie wspólny warsztat po synchronizacji.' : 'zostanie trwale usunięte z telefonu. Tego nie da się cofnąć.'}`,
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
    const r = indexedDB.open(workspace ? 'mechanik-cloud-'+workspace : 'przed-po', 1);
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
    t.oncomplete = () => { if (mode === 'readwrite') scheduleCloud(); res(out); };
    t.onerror = t.onabort = () => rej(t.error);
  });
}
const put = (st, o) => tx(st, 'readwrite', s => s.put(o));
const get = (st, id) => tx(st, 'readonly', s => s.get(id));
const del = (st, id) => tx(st, 'readwrite', s => s.delete(id));
const all = st => tx(st, 'readonly', s => s.getAll());
const partsOf = carId => tx('parts', 'readonly', s => s.index('carId').getAll(carId));
function savePart(row) {
  return writeBoth((cars,parts,guard)=>{
    cars.get(row.carId).onsuccess = guard(car=>{
      check(car,'Brak auta');
      row.updated = car.updated = Math.max(Date.now(),(Number(car.updated)||0)+1);
      parts.put(row);
      cars.put(car);
    });
  });
}
// Wszystkie żądania w tej funkcji muszą być zlecane synchronicznie lub z callbacków IDB.
async function writeBoth(run) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(['cars','parts'], 'readwrite');
    let reason;
    const guard = fn => event => {
      try { fn(event.target.result); }
      catch (err) { reason = err; t.abort(); }
    };
    t.oncomplete = () => { if (!busyCloud) scheduleCloud(); resolve(); };
    t.onabort = () => reject(reason || t.error || new Error('Zapis przerwany'));
    try { run(t.objectStore('cars'), t.objectStore('parts'), guard); }
    catch (err) { reason = err; t.abort(); }
  });
}

// Przy dodawaniu używamy add, aby kolizja ID nie zmieniła części innego auta.
function replaceCar(id, car, rows, replace, expected) {
  return writeBoth((cars, parts, guard) => {
    const save = () => {
      if (!car) return;
      cars.add(car);
      for (const row of rows) parts.add(row);
    };
    if (!replace) return save();
    if (expected) cars.get(id).onsuccess = guard(current => {
      check(current && current.updated === expected.updated,'Auto zmieniło się podczas importu. Wczytaj plik ponownie.');
    });
    parts.index('carId').getAllKeys(id).onsuccess = guard(keys => {
      for (const key of keys) parts.delete(key);
      cars.delete(id);
      save();
    });
  });
}
const deleteCar = id => replaceCar(id, null, [], true);

function editPart(id, change, field = 'mounted') {
  return writeBoth((cars, parts, guard) => {
    parts.get(id).onsuccess = guard(row => {
      if (!row && field) throw new Error('Część została usunięta. Odśwież listę.');
      if (!row || change(row) === false) return;
      if (field) { mark(row,field); row.updated = Date.now(); }
      parts.put(row);
      if (field) cars.get(row.carId).onsuccess = guard(car => {
        if (car) { car.updated = Math.max(row.updated,(Number(car.updated)||0)+1); cars.put(car); }
      });
    });
  });
}

function problem(err) {
  console.error(err);
  toast(err?.name === 'QuotaExceededError' ? 'Brak miejsca. Zwolnij miejsce i ponów zapis.' :
    err?.name === 'ConstraintError' ? 'Konflikt identyfikatorów. Zapis anulowany.' :
    'Operacja nie powiodła się. ' + (err?.message || 'Spróbuj ponownie.'), 7000);
}
window.addEventListener('unhandledrejection', e => problem(e.reason));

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
  catch { src = await new Promise((res, rej) => { const i = new Image(); const url = URL.createObjectURL(file);
    i.onload = () => { URL.revokeObjectURL(url); res(i); };
    i.onerror = e => { URL.revokeObjectURL(url); rej(e); }; i.src = url; }); }
  const k = Math.min(1, max / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  if (src.close) src.close();
  return new Promise(r => c.toBlob(r, 'image/jpeg', q));
}
// Aparat wbudowany w aplikację – aplikacja nie przełącza się do systemowego aparatu,
// więc Android nie zamyka jej z braku pamięci. Zwraca: Blob (zdjęcie), null (anulowano),
// {gallery:true} albo {system:true} (gdy użytkownik wybrał inną drogę lub aparat jest niedostępny).
let camStop = null;
// opts.ghost – obraz nakładany półprzezroczyście na podgląd (porównanie z PRZED przy montażu)
// opts.title – podpis u góry ekranu
function inAppCamera(opts = {}) {
  const ghost = opts.ghost || null;
  return new Promise(async res => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (ghost) { toast('Aparat niedostępny w tej przeglądarce'); return res(null); }
      return res({ system: true });
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      const denied = e && e.name === 'NotAllowedError';
      if (ghost) { toast(denied ? 'Brak zgody na aparat' : 'Nie udało się włączyć aparatu', 3500); return res(null); }
      toast(denied ? 'Brak zgody na aparat – otwieram aparat systemowy' : 'Nie udało się włączyć aparatu – otwieram aparat systemowy', 3500);
      return res({ system: true });
    }
    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    const m = document.createElement('div'); m.className = 'cam';
    m.innerHTML = `<video playsinline muted autoplay></video><canvas hidden></canvas>
      ${ghost ? `<img class="cam-ghost" src="${ghost}" alt="" style="opacity:.45">` : ''}
      <div class="cam-top">
        <button class="cam-btn round" data-a="close" aria-label="Zamknij">${svg('x')}</button>
        ${caps.torch ? `<button class="cam-btn" data-a="torch">${svg('flash')}<span>Latarka</span></button>` : ''}
        ${ghost ? '' : `<button class="cam-btn" data-a="system">${svg('camera')}<span>Aparat telefonu</span></button>`}
      </div>
      ${opts.title ? `<div class="cam-title">${esc(opts.title)}</div>` : ''}
      ${ghost ? `<div class="cam-bottom ghost" data-mode="ghost">
        <label class="ghost-ctl"><span>Nakładka PRZED</span><input type="range" min="0" max="90" value="45" aria-label="Przezroczystość nakładki"></label>
        <div class="row2"><button class="btn" data-a="close">${ic('x')}Zamknij</button><button class="btn ok" data-a="mounted">${ic('check')}Zamontowane</button></div>
      </div>` : ''}
      ${caps.zoom && caps.zoom.max > caps.zoom.min ? `<div class="cam-zoom"><span>1×</span><input type="range" min="${caps.zoom.min}" max="${Math.min(caps.zoom.max, 8)}" step="${caps.zoom.step || 0.1}" value="${caps.zoom.min}" aria-label="Zoom"><span>${Math.round(Math.min(caps.zoom.max, 8))}×</span></div>` : ''}
      <div class="cam-bottom" data-mode="live">
        <button class="cam-side" data-a="gallery">${ic('photo')}<span>Galeria</span></button>
        <button class="shutter" data-a="shot" aria-label="Zrób zdjęcie"></button>
        <span class="cam-side"></span>
      </div>
      <div class="cam-bottom" data-mode="review" hidden>
        <button class="btn" data-a="retake">${ic('undo')}Powtórz</button>
        <button class="btn primary" data-a="use">${ic('check')}Użyj zdjęcia</button>
      </div>`;
    document.body.appendChild(m);
    const video = $('video', m), cv = $('canvas', m);
    video.srcObject = stream; video.play().catch(() => { });
    let torch = false, shot = null;
    const mode = md => { m.querySelectorAll('.cam-bottom').forEach(x => x.hidden = x.dataset.mode !== md); const z = $('.cam-zoom', m); if (z) z.hidden = md !== 'live'; };
    let closed = false;
    const close = async (v, noHistory) => {
      if (closed) return; closed = true;
      stream.getTracks().forEach(t => t.stop()); m.remove(); camStop = null;
      if (!noHistory) await ovClose();
      res(v);
    };
    camStop = () => close(null, true);
    ovOpen(() => close(null, true));
    const zoom = $('.cam-zoom input', m);
    if (zoom) zoom.oninput = () => track.applyConstraints({ advanced: [{ zoom: +zoom.value }] }).catch(() => { });
    if (ghost) {
      mode('ghost');
      const gi = $('.cam-ghost', m), gr = $('.ghost-ctl input', m);
      gr.oninput = () => { gi.style.opacity = gr.value / 100; };
      // dotknięcie obrazu: szybkie przełączenie nakładki (pokaż / ukryj)
      m.addEventListener('click', e => { if (e.target === video || e.target === gi) gi.style.opacity = (+gi.style.opacity > 0.02 ? 0 : gr.value / 100); });
    }
    m.addEventListener('click', async e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'close') close(null);
      else if (a === 'mounted') close('mounted');
      else if (a === 'system') close({ system: true });
      else if (a === 'gallery') close({ gallery: true });
      else if (a === 'torch') {
        torch = !torch;
        try { await track.applyConstraints({ advanced: [{ torch }] }); b.classList.toggle('on', torch); }
        catch { torch = false; toast('Latarka niedostępna w tym telefonie'); }
      } else if (a === 'shot') {
        if (!video.videoWidth) return;
        const k = Math.min(1, 1000 / Math.max(video.videoWidth, video.videoHeight));
        cv.width = Math.round(video.videoWidth * k); cv.height = Math.round(video.videoHeight * k);
        const ctx = cv.getContext('2d'); ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(video, 0, 0, cv.width, cv.height);
        shot = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
        video.pause(); video.hidden = true; cv.hidden = false; mode('review');
      } else if (a === 'retake') {
        shot = null; cv.hidden = true; video.hidden = false; video.play().catch(() => { }); mode('live');
      } else if (a === 'use') close(shot);
    });
  });
}

async function getPhoto(camera, opts) {
  if (camera) {
    const r = await inAppCamera(opts);
    if (r instanceof Blob) return r;
    if (!r) return null;
    camera = !r.gallery;
  }
  const f = await pickPhoto(camera); if (!f) return null;
  try { return await resizeImage(f); } catch { toast('Nie udało się wczytać zdjęcia'); return null; }
}

// ================= Notatki głosowe =================
let recStop = null;
const fmtTime = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
async function recordVoice() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast('Nagrywanie niedostępne w tej przeglądarce'); return null; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { toast(e && e.name === 'NotAllowedError' ? 'Brak zgody na mikrofon' : 'Nie udało się włączyć mikrofonu'); return null; }
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  let rec;
  try { rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 }); }
  catch (err) { stream.getTracks().forEach(t => t.stop()); problem(err); return null; }
  const chunks = []; rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  return new Promise(res => {
    const MAX = 180, t0 = Date.now(); let cancel = false, noHistory = false;
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="dialog rec"><h2>Nagrywam…</h2><div class="rec-dot"></div><div class="rec-time">0:00</div>
      <p class="meta">Mów normalnie, telefon może leżeć obok. Maks. 3 minuty.</p>
      <div class="dialog-btns"><button class="btn primary big" data-a="save">${ic('stop')}Zakończ i zapisz</button><button class="btn" data-a="cancel">Anuluj</button></div></div>`;
    document.body.appendChild(m);
    const secs = () => Math.round((Date.now() - t0) / 1000);
    const iv = setInterval(() => { const s = secs(); const el = $('.rec-time', m); if (el) el.textContent = fmtTime(s); if (s >= MAX && rec.state === 'recording') rec.stop(); }, 300);
    rec.onstop = async () => {
      clearInterval(iv); stream.getTracks().forEach(t => t.stop()); m.remove(); recStop = null;
      if (!noHistory) await ovClose();
      if (cancel || !chunks.length) return res(null);
      res({ blob: new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' }), dur: secs(), created: Date.now() });
    };
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'cancel') cancel = true;
      if (rec.state !== 'inactive') rec.stop();
    });
    recStop = () => { cancel = true; noHistory = true; if (rec.state !== 'inactive') rec.stop(); };
    ovOpen(() => { cancel = true; noHistory = true; if (rec.state !== 'inactive') rec.stop(); });
    rec.onerror = () => { cancel = true; toast('Nie udało się nagrać notatki'); };
    try { rec.start(1000); }
    catch (err) { cancel = true; problem(err); rec.onstop(); }
  });
}

// ================= Rozpoznawanie części po zdjęciu (AI w telefonie – MediaPipe od Google) =================
// Za pierwszym razem pobiera się ok. 18 MB (biblioteka + model), potem działa bez internetu.
const MP_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0';
const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite';
let embedderP = null;
function getEmbedder() {
  if (!embedderP) embedderP = (async () => {
    const { FilesetResolver, ImageEmbedder } = await import(`${MP_CDN}/vision_bundle.mjs`);
    const vision = await FilesetResolver.forVisionTasks(`${MP_CDN}/wasm`);
    const make = delegate => ImageEmbedder.createFromOptions(vision, { baseOptions: { modelAssetPath: MP_MODEL, delegate }, runningMode: 'IMAGE', l2Normalize: true });
    try { return await make('GPU'); } catch { return await make('CPU'); }
  })().catch(err => { embedderP = null; throw err; });
  return embedderP;
}
// Zmniejsza obraz do ~320 px i (opcjonalnie) obraca – część na stole może leżeć dowolnie
function smallCanvas(bmp, angle = 0) {
  const k = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k), side = angle % 180 !== 0;
  const c = document.createElement('canvas'); c.width = side ? h : w; c.height = side ? w : h;
  const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(angle * Math.PI / 180); x.drawImage(bmp, -w / 2, -h / 2, w, h);
  return c;
}
const vec = (emb, img) => Array.from(emb.embed(img).embeddings[0].floatEmbedding);
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
function bestViews(parts, queries) {
  return parts.map(p => {
    let best = {p, s:-Infinity};
    for (const [view, vector] of Object.entries(p.emb)) {
      for (const q of queries) {
        const s = dot(q, vector);
        if (s > best.s) best = {p, view, s};
      }
    }
    return best;
  }).filter(r => Number.isFinite(r.s)).sort((a,b) => b.s - a.s).slice(0,3);
}
async function encodeViews(model, blob, angles) {
  const bmp = await createImageBitmap(blob);
  try { return angles.map(a => vec(model, smallCanvas(bmp, a))); }
  finally { bmp.close?.(); }
}
const blobSig = p => p.photoRevision || `${p.after.size}-${p.after.type}`;

// carId = null → szukaj we wszystkich autach
async function recognize(carId) {
  const parts = (carId ? await partsOf(carId) : await all('parts')).filter(p => p.after);
  const carNames = {};
  if (!carId) for (const c of await all('cars')) carNames[c.id] = carName(c);
  if (!parts.length) return toast('Najpierw dodaj zdjęcia PO – to z nimi porównuję część', 3500);
  const ph = await getPhoto(true, { title: 'Zrób zdjęcie części, którą chcesz rozpoznać' });
  if (!ph) return;
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="dialog" style="text-align:center"><h2>Rozpoznaję część</h2><div class="spinner"></div><p class="meta" id="rmsg"></p></div>`;
  document.body.appendChild(m);
  const closeM = ovModal(m);
  const panel = $('.dialog', m);
  panel.style.cssText += ';max-height:88dvh;overflow:auto';
  const cancel = document.createElement('button');
  cancel.className = 'btn'; cancel.textContent = 'Anuluj'; cancel.onclick = closeM;
  panel.append(cancel);
  const msg = t => { const el = $('#rmsg', m); if (el) el.textContent = t; };
  try {
    msg(embedderP ? 'Chwileczkę…' : 'Uruchamiam rozpoznawanie. Za pierwszym razem pobiera się ok. 18 MB – potem działa bez internetu.');
    const emb = await getEmbedder();
    let i = 0;
    for (const p of parts) {
      if (!m.isConnected) return;
      i++;
      if (!p.emb || Array.isArray(p.emb) || p.embSig !== blobSig(p)) {
        msg(`Uczę się Twoich części… ${i}/${parts.length}`);
        p.emb = {};
        for (const k of VIEWS) {
          if (!m.isConnected) return;
          if (p[k]) [p.emb[k]] = await encodeViews(emb, p[k], [0]);
        }
        p.embSig = blobSig(p);
        if (!m.isConnected) return;
        await editPart(p.id, current => {
          if (!current.after || blobSig(current) !== p.embSig || current.updated !== p.updated) return false;
          current.emb = p.emb; current.embSig = p.embSig;
        }, false);
      }
    }
    msg('Porównuję…');
    if (!m.isConnected) return;
    const qs = await encodeViews(emb, ph, [0,90,180,270]);
    const scored = bestViews(parts, qs);
    if (!m.isConnected) return;
    const pct = s => Math.max(0, Math.min(100, Math.round(s * 100)));
    m.innerHTML = `<div class="dialog" style="max-height:88dvh;overflow:auto"><h2>Podobne części</h2>
      <p class="meta">Wynik określa podobieństwo zdjęć. Sprawdź stronę auta i mocowania.</p>
      <img class="match-q" src="${blobUrl(ph)}" alt="Twoje zdjęcie">
      ${scored.map((r, k) => `<div class="match ${k ? '' : 'best'}" data-id="${r.p.id}">
        <img src="${blobUrl(r.p[r.view])}" alt="">
        <div style="flex:1;min-width:0"><b>${r.p.step}. ${esc(r.p.name)}</b>${carId ? '' : `<div class="meta car-of">${esc(carNames[r.p.carId] || '')}</div>`}<div class="meta">${esc(r.p.group || '')} · ${({after:'PO',side:'Bok',rear:'Tył'})[r.view]} · podobieństwo ${pct(r.s)}%</div><div class="bar"><i style="width:${pct(r.s)}%"></i></div></div>
      </div>`).join('')}
      <p class="meta">Kliknij część, żeby zobaczyć, gdzie i jak była zamontowana.</p>
      <div class="dialog-btns"><button class="btn primary" data-a="retry">Żadna z tych części · inne zdjęcie</button><button class="btn" data-a="close">Zamknij</button></div></div>`;
    m.addEventListener('click', e => {
      if (e.target.closest('[data-a="retry"]')) { Promise.resolve(closeM()).then(() => recognize(carId)); return; }
      const r = e.target.closest('.match'); if (r) { m.remove(); return ovNavigate(`#/part/${r.dataset.id}`); }
      if (e.target.closest('[data-a="close"]') || e.target === m) closeM();
    });
  } catch (err) {
    if (!m.isConnected) return;
    console.error(err); closeM();
    toast(navigator.onLine ? 'Nie udało się uruchomić rozpoznawania. Spróbuj ponownie.' : 'Za pierwszym razem potrzebny jest internet, żeby pobrać rozpoznawanie.', 4500);
  }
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
        <button data-tool="arrow" class="on">${svg('arrow')}Strzałka</button><button data-tool="circle">${svg('circle')}Kółko</button>
        <button data-tool="pen">${svg('pen')}Pisak</button><button data-tool="text">${svg('type')}Tekst</button>
      </div>
      <div class="ed-colors">${COLORS.map((c, i) => `<button data-color="${c}" style="background:${c}" class="${i ? '' : 'on'}" aria-label="kolor ${c}"></button>`).join('')}
        <button data-act="undo">${svg('undo')}Cofnij</button><button data-act="clear">Wyczyść</button></div>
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
    let done = false;
    const close = async (val, noHistory) => {
      if (done) return; done = true;
      m.remove(); if (bmp.close) bmp.close();
      if (!noHistory) await ovClose();
      res(val);
    };
    ovOpen(() => close(null, true));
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
  v.innerHTML = `<img src="${src}" alt=""><button class="viewer-close" aria-label="Zamknij">${svg('x')}</button>`;
  const close = ovModal(v);
  v.addEventListener('click', e => { if (e.target.closest('.viewer-close') || e.target === v) close(); });
  document.body.appendChild(v);
}

// Pole na zdjęcie w formularzu
function slotHtml(key, label, blob, hint = '') {
  return `<div class="slot" data-slot="${key}" data-label="${esc(label)}" data-hint="${esc(hint)}">
    <div class="slot-label">${esc(label)}</div>
    <div class="slot-img">${blob ? `<img src="${blobUrl(blob)}" alt="">` : `<span>${esc(hint || 'brak zdjęcia')}</span>`}</div>
    <div class="slot-btns"><button type="button" class="btn" data-cam="1">${ic('camera')}Aparat</button><button type="button" class="btn" data-cam="0">${ic('photo')}Galeria</button>${blob ? `<button type="button" class="btn ghost" data-rm aria-label="Usuń zdjęcie">${svg('x')}</button>` : ''}</div>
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
  $('#title').textContent = title; document.title = back ? title + ' – Mechanik' : title;
  const b = $('#back'); b.hidden = !back; b.onclick = () => goBack(back);
  $('#bar-actions').innerHTML = actions;
}

const routes = [
  [/^#\/admin$/, viewAdmin],
  [/^#\/login$/, viewLogin],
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
  ovStack.length = 0; // przejście na inny ekran zamyka wszystkie okna
  if (camStop) camStop();
  if (recStop) recStop();
  document.querySelectorAll('.modal,.editor,.viewer').forEach(x => x.remove());
  freeUrls();
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) {
      try { await fn(m[1]); }
      catch (e) { console.error(e); app.innerHTML = `<p class="empty">Coś poszło nie tak: ${esc(e.message)}</p>`; }
      if (workspace && !busyCloud && safeScreen()) scheduleCloud();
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
  setBar('Mechanik 3.2', null);
  const cars = (await all('cars')).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  let list = '', anyAfter = false;
  for (const c of cars) {
    const ps = await partsOf(c.id), pend = ps.filter(p => !p.after).length;
    if (ps.some(p => p.after)) anyAfter = true;
    list += `<a class="car" href="#/car/${c.id}">${c.photo ? `<img src="${blobUrl(c.photo)}" alt="">` : '<img src="icons/car.webp" alt="">'}
      <div><b>${esc(carName(c))}</b><small>${esc([c.plate, c.vin].filter(Boolean).join(' · '))}</small><br>
      <small>${ps.length} ${ps.length === 1 ? 'część' : 'części'}${pend ? ` · <span class="warn">${pend} czeka na zdjęcie PO</span>` : ''}</small></div></a>`;
  }
  app.innerHTML = `
    <div class="stack">
      ${cloudBox()}
      <a class="btn primary big" href="#/newcar">${ic('plus')}Nowe auto</a>
      ${anyAfter ? `<button class="btn big" id="rec">${ic('scan')}Rozpoznaj część po zdjęciu</button>` : ''}
    </div>
    ${anyAfter && cars.length > 1 ? '<p class="hint">Rozpoznawanie szuka we wszystkich autach – nie musisz wiedzieć, z którego jest część.</p>' : ''}
    <h2 class="sec">Auta</h2>
    ${cars.length ? `<div class="cars">${list}</div>` : '<p class="empty">Nie masz jeszcze żadnego auta.<br>Dodaj pierwsze przyciskiem powyżej.</p>'}
    <h2 class="sec">Kopia i udostępnianie</h2>
    <div class="stack">
      ${workspace ? '<p class="hint">Auta dodane lub wczytane tutaj są wspólne. Synchronizacja działa na listach aut, części i montażu. Konflikty rozwiąż przyciskiem Synchronizuj. Wykonuj też kopie JSON.</p>' : `
      <button class="btn" id="profile">${ic('pen')}Mechanik · ${esc(mechanic())}</button>
      <p class="hint">Ustaw imię. Jeden mechanik zakłada auto i wysyła plik drugiemu. Po pracy wczytaj jego plik, wybierz „Połącz zmiany” i odeślij wynik.</p>`}
      <button class="btn" id="imp">${ic('download')}Wczytaj plik (auto od kolegi lub kopię)</button>
      ${cars.length ? `<button class="btn" id="bak">${ic('save')}Zapisz kopię wszystkich aut</button>` : ''}
      <button class="btn primary" id="inst" ${installEvt ? '' : 'hidden'}>${ic('phone')}Zainstaluj na telefonie</button>
    </div>
    <p class="meta" id="store"></p>`;
  attachCloud();
  if ($('#profile')) $('#profile').onclick = pickMechanic;
  $('#imp').onclick = async () => {
    if (busyCloud) return toast('Poczekaj na zakończenie synchronizacji');
    importing = true;
    try { await importFile(); } finally { importing = false; scheduleCloud(); }
  };
  if ($('#rec')) $('#rec').onclick = () => recognize(null);
  if (cars.length) $('#bak').onclick = () => exportCars(cars, `mechanik-kopia-${today()}.json`);
  $('#inst').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#inst') && ($('#inst').hidden = true); };
  if (navigator.storage && navigator.storage.estimate) {
    const e = await navigator.storage.estimate(), el = $('#store');
    if (el) el.textContent = `Zajęte miejsce: ${(e.usage / 1048576).toFixed(1)} MB. ${workspace ? 'Kopia offline warsztatu na tym urządzeniu.' : 'Dane są tylko w tym telefonie – co jakiś czas zapisz kopię.'}`;
  }
}

// ================= Ekran: nowe / edycja auta =================
async function viewCarForm(id) {
  const car = id ? await get('cars', id) : { id: uid(), make: '', model: '', year: '', plate: '', vin: '', notes: '', photo: null, created: Date.now() };
  if (!car) return go('#/', true);
  const previous = {...car};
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
    ${id && !workspace ? `<button class="btn danger big" type="button" id="delCar" style="margin-top:28px">${ic('trash')}Usuń auto i wszystkie jego części</button>` : ''}
  </form>`;
  const f = $('#f'); bindSlots(f, draft);
  f.onsubmit = async e => {
    e.preventDefault(); const fd = new FormData(f);
    for (const k of ['make', 'model', 'year', 'plate', 'vin', 'notes']) car[k] = (fd.get(k) || '').trim();
    if (!car.make && !car.model && !car.plate) return toast('Wpisz markę, model albo numer rejestracyjny');
    if (car.year && (!/^\d{4}$/.test(car.year) || Number(car.year) < 1885 || Number(car.year) > new Date().getFullYear() + 1)) return toast('Sprawdź rok produkcji');
    car.vin = car.vin.toUpperCase();
    if (car.vin && car.vin.length !== 17 && !confirm('VIN ma inną długość niż 17 znaków. Zapisać mimo to?')) return;
    car.photo = draft.photo; car.updated = Date.now();
    markForm(car,previous,carFields);
    await put('cars', car); go(`#/car/${car.id}`, true);
  };
  if (id && !workspace) $('#delCar').onclick = async () => {
    if (await confirmDel(`Auto „${carName(car)}” razem ze wszystkimi częściami i zdjęciami`)) { await deleteCar(id); toast('Auto usunięte'); go('#/', true); }
  };
}

// ================= Ekran: auto (lista części) =================
const carFilter = {};
const conditions = new Map([
  ['', '⚪ Bez oceny'],
  ['ok', '🟢 Sprawna'],
  ['repair', '🟡 Do naprawy'],
  ['replace', '🔴 Do wymiany'],
  ['ordered', '🟠 Zamówiona'],
  ['delivered', '🔵 Dostarczona'],
  ['check', '🟣 Do sprawdzenia']
]);
const conditionLabel = p => conditions.get(p.condition || '');
const conditionFilter = new Map();
function conditionSelect(value, counts) {
  const options = counts ? [['*','Wszystkie statusy'], ...conditions] : [...conditions];
  return `<label class="f" style="display:block;margin:10px 0">
    <span>${counts ? 'Filtr statusu' : 'Status techniczny'}</span>
    <select name="condition" class="btn" style="display:block;width:100%;text-align:left;padding:10px;color-scheme:dark">
      ${options.map(([key,label]) => `<option value="${key}" ${key === value ? 'selected' : ''}>${label}${counts ? ' (' + (counts.get(key) || 0) + ')' : ''}</option>`).join('')}
    </select></label>`;
}
function partCard(p) {
  const img = p.after || p.before;
  return `<div class="part ${p.after ? '' : 'pending'}" data-href="#/part/${p.id}">
    <div class="img">${img ? `<img src="${blobUrl(img)}" alt="" loading="lazy">` : ''}
      <span class="step">${p.step}</span>${p.mounted ? `<span class="done">${svg('check')}</span>` : ''}
      ${p.after ? '' : `<button class="btn primary addpo" data-addpo="${p.id}">${ic('camera')}Zdjęcie PO</button>`}</div>
    <div class="cap"><div>${esc(p.name)}</div><span style="display:block;font-size:14px;margin:4px 0">${conditionLabel(p)}</span><small>${p.after ? esc(p.group || ' ') : 'czeka na zdjęcie PO'}</small></div></div>`;
}
async function viewCar(id) {
  const car = await get('cars', id); if (!car) return go('#/', true);
  const parts = (await partsOf(id)).sort((a, b) => a.step - b.step);
  setBar(carName(car), '#/', `<a class="txtbtn" href="#/car/${id}/edit">Edycja</a>`);
  const counts = new Map();
  for (const p of parts) if (p.group) counts.set(p.group, (counts.get(p.group) || 0) + 1);
  const groups = [...counts.keys()];
  const pend = parts.filter(p => !p.after).length, mounted = parts.filter(p => p.mounted).length;
  let flt = carFilter[id] || 'all';
  if ((flt === 'pending' && !pend) || (flt.startsWith('g:') && !counts.has(flt.slice(2)))) flt = 'all';
  const subset = parts.filter(p => flt === 'all' || (flt === 'pending' ? !p.after : 'g:' + p.group === flt));
  const totals = new Map([['*',subset.length]]);
  for (const row of subset) {
    const key = row.condition || '';
    totals.set(key,(totals.get(key) || 0)+1);
  }
  const selected = conditionFilter.get(id) ?? '*';
  const show = subset.filter(p => selected === '*' || (p.condition || '') === selected);
  const chips = [['all', `Wszystkie (${parts.length})`], ...(pend ? [['pending', `Czeka na PO (${pend})`]] : []),
    ...groups.map(g => ['g:' + g, `${g} (${counts.get(g)})`])];
  app.innerHTML = `
    <div class="stack">
      ${workspace ? '<div class="meta" role="status" id="cloudState">'+esc(syncingText)+'</div>' : ''}
      <button class="btn primary big" id="qb" >${ic('camera')}Zdjęcie PRZED demontażem</button>
      <div class="row"><a class="btn" href="#/car/${id}/newpart">${ic('plus')}Część z opisem</a><a class="btn" href="#/car/${id}/mount">${ic('tool')}Montaż ${mounted}/${parts.length}</a></div>
      ${parts.some(p => p.after) ? `<button class="btn big" id="rec">${ic('scan')}Rozpoznaj część po zdjęciu</button>` : ''}
    </div>
    <p class="hint">Szybko: zrób zdjęcie PRZED, odkręć część, potem kliknij przy niej „Zdjęcie PO”. Nazwę i notatki dopiszesz później.</p>
    ${parts.length ? `<div class="chips">${chips.map(([v, l]) => `<button class="chip ${v === flt ? 'on' : ''}" data-f="${esc(v)}">${esc(l)}</button>`).join('')}</div>
      ${conditionSelect(selected, totals)}
      ${show.length ? `<div class="grid">${show.map(partCard).join('')}</div>` : '<p class="empty">Brak części z tym statusem.</p><button id="clearStatus" class="btn">Pokaż wszystkie statusy</button>'}`
      : '<p class="empty">Brak części. Zacznij od zdjęcia PRZED demontażem.</p>'}
    <h2 class="sec">Udostępnianie i raport</h2>
    <div class="row"><button class="btn" id="exp">${ic('share')}Wyślij auto</button><a class="btn" href="#/car/${id}/report">${ic('file')}Raport PDF</a></div>`;
  const filter = $('select[name=condition]');
  if (filter) filter.onchange = () => { conditionFilter.set(id,filter.value); router(); };
  if ($('#clearStatus')) $('#clearStatus').onclick = () => { conditionFilter.delete(id); router(); };
  $('#qb').onclick = () => quickBefore(id);
  if ($('#rec')) $('#rec').onclick = () => recognize(id);
  $('#exp').onclick = async () => exportCars([await get('cars',id)], `auto-${slug(carName(car)) || 'bez-nazwy'}-${today()}.json`);
  app.querySelectorAll('.chip').forEach(c => c.onclick = () => { carFilter[id] = c.dataset.f; router(); });
  app.querySelector('.grid')?.addEventListener('click', e => {
    const b = e.target.closest('[data-addpo]');
    if (b) { quickAfter(b.dataset.addpo); return; }
    const card = e.target.closest('.part'); if (card) go(card.dataset.href);
  });
}
async function quickBefore(carId) {
  const ph = await getPhoto(true); if (!ph) return;
  const p = newPart(carId, nextStep(await partsOf(carId))); p.before = ph; mark(p,'before');
  await savePart(p);
  toast(`Zapisano krok ${p.step}. Po wymontowaniu zrób zdjęcie PO.`, 3500); router();
}
async function quickAfter(partId) {
  const ph = await getPhoto(true); if (!ph) return;
  const p = await get('parts', partId); if (!p) return;
  mark(p,'after'); p.after = ph; p.photoRevision = uid(); p.updated = Date.now(); await savePart(p);
  toast(`Dodano zdjęcie PO do kroku ${p.step}`); router();
}

// ================= Ekran: dodawanie / edycja części =================
async function viewPartForm(id, carId) {
  let part;
  if (id) { part = await get('parts', id); if (!part) return go('#/', true); carId = part.carId; }
  const car = await get('cars', carId); if (!car) return go('#/', true);
  const siblings = await partsOf(carId);
  if (!part) part = newPart(carId, nextStep(siblings));
  const previous = {...part};
  const draft = Object.fromEntries(PHOTO_KEYS.map(k => [k,part[k]]));
  const groups = [...new Set(siblings.map(p => p.group).filter(Boolean))];
  setBar(id ? 'Edytuj część' : 'Nowa część', id ? `#/part/${id}` : `#/car/${carId}`);
  app.innerHTML = `<form id="f" autocomplete="off">
    ${conditionSelect(part.condition || '')}
    ${slotHtml('before', '1. PRZED demontażem – część na swoim miejscu', draft.before, 'Zrób zdjęcie, zanim cokolwiek odkręcisz')}
    ${slotHtml('after', '2. PO demontażu – sama część', draft.after, 'Możesz dodać później')}
    <details style="margin:12px 0"><summary class="btn">Dodatkowe ujęcia do AI · bok i tył</summary>
      <p class="hint">Zrób zdjęcia tej samej części z innych stron, najlepiej na jednolitym tle.</p>
      ${slotHtml('side','PO · bok', draft.side)}
      ${slotHtml('rear','PO · tył', draft.rear)}
    </details>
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
    if (!draft.after && (draft.side || draft.rear)) return toast('Dodaj główne zdjęcie PO lub usuń dodatkowe ujęcia');
    if (VIEWS.some(k => part[k] !== draft[k])) part.photoRevision = uid();
    Object.assign(part, draft);
    const requested = Number(fd.get('step') || part.step);
    if (!Number.isSafeInteger(requested) || requested < 1) return toast('Podaj poprawny numer kroku');
    if (requested !== part.step && siblings.some(p => p.id !== part.id && p.step === requested)) return toast('Ten numer kroku jest już zajęty');
    part.step = requested;
    part.condition = fd.get('condition');
    part.name = (fd.get('name') || '').trim() || `Część ${part.step}`;
    part.group = (fd.get('group') || '').trim();
    part.notes = (fd.get('notes') || '').trim();
    part.updated = Date.now();
    markForm(part,previous,partFields);
    await savePart(part);
    toast('Zapisano'); go(`#/part/${part.id}`, true);
  };
}

// ================= Ekran: część (zdjęcie PRZED na górze) =================
function thumb(key, label, blob) {
  return blob
    ? `<button class="thumb has" data-full="${key}"><img src="${blobUrl(blob)}" alt=""><span class="tag">${label}</span></button>`
    : `<button class="thumb" data-add="${key}"><span class="add">${ic('camera')}<span>Dodaj zdjęcie:<br>${label}</span></span></button>`;
}
async function viewPart(id) {
  const p = await get('parts', id); if (!p) return go('#/', true);
  const car = await get('cars', p.carId); if (!car) return go('#/', true);
  const sib = (await partsOf(p.carId)).sort((a, b) => a.step - b.step);
  const i = sib.findIndex(x => x.id === id), prev = sib[i - 1], next = sib[i + 1];
  setBar(`${p.step}. ${p.name}`, stack.at(-2) === `#/car/${p.carId}/mount` ? stack.at(-2) : `#/car/${p.carId}`, `<a class="txtbtn" href="#/part/${id}/edit">Edycja</a>`);
  app.innerHTML = `
    ${conditionSelect(p.condition || '')}
    <div class="photo-main" id="pm">${p.before ? '<span class="tag acc">PRZED – tak ma być zamontowane</span>' : '<p class="empty">Brak zdjęcia PRZED</p>'}</div>
    ${p.before ? `<button class="btn primary" id="ghost" style="width:100%;margin-top:8px">${ic('layers')}Porównaj na żywo z PRZED (nakładka)</button>
    <button class="btn" id="ann" style="width:100%;margin-top:8px">${ic('pen')}Zaznacz na zdjęciu (strzałka, kółko, tekst)</button>` : ''}
    <div class="thumbs">${thumb('after', 'PO – sama część', p.after)}${thumb('fasteners', 'Śruby', p.fasteners)}</div>
    ${p.side || p.rear ? `<div class="thumbs">${p.side ? thumb('side','Bok',p.side) : ''}${p.rear ? thumb('rear','Tył',p.rear) : ''}</div>` : ''}
    ${p.notes ? `<div class="card notes"  style="margin-top:12px">${esc(p.notes)}</div>` : ''}
    <h2 class="sec">Notatki głosowe</h2>
    ${(p.voices || []).map((v, k) => `<div class="voice"><audio controls preload="metadata" src="${blobUrl(v.blob)}"></audio><span class="meta">${fmtTime(v.dur || 0)}</span><button data-delvoice="${k}" aria-label="Usuń notatkę">${svg('trash')}</button></div>`).join('')}
    <button class="btn" id="voice" style="width:100%">${ic('mic')}Nagraj notatkę głosową</button>
    ${p.editor ? `<p class="meta">Edytował(a) · ${esc(p.editor)}</p>` : ''}
    <p class="meta">${esc(carName(car))}${p.group ? ` · ${esc(p.group)}` : ''} · pozycja ${i + 1} z ${sib.length}</p>
    <button class="btn big ${p.mounted ? 'ok' : ''}" id="mnt">${p.mounted ? ic('check') + 'Zamontowane' : ic('tool') + 'Oznacz jako zamontowane'}</button>
    <div class="row" style="margin-top:10px">
      ${prev ? `<button class="btn" data-nav="${prev.id}">${svg('left')}Krok ${prev.step}</button>` : ''}
      ${next ? `<button class="btn" data-nav="${next.id}">Krok ${next.step}${svg('right')}</button>` : ''}
    </div>
    <button class="btn danger" id="del" style="width:100%;margin-top:30px">${ic('trash')}Usuń tę część</button>`;

  const status = $('select[name=condition]');
  status.onchange = async () => {
    const value = status.value;
    status.disabled = true;
    try {
      await editPart(id, row => { row.condition = value; }, 'condition');
      toast('Zapisano · ' + conditions.get(value));
      if (status.isConnected) await router();
    } catch (err) { status.value = p.condition || ''; problem(err); }
    finally { status.disabled = false; }
  };
  $('#voice').onclick = async () => {
    const v = await recordVoice(); if (!v) return;
    mark(p,'voices'); p.voices = [...(p.voices || []), v]; p.updated = Date.now(); await savePart(p); toast('Notatka głosowa zapisana'); router();
  };
  app.querySelectorAll('[data-delvoice]').forEach(b => b.onclick = async () => {
    if (!await confirmDel('Ta notatka głosowa')) return;
    mark(p,'voices'); p.voices.splice(+b.dataset.delvoice, 1); await savePart(p); router();
  });
  if (p.before) {
    $('#ghost').onclick = async () => {
      const c = await annotatedCanvas(p.before, p.shapes);
      const r = await inAppCamera({ ghost: c.toDataURL('image/jpeg', 0.85), title: 'Ustaw telefon tak jak na zdjęciu PRZED. Dotknij ekranu, aby pokazać/ukryć nakładkę.' });
      if (r === 'mounted') { await editPart(id, row => { row.mounted = true; }); toast(`Krok ${p.step} zamontowany`); router(); }
    };
    const cv = await annotatedCanvas(p.before, p.shapes);
    const pm = $('#pm'); if (!pm) return;
    pm.prepend(cv);
    cv.onclick = () => showFull(cv.toDataURL('image/jpeg', 0.9));
    $('#ann').onclick = async () => {
      const s = await annotate(p.before, p.shapes);
      if (s) { mark(p,'before'); p.shapes = s; p.updated = Date.now(); await savePart(p); toast('Zaznaczenia zapisane'); router(); }
    };
  }
  app.querySelectorAll('[data-full]').forEach(b => b.onclick = () => showFull(blobUrl(p[b.dataset.full])));
  app.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => {
    const ph = await getPhoto(true); if (!ph) return;
    if (b.dataset.add === 'after') p.photoRevision = uid();
    mark(p,b.dataset.add); p[b.dataset.add] = ph; p.updated = Date.now(); await savePart(p); router();
  });
  app.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => go(`#/part/${b.dataset.nav}`, true));
  $('#mnt').onclick = async () => { await editPart(id, row => { row.mounted = !row.mounted; }); router(); };
  $('#del').onclick = async () => {
    if (await confirmDel(`Część „${p.name}” i jej zdjęcia`)) { await removePart(p.carId,id); toast('Część usunięta'); go(`#/car/${p.carId}`, true); }
  };
}

// ================= Ekran: tryb montażu =================
async function viewMount(carId) {
  const car = await get('cars', carId); if (!car) return go('#/', true);
  const parts = (await partsOf(carId)).sort((a, b) => b.step - a.step);
  let done = parts.filter(p => p.mounted).length, n = parts.length;
  setBar('Montaż: ' + carName(car), `#/car/${carId}`);
  app.innerHTML = `
    ${workspace ? '<div class="meta" role="status" id="cloudState">'+esc(syncingText)+'</div>' : ''}
    <div class="card"><b id="total">Zamontowano ${done} z ${n}</b>
      <div class="progress"><i style="width:${n ? done / n * 100 : 0}%"></i></div>
      <div class="meta">Montuj od góry listy – to odwrotna kolejność demontażu. Kliknij część, żeby zobaczyć zdjęcie PRZED.</div></div>
    <div id="finished" class="card ok-box" ${n && done === n ? "" : "hidden"}>Wszystko zamontowane. Sprawdź, czy na stole nie zostały żadne śruby!</div>
    <div style="margin-top:12px">${parts.map(p => {
      const img = p.after || p.before;
      return `<div class="mrow ${p.mounted ? 'done' : ''}"><button class="chk" data-t="${p.id}" aria-pressed="${!!p.mounted}" aria-label="Zamontowane – ${esc(p.name)}">${p.mounted ? svg('check') : ''}</button>
        ${img ? `<img src="${blobUrl(img)}" alt="" loading="lazy">` : ''}
        <a href="#/part/${p.id}"><b>${p.step}. ${esc(p.name)}</b><div style="font-size:14px">${conditionLabel(p)}</div><div class="meta">${esc([p.group, p.notes].filter(Boolean).join(' · ')) || '&nbsp;'}</div></a></div>`;
    }).join('') || '<p class="empty">Brak części.</p>'}</div>
    <button class="btn ghost" id="rst" ${done ? '' : 'hidden'}>Wyzeruj montaż (odznacz wszystko)</button>`;
  const byId = new Map(parts.map(p => [p.id, p]));
  const view = $('#total');
  app.querySelectorAll('[data-t]').forEach(b => b.onclick = async () => {
    const p = byId.get(b.dataset.t);
    const mounted = !p.mounted;
    b.disabled = true;
    try {
      await editPart(p.id, row => { row.mounted = mounted; });
      if (!view.isConnected) return;
      p.mounted = mounted;
      done += mounted ? 1 : -1;
      b.closest('.mrow').classList.toggle('done', mounted);
      b.setAttribute('aria-pressed', String(mounted));
      b.innerHTML = mounted ? svg('check') : '';
      view.textContent = `Zamontowano ${done} z ${n}`;
      $('.progress i').style.width = (done / n * 100) + '%';
      $('#finished').hidden = done !== n;
      $('#rst').hidden = !done;
    } catch (err) { problem(err); }
    finally { b.disabled = false; }
  });
  const rst = $('#rst');
  if (rst) rst.onclick = async () => {
    if (await ask('Wyzerować montaż?', 'Wszystkie części zostaną odznaczone jako niezamontowane. Zdjęcia zostają.', [{ label: 'Wyzeruj', value: true, cls: 'primary' }, { label: 'Anuluj', value: false }])) {
      await writeBoth((cars, store, guard) => {
        store.index('carId').openCursor(carId).onsuccess = guard(cursor => {
          if (!cursor) return;
          const row = cursor.value;
          if (row.mounted) cursor.update(mark({ ...row, mounted: false, updated: Date.now() },'mounted'));
          cursor.continue();
        });
        cars.get(carId).onsuccess = guard(c => { if (c) cars.put({ ...c, updated: Date.now() }); });
      });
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
      <p>Status techniczny · ${conditionLabel(p)}</p>
      ${p.notes ? `<p class="notes">${esc(p.notes)}</p>` : ''}
      <div class="rp-imgs">${fig(before, 'Przed demontażem')}${fig(p.after && blobUrl(p.after), 'Po demontażu')}${fig(p.side && blobUrl(p.side), 'Bok')}${fig(p.rear && blobUrl(p.rear), 'Tył')}${fig(p.fasteners && blobUrl(p.fasteners), 'Śruby / elementy złączne')}</div></section>`;
  }
  app.innerHTML = `
    <div class="noprint"><button class="btn primary big" id="pr">${ic('printer')}Zapisz jako PDF / drukuj</button>
    <p class="hint">W oknie drukowania wybierz drukarkę „Zapisz jako PDF”.</p></div>
    <div class="report"><h1>${esc(carName(car))}</h1>
      <p class="meta2">${esc([car.plate, car.vin && 'VIN: ' + car.vin].filter(Boolean).join(' · '))}${car.plate || car.vin ? '<br>' : ''}Raport z dnia ${new Date().toLocaleDateString('pl-PL')} · liczba części: ${parts.length}</p>
      ${car.notes ? `<p class="notes">${esc(car.notes)}</p>` : ''}
      ${html || '<p>Brak części.</p>'}</div>`;
  $('#pr').onclick = () => window.print();
}

// ================= Eksport / import (kopia i wymiana między mechanikami) =================
const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
function check(valid, message = 'Nieprawidłowa zawartość kopii') {
  if (!valid) throw new Error(message);
}
// Synchronizacja plikowa. Historia zmian jest osobna dla każdego pola.
// Zbiory identyfikatorów pozwalają porównywać wersje bez zegarów telefonów.
const carFields = {make:'Marka',model:'Model',plate:'Rejestracja',vin:'VIN',year:'Rok',notes:'Notatki',photo:'Zdjęcie auta'};
const partFields = {condition:'Status techniczny',step:'Krok',name:'Nazwa',group:'Grupa',notes:'Notatki',mounted:'Montaż',before:'PRZED i zaznaczenia',after:'Ujęcia PO',fasteners:'Śruby',voices:'Nagrania'};
const fieldsOf = k => k === 'before' ? ['before','shapes'] : k === 'after' ? VIEWS : [k];
const mechanic = () => account?.name || localStorage.getItem('mechanik-name') || 'Mechanik';
function mark(row, ...keys) {
  if (!keys.length) return row;
  row.historyByField ||= {};
  const revision = uid();
  for (const k of keys) {
    const prior = row.historyByField[k]?.ids || [];
    row.historyByField[k] = {ids:[...prior,revision], by:mechanic()};
  }
  row.editor = mechanic();
  return row;
}
function markForm(row, previous, fields) {
  const keys = Object.keys(fields).filter(k => fieldsOf(k).some(f => previous[f] !== row[f]));
  mark(row,...keys);
}
function pickMechanic() {
  const name = prompt('Twoje imię lub inicjały na tym telefonie', mechanic());
  if (!name?.trim()) return;
  localStorage.setItem('mechanik-name',name.trim().slice(0,40));
  router();
}
async function removePart(carId, id) {
  await writeBoth((cars,parts,guard) => {
    cars.get(carId).onsuccess = guard(c => {
      check(c,'Brak auta');
      c.removed = [...new Set([...(c.removed || []),id])];
      c.updated = Date.now();
      cars.put(c); parts.delete(id);
    });
  });
}
function validateHistory(row,fields) {
  const h = row.historyByField;
  if (h == null) return;
  check(typeof h === 'object' && !Array.isArray(h));
  for (const [k,v] of Object.entries(h)) {
    check(Object.hasOwn(fields,k) && typeof v?.by === 'string' && Array.isArray(v.ids) &&
      v.ids.every(x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(x)));
  }
}
async function equalValue(a,b) {
  if (a === b) return true;
  if (a == null || b == null) return a == null && b == null;
  if (a instanceof Blob && b instanceof Blob) {
    if (a.size !== b.size || a.type !== b.type) return false;
    const left = new Uint8Array(await a.arrayBuffer()), right = new Uint8Array(await b.arrayBuffer());
    return left.every((v,i) => v === right[i]);
  }
  return JSON.stringify(a) === JSON.stringify(b);
}
async function sameField(a,b,key) {
  if (key === 'condition') return (a.condition || '') === (b.condition || '');
  if (key === 'voices') {
    const x = a.voices || [], y = b.voices || [];
    if (x.length !== y.length) return false;
    for (let i=0;i<x.length;i++) if (!await equalValue(x[i].blob,y[i].blob)) return false;
    return true;
  }
  for (const f of fieldsOf(key)) if (!await equalValue(a[f],b[f])) return false;
  return true;
}
function fieldText(row,key) {
  if (key === 'condition') return conditionLabel(row);
  if (key === 'mounted') return row.mounted ? 'zamontowane' : 'do montażu';
  if (key === 'voices') return 'Nagrań: ' + (row.voices?.length || 0);
  if (key === 'photo' || PHOTO_KEYS.includes(key)) return 'Zdjęć: ' + fieldsOf(key).filter(k=>row[k] instanceof Blob).length;
  return String(row[key] ?? '') || '(puste)';
}
const cancelSync = {label:'Anuluj scalanie',value:'cancel'};
function compareMedia(a,b,key) {
  if (key !== 'voices' && key !== 'photo' && !PHOTO_KEYS.includes(key)) return;
  const panel = document.createElement('div');
  for (const [label,row] of [['Tutaj',a],['Z pliku',b]]) {
    const title = document.createElement('h3');
    title.textContent = label;
    panel.append(title);
    if (key === 'voices') {
      for (const voice of row.voices || []) {
        const audio = document.createElement('audio');
        audio.controls = true; audio.src = blobUrl(voice.blob);
        audio.style.width = '100%'; panel.append(audio);
      }
    } else for (const k of fieldsOf(key)) {
      if (!(row[k] instanceof Blob)) continue;
      const img = document.createElement('img');
      img.className = 'match-q'; img.src = blobUrl(row[k]); panel.append(img);
    }
  }
  return panel;
}
async function mergeFields(local, incoming, labels, stats) {
  const result = {...local,historyByField:{...local.historyByField}};
  for (const [key,label] of Object.entries(labels)) {
    const left = local.historyByField?.[key], right = incoming.historyByField?.[key];
    const a = new Set(left?.ids), b = new Set(right?.ids);
    const newHere = [...a].some(id=>!b.has(id)), newThere = [...b].some(id=>!a.has(id));
    if (newHere && !newThere) continue;
    if (!newHere && !newThere && a.size) continue;
    let take = newThere && !newHere;
    let resolved = false;
    if (!take && !await sameField(local,incoming,key)) {
      check(stats.mode !== 'auto','Konflikt zmian. Na ekranie głównym wybierz Synchronizuj.');
      resolved = true; stats.conflicts++;
      const choice = await ask((local.name || carName(local)) + ' · ' + label,
        'Tutaj (' + (left?.by || mechanic()) + '): ' + fieldText(local,key) +
        '\n\nZ pliku (' + (right?.by || stats.sender) + '): ' + fieldText(incoming,key),
        [{label:'Zachowaj moje',value:'local'},{label:'Użyj z pliku',value:'remote'},
          ...(key === 'notes' && local.notes && incoming.notes ? [{label:'Połącz obie notatki',value:'both'}] : []),
          cancelSync],compareMedia(local,incoming,key));
      if (!choice || choice === 'cancel') return null;
      take = choice === 'remote';
      if (choice === 'both') { result.notes = local.notes + '\n' + incoming.notes; stats.fields++; }
    }
    if (take) {
      for (const f of fieldsOf(key)) result[f] = incoming[f];
      if (key === 'after') { result.photoRevision = uid(); delete result.emb; delete result.embSig; }
      result.editor = right?.by || stats.sender;
      stats.fields++;
    }
    if (newHere || newThere) result.historyByField[key] = {ids:[...new Set([...a,...b])],by:(take ? right : left)?.by || mechanic()};
    if (resolved) mark(result,key);
  }
  return result;
}
async function mergeEntry(local, entry, sender, mode) {
  const stats = {sender, mode, added:0, fields:0, conflicts:0, renumber:0, deleted:0};
  const merged = await mergeFields(local,entry.car,carFields,stats);
  if (!merged) return null;
  const existing = await partsOf(local.id);
  const rows = new Map(existing.map(p=>[p.id,p]));
  const removed = new Set(local.removed || []);
  for (const id of entry.car.removed || []) {
    const p = rows.get(id);
    if (p) {
      check(mode !== 'auto','Potwierdź usunięcie. Na ekranie głównym wybierz Synchronizuj.');
      const decision = await ask('Usunięto na drugim telefonie',p.name,
        [{label:'Zachowaj część',value:'keep'},{label:'Usuń również tutaj',value:'delete',cls:'danger'},cancelSync]);
      if (!decision || decision === 'cancel') return null;
      if (decision === 'keep') continue;
      rows.delete(id); stats.deleted++;
    }
    removed.add(id);
  }
  for (const p of entry.parts) {
    if (removed.has(p.id)) {
      check(mode !== 'auto','Potwierdź usunięcie. Na ekranie głównym wybierz Synchronizuj.');
      const decision = await ask('Część usunięta tutaj',p.name,
        [{label:'Pomiń',value:'skip'},{label:'Przywróć z pliku',value:'restore'},cancelSync]);
      if (!decision || decision === 'cancel') return null;
      if (decision === 'skip') continue;
      removed.delete(p.id);
    }
    const current = rows.get(p.id);
    if (!current) { rows.set(p.id,p); stats.added++; continue; }
    const row = await mergeFields(current,p,partFields,stats);
    if (!row) return null;
    rows.set(row.id,row);
  }
  merged.removed = [...removed];
  const parts = [...rows.values()];
  let next = nextStep(parts);
  const used = new Set();
  for (const row of parts.sort((a,b)=>a.step-b.step || (a.id < b.id ? -1 : 1))) {
    if (used.has(row.step)) {
      check(Number.isSafeInteger(next),'Brak wolnego numeru kroku');
      row.step = next++; mark(row,'step'); stats.renumber++;
    }
    used.add(row.step);
  }
  if (mode === 'auto') {
    check(!stats.renumber,'Powtórzone kroki. Na ekranie głównym wybierz Synchronizuj.');
    return {car:merged,parts};
  }
  const ok = await ask('Połącz zmiany · ' + carName(merged),
    'Plik od: ' + sender + '\nNowe części: ' + stats.added + '\nPola z pliku: ' + stats.fields +
    '\nRozstrzygnięte konflikty: ' + stats.conflicts + '\nUsunięcia: ' + stats.deleted +
    '\nRazem części: ' + parts.length + (stats.renumber ? '\nPowtórzone kroki przeniesione na koniec: ' + stats.renumber + '. Sprawdź kolejność montażu.' : ''),
    [{label:'Zapisz połączone auto',value:true,cls:'primary'},{label:'Anuluj',value:false}]);
  return ok ? {car:merged,parts} : null;
}


function validateBackup(data) {
  check(data?.app === 'przed-po' && data.version === 1 && Array.isArray(data.cars),
    'Nieznany format lub wersja kopii');
  const ids = new Set(), cars = new Set();
  function record(obj, seen, fields) {
    check(typeof obj?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(obj.id) &&
      !seen.has(obj.id) && !(obj.id in Object.prototype), 'Nieprawidłowy lub powtórzony identyfikator');
    seen.add(obj.id);
    for (const k of fields) check(obj[k] == null || typeof obj[k] === 'string');
  }
  for (const entry of data.cars) {
    const { car, parts } = entry || {};
    record(car, cars, ['make','model','year','plate','vin','notes']);
    validateHistory(car,carFields);
    check(Array.isArray(car.removed ?? []) && (car.removed || []).every(id => typeof id === 'string'));
    const removed = new Set(car.removed);
    check(Array.isArray(parts));
    for (const p of parts) {
      record(p, ids, ['name','group','notes']);
      validateHistory(p,partFields);
      check(conditions.has(p.condition ?? ''),'Nieznany status techniczny');
      check(!removed.has(p.id));
      check(p.carId === car.id && Number.isSafeInteger(p.step) && p.step > 0, 'Błędny samochód lub krok części');
      check(p.mounted == null || typeof p.mounted === 'boolean');
      check(Array.isArray(p.voices ?? []) && Array.isArray(p.shapes ?? []));
      for (const v of p.voices || []) check(v?.blob && Number.isFinite(v.dur ?? 0));
      for (const a of p.shapes || []) check(Array.isArray(a?.pts) && a.pts.length &&
        a.pts.every(pt => Array.isArray(pt) && pt.length === 2 && pt.every(Number.isFinite)));
    }
  }
}

async function dataURLToBlob(d, audio = false) {
  if (d == null) return null;
  const pattern = audio ? /^data:audio\/(webm|mp4|ogg|aac|wav|mpeg)(;codecs=[^;,]+)?;base64,/i
    : /^data:image\/(jpeg|png|webp);base64,/i;
  check(typeof d === 'string' && pattern.test(d), 'Nieprawidłowy format zdjęcia lub nagrania');
  const blob = await (await fetch(d)).blob();
  check(blob.size > 0, 'Pusty plik');
  if (!audio) {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(blob);
      bitmap.close?.();
    } else {
      const img = new Image();
      img.src = d;
      await img.decode();
    }
  }
  return blob;
}

async function exportCars(cars, fname, sources=null) {
  toast('Przygotowuję plik…');
  const chunks = [`{"app":"przed-po","version":1,"sender":${JSON.stringify(mechanic())},"exported":"${new Date().toISOString()}","cars":[`];
  for (const [i, item] of cars.entries()) {
    const cloud = sources ? (await unpackCloud(sources[i].doc,null)).entry : null;
    const car = cloud?.car || item;
    const c = { ...car, photo: car.photo ? await blobToDataURL(car.photo) : null };
    delete c._cloud;
    chunks.push(new Blob([i ? ',' : '', '{"car":', JSON.stringify(c), ',"parts":[']));
    const rows = cloud?.parts || await partsOf(car.id);
    for (const [j, p] of rows.entries()) {
      if (j % 10 === 0) toast(`Eksport auta ${i+1}/${cars.length}, część ${j+1}/${rows.length}`);
      const q = { ...p, voices: [] };
      for (const k of PHOTO_KEYS) q[k] = p[k] ? await blobToDataURL(p[k]) : null;
      for (const v of p.voices || []) q.voices.push({ ...v, blob: await blobToDataURL(v.blob) });
      delete q.emb; delete q.embSig;
      chunks.push(new Blob([j ? ',' : '', JSON.stringify(q)]));
    }
    chunks.push(']}');
  }
  chunks.push(']}');
  const file = new File(chunks, fname, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: fname }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  toast(`Sprawdź plik w „Pobranych” (${(file.size / 1048576).toFixed(1)} MB). Możesz go wysłać np. WhatsAppem.`, 5000);
}

async function importFile() {
  const inp = $('#importFile'); inp.value = '';
  const f = await new Promise(res => { inp.onchange = () => res(inp.files[0] || null); inp.oncancel = () => res(null); inp.click(); });
  if (!f) return;
  toast('Wczytuję…');
  let n = 0;
  try {
    const data = JSON.parse(await f.text());
    validateBackup(data);
    for (const entry of data.cars) {
      let car = entry.car;
      delete car._cloud;
      let replace = false;
      const local = await get('cars', car.id);
      let merge = false;
      if (local) {
        const ch = await ask('To auto już jest w telefonie', `„${carName(car)}” jest już zapisane. Co zrobić z wersją z pliku?`, [
          { label: 'Połącz zmiany obu mechaników', value: 'merge', cls: 'primary' },
          ...(workspace ? [] : [{ label: 'Zastąp moją wersję wersją z pliku', value: 'replace', cls: 'danger' }]),
          { label: 'Dodaj jako osobne auto (kopia)', value: 'copy' },
          { label: 'Pomiń', value: 'skip' }]);
        if (!ch || ch === 'skip') continue;
        merge = ch === 'merge';
        replace = merge || ch === 'replace';
        if (!replace) {
          car.removed = []; car.id = uid(); car.model = (car.model || '') + ' (kopia)';
          for (const p of entry.parts) { p.id = uid(); p.carId = car.id; }
        }
      }
      car.photo = await dataURLToBlob(car.photo);
      for (const p of entry.parts) {
        for (const k of PHOTO_KEYS) p[k] = await dataURLToBlob(p[k]);
        for (const v of p.voices || []) v.blob = await dataURLToBlob(v.blob, true);
        delete p.emb; delete p.embSig;
      }
      let rows = entry.parts;
      if (merge) {
        const result = await mergeEntry(local,entry,typeof data.sender === 'string' ? data.sender : 'Drugi mechanik');
        if (!result) continue;
        car = result.car; rows = result.parts;
      }
      if (workspace && replace && local._cloud) car._cloud = local._cloud;
      car.updated = Date.now();
      await replaceCar(car.id, car, rows, replace, local);
      n++;
    }
  } catch (err) {
    if (n) router();
    toast(`Import przerwany. Zapisane auta: ${n}. ` + (err.name === 'QuotaExceededError' ?
      'Brak miejsca.' : err.name === 'ConstraintError' ? 'Konflikt identyfikatorów.' : err.message), 8000);
    return;
  }
  toast(n ? `Wczytano ${n} ${plAuto(n)}` : 'Nic nie wczytano', 3500);
  router();
}

// Warsztat online. Tylko publiczny identyfikator klienta. Dostęp sprawdza Supabase RLS.
const SERVER = 'https://xupbpiklbhzmynyaepoe.supabase.co';
const PUBLIC_KEY = 'sb_publishable_12dCIRW5L1gQZ3Rlg6OEoQ_1XGwdpD6';
const SESSION = 'mechanik-cloud-v1';
function readLogin() {
  try { return JSON.parse(localStorage.getItem(SESSION)); } catch { return null; }
}
const account = readLogin();
const workspace = account?.id;
const statusKey = 'mechanik-status-' + workspace;
let busyCloud = false, syncingText = '', pendingTimer, importing = false;
function showCloud(text) {
  syncingText = text;
  const target = $('#cloudState');
  if (target) target.textContent = text;
  const button = $('#syncNow');
  if (button) button.disabled = busyCloud;
}
function cloudBox() {
  if (!workspace) return `<a class="btn" href="#/login">☁ Zaloguj do warsztatu</a>
    <p class="meta">Tryb lokalny · dane na tym urządzeniu</p>`;
  return `<section class="card">
    <b>☁ Warsztat · ${esc(account.name)}</b>
    <p class="meta" role="status" id="cloudState">${esc(syncingText || 'Sprawdzam połączenie…')}</p>
    <div class="row"><button id="syncNow" class="btn" ${busyCloud ? 'disabled' : ''}>Synchronizuj</button>
    ${account.admin ? '<a href="#/admin" class="btn primary">Panel administratora</a>':''}
    <button id="logout" class="btn ghost">Wyloguj</button></div></section>`;
}
function attachCloud() {
  if (!workspace) return;
  $('#syncNow').onclick = () => syncWorkshop(true);
  $('#logout').onclick = async () => {
    if (busyCloud) return toast('Poczekaj na zakończenie synchronizacji');
    if (!await ask('Wylogować?', 'Kopia offline zostanie na urządzeniu. Niewysłane zmiany trafią do warsztatu po następnym logowaniu na to samo konto.', [{label:'Wyloguj',value:true},{label:'Anuluj',value:false}])) return;
    const saved = readLogin();
    localStorage.removeItem(SESSION);
    if (saved && navigator.onLine) await requestCloud('/auth/v1/logout?scope=local',{method:'POST'},saved.access).catch(()=>{});
    restartWorkspace();
  };
}
function restartWorkspace() {
  history.replaceState(null,'','#/');
  location.reload();
}
async function requestCloud(path, opts = {}, token) {
  const ctrl = new AbortController();
  const timer = setTimeout(()=>ctrl.abort(),45000);
  try {
    return await fetch(SERVER + path,{...opts, signal:ctrl.signal, cache:'no-store',redirect:'error',
      headers:{apikey:PUBLIC_KEY,...(token ? {Authorization:'Bearer '+token}:{}),...opts.headers}});
  } finally { clearTimeout(timer); }
}
async function loginRequest(grant,body) {
  const r = await requestCloud('/auth/v1/token?grant_type='+grant,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  check(r.ok,grant === 'password' ? 'Nie udało się zalogować. Sprawdź adres i hasło.' : 'Sesja wygasła. Zaloguj się ponownie.');
  const result = await r.json();
  return {id:result.user.id,access:result.access_token,refresh:result.refresh_token,
    expires:Date.now()+result.expires_in*1000};
}
async function membership(token) {
  const r = await requestCloud('/rest/v1/mechanik_members?select=user_id,display_name,is_admin',{},token.access);
  check(r.ok,'Nie udało się sprawdzić dostępu do warsztatu.');
  const member = (await r.json()).find(x=>x.user_id===token.id);
  check(member,'Brak dostępu do warsztatu. Skontaktuj się z administratorem.');
  return member;
}
const PROFILE_KEY = 'mechanik-profiles-v1';
function readProfiles(raw) {
  const data = JSON.parse(raw);
  check(data?.app === 'mechanik-profiles' && Array.isArray(data.profiles) && data.profiles.length > 0 && data.profiles.length <= 10,'Wybierz plik z profilami warsztatu.');
  return data.profiles.map(({name,email})=>{
    check(typeof name === 'string' && name.trim() && name.length<=40 &&
      typeof email === 'string' && email.length<=254 && /^[^@\s]+@[^@\s]+$/.test(email),'Nieprawidłowy profil');
    return {name:name.trim(),email};
  });
}
async function viewLogin() {
  if (workspace) return go('#/',true);
  setBar('Warsztat', '#/');
  app.innerHTML = `<form id="cloudLogin" class="stack">
    <h2>Logowanie mechanika</h2>
    <p class="meta">Konto przydziela administrator. Dane warsztatu są osobne od lokalnych aut. Loguj się tylko na zaufanym telefonie. Sesja i kopia offline zostaną na urządzeniu.</p>
    <div id="profiles" class="row"></div>
    <label class="f" id="address"><span>E-mail</span><input type="email" name="email" autocomplete="username" required></label>
    <label class="f"><span>Hasło</span><input type="password" name="password" autocomplete="current-password" required></label>
    <button class="btn primary big" type="submit">Zaloguj</button>
    <p role="alert" id="loginError"></p>
    <input type="file" id="profileFile" accept=".json,application/json,text/plain" hidden>
    <button class="btn" type="button" id="readProfiles">Wczytaj profile warsztatu</button>
    <button class="btn ghost" type="button" id="forgetProfiles" hidden>Usuń profile z tego urządzenia</button><a class="btn" href="#/">Pracuj lokalnie</a>
  </form>`;
  const form = $('#cloudLogin');
  const picker = $('#profileFile');
  const message = $('#loginError');
  const email = form.elements.email;
  const profiles = $('#profiles');
  const forget = $('#forgetProfiles');
  function choose(button, address) {
    for (const b of profiles.children) {
      b.classList.toggle('primary',b === button);
      b.setAttribute('aria-pressed',String(b===button));
    }
    form.elements.password.value = '';
    message.textContent = '';
    email.value = address;
    email.readOnly = !!address;
    $('#address').hidden = !!address;
  }
  function draw(rows) {
    profiles.replaceChildren();
    profiles.hidden = !rows.length;
    forget.hidden = !rows.length;
    if (rows.length) for (const row of [...rows,{name:'Inne konto',email:''}]) {
      const b = document.createElement('button');
      b.type='button'; b.className='btn'; b.textContent=row.name;
      b.onclick=()=>{ choose(b,row.email); (row.email ? form.elements.password : email).focus(); };
      profiles.append(b);
    }
    choose(profiles.firstElementChild,rows[0]?.email || '');
  }
  try { draw(readProfiles(localStorage.getItem(PROFILE_KEY))); } catch { draw([]); }
  $('#readProfiles').onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0]; if (!file) return;
    picker.value='';
    try {
      check(file.size<16384,'Wybierz mały plik profili, nie kopię auta.');
      const rows=readProfiles(await file.text());
      if (!confirm('Zapisać na tym urządzeniu profile: '+rows.map(r=>r.name+' ('+r.email+')').join(', ')+'?')) return;
      localStorage.setItem(PROFILE_KEY,JSON.stringify({app:'mechanik-profiles',profiles:rows}));
      draw(rows);
    } catch (err) { message.textContent=err.message; }
  };
  forget.onclick=()=>{ localStorage.removeItem(PROFILE_KEY); draw([]); };
  form.onsubmit = async e => {
    e.preventDefault();
    const button = $('button[type=submit]',form);
    button.disabled = true;
    message.textContent = 'Sprawdzam dostęp…';
    try {
      const login = email.value.trim();
      const session = await loginRequest('password',{email:login,password:form.elements.password.value});
      if (login !== email.value.trim()) return;
      const member = await membership(session);
      session.name = member.display_name;
      session.admin = member.is_admin === true;
      if (!form.isConnected || login !== email.value.trim()) return;
      localStorage.setItem(SESSION,JSON.stringify(session));
      restartWorkspace();
    } catch (err) {
      message.textContent = err.message;
      button.disabled = false;
    }
  };
}
async function tokenForWorkshop() {
  let session = readLogin();
  check(workspace && session?.id === workspace,'Zaloguj się ponownie.');
  if (session.expires <= Date.now()+90000) {
    const next = await loginRequest('refresh_token',{refresh_token:session.refresh});
    check(next.id === workspace && readLogin()?.refresh === session.refresh,'Sesja zmieniona. Odśwież stronę.');
    session = {...next,name:session.name,admin:session.admin};
    localStorage.setItem(SESSION,JSON.stringify(session));
  }
  return session;
}
async function api(path,opts) {
  const r = await requestCloud(path,opts,(await tokenForWorkshop()).access);
  if (r.status === 401 || r.status === 403) throw Error('Sprawdź dostęp i zaloguj się ponownie.');
  return r;
}
const carsAPI = '/rest/v1/mechanik_cars';
const objectAPI = '/storage/v1/object/';
// Pliki w Storage są niezmienne. Ich nazwy to skróty SHA-256 treści.
async function digest(blob) {
  const data = await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(data),v=>v.toString(16).padStart(2,'0')).join('');
}
async function mapFiles(entry, convert) {
  const car = {...entry.car}, parts = [];
  delete car._cloud;
  car.photo = car.photo ? await convert(car.photo,false) : null;
  for (const p of entry.parts) {
    const q = {...p,voices:[]};
    delete q.emb; delete q.embSig;
    for (const k of PHOTO_KEYS) q[k] = p[k] ? await convert(p[k],false) : null;
    for (const v of p.voices || []) q.voices.push({...v,blob:await convert(v.blob,true)});
    parts.push(q);
  }
  return {car,parts};
}
async function packCloud(entry,known) {
  const hashes = new Set();
  const doc = await mapFiles(entry,async blob=>{
    const hash = await digest(blob);
    if (!known.has(hash) && !hashes.has(hash)) {
      showCloud('Wysyłam zdjęcia i nagrania · '+(hashes.size+1));
      const r = await api(objectAPI+'mechanik/'+hash,{method:'POST',body:blob,headers:{'Content-Type':blob.type}});
      if (!r.ok) {
        const error = await r.json().catch(()=>({}));
        check(error.error === 'Duplicate' || error.code === 'KeyAlreadyExists' || error.error === 'Asset Already Exists' || error.message === 'The resource already exists',
          'Nie udało się wysłać pliku. Sprawdź miejsce i połączenie.');
      }
    }
    hashes.add(hash);
    return {hash,type:blob.type};
  });
  return {doc,hashes:[...hashes]};
}
async function unpackCloud(doc,local) {
  validateBackup({app:'przed-po',version:1,cars:[doc]});
  const cache = new Map(), hashes = new Set();
  if (local) await mapFiles(local,async blob=>{cache.set(await digest(blob),blob);});
  const entry = await mapFiles(doc,async (ref,audio)=>{
    check(/^[0-9a-f]{64}$/.test(ref.hash) && (audio ? /^audio\// : /^image\/(jpeg|png|webp)$/).test(ref.type),'Niepoprawne dane multimediów');
    hashes.add(ref.hash);
    if (!cache.has(ref.hash)) {
      showCloud('Pobieram zdjęcia i nagrania · '+hashes.size);
      const r = await api(objectAPI+'authenticated/mechanik/'+ref.hash);
      check(r.ok,'Nie udało się pobrać pliku z warsztatu.');
      const blob = new Blob([await r.arrayBuffer()],{type:ref.type});
      check(await digest(blob)===ref.hash,'Niepełny plik. Ponów pobieranie.');
      cache.set(ref.hash,blob);
    }
    return cache.get(ref.hash);
  });
  return {entry,hashes:[...hashes]};
}
function safeScreen() {
  return !importing && !document.hidden && !ovStack.length &&
    /^(#\/?|#\/car\/[\w-]+(?:\/mount)?)?$/.test(location.hash);
}
function scheduleCloud() {
  if (!workspace) return;
  clearTimeout(pendingTimer);
  showCloud('Sprawdzam zmiany…');
  pendingTimer = setTimeout(()=>syncWorkshop(false),1800);
}
function pendingCar(car) { return !car._cloud || car._cloud.stamp !== car.updated; }
async function saveReceipt(car,receipt) {
  await writeBoth((cars,parts,guard)=>{
    cars.get(car.id).onsuccess = guard(now=>{
      if (!now || now._cloud?.rev !== car._cloud?.rev) return;
      now._cloud = receipt;
      cars.put(now);
    });
  });
}
async function pushCloud(local,rev,known) {
  const packed = await packCloud(local,new Set(known));
  const next = crypto.randomUUID();
  const url = carsAPI+(rev ? '?id=eq.'+encodeURIComponent(local.car.id)+'&rev=eq.'+encodeURIComponent(rev) : '');
  const r = await api(url,{method:rev?'PATCH':'POST',
    headers:{'Content-Type':'application/json',Prefer:'return=representation'},
    body:JSON.stringify({id:local.car.id,rev:next,doc:packed.doc})});
  check(r.ok && (await r.json()).length===1,'Zmieniono wersję w warsztacie lub nie udało się zapisać. Ponów synchronizację.');
  return {stamp:local.car.updated,rev:next,hashes:packed.hashes};
}
async function syncOne(id,remoteRev,manual) {
  check(/^[\w-]{1,128}$/.test(id),'Nieprawidłowy identyfikator auta');
  const car = await get('cars',id);
  const base = car?._cloud;
  if (car && !remoteRev && base) throw Error('Wspólne auto jest niedostępne. Sprawdź dostęp.');
  if (car && base?.rev === remoteRev && !pendingCar(car)) return false;
  const local = car && {car,parts:await partsOf(id)};
  if (!remoteRev || remoteRev===base?.rev) {
    if (!local) return false;
    const receipt = await pushCloud(local,remoteRev,base?.hashes || []);
    await saveReceipt(car,receipt);
    return false;
  }
  const r = await api(carsAPI+'?select=rev,doc,archived,removed&id=eq.'+encodeURIComponent(id));
  check(r.ok,'Nie udało się pobrać auta.');
  const [remote] = await r.json();
  check(remote?.doc?.car?.id === id && !remote.archived && !remote.removed,'Ponów synchronizację auta.');
  let {entry,hashes} = await unpackCloud(remote.doc,local);
  if (!safeScreen()) throw Error('Dokończ edycję i wróć do listy aut.');
  let receipt = {rev:remote.rev,stamp:entry.car.updated,hashes};
  if (local && pendingCar(car)) {

    entry = await mergeEntry(car,entry,'Warsztat',manual?'manual':'auto');
    check(entry,'Scalanie anulowane. Dane pozostały na telefonie.');
    check(safeScreen(),'Dokończ edycję.');
    entry.car.updated = Date.now();
    receipt = await pushCloud(entry,remote.rev,hashes);
  }
  check(safeScreen(),'Wróć do listy aut, aby odebrać zmiany.');
  entry.car._cloud = receipt;
  await replaceCar(id,entry.car,entry.parts,!!car,car);
  return true;
}
async function cycleCloud(manual) {
  const session = await tokenForWorkshop();
  const member = await membership(session);
  const changed = !!account.admin !== !!member.is_admin || account.name !== member.display_name;
  if (changed) {
    Object.assign(account,{name:member.display_name,admin:!!member.is_admin});
    const login=readLogin();
    if(login?.id===workspace) localStorage.setItem(SESSION,JSON.stringify({...login,name:account.name,admin:account.admin}));
  }
  const remote = new Map((await cloudInventory()).map(x=>[x.id,x]));
  const cars = await all('cars');
  const ids = new Set([...cars.map(c=>c.id),...remote.keys()]);
  let refresh = changed, fault;
  for (const id of ids) {
    if (!safeScreen()) { fault = 'Wróć do listy aut, aby dokończyć synchronizację.'; break; }
    try {
      const row = remote.get(id);
      if (row?.archived || row?.removed) {
        const car = await get('cars',id);
        if (!car) continue;
        check(!pendingCar(car),carName(car)+' ma niewysłane zmiany. Zapisz kopię JSON i skontaktuj się z administratorem.');
        await replaceCar(id,null,[],true,car);
        refresh = true;
      } else if (await syncOne(id,row?.rev,manual)) refresh = true;
    }
    catch (err) {
      fault = err.message;
      if (!navigator.onLine || manual || err.name==='AbortError') break;
    }
  }
  if (refresh && safeScreen()) await router();
  if (fault) throw Error(fault);
  const pending = (await all('cars')).filter(pendingCar).length;
  if (pending) return showCloud('Oczekujące auta: '+pending);
  const hb=await api('/rest/v1/rpc/mechanik_heartbeat',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  check(hb.ok,'Nie udało się potwierdzić synchronizacji.');
  const time = new Date().toLocaleString('pl-PL');
  localStorage.setItem(statusKey,time);
  showCloud('Zsynchronizowano · '+time);
}
async function syncWorkshop(manual=false) {
  if (!workspace || busyCloud || !safeScreen()) return;
  if (!navigator.onLine) return showCloud('Offline · zmiany czekają na internet. Ostatni zapis: '+(localStorage.getItem(statusKey)||'—'));
  busyCloud = true;
  showCloud('Synchronizuję…');
  try {
    if (navigator.locks) await navigator.locks.request('mechanik-sync',()=>cycleCloud(manual));
    else await cycleCloud(manual);
  } catch (err) { showCloud('Synchronizacja niepełna · '+err.message); }
  finally { busyCloud = false; showCloud(syncingText); }
}
function startCloud() {
  window.addEventListener('storage',e=>{
    if (e.key===SESSION && readLogin()?.id!==workspace) restartWorkspace();
  });
  if (!workspace) return;
  window.addEventListener('online',scheduleCloud);
  window.addEventListener('offline',()=>showCloud('Offline · zapisuję na telefonie'));
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) scheduleCloud(); });
  setInterval(()=>syncWorkshop(false),30000);
  scheduleCloud();
}


// Panel odczytuje aktualne dane z serwera. Dostęp sprawdza każdorazowo funkcja PostgreSQL.
async function adminCommand(operation='panel',target=null,expected=null) {
  const r = await api('/rest/v1/rpc/mechanik_admin',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,target,expected})});
  check(r.ok,'Nie udało się wykonać operacji. Odśwież panel i sprawdź wersję auta.');
  return r.json();
}
async function cloudInventory() {
  const records = [];
  for (let offset=0;;offset+=500) {
    const r = await api(carsAPI+'?select=id,rev,archived,removed&order=id&limit=500&offset='+offset);
    check(r.ok,'Nie udało się pobrać listy aut.');
    const page = await r.json();
    records.push(...page);
    if (page.length<500) return records;
  }
}
async function adminCars() {
  const list=[];
  for(let offset=0;;offset+=100) {
    const r=await api(carsAPI+'?select=id,rev,archived,doc&removed=eq.false&order=id&limit=100&offset='+offset);
    check(r.ok,'Brak listy napraw.');
    const page=await r.json();
    for(const row of page){
      validateBackup({app:'przed-po',version:1,cars:[row.doc]});
      check(row.id===row.doc.car.id,'Błędny identyfikator naprawy');
      list.push(row);
    }
    if(page.length<100) return list;
  }
}
const adminTime = value => value ? new Date(value).toLocaleString('pl-PL') : 'brak';
async function viewAdmin(){
  if(!workspace || !account.admin) return go('#/',true);
  setBar('Administrator','#/');
  app.innerHTML='<p class="meta">Pobieram dane warsztatu…</p>';
  const data=await adminCommand();
  const cars=await adminCars();
  if(location.hash!=='#/admin') return;
  const team=data.team || [];
  const card=(row,i)=>`<section class="card">
    <b>${esc(carName(row.doc.car))}</b>
    <div class="meta">${esc(row.doc.car.plate)} · Części: ${row.doc.parts.length} · Zamontowane: ${row.doc.parts.filter(p=>p.mounted).length}</div>
    <details><summary style="padding:12px 0">Lista części</summary>
      ${row.doc.parts.slice().sort((a,b)=>a.step-b.step).map(p=>`<p><b>${p.step}. ${esc(p.name)}</b><br>${conditionLabel(p)} ${p.mounted?'· Zamontowana':''}<br><span class="meta">${esc(p.notes)}</span></p>`).join('') || 'Brak części'}
    </details>
    <div class="row"><button class="btn" data-op="backup" data-i="${i}">Kopia JSON</button>
    ${row.archived ? `<button class="btn" data-op="restore" data-i="${i}">Przywróć</button><button class="btn danger" data-op="delete" data-i="${i}">Usuń z chmury</button>` :
    `<button class="btn" data-op="archive" data-i="${i}">Archiwizuj</button>`}</div></section>`;
  const group=flag=>cars.map((c,i)=>c.archived===flag?card(c,i):'').join('') || '<p class="meta">Brak aut</p>';
  const used=(Number(data.bytes)/1e6).toFixed(1);
  app.innerHTML=`<div id="adminPanel" style="overflow-wrap:anywhere">
    <section class="card"><b>Magazyn warsztatu</b>
      <p>Pliki: ${data.files} · ${used} MB</p>
      <div class="progress"><i style="width:${Math.min(100,used/10)}%"></i></div>
      <p class="meta">Orientacyjnie względem 1 GB · Baza projektu: ${(data.db/1e6).toFixed(1)} MB</p>
      <div class="row"><button class="btn" data-op="reload">Odśwież</button>
      ${cars.length?'<button class="btn primary" data-op="all">Kopia z archiwum</button>':''}</div>
    </section>
    <h2 class="sec">Zespół</h2>
    ${team.map((u,i)=>`<section class="card"><b>${esc(u.display_name)}</b> · ${u.is_admin?'Administrator':u.active?'Aktywny':'Zablokowany'}
    <p class="meta">Ostatnia synchronizacja · ${adminTime(u.last_sync)}</p>
    ${u.is_admin?'':`<button class="btn" data-i="${i}" data-op="${u.active?'block':'enable'}">${u.active?'Zablokuj dostęp':'Odblokuj dostęp'}</button>`}</section>`).join('')}
    <h2 class="sec">Aktywne naprawy</h2>${group(false)}
    <h2 class="sec">Archiwum</h2>${group(true)}
    <h2 class="sec">Ostatnie operacje w chmurze</h2>
    ${(data.activity||[]).map(x=>`<p><b>${esc(x.who)}</b> · ${esc(x.action)} · ${esc(x.car)}<br><span class="meta">${adminTime(x.at)}</span></p>`).join('') || 'Brak wpisów'}
    </div>`;
  const panel=$('#adminPanel');
  panel.onclick=async e=>{
    const button=e.target.closest('[data-op]');
    if(!button || panel.dataset.busy) return;
    const op=button.dataset.op, i=Number(button.dataset.i);
    const row=cars[i],user=team[i];
    panel.dataset.busy='1'; button.disabled=true;
    try {
      if(op==='all'||op==='backup'){
        const items=op==='all'?cars:[row];
        await exportCars(items.map(c=>c.doc.car),'warsztat-'+today()+'.json',items);
        return;
      }
      if(op==='block'||op==='enable'){
        const text=op==='block'?'Zablokować dostęp do serwera? Pobrane dane offline pozostaną na urządzeniu.':'Przywrócić dostęp do wszystkich napraw?';
        if(!await ask(user.display_name,text,[{label:'Potwierdź',value:true},{label:'Anuluj',value:false}])) return;
        await adminCommand(op,user.user_id);
      }else if(op!=='reload'){
        const local=await get('cars',row.id);
        check(!local || !pendingCar(local),'Najpierw zsynchronizuj lokalne zmiany.');
        const label={archive:'Archiwizuj',restore:'Przywróć',delete:'Usuń z chmury'}[op];
        const description=op==='delete'?'Usuniesz z bazy auto i opisy części. Tej operacji nie można cofnąć. Pliki pozostaną w magazynie. Zachowaj wcześniej kopię JSON.':
          op==='archive'?'Auto zniknie z listy aktywnych po synchronizacji. Upewnij się, że obaj mechanicy wysłali zmiany.':'Auto wróci na listę aktywnych po synchronizacji.';
        if(!await ask(carName(row.doc.car),description,[{label,value:true,cls:op==='delete'?'danger':'primary'},{label:'Anuluj',value:false}]))return;
        if(op==='delete' && prompt('Wpisz USUŃ, aby potwierdzić trwałe usunięcie dokumentacji.')!=='USUŃ')return;
        await adminCommand(op,row.id,row.rev);
      }
      if(panel.isConnected) await viewAdmin();
    }catch(err){problem(err);}
    finally{button.disabled=false;delete panel.dataset.busy;}
  };
}


// ================= Start =================
startCloud();
window.addEventListener('hashchange', router);
router();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
