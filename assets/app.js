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
const form = { name: signal(''), building: signal(''), phone: signal('') };

/* ---------- utility ---------- */

export const toggleFavorite = (key, meta) => {
  if (favorites.value.includes(key)) favorites.value = favorites.value.filter((id) => id !== key);
  else { favorites.value = [...favorites.value, key]; favoriteMeta.value = { ...favoriteMeta.value, [key]: meta }; }
};
export const closePanel = () => { panel.value = ''; };
export const unitLabel = (unit) => (unit.type === 'apartment' ? (unit.rooms ? `${unit.rooms}-стаен` : 'Апартамент') : TYPES[unit.type] || unit.type);
export const unitIdLabel = (unit) => { return `# ${unit.identifier}` };

const toggleCompare = (key) => { compareIds.value = compareIds.value.includes(key) ? compareIds.value.filter((id) => id !== key) : compareIds.value.length < 3 ? [...compareIds.value, key] : compareIds.value; };

const projectMap = ([lng, lat]) => [(lng - 22) * 48, (44.5 - lat) * 60];
const mailto = () => {
  const body = `Име: ${form.name.value}\nСграда: ${form.building.value}\nТелефон: ${form.phone.value}`;
  return `mailto:${CONTACT.email}?subject=${encodeURIComponent('Заявка от строител')}&body=${encodeURIComponent(body)}`;
};
/* ---------- компоненти ---------- */

/* index, builders, building */
export const Label = ({ number, title }) => html`<div class="section-label">${number ? `${number} / ` : ''}${title}</div>`;

/* index, builders, building */
export const Nav = () => html`
  <nav>
    <a class="site-logo" href="/" aria-label="novasgrada.bg">novasgrada<i></i></a>
    <div class="nav-actions">
      <div id="menu" class=${'nav-links' + (menuOpen.value ? ' is-open' : '')} onClick=${() => (menuOpen.value = false)}>
        ${extraNav.value ? extraNav.value() : html`<a href="/#search">Търсене</a><a href="/#map">Карта</a><a href="/builders">За строители</a>`}</div>
      <button class="icon-btn" aria-label=${`Любими: ${favorites.value.length}`} onClick=${() => { panel.value = 'favs'; menuOpen.value = false; }}>♡ ${favorites.value.length}</button>
      <button class="icon-btn" aria-label="Смени темата" onClick=${() => (theme.value = theme.value === 'dark' ? 'light' : 'dark')}>◐</button>
      <button class="icon-btn nav-burger" aria-label="Меню" aria-expanded=${menuOpen.value} aria-controls="menu" onClick=${() => (menuOpen.value = !menuOpen.value)}>${menuOpen.value ? '✕' : '☰'}</button>
    </div>
  </nav>`;

export const Footer = () => html`
  <footer>
    <div><a class="site-logo" href="/">novasgrada<i></i></a><div class="meta" style="margin-top:8px">Дигитални чертежи за нови сгради.</div></div>
    <div class="meta"><a href="/#start">Намери сграда</a> · <a href="/builders">За строители</a> · © 2027</div>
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
      ${!items.length ? html`<p class="lead">Още няма любими. Натисни ♡ до обект в търсачката или в сграда.</p>` : html`
        <ul class="fav-list">${items.map((item) => html`<li>
          <a href=${'/' + item.key}><b>${item.title}</b><span class="meta">${item.stale ? 'Вече не е свободен' : `${unitLabel(item.meta)} · ет. ${item.meta.floor ?? '–'} · ${unitIdLabel({ identifier: item.identifier })}${item.meta.area ? ' · ' + item.meta.area + ' м²' : ''}`}</span></a>
          <button class="filter-chip filter-chip-small" aria-pressed=${compareIds.value.includes(item.key)} onClick=${() => toggleCompare(item.key)}>Сравни</button>
          <button class="icon-btn" aria-label="Премахни" onClick=${() => { toggleFavorite(item.key); compareIds.value = compareIds.value.filter((id) => id !== item.key); }}>✕</button></li>`)}</ul>
        ${comparedItems.length > 1 ? html`<table class="compare-table"><tbody>${rows.map(([label, read]) => html`<tr><th scope="row">${label}</th>${comparedItems.map((item) => html`<td>${read(item.meta)}</td>`)}</tr>`)}</tbody></table>`
          : html`<p class="meta" style="margin-top:16px">Избери 2 или 3 обекта и ги сравни един до друг.</p>`}`}
    </aside>`;
  };

