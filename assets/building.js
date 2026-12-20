import { html } from 'htm/preact';
import { signal, computed } from '@preact/signals';
import {
  TYPES, favorites, buildings, panel, menuOpen,
  toggleFavorite, unitLabel, unitIdLabel,
  readStorage, writeStorage, Label, mount, extraNav,
} from './app.js';

/* building */
const FREE = 1; // status: 1 = свободен, всичко друго = продаден
const BUILDINGS_PATH = 'sgrada';
const slug = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '').replace(/\.html$/, '');
const buildingData = signal(null);    // данните на отворената сграда
const loadError = signal('');
const floorFile = signal('');   // '' = фасада, иначе файлът на етажа
const selectedUnitId = signal('');    // id на избран обект
const routeHash = signal(location.hash.replace(/^#/, ''));
const hoveredId = signal('');
const galleryIndex = signal(-1);     // индекс в галерията
const galleryDx = signal(0);
const galleryDrag = signal(false);
const facadeDx = signal(0);
const facadeDrag = signal(false);
const planDx = signal(0);
const planDrag = signal(false);
const facadeIndex = signal(0);
const facades = computed(() => {
  const d = buildingData.value; if (!d) return [];
  const files = d.photos.filter((p) => p.group === 'facade').map((p) => p.file);
  return files.length ? files : Object.keys(d.shapes).filter((k) => d.shapes[k].polygons.some((p) => p.kind === 'floor'));
});
const facade = computed(() => facades.value[Math.min(facadeIndex.value, facades.value.length - 1)] || '');
const floorsOnFacade = (file) => {
  const d = buildingData.value; if (!d || !file) return [];
  return (d.shapes[file]?.polygons || []).filter((p) => p.kind === 'floor').map((p) => {
    const ph = d.photos.find((x) => x.file === p.floorImage) || {};
    const units = (d.shapes[p.floorImage]?.polygons || []).filter((u) => u.kind === 'unit');
    return { p, file: p.floorImage, floor: ph.floor, ent: ph.building, units, free: units.filter((u) => u.status === FREE).length };
  });
};
const floors = computed(() => floorsOnFacade(facade.value));
const allUnits = computed(() => {
  const o = {};
  for (const [file, s] of Object.entries(buildingData.value?.shapes || {})) for (const p of s.polygons) if (p.kind === 'unit') o[p.id] = { u: p, file };
  return o;
});
const imageRatios = signal({});
const imageUrl = (f) => `/${BUILDINGS_PATH}/${slug}/${f}`;
const polygonPoints = (file, p) => { const m = new Map(buildingData.value.shapes[file].points.map((q) => [q.id, q])); return p.pointIds.map((i) => m.get(i)).filter(Boolean); };
const pointsAttr = (a) => a.map((q) => `${q.x},${q.y}`).join(' ');
const midpoint = (a) => [a.reduce((s, q) => s + q.x, 0) / a.length, a.reduce((s, q) => s + q.y, 0) / a.length];
const floorName = (f) => (f == null ? 'Етаж' : `Етаж ${f}`);
const statusOf = (u) => (u.status === FREE ? 'Свободен' : 'Продаден');
const stepFacade = (dir) => {
  const n = facades.value.length;
  if (n < 2) return;
  resetZoom('facade');
  hoveredId.value = '';
  facadeDx.value = 0;
  facadeIndex.value = (facadeIndex.value + dir + n) % n;
  const next = 'facade-' + facadeIndex.value;
  history.replaceState(null, '', location.pathname + location.search + '#' + next);
  routeHash.value = next;
};
const normalizeHash = (s) => { try { return decodeURIComponent(s || '').trim().toLocaleLowerCase('bg'); } catch { return ''; } };
const unitByHash = (raw) => {
  const all = allUnits.value;
  if (all[raw]) return all[raw];
  const want = normalizeHash(raw);
  return want ? Object.values(all).find((e) => normalizeHash(e.u.identifier) === want) || null : null;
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
  const ix = facades.value.findIndex((ff) => (buildingData.value?.shapes[ff]?.polygons || []).some((p) => p.kind === 'floor' && p.floorImage === file));
  return ix < 0 ? facadeIndex.value : ix;
};
const syncHash = (h, replace) => {
  const next = h || 'home';
  const cur = location.hash.replace(/^#/, '') || 'home';
  if (cur !== next) {
    const url = location.pathname + location.search + '#' + next;
    (replace ? history.replaceState : history.pushState).call(history, null, '', url);
  }
  routeHash.value = next;
};
const scrollToTop = () => requestAnimationFrame(() => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
const applyRoute = () => {
  if (!buildingData.value) return;
  if (fullscreenView.value) closeFullscreen();
  const r = parseRoute(routeHash.value);
  hoveredId.value = '';
  if (r.v === 'home') { floorFile.value = ''; selectedUnitId.value = ''; return; }
  if (r.v === 'facade') {
    const n = facades.value.length;
    facadeIndex.value = n ? Math.min(Math.max(0, r.ix || 0), n - 1) : 0;
    resetZoom('facade');
    floorFile.value = ''; selectedUnitId.value = '';
    return;
  }
  if (r.v === 'floor') {
    resetZoom('plan:' + r.file);
    facadeIndex.value = facadeIndexFor(r.file);
    floorFile.value = r.file; selectedUnitId.value = '';
    scrollToTop();
    return;
  }
  const e = unitByHash(r.id);
  if (!e) { floorFile.value = ''; selectedUnitId.value = ''; return; }
  resetZoom('crop:' + e.u.id);
  facadeIndex.value = facadeIndexFor(e.file);
  floorFile.value = e.file; selectedUnitId.value = e.u.id;
  scrollToTop();
};
const planViewOpen = computed(() => {
  const r = parseRoute(routeHash.value);
  if (r.v === 'facade' || r.v === 'floor') return true;
  return r.v === 'apt' && !!unitByHash(r.id);
});
const showBuilding = () => {
  menuOpen.value = false;
  closeGallery();
  floorFile.value = ''; selectedUnitId.value = '';
  syncHash('home');
  scrollTo({ top: 0, behavior: motionAllowed() ? 'smooth' : 'auto' });
};
const showPlan = () => {
  menuOpen.value = false;
  closeGallery();
  if (planViewOpen.value) return;
  resetZoom('facade');
  floorFile.value = ''; selectedUnitId.value = '';
  syncHash('facade-' + facadeIndex.value);
  scrollTo({ top: 0, behavior: motionAllowed() ? 'smooth' : 'auto' });
};
extraNav.value = () => html`<button type="button" aria-current=${!planViewOpen.value ? 'page' : undefined} onClick=${showBuilding}>Сграда</button>
        <button type="button" aria-current=${planViewOpen.value ? 'page' : undefined} onClick=${showPlan}>Разпределение</button>
        <button type="button" onClick=${() => { menuOpen.value = false; buildingGallery(); }}>Галерия</button>`;
const motionAllowed = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const openFloor = (file) => {
  hoveredId.value = '';
  if (fullscreenView.value) closeFullscreen();
  if (!file) { resetZoom('facade'); floorFile.value = ''; selectedUnitId.value = ''; syncHash('facade-' + facadeIndex.value); return; }
  resetZoom('plan:' + file);
  facadeIndex.value = facadeIndexFor(file);
  floorFile.value = file; selectedUnitId.value = '';
  syncHash('floor-' + encodeURIComponent(file));
  scrollToTop();
};
const selectUnit = (id) => {
  if (fullscreenView.value) closeFullscreen();
  const e = allUnits.value[id];
  if (!e) return;
  resetZoom('crop:' + id);
  facadeIndex.value = facadeIndexFor(e.file);
  floorFile.value = e.file; selectedUnitId.value = id;
  syncHash(encodeURIComponent(e.u.identifier || e.u.id));
  scrollToTop();
};
const stepUnit = (dir) => {
  const e = allUnits.value[selectedUnitId.value];
  if (!e) return;
  const us = (buildingData.value?.shapes[e.file]?.polygons || []).filter((u) => u.kind === 'unit');
  const i = us.findIndex((u) => u.id === e.u.id);
  if (i < 0 || us.length < 2) return;
  selectUnit(us[(i + dir + us.length) % us.length].id);
};
const onRoute = () => { routeHash.value = location.hash.replace(/^#/, ''); applyRoute(); };
const onActivateKey = (fn) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };
const clickPolygon = (fn) => (e) => { hoveredId.value = ''; fn(); e.currentTarget.blur(); };
const pointHover = (id) => (e) => { if (e.pointerType === 'touch') return; hoveredId.value = id; };

const slideEase = 'transform .55s cubic-bezier(.22,.8,.3,1)';
const clampNumber = (n, a, b) => Math.min(b, Math.max(a, n));
const zooms = {};
const getZoom = (k) => zooms[k] ||= { sig: signal({ s: 1, x: 0, y: 0 }), pts: new Map(), d0: 1, s0: 1, moved: 0, pinched: false, block: false };
const resetZoom = (k) => { const z = zooms[k]; if (z) z.sig.value = { s: 1, x: 0, y: 0 }; };
const pinchDistance = (pts) => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
const zoomElement = (box) => box.querySelector('.building-stage.building-stage-on, .building-lightbox-image.is-active, .building-crop-view');
const zoomBox = (box) => {
  const el = zoomElement(box);
  const bw = box.clientWidth || 1, bh = box.clientHeight || 1;
  const cw = el?.offsetWidth || bw, ch = el?.offsetHeight || bh;
  return { bw, bh, cw, ch, sMin: clampNumber(Math.min(1, bw / cw, bh / ch), 0.2, 1) };
};
const canPan = (box, s) => {
  if (!box) return false;
  const f = zoomBox(box);
  return f.cw * s > f.bw + 1 || f.ch * s > f.bh + 1;
};
const applyPanRoom = (z, box, s) => {
  const room = canPan(box, s);
  z.room = room;
  if (box) { box.style.touchAction = room ? 'none' : 'pan-y'; blockPinch(box); }
  return room;
};
const setZoom = (z, s, x, y, box) => {
  const f = zoomBox(box);
  s = clampNumber(s, f.sMin, 5);
  const fitted = s <= f.sMin + 0.001;
  const mx = Math.max(0, (f.cw * s - f.bw) / 2), my = Math.max(0, (f.ch * s - f.bh) / 2);
  applyPanRoom(z, box, s);
  z.sig.value = { s, x: fitted ? 0 : clampNumber(x, -mx, mx), y: fitted ? 0 : clampNumber(y, -my, my) };
};
const trackStyle = (i, dx, drag) => `transform:translateX(calc(${-i * 100}% + ${dx}px));transition:${drag || !motionAllowed() ? 'none' : slideEase}`;
const ZoomButtons = ({ z, onFull }) => {
  const go = (factor) => (e) => {
    e.stopPropagation();
    const box = e.currentTarget.closest('.building-zoom, .building-lightbox-stage');
    const v = z.sig.value;
    setZoom(z, factor ? v.s * factor : 1, factor ? v.x : 0, factor ? v.y : 0, box);
  };
  return html`<div class="building-zoom-controls" onPointerDown=${(e) => e.stopPropagation()} onClick=${(e) => e.stopPropagation()}>
    <button class="icon-btn" type="button" aria-label="Намали" onClick=${go(.7)}>−</button>
    <button class="icon-btn" type="button" aria-label="Увеличи" onClick=${go(1.4)}>+</button>
    <button class="icon-btn" type="button" aria-label="Нулирай" onClick=${go(0)}>⟲</button>
    ${onFull ? html`<button class="icon-btn building-fullscreen-toggle" type="button" aria-label="Цял екран" onClick=${onFull}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg></button>` : null}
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
const zoomHandlers = (z, { dx, drag, canSwipe, onCommit, dbl, stop, resist }) => ({
  onPointerDown: (e) => {
    if (stop) e.stopPropagation();
    if (e.button > 0 || e.target.closest('button, a')) return;
    z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (z.pts.size === 1) { z.pinched = false; z.moved = 0; applyPanRoom(z, e.currentTarget, z.sig.value.s); }
    else { z.d0 = pinchDistance(z.pts); z.s0 = z.sig.value.s; dx.value = 0; e.currentTarget.style.touchAction = 'none'; if (!drag.value) drag.value = true; }
  },
  onPointerMove: (e) => {
    if (stop) e.stopPropagation();
    const p = z.pts.get(e.pointerId); if (!p) return;
    const mdx = e.clientX - p.x, mdy = e.clientY - p.y, v = z.sig.value;
    z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    z.moved += Math.abs(mdx) + Math.abs(mdy);
    const box = e.currentTarget;
    if (z.pts.size === 2) { z.pinched = true; dx.value = 0; setZoom(z, z.s0 * pinchDistance(z.pts) / z.d0, v.x, v.y, box); return; }
    if (canPan(box, v.s)) { setZoom(z, v.s, v.x + mdx, v.y + mdy, box); return; }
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
    applyPanRoom(z, e.currentTarget, z.sig.value.s);
    const d = dx.value;
    dx.value = 0;
    if (!z.pinched && z.sig.value.s === 1 && canSwipe() && Math.abs(d) > e.currentTarget.clientWidth * .15) onCommit(d < 0 ? 1 : -1);
  },
  onPointerCancel: (e) => { if (stop) e.stopPropagation(); z.pts.delete(e.pointerId); if (!z.pts.size) { drag.value = false; dx.value = 0; } },
  onClickCapture: (e) => { if (e.target.closest('button, a, .building-zoom-controls')) return; z.block = z.moved > 8; if (z.block) { e.stopPropagation(); e.preventDefault(); } z.moved = 0; },
  onWheel: (e) => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const v = z.sig.value; setZoom(z, v.s * (e.deltaY < 0 ? 1.12 : .89), v.x, v.y, e.currentTarget); },
  ...(dbl ? { onDblClick: (e) => { const v = z.sig.value; const { sMin } = zoomBox(e.currentTarget); setZoom(z, v.s > sMin + 0.02 ? sMin : 2.5, 0, 0, e.currentTarget); } } : {}),
});
const fullscreenView = signal('');
const markZoomLayout = (el) => {
  if (!el || el.classList.contains('building-fullscreen')) return;
  const mobile = matchMedia('(max-width: 759px)').matches;
  const img = el.querySelector('.building-facade-slide.is-active img');
  const box = el.querySelector('.building-crop-view')?._box;
  const ar = img?.naturalWidth ? img.naturalWidth / img.naturalHeight : 0;
  const frameW = el.clientWidth > 80 ? el.clientWidth : innerWidth;
  const frameH = el.clientHeight > 80 ? el.clientHeight : innerHeight * 0.62;
  el.classList.toggle('building-zoom-cover', !!(mobile && ar && ar > frameW / frameH));
  el.classList.toggle('building-zoom-tall', !!(mobile && (box ? box.h > box.w : ar && ar < 1)));
};
const sizeFullscreen = (el) => {
  const canvas = el?.querySelector('.building-crop-view');
  if (!canvas?._box) return;
  if (!el.classList.contains('building-fullscreen')) {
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
const openFullscreen = (key) => { resetZoom(key); fullscreenView.value = key; };
const closeFullscreen = () => { if (fullscreenView.value) resetZoom(fullscreenView.value); fullscreenView.value = ''; };
const rememberImageRatio = (file, im) => {
  const r = im.naturalWidth / im.naturalHeight;
  if (!im.naturalWidth || imageRatios.value[file] === r) return;
  imageRatios.value = { ...imageRatios.value, [file]: r };
};
const galleryCount = () => buildingShots().length;
const closeGallery = () => { galleryIndex.value = -1; galleryDx.value = 0; galleryDrag.value = false; resetZoom('gallery'); };
const galleryStep = (d) => {
  const n = galleryCount();
  const next = galleryIndex.value + d;
  if (n < 1 || galleryIndex.value < 0 || next < 0 || next >= n) return;
  resetZoom('gallery');
  galleryDx.value = 0;
  galleryIndex.value = next;
};

/* building */
const Stage = ({ file, on, children }) => html`
  <div class=${'building-stage' + (on ? ' building-stage-on' : '')}>
    <img src=${imageUrl(file)} alt="" draggable=${false} style=${imageRatios.value[file] ? `aspect-ratio:${imageRatios.value[file]}` : ''} onLoad=${(e) => { rememberImageRatio(file, e.target); markZoomLayout(e.target.closest('.building-zoom')); }} onError=${(e) => e.target.parentNode.classList.add('building-nofile')} />
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">${children[0]}</svg>${children[1]}
  </div>`;

const Facade = () => {
  const files = facades.value;
  const i = Math.min(facadeIndex.value, Math.max(0, files.length - 1));
  const z = getZoom('facade');
  const { s, x, y } = z.sig.value;
  const ar = imageRatios.value[files[i]] || 1.6;
  const fs = fullscreenView.value === 'facade';
  return html`<div class=${'building-zoom' + (fs ? ' building-fullscreen' : '')} ref=${(el) => { if (!el) return; applyPanRoom(z, el, s); markZoomLayout(el); }} style=${`--ar:${ar};touch-action:${z.room ? 'none' : 'pan-y'}`} ...${zoomHandlers(z, { dx: facadeDx, drag: facadeDrag, canSwipe: () => false, onCommit: () => {} })}>
    <div class="building-facade-track" style=${trackStyle(i, facadeDx.value, facadeDrag.value)}>
      ${files.map((ff, k) => {
        const list = floorsOnFacade(ff);
        return html`<div class=${'building-facade-slide' + (k === i ? ' is-active' : '')} key=${ff}>
          <div class="building-zoom-inner" style=${k === i ? `transform:translate(${x}px,${y}px) scale(${s})` : ''}>
            <${Stage} file=${ff} on=${k === i}>
              ${list.map((f) => html`<polygon class=${'building-polygon' + (hoveredId.value === f.p.id ? ' is-active' : '')} points=${pointsAttr(polygonPoints(ff, f.p))} tabindex="0" role="button"
                aria-label=${`${floorName(f.floor)}${f.ent ? ', ' + f.ent : ''}, свободни: ${f.free}`} onClick=${clickPolygon(() => openFloor(f.file))} onKeyDown=${onActivateKey(() => openFloor(f.file))}
                onPointerEnter=${pointHover(f.p.id)} onPointerLeave=${pointHover('')} />`)}
              ${list.map((f) => { if (hoveredId.value !== f.p.id) return null; const [tx, ty] = midpoint(polygonPoints(ff, f.p)); return html`<span class="building-tag" style=${`left:${tx}%;top:${ty}%`}>${floorName(f.floor)}${f.ent ? ' · ' + f.ent : ''}</span>`; })}
            <//>
          </div>
        </div>`;
      })}
    </div>
    <${ZoomButtons} z=${z} onFull=${() => openFullscreen('facade')} />
    ${fs ? html`<${FullscreenClose} onClose=${closeFullscreen} />` : null}
  </div>`;
};

const Plan = () => {
  const file = floorFile.value;
  const us = (buildingData.value.shapes[file]?.polygons || []).filter((u) => u.kind === 'unit');
  const z = getZoom('plan:' + file);
  const { s, x, y } = z.sig.value;
  const ar = imageRatios.value[file] || 1376 / 768;
  const fs = fullscreenView.value === 'plan:' + file;
  return html`<div class=${'building-zoom' + (fs ? ' building-fullscreen' : '')} ref=${(el) => { if (!el) return; applyPanRoom(z, el, s); markZoomLayout(el); }} style=${`--ar:${ar};touch-action:${z.room ? 'none' : 'pan-y'}`} ...${zoomHandlers(z, { dx: planDx, drag: planDrag, canSwipe: () => false, onCommit: () => {} })}>
    <div class="building-facade-track">
      <div class="building-facade-slide is-active">
        <div class="building-zoom-inner" style=${`transform:translate(${x}px,${y}px) scale(${s})`}>
          <${Stage} file=${file} on=${true}>
            ${us.map((u) => html`<polygon class=${'building-polygon' + (u.status === FREE ? ' building-free' : ' building-busy') + (hoveredId.value === u.id ? ' is-active' : '') + (selectedUnitId.value === u.id ? ' building-selected' : '')} points=${pointsAttr(polygonPoints(file, u))}
              tabindex="0" role="button" aria-label=${`${u.identifier}, ${statusOf(u)}`} onClick=${clickPolygon(() => selectUnit(u.id))} onKeyDown=${onActivateKey(() => selectUnit(u.id))}
              onPointerEnter=${pointHover(u.id)} onPointerLeave=${pointHover('')} />`)}
            ${us.map((u) => { const [tx, ty] = midpoint(polygonPoints(file, u)); return html`<span class=${'building-tag' + (u.status === FREE ? '' : ' building-busy')} style=${`left:${tx}%;top:${ty}%`}>${unitIdLabel(u)}</span>`; })}
          <//>
        </div>
      </div>
    </div>
    <${ZoomButtons} z=${z} onFull=${() => openFullscreen('plan:' + file)} />
    ${fs ? html`<${FullscreenClose} onClose=${closeFullscreen} />` : null}
  </div>`;
};

/* building */
const Crop = ({ file, unit }) => {
  const z = getZoom('crop:' + unit.id);
  const { s, x, y } = z.sig.value;
  const draw = (canvas) => {
    if (!canvas || canvas._draw) return;
    canvas._draw = 1;
    const stage = canvas.closest('.building-stage');
    const image = new Image();
    image.onload = () => {
      if (!stage.isConnected) return;
      const nw = image.naturalWidth, nh = image.naturalHeight;
      const poly = polygonPoints(file, unit).map((p) => ({ x: (p.x / 100) * nw, y: (p.y / 100) * nh }));
      if (poly.length < 3) return;
      const pad = 7; // gap and padding
      const x0 = Math.max(0, Math.min(...poly.map((p) => p.x)) - pad);
      const y0 = Math.max(0, Math.min(...poly.map((p) => p.y)) - pad);
      const x1 = Math.min(nw, Math.max(...poly.map((p) => p.x)) + pad);
      const y1 = Math.min(nh, Math.max(...poly.map((p) => p.y)) + pad);
      const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
      const zoom = stage.closest('.building-apt-zoom');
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
        const gap = 7; // gap and padding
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
      markZoomLayout(zoom);
      sizeFullscreen(zoom);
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
      applyPanRoom(z, stage, z.sig.value.s);
    };
    image.src = imageUrl(file);
  };
  return html`<div class="building-stage building-crop" ref=${(el) => { if (el) applyPanRoom(z, el, s); }} style=${`touch-action:${z.room ? 'none' : 'pan-y'}`} ...${zoomHandlers(z, { dx: planDx, drag: planDrag, canSwipe: () => false, onCommit: () => {}, dbl: true })}>
    <div class="building-zoom-inner" style=${`transform:translate(${x}px,${y}px) scale(${s})`}>
      <canvas class="building-crop-view" ref=${draw} aria-label=${`План на ${unit.identifier}`} />
    </div>
  </div>`;
};

/* building */
const Side = () => {
  if (!floorFile.value) {
    const list = [...floors.value].sort((a, b) => (a.ent || '').localeCompare(b.ent || '', 'bg') || (a.floor ?? 0) - (b.floor ?? 0));
    const many = facades.value.length > 1;
    return html`<div class="building-side">
      ${many ? html`<div class="building-side-head"><h3>Избери етаж и сграда</h3><div class="building-side-nav">
        <button class="button" type="button" aria-label="Предишна фасада" onClick=${() => stepFacade(-1)}>←</button>
        <button class="button" type="button" aria-label="Следваща фасада" onClick=${() => stepFacade(1)}>→</button>
      </div></div>` : html`<h3>Избери етаж</h3>`}
      <div class="building-side-list">${list.map((f) => html`<button class=${'building-unit-row' + (hoveredId.value === f.p.id ? ' is-active' : '')} onClick=${() => openFloor(f.file)} onPointerEnter=${pointHover(f.p.id)} onPointerLeave=${pointHover('')}>
        <span><b>${floorName(f.floor)}</b>${f.ent ? html` <span class="meta">· ${f.ent}</span>` : ''}</span><span class="meta">${f.free} свободни от ${f.units.length}</span></button>`)}</div></div>`;
  }
  const list = [...floors.value].sort((a, b) => (a.ent || '').localeCompare(b.ent || '', 'bg') || (a.floor ?? 0) - (b.floor ?? 0));
  const fl = list.find((f) => f.file === floorFile.value);
  const at = list.indexOf(fl);
  const prev = at > 0 ? list[at - 1] : null;
  const next = at >= 0 && at < list.length - 1 ? list[at + 1] : null;
  const us = (buildingData.value.shapes[floorFile.value]?.polygons || []).filter((u) => u.kind === 'unit');
  return html`<div class="building-side">
    <div class="building-side-head"><h3>${floorName(fl?.floor)}${fl?.ent ? ' · ' + fl.ent : ''}</h3><button class="button button-outline" type="button" onClick=${() => openFloor('')}>← Към фасадата</button></div>
    <div class="building-side-list">${us.map((u) => html`<button class=${'building-unit-row' + (hoveredId.value === u.id || selectedUnitId.value === u.id ? ' is-active' : '')} onClick=${() => selectUnit(u.id)} onPointerEnter=${pointHover(u.id)} onPointerLeave=${pointHover('')}>
      <span><b>${unitIdLabel(u)}</b> <span class="meta"> · ${unitLabel(u)}${u.area ? ' · ' + u.area + ' м²' : ''}</span></span><span class=${'status' + (u.status === FREE ? '' : ' status-sold')}>${statusOf(u)}</span></button>`)}</div>
    <div class="building-floor-nav">
      <button class="button button-outline" type="button" disabled=${!prev} onClick=${() => prev && openFloor(prev.file)}>${prev ? `← ${floorName(prev.floor)}` : '←'}</button>
      <button class="button button-outline" type="button" disabled=${!next} onClick=${() => next && openFloor(next.file)}>${next ? `${floorName(next.floor)} →` : '→'}</button>
    </div>
  </div>`;
};

const FullscreenClose = ({ onClose }) => html`<button class="icon-btn building-fullscreen-close" type="button" aria-label="Затвори" onPointerDown=${(e) => e.stopPropagation()} onClick=${onClose}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg></button>`;
addEventListener('resize', () => document.querySelectorAll('.building-viewer > .building-zoom').forEach((el) => { markZoomLayout(el); sizeFullscreen(el); }));
const ApartmentMain = () => {
  const e = allUnits.value[selectedUnitId.value];
  if (!e) return null;
  const key = 'crop:' + e.u.id;
  const fs = fullscreenView.value === key;
  return html`<div class=${'building-zoom building-apt-zoom' + (fs ? ' building-fullscreen' : '')} ref=${(el) => { if (!el) return; markZoomLayout(el); sizeFullscreen(el); }}>
    <${Crop} key=${e.u.id} file=${e.file} unit=${e.u} />
    <${ZoomButtons} z=${getZoom(key)} onFull=${() => openFullscreen(key)} />
    ${fs ? html`<${FullscreenClose} onClose=${closeFullscreen} />` : null}
  </div>`;
};

const ApartmentSide = () => {
  const e = allUnits.value[selectedUnitId.value];
  if (!e) return html`<div class="building-side"><p class="meta">Няма такъв обект.</p></div>`;
  const u = e.u;
  const list = floorsOnFacade(facades.value[facadeIndexFor(e.file)] || '');
  const fl = list.find((f) => f.file === e.file);
  const us = (buildingData.value.shapes[e.file]?.polygons || []).filter((x) => x.kind === 'unit');
  const key = `${slug}#${u.identifier}`;
  const on = favorites.value.includes(key);
  const level = u.floor ?? fl?.floor;
  const total = list.filter((f) => (f.floor ?? 0) >= 1 && (!fl?.ent || f.ent === fl.ent)).length;
  const levelText = level == null ? '–' : (total ? `${level} / ${total}` : String(level));
  const rows = [['Тип', TYPES[u.type] || unitLabel(u)], ['Стаи', u.rooms ?? '–'], ['Площ', u.area ? `${u.area} м²` : '–'], ['Етаж', levelText]];
  return html`<div class="building-side building-apt-side">
    <div class="building-side-head">
      <div class="building-apt-id"><h3><span class=${u.status === FREE ? 'building-available' : 'building-sold'}>${unitIdLabel(u)}${fl?.ent ? ` · ${fl.ent}` : ''}</span></h3><button class=${'heart-btn' + (u.status === FREE ? ' building-available' : ' building-sold')} type="button" aria-label=${on ? 'В любими' : 'Добави в любими'} aria-pressed=${on} onClick=${() => toggleFavorite(key, { b: buildingData.value.title, type: u.type, rooms: u.rooms, floor: u.floor, area: u.area })}>${on ? '♥' : '♡'}</button></div>
      <button class="button button-outline" type="button" onClick=${() => openFloor(e.file)}>← ${floorName(fl?.floor ?? u.floor)}</button>
    </div>
    <span class=${'status' + (u.status === FREE ? '' : ' status-sold')}>${statusOf(u)}</span>
    <div class="building-facts">${rows.map(([k, v]) => html`<div key=${k}><small>${k}</small><b>${v}</b></div>`)}</div>
    ${us.length > 1 && html`<div class="building-siblings">${us.filter((x) => x.id !== u.id).map((x) => html`<button class="button button-outline" type="button" key=${x.id} onClick=${() => selectUnit(x.id)}>${unitIdLabel(x)} →</button>`)}</div>`}
  </div>`;
};

/* building */
const Gallery = () => {
  const g = buildingShots();
  if (!g.length) return null;
  const i = galleryIndex.value;
  const z = getZoom('gallery');
  const { s, x, y } = z.sig.value;
  if (i < 0) return null;
  return html`<div class="building-lightbox" role="dialog" aria-modal="true" aria-label="Галерия">
      <div class="building-view-bar">
        <div><b>Снимки</b><div class="meta">${i + 1} / ${g.length}</div></div>
        <div class="building-view-nav">
          ${g.length > 1 && html`<button class="icon-btn" type="button" aria-label="Предишна" disabled=${i === 0} onClick=${(e) => { e.stopPropagation(); galleryStep(-1); }}>←</button>
          <button class="icon-btn" type="button" aria-label="Следваща" disabled=${i === g.length - 1} onClick=${(e) => { e.stopPropagation(); galleryStep(1); }}>→</button>`}
          <button class="icon-btn" type="button" aria-label="Затвори" onClick=${(e) => { e.stopPropagation(); closeGallery(); }}>✕</button>
        </div>
      </div>
      <div class="building-lightbox-stage" ...${zoomHandlers(z, { dx: galleryDx, drag: galleryDrag, canSwipe: () => g.length > 1, onCommit: galleryStep, dbl: true, resist: (d) => (i === 0 && d > 0) || (i === g.length - 1 && d < 0) ? .35 : 1 })} onClick=${(e) => { if (z.block || e.target.closest('img, button')) return; closeGallery(); }}>
        <div class="building-lightbox-track" style=${trackStyle(i, galleryDx.value, galleryDrag.value)}>
          ${g.map((p, k) => html`<div class="building-lightbox-slide" key=${p.file}>
            <div class=${'building-lightbox-image' + (k === i ? ' is-active' : '')} style=${k === i ? `transform:translate(${x}px,${y}px) scale(${s})` : ''}>
              <img src=${imageUrl(p.file)} alt="" draggable=${false} />
            </div>
          </div>`)}
        </div>
        <${ZoomButtons} z=${z} />
      </div>
    </div>`;
};

/* building */
const Contacts = () => {
  const d = buildingData.value;
  const items = [['Строител', d.builder], ['Адрес на сградата', [d.city, d.address].filter(Boolean).join(', ')], ['Офис на строителя', d.office], ['Телефон', d.phone && html`<a href=${'tel:' + d.phone.replace(/\s/g, '')}>${d.phone}</a>`], ['Имейл', d.email && html`<a href=${'mailto:' + d.email}>${d.email}</a>`]];
  return html`<section class="dark" id="contacts"><h2>Свържи се със строителя</h2>
    <dl class="building-contacts">${items.map(([k, v]) => v == null || v === '' ? null : html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></section>`;
};

/* building */
const BuildingPage = () => {
  if (loadError.value) return html`<section class="building-hero"><div><${Label} t="404" /><h2>Не открихме такава сграда.</h2>
    <p class="lead">Адресът <b class="building-mono">novasgrada.bg/${loadError.value}</b> не води към сграда. Провери написаното на банера.</p>
    <div class="building-cta"><a class="button" href="/#start">Опитай отново →</a></div></div></section>`;
  if (!buildingData.value) return html`<section><p class="meta">Зареждане…</p></section>`;
  const plan = planViewOpen.value;
  if (!plan) return html`
    <${Home} />
    <${Gallery} />
    <${Contacts} />`;
  return html`
    <section id="explorer" class="building-explorer">
      <div class="building-viewer">
        ${selectedUnitId.value ? html`<${ApartmentMain} />` : !floorFile.value ? html`<${Facade} />` : html`<${Plan} />`}
        ${selectedUnitId.value ? html`<${ApartmentSide} />` : html`<${Side} />`}
      </div>
    </section>
    <${Gallery} />`;
};

export const renderBuilding = (root) => {
  addEventListener('hashchange', onRoute);
  addEventListener('popstate', onRoute);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (menuOpen.value || panel.value)) return;
    if (e.key === 'Escape' && fullscreenView.value) return closeFullscreen();
    if (selectedUnitId.value && galleryIndex.value < 0 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      if (e.key === 'ArrowRight') stepUnit(1);
      if (e.key === 'ArrowLeft') stepUnit(-1);
      return;
    }
    if (galleryIndex.value < 0) return;
    if (e.key === 'Escape') closeGallery();
    if (e.key === 'ArrowRight') galleryStep(1);
    if (e.key === 'ArrowLeft') galleryStep(-1);
  });
  if (slug) fetch(`/${BUILDINGS_PATH}/${slug}/data.json`)
    .then((r) => { if (!r.ok) throw 0; return r.json(); })
    .then((d) => {
      buildingData.value = d;
      const remembered = readStorage('addr') || '';
      const same = buildings.value.find((b) => b.slug === remembered || b.title === remembered);
      if (same?.slug !== slug) writeStorage('addr', slug);
      document.title = `${d.title} – novasgrada.bg`;
      applyRoute();
    })
    .catch(() => { loadError.value = slug; });
  mount(root, BuildingPage);
}

const buildingValue = (value) => String(value || '').trim();
const buildingShots = () => {
  const seen = new Set();
  const out = [];
  for (const item of buildingData.value?.components || []) {
    for (const file of [item?.image1, item?.image2]) {
      if (!file || seen.has(file)) continue;
      seen.add(file);
      out.push({ file });
    }
  }
  return out;
};
const buildingOpen = (file) => {
  const ix = buildingShots().findIndex((shot) => shot.file === file);
  if (ix < 0) return;
  resetZoom('gallery');
  galleryIndex.value = ix;
};
const buildingGallery = () => {
  if (!buildingShots().length) return;
  resetZoom('gallery');
  galleryIndex.value = 0;
};
const buildingFilled = (item) => {
  if (!item || !buildingValue(item.arrangement)) return false;
  return ['eyebrow', 'headline', 'paragraph', 'quote', 'label1', 'url1', 'label2', 'url2', 'image1', 'caption1', 'image2', 'caption2']
    .some((key) => buildingValue(item[key]));
};
const buildingHref = (url) => {
  const raw = buildingValue(url);
  if (!raw) return '';
  if (raw === '#facade' || raw === '#facade-0') return '#facade-0';
  return raw;
};
const BuildingButton = ({ label, url, alt }) => {
  const text = buildingValue(label);
  const href = buildingHref(url);
  if (!text) return null;
  const cls = 'building-btn' + (alt ? ' building-btn-outline' : '');
  if (!href) return html`<span class=${cls}>${text}</span>`;
  if (href === '#facade-0') return html`<a class=${cls} href="#facade-0" onClick=${(e) => { e.preventDefault(); showPlan(); }}>${text}</a>`;
  if (href === '#gallery') return html`<a class=${cls} href="#gallery" onClick=${(e) => { e.preventDefault(); buildingGallery(); }}>${text}</a>`;
  return html`<a class=${cls} href=${href}>${text}</a>`;
};
const Shot = ({ file, caption, kind }) => {
  if (!file) return null;
  return html`<button type="button" class=${'building-shot' + (kind ? ' building-shot-' + kind : '')} onClick=${() => buildingOpen(file)} aria-label=${caption || file}>
    <img src=${imageUrl(file)} alt=${caption || ''} />
    ${buildingValue(caption) ? html`<span class="building-caption">${caption}</span>` : null}
  </button>`;
};
const HeroGlass = ({ item }) => html`<section class="building-block building-hero-glass">
  ${item.image1 ? html`<button type="button" class="building-hero-glass-shot" onClick=${() => buildingOpen(item.image1)} aria-label=${item.headline || item.image1}>
    <img src=${imageUrl(item.image1)} alt="" />
  </button>` : null}
  <div class="building-hero-glass-card">
    ${buildingValue(item.eyebrow) ? html`<p class="building-kicker">${item.eyebrow}</p>` : null}
    ${buildingValue(item.headline) ? html`<h2 class="building-title">${item.headline}</h2>` : null}
    ${buildingValue(item.paragraph) ? html`<p class="building-copy">${item.paragraph}</p>` : null}
    <div class="building-actions">
      <${BuildingButton} label=${item.label1} url=${item.url1} />
      <${BuildingButton} label=${item.label2} url=${item.url2} alt=${true} />
    </div>
  </div>
</section>`;
const HeroBrut = ({ item }) => html`<section class="building-block building-hero-brut">
  <div class="building-hero-brut-head">
    ${buildingValue(item.eyebrow) ? html`<p class="building-kicker">${item.eyebrow}</p>` : null}
    ${buildingValue(item.headline) ? html`<h2 class="building-display">${item.headline}</h2>` : null}
  </div>
  <div class="building-hero-brut-grid">
    <div class="building-card">
      ${buildingValue(item.quote) ? html`<p class="building-quote">${item.quote}</p>` : null}
      ${buildingValue(item.paragraph) ? html`<p class="building-copy">${item.paragraph}</p>` : null}
      <div class="building-actions">
        <${BuildingButton} label=${item.label1} url=${item.url1} />
        <${BuildingButton} label=${item.label2} url=${item.url2} alt=${true} />
      </div>
    </div>
    <${Shot} file=${item.image1} kind="wide" />
  </div>
</section>`;
const SplitGlass = ({ item }) => html`<section class="building-block building-split-glass">
  <div class="building-card">
    ${buildingValue(item.eyebrow) ? html`<p class="building-kicker">${item.eyebrow}</p>` : null}
    ${buildingValue(item.headline) ? html`<h2 class="building-title">${item.headline}</h2>` : null}
    ${buildingValue(item.paragraph) ? html`<p class="building-copy">${item.paragraph}</p>` : null}
  </div>
  <div class="building-pair">
    <${Shot} file=${item.image1} caption=${item.caption1} />
    <${Shot} file=${item.image2} caption=${item.caption2} />
  </div>
</section>`;
const SplitGlassReversed = ({ item }) => html`<section class="building-block building-split-glass-reversed">
  <div class="building-overlap">
    <${Shot} file=${item.image1} caption=${item.caption1} kind="wide" />
    <${Shot} file=${item.image2} caption=${item.caption2} kind="small" />
  </div>
  <div class="building-card">
    ${buildingValue(item.eyebrow) ? html`<p class="building-kicker">${item.eyebrow}</p>` : null}
    ${buildingValue(item.headline) ? html`<h2 class="building-title">${item.headline}</h2>` : null}
    ${buildingValue(item.paragraph) ? html`<p class="building-copy">${item.paragraph}</p>` : null}
    <div class="building-actions">
      <${BuildingButton} label=${item.label1} url=${item.url1} />
      <${BuildingButton} label=${item.label2} url=${item.url2} alt=${true} />
    </div>
  </div>
</section>`;
const SplitBrut = ({ item }) => html`<section class="building-block building-split-brut">
  <${Shot} file=${item.image1} caption=${item.caption1} kind="tall" />
  <div class="building-story">
    ${buildingValue(item.eyebrow) ? html`<p class="building-number">${item.eyebrow}</p>` : null}
    ${buildingValue(item.headline) ? html`<h2 class="building-display">${item.headline}</h2>` : null}
    ${buildingValue(item.paragraph) ? html`<p class="building-copy">${item.paragraph}</p>` : null}
  </div>
</section>`;
const SplitBrutReversed = ({ item }) => html`<section class="building-block building-split-brut-reversed">
  <div class="building-story">
    ${buildingValue(item.eyebrow) ? html`<p class="building-number">${item.eyebrow}</p>` : null}
    ${buildingValue(item.headline) ? html`<h2 class="building-display">${item.headline}</h2>` : null}
    ${buildingValue(item.paragraph) ? html`<p class="building-copy">${item.paragraph}</p>` : null}
    ${buildingValue(item.quote) ? html`<p class="building-quote">${item.quote}</p>` : null}
  </div>
  <div class="building-pair building-pair-tall">
    <${Shot} file=${item.image1} caption=${item.caption1} kind="tall" />
    <${Shot} file=${item.image2} caption=${item.caption2} kind="tall" />
  </div>
</section>`;
const SplitBrutQuote = ({ item }) => html`<section class="building-block building-split-brut-quote">
  <${Shot} file=${item.image1} caption=${item.caption1} />
  ${buildingValue(item.quote) ? html`<p class="building-quote building-quote-large">${item.quote}</p>` : null}
</section>`;
const Row = ({ item }) => html`<section class=${'building-block building-row' + (buildingValue(item.paragraph) ? '' : ' building-row-plain')}>
  <div>
    ${buildingValue(item.headline) ? html`<h2 class=${buildingValue(item.paragraph) ? 'building-title' : 'building-display'}>${item.headline}</h2>` : null}
    ${buildingValue(item.paragraph) ? html`<p class="building-copy">${item.paragraph}</p>` : null}
  </div>
  <${BuildingButton} label=${item.label1} url=${item.url1} />
</section>`;
const buildingChip = (value, label) => {
  if (!buildingValue(value) && !buildingValue(label)) return null;
  return html`<div class="building-chip">
    ${buildingValue(value) ? html`<b class="building-chip-value">${value}</b>` : null}
    ${buildingValue(label) ? html`<span class="building-chip-label">${label}</span>` : null}
  </div>`;
};
const MosaicGlass = ({ item }) => html`<section class="building-block building-mosaic-glass">
  <${Shot} file=${item.image1} caption=${item.caption1} kind="large" />
  ${buildingChip(item.eyebrow, item.headline)}
  ${buildingChip(item.paragraph, item.quote)}
  <${Shot} file=${item.image2} caption=${item.caption2} kind="wide" />
  ${buildingChip(item.label1, item.url1)}
  ${buildingChip(item.label2, item.url2)}
</section>`;
const MosaicBrut = ({ item }) => {
  const rows = [item.headline, item.paragraph, item.quote, item.label1, item.url1, item.label2, item.url2].map(buildingValue).filter(Boolean);
  return html`<section class="building-block building-mosaic-brut">
    <${Shot} file=${item.image1} caption=${item.caption1} kind="wide" />
    <div class="building-spec">
      ${buildingValue(item.eyebrow) ? html`<p class="building-kicker">${item.eyebrow}</p>` : null}
      ${rows.map((row) => html`<p class="building-spec-row" key=${row}>${row}</p>`)}
    </div>
  </section>`;
};
const buildingViews = {
  'hero-glass': HeroGlass,
  'hero-brut': HeroBrut,
  'split-glass': SplitGlass,
  'split-brut': SplitBrut,
  'split-glass-reversed': SplitGlassReversed,
  'split-brut-reversed': SplitBrutReversed,
  'split-brut-quote': SplitBrutQuote,
  row: Row,
  'mosaic-glass': MosaicGlass,
  'mosaic-brut': MosaicBrut,
};
const Home = () => html`${(buildingData.value?.components || []).map((item) => {
  if (!buildingFilled(item)) return null;
  const View = buildingViews[item.arrangement];
  return View ? html`<${View} key=${item.id} item=${item} />` : null;
})}`;
