import { html, render } from 'htm/preact';
import { signal, computed, effect } from '@preact/signals';
import { DATA } from './data.js';

// Градове: център + реални координати (за по-късен преход към OpenStreetMap)
const cities = [
  { name: 'София', lat: 42.6977, lng: 23.3219, anchor: 'end', dx: -8 },
  { name: 'Благоевград', lat: 42.0209, lng: 23.0943 },
  { name: 'Пловдив', lat: 42.1354, lng: 24.7453 },
  { name: 'Варна', lat: 43.2141, lng: 27.9147 },
  { name: 'Бургас', lat: 42.5048, lng: 27.4626 },
  { name: 'Велико Търново', lat: 43.0757, lng: 25.6172 },
  { name: 'Русе', lat: 43.8356, lng: 25.9657 },
  { name: 'Видин', lat: 43.9961, lng: 22.8679 },
  { name: 'Плевен', lat: 43.4170, lng: 24.6067 },
  { name: 'Стара Загора', lat: 42.4258, lng: 25.6345, dx: -34, dy: -12 },
  { name: 'Ямбол', lat: 42.4842, lng: 26.5035 },
  { name: 'Кюстендил', lat: 42.2839, lng: 22.6911, dy: -1 },
  { name: 'Монтана', lat: 43.4125, lng: 23.2250 },
  { name: 'Ботевград', lat: 42.9080, lng: 23.7917, dy: -6 },
];

// Груб контур на България [lng, lat]
const BG = [
  [22.36, 43.8], [22.9, 43.2], [22.4, 42.3], [22.9, 41.9], [24.0, 41.5], [25.3, 41.3],
  [26.2, 41.7], [26.1, 42.0], [27.4, 42.1], [28.0, 43.0], [28.6, 43.7], [28.0, 43.9],
  [27.0, 44.15], [26.1, 43.9], [24.7, 43.7], [23.0, 44.0],
];

/* ---------- constants ----------*/
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

export const CONTACT = { phone: '+359 988 98 2462', email: 'info@novasgrada.bg' };
export const TYPES = { apartment: 'Апартамент', studio: 'Ателие', shop: 'Магазин', garage: 'Гараж', parking: 'Паркомясто', cellar: 'Мазе' };
const roomTypes = new Set(['apartment', 'studio', 'shop']);

