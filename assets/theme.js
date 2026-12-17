/* Shared residence viewer for the brutalist and glassmorphos examples.
   A page names a building folder (sgrada/<folder>/data.json), a home layout, and a few label options.
   Hints, step copy, and the menu live here. Photos, floor plans, and apartments come from the building file. */
import { h, render } from "preact";
import { signal, effect } from "@preact/signals";
import htm from "htm";

const html = htm.bind(h);
const pad = n => String(n).padStart(2, "0");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const FREE = 1;
const TYPE_LABEL = { apartment: "Apartment", studio: "Studio", shop: "Shop", garage: "Garage", parking: "Parking", cellar: "Cellar" };
const typeLabel = u => TYPE_LABEL[u.type] || u.type || "Unit";
const statusOf = u => u.status === FREE ? "available" : "sold";

export const glassmorphosHome = ({ Pic, scene, go, openLb, facts }) => html`
  <section class="hero">
    <div class="art">${scene(0)}</div>
    <div class="glass heroc">
      <span class="eyebrow">New residences · Harbor District</span>
      <h1>Aurelia Tower</h1>
      <p class="lead">Thirty-two homes stacked above the water, each one framed by glass and filled with light.</p>
      <div class="acts"><button class="btn" onClick=${() => go("facade")}>Choose your apartment</button><button class="btn alt" onClick=${() => openLb(0)}>View gallery</button></div>
    </div>
  </section>
  <section class="split" id="story">
    <div class="glass t"><span class="eyebrow">The building</span><h2>Light, stacked eight times.</h2>
      <p class="lead">Aurelia rises eight floors over the harbor promenade. Its glass skin changes from silver at noon to amber at dusk, and every residence has a corner of sky of its own.</p></div>
    <div class="p two"><${Pic} i=${1}/><${Pic} i=${2}/></div>
  </section>
  <section class="split rev">
    <div class="p overlap"><${Pic} i=${4} cls="tall"/><div class="small"><${Pic} i=${3}/></div></div>
    <div class="glass t"><span class="eyebrow">The residences</span><h2>Rooms made for living.</h2>
      <p class="lead">From a bright one-bedroom to a three-bedroom corner home, each plan opens to a terrace and ships with heated floors, a chef’s kitchen and deep, quiet walls.</p>
      <div class="acts"><button class="btn alt" onClick=${() => go("facade")}>See the facade →</button></div></div>
  </section>
  <section class="mos" id="gallery">
    <${Pic} i=${0} cls="a"/>
    <div class="glass stat"><b>${facts.floors}</b><span>floors of glass</span></div>
    <div class="glass stat"><b>${facts.homes}</b><span>private residences</span></div>
    <${Pic} i=${5} cls="b"/>
    <div class="glass stat"><b>${facts.m2min}–${facts.m2max} m²</b><span>${facts.bmin} to ${facts.bmax} bedrooms</span></div>
    <div class="glass stat"><b>${facts.year}</b><span>move-in</span></div>
  </section>
  <section class="glass cta"><div><h2>Find the floor that’s yours.</h2><p class="lead">Explore the facade, walk the floor, open the plan.</p></div>
    <button class="btn" onClick=${() => go("facade")}>Start exploring</button></section>`;