const Shell = ({ children }) => html`<${Nav} /><main>${children}</main><${Footer} /><${FavoritesPanel} />
  <div class=${'overlay-scrim' + (panel.value ? ' is-visible' : '')} onClick=${closePanel}></div>`;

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
const MapSection = () => {
  const city = cities.find((item) => item.name === mapCity.value);
  const cityBuildings = buildings.value.filter((building) => building.city === mapCity.value);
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
          ${cities.map((item) => { const [x, y] = projectMap([item.lng, item.lat]); return html`<g class="index-map-point" tabindex="0" onClick=${() => (mapCity.value = item.name)}>
            <circle class="index-map-pulse" cx=${x} cy=${y} r="5" fill="var(--acfill)" /><circle cx=${x} cy=${y} r="5" fill="var(--acfill)" stroke="var(--ac)" />
            <text x=${x + (item.dx ?? 9)} y=${y + (item.dy ?? 3)} text-anchor=${item.anchor || 'start'} font-size="10" fill="var(--tx2)" font-family="JetBrains Mono,monospace">${item.name}</text></g>`; })}</svg>`
        : html`<svg viewBox="0 0 320 200" role="img" aria-label=${'Схема на ' + city.name}>
          <path class="index-svg-grid" d="M0 50H320M0 100H320M0 150H320M80 0V200M160 0V200M240 0V200M0 167L320 33" />
          ${cityBuildings.filter((building) => Number.isFinite(building.lat) && Number.isFinite(building.lng)).map((building) => { const [x, y] = cityPosition(building); return html`<g class="index-map-point" tabindex="0" onClick=${() => (mapBuilding.value = building.slug)}>
            <circle cx=${x} cy=${y} r=${building.slug === mapBuilding.value ? 9 : 6} fill="var(--acfill)" stroke="var(--ac)" stroke-width="2" /></g>`; })}</svg>`}
      </div>
      <div class="index-map-side">
        ${city && html`<div class="index-city-row"><h3 class="index-city-title">${city.name}</h3><button class="button button-outline" onClick=${() => { mapCity.value = ''; mapBuilding.value = ''; }}>← Цяла България</button></div>`}
        ${!city ? cities.map((item) => html`<button class="index-city" onClick=${() => (mapCity.value = item.name)}><strong>${item.name}</strong>
          <span class="meta">${buildings.value.filter((building) => building.city === item.name).length} сгради →</span></button>`)
        : cityBuildings.map((building) => building.slug === mapBuilding.value
          ? html`<a class="button" href=${'/' + building.slug}><strong>${building.title} →</strong><span class="meta">${building.units.length} свободни</span></a>`
          : html`<button class="index-city" onClick=${() => (mapBuilding.value = building.slug)}><strong>${building.title}</strong><span class="meta">${building.units.length} свободни</span></button>`)}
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
          ${units.map((unit) => html`<div class="index-result-row"><a href=${`/${building.slug}#${unit.identifier}`}><span>${unitLabel(unit)} · ет. ${unit.floor} · ${unitIdLabel(unit)}</span>${Number.isFinite(unit.area) ? html`<span>${unit.area} м²</span>` : null}</a>
            <button class="heart-btn" aria-label="Любим" aria-pressed=${favorites.value.includes(building.slug + '#' + unit.identifier)} onClick=${() => toggleFavorite(building.slug + '#' + unit.identifier, { title: building.title, type: unit.type, rooms: unit.rooms, floor: unit.floor, area: unit.area })}>♡</button></div>`)}</div>`)}
        ${!resultCount.value && html`<p class="lead">Няма свободни обекти с тези филтри. Разшири квадратурата или избери друг град.</p>`}
      </div>
    </div>
  </section>`;

/* index */
const Why = () => html`
  <section>
    <${Label} number="06" title="Защо цифрово" />
    <h2>По-малко обаждания, повече яснота.</h2>
    <div class="index-benefits">
      ${[['Реален статус', 'Виж кои обекти са свободни, без да се обаждаш.'], ['Разгледай от разстояние', 'Виж чертежа на всеки апартамент, преди да отидеш на място.'], ['Сравни обекти', 'Запази в любими и ги сравни един до друг.'], ['Винаги актуално', 'Данните идват директно от строителя, не от стара брошура.']]
        .map(([title, text]) => html`<div class="index-card index-card-static"><h3>${title}</h3><p>${text}</p></div>`)}
    </div>
  </section>`;

/* index */
const BuildersPitch = () => html`
  <section class="dark" id="builders">
    <${Label} number="07" title="За строители" />
    <h2>Вашата сграда заслужава повече от снимка.</h2>
    <p class="lead">Интерактивна фасада, етажно разпределение и статус на обектите, достъпни на един адрес.</p>
    <div class="index-url">novasgrada.bg/име</div><br />
    <a class="button" href="/builders">Вижте какво предлагаме →</a>
  </section>`;

/* index */
const Home = () => html`<${Hero} /><${Recent} /><${How} /><${MapSection} /><${Search} /><${Why} /><${BuildersPitch} />`;

export const renderApp = (root) => mount(root, Home);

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
      <div class="builders-samples"><span>Примерни сгради</span><a class="button button-outline" href="/primer">1</a><a class="button button-outline" href="/primer2">2</a><a class="button button-outline" href="/primer3">3</a></div>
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

  <section class="dark" id="contact">
    <${Label} number="05" title="Контакти" />
    <h2>Свържете се с нас да публикуваме вашата сграда.</h2>
    <p class="lead">Оставете данни или се обадете директно.</p>
    <div class="builders-contact">
      <div class="builders-fields">
        <label>Имена<input value=${form.name.value} onInput=${(event) => (form.name.value = event.target.value)} autocomplete="name" /></label>
        <label>Сграда<input value=${form.building.value} onInput=${(event) => (form.building.value = event.target.value)} /></label>
        <label>Телефон<input type="tel" value=${form.phone.value} onInput=${(event) => (form.phone.value = event.target.value)} autocomplete="tel" /></label>
        <a class="button" href=${mailto()}>Изпрати заявка →</a>
      </div>
      <div class="builders-direct">
        <a href=${'tel:' + CONTACT.phone.replace(/\s/g, '')}><span class="meta">Телефон</span><b>${CONTACT.phone}</b></a>
        <a href=${'mailto:' + CONTACT.email}><span class="meta">Имейл</span><b>${CONTACT.email}</b></a>
      </div>
    </div>
  </section>`;

export const renderBuilders = (root) => mount(root, BuildersPage);