export const theme = signal(get('theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
effect(() => { document.documentElement.dataset.theme = theme.value; put('theme', theme.value); });

export const favs = signal(JSON.parse(get('favs') || '[]'));
export const favMeta = signal(JSON.parse(get('favMeta') || '{}'));
effect(() => { 
  put('favs', JSON.stringify(favs.value)); 
  put('favMeta', JSON.stringify(favMeta.value)); 
});
export const buildings = signal(DATA);
export const panel = signal('');         // '' | 'favs' | 'filters'
export const menuOpen = signal(false);
export const cmp = signal([]);

/* index */
const addr = signal(get('addr') || '');
const found = computed(() => { const q = addr.value; return q && buildings.value.find((b) => b.slug === q || b.title === q); });
const suggest = computed(() => { const q = addr.value; return q && !found.value ? buildings.value.find((b) => b.slug.startsWith(q) || b.title.startsWith(q)) : null; });
effect(() => { if (found.value) put('addr', addr.value); });
const mapCity = signal('');
const mapB = signal('');
const filters = { city: signal(''), type: signal('all'), rooms: signal(0), min: signal(30), max: signal(150) };
const results = computed(() => {
  const out = [];
  for (const b of buildings.value) {
    if (filters.city.value && b.city !== filters.city.value) continue;
    const us = b.units.filter((u) => {
      if (filters.type.value !== 'all' && u.type !== filters.type.value) return false;
      if (roomTypes.has(u.type) && filters.rooms.value && (filters.rooms.value === 3 ? u.rooms < 3 : u.rooms !== filters.rooms.value)) return false;
      if (Number.isFinite(u.area) && (u.area < filters.min.value || u.area > filters.max.value)) return false;
      return true;
    });
    if (us.length) out.push({ b, us });
  }
  return out;
});
const active = computed(() => (filters.city.value ? 1 : 0) + (filters.type.value !== 'all' ? 1 : 0) + (filters.rooms.value ? 1 : 0) + (filters.min.value > 30 || filters.max.value < 150 ? 1 : 0));
const total = computed(() => results.value.reduce((n, r) => n + r.us.length, 0));

/* builders */
const OFFER = [
  ['Интерактивна фасада', 'Купувачът докосва етаж върху рендъра на сградата и отваря чертежа му.'],
  ['Чертежи на етажите', 'Всеки апартамент, паркомясто и мазе е очертано и може да се избере.'],
  ['Статус на обектите', 'Свободен или продаден – купувачът го вижда веднага, без да звъни.'],
  ['Собствен адрес', 'novasgrada.bg/име – кратък адрес, който се чете от банера.'],
  ['QR код за банера', 'Готов код, който отваря сградата директно от телефона.'],
  ['Галерия и контакти', 'Снимки, телефон, имейл и адрес на офиса на едно място.'],
  ['Търсачка и карта', 'Сградата се появява в търсенето по параметри и на картата на града.'],
  ['Любими и споделяне', 'Купувачите запазват обекти и пращат линк към конкретен апартамент.'],
];
const STEPS = [
  ['Изпращате материалите', 'Фасадни рендъри и етажни чертежи на сградата, плюс данни за контакт.'],
  ['Очертаваме обектите', 'Свързваме етажите с фасадата и нанасяме всеки обект с неговите данни.'],
  ['Получавате адрес и QR', 'Слагате ги на банера пред сградата. Статусът се обновява при промяна.'],
];
const FAQ = [
  ['Нужен ли ми е собствен сайт?', 'Не. Сградата ви има своя страница на novasgrada.bg и не изисква разработка от ваша страна.'],
  ['Какво ми трябва, за да започна?', 'Рендъри на фасадата, чертежи на етажите и данни за контакт. Останалото го подготвяме ние.'],
  ['Как се променя статусът на обект?', 'Съобщавате ни за промяната и обновяваме страницата на сградата.'],
  ['Какви са условията?', 'Услугата е с абонамент. Свържете се с нас и ще ви изпратим подробности.'],
];
const form = { name: signal(''), bld: signal(''), phone: signal('') };

/* building */
const aboutTags = new Set(['p', 'br', 'div', 'b', 'strong', 'i', 'em', 'ul', 'ol', 'li']);
const FREE = 1; // status: 1 = свободен, всичко друго = продаден
const BUILDINGS_PATH = 'sgrada';
const slug = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '').replace(/\.html$/, '');
const D = signal(null);    // данните на отворената сграда
const err = signal('');
const view = signal('');   // '' = фасада, иначе файлът на етажа
const sel = signal('');    // id на избран обект
const route = signal(location.hash.replace(/^#/, ''));
const buildingPage = !['', 'index', 'builders'].includes(slug);
const hov = signal('');
const lb = signal(-1);     // индекс в галерията
const lbDx = signal(0);
const lbDrag = signal(false);
const faceDx = signal(0);
const faceDrag = signal(false);
const idleDx = signal(0);
const idleDrag = signal(false);
const facadeIx = signal(0);
const facades = computed(() => {
  const d = D.value; if (!d) return [];
  const files = d.photos.filter((p) => p.group === 'facade').map((p) => p.file);
  return files.length ? files : Object.keys(d.shapes).filter((k) => d.shapes[k].polygons.some((p) => p.kind === 'floor'));
});
const facade = computed(() => facades.value[Math.min(facadeIx.value, facades.value.length - 1)] || '');
const floorsOf = (file) => {
  const d = D.value; if (!d || !file) return [];
  return (d.shapes[file]?.polygons || []).filter((p) => p.kind === 'floor').map((p) => {
    const ph = d.photos.find((x) => x.file === p.floorImage) || {};
    const units = (d.shapes[p.floorImage]?.polygons || []).filter((u) => u.kind === 'unit');
    return { p, file: p.floorImage, floor: ph.floor, ent: ph.building, units, free: units.filter((u) => u.status === FREE).length };
  });
};
const floors = computed(() => floorsOf(facade.value));
const allUnits = computed(() => {
  const o = {};
  for (const [file, s] of Object.entries(D.value?.shapes || {})) for (const p of s.polygons) if (p.kind === 'unit') o[p.id] = { u: p, file };
  return o;
});
const stats = computed(() => {
  const all = Object.values(allUnits.value).map((x) => x.u);
  return { total: all.length, free: all.filter((u) => u.status === FREE).length };
});
const ratios = signal({});

/* ---------- utility ---------- */

export const toggleFav = (k, meta) => {
  if (favs.value.includes(k)) favs.value = favs.value.filter((x) => x !== k);
  else { favs.value = [...favs.value, k]; favMeta.value = { ...favMeta.value, [k]: meta }; }
};
export const close = () => { panel.value = ''; };
export const unitLabel = (u) => (u.type === 'apartment' ? (u.rooms ? `${u.rooms}-стаен` : 'Апартамент') : TYPES[u.type] || u.type);
const unitIndex = (u) => { return `# ${u.identifier}` };

const toggleCmp = (k) => { cmp.value = cmp.value.includes(k) ? cmp.value.filter((x) => x !== k) : cmp.value.length < 3 ? [...cmp.value, k] : cmp.value; };

const bx = ([lng, lat]) => [(lng - 22) * 48, (44.5 - lat) * 60];
const mailto = () => {
  const body = `Име: ${form.name.value}\nСграда: ${form.bld.value}\nТелефон: ${form.phone.value}`;
  return `mailto:${CONTACT.email}?subject=${encodeURIComponent('Заявка от строител')}&body=${encodeURIComponent(body)}`;
};

const img = (f) => `/${BUILDINGS_PATH}/${slug}/${f}`;
const pts = (file, p) => { const m = new Map(D.value.shapes[file].points.map((q) => [q.id, q])); return p.pointIds.map((i) => m.get(i)).filter(Boolean); };
const str = (a) => a.map((q) => `${q.x},${q.y}`).join(' ');
const mid = (a) => [a.reduce((s, q) => s + q.x, 0) / a.length, a.reduce((s, q) => s + q.y, 0) / a.length];
const floorName = (f) => (f == null ? 'Етаж' : `Етаж ${f}`);
const sanitizeAbout = (value) => {
  const raw = String(value || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\s*(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*\/?\s*(script|style|iframe|object|embed)\b[^>]*>/gi, '');
  const safe = raw.replace(/<\/?([a-z0-9]+)(?:\s[^>]*)?>/gi, (match, tag) => {
    const name = tag.toLowerCase();
    if (!aboutTags.has(name)) return '';
    if (name === 'br') return '<br>';
    return match.startsWith('</') ? `</${name}>` : `<${name}>`;
  });
  return safe.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim() ? safe : '';
};
const statusOf = (u) => (u.status === FREE ? 'Свободен' : 'Продаден');
const stepFacade = (dir) => {
  const n = facades.value.length;
  if (n < 2) return;
  resetZ('facade');
  hov.value = '';
  faceDx.value = 0;
  facadeIx.value = (facadeIx.value + dir + n) % n;
  const next = 'facade-' + facadeIx.value;
  history.replaceState(null, '', location.pathname + location.search + '#' + next);
  route.value = next;
};
const normHash = (s) => { try { return decodeURIComponent(s || '').trim().toLocaleLowerCase('bg'); } catch { return ''; } };
const byHash = (raw) => {
  const all = allUnits.value;
  if (all[raw]) return all[raw];
  const want = normHash(raw);
  return want ? Object.values(all).find((e) => normHash(e.u.identifier) === want) || null : null;
};
const parseRoute = (raw) => {
  const h = String(raw || '');
  if (!h || h === 'home') return { v: 'home' };
  if (h === 'facade' || h.startsWith('facade-')) {
    const n = Number(h.slice(7));
    return { v: 'facade', ix: Number.isFinite(n) ? n : 0 };
  }
  if (h.startsWith('floor-')) {
    let file = h.slice(6);
    try { file = decodeURIComponent(file); } catch {}
    return { v: 'floor', file };
  }
  let id = h;
  try { id = decodeURIComponent(h); } catch {}
  return { v: 'apt', id };
};
const facadeIndexFor = (file) => {
  const ix = facades.value.findIndex((ff) => (D.value?.shapes[ff]?.polygons || []).some((p) => p.kind === 'floor' && p.floorImage === file));
  return ix < 0 ? facadeIx.value : ix;
};
const syncHash = (h, replace) => {
  const next = h || 'home';
  const cur = location.hash.replace(/^#/, '') || 'home';
  if (cur !== next) {
    const url = location.pathname + location.search + '#' + next;
    (replace ? history.replaceState : history.pushState).call(history, null, '', url);
  }
  route.value = next;
};
const toTop = () => requestAnimationFrame(() => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
const applyRoute = () => {
  if (!D.value) return;
  if (viewFs.value) closeFs();
  const r = parseRoute(route.value);
  hov.value = '';
  if (r.v === 'home') { view.value = ''; sel.value = ''; return; }
  if (r.v === 'facade') {
    const n = facades.value.length;
    facadeIx.value = n ? Math.min(Math.max(0, r.ix || 0), n - 1) : 0;
    resetZ('facade');
    view.value = ''; sel.value = '';
    return;
  }
  if (r.v === 'floor') {
    resetZ('plan:' + r.file);
    facadeIx.value = facadeIndexFor(r.file);
    view.value = r.file; sel.value = '';
    toTop();
    return;
  }
  const e = byHash(r.id);
  if (!e) { view.value = ''; sel.value = ''; return; }
  resetZ('crop:' + e.u.id);
  facadeIx.value = facadeIndexFor(e.file);
  view.value = e.file; sel.value = e.u.id;
  toTop();
};
const planOn = computed(() => {
  const r = parseRoute(route.value);
  if (r.v === 'facade' || r.v === 'floor') return true;
  return r.v === 'apt' && !!byHash(r.id);
});
const showBuilding = () => {
  menuOpen.value = false;
  closeLb();
  view.value = ''; sel.value = '';
  syncHash('home');
  scrollTo({ top: 0, behavior: motionOk() ? 'smooth' : 'auto' });
};
const showPlan = () => {
  menuOpen.value = false;
  closeLb();
  if (planOn.value) return;
  resetZ('facade');
  view.value = ''; sel.value = '';
  syncHash('facade-' + facadeIx.value);
  scrollTo({ top: 0, behavior: motionOk() ? 'smooth' : 'auto' });
};
const motionOk = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const open = (file) => {
  hov.value = '';
  if (viewFs.value) closeFs();
  if (!file) { resetZ('facade'); view.value = ''; sel.value = ''; syncHash('facade-' + facadeIx.value); return; }
  resetZ('plan:' + file);
  facadeIx.value = facadeIndexFor(file);
  view.value = file; sel.value = '';
  syncHash('floor-' + encodeURIComponent(file));
  toTop();
};
const closeUnit = () => open(view.value);
const pick = (id) => {
  if (viewFs.value) closeFs();
  const e = allUnits.value[id];
  if (!e) return;
  resetZ('crop:' + id);
  facadeIx.value = facadeIndexFor(e.file);
  view.value = e.file; sel.value = id;
  syncHash(encodeURIComponent(e.u.identifier || e.u.id));
  toTop();
};
const stepUnit = (dir) => {
  const e = allUnits.value[sel.value];
  if (!e) return;
  const us = (D.value?.shapes[e.file]?.polygons || []).filter((u) => u.kind === 'unit');
  const i = us.findIndex((u) => u.id === e.u.id);
  if (i < 0 || us.length < 2) return;
  pick(us[(i + dir + us.length) % us.length].id);
};
const onRoute = () => { route.value = location.hash.replace(/^#/, ''); applyRoute(); };
const onKey = (fn) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };
const clickPoly = (fn) => (e) => { hov.value = ''; fn(); e.currentTarget.blur(); };
const pointHover = (id) => (e) => { if (e.pointerType === 'touch') return; hov.value = id; };

const slideEase = 'transform .55s cubic-bezier(.22,.8,.3,1)';
const clampN = (n, a, b) => Math.min(b, Math.max(a, n));
const Z = {};
const zget = (k) => Z[k] ||= { sig: signal({ s: 1, x: 0, y: 0 }), pts: new Map(), d0: 1, s0: 1, moved: 0, pinched: false, block: false };
const resetZ = (k) => { const z = Z[k]; if (z) z.sig.value = { s: 1, x: 0, y: 0 }; };
const zdist = (pts) => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
const zEl = (box) => box.querySelector('.stage.is-on, .lbimg.on, .crop-view');
const zBox = (box) => {
  const el = zEl(box);
  const bw = box.clientWidth || 1, bh = box.clientHeight || 1;
  const cw = el?.offsetWidth || bw, ch = el?.offsetHeight || bh;
  return { bw, bh, cw, ch, sMin: clampN(Math.min(1, bw / cw, bh / ch), 0.2, 1) };
};
const panRoom = (box, s) => {
  if (!box) return false;
  const f = zBox(box);
  return f.cw * s > f.bw + 1 || f.ch * s > f.bh + 1;
};
const applyRoom = (z, box, s) => {
  const room = panRoom(box, s);
  z.room = room;
  if (box) { box.style.touchAction = room ? 'none' : 'pan-y'; blockPinch(box); }
  return room;
};
const setZ = (z, s, x, y, box) => {
  const f = zBox(box);
  s = clampN(s, f.sMin, 5);
  const fitted = s <= f.sMin + 0.001;
  const mx = Math.max(0, (f.cw * s - f.bw) / 2), my = Math.max(0, (f.ch * s - f.bh) / 2);
  applyRoom(z, box, s);
  z.sig.value = { s, x: fitted ? 0 : clampN(x, -mx, mx), y: fitted ? 0 : clampN(y, -my, my) };
};
const trackStyle = (i, dx, drag) => `transform:translateX(calc(${-i * 100}% + ${dx}px));transition:${drag || !motionOk() ? 'none' : slideEase}`;
const ZoomBtns = ({ z, onFull }) => {
  const go = (factor) => (e) => {
    e.stopPropagation();
    const box = e.currentTarget.closest('.zoom, .lbstage');
    const v = z.sig.value;
    setZ(z, factor ? v.s * factor : 1, factor ? v.x : 0, factor ? v.y : 0, box);
  };
  return html`<div class="zc" onPointerDown=${(e) => e.stopPropagation()} onClick=${(e) => e.stopPropagation()}>
    <button class="ib" type="button" aria-label="Намали" onClick=${go(.7)}>−</button>
    <button class="ib" type="button" aria-label="Увеличи" onClick=${go(1.4)}>+</button>
    <button class="ib" type="button" aria-label="Нулирай" onClick=${go(0)}>⟲</button>
    ${onFull ? html`<button class="ib fs" type="button" aria-label="Цял екран" onClick=${onFull}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg></button>` : null}
  </div>`;
};
const blockPinch = (el) => {
  if (!el || el._pinch) return;
  el._pinch = 1;
  el.addEventListener('touchmove', (e) => { if (el.style.touchAction === 'none') e.preventDefault(); }, { passive: false });
  el.addEventListener('gesturestart', (e) => e.preventDefault());
  el.addEventListener('gesturechange', (e) => e.preventDefault());
};
addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });
for (const type of ['gesturestart', 'gesturechange']) addEventListener(type, (e) => e.preventDefault(), { passive: false });
const zoomProps = (z, { dx, drag, canSwipe, onCommit, dbl, stop, resist }) => ({
  onPointerDown: (e) => {
    if (stop) e.stopPropagation();
    if (e.button > 0 || e.target.closest('button, a')) return;
    z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (z.pts.size === 1) { z.pinched = false; z.moved = 0; applyRoom(z, e.currentTarget, z.sig.value.s); }
    else { z.d0 = zdist(z.pts); z.s0 = z.sig.value.s; dx.value = 0; e.currentTarget.style.touchAction = 'none'; if (!drag.value) drag.value = true; }
  },
  onPointerMove: (e) => {
    if (stop) e.stopPropagation();
    const p = z.pts.get(e.pointerId); if (!p) return;
    const mdx = e.clientX - p.x, mdy = e.clientY - p.y, v = z.sig.value;
    z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    z.moved += Math.abs(mdx) + Math.abs(mdy);
    const box = e.currentTarget;
    if (z.pts.size === 2) { z.pinched = true; dx.value = 0; setZ(z, z.s0 * zdist(z.pts) / z.d0, v.x, v.y, box); return; }
    if (panRoom(box, v.s)) { setZ(z, v.s, v.x + mdx, v.y + mdy, box); return; }
    if (z.pinched) return;
    if (canSwipe() && z.moved > 8) {
      if (!drag.value) drag.value = true;
      dx.value += mdx * (resist ? resist(mdx) : 1);
    }
  },
  onPointerUp: (e) => {
    if (stop) e.stopPropagation();
    z.pts.delete(e.pointerId);
    if (z.pts.size) return;
    if (drag.value) drag.value = false;
    applyRoom(z, e.currentTarget, z.sig.value.s);
    const d = dx.value;
    dx.value = 0;
    if (!z.pinched && z.sig.value.s === 1 && canSwipe() && Math.abs(d) > e.currentTarget.clientWidth * .15) onCommit(d < 0 ? 1 : -1);
  },
  onPointerCancel: (e) => { if (stop) e.stopPropagation(); z.pts.delete(e.pointerId); if (!z.pts.size) { drag.value = false; dx.value = 0; } },
  onClickCapture: (e) => { if (e.target.closest('button, a, .zc')) return; z.block = z.moved > 8; if (z.block) { e.stopPropagation(); e.preventDefault(); } z.moved = 0; },
  onWheel: (e) => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const v = z.sig.value; setZ(z, v.s * (e.deltaY < 0 ? 1.12 : .89), v.x, v.y, e.currentTarget); },
  ...(dbl ? { onDblClick: (e) => { const v = z.sig.value; const { sMin } = zBox(e.currentTarget); setZ(z, v.s > sMin + 0.02 ? sMin : 2.5, 0, 0, e.currentTarget); } } : {}),
});
const viewFs = signal('');
const markZoom = (el) => {
  if (!el || el.classList.contains('fs')) return;
  const mobile = matchMedia('(max-width: 759px)').matches;
  const img = el.querySelector('.fslide.on img');
  const box = el.querySelector('.crop-view')?._box;
  const ar = img?.naturalWidth ? img.naturalWidth / img.naturalHeight : 0;
  const frameW = el.clientWidth > 80 ? el.clientWidth : innerWidth;
  const frameH = el.clientHeight > 80 ? el.clientHeight : innerHeight * 0.62;
  el.classList.toggle('cover', !!(mobile && ar && ar > frameW / frameH));
  el.classList.toggle('tall', !!(mobile && (box ? box.h > box.w : ar && ar < 1)));
};
const sizeFs = (el) => {
  const canvas = el?.querySelector('.crop-view');
  if (!canvas?._box) return;
  if (!el.classList.contains('fs')) {
    canvas.style.width = `${canvas._box.w}px`;
    canvas.style.height = `${canvas._box.h}px`;
    return;
  }
  const ratio = canvas._box.w / canvas._box.h;
  let width = innerWidth;
  let height = width / ratio;
  if (matchMedia('(min-width: 760px)').matches && height > innerHeight) {
    height = innerHeight;
    width = height * ratio;
  }
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
};
const openFs = (key) => { resetZ(key); viewFs.value = key; };
const closeFs = () => { if (viewFs.value) resetZ(viewFs.value); viewFs.value = ''; };
const noteRatio = (file, im) => {
  const r = im.naturalWidth / im.naturalHeight;
  if (!im.naturalWidth || ratios.value[file] === r) return;
  ratios.value = { ...ratios.value, [file]: r };
};
const lbCount = () => D.value?.photos.filter((p) => p.group === 'gallery').length || 0;
const closeLb = () => { lb.value = -1; lbDx.value = 0; lbDrag.value = false; resetZ('lb'); };
const lbStep = (d) => {
  const n = lbCount();
  const next = lb.value + d;
  if (n < 1 || lb.value < 0 || next < 0 || next >= n) return;
  resetZ('lb');
  lbDx.value = 0;
  lb.value = next;
};

/* ---------- компоненти ---------- */

/* index, builders, building */
export const Label = ({ n, t }) => html`<div class="lbl">${n ? `${n} / ` : ''}${t}</div>`;

/* index, builders, building */
export const Nav = () => html`
  <nav>
    <a class="logo" href="/" aria-label="novasgrada.bg">novasgrada<i></i></a>
    <div class="nav-r">
      <div id="menu" class=${'links' + (menuOpen.value ? ' open' : '')} onClick=${() => (menuOpen.value = false)}>
        ${buildingPage && html`<button type="button" aria-current=${!planOn.value ? 'page' : undefined} onClick=${showBuilding}>Сграда</button>
        <button type="button" aria-current=${planOn.value ? 'page' : undefined} onClick=${showPlan}>Разпределение</button>`}
        <a href="/#search">Търсене</a><a href="/#map">Карта</a><a href="/builders">За строители</a></div>
      <button class="ib" aria-label=${`Любими: ${favs.value.length}`} onClick=${() => { panel.value = 'favs'; menuOpen.value = false; }}>♡ ${favs.value.length}</button>
      <button class="ib" aria-label="Смени темата" onClick=${() => (theme.value = theme.value === 'dark' ? 'light' : 'dark')}>◐</button>
      <button class="ib burger" aria-label="Меню" aria-expanded=${menuOpen.value} aria-controls="menu" onClick=${() => (menuOpen.value = !menuOpen.value)}>${menuOpen.value ? '✕' : '☰'}</button>
    </div>
  </nav>`;

export const Footer = () => html`
  <footer>
    <div><a class="logo" href="/">novasgrada<i></i></a><div class="meta" style="margin-top:8px">Дигитални чертежи за нови сгради.</div></div>
    <div class="meta"><a href="/#start">Въведи адрес</a> · <a href="/builders">За строители</a> · © 2027</div>
  </footer>`;

  export const FavPanel = () => {
    const items = favs.value.map((k) => {
      const [slug, identifier] = k.split('#'); 
      const m = favMeta.value[k] || {};
      const b = buildings.value.find((x) => x.slug === slug);
      return { k, m, identifier, title: m.b || slug, stale: !!b && !b.units.some((u) => u.identifier === identifier) };
    });
    const pick = items.filter((i) => cmp.value.includes(i.k));
    const rows = [['Сграда', (m) => m.b || '–'], ['Тип', (m) => TYPES[m.type] || '–'], ['Стаи', (m) => m.rooms || '–'], ['Етаж', (m) => m.floor ?? '–'], ['Площ', (m) => (m.area ? m.area + ' м²' : '–')]];
    return html`<aside class=${'drawer' + (panel.value === 'favs' ? ' open' : '')} role="dialog" aria-label="Любими">
      <div class="sh-head" style="display:flex"><h3>Любими</h3><button class="ib" aria-label="Затвори" onClick=${close}>✕</button></div>
      ${!items.length ? html`<p class="lead">Още няма любими. Натисни ♡ до обект в търсачката или в сграда.</p>` : html`
        <ul class="favs">${items.map((i) => html`<li>
          <a href=${'/' + i.k}><b>${i.title}</b><span class="meta">${i.stale ? 'Вече не е свободен' : `${unitLabel(i.m)} · ет. ${i.m.floor ?? '–'} · ${unitIndex({ identifier: i.identifier })}${i.m.area ? ' · ' + i.m.area + ' м²' : ''}`}</span></a>
          <button class="chip sm" aria-pressed=${cmp.value.includes(i.k)} onClick=${() => toggleCmp(i.k)}>Сравни</button>
          <button class="ib" aria-label="Премахни" onClick=${() => { toggleFav(i.k); cmp.value = cmp.value.filter((x) => x !== i.k); }}>✕</button></li>`)}</ul>
        ${pick.length > 1 ? html`<table class="cmp"><tbody>${rows.map(([l, fn]) => html`<tr><th scope="row">${l}</th>${pick.map((i) => html`<td>${fn(i.m)}</td>`)}</tr>`)}</tbody></table>`
          : html`<p class="meta" style="margin-top:16px">Избери 2 или 3 обекта и ги сравни един до друг.</p>`}`}
    </aside>`;
  };

const Shell = ({ children }) => html`<${Nav} /><main>${children}</main><${Footer} /><${FavPanel} />
  <div class=${'scrim' + (panel.value ? ' on' : '')} onClick=${close}></div>`;

export const mount = (root, Page) => {
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); menuOpen.value = false; } });
  render(html`<${Shell}><${Page} /><//>`, root);
}