export const brutalistHome = ({ Pic, go, openLb, facts, pad }) => html`
  <section id="top">
    <span class="tag">Harbor District — Eight residences per two floors — ${facts.year}</span>
    <h1>Mono<br/>lith</h1>
    <div class="g12">
      <div class="blk c4">
        <p class="quote" style="font-size:clamp(26px,3vw,40px)">Thirty-two homes poured from a single idea.</p>
        <p class="sub" style="margin:14px 0 20px">Raw concrete, solid brass and uninterrupted harbor light.</p>
        <div class="row2"><button class="btn" onClick=${() => go("facade")}>Choose an apartment</button><button class="btn alt" onClick=${() => openLb(0)}>Gallery</button></div>
      </div>
      <div class="c8"><${Pic} i=${0} cls="wide"/></div>
    </div>
  </section>
  <section class="g12" id="story">
    <div class="c5"><${Pic} i=${1} cls="tall"/></div>
    <div class="c7"><div class="num">01</div><h2>Weight is<br/>the luxury.</h2>
      <p class="sub">Monolith rises eight floors in board-formed concrete, each slab cantilevered a little further than seems polite. Nothing is clad, nothing is hidden. The grain of the timber formwork is the ornament.</p></div>
  </section>
  <section class="g12">
    <div class="c5"><div class="num">02</div><h2>Rooms that<br/>keep quiet.</h2>
      <p class="sub">Forty-centimeter walls, oak parquet, brass that darkens with your hands. Every residence ends in a terrace and opens to a long horizontal window.</p>
      <p class="quote" style="margin-top:22px">“Luxury is what remains when everything unnecessary is removed.”</p></div>
    <div class="c7"><div class="g12" style="margin:0;gap:18px"><div class="c6" style="grid-column:span 6"><${Pic} i=${2} cls="tall"/></div><div class="c6 stag" style="grid-column:span 6;margin-top:46px"><${Pic} i=${3} cls="tall"/></div></div></div>
  </section>
  <section class="g12" id="gallery">
    <div class="c8"><${Pic} i=${4} cls="wide"/></div>
    <div class="blk c4"><span class="tag">Specification</span>
      <table class="spec"><tbody>
        <tr><td>Levels</td><td>${pad(facts.floors)}</td></tr>
        <tr><td>Residences</td><td>${facts.homes}</td></tr>
        <tr><td>Areas</td><td>${facts.m2min}–${facts.m2max} m²</td></tr>
        <tr><td>Structure</td><td>Board-formed concrete</td></tr>
        <tr><td>Fittings</td><td>Solid brass</td></tr>
        <tr><td>Handover</td><td>${facts.year}</td></tr>
      </tbody></table></div>
    <div class="c4"><${Pic} i=${5}/></div>
    <div class="c8" style="align-self:center"><p class="quote">Silence, stone, water, and a view that asks for nothing.</p></div>
  </section>
  <section class="cta"><h2>Choose<br/>your floor</h2><button class="btn" onClick=${() => go("facade")}>Enter the facade →</button></section>`;

