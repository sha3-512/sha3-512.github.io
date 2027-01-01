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
const bulgariaOutline = [
  [22.36, 43.8], [22.9, 43.2], [22.4, 42.3], [22.9, 41.9], [24.0, 41.5], [25.3, 41.3],
  [26.2, 41.7], [26.1, 42.0], [27.4, 42.1], [28.0, 43.0], [28.6, 43.7], [28.0, 43.9],
  [27.0, 44.15], [26.1, 43.9], [24.7, 43.7], [23.0, 44.0],
];

/* ---------- constants ----------*/
export const readStorage = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
export const writeStorage = (key, value) => { try { localStorage.setItem(key, value); } catch {} };

export const CONTACT = { phone: '+359 988 98 2462', email: 'info@novasgrada.bg' };
export const TYPES = { apartment: 'Апартамент', studio: 'Ателие', shop: 'Магазин', garage: 'Гараж', parking: 'Паркомясто', cellar: 'Мазе' };
const roomTypes = new Set(['apartment', 'studio', 'shop']);

export const theme = signal(readStorage('theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
effect(() => { document.documentElement.dataset.theme = theme.value; writeStorage('theme', theme.value); });

export const favorites = signal(JSON.parse(readStorage('favs') || '[]'));
export const favoriteMeta = signal(JSON.parse(readStorage('favMeta') || '{}'));
effect(() => { 
  writeStorage('favs', JSON.stringify(favorites.value)); 
  writeStorage('favMeta', JSON.stringify(favoriteMeta.value)); 
});
export const buildings = signal(DATA);
export const panel = signal('');         // '' | 'favs' | 'filters'
export const menuOpen = signal(false);
export const compareIds = signal([]);
export const extraNav = signal(null);

const scrollTimers = new WeakMap();
addEventListener('scroll', (event) => {
  const element = event.target === document ? document.documentElement : event.target;
  element.setAttribute('data-scrolling', '');
  clearTimeout(scrollTimers.get(element));
  scrollTimers.set(element, setTimeout(() => element.removeAttribute('data-scrolling'), 800));
}, { capture: true, passive: true });

/* index */
const searchAddress = signal(readStorage('addr') || '');
const foundBuilding = computed(() => { const query = searchAddress.value; return query && buildings.value.find((building) => building.slug === query || building.title === query); });
const suggestedBuilding = computed(() => { const query = searchAddress.value; return query && !foundBuilding.value ? buildings.value.find((building) => building.slug.startsWith(query) || building.title.startsWith(query)) : null; });
effect(() => { if (foundBuilding.value) writeStorage('addr', searchAddress.value); });
const mapCity = signal('');
const mapBuilding = signal('');
const filters = { city: signal(''), type: signal('all'), rooms: signal(0), min: signal(30), max: signal(150) };
const results = computed(() => {
  const groups = [];
  for (const building of buildings.value) {
    if (filters.city.value && building.city !== filters.city.value) continue;
    const units = building.units.filter((unit) => {
      if (filters.type.value !== 'all' && unit.type !== filters.type.value) return false;
      if (roomTypes.has(unit.type) && filters.rooms.value && (filters.rooms.value === 3 ? unit.rooms < 3 : unit.rooms !== filters.rooms.value)) return false;
      if (Number.isFinite(unit.area) && (unit.area < filters.min.value || unit.area > filters.max.value)) return false;
      return true;
    });
    if (units.length) groups.push({ building, units });
  }
  return groups;
});
const activeFilterCount = computed(() => (filters.city.value ? 1 : 0) + (filters.type.value !== 'all' ? 1 : 0) + (filters.rooms.value ? 1 : 0) + (filters.min.value > 30 || filters.max.value < 150 ? 1 : 0));
const resultCount = computed(() => results.value.reduce((sum, group) => sum + group.units.length, 0));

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

/* ---------- utility ---------- */

export const isFavorite = (key) => favorites.value.includes(key);
export const toggleFavorite = (key, meta) => {
  if (isFavorite(key)) favorites.value = favorites.value.filter((id) => id !== key);
  else { favorites.value = [...favorites.value, key]; favoriteMeta.value = { ...favoriteMeta.value, [key]: meta }; }
};
export const closePanel = () => { panel.value = ''; };
export const unitLabel = (unit) => (unit.type === 'apartment' ? (unit.rooms ? `${unit.rooms}-стаен` : 'Апартамент') : TYPES[unit.type] || unit.type);
export const unitIdLabel = (unit) => { return `# ${unit.identifier}` };

const toggleCompare = (key) => { compareIds.value = compareIds.value.includes(key) ? compareIds.value.filter((id) => id !== key) : compareIds.value.length < 3 ? [...compareIds.value, key] : compareIds.value; };

const projectMap = ([lng, lat]) => [(lng - 22) * 48, (44.5 - lat) * 60];

/* ---------- компоненти ---------- */

/* index, builders, building */
export const Label = ({ number, title }) => html`<div class="section-label">${number ? `${number} / ` : ''}${title}</div>`;

/* index, builders, building */
export const Nav = () => html`
  <nav>
    <a class="site-logo" href="/${INDEX}" aria-label="novasgrada.bg">novasgrada<i></i>bg</a>
    <div class="nav-actions">
      <div id="menu" class=${'nav-links' + (menuOpen.value ? ' is-open' : '')} onClick=${() => (menuOpen.value = false)}>
        ${extraNav.value ? extraNav.value() : html`<a href="/${INDEX}#search">Търсене</a><a href="/${INDEX}#map">Карта</a><a href="/builders${INDEX}">За строители</a>`}</div>
      <button class="icon-btn" aria-label=${`Любими: ${favorites.value.length}`} onClick=${() => { panel.value = 'favs'; menuOpen.value = false; }}><${HeartIcon} filled=${favorites.value.length > 0} />${favorites.value.length}</button>
      <button class="icon-btn" aria-label="Смени темата" onClick=${() => (theme.value = theme.value === 'dark' ? 'light' : 'dark')}>◐</button>
      <button class="icon-btn nav-burger" aria-label="Меню" aria-expanded=${menuOpen.value} aria-controls="menu" onClick=${() => (menuOpen.value = !menuOpen.value)}>${menuOpen.value ? '✕' : '☰'}</button>
    </div>
  </nav>`;

export const Footer = () => html`
  <footer>
    <div><a class="site-logo" href="/${INDEX}">novasgrada<i></i>bg</a><div class="meta" style="margin-top:8px">Дигитални чертежи за нови сгради.</div></div>
    <div class="meta"><a href="/${INDEX}#start">Намери сграда</a> · <a href="/builders${INDEX}">За строители</a> · © 2027</div>
  </footer>`;

  export const FavoritesPanel = () => {
    const items = favorites.value.map((key) => {
      const [slug, identifier] = key.split('#'); 
      const meta = favoriteMeta.value[key] || {};
      const building = buildings.value.find((item) => item.slug === slug);
      return { key, meta, identifier, title: meta.title || slug, stale: !!building && !building.units.some((unit) => unit.identifier === identifier) };
    });
    const comparedItems = items.filter((item) => compareIds.value.includes(item.key));
    const rows = [['Сграда', (meta) => meta.title || '–'], ['Тип', (meta) => TYPES[meta.type] || '–'], ['Стаи', (meta) => meta.rooms || '–'], ['Етаж', (meta) => meta.floor ?? '–'], ['Площ', (meta) => (meta.area ? meta.area + ' м²' : '–')]];
    return html`<aside class=${'fav-drawer' + (panel.value === 'favs' ? ' is-open' : '')} role="dialog" aria-label="Любими">
      <div class="sheet-head" style="display:flex"><h3>Любими</h3><button class="icon-btn" aria-label="Затвори" onClick=${closePanel}>✕</button></div>
      ${!items.length ? html`<p class="lead">Още няма любими. Натисни <${HeartIcon} filled=${false} /> до обект в търсачката или в сграда.</p>` : html`
        <ul class="fav-list">${items.map((item) => html`<li>
          <a href=${'/' + item.key}><b>${item.title}</b><span class="meta">${item.stale ? 'Вече не е свободен' : `${unitLabel(item.meta)} · ет. ${item.meta.floor ?? '–'} · ${unitIdLabel({ identifier: item.identifier })}${item.meta.entrance ? ' · ' + item.meta.entrance : ''}${item.meta.area ? ' · ' + item.meta.area + ' м²' : ''}`}</span></a>
          <button class="filter-chip filter-chip-small" aria-pressed=${compareIds.value.includes(item.key)} onClick=${() => toggleCompare(item.key)}>Сравни</button>
          <button class="icon-btn" aria-label="Премахни" onClick=${() => { toggleFavorite(item.key); compareIds.value = compareIds.value.filter((id) => id !== item.key); }}>✕</button></li>`)}</ul>
        ${comparedItems.length > 1 ? html`<table class="compare-table"><tbody>${rows.map(([label, read]) => html`<tr><th scope="row">${label}</th>${comparedItems.map((item) => html`<td>${read(item.meta)}</td>`)}</tr>`)}</tbody></table>`
          : html`<p class="meta" style="margin-top:16px">Избери 2 или 3 обекта и ги сравни един до друг.</p>`}`}
    </aside>`;
  };

const Shell = ({ children }) => html`<${Nav} /><main>${children}</main><${Footer} /><${FavoritesPanel} />
 <div class=${'overlay-scrim' + (panel.value || menuOpen.value ? ' is-visible' : '')} onClick=${() => { closePanel(); menuOpen.value = false; }}></div>`;

export const mount = (root, Page) => {
  addEventListener('keydown', (event) => { if (event.key === 'Escape') { closePanel(); menuOpen.value = false; } });
  render(html`<${Shell}><${Page} /><//>`, root);
}

/* index */
const Hero = () => {
  const openAddress = (event) => {
    event.preventDefault();
    if (foundBuilding.value) return (location.href = '/' + foundBuilding.value.slug);
    if (suggestedBuilding.value) return (location.href = '/' + suggestedBuilding.value.slug);
    const slug = searchAddress.value.trim().replace(/^\/+/, '').split('/')[0];
    if (slug) location.href = '/' + encodeURIComponent(slug);
  };
  const hint = !searchAddress.value ? 'Напиши името на сградата'
    : foundBuilding.value ? html`Намерихме сградата ✓`
    : suggestedBuilding.value ? html`Може би: <b onClick=${() => (location.href = '/' + suggestedBuilding.value.slug)}>${suggestedBuilding.value.slug}</b>`
    : 'Отвори адреса със стрелката.';
  return html`
  <section class="index-hero" id="start">
    <div class="index-hero-copy">
      <${Label} number="01" title="Начало" />
      <h2>Всеки дом започва с поглед към фасадата.</h2>
      <p class="lead">Видя банер пред сграда? Напиши името й и разгледай апартаментите.</p>
    </div>
    <svg viewBox="0 0 400 380" aria-hidden="true">
      <g class="index-svg-grid">
        <path class="index-svg-draw" pathLength="1" d="M70 10V380M30 40V380" />
        <path class="index-svg-draw" pathLength="1" d="M150 90V380M210 70V380M270 70V380M330 90V380" style="animation-delay:.2s" />
        <path class="index-svg-draw" pathLength="1" d="M130 120H390M130 190H390M130 260H390M130 330H390" style="animation-delay:.4s" />
        <path class="index-svg-draw" pathLength="1" d="M70 28H350M70 28L110 55H70M30 40H70" style="animation-delay:.6s" />
      </g>
      <g class="index-sign"><path class="index-svg-draw index-svg-grid" pathLength="1" d="M262 28V70" />
        <rect x="222" y="70" width="84" height="20" fill="var(--acfill)" />
        <text class="index-sign-desktop" x="264" y="83" text-anchor="middle" font-size="10" font-family="JetBrains Mono,monospace" font-weight="500" fill="#1B1D1A">novasgrada.bg</text>
        <text class="index-sign-mobile" x="245" y="87" text-anchor="middle" font-size="18" font-family="JetBrains Mono,monospace" font-weight="500" fill="#1B1D1A">novasgrada.bg</text>
      </g>
      ${[284, 238, 192, 146, 100].map((y, index) => html`<rect class="index-hero-floor" pathLength="1" style=${`animation-delay:${index * 0.35}s;animation-duration:.7s`} x="170" y=${y} width="150" height="46" />`)}
    </svg>
    <div class="index-hero-actions">
      <form class="index-address" onSubmit=${openAddress}>
        <span>novasgrada.bg/</span>
        <input inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="име"
          aria-label="Адрес от банера" value=${searchAddress.value} 
          onInput=${(event) => (searchAddress.value = event.target.value)} />
        <button class="index-go" aria-label="Отвори сградата">→</button>
      </form>
      <div class="index-hint" aria-live="polite">${hint}</div>
    </div>
  </section>`;
};

/* index */
const Cover = ({ floors = 5 }) => {
  const floorHeight = 80 / floors;
  return html`<svg viewBox="0 0 200 90" aria-hidden="true"><g fill="none" stroke="var(--ac)" stroke-width="1.5">
    ${Array.from({ length: floors }, (_, index) => html`<rect x="60" y=${8 + index * floorHeight} width="80" height=${floorHeight} />`)}</g></svg>`;
};

const Recent = () => {
  const list = [...buildings.value].sort((left, right) => right.added.localeCompare(left.added)).slice(0, 2);
  return html`
  <section>
    <${Label} number="02" title="Току-що добавени" />
    <h2>Нови сгради в платформата</h2>
    <div class="index-cards">
      ${list.map((building) => html`<a class="index-card" href=${'/' + building.slug}><${Cover} floors=${Math.min(building.floors, 8)} /><h3>${building.title}</h3>
        <div class="meta">${building.city} · ${building.builder}</div><div class="status">${building.units.length} свободни</div></a>`)}
      <a class="index-card index-card-ghost" href="#builders"><svg viewBox="0 0 200 90" aria-hidden="true"><rect x="70" y="14" width="60" height="74" fill="none" stroke="var(--tx2)" stroke-width="1.5" stroke-dasharray="4 4" /></svg>
        <h3>Вашата сграда?</h3><div class="meta">Следващата може да е тук</div></a>
    </div>
  </section>`;
};

/* index */
const How = () => html`
  <section>
    <${Label} number="03" title="Как работи" />
    <h2>От банера до апартамента</h2>
    <ol class="index-steps">
      ${[['Въведи адреса', 'Или сканирай QR кода от банера пред сградата.'], ['Разгледай фасадата', 'Докосни етаж и виж как е разпределението.'], ['Избери обект', 'Разбери квадратура, етаж и статус на всеки апартамент или гараж.']]
        .map(([title, text], index) => html`<li class="index-step"><b>0${index + 1}</b><div><h3>${title}</h3><p>${text}</p></div></li>`)}
    </ol>
  </section>`;

/* index */
const openCities = () => { if (matchMedia('(max-width: 759px)').matches) panel.value = 'cities'; };
const selectCity = (name) => { mapCity.value = name; mapBuilding.value = ''; openCities(); };

const MapSection = () => {
  const city = cities.find((item) => item.name === mapCity.value);
  const cityBuildings = buildings.value.filter((building) => building.city === mapCity.value);
  const sheetOpen = panel.value === 'cities';
  const lngSpan = 0.07, latSpan = 0.045;
  const cityPosition = (building) => [((building.lng - (city.lng - lngSpan)) / (2 * lngSpan)) * 320, (((city.lat + latSpan) - building.lat) / (2 * latSpan)) * 200];
  return html`
  <section id="map">
    <${Label} number="04" title="Карта" />
    <h2>Изследваш района?</h2>
    <div class="index-map">
      <div class="index-map-frame">
        ${!city ? html`<svg viewBox="0 0 320 200" role="img" aria-label="Карта на България">
          <path d=${'M' + bulgariaOutline.map((point) => projectMap(point).join(',')).join('L') + 'Z'} fill="none" stroke="var(--grid)" stroke-width="1.3" />
          ${cities.map((item) => { const [x, y] = projectMap([item.lng, item.lat]); return html`<g class="index-map-point" tabindex="0" onClick=${() => selectCity(item.name)}>
            <circle class="index-map-pulse" cx=${x} cy=${y} r="5" fill="var(--acfill)" /><circle cx=${x} cy=${y} r="5" fill="var(--acfill)" stroke="var(--ac)" />
            <text x=${x + (item.dx ?? 9)} y=${y + (item.dy ?? 3)} text-anchor=${item.anchor || 'start'} font-size="10" fill="var(--tx2)" font-family="JetBrains Mono,monospace">${item.name}</text></g>`; })}</svg>`
        : html`<svg viewBox="0 0 320 200" role="img" aria-label=${'Схема на ' + city.name}>
          <path class="index-svg-grid" d="M0 50H320M0 100H320M0 150H320M80 0V200M160 0V200M240 0V200M0 167L320 33" />
          ${cityBuildings.filter((building) => Number.isFinite(building.lat) && Number.isFinite(building.lng)).map((building) => { const [x, y] = cityPosition(building); return html`<g class="index-map-point" tabindex="0" onClick=${() => { mapBuilding.value = building.slug; openCities(); }}>
            <circle cx=${x} cy=${y} r=${building.slug === mapBuilding.value ? 9 : 6} fill="var(--acfill)" stroke="var(--ac)" stroke-width="2" /></g>`; })}</svg>`}
      </div>
      <div class="index-filter-buttons">
        <button class="button button-outline" onClick=${() => (panel.value = 'cities')}>${city ? `${city.name} (${cityBuildings.length})` : 'Избери град'}</button>
      </div>
      <div class=${'index-map-side' + (sheetOpen ? ' is-open' : '')}>
        <div class="sheet-head"><h3>${city ? 'Сгради' : 'Градове'}</h3><button class="icon-btn" aria-label="Затвори" onClick=${closePanel}>✕</button></div>
        ${city && html`<div class="index-city-row"><h3 class="index-city-title">${city.name}</h3><button class="button button-outline" onClick=${() => { mapCity.value = ''; mapBuilding.value = ''; }}>← Цяла България</button></div>`}
        ${!city ? cities.map((item) => html`<button class="index-city" onClick=${() => (mapCity.value = item.name)}><strong>${item.name}</strong>
          <span class="meta">${buildings.value.filter((building) => building.city === item.name).length} сгради →</span></button>`)
        : cityBuildings.map((building) => building.slug === mapBuilding.value
          ? html`<a class="button" href=${'/' + building.slug}><strong>${building.title} →</strong><span class="meta">${building.units.length} свободни</span></a>`
          : html`<button class="index-city" onClick=${() => (sheetOpen ? (location.href = '/' + building.slug) : (mapBuilding.value = building.slug))}><strong>${building.title}</strong><span class="meta">${building.units.length} свободни</span></button>`)}
        ${city && !cityBuildings.length && html`<p class="lead">Още няма сгради в този град.</p>`}
      </div>
    </div>
  </section>`;
};

/* index */
const FilterChip = ({ active, onSelect, children }) => html`<button class="filter-chip" aria-pressed=${active} onClick=${onSelect}>${children}</button>`;
const Search = () => html`
  <section id="search">
    <${Label} number="05" title="Намери по параметри" />
    <h2>Какво търсиш?</h2>
    <div class="index-filter-buttons">
      <button class="button button-outline" onClick=${() => (panel.value = 'filters')}>Филтрирай${activeFilterCount.value ? ` (${activeFilterCount.value})` : ''}</button>
      <button class="button" onClick=${() => (panel.value = 'results')}>${resultCount.value} ${resultCount.value === 1 ? 'резултат' : 'резултата'}</button>
    </div>
    <div class="index-search">
      <div class=${'index-filter-sheet' + (panel.value === 'filters' ? ' is-open' : '')} role="group" aria-label="Филтри">
        <div class="sheet-head"><h3>Филтри</h3><button class="icon-btn" aria-label="Затвори" onClick=${closePanel}>✕</button></div>
        <div class="index-filters">
          <div class="meta">Град</div>
          <div class="index-chips"><${FilterChip} active=${!filters.city.value} onSelect=${() => (filters.city.value = '')}>Всички<//>
            ${cities.map((city) => html`<${FilterChip} active=${filters.city.value === city.name} onSelect=${() => (filters.city.value = city.name)}>${city.name}<//>`)}</div>
          <div class="meta">Тип</div>
          <div class="index-chips">${[['all', 'Всички'], ...Object.entries(TYPES)].map(([value, label]) => html`<${FilterChip} active=${filters.type.value === value} onSelect=${() => (filters.type.value = value)}>${label}<//>`)}</div>
          ${(filters.type.value === 'all' || roomTypes.has(filters.type.value)) && html`<div class="meta">Стаи</div>
          <div class="index-chips">${[[0, 'Всички'], [1, '1'], [2, '2'], [3, '3+']].map(([value, label]) => html`<${FilterChip} active=${filters.rooms.value === value} onSelect=${() => (filters.rooms.value = value)}>${label}<//>`)}</div>`}
          <div class="meta">Квадратура: ${filters.min.value}–${filters.max.value} м²</div>
          <div class="index-range">
            <input type="range" min="10" max="200" aria-label="Минимум м²" value=${filters.min.value} onInput=${(event) => (filters.min.value = Math.min(+event.target.value, filters.max.value))} />
            <input type="range" min="10" max="200" aria-label="Максимум м²" value=${filters.max.value} onInput=${(event) => (filters.max.value = Math.max(+event.target.value, filters.min.value))} />
          </div>
        </div>
        <div class="sheet-foot"><button class="button" onClick=${() => (panel.value = 'results')}>Покажи ${resultCount.value} ${resultCount.value === 1 ? 'резултат' : 'резултата'}</button></div>
      </div>
      <div class=${'index-results' + (panel.value === 'results' ? ' is-open' : '')} aria-live="polite">
        <div class="sheet-head"><h3>Резултати</h3><button class="icon-btn" aria-label="Затвори" onClick=${closePanel}>✕</button></div>
        <div class="meta">${resultCount.value} ${resultCount.value === 1 ? 'резултат' : 'резултата'}</div>
        ${results.value.map(({ building, units }) => html`<div class="index-result-group"><h4><a href=${'/' + building.slug}>${building.title}</a><span class="meta">${building.city}</span></h4>
          ${units.map((unit) => {
            const favoriteKey = building.slug + '#' + unit.identifier;
            return html`<div class="index-result-row">
              <a href=${`/${building.slug}#${unit.identifier}`}>
                <span>${unitLabel(unit)} · ет. ${unit.floor} · ${unitIdLabel(unit)}${unit.entrance ? ` · ${unit.entrance}` : ''}</span>
                ${Number.isFinite(unit.area) ? html`<span>${unit.area} м²</span>` : null}
              </a>
              <button class="heart-btn" aria-label="Любим" aria-pressed=${isFavorite(favoriteKey)}
                onClick=${() => toggleFavorite(favoriteKey, { title: building.title, type: unit.type, rooms: unit.rooms, floor: unit.floor, area: unit.area, entrance: unit.entrance })}
              ><${HeartIcon} filled=${isFavorite(favoriteKey)} /></button>
            </div>`;
          })}</div>`)}
        ${!resultCount.value && html`<p class="lead">Няма свободни обекти с тези филтри. Разшири квадратурата или избери друг град.</p>`}
      </div>
    </div>
  </section>`;

/* index */
const Why = () => html`
  <section>
    <${Label} number="06" title="Защо цифрово" />
    <h2>Повече информация, по-качествени обаждания</h2>
    <div class="index-benefits">
      ${[['Реален статус', 'Виж кои обекти са свободни, без да се обаждаш.'], ['Разгледай от разстояние', 'Виж чертежа на всеки апартамент, преди да отидеш на място.'], ['Сравни обекти', 'Запази в любими и ги сравни един до друг.'], ['Винаги актуално', 'Данните идват директно от строителя, не от стара брошура.']]
        .map(([title, text]) => html`<div class="index-card index-card-static"><h3>${title}</h3><p>${text}</p></div>`)}
    </div>
  </section>`;

/* index */
const BuildersPitch = () => html`
  <section id="builders">
    <${Label} number="07" title="За строители" />
    <h2>Вашата сграда заслужава повече от снимка.</h2>
    <p class="lead">Интерактивна фасада, етажно разпределение и статус на обектите, достъпни на един адрес.</p>
    <div class="index-url">novasgrada.bg/име</div><br />
    <a class="button" href="/builders${INDEX}">Вижте какво предлагаме →</a>
  </section>`;

/* index */
const Home = () => html`<${Hero} /><${Recent} /><${How} /><${MapSection} /><${Search} /><${Why} /><${BuildersPitch} />`;

export const renderApp = (root, _index) => {
  if (_index) INDEX = _index;
  mount(root, Home);
}

/* builders */
const Board = () => html`
  <svg viewBox="0 0 400 380" aria-hidden="true">
    <g class="builders-svg-grid">
      <path class="builders-svg-draw" pathLength="1" d="M20 340H390M60 20V340M340 20V340" />
      <path class="builders-svg-draw" pathLength="1" d="M60 90H340M60 90V20H340V90" style="animation-delay:.3s" />
    </g>
    <path class="builders-svg-draw" pathLength="1" d="M90 60H310V250H90Z" fill="none" stroke="var(--ac)" stroke-width="1.8" style="animation-delay:.7s" />
    <g font-family="JetBrains Mono,monospace" fill="var(--tx)">
      <text x="110" y="130" font-size="17" font-weight="700" fill="var(--ac)">novasgrada.bg/име</text>
    </g>
    <g fill="none" stroke="var(--ac)" stroke-width="2"><rect x="228" y="168" width="64" height="64" /><rect x="236" y="176" width="14" height="14" /><rect x="270" y="176" width="14" height="14" /><rect x="236" y="210" width="14" height="14" /><path d="M262 200h8v8h-8zM276 214h8v10h-8zM256 226h8" /></g>
  </svg>`;

const BuildersPage = () => html`
  <section class="builders-hero">
    <div class="builders-hero-copy">
      <${Label} number="01" title="За строители" />
      <h2>Вашата сграда заслужава повече от снимка.</h2>
      <p class="lead">Един адрес на сградата, етажите и свободните апартаменти. Без нужда от собствен сайт.</p>
    </div>
    <${Board} />
    <div class="builders-hero-actions">
      <div class="builders-cta"><a class="button" href="#contact">Свържете се с нас →</a></div>
      <div class="builders-samples"><span>Примерни сгради</span><a class="button button-outline" href="/primer1${INDEX}">1</a><a class="button button-outline" href="/primer2${INDEX}">2</a><a class="button button-outline" href="/primer3${INDEX}">3</a></div>
    </div>
  </section>

  <section>
    <${Label} number="02" title="Какво получавате" />
    <h2>Всичко за сградата на едно място</h2>
    <div class="builders-cards builders-offer">${OFFER.map(([title, text]) => html`<div class="builders-card builders-card-static"><h3>${title}</h3><p>${text}</p></div>`)}</div>
  </section>

  <section id="how">
    <${Label} number="03" title="Как работи" />
    <h2>От чертежите до банера</h2>
    <ol class="builders-steps">${STEPS.map(([title, text], index) => html`<li class="builders-step"><b>0${index + 1}</b><div><h3>${title}</h3><p>${text}</p></div></li>`)}</ol>
  </section>

  <section>
    <${Label} number="04" title="Въпроси" />
    <h2>Често задавани въпроси</h2>
    <div class="builders-faq">${FAQ.map(([question, answer]) => html`<details><summary>${question}</summary><p>${answer}</p></details>`)}</div>
  </section>

  <section id="contact">
    <${Label} number="05" title="Контакти" />
    <h2>Искате да публикуваме вашата сграда?</h2>
    <p class="lead">Изпратете имейл или се обадете директно.</p>
    <div class="builders-contact">
      <div class="builders-direct">
        <a href=${'mailto:' + CONTACT.email}><span class="meta">Имейл</span><b>${CONTACT.email}</b></a>
        <a href=${'tel:' + CONTACT.phone.replace(/\s/g, '')}><span class="meta">Телефон</span><b>${CONTACT.phone}</b></a>
      </div>
    </div>
  </section>`;

export const renderBuilders = (root, _index) => {
  if (_index) INDEX = _index;
  mount(root, BuildersPage);
}






/*
 * * * * * * * * * * * * * BUILDING - СГРАДА * * * * * * * * * * * * *
 */






/* building */
const FREE = 1;                       // status: 1 = свободен, всичко друго = продаден
const BUILDINGS_PATH = 'sgrada';
let slug = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '').replace(/\.html$/, '');
let INDEX = '';
const buildingData = signal(null);    // данните на отворената сграда
const loadError = signal('');
const floorFile = signal('');         // '' = фасада, иначе файлът на етажа
const selectedUnitId = signal('');    // id на избран обект
const routeHash = signal(location.hash.replace(/^#/, ''));
const hoveredId = signal('');
const galleryIndex = signal(-1);      // индекс в галерията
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
  scrollToTop();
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
  resetZoom('facade');
  floorFile.value = ''; selectedUnitId.value = '';
  syncHash('facade-' + facadeIndex.value);
  scrollTo({ top: 0, behavior: motionAllowed() ? 'smooth' : 'auto' });
};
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
            ${units.map((unit) => {
              const points = pointsAttr(polygonPoints(file, unit));
              const clipId = 'clip-' + unit.id;
              return html`<clipPath id=${clipId}><polygon points=${points} /></clipPath>
                <polygon class=${'building-polygon' + (unit.status === FREE ? ' building-free' : ' building-busy') + (hoveredId.value === unit.id ? ' is-active' : '') + (selectedUnitId.value === unit.id ? ' building-selected' : '')} points=${points} clip-path=${`url(#${clipId})`}
                  tabindex="0" role="button" aria-label=${`${unit.identifier}, ${statusOf(unit)}`} onClick=${clickPolygon(() => selectUnit(unit.id))} onKeyDown=${onActivateKey(() => selectUnit(unit.id))}
                  onPointerEnter=${pointHover(unit.id)} onPointerLeave=${pointHover('')} />`;
            })}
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
      ${hasManyFacades ? html`<div class="building-side-head"><h3>Избери етаж от снимката и вход със стрелките</h3><div class="building-side-nav">
        <button class="button" type="button" aria-label="Предишна фасада" onClick=${() => stepFacade(-1)}>←</button>
        <button class="button" type="button" aria-label="Следваща фасада" onClick=${() => stepFacade(1)}>→</button>
      </div></div>` : html`<h3>Избери етаж от снимката</h3>`}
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

const linkCopied = signal(false);
const shareUnit = async (title) => {
  const url = location.href;
  try {
    if (navigator.share) return await navigator.share({ title, url });
    await navigator.clipboard.writeText(url);
    linkCopied.value = true;
    setTimeout(() => (linkCopied.value = false), 2000);
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Копирай линка:', url);
  }
};

const PhoneIcon = () => html`<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const ShareIcon = () => html`<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 12v9h14v-9" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const HeartIcon = ({ filled }) => html`<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" fill=${filled ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2"/></svg>`;

const ApartmentSide = () => {
  const entry = allUnits.value[selectedUnitId.value];
  if (!entry) return html`<div class="building-side"><p class="meta">Няма такъв обект.</p></div>`;
  const unit = entry.unit;
  const floorList = floorsOnFacade(facades.value[facadeIndexFor(entry.file)] || '');
  const currentFloor = floorList.find((floor) => floor.file === entry.file);
  const units = (buildingData.value.shapes[entry.file]?.polygons || []).filter((item) => item.kind === 'unit');
  const favoriteKey = `${slug}#${unit.identifier}`;
  const floorNumber = unit.floor ?? currentFloor?.floor;
  const floorCount = floorList.filter((floor) => (floor.floor ?? 0) >= 1 && (!currentFloor?.entrance || floor.entrance === currentFloor.entrance)).length;
  const levelText = floorNumber == null ? '–' : (floorCount ? `${floorNumber} / ${floorCount}` : String(floorNumber));
  const rows = [['Тип', TYPES[unit.type] || unitLabel(unit)], ['Стаи', unit.rooms ?? '–'], ['Площ', unit.area ? `${unit.area} м²` : '–'], ['Етаж', levelText]];
  const phone = buildingData.value.phone;
  const favorite = isFavorite(favoriteKey);
  return html`<div class="building-side building-apt-side">
    <div class="building-side-head">
      <div class="building-apt-id">
        <div>
          <h3><span class=${unit.status === FREE ? 'building-available' : 'building-sold'}>${unitIdLabel(unit)}${currentFloor?.entrance ? ` · ${currentFloor.entrance}` : ''}</span></h3>
          <span class=${'status' + (unit.status === FREE ? '' : ' status-sold')}>${statusOf(unit)}</span>
        </div>
      </div>
      <button class="button button-outline" type="button" onClick=${() => openFloor(entry.file)}>← ${floorName(currentFloor?.floor ?? unit.floor)}</button>
    </div>
    <div class="building-facts">${rows.map(([label, value]) => html`<div key=${label}><small>${label}</small><b>${value}</b></div>`)}</div>
    <div class=${'building-apt-actions' + (unit.status === FREE ? '' : ' is-sold')}>
      <a class="button" href=${'tel:' + phone.replace(/\s/g, '')}><${PhoneIcon} />Обади се</a>
      <button class="button" type="button" onClick=${() => shareUnit(`${buildingData.value.title} ${unitIdLabel(unit)}`)}><${ShareIcon} />${linkCopied.value ? 'Копирано' : 'Сподели'}</button>
      <button class="button" type="button" aria-pressed=${favorite}
        onClick=${() => toggleFavorite(favoriteKey, { title: buildingData.value.title, type: unit.type, rooms: unit.rooms, floor: unit.floor, area: unit.area, entrance: currentFloor?.entrance })}>
        <${HeartIcon} filled=${favorite} />Любими</button>
    </div>
    <h3>Съседни имоти</h3>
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
    <div class="building-cta"><a class="button" href="/${INDEX}#start">Опитай отново →</a></div></div></section>`;
  if (!buildingData.value) return html`<section><p class="meta">Зареждане…</p></section>`;
  const showPlanView = planViewOpen.value;
  if (!showPlanView) return html`
    <${BuildingHome} />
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

export const renderBuilding = (root, _slug, _index) => {
  // override
  if (_slug) slug = _slug;
  if (_index) INDEX = _index;

  extraNav.value = () => html`<button type="button" aria-current=${!planViewOpen.value ? 'page' : undefined} onClick=${showBuilding}>За сградата</button>
        <button type="button" aria-current=${planViewOpen.value ? 'page' : undefined} onClick=${showPlan}>Разпределение</button>
        <button type="button" onClick=${() => { menuOpen.value = false; buildingGallery(); }}>Галерия</button>`;
  addEventListener('wheel', (event) => { if (event.ctrlKey || event.metaKey) event.preventDefault(); }, { passive: false });
  for (const type of ['gesturestart', 'gesturechange']) addEventListener(type, (event) => event.preventDefault(), { passive: false });
  addEventListener('resize', () => document.querySelectorAll('.building-viewer > .building-zoom').forEach((element) => { markZoomLayout(element); sizeFullscreen(element); }));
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
const BuildingHome = () => html`${(buildingData.value?.components || []).map((item) => {
  if (!buildingFilled(item)) return null;
  const View = buildingViews[item.arrangement];
  return View ? html`<${View} key=${item.id} item=${item} />` : null;
})}`;