/* index */
const Hero = () => {
  const go = (e) => {
    e.preventDefault();
    if (found.value) return (location.href = '/' + found.value.slug);
    if (suggest.value) return (location.href = '/' + suggest.value.slug);
    const q = addr.value.trim().replace(/^\/+/, '').split('/')[0];
    if (q) location.href = '/' + encodeURIComponent(q);
  };
  const hint = !addr.value ? 'Напиши името на сградата'
    : found.value ? html`Намерихме сградата ✓`
    : suggest.value ? html`Може би: <b onClick=${() => (location.href = '/' + suggest.value.slug)}>${suggest.value.slug}</b>`
    : 'Отвори адреса със стрелката.';
  return html`
  <section class="hero" id="start">
    <div class="hero-copy">
      <${Label} n="01" t="Начало" />
      <h2>Всеки дом започва с поглед към фасадата.</h2>
      <p class="lead">Видя банер пред сграда? Напиши името й и разгледай апартаментите.</p>
    </div>
    <svg viewBox="0 0 400 380" aria-hidden="true">
      <g class="g">
        <path class="d" pathLength="1" d="M70 10V380M30 40V380" />
        <path class="d" pathLength="1" d="M150 90V380M210 70V380M270 70V380M330 90V380" style="animation-delay:.2s" />
        <path class="d" pathLength="1" d="M130 120H390M130 190H390M130 260H390M130 330H390" style="animation-delay:.4s" />
        <path class="d" pathLength="1" d="M70 28H350M70 28L110 55H70M30 40H70" style="animation-delay:.6s" />
      </g>
      <g class="sign"><path class="d g" pathLength="1" d="M262 28V70" />
        <rect x="222" y="70" width="84" height="20" fill="var(--acfill)" />
        <text class="sign-d" x="264" y="83" text-anchor="middle" font-size="10" font-family="JetBrains Mono,monospace" font-weight="500" fill="#1B1D1A">novasgrada.bg</text>
        <text class="sign-m" x="245" y="87" text-anchor="middle" font-size="18" font-family="JetBrains Mono,monospace" font-weight="500" fill="#1B1D1A">novasgrada.bg</text>
      </g>
      ${[284, 238, 192, 146, 100].map((y, i) => html`<rect class="fl" pathLength="1" style=${`animation-delay:${i * 0.35}s;animation-duration:.7s`} x="170" y=${y} width="150" height="46" />`)}
    </svg>
    <div class="hero-act">
      <form class="addr" onSubmit=${go}>
        <span>novasgrada.bg/</span>
        <input inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="име"
          aria-label="Адрес от банера" value=${addr.value} 
          onInput=${(e) => (addr.value = e.target.value)} />
        <button class="go" aria-label="Отвори сградата">→</button>
      </form>
      <div class="hint" aria-live="polite">${hint}</div>
    </div>
  </section>`;
};

