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
  const data = buildingData.value; if (!data) return [];
  const files = data.photos.filter((photo) => photo.group === 'facade').map((photo) => photo.file);
  return files.length ? files : Object.keys(data.shapes).filter((file) => data.shapes[file].polygons.some((polygon) => polygon.kind === 'floor'));
});
const facade = computed(() => facades.value[Math.min(facadeIndex.value, facades.value.length - 1)] || '');
const floorsOnFacade = (file) => {
  const data = buildingData.value; if (!data || !file) return [];
  return (data.shapes[file]?.polygons || []).filter((polygon) => polygon.kind === 'floor').map((polygon) => {
    const photo = data.photos.find((item) => item.file === polygon.floorImage) || {};
    const units = (data.shapes[polygon.floorImage]?.polygons || []).filter((unit) => unit.kind === 'unit');
    return { polygon, file: polygon.floorImage, floor: photo.floor, entrance: photo.building, units, free: units.filter((unit) => unit.status === FREE).length };
  });
};
const floors = computed(() => floorsOnFacade(facade.value));
const allUnits = computed(() => {
  const byId = {};
  for (const [file, shape] of Object.entries(buildingData.value?.shapes || {})) for (const polygon of shape.polygons) if (polygon.kind === 'unit') byId[polygon.id] = { unit: polygon, file };
  return byId;
});
const imageRatios = signal({});
const imageUrl = (file) => `/${BUILDINGS_PATH}/${slug}/${file}`;
const polygonPoints = (file, polygon) => { const pointsById = new Map(buildingData.value.shapes[file].points.map((point) => [point.id, point])); return polygon.pointIds.map((id) => pointsById.get(id)).filter(Boolean); };
const pointsAttr = (points) => points.map((point) => `${point.x},${point.y}`).join(' ');
const midpoint = (points) => [points.reduce((sum, point) => sum + point.x, 0) / points.length, points.reduce((sum, point) => sum + point.y, 0) / points.length];
const floorName = (floor) => (floor == null ? 'Етаж' : `Етаж ${floor}`);
const statusOf = (unit) => (unit.status === FREE ? 'Свободен' : 'Продаден');
const stepFacade = (direction) => {
  const count = facades.value.length;
  if (count < 2) return;
  resetZoom('facade');
  hoveredId.value = '';
  facadeDx.value = 0;
  facadeIndex.value = (facadeIndex.value + direction + count) % count;
  const next = 'facade-' + facadeIndex.value;
  history.replaceState(null, '', location.pathname + location.search + '#' + next);
  routeHash.value = next;
};
const normalizeHash = (value) => { try { return decodeURIComponent(value || '').trim().toLocaleLowerCase('bg'); } catch { return ''; } };
const unitByHash = (raw) => {
  const units = allUnits.value;
  if (units[raw]) return units[raw];
  const normalized = normalizeHash(raw);
  return normalized ? Object.values(units).find((entry) => normalizeHash(entry.unit.identifier) === normalized) || null : null;
};
const parseRoute = (raw) => {
  const hash = String(raw || '');
  if (!hash || hash === 'home') return { view: 'home' };
  if (hash === 'facade' || hash.startsWith('facade-')) {
    const index = Number(hash.slice(7));
    return { view: 'facade', index: Number.isFinite(index) ? index : 0 };
  }
  if (hash.startsWith('floor-')) {
    let file = hash.slice(6);
    try { file = decodeURIComponent(file); } catch {}
    return { view: 'floor', file };
  }
  let id = hash;
  try { id = decodeURIComponent(hash); } catch {}
  return { view: 'apt', id };
};
const facadeIndexFor = (file) => {
  const index = facades.value.findIndex((facadeFile) => (buildingData.value?.shapes[facadeFile]?.polygons || []).some((polygon) => polygon.kind === 'floor' && polygon.floorImage === file));
  return index < 0 ? facadeIndex.value : index;
};
const syncHash = (hash, replace) => {
  const next = hash || 'home';
  const current = location.hash.replace(/^#/, '') || 'home';
  if (current !== next) {
    const url = location.pathname + location.search + '#' + next;
    (replace ? history.replaceState : history.pushState).call(history, null, '', url);
  }
  routeHash.value = next;
};
const scrollToTop = () => requestAnimationFrame(() => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
const applyRoute = () => {
  if (!buildingData.value) return;
  if (fullscreenView.value) closeFullscreen();
  const route = parseRoute(routeHash.value);
  hoveredId.value = '';
  if (route.view === 'home') { floorFile.value = ''; selectedUnitId.value = ''; return; }
  if (route.view === 'facade') {
    const count = facades.value.length;
    facadeIndex.value = count ? Math.min(Math.max(0, route.index || 0), count - 1) : 0;
    resetZoom('facade');
    floorFile.value = ''; selectedUnitId.value = '';
    return;
  }
  if (route.view === 'floor') {
    resetZoom('plan:' + route.file);
    facadeIndex.value = facadeIndexFor(route.file);
    floorFile.value = route.file; selectedUnitId.value = '';
    scrollToTop();
    return;
  }
  const entry = unitByHash(route.id);
  if (!entry) { floorFile.value = ''; selectedUnitId.value = ''; return; }
  resetZoom('crop:' + entry.unit.id);
  facadeIndex.value = facadeIndexFor(entry.file);
  floorFile.value = entry.file; selectedUnitId.value = entry.unit.id;
  scrollToTop();
};
const planViewOpen = computed(() => {
  const route = parseRoute(routeHash.value);
  if (route.view === 'facade' || route.view === 'floor') return true;
  return route.view === 'apt' && !!unitByHash(route.id);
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
  const entry = allUnits.value[id];
  if (!entry) return;
  resetZoom('crop:' + id);
  facadeIndex.value = facadeIndexFor(entry.file);
  floorFile.value = entry.file; selectedUnitId.value = id;
  syncHash(encodeURIComponent(entry.unit.identifier || entry.unit.id));
  scrollToTop();
};
const stepUnit = (direction) => {
  const entry = allUnits.value[selectedUnitId.value];
  if (!entry) return;
  const units = (buildingData.value?.shapes[entry.file]?.polygons || []).filter((unit) => unit.kind === 'unit');
  const index = units.findIndex((unit) => unit.id === entry.unit.id);
  if (index < 0 || units.length < 2) return;
  selectUnit(units[(index + direction + units.length) % units.length].id);
};
const onRoute = () => { routeHash.value = location.hash.replace(/^#/, ''); applyRoute(); };
const onActivateKey = (action) => (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); action(); } };
const clickPolygon = (action) => (event) => { hoveredId.value = ''; action(); event.currentTarget.blur(); };
const pointHover = (id) => (event) => { if (event.pointerType === 'touch') return; hoveredId.value = id; };

const slideEase = 'transform .55s cubic-bezier(.22,.8,.3,1)';
const clampNumber = (value, min, max) => Math.min(max, Math.max(min, value));
const zooms = {};
const getZoom = (key) => zooms[key] ||= { transform: signal({ scale: 1, panX: 0, panY: 0 }), pointers: new Map(), pinchStartDistance: 1, pinchStartScale: 1, movedDistance: 0, didPinch: false, blockClick: false };
const resetZoom = (key) => { const zoom = zooms[key]; if (zoom) zoom.transform.value = { scale: 1, panX: 0, panY: 0 }; };
const pinchDistance = (pointers) => { const [first, second] = [...pointers.values()]; return Math.hypot(first.x - second.x, first.y - second.y) || 1; };
const zoomElement = (frame) => frame.querySelector('.building-stage.building-stage-on, .building-lightbox-image.is-active, .building-crop-view');
const zoomBox = (frame) => {
  const content = zoomElement(frame);
  const frameWidth = frame.clientWidth || 1, frameHeight = frame.clientHeight || 1;
  const contentWidth = content?.offsetWidth || frameWidth, contentHeight = content?.offsetHeight || frameHeight;
  return { frameWidth, frameHeight, contentWidth, contentHeight, minScale: clampNumber(Math.min(1, frameWidth / contentWidth, frameHeight / contentHeight), 0.2, 1) };
};
const canPan = (frame, scale) => {
  if (!frame) return false;
  const metrics = zoomBox(frame);
  return metrics.contentWidth * scale > metrics.frameWidth + 1 || metrics.contentHeight * scale > metrics.frameHeight + 1;
};
const applyPanRoom = (zoom, frame, scale) => {
  const panEnabled = canPan(frame, scale);
  zoom.panEnabled = panEnabled;
  if (frame) { frame.style.touchAction = panEnabled ? 'none' : 'pan-y'; blockPinch(frame); }
  return panEnabled;
};
const setZoom = (zoom, scale, panX, panY, frame) => {
  const metrics = zoomBox(frame);
  scale = clampNumber(scale, metrics.minScale, 5);
  const fitted = scale <= metrics.minScale + 0.001;
  const maxPanX = Math.max(0, (metrics.contentWidth * scale - metrics.frameWidth) / 2), maxPanY = Math.max(0, (metrics.contentHeight * scale - metrics.frameHeight) / 2);
  applyPanRoom(zoom, frame, scale);
  zoom.transform.value = { scale, panX: fitted ? 0 : clampNumber(panX, -maxPanX, maxPanX), panY: fitted ? 0 : clampNumber(panY, -maxPanY, maxPanY) };
};
const trackStyle = (index, swipeDx, dragging) => `transform:translateX(calc(${-index * 100}% + ${swipeDx}px));transition:${dragging || !motionAllowed() ? 'none' : slideEase}`;
const ZoomButtons = ({ zoom, onFullscreen }) => {
  const zoomBy = (factor) => (event) => {
    event.stopPropagation();
    const frame = event.currentTarget.closest('.building-zoom, .building-lightbox-stage');
    const current = zoom.transform.value;
    setZoom(zoom, factor ? current.scale * factor : 1, factor ? current.panX : 0, factor ? current.panY : 0, frame);
  };
  return html`<div class="building-zoom-controls" onPointerDown=${(event) => event.stopPropagation()} onClick=${(event) => event.stopPropagation()}>
    <button class="icon-btn" type="button" aria-label="Намали" onClick=${zoomBy(.7)}>−</button>
    <button class="icon-btn" type="button" aria-label="Увеличи" onClick=${zoomBy(1.4)}>+</button>
    <button class="icon-btn" type="button" aria-label="Нулирай" onClick=${zoomBy(0)}>⟲</button>
    ${onFullscreen ? html`<button class="icon-btn building-fullscreen-toggle" type="button" aria-label="Цял екран" onClick=${onFullscreen}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg></button>` : null}
  </div>`;
};
const blockPinch = (element) => {
  if (!element || element._pinchBlocked) return;
  element._pinchBlocked = 1;
  element.addEventListener('touchmove', (event) => { if (element.style.touchAction === 'none') event.preventDefault(); }, { passive: false });
  element.addEventListener('gesturestart', (event) => event.preventDefault());
  element.addEventListener('gesturechange', (event) => event.preventDefault());
};
addEventListener('wheel', (event) => { if (event.ctrlKey || event.metaKey) event.preventDefault(); }, { passive: false });
for (const type of ['gesturestart', 'gesturechange']) addEventListener(type, (event) => event.preventDefault(), { passive: false });
const zoomHandlers = (zoom, { swipeDx, dragging, canSwipe, onCommit, doubleClick, stopPropagation, resistSwipe }) => ({
  onPointerDown: (event) => {
    if (stopPropagation) event.stopPropagation();
    if (event.button > 0 || event.target.closest('button, a')) return;
    zoom.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (zoom.pointers.size === 1) { zoom.didPinch = false; zoom.movedDistance = 0; applyPanRoom(zoom, event.currentTarget, zoom.transform.value.scale); }
    else { zoom.pinchStartDistance = pinchDistance(zoom.pointers); zoom.pinchStartScale = zoom.transform.value.scale; swipeDx.value = 0; event.currentTarget.style.touchAction = 'none'; if (!dragging.value) dragging.value = true; }
  },
  onPointerMove: (event) => {
    if (stopPropagation) event.stopPropagation();
    const lastPoint = zoom.pointers.get(event.pointerId); if (!lastPoint) return;
    const deltaX = event.clientX - lastPoint.x, deltaY = event.clientY - lastPoint.y, current = zoom.transform.value;
    zoom.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    zoom.movedDistance += Math.abs(deltaX) + Math.abs(deltaY);
    const frame = event.currentTarget;
    if (zoom.pointers.size === 2) { zoom.didPinch = true; swipeDx.value = 0; setZoom(zoom, zoom.pinchStartScale * pinchDistance(zoom.pointers) / zoom.pinchStartDistance, current.panX, current.panY, frame); return; }
    if (canPan(frame, current.scale)) { setZoom(zoom, current.scale, current.panX + deltaX, current.panY + deltaY, frame); return; }
    if (zoom.didPinch) return;
    if (canSwipe() && zoom.movedDistance > 8) {
      if (!dragging.value) dragging.value = true;
      swipeDx.value += deltaX * (resistSwipe ? resistSwipe(deltaX) : 1);
    }
  },
  onPointerUp: (event) => {
    if (stopPropagation) event.stopPropagation();
    zoom.pointers.delete(event.pointerId);
    if (zoom.pointers.size) return;
    if (dragging.value) dragging.value = false;
    applyPanRoom(zoom, event.currentTarget, zoom.transform.value.scale);
    const swipeDistance = swipeDx.value;
    swipeDx.value = 0;
    if (!zoom.didPinch && zoom.transform.value.scale === 1 && canSwipe() && Math.abs(swipeDistance) > event.currentTarget.clientWidth * .15) onCommit(swipeDistance < 0 ? 1 : -1);
  },
  onPointerCancel: (event) => { if (stopPropagation) event.stopPropagation(); zoom.pointers.delete(event.pointerId); if (!zoom.pointers.size) { dragging.value = false; swipeDx.value = 0; } },
  onClickCapture: (event) => { if (event.target.closest('button, a, .building-zoom-controls')) return; zoom.blockClick = zoom.movedDistance > 8; if (zoom.blockClick) { event.stopPropagation(); event.preventDefault(); } zoom.movedDistance = 0; },
  onWheel: (event) => { if (!(event.ctrlKey || event.metaKey)) return; event.preventDefault(); const current = zoom.transform.value; setZoom(zoom, current.scale * (event.deltaY < 0 ? 1.12 : .89), current.panX, current.panY, event.currentTarget); },
  ...(doubleClick ? { onDblClick: (event) => { const current = zoom.transform.value; const { minScale } = zoomBox(event.currentTarget); setZoom(zoom, current.scale > minScale + 0.02 ? minScale : 2.5, 0, 0, event.currentTarget); } } : {}),
});
const fullscreenView = signal('');
const markZoomLayout = (element) => {
  if (!element || element.classList.contains('building-fullscreen')) return;
  const mobile = matchMedia('(max-width: 759px)').matches;
  const image = element.querySelector('.building-facade-slide.is-active img');
  const cropSize = element.querySelector('.building-crop-view')?._cropSize;
  const aspectRatio = image?.naturalWidth ? image.naturalWidth / image.naturalHeight : 0;
  const frameWidth = element.clientWidth > 80 ? element.clientWidth : innerWidth;
  const frameHeight = element.clientHeight > 80 ? element.clientHeight : innerHeight * 0.62;
  element.classList.toggle('building-zoom-cover', !!(mobile && aspectRatio && aspectRatio > frameWidth / frameHeight));
  element.classList.toggle('building-zoom-tall', !!(mobile && (cropSize ? cropSize.height > cropSize.width : aspectRatio && aspectRatio < 1)));
};
const sizeFullscreen = (element) => {
  const canvas = element?.querySelector('.building-crop-view');
  if (!canvas?._cropSize) return;
  if (!element.classList.contains('building-fullscreen')) {
    canvas.style.width = `${canvas._cropSize.width}px`;
    canvas.style.height = `${canvas._cropSize.height}px`;
    return;
  }
  const ratio = canvas._cropSize.width / canvas._cropSize.height;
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
const rememberImageRatio = (file, image) => {
  const ratio = image.naturalWidth / image.naturalHeight;
  if (!image.naturalWidth || imageRatios.value[file] === ratio) return;
  imageRatios.value = { ...imageRatios.value, [file]: ratio };
};
const galleryCount = () => buildingShots().length;
const closeGallery = () => { galleryIndex.value = -1; galleryDx.value = 0; galleryDrag.value = false; resetZoom('gallery'); };
const galleryStep = (direction) => {
  const count = galleryCount();
  const next = galleryIndex.value + direction;
  if (count < 1 || galleryIndex.value < 0 || next < 0 || next >= count) return;
  resetZoom('gallery');
  galleryDx.value = 0;
  galleryIndex.value = next;
};

/* building */
const Stage = ({ file, on, children }) => html`
  <div class=${'building-stage' + (on ? ' building-stage-on' : '')}>
    <img src=${imageUrl(file)} alt="" draggable=${false} style=${imageRatios.value[file] ? `aspect-ratio:${imageRatios.value[file]}` : ''} onLoad=${(event) => { rememberImageRatio(file, event.target); markZoomLayout(event.target.closest('.building-zoom')); }} onError=${(event) => event.target.parentNode.classList.add('building-nofile')} />
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">${children[0]}</svg>${children[1]}
  </div>`;

const Facade = () => {
  const facadeFiles = facades.value;
  const activeIndex = Math.min(facadeIndex.value, Math.max(0, facadeFiles.length - 1));
  const zoom = getZoom('facade');
  const { scale, panX, panY } = zoom.transform.value;
  const aspectRatio = imageRatios.value[facadeFiles[activeIndex]] || 1.6;
  const fullscreen = fullscreenView.value === 'facade';
  return html`<div class=${'building-zoom' + (fullscreen ? ' building-fullscreen' : '')} ref=${(element) => { if (!element) return; applyPanRoom(zoom, element, scale); markZoomLayout(element); }} style=${`--ar:${aspectRatio};touch-action:${zoom.panEnabled ? 'none' : 'pan-y'}`} ...${zoomHandlers(zoom, { swipeDx: facadeDx, dragging: facadeDrag, canSwipe: () => false, onCommit: () => {} })}>
    <div class="building-facade-track" style=${trackStyle(activeIndex, facadeDx.value, facadeDrag.value)}>
      ${facadeFiles.map((facadeFile, slideIndex) => {
        const floorList = floorsOnFacade(facadeFile);
        return html`<div class=${'building-facade-slide' + (slideIndex === activeIndex ? ' is-active' : '')} key=${facadeFile}>
          <div class="building-zoom-inner" style=${slideIndex === activeIndex ? `transform:translate(${panX}px,${panY}px) scale(${scale})` : ''}>
            <${Stage} file=${facadeFile} on=${slideIndex === activeIndex}>
              ${floorList.map((floor) => html`<polygon class=${'building-polygon' + (hoveredId.value === floor.polygon.id ? ' is-active' : '')} points=${pointsAttr(polygonPoints(facadeFile, floor.polygon))} tabindex="0" role="button"
                aria-label=${`${floorName(floor.floor)}${floor.entrance ? ', ' + floor.entrance : ''}, свободни: ${floor.free}`} onClick=${clickPolygon(() => openFloor(floor.file))} onKeyDown=${onActivateKey(() => openFloor(floor.file))}
                onPointerEnter=${pointHover(floor.polygon.id)} onPointerLeave=${pointHover('')} />`)}
              ${floorList.map((floor) => { if (hoveredId.value !== floor.polygon.id) return null; const [labelX, labelY] = midpoint(polygonPoints(facadeFile, floor.polygon)); return html`<span class="building-tag" style=${`left:${labelX}%;top:${labelY}%`}>${floorName(floor.floor)}${floor.entrance ? ' · ' + floor.entrance : ''}</span>`; })}
            <//>
          </div>
        </div>`;
      })}
    </div>
    <${ZoomButtons} zoom=${zoom} onFullscreen=${() => openFullscreen('facade')} />
    ${fullscreen ? html`<${FullscreenClose} onClose=${closeFullscreen} />` : null}
  </div>`;
};

const Plan = () => {
  const file = floorFile.value;
  const units = (buildingData.value.shapes[file]?.polygons || []).filter((unit) => unit.kind === 'unit');
  const zoom = getZoom('plan:' + file);
  const { scale, panX, panY } = zoom.transform.value;
  const aspectRatio = imageRatios.value[file] || 1376 / 768;
  const fullscreen = fullscreenView.value === 'plan:' + file;
  return html`<div class=${'building-zoom' + (fullscreen ? ' building-fullscreen' : '')} ref=${(element) => { if (!element) return; applyPanRoom(zoom, element, scale); markZoomLayout(element); }} style=${`--ar:${aspectRatio};touch-action:${zoom.panEnabled ? 'none' : 'pan-y'}`} ...${zoomHandlers(zoom, { swipeDx: planDx, dragging: planDrag, canSwipe: () => false, onCommit: () => {} })}>
    <div class="building-facade-track">
      <div class="building-facade-slide is-active">
        <div class="building-zoom-inner" style=${`transform:translate(${panX}px,${panY}px) scale(${scale})`}>
          <${Stage} file=${file} on=${true}>
            ${units.map((unit) => html`<polygon class=${'building-polygon' + (unit.status === FREE ? ' building-free' : ' building-busy') + (hoveredId.value === unit.id ? ' is-active' : '') + (selectedUnitId.value === unit.id ? ' building-selected' : '')} points=${pointsAttr(polygonPoints(file, unit))}
              tabindex="0" role="button" aria-label=${`${unit.identifier}, ${statusOf(unit)}`} onClick=${clickPolygon(() => selectUnit(unit.id))} onKeyDown=${onActivateKey(() => selectUnit(unit.id))}
              onPointerEnter=${pointHover(unit.id)} onPointerLeave=${pointHover('')} />`)}
            ${units.map((unit) => { const [labelX, labelY] = midpoint(polygonPoints(file, unit)); return html`<span class=${'building-tag' + (unit.status === FREE ? '' : ' building-busy')} style=${`left:${labelX}%;top:${labelY}%`}>${unitIdLabel(unit)}</span>`; })}
          <//>
        </div>
      </div>
    </div>
    <${ZoomButtons} zoom=${zoom} onFullscreen=${() => openFullscreen('plan:' + file)} />
    ${fullscreen ? html`<${FullscreenClose} onClose=${closeFullscreen} />` : null}
  </div>`;
};

/* building */
const Crop = ({ file, unit }) => {
  const zoom = getZoom('crop:' + unit.id);
  const { scale, panX, panY } = zoom.transform.value;
  const draw = (canvas) => {
    if (!canvas || canvas._drawn) return;
    canvas._drawn = 1;
    const stage = canvas.closest('.building-stage');
    const image = new Image();
    image.onload = () => {
      if (!stage.isConnected) return;
      const naturalWidth = image.naturalWidth, naturalHeight = image.naturalHeight;
      const cropPolygon = polygonPoints(file, unit).map((point) => ({ x: (point.x / 100) * naturalWidth, y: (point.y / 100) * naturalHeight }));
      if (cropPolygon.length < 3) return;
      const padding = 7; // gap and padding
      const left = Math.max(0, Math.min(...cropPolygon.map((point) => point.x)) - padding);
      const top = Math.max(0, Math.min(...cropPolygon.map((point) => point.y)) - padding);
      const right = Math.min(naturalWidth, Math.max(...cropPolygon.map((point) => point.x)) + padding);
      const bottom = Math.min(naturalHeight, Math.max(...cropPolygon.map((point) => point.y)) + padding);
      const cropWidth = Math.max(1, right - left), cropHeight = Math.max(1, bottom - top);
      const zoomFrame = stage.closest('.building-apt-zoom');
      if (zoomFrame) {
        zoomFrame.style.aspectRatio = '';
        zoomFrame.style.height = '';
      }
      const stageBox = stage.getBoundingClientRect();
      const frameHeight = stageBox.height > 80 ? stageBox.height : innerHeight * 0.62;
      const desktop = matchMedia('(min-width: 760px)').matches;
      let displayWidth, displayHeight;
      if (desktop) {
        const frameWidth = stageBox.width > 80 ? stageBox.width : frameHeight * (cropWidth / cropHeight);
        const gap = 7; // gap and padding
        const fit = Math.min((frameWidth - gap * 2) / cropWidth, (frameHeight - gap * 2) / cropHeight);
        displayWidth = cropWidth * fit;
        displayHeight = cropHeight * fit;
        if (zoomFrame && cropWidth > cropHeight && displayHeight + gap * 2 < frameHeight - 1) { // limit stretching if width is greater than height
          zoomFrame.style.aspectRatio = 'auto';
          zoomFrame.style.height = `${Math.ceil(displayHeight + gap * 2)}px`;
        }
      } else { // mobile: wide plans fill the 62svh height and crop on the sides; taller plans fit inside the frame
        const frameWidth = stageBox.width > 80 ? stageBox.width : innerWidth;
        const fit = (cropWidth / cropHeight > frameWidth / frameHeight) ? frameHeight / cropHeight : Math.min(frameWidth / cropWidth, frameHeight / cropHeight);
        displayWidth = cropWidth * fit;
        displayHeight = cropHeight * fit;
      }
      const pixelRatio = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(displayWidth * pixelRatio);
      canvas.height = Math.round(displayHeight * pixelRatio);
      canvas.style.width = `${displayWidth}px`;
      canvas.style.height = `${displayHeight}px`;
      canvas._cropSize = { width: displayWidth, height: displayHeight };
      markZoomLayout(zoomFrame);
      sizeFullscreen(zoomFrame);
      const context = canvas.getContext('2d');
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, displayWidth, displayHeight);
      const scaleX = displayWidth / cropWidth, scaleY = displayHeight / cropHeight;
      const traceCropPath = () => {
        context.beginPath();
        cropPolygon.forEach((point, index) => { const x = (point.x - left) * scaleX, y = (point.y - top) * scaleY; index ? context.lineTo(x, y) : context.moveTo(x, y); });
        context.closePath();
      };
      context.save();
      traceCropPath();
      context.clip();
      context.drawImage(image, left, top, cropWidth, cropHeight, 0, 0, displayWidth, displayHeight);
      context.restore();
      traceCropPath();
      context.lineWidth = 2;
      context.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--line').trim();
      context.stroke();
      applyPanRoom(zoom, stage, zoom.transform.value.scale);
    };
    image.src = imageUrl(file);
  };
  return html`<div class="building-stage building-crop" ref=${(element) => { if (element) applyPanRoom(zoom, element, scale); }} style=${`touch-action:${zoom.panEnabled ? 'none' : 'pan-y'}`} ...${zoomHandlers(zoom, { swipeDx: planDx, dragging: planDrag, canSwipe: () => false, onCommit: () => {}, doubleClick: true })}>
    <div class="building-zoom-inner" style=${`transform:translate(${panX}px,${panY}px) scale(${scale})`}>
      <canvas class="building-crop-view" ref=${draw} aria-label=${`План на ${unit.identifier}`} />
    </div>
  </div>`;
};

/* building */
const Side = () => {
  if (!floorFile.value) {
    const floorList = [...floors.value].sort((left, right) => (left.entrance || '').localeCompare(right.entrance || '', 'bg') || (left.floor ?? 0) - (right.floor ?? 0));
    const hasManyFacades = facades.value.length > 1;
    return html`<div class="building-side">
      ${hasManyFacades ? html`<div class="building-side-head"><h3>Избери етаж и сграда</h3><div class="building-side-nav">
        <button class="button" type="button" aria-label="Предишна фасада" onClick=${() => stepFacade(-1)}>←</button>
        <button class="button" type="button" aria-label="Следваща фасада" onClick=${() => stepFacade(1)}>→</button>
      </div></div>` : html`<h3>Избери етаж</h3>`}
      <div class="building-side-list">${floorList.map((floor) => html`<button class=${'building-unit-row' + (hoveredId.value === floor.polygon.id ? ' is-active' : '')} onClick=${() => openFloor(floor.file)} onPointerEnter=${pointHover(floor.polygon.id)} onPointerLeave=${pointHover('')}>
        <span><b>${floorName(floor.floor)}</b>${floor.entrance ? html` <span class="meta">· ${floor.entrance}</span>` : ''}</span><span class="meta">${floor.free} свободни от ${floor.units.length}</span></button>`)}</div></div>`;
  }
  const floorList = [...floors.value].sort((left, right) => (left.entrance || '').localeCompare(right.entrance || '', 'bg') || (left.floor ?? 0) - (right.floor ?? 0));
  const currentFloor = floorList.find((floor) => floor.file === floorFile.value);
  const currentIndex = floorList.indexOf(currentFloor);
  const previousFloor = currentIndex > 0 ? floorList[currentIndex - 1] : null;
  const nextFloor = currentIndex >= 0 && currentIndex < floorList.length - 1 ? floorList[currentIndex + 1] : null;
  const units = (buildingData.value.shapes[floorFile.value]?.polygons || []).filter((unit) => unit.kind === 'unit');
  return html`<div class="building-side">
    <div class="building-side-head"><h3>${floorName(currentFloor?.floor)}${currentFloor?.entrance ? ' · ' + currentFloor.entrance : ''}</h3><button class="button button-outline" type="button" onClick=${() => openFloor('')}>← Към фасадата</button></div>
    <div class="building-side-list">${units.map((unit) => html`<button class=${'building-unit-row' + (hoveredId.value === unit.id || selectedUnitId.value === unit.id ? ' is-active' : '')} onClick=${() => selectUnit(unit.id)} onPointerEnter=${pointHover(unit.id)} onPointerLeave=${pointHover('')}>
      <span><b>${unitIdLabel(unit)}</b> <span class="meta"> · ${unitLabel(unit)}${unit.area ? ' · ' + unit.area + ' м²' : ''}</span></span><span class=${'status' + (unit.status === FREE ? '' : ' status-sold')}>${statusOf(unit)}</span></button>`)}</div>
    <div class="building-floor-nav">
      <button class="button button-outline" type="button" disabled=${!previousFloor} onClick=${() => previousFloor && openFloor(previousFloor.file)}>${previousFloor ? `← ${floorName(previousFloor.floor)}` : '←'}</button>
      <button class="button button-outline" type="button" disabled=${!nextFloor} onClick=${() => nextFloor && openFloor(nextFloor.file)}>${nextFloor ? `${floorName(nextFloor.floor)} →` : '→'}</button>
    </div>
  </div>`;
};

const FullscreenClose = ({ onClose }) => html`<button class="icon-btn building-fullscreen-close" type="button" aria-label="Затвори" onPointerDown=${(event) => event.stopPropagation()} onClick=${onClose}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg></button>`;
addEventListener('resize', () => document.querySelectorAll('.building-viewer > .building-zoom').forEach((element) => { markZoomLayout(element); sizeFullscreen(element); }));
const ApartmentMain = () => {
  const entry = allUnits.value[selectedUnitId.value];
  if (!entry) return null;
  const key = 'crop:' + entry.unit.id;
  const fullscreen = fullscreenView.value === key;
  return html`<div class=${'building-zoom building-apt-zoom' + (fullscreen ? ' building-fullscreen' : '')} ref=${(element) => { if (!element) return; markZoomLayout(element); sizeFullscreen(element); }}>
    <${Crop} key=${entry.unit.id} file=${entry.file} unit=${entry.unit} />
    <${ZoomButtons} zoom=${getZoom(key)} onFullscreen=${() => openFullscreen(key)} />
    ${fullscreen ? html`<${FullscreenClose} onClose=${closeFullscreen} />` : null}
  </div>`;
};

const ApartmentSide = () => {
  const entry = allUnits.value[selectedUnitId.value];
  if (!entry) return html`<div class="building-side"><p class="meta">Няма такъв обект.</p></div>`;
  const unit = entry.unit;
  const floorList = floorsOnFacade(facades.value[facadeIndexFor(entry.file)] || '');
  const currentFloor = floorList.find((floor) => floor.file === entry.file);
  const units = (buildingData.value.shapes[entry.file]?.polygons || []).filter((item) => item.kind === 'unit');
  const favoriteKey = `${slug}#${unit.identifier}`;
  const isFavorite = favorites.value.includes(favoriteKey);
  const floorNumber = unit.floor ?? currentFloor?.floor;
  const floorCount = floorList.filter((floor) => (floor.floor ?? 0) >= 1 && (!currentFloor?.entrance || floor.entrance === currentFloor.entrance)).length;
  const levelText = floorNumber == null ? '–' : (floorCount ? `${floorNumber} / ${floorCount}` : String(floorNumber));
  const rows = [['Тип', TYPES[unit.type] || unitLabel(unit)], ['Стаи', unit.rooms ?? '–'], ['Площ', unit.area ? `${unit.area} м²` : '–'], ['Етаж', levelText]];
  return html`<div class="building-side building-apt-side">
    <div class="building-side-head">
      <div class="building-apt-id"><h3><span class=${unit.status === FREE ? 'building-available' : 'building-sold'}>${unitIdLabel(unit)}${currentFloor?.entrance ? ` · ${currentFloor.entrance}` : ''}</span></h3><button class=${'heart-btn' + (unit.status === FREE ? ' building-available' : ' building-sold')} type="button" aria-label=${isFavorite ? 'В любими' : 'Добави в любими'} aria-pressed=${isFavorite} onClick=${() => toggleFavorite(favoriteKey, { title: buildingData.value.title, type: unit.type, rooms: unit.rooms, floor: unit.floor, area: unit.area })}>${isFavorite ? '♥' : '♡'}</button></div>
      <button class="button button-outline" type="button" onClick=${() => openFloor(entry.file)}>← ${floorName(currentFloor?.floor ?? unit.floor)}</button>
    </div>
    <span class=${'status' + (unit.status === FREE ? '' : ' status-sold')}>${statusOf(unit)}</span>
    <div class="building-facts">${rows.map(([label, value]) => html`<div key=${label}><small>${label}</small><b>${value}</b></div>`)}</div>
    ${units.length > 1 && html`<div class="building-siblings">${units.filter((item) => item.id !== unit.id).map((item) => html`<button class="button button-outline" type="button" key=${item.id} onClick=${() => selectUnit(item.id)}>${unitIdLabel(item)} →</button>`)}</div>`}
  </div>`;
};

/* building */
const Gallery = () => {
  const shots = buildingShots();
  if (!shots.length) return null;
  const index = galleryIndex.value;
  const zoom = getZoom('gallery');
  const { scale, panX, panY } = zoom.transform.value;
  if (index < 0) return null;
  return html`<div class="building-lightbox" role="dialog" aria-modal="true" aria-label="Галерия">
      <div class="building-view-bar">
        <div><b>Снимки</b><div class="meta">${index + 1} / ${shots.length}</div></div>
        <div class="building-view-nav">
          ${shots.length > 1 && html`<button class="icon-btn" type="button" aria-label="Предишна" disabled=${index === 0} onClick=${(event) => { event.stopPropagation(); galleryStep(-1); }}>←</button>
          <button class="icon-btn" type="button" aria-label="Следваща" disabled=${index === shots.length - 1} onClick=${(event) => { event.stopPropagation(); galleryStep(1); }}>→</button>`}
          <button class="icon-btn" type="button" aria-label="Затвори" onClick=${(event) => { event.stopPropagation(); closeGallery(); }}>✕</button>
        </div>
      </div>
      <div class="building-lightbox-stage" ...${zoomHandlers(zoom, { swipeDx: galleryDx, dragging: galleryDrag, canSwipe: () => shots.length > 1, onCommit: galleryStep, doubleClick: true, resistSwipe: (deltaX) => (index === 0 && deltaX > 0) || (index === shots.length - 1 && deltaX < 0) ? .35 : 1 })} onClick=${(event) => { if (zoom.blockClick || event.target.closest('img, button')) return; closeGallery(); }}>
        <div class="building-lightbox-track" style=${trackStyle(index, galleryDx.value, galleryDrag.value)}>
          ${shots.map((shot, slideIndex) => html`<div class="building-lightbox-slide" key=${shot.file}>
            <div class=${'building-lightbox-image' + (slideIndex === index ? ' is-active' : '')} style=${slideIndex === index ? `transform:translate(${panX}px,${panY}px) scale(${scale})` : ''}>
              <img src=${imageUrl(shot.file)} alt="" draggable=${false} />
            </div>
          </div>`)}
        </div>
        <${ZoomButtons} zoom=${zoom} />
      </div>
    </div>`;
};

/* building */
const Contacts = () => {
  const data = buildingData.value;
  const items = [['Строител', data.builder], ['Адрес на сградата', [data.city, data.address].filter(Boolean).join(', ')], ['Офис на строителя', data.office], ['Телефон', data.phone && html`<a href=${'tel:' + data.phone.replace(/\s/g, '')}>${data.phone}</a>`], ['Имейл', data.email && html`<a href=${'mailto:' + data.email}>${data.email}</a>`]];
  return html`<section class="dark" id="contacts"><h2>Свържи се със строителя</h2>
    <dl class="building-contacts">${items.map(([label, value]) => value == null || value === '' ? null : html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}</dl></section>`;
};

/* building */
const BuildingPage = () => {
  if (loadError.value) return html`<section class="building-hero"><div><${Label} title="404" /><h2>Не открихме такава сграда.</h2>
    <p class="lead">Адресът <b class="building-mono">novasgrada.bg/${loadError.value}</b> не води към сграда. Провери написаното на банера.</p>
    <div class="building-cta"><a class="button" href="/#start">Опитай отново →</a></div></div></section>`;
  if (!buildingData.value) return html`<section><p class="meta">Зареждане…</p></section>`;
  const showPlanView = planViewOpen.value;
  if (!showPlanView) return html`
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
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (menuOpen.value || panel.value)) return;
    if (event.key === 'Escape' && fullscreenView.value) return closeFullscreen();
    if (selectedUnitId.value && galleryIndex.value < 0 && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      if (event.key === 'ArrowRight') stepUnit(1);
      if (event.key === 'ArrowLeft') stepUnit(-1);
      return;
    }
    if (galleryIndex.value < 0) return;
    if (event.key === 'Escape') closeGallery();
    if (event.key === 'ArrowRight') galleryStep(1);
    if (event.key === 'ArrowLeft') galleryStep(-1);
  });
  if (slug) fetch(`/${BUILDINGS_PATH}/${slug}/data.json`)
    .then((response) => { if (!response.ok) throw 0; return response.json(); })
    .then((data) => {
      buildingData.value = data;
      const remembered = readStorage('addr') || '';
      const same = buildings.value.find((building) => building.slug === remembered || building.title === remembered);
      if (same?.slug !== slug) writeStorage('addr', slug);
      document.title = `${data.title} – novasgrada.bg`;
      applyRoute();
    })
    .catch(() => { loadError.value = slug; });
  mount(root, BuildingPage);
}

const buildingValue = (value) => String(value || '').trim();
const buildingShots = () => {
  const seen = new Set();
  const shots = [];
  for (const item of buildingData.value?.components || []) {
    for (const file of [item?.image1, item?.image2]) {
      if (!file || seen.has(file)) continue;
      seen.add(file);
      shots.push({ file });
    }
  }
  return shots;
};
const buildingOpen = (file) => {
  const index = buildingShots().findIndex((shot) => shot.file === file);
  if (index < 0) return;
  resetZoom('gallery');
  galleryIndex.value = index;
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
  const className = 'building-btn' + (alt ? ' building-btn-outline' : '');
  if (!href) return html`<span class=${className}>${text}</span>`;
  if (href === '#facade-0') return html`<a class=${className} href="#facade-0" onClick=${(event) => { event.preventDefault(); showPlan(); }}>${text}</a>`;
  if (href === '#gallery') return html`<a class=${className} href="#gallery" onClick=${(event) => { event.preventDefault(); buildingGallery(); }}>${text}</a>`;
  return html`<a class=${className} href=${href}>${text}</a>`;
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