export const mount = (root, page) => {
  if (!page?.folder || !page.home) throw new Error("mount() needs folder and home");
  const {
    addKicker = false,
    pinchDelimiter = " · ",
    stepDelimiter = " of ",
    prependZero = false,
    ...labelText
  } = page.labels || {};
  const fmt = n => prependZero ? pad(n) : String(n);
  const mark = pinchDelimiter.trim();
  const stepOf = n => `Step ${fmt(n)}${stepDelimiter}${fmt(3)}`;
  const hints = {
    facade: `Pinch to zoom${pinchDelimiter}tap a floor`,
    floor: `Pinch to zoom${pinchDelimiter}tap an apartment`,
    apt: "Pinch to zoom the plan",
  };
  const copy = {
    facade: { step: stepOf(1), title: "Choose your floor", body: "Tap a floor on the facade, or pick it from the list." },
    floor: { step: stepOf(2), title: f => `Floor ${fmt(f)}`, body: (n, total) => `${n} of ${total} available on this floor.` },
    apt: { step: stepOf(3), title: a => `${a.typeLabel} ${a.id}` },
    bookAsk: "Request a viewing",
    bookDone: "Viewing requested ✓ (tap to undo)",
    bookSold: "Sold",
  };
  const menuItems = [
    { label: "The building", jump: "story" },
    { label: "Gallery", gallery: 0 },
    { label: "Facade & floors", go: "facade" },
    { label: "Contact", jump: "contact" },
  ].map((item, i) => addKicker ? { ...item, kicker: fmt(i + 1) } : item);
  const folder = page.folder;
  const photo = file => `sgrada/${folder}/${file}`;
  const building = signal(null);
  const loadErr = signal("");
  fetch(`sgrada/${folder}/data.json`)
    .then(r => { if (!r.ok) throw new Error("Could not load " + folder); return r.json(); })
    .then(d => { building.value = d; })
    .catch(e => { loadErr.value = e.message || String(e); });

  const galleryOf = d => {
    if (!d) return [];
    const facade = d.photos.filter(p => p.group === "facade").map(p => p.file);
    const shots = d.photos.filter(p => p.group === "gallery").map(p => p.file);
    const first = facade[0] ? [facade[0]] : [];
    return [...first, ...shots.filter(f => !first.includes(f))];
  };
  const scene = (k, title) => {
    const file = galleryOf(building.value)[k];
    return file ? html`<img src=${photo(file)} alt=${title || file}/>` : null;
  };
  const factsOf = d => {
    const units = d ? Object.values(d.shapes).flatMap(s => s.polygons.filter(p => p.kind === "unit")) : [];
    const areas = units.map(u => u.area).filter(n => n > 0);
    const rooms = units.map(u => u.rooms).filter(n => n > 0);
    return {
      floors: d?.floors ?? "–",
      homes: d ? units.length : "–",
      m2min: areas.length ? Math.min(...areas) : "–",
      m2max: areas.length ? Math.max(...areas) : "–",
      bmin: rooms.length ? Math.min(...rooms) : "–",
      bmax: rooms.length ? Math.max(...rooms) : "–",
      year: d?.added ? String(d.added).slice(0, 4) : "",
    };
  };
  const facadesOf = d => {
    const files = d.photos.filter(p => p.group === "facade").map(p => p.file);
    return files.length ? files : Object.keys(d.shapes).filter(k => d.shapes[k].polygons.some(p => p.kind === "floor"));
  };
  const ptsOf = (d, file, p) => {
    const m = new Map((d.shapes[file]?.points || []).map(q => [q.id, q]));
    return p.pointIds.map(i => m.get(i)).filter(Boolean);
  };
  const polyPoints = (d, file, p) => ptsOf(d, file, p).map(q => `${q.x},${q.y}`).join(" ");
  const centroid = (d, file, p) => {
    const a = ptsOf(d, file, p);
    if (!a.length) return [50, 50];
    return [a.reduce((s, q) => s + q.x, 0) / a.length, a.reduce((s, q) => s + q.y, 0) / a.length];
  };
  const floorsOf = (d, file) => (d.shapes[file]?.polygons || []).filter(p => p.kind === "floor").map(p => {
    const ph = d.photos.find(x => x.file === p.floorImage) || {};
    const units = (d.shapes[p.floorImage]?.polygons || []).filter(u => u.kind === "unit");
    return { p, file: p.floorImage, floor: ph.floor, ent: ph.building || "", units, free: units.filter(u => u.status === FREE).length };
  }).sort((a, b) => a.ent.localeCompare(b.ent) || (a.floor ?? 0) - (b.floor ?? 0));
  const facadeIndexFor = (d, file) => {
    const i = facadesOf(d).findIndex(ff => (d.shapes[ff]?.polygons || []).some(p => p.kind === "floor" && p.floorImage === file));
    return i < 0 ? 0 : i;
  };
  const findUnit = (d, id) => {
    for (const [file, s] of Object.entries(d.shapes || {})) {
      const u = s.polygons.find(p => p.kind === "unit" && p.id === id);
      if (u) return { u, file };
    }
    return null;
  };
  const present = (u, ent) => ({
    id: u.identifier, uid: u.id, f: u.floor, m2: u.area, br: u.rooms,
    st: statusOf(u), typeLabel: typeLabel(u), ent: ent || "", raw: u,
  });
  const labels = {
    apartments: "Apartments",
    menuOpen: "Menu ☰",
    menuClose: "Close ✕",
    floorChip: f => `Floor ${fmt(f)}`,
    freeChip: n => `${n} free`,
    floorNav: (f, d) => `${d < 0 ? "↓" : "↑"} Floor ${fmt(f)}`,
    backFacade: "← Facade",
    backFloor: f => `← Floor ${fmt(f)}`,
    picLabel: (i, title) => `FIG. ${fmt(i + 1)}${pinchDelimiter}${title}`,
    frameLabel: (i, n, title) => `${fmt(i + 1)} / ${fmt(n)}${pinchDelimiter}${title}`,
    aptMetaLine: a => `${mark} ${a.br} bed ${mark} ${a.m2} m²`,
    close: "✕",
    levelName: "Floor",
    levelValue: (a, n) => `${fmt(a.f)}${stepDelimiter}${fmt(n)}`,
    ...labelText,
  };

  const route = signal(location.hash.slice(1) || "home");
  const parse = raw => {
    const h = raw || "home";
    if (h === "facade" || h.startsWith("facade-")) return { v: "facade", ix: Number(h.slice(7)) || 0 };
    if (h.startsWith("floor-")) return { v: "floor", file: decodeURIComponent(h.slice(6)) };
    if (h.startsWith("apt-")) return { v: "apt", id: decodeURIComponent(h.slice(4)) };
    return { v: "home" };
  };
  const menu = signal(false);
  const booked = signal([]);
  addEventListener("hashchange", () => { route.value = location.hash.slice(1) || "home"; menu.value = false; scrollTo(0, 0); });
  const go = r => { location.hash = r; };
  const jump = id => {
    menu.value = false;
    if (route.value !== "home") go("home");
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 80);
  };
  const runItem = item => {
    if (item.jump) jump(item.jump);
    else if (item.go) go(item.go);
    else if (item.gallery != null) openLb(item.gallery);
  };

  /* zoom: signals plus closures, no hooks */
  const Z = {};
  const zget = k => Z[k] ||= { sig: signal({ s: 1, x: 0, y: 0 }), pts: new Map(), d0: 1, s0: 1, moved: 0, pinched: false };
  const setZ = (z, s, x, y, box) => {
    s = clamp(s, 1, 5);
    const mx = (s - 1) * box.clientWidth / 2, my = (s - 1) * box.clientHeight / 2;
    z.sig.value = { s, x: s === 1 ? 0 : clamp(x, -mx, mx), y: s === 1 ? 0 : clamp(y, -my, my) };
  };
  const dist = pts => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };

  const Zoom = ({ k, hint, children }) => {
    const z = zget(k), { s, x, y } = z.sig.value;
    const bump = f => e => { const v = z.sig.value; setZ(z, f ? v.s * f : 1, v.x, v.y, e.currentTarget.closest(".zoom")); };
    return html`
      <div class="zoom"
        onPointerDown=${e => { z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); z.moved = 0; if (z.pts.size === 2) { z.d0 = dist(z.pts); z.s0 = z.sig.value.s; } }}
        onPointerMove=${e => {
          const p = z.pts.get(e.pointerId); if (!p) return;
          const dx = e.clientX - p.x, dy = e.clientY - p.y, v = z.sig.value;
          z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (z.pts.size === 2) { z.moved = 99; setZ(z, z.s0 * dist(z.pts) / z.d0, v.x, v.y, e.currentTarget); }
          else { z.moved += Math.abs(dx) + Math.abs(dy); if (v.s > 1) setZ(z, v.s, v.x + dx, v.y + dy, e.currentTarget); }
        }}
        onPointerUp=${e => { z.pts.delete(e.pointerId); }}
        onPointerCancel=${e => { z.pts.delete(e.pointerId); }}
        onClickCapture=${e => { if (z.moved > 8) { e.stopPropagation(); e.preventDefault(); } z.moved = 0; }}
        onWheel=${e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); const v = z.sig.value; setZ(z, v.s * (e.deltaY < 0 ? 1.12 : .89), v.x, v.y, e.currentTarget); } }}
        onDblClick=${e => { const v = z.sig.value; setZ(z, v.s > 1 ? 1 : 2.5, 0, 0, e.currentTarget); }}>
        <span class="hint">${hint}</span>
        <div class="zin" style=${`transform:translate(${x}px,${y}px) scale(${s})`}>${children}</div>
        <div class="zc" onPointerDown=${e => e.stopPropagation()}>
          <button aria-label="Zoom out" onClick=${bump(.7)}>−</button>
          <button aria-label="Zoom in" onClick=${bump(1.4)}>+</button>
          <button aria-label="Reset zoom" onClick=${bump(0)}>⟲</button>
        </div>
      </div>`;
  };

  /* gallery: lbI is the open slide, -1 when closed */
  const lbI = signal(-1), lbDx = signal(0), lbDrag = signal(false);
  const lz = zget("lb");
  const slides = () => galleryOf(building.value);
  const lbSet = i => { lbI.value = clamp(i, 0, Math.max(0, slides().length - 1)); lz.sig.value = { s: 1, x: 0, y: 0 }; };
  const openLb = i => { lbSet(i); menu.value = false; };
  effect(() => { document.body.style.overflow = lbI.value >= 0 ? "hidden" : ""; });
  addEventListener("keydown", e => {
    if (lbI.value < 0) return;
    if (e.key === "Escape") lbI.value = -1;
    if (e.key === "ArrowRight") lbSet(lbI.value + 1);
    if (e.key === "ArrowLeft") lbSet(lbI.value - 1);
  });
  const lbBump = f => e => { const v = lz.sig.value; setZ(lz, f ? v.s * f : 1, v.x, v.y, document.querySelector(".lbstage")); };

  const Lightbox = () => {
    const gallery = slides();
    if (lbI.value < 0 || !gallery.length) return null;
    const i = lbI.value, { s, x, y } = lz.sig.value, z = lz;
    return html`
      <div class="lb" role="dialog" aria-modal="true" aria-label="Gallery">
        <div class="lbbar"><span>${labels.frameLabel(i, gallery.length, gallery[i])}</span><button class="x" aria-label="Close" onClick=${() => { lbI.value = -1; }}>${labels.close}</button></div>
        <div class="lbstage"
          onPointerDown=${e => { z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (z.pts.size === 1) { z.pinched = false; lbDrag.value = true; } else { z.d0 = dist(z.pts); z.s0 = z.sig.value.s; lbDx.value = 0; } }}
          onPointerMove=${e => {
            const p = z.pts.get(e.pointerId); if (!p) return;
            const dx = e.clientX - p.x, dy = e.clientY - p.y, v = z.sig.value;
            z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (z.pts.size === 2) { z.pinched = true; lbDx.value = 0; setZ(z, z.s0 * dist(z.pts) / z.d0, v.x, v.y, e.currentTarget); }
            else if (!z.pinched) {
              if (v.s > 1) setZ(z, v.s, v.x + dx, v.y + dy, e.currentTarget);
              else lbDx.value += dx * ((i === 0 && dx > 0) || (i === gallery.length - 1 && dx < 0) ? .35 : 1);
            }
          }}
          onPointerUp=${e => {
            z.pts.delete(e.pointerId);
            if (z.pts.size === 0) {
              lbDrag.value = false; const dx = lbDx.value; lbDx.value = 0;
              if (!z.pinched && z.sig.value.s === 1 && Math.abs(dx) > e.currentTarget.clientWidth * .15) lbSet(i + (dx < 0 ? 1 : -1));
            }
          }}
          onPointerCancel=${e => { z.pts.delete(e.pointerId); lbDrag.value = false; lbDx.value = 0; }}
          onWheel=${e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); const v = z.sig.value; setZ(z, v.s * (e.deltaY < 0 ? 1.12 : .89), v.x, v.y, e.currentTarget); } }}
          onDblClick=${e => { const v = z.sig.value; setZ(z, v.s > 1 ? 1 : 2.5, 0, 0, e.currentTarget); }}>
          <div class="lbtrack" style=${`transform:translateX(calc(${-i * 100}% + ${lbDx.value}px));transition:${lbDrag.value ? "none" : "transform .55s cubic-bezier(.22,.8,.3,1)"}`}>
            ${gallery.map((g, k) => html`<div class="lbslide" key=${k}>
              <div class="lbimg" style=${k === i ? `transform:translate(${x}px,${y}px) scale(${s})` : ""}>${scene(k, g)}</div></div>`)}
          </div>
        </div>
        <div class="lbctl">
          <button aria-label="Previous" onClick=${() => lbSet(i - 1)}>‹</button>
          <button aria-label="Zoom out" onClick=${lbBump(.7)}>−</button>
          <small>Pinch · swipe · double-tap</small>
          <button aria-label="Zoom in" onClick=${lbBump(1.4)}>+</button>
          <button aria-label="Reset" onClick=${lbBump(0)}>⟲</button>
          <button aria-label="Next" onClick=${() => lbSet(i + 1)}>›</button>
        </div>
      </div>`;
  };

  const Pic = ({ i, cls = "" }) => {
    const gallery = slides();
    const title = gallery[i];
    if (!title) return null;
    return html`
      <figure class=${"pic" + (cls ? " " + cls : "")} tabindex="0" role="button" aria-label=${"Open gallery: " + title}
        onClick=${() => openLb(i)} onKeyDown=${e => e.key === "Enter" && openLb(i)}>
        ${scene(i, title)}
        <figcaption>${labels.picLabel(i, title)}</figcaption>
      </figure>`;
  };

  const Shot = ({ file, marks, children }) => html`
    <div class="shot">
      <img src=${photo(file)} alt="" draggable=${false} onLoad=${e => {
        const img = e.currentTarget;
        img.parentElement.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
      }} />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">${children}</svg>
      ${marks}
    </div>`;

  const Crop = ({ file, unit }) => {
    const draw = canvas => {
      if (!canvas) return;
      const image = new Image();
      image.onload = () => {
        const d = building.value;
        const stage = canvas.parentElement;
        if (!d || !stage?.isConnected) return;
        const nw = image.naturalWidth, nh = image.naturalHeight;
        const poly = ptsOf(d, file, unit).map(p => ({ x: (p.x / 100) * nw, y: (p.y / 100) * nh }));
        if (poly.length < 3) return;
        const padPx = 8;
        const x0 = Math.max(0, Math.min(...poly.map(p => p.x)) - padPx);
        const y0 = Math.max(0, Math.min(...poly.map(p => p.y)) - padPx);
        const x1 = Math.min(nw, Math.max(...poly.map(p => p.x)) + padPx);
        const y1 = Math.min(nh, Math.max(...poly.map(p => p.y)) + padPx);
        const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
        const box = stage.getBoundingClientRect();
        const maxW = Math.max(240, (box.width || 640) - 24);
        const maxH = Math.max(220, (box.height || 480) - 24);
        let cssW = maxW, cssH = cssW * (h / w);
        if (cssH > maxH) { cssH = maxH; cssW = cssH * (w / h); }
        const dpr = Math.min(2, devicePixelRatio || 1);
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        canvas.style.width = cssW + "px";
        canvas.style.height = cssH + "px";
        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);
        const sx = cssW / w, sy = cssH / h;
        const path = () => {
          ctx.beginPath();
          poly.forEach((p, i) => { const x = (p.x - x0) * sx, y = (p.y - y0) * sy; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
          ctx.closePath();
        };
        ctx.save(); path(); ctx.clip();
        ctx.drawImage(image, x0, y0, w, h, 0, 0, cssW, cssH);
        ctx.restore(); path();
        ctx.lineWidth = 2;
        ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()
          || getComputedStyle(document.documentElement).getPropertyValue("--brass").trim()
          || "#0b7a66";
        ctx.stroke();
      };
      image.src = photo(file);
    };
    return html`<div class="shot crop"><canvas ref=${draw} aria-label=${`Plan of ${unit.identifier}`} /></div>`;
  };

  const openFloor = file => go("floor-" + encodeURIComponent(file));
  const openUnit = id => go("apt-" + encodeURIComponent(id));

  const FacadeView = () => {
    const d = building.value;
    const faces = facadesOf(d);
    const ix = clamp(parse(route.value).ix || 0, 0, faces.length - 1);
    const file = faces[ix];
    const floors = floorsOf(d, file);
    const hov = FacadeView.hov;
    return html`
      <div class="stage">
        <${Zoom} k=${"facade" + file} hint=${hints.facade}>
          <${Shot} file=${file}>
            ${floors.map(f => html`<g class=${"fl" + (hov.value === f.p.id ? " on" : "")} key=${f.p.id}>
              <polygon class="band" points=${polyPoints(d, file, f.p)} tabindex="0" role="button"
                aria-label=${`Floor ${f.floor}${f.ent ? ", " + f.ent : ""}, ${f.free} available`}
                onMouseDown=${e => e.preventDefault()}
                onClick=${() => openFloor(f.file)} onKeyDown=${e => e.key === "Enter" && openFloor(f.file)}
                onMouseEnter=${() => { hov.value = f.p.id; }} onMouseLeave=${() => { hov.value = ""; }}
                onFocus=${() => { hov.value = f.p.id; }} onBlur=${() => { hov.value = ""; }} />
            </g>`)}
          <//>
        <//>
        <aside class="side">
          <span class="step">${copy.facade.step}</span>
          <h2>${copy.facade.title}</h2>
          <p class="lead">${copy.facade.body}</p>
          ${faces.length > 1 && html`<div class="row2">${faces.map((f, i) => {
            const name = d.photos.find(p => p.file === f)?.building || "Facade";
            return html`<button class=${"btn" + (i === ix ? "" : " alt")} key=${f} onClick=${() => go("facade-" + i)}>${name}</button>`;
          })}</div>`}
          <div class="chips">${floors.map(f => html`<button class=${"chip" + (hov.value === f.p.id ? " on" : "")} key=${f.file} onClick=${() => openFloor(f.file)}
            onMouseEnter=${() => { hov.value = f.p.id; }} onMouseLeave=${() => { hov.value = ""; }}
            onFocus=${() => { hov.value = f.p.id; }} onBlur=${() => { hov.value = ""; }}>
            <span>${labels.floorChip(f.floor)}${f.ent ? " · " + f.ent : ""}</span><small>${labels.freeChip(f.free)}</small>
          </button>`)}</div>
        </aside>
      </div>`;
  };
  FacadeView.hov = signal("");

  const FloorView = ({ file }) => {
    const d = building.value;
    const face = facadesOf(d)[facadeIndexFor(d, file)];
    const floors = floorsOf(d, face);
    const fl = floors.find(f => f.file === file);
    if (!fl) return html`<p class="lead">This floor is not in the building.</p>`;
    const i = floors.indexOf(fl);
    const prev = floors[i - 1], next = floors[i + 1];
    const units = fl.units.map(u => present(u, fl.ent));
    const hov = FloorView.hov;
    return html`
      <div class="stage">
        <${Zoom} k=${"floor" + file} hint=${hints.floor}>
          <${Shot} file=${file} marks=${units.map(a => {
            const [x, y] = centroid(d, file, a.raw);
            return html`<span class="cap" key=${a.uid} style=${`left:${x}%;top:${y}%`}><b class="num">${a.id}</b></span>`;
          })}>
            ${units.map(a => html`<g class=${"ap " + a.st + (hov.value === a.uid ? " on" : "")} key=${a.uid}>
              <polygon class="r" points=${polyPoints(d, file, a.raw)} tabindex="0" role="button"
                aria-label=${`${a.typeLabel} ${a.id}, ${a.st}`}
                onMouseDown=${e => e.preventDefault()}
                onClick=${() => openUnit(a.uid)} onKeyDown=${e => e.key === "Enter" && openUnit(a.uid)}
                onMouseEnter=${() => { hov.value = a.uid; }} onMouseLeave=${() => { hov.value = ""; }}
                onFocus=${() => { hov.value = a.uid; }} onBlur=${() => { hov.value = ""; }} />
            </g>`)}
          <//>
        <//>
        <aside class="side">
          <button class="back" onClick=${() => go("facade-" + facadeIndexFor(d, file))}>${labels.backFacade}</button>
          <span class="step">${copy.floor.step}</span>
          <h2>${copy.floor.title(fl.floor)}${fl.ent ? " · " + fl.ent : ""}</h2>
          <p class="lead">${copy.floor.body(fl.free, units.length)}</p>
          <div class="apts">${units.map(a => html`<button class=${"aptc" + (hov.value === a.uid ? " on" : "")} key=${a.uid} onClick=${() => openUnit(a.uid)}
            onMouseEnter=${() => { hov.value = a.uid; }} onMouseLeave=${() => { hov.value = ""; }}
            onFocus=${() => { hov.value = a.uid; }} onBlur=${() => { hov.value = ""; }}>
            <span><b>${a.id}</b> <span class="meta">${labels.aptMetaLine(a)}</span><br/><span class=${"st " + a.st}>${a.st}</span></span>
            <b>${a.m2} m²</b>
          </button>`)}</div>
          <div class="row2">
            <button class="btn alt" disabled=${!prev} onClick=${() => prev && openFloor(prev.file)}>${prev ? labels.floorNav(prev.floor, -1) : labels.floorNav(fl.floor, -1)}</button>
            <button class="btn alt" disabled=${!next} onClick=${() => next && openFloor(next.file)}>${next ? labels.floorNav(next.floor, 1) : labels.floorNav(fl.floor, 1)}</button>
          </div>
        </aside>
      </div>`;
  };
  FloorView.hov = signal("");

  const AptView = ({ id }) => {
    const d = building.value;
    const hit = findUnit(d, id);
    if (!hit) return html`<p class="lead">This apartment is not in the building.</p>`;
    const face = facadesOf(d)[facadeIndexFor(d, hit.file)];
    const fl = floorsOf(d, face).find(f => f.file === hit.file);
    const units = (fl?.units || []).map(u => present(u, fl?.ent));
    const a = present(hit.u, fl?.ent);
    const isB = booked.value.includes(a.uid);
    return html`
      <div class="stage">
        <${Zoom} k=${"apt" + a.uid} hint=${hints.apt}><${Crop} file=${hit.file} unit=${hit.u}/><//>
        <aside class="side">
          <button class="back" onClick=${() => openFloor(hit.file)}>${labels.backFloor(a.f)}</button>
          <span class="step">${copy.apt.step}</span>
          <h2>${copy.apt.title(a)}</h2>
          <div class="price">${a.m2} m²</div>
          <div><span class=${"st " + a.st}>${a.st}</span></div>
          <div class="kv">
            <div><small>Type</small><b>${a.typeLabel}</b></div>
            <div><small>Rooms</small><b>${a.br ?? "–"}</b></div>
            <div><small>Area</small><b>${a.m2} m²</b></div>
            <div><small>${labels.levelName}</small><b>${labels.levelValue(a, d.floors)}</b></div>
            ${a.ent && html`<div><small>Entrance</small><b>${a.ent}</b></div>`}
          </div>
          <button class="btn" disabled=${a.st === "sold"} onClick=${() => { booked.value = isB ? booked.value.filter(x => x !== a.uid) : [...booked.value, a.uid]; }}>
            ${a.st === "sold" ? copy.bookSold : isB ? copy.bookDone : copy.bookAsk}</button>
          <div class="row2">${units.filter(x => x.uid !== a.uid).map(x => html`<button class="btn alt" key=${x.uid} onClick=${() => openUnit(x.uid)}>${x.id}</button>`)}</div>
        </aside>
      </div>`;
  };

  const Home = () => page.home({ Pic, scene: k => scene(k), go, openLb, facts: factsOf(building.value), pad });

  const App = () => {
    const d = building.value;
    const r = parse(route.value);
    return html`
      <div class="wrap">
        <header>
          <div class="bar">
            <button class="brand" onClick=${() => go("home")}>${page.brand}</button>
            <div class="hr">
              <button class="btn" onClick=${() => go("facade")}>${labels.apartments}</button>
              <button class="btn alt burger" aria-label="Menu" aria-expanded=${menu.value} onClick=${() => { menu.value = !menu.value; }}>${menu.value ? labels.menuClose : labels.menuOpen}</button>
            </div>
          </div>
          ${menu.value && html`<nav class="menu"><div>
            ${menuItems.map(item => html`<button key=${item.label} onClick=${() => runItem(item)}>${item.kicker && html`<small>${item.kicker}</small>`}${item.label}</button>`)}
          </div></nav>`}
        </header>
        <main>
          ${!d && r.v !== "home" ? html`<p class="lead">${loadErr.value || "Loading…"}</p>`
            : r.v === "facade" && d ? html`<${FacadeView}/>`
            : r.v === "floor" && d ? html`<${FloorView} file=${r.file}/>`
            : r.v === "apt" && d ? html`<${AptView} id=${r.id}/>`
            : html`<${Home}/>`}
        </main>
        <footer id="contact">${page.footer}</footer>
      </div>
      <${Lightbox}/>`;
  };

  effect(() => { render(App(), root); });
}