/* index */
const Cover = ({ n = 5 }) => {
  const h = 80 / n;
  return html`<svg viewBox="0 0 200 90" aria-hidden="true"><g fill="none" stroke="var(--ac)" stroke-width="1.5">
    ${Array.from({ length: n }, (_, i) => html`<rect x="60" y=${8 + i * h} width="80" height=${h} />`)}</g></svg>`;
};

const Recent = () => {
  const list = [...buildings.value].sort((a, b) => b.added.localeCompare(a.added)).slice(0, 2);
  return html`
  <section>
    <${Label} n="02" t="Току-що добавени" />
    <h2>Нови сгради в платформата</h2>
    <div class="cards">
      ${list.map((b) => html`<a class="card" href=${'/' + b.slug}><${Cover} n=${Math.min(b.floors, 8)} /><h3>${b.title}</h3>
        <div class="meta">${b.city} · ${b.builder}</div><div class="st">${b.units.length} свободни</div></a>`)}
      <a class="card ghost" href="#builders"><svg viewBox="0 0 200 90" aria-hidden="true"><rect x="70" y="14" width="60" height="74" fill="none" stroke="var(--tx2)" stroke-width="1.5" stroke-dasharray="4 4" /></svg>
        <h3>Вашата сграда?</h3><div class="meta">Следващата може да е тук</div></a>
    </div>
  </section>`;
};

/* index */
const How = () => html`
  <section>
    <${Label} n="03" t="Как работи" />
    <h2>От банера до апартамента</h2>
    <ol class="steps">
      ${[['Въведи адреса', 'Или сканирай QR кода от банера пред сградата.'], ['Разгледай фасадата', 'Докосни етаж и виж как е разпределението.'], ['Избери обект', 'Разбери квадратура, етаж и статус на всеки апартамент или гараж.']]
        .map(([h, p], i) => html`<li class="step"><b>0${i + 1}</b><div><h3>${h}</h3><p>${p}</p></div></li>`)}
    </ol>
  </section>`;

/* index */
const MapSection = () => {
  const c = cities.find((x) => x.name === mapCity.value);
  const inCity = buildings.value.filter((b) => b.city === mapCity.value);
  const dx = 0.07, dy = 0.045;
  const pos = (b) => [((b.lng - (c.lng - dx)) / (2 * dx)) * 320, (((c.lat + dy) - b.lat) / (2 * dy)) * 200];
  return html`
  <section id="map">
    <${Label} n="04" t="Карта" />
    <h2>Изследваш района?</h2>
    <div class="mapbox">
      <div class="bg">
        ${!c ? html`<svg viewBox="0 0 320 200" role="img" aria-label="Карта на България">
          <path d=${'M' + BG.map((p) => bx(p).join(',')).join('L') + 'Z'} fill="none" stroke="var(--grid)" stroke-width="1.3" />
          ${cities.map((ct) => { const [x, y] = bx([ct.lng, ct.lat]); return html`<g class="pt" tabindex="0" onClick=${() => (mapCity.value = ct.name)}>
            <circle class="pulse" cx=${x} cy=${y} r="5" fill="var(--acfill)" /><circle cx=${x} cy=${y} r="5" fill="var(--acfill)" stroke="var(--ac)" />
            <text x=${x + (ct.dx ?? 9)} y=${y + (ct.dy ?? 3)} text-anchor=${ct.anchor || 'start'} font-size="10" fill="var(--tx2)" font-family="JetBrains Mono,monospace">${ct.name}</text></g>`; })}</svg>`
        : html`<svg viewBox="0 0 320 200" role="img" aria-label=${'Схема на ' + c.name}>
          <path class="g" d="M0 50H320M0 100H320M0 150H320M80 0V200M160 0V200M240 0V200M0 167L320 33" />
          ${inCity.filter((b) => Number.isFinite(b.lat) && Number.isFinite(b.lng)).map((b) => { const [x, y] = pos(b); return html`<g class="pt" tabindex="0" onClick=${() => (mapB.value = b.slug)}>
            <circle cx=${x} cy=${y} r=${b.slug === mapB.value ? 9 : 6} fill="var(--acfill)" stroke="var(--ac)" stroke-width="2" /></g>`; })}</svg>`}
      </div>
      <div class="side-slot">
        ${c && html`<div class="city-row"><h3 class="ct">${c.name}</h3><button class="btn o" onClick=${() => { mapCity.value = ''; mapB.value = ''; }}>← Цяла България</button></div>`}
        ${!c ? cities.map((ct) => html`<button class="city" onClick=${() => (mapCity.value = ct.name)}><strong>${ct.name}</strong>
          <span class="meta">${buildings.value.filter((b) => b.city === ct.name).length} сгради →</span></button>`)
        : inCity.map((b) => b.slug === mapB.value
          ? html`<a class="btn" href=${'/' + b.slug}><strong>${b.title} →</strong><span class="meta">${b.units.length} свободни</span></a>`
          : html`<button class="city" onClick=${() => (mapB.value = b.slug)}><strong>${b.title}</strong><span class="meta">${b.units.length} свободни</span></button>`)}
      </div>
    </div>
  </section>`;
};

/* index */
const Chip = ({ on, set, children }) => html`<button class="chip" aria-pressed=${on} onClick=${set}>${children}</button>`;
const Search = () => html`
  <section id="search">
    <${Label} n="05" t="Намери по параметри" />
    <h2>Какво търсиш?</h2>
    <div class="fbtns">
      <button class="btn o" onClick=${() => (panel.value = 'filters')}>Филтрирай${active.value ? ` (${active.value})` : ''}</button>
      <button class="btn" onClick=${() => (panel.value = 'results')}>${total.value} ${total.value === 1 ? 'резултат' : 'резултата'}</button>
    </div>
    <div class="two">
      <div class=${'sheet' + (panel.value === 'filters' ? ' open' : '')} role="group" aria-label="Филтри">
        <div class="sh-head"><h3>Филтри</h3><button class="ib" aria-label="Затвори" onClick=${close}>✕</button></div>
        <div class="filters">
          <div class="meta">Град</div>
          <div class="chips"><${Chip} on=${!filters.city.value} set=${() => (filters.city.value = '')}>Всички<//>
            ${cities.map((c) => html`<${Chip} on=${filters.city.value === c.name} set=${() => (filters.city.value = c.name)}>${c.name}<//>`)}</div>
          <div class="meta">Тип</div>
          <div class="chips">${[['all', 'Всички'], ...Object.entries(TYPES)].map(([v, l]) => html`<${Chip} on=${filters.type.value === v} set=${() => (filters.type.value = v)}>${l}<//>`)}</div>
          ${(filters.type.value === 'all' || roomTypes.has(filters.type.value)) && html`<div class="meta">Стаи</div>
          <div class="chips">${[[0, 'Всички'], [1, '1'], [2, '2'], [3, '3+']].map(([v, l]) => html`<${Chip} on=${filters.rooms.value === v} set=${() => (filters.rooms.value = v)}>${l}<//>`)}</div>`}
          <div class="meta">Квадратура: ${filters.min.value}–${filters.max.value} м²</div>
          <div class="dual">
            <input type="range" min="10" max="200" aria-label="Минимум м²" value=${filters.min.value} onInput=${(e) => (filters.min.value = Math.min(+e.target.value, filters.max.value))} />
            <input type="range" min="10" max="200" aria-label="Максимум м²" value=${filters.max.value} onInput=${(e) => (filters.max.value = Math.max(+e.target.value, filters.min.value))} />
          </div>
        </div>
        <div class="sh-foot"><button class="btn" onClick=${() => (panel.value = 'results')}>Покажи ${total.value} ${total.value === 1 ? 'резултат' : 'резултата'}</button></div>
      </div>
      <div class=${'hits' + (panel.value === 'results' ? ' open' : '')} aria-live="polite">
        <div class="sh-head"><h3>Резултати</h3><button class="ib" aria-label="Затвори" onClick=${close}>✕</button></div>
        <div class="meta">${total.value} ${total.value === 1 ? 'резултат' : 'резултата'}</div>
        ${results.value.map(({ b, us }) => html`<div class="grp"><h4><a href=${'/' + b.slug}>${b.title}</a><span class="meta">${b.city}</span></h4>
          ${us.map((u) => html`<div class="row"><a href=${`/${b.slug}#${u.identifier}`}><span>${unitLabel(u)} · ет. ${u.floor} · ${unitIndex(u)}</span>${Number.isFinite(u.area) ? html`<span>${u.area} м²</span>` : null}</a>
            <button class="hrt" aria-label="Любим" aria-pressed=${favs.value.includes(b.slug + '#' + u.identifier)} onClick=${() => toggleFav(b.slug + '#' + u.identifier, { b: b.title, type: u.type, rooms: u.rooms, floor: u.floor, area: u.area })}>♡</button></div>`)}</div>`)}
        ${!total.value && html`<p class="lead">Няма свободни обекти с тези филтри. Разшири квадратурата или избери друг град.</p>`}
      </div>
    </div>
  </section>`;

/* index */
const Why = () => html`
  <section>
    <${Label} n="06" t="Защо цифрово" />
    <h2>По-малко обаждания, повече яснота.</h2>
    <div class="ben">
      ${[['Реален статус', 'Виж кои обекти са свободни, без да се обаждаш.'], ['Разгледай от разстояние', 'Виж чертежа на всеки апартамент, преди да отидеш на място.'], ['Сравни обекти', 'Запази в любими и ги сравни един до друг.'], ['Винаги актуално', 'Данните идват директно от строителя, не от стара брошура.']]
        .map(([h, p]) => html`<div class="card static"><h3>${h}</h3><p>${p}</p></div>`)}
    </div>
  </section>`;

/* index */
const BuildersPitch = () => html`
  <section class="dark" id="builders">
    <${Label} n="07" t="За строители" />
    <h2>Вашата сграда заслужава повече от снимка.</h2>
    <p class="lead">Интерактивна фасада, етажно разпределение и статус на обектите, достъпни на един адрес.</p>
    <div class="url">novasgrada.bg/име</div><br />
    <a class="btn" href="/builders">Вижте какво предлагаме →</a>
  </section>`;

/* index */
const Home = () => html`<${Hero} /><${Recent} /><${How} /><${MapSection} /><${Search} /><${Why} /><${BuildersPitch} />`;

export const renderApp = (root) => mount(root, Home);

/* builders */
const Board = () => html`
  <svg viewBox="0 0 400 380" aria-hidden="true">
    <g class="g">
      <path class="d" pathLength="1" d="M20 340H390M60 20V340M340 20V340" />
      <path class="d" pathLength="1" d="M60 90H340M60 90V20H340V90" style="animation-delay:.3s" />
    </g>
    <path class="d" pathLength="1" d="M90 60H310V250H90Z" fill="none" stroke="var(--ac)" stroke-width="1.8" style="animation-delay:.7s" />
    <g font-family="JetBrains Mono,monospace" fill="var(--tx)">
      <text x="110" y="130" font-size="17" font-weight="700" fill="var(--ac)">novasgrada.bg/име</text>
    </g>
    <g fill="none" stroke="var(--ac)" stroke-width="2"><rect x="228" y="168" width="64" height="64" /><rect x="236" y="176" width="14" height="14" /><rect x="270" y="176" width="14" height="14" /><rect x="236" y="210" width="14" height="14" /><path d="M262 200h8v8h-8zM276 214h8v10h-8zM256 226h8" /></g>
  </svg>`;

const BuildersPage = () => html`
  <section class="hero">
    <div class="hero-copy">
      <${Label} n="01" t="За строители" />
      <h2>Вашата сграда заслужава повече от снимка.</h2>
      <p class="lead">Един адрес на сградата, етажите и свободните апартаменти. Без нужда от собствен сайт.</p>
    </div>
    <${Board} />
    <div class="hero-act">
      <div class="cta"><a class="btn" href="#contact">Свържете се с нас →</a></div>
      <div class="samples"><span>Примерни сгради</span><a class="btn o" href="/primer">1</a><a class="btn o" href="/primer2">2</a><a class="btn o" href="/primer3">3</a></div>
    </div>
  </section>

  <section>
    <${Label} n="02" t="Какво получавате" />
    <h2>Всичко за сградата на едно място</h2>
    <div class="cards offer">${OFFER.map(([h, p]) => html`<div class="card static"><h3>${h}</h3><p>${p}</p></div>`)}</div>
  </section>

  <section id="how">
    <${Label} n="03" t="Как работи" />
    <h2>От чертежите до банера</h2>
    <ol class="steps">${STEPS.map(([h, p], i) => html`<li class="step"><b>0${i + 1}</b><div><h3>${h}</h3><p>${p}</p></div></li>`)}</ol>
  </section>

  <section>
    <${Label} n="04" t="Въпроси" />
    <h2>Често задавани въпроси</h2>
    <div class="faq">${FAQ.map(([q, a]) => html`<details><summary>${q}</summary><p>${a}</p></details>`)}</div>
  </section>

  <section class="dark" id="contact">
    <${Label} n="05" t="Контакти" />
    <h2>Свържете се с нас да публикуваме вашата сграда.</h2>
    <p class="lead">Оставете данни или се обадете директно.</p>
    <div class="contact">
      <div class="fields">
        <label>Имена<input value=${form.name.value} onInput=${(e) => (form.name.value = e.target.value)} autocomplete="name" /></label>
        <label>Сграда<input value=${form.bld.value} onInput=${(e) => (form.bld.value = e.target.value)} /></label>
        <label>Телефон<input type="tel" value=${form.phone.value} onInput=${(e) => (form.phone.value = e.target.value)} autocomplete="tel" /></label>
        <a class="btn" href=${mailto()}>Изпрати заявка →</a>
      </div>
      <div class="direct">
        <a href=${'tel:' + CONTACT.phone.replace(/\s/g, '')}><span class="meta">Телефон</span><b>${CONTACT.phone}</b></a>
        <a href=${'mailto:' + CONTACT.email}><span class="meta">Имейл</span><b>${CONTACT.email}</b></a>
      </div>
    </div>
  </section>`;

export const renderBuilders = (root) => mount(root, BuildersPage);

/* building */
const About = ({ source }) => {
  const safe = sanitizeAbout(source);
  if (!safe) return null;
  return html`<div class="about">
    <svg class="about-frame" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <rect class="d" pathLength="1" x="1" y="1" width="98" height="98" fill="none" stroke="var(--ac)" stroke-width="3" vector-effect="non-scaling-stroke" />
    </svg>
    <div class="about-text" dangerouslySetInnerHTML=${{ __html: safe }}></div>
  </div>`;
};

/* building */
const Stage = ({ file, on, children }) => html`
  <div class=${'stage' + (on ? ' is-on' : '')} data-file=${file}>
    <img src=${img(file)} alt="" draggable=${false} style=${ratios.value[file] ? `aspect-ratio:${ratios.value[file]}` : ''} onLoad=${(e) => { noteRatio(file, e.target); markZoom(e.target.closest('.zoom')); e.target.parentNode.classList.add('ok'); }} onError=${(e) => e.target.parentNode.classList.add('nofile')} />
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">${children[0]}</svg>${children[1]}
  </div>`;

const Facade = () => {
  const files = facades.value;
  const i = Math.min(facadeIx.value, Math.max(0, files.length - 1));
  const z = zget('facade');
  const { s, x, y } = z.sig.value;
  const ar = ratios.value[files[i]] || 1.6;
  const fs = viewFs.value === 'facade';
  return html`<div class=${'zoom' + (fs ? ' fs' : '')} ref=${(el) => { if (!el) return; applyRoom(z, el, s); markZoom(el); }} style=${`--ar:${ar};touch-action:${z.room ? 'none' : 'pan-y'}`} ...${zoomProps(z, { dx: faceDx, drag: faceDrag, canSwipe: () => false, onCommit: () => {} })}>
    <div class="ftrack" style=${trackStyle(i, faceDx.value, faceDrag.value)}>
      ${files.map((ff, k) => {
        const list = floorsOf(ff);
        return html`<div class=${'fslide' + (k === i ? ' on' : '')} key=${ff}>
          <div class="zin" style=${k === i ? `transform:translate(${x}px,${y}px) scale(${s})` : ''}>
            <${Stage} file=${ff} on=${k === i}>
              ${list.map((f) => html`<polygon class=${'poly' + (hov.value === f.p.id ? ' on' : '')} points=${str(pts(ff, f.p))} tabindex="0" role="button"
                aria-label=${`${floorName(f.floor)}${f.ent ? ', ' + f.ent : ''}, свободни: ${f.free}`} onClick=${clickPoly(() => open(f.file))} onKeyDown=${onKey(() => open(f.file))}
                onPointerEnter=${pointHover(f.p.id)} onPointerLeave=${pointHover('')} />`)}
              ${list.map((f) => { if (hov.value !== f.p.id) return null; const [tx, ty] = mid(pts(ff, f.p)); return html`<span class="tag" style=${`left:${tx}%;top:${ty}%`}>${floorName(f.floor)}${f.ent ? ' · ' + f.ent : ''}</span>`; })}
            <//>
          </div>
        </div>`;
      })}
    </div>
    <${ZoomBtns} z=${z} onFull=${() => openFs('facade')} />
    ${fs ? html`<${FsX} onClose=${closeFs} />` : null}
  </div>`;
};

const Plan = () => {
  const file = view.value;
  const us = (D.value.shapes[file]?.polygons || []).filter((u) => u.kind === 'unit');
  const z = zget('plan:' + file);
  const { s, x, y } = z.sig.value;
  const ar = ratios.value[file] || 1376 / 768;
  const fs = viewFs.value === 'plan:' + file;
  return html`<div class=${'zoom' + (fs ? ' fs' : '')} ref=${(el) => { if (!el) return; applyRoom(z, el, s); markZoom(el); }} style=${`--ar:${ar};touch-action:${z.room ? 'none' : 'pan-y'}`} ...${zoomProps(z, { dx: idleDx, drag: idleDrag, canSwipe: () => false, onCommit: () => {} })}>
    <div class="ftrack">
      <div class="fslide on">
        <div class="zin" style=${`transform:translate(${x}px,${y}px) scale(${s})`}>
          <${Stage} file=${file} on=${true}>
            ${us.map((u) => html`<polygon class=${'poly' + (u.status === FREE ? ' free' : ' busy') + (hov.value === u.id ? ' on' : '') + (sel.value === u.id ? ' sel' : '')} points=${str(pts(file, u))}
              tabindex="0" role="button" aria-label=${`${u.identifier}, ${statusOf(u)}`} onClick=${clickPoly(() => pick(u.id))} onKeyDown=${onKey(() => pick(u.id))}
              onPointerEnter=${pointHover(u.id)} onPointerLeave=${pointHover('')} />`)}
            ${us.map((u) => { const [tx, ty] = mid(pts(file, u)); return html`<span class=${'tag' + (u.status === FREE ? '' : ' busy')} style=${`left:${tx}%;top:${ty}%`}>${unitIndex(u)}</span>`; })}
          <//>
        </div>
      </div>
    </div>
    <${ZoomBtns} z=${z} onFull=${() => openFs('plan:' + file)} />
    ${fs ? html`<${FsX} onClose=${closeFs} />` : null}
  </div>`;
};

/* building */
const Crop = ({ file, unit }) => {
  const z = zget('crop:' + unit.id);
  const { s, x, y } = z.sig.value;
  const draw = (canvas) => {
    if (!canvas || canvas._draw) return;
    canvas._draw = 1;
    const stage = canvas.closest('.stage');
    const image = new Image();
    image.onload = () => {
      if (!stage.isConnected) return;
      const nw = image.naturalWidth, nh = image.naturalHeight;
      const poly = pts(file, unit).map((p) => ({ x: (p.x / 100) * nw, y: (p.y / 100) * nh }));
      if (poly.length < 3) return;
      const pad = 6;
      const x0 = Math.max(0, Math.min(...poly.map((p) => p.x)) - pad);
      const y0 = Math.max(0, Math.min(...poly.map((p) => p.y)) - pad);
      const x1 = Math.min(nw, Math.max(...poly.map((p) => p.x)) + pad);
      const y1 = Math.min(nh, Math.max(...poly.map((p) => p.y)) + pad);
      const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
      const zoom = stage.closest('.aptzoom');
      if (zoom) {
        zoom.style.aspectRatio = '';
        zoom.style.height = '';
      }
      const box = stage.getBoundingClientRect();
      const frameH = box.height > 80 ? box.height : innerHeight * 0.62;
      const desktop = matchMedia('(min-width: 760px)').matches;
      let cssW, cssH;
      if (desktop) {
        const frameW = box.width > 80 ? box.width : frameH * (w / h);
        const gap = 8;
        const fit = Math.min((frameW - gap * 2) / w, (frameH - gap * 2) / h);
        cssW = w * fit;
        cssH = h * fit;
        if (zoom && w > h && cssH + gap * 2 < frameH - 1) { // limit stretching if width is greater than height
          zoom.style.aspectRatio = 'auto';
          zoom.style.height = `${Math.ceil(cssH + gap * 2)}px`;
        }
      } else { // mobile: wide plans fill the 62svh height and crop on the sides; taller plans fit inside the frame
        const frameW = box.width > 80 ? box.width : innerWidth;
        const fit = (w / h > frameW / frameH) ? frameH / h : Math.min(frameW / w, frameH / h);
        cssW = w * fit;
        cssH = h * fit;
      }
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas._box = { w: cssW, h: cssH };
      markZoom(zoom);
      sizeFs(zoom);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      const sx = cssW / w, sy = cssH / h;
      const path = () => {
        ctx.beginPath();
        poly.forEach((p, i) => { const x = (p.x - x0) * sx, y = (p.y - y0) * sy; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath();
      };
      ctx.save();
      path();
      ctx.clip();
      ctx.drawImage(image, x0, y0, w, h, 0, 0, cssW, cssH);
      ctx.restore();
      path();
      ctx.lineWidth = 2;
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--line').trim();
      ctx.stroke();
      applyRoom(z, stage, z.sig.value.s);
    };
    image.src = img(file);
  };
  return html`<div class="stage is-crop" ref=${(el) => { if (el) applyRoom(z, el, s); }} style=${`touch-action:${z.room ? 'none' : 'pan-y'}`} ...${zoomProps(z, { dx: idleDx, drag: idleDrag, canSwipe: () => false, onCommit: () => {}, dbl: true })}>
    <div class="zin" style=${`transform:translate(${x}px,${y}px) scale(${s})`}>
      <canvas class="crop-view" ref=${draw} aria-label=${`План на ${unit.identifier}`} />
    </div>
  </div>`;
};

/* building */
const Side = () => {
  if (!view.value) {
    const list = [...floors.value].sort((a, b) => (a.ent || '').localeCompare(b.ent || '', 'bg') || (a.floor ?? 0) - (b.floor ?? 0));
    const many = facades.value.length > 1;
    return html`<div class="side">
      ${many ? html`<div class="side-h"><h3>Избери етаж и сграда</h3><div class="side-nav">
        <button class="btn" type="button" aria-label="Предишна фасада" onClick=${() => stepFacade(-1)}>←</button>
        <button class="btn" type="button" aria-label="Следваща фасада" onClick=${() => stepFacade(1)}>→</button>
      </div></div>` : html`<h3>Избери етаж</h3>`}
      <div class="side-list">${list.map((f) => html`<button class=${'urow' + (hov.value === f.p.id ? ' on' : '')} onClick=${() => open(f.file)} onPointerEnter=${pointHover(f.p.id)} onPointerLeave=${pointHover('')}>
        <span><b>${floorName(f.floor)}</b>${f.ent ? html` <span class="meta">· ${f.ent}</span>` : ''}</span><span class="meta">${f.free} свободни от ${f.units.length}</span></button>`)}</div></div>`;
  }
  const list = [...floors.value].sort((a, b) => (a.ent || '').localeCompare(b.ent || '', 'bg') || (a.floor ?? 0) - (b.floor ?? 0));
  const fl = list.find((f) => f.file === view.value);
  const at = list.indexOf(fl);
  const prev = at > 0 ? list[at - 1] : null;
  const next = at >= 0 && at < list.length - 1 ? list[at + 1] : null;
  const us = (D.value.shapes[view.value]?.polygons || []).filter((u) => u.kind === 'unit');
  return html`<div class="side">
    <div class="side-h"><h3>${floorName(fl?.floor)}${fl?.ent ? ' · ' + fl.ent : ''}</h3><button class="btn o" type="button" onClick=${() => open('')}>← Към фасадата</button></div>
    <div class="side-list">${us.map((u) => html`<button class=${'urow' + (hov.value === u.id || sel.value === u.id ? ' on' : '')} onClick=${() => pick(u.id)} onPointerEnter=${pointHover(u.id)} onPointerLeave=${pointHover('')}>
      <span><b>${unitIndex(u)}</b> <span class="meta"> · ${unitLabel(u)}${u.area ? ' · ' + u.area + ' м²' : ''}</span></span><span class=${'st' + (u.status === FREE ? '' : ' x')}>${statusOf(u)}</span></button>`)}</div>
    <div class="floor-nav">
      <button class="btn o" type="button" disabled=${!prev} onClick=${() => prev && open(prev.file)}>${prev ? `← ${floorName(prev.floor)}` : '←'}</button>
      <button class="btn o" type="button" disabled=${!next} onClick=${() => next && open(next.file)}>${next ? `${floorName(next.floor)} →` : '→'}</button>
    </div>
  </div>`;
};

const FsX = ({ onClose }) => html`<button class="ib fsx" type="button" aria-label="Затвори" onPointerDown=${(e) => e.stopPropagation()} onClick=${onClose}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg></button>`;
addEventListener('resize', () => document.querySelectorAll('.viewer > .zoom').forEach((el) => { markZoom(el); sizeFs(el); }));
const AptMain = () => {
  const e = allUnits.value[sel.value];
  if (!e) return null;
  const key = 'crop:' + e.u.id;
  const fs = viewFs.value === key;
  return html`<div class=${'zoom aptzoom' + (fs ? ' fs' : '')} ref=${(el) => { if (!el) return; markZoom(el); sizeFs(el); }}>
    <${Crop} key=${e.u.id} file=${e.file} unit=${e.u} />
    <${ZoomBtns} z=${zget(key)} onFull=${() => openFs(key)} />
    ${fs ? html`<${FsX} onClose=${closeFs} />` : null}
  </div>`;
};

const AptSide = () => {
  const e = allUnits.value[sel.value];
  if (!e) return html`<div class="side"><p class="meta">Няма такъв обект.</p></div>`;
  const u = e.u;
  const list = floorsOf(facades.value[facadeIndexFor(e.file)] || '');
  const fl = list.find((f) => f.file === e.file);
  const us = (D.value.shapes[e.file]?.polygons || []).filter((x) => x.kind === 'unit');
  const key = `${slug}#${u.identifier}`;
  const on = favs.value.includes(key);
  const level = u.floor ?? fl?.floor;
  const total = list.filter((f) => (f.floor ?? 0) >= 1 && (!fl?.ent || f.ent === fl.ent)).length;
  const levelText = level == null ? '–' : (total ? `${level} / ${total}` : String(level));
  const rows = [['Тип', TYPES[u.type] || unitLabel(u)], ['Стаи', u.rooms ?? '–'], ['Площ', u.area ? `${u.area} м²` : '–'], ['Етаж', levelText]];
  return html`<div class="side apt-side">
    <div class="side-h">
      <div class="apt-id"><h3><span class=${u.status === FREE ? 'ok' : 'sold'}>${unitIndex(u)}${fl?.ent ? ` · ${fl.ent}` : ''}</span></h3><button class=${'hrt' + (u.status === FREE ? ' ok' : ' sold')} type="button" aria-label=${on ? 'В любими' : 'Добави в любими'} aria-pressed=${on} onClick=${() => toggleFav(key, { b: D.value.title, type: u.type, rooms: u.rooms, floor: u.floor, area: u.area })}>${on ? '♥' : '♡'}</button></div>
      <button class="btn o" type="button" onClick=${() => open(e.file)}>← ${floorName(fl?.floor ?? u.floor)}</button>
    </div>
    <span class=${'st' + (u.status === FREE ? '' : ' x')}>${statusOf(u)}</span>
    <div class="kv">${rows.map(([k, v]) => html`<div key=${k}><small>${k}</small><b>${v}</b></div>`)}</div>
    ${us.length > 1 && html`<div class="sibs">${us.filter((x) => x.id !== u.id).map((x) => html`<button class="btn o" type="button" key=${x.id} onClick=${() => pick(x.id)}>${unitIndex(x)}</button>`)}</div>`}
  </div>`;
};

/* building */
const Distribution = () => html`<section class="dark">
  <${Label} n="02" t="Разпределение" />
  <h2>Фасада, етажи и апартаменти.</h2>
  <p class="lead">Интерактивна фасада, етажно разпределение и статус на обектите.</p>
  <br />
  <button class="btn" type="button" onClick=${showPlan}>Виж разпределението →</button>
</section>`;

/* building */
const Gallery = () => {
  const g = D.value.photos.filter((p) => p.group === 'gallery');
  if (!g.length) return null;
  const i = lb.value;
  const z = zget('lb');
  const { s, x, y } = z.sig.value;
  return html`<section><${Label} n="03" t="Галерия" /><h2>Снимки</h2>
    <div class="gal">${g.map((p, k) => html`<button onClick=${() => { resetZ('lb'); lb.value = k; }} aria-label=${`Снимка ${k + 1}`}><img src=${img(p.file)} loading="lazy" alt="" onError=${(e) => (e.target.parentNode.hidden = true)} /></button>`)}</div>
    ${i >= 0 && html`<div class="lb" role="dialog" aria-modal="true" aria-label="Галерия">
      <div class="uview-bar">
        <div><b>Снимки</b><div class="meta">${i + 1} / ${g.length}</div></div>
        <div class="uview-nav">
          ${g.length > 1 && html`<button class="ib" type="button" aria-label="Предишна" disabled=${i === 0} onClick=${(e) => { e.stopPropagation(); lbStep(-1); }}>←</button>
          <button class="ib" type="button" aria-label="Следваща" disabled=${i === g.length - 1} onClick=${(e) => { e.stopPropagation(); lbStep(1); }}>→</button>`}
          <button class="ib" type="button" aria-label="Затвори" onClick=${(e) => { e.stopPropagation(); closeLb(); }}>✕</button>
        </div>
      </div>
      <div class="lbstage" ...${zoomProps(z, { dx: lbDx, drag: lbDrag, canSwipe: () => g.length > 1, onCommit: lbStep, dbl: true, resist: (d) => (i === 0 && d > 0) || (i === g.length - 1 && d < 0) ? .35 : 1 })} onClick=${(e) => { if (z.block || e.target.closest('img, button')) return; closeLb(); }}>
        <div class="lbtrack" style=${trackStyle(i, lbDx.value, lbDrag.value)}>
          ${g.map((p, k) => html`<div class="lbslide" key=${p.file}>
            <div class=${'lbimg' + (k === i ? ' on' : '')} style=${k === i ? `transform:translate(${x}px,${y}px) scale(${s})` : ''}>
              <img src=${img(p.file)} alt="" draggable=${false} />
            </div>
          </div>`)}
        </div>
        <${ZoomBtns} z=${z} />
      </div>
    </div>`}
  </section>`;
};

/* building */
const Contacts = () => {
  const d = D.value;
  const items = [['Строител', d.builder], ['Адрес на сградата', [d.city, d.address].filter(Boolean).join(', ')], ['Офис на строителя', d.office], ['Телефон', d.phone && html`<a href=${'tel:' + d.phone.replace(/\s/g, '')}>${d.phone}</a>`], ['Имейл', d.email && html`<a href=${'mailto:' + d.email}>${d.email}</a>`]];
  return html`<section class="dark"><${Label} n="04" t="Контакти" /><h2>Свържи се със строителя</h2>
    <dl class="contacts">${items.map(([k, v]) => v == null || v === '' ? null : html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></section>`;
};

/* building */
const BuildingPage = () => {
  if (err.value) return html`<section class="hero"><div><${Label} t="404" /><h2>Не открихме такава сграда.</h2>
    <p class="lead">Адресът <b class="mono">novasgrada.bg/${err.value}</b> не води към сграда. Провери написаното на банера.</p>
    <div class="cta"><a class="btn" href="/#start">Опитай отново →</a></div></div></section>`;
  if (!D.value) return html`<section><p class="meta">Зареждане…</p></section>`;
  const d = D.value;
  const plan = planOn.value;
  if (!plan) return html`
    <section class="bhead">
      <${Label} t=${`novasgrada.bg/${slug}`} />
      <h2>${d.title}</h2>
      <p class="lead">${[d.builder, d.city, d.address].filter(Boolean).join(' · ')}</p>
      <div class="stats"><span class="st">${stats.value.free} свободни</span><span class="meta">от ${stats.value.total} обекта</span></div>
      <${About} source=${d.about} />
    </section>
    <${Distribution} /><${Gallery} /><${Contacts} />`;
  const step = sel.value ? 'Апартамент' : !view.value ? 'Фасада' : 'План на етажа';
  return html`
    <section id="explorer" class="expl">
      <${Label} n="01" t=${step} />
      <div class="viewer">
        ${sel.value ? html`<${AptMain} />` : !view.value ? html`<${Facade} />` : html`<${Plan} />`}
        ${sel.value ? html`<${AptSide} />` : html`<${Side} />`}
      </div>
    </section>`;
};

export const renderBuilding = (root) => {
  addEventListener('hashchange', onRoute);
  addEventListener('popstate', onRoute);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (menuOpen.value || panel.value)) return;
    if (e.key === 'Escape' && viewFs.value) return closeFs();
    if (sel.value && lb.value < 0 && (e.key === 'Escape' || e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      if (e.key === 'Escape') closeUnit();
      if (e.key === 'ArrowRight') stepUnit(1);
      if (e.key === 'ArrowLeft') stepUnit(-1);
      return;
    }
    if (lb.value < 0) return;
    if (e.key === 'Escape') closeLb();
    if (e.key === 'ArrowRight') lbStep(1);
    if (e.key === 'ArrowLeft') lbStep(-1);
  });
  if (slug) fetch(`/${BUILDINGS_PATH}/${slug}/data.json`)
    .then((r) => { if (!r.ok) throw 0; return r.json(); })
    .then((d) => {
      D.value = d;
      const remembered = get('addr') || '';
      const same = buildings.value.find((b) => b.slug === remembered || b.title === remembered);
      if (same?.slug !== slug) put('addr', slug);
      document.title = `${d.title} – novasgrada.bg`;
      applyRoute();
    })
    .catch(() => { err.value = slug; });
  mount(root, BuildingPage);
}
