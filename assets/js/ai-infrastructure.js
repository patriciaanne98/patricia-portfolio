'use strict';

/* ==========================================================
   THE AI LAND RUSH
   An interactive guide to the buildings behind AI.

   Data: Epoch AI "AI Data Centers" (CC BY 4.0), imported into
   SQLite and exported to results.json + locations.json.
========================================================== */

/* ---------- SETTINGS ---------- */

const BASE = '../database/ai-infrastructure/';
const WORLD_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';
const TODAY = '2026-11-29';            // research cutoff
const HOME_MWH_PER_YEAR = 10.5;        // ≈ 10,500 kWh, a typical U.S. home per year
const DEFAULT_LOAD = 80;               // % of capacity assumed in use

/* ---------- SMALL HELPERS ---------- */

const $ = id => document.getElementById(id);

const fmt = (value, decimals = 0) =>
  Number(value || 0).toLocaleString('en-US', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0
  });

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

// Round big counts to the nearest thousand for readability.
const fmtK = n => fmt(Math.round((Number(n) || 0) / 1000) * 1000);

const sum = (list, key) =>
  list.reduce((total, item) => total + (Number(item[key]) || 0), 0);

// Turn MW of capacity into "homes" for a year at a given load.
const hasPower = c => Number(c.power_mw) > 0;

const homesFor = (mw, loadPct = DEFAULT_LOAD) =>
  (mw * (loadPct / 100) * 8760) / HOME_MWH_PER_YEAR;

const friendlyDate = iso => {
  if (!iso) return 'Not recorded';
  const [y, m] = iso.split('-');
  return new Date(Number(y), Number(m) - 1, 1)
    .toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
};

/* ---------- STATE ---------- */

let D;                 // raw tables from results.json
let centers = [];      // one joined object per data center
let locations = {};    // center_id -> { latitude, longitude, accuracy }
let selected = null;
let currentTab = 'map';
let timer = null;

let filters = { q: '', country: '', company: '' };

// Colors for the biggest owners; everyone else is grey.
let ownerColors = {};
const PALETTE = ['#f2b15c', '#7cc7d6', '#c69cf2', '#f28b82', '#9ed99a', '#f4d35e'];
const OTHER_COLOR = '#8d9aa6';

/* ---------- DATA HELPERS ---------- */

const namesFor = (center, role) =>
  center.roles.filter(r => r.role === role).map(r => r.name);

const listFor = (center, role) => {
  const items = center.roles
    .filter(r => r.role === role)
    .map(r => r.name + (r.confidence && r.confidence !== 'confident'
      ? ` (${r.confidence})` : ''));
  return items.length ? items.join(', ') : 'Not recorded';
};

const ownerOf = center => namesFor(center, 'Owner')[0] || 'Not recorded';

const colorOf = center => ownerColors[ownerOf(center)] || OTHER_COLOR;

// "5420 Tulane Rd, Memphis, TN 38109" -> "Memphis, TN"
function placeOf(center) {
  const parts = (center.address || '').split(',').map(s => s.trim()).filter(Boolean);
  if (center.country === 'United States' && parts.length >= 2) {
    const state = parts[parts.length - 1].split(' ')[0];
    const city = parts[parts.length - 2];
    return `${city}, ${state}`;
  }
  if (parts.length >= 2) return `${parts[parts.length - 2]}, ${center.country}`;
  if (center.country === 'United States') return 'the United States';
  return center.country || 'Location not recorded';
}

function stateOf(center) {
  if (center.country !== 'United States') return null;
  const parts = (center.address || '').split(',').map(s => s.trim());
  const last = parts[parts.length - 1] || '';
  const code = last.split(' ')[0];
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

// Two-letter codes -> full names, so people can search "Texas" as well as "TX".
const STATE_NAMES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };

const locationOf = center => {
  const loc = locations[center.center_id];
  if (!loc || loc.latitude == null || loc.longitude == null) return null;
  return loc;
};

const isApproximate = center => {
  const loc = locationOf(center);
  return !loc || !['building', 'place'].includes(loc.accuracy);
};

function firstOperational(center) {
  return center.history.find(h =>
    h.observation_date <= TODAY && Number(h.buildings_operational) > 0);
}

function filtered() {
  const q = filters.q.trim().toLowerCase();
  return centers.filter(c => {
    if (filters.country && c.country !== filters.country) return false;
    if (filters.company && !c.roles.some(r => r.name === filters.company)) return false;
    if (!q) return true;
    return [c.center_name, c.address, c.country, STATE_NAMES[stateOf(c)] || '', ...c.roles.map(r => r.name), ...c.chips]
      .join(' ').toLowerCase().includes(q);
  });
}

// One plain-English sentence about a facility.
function storyOf(c) {
  const users = namesFor(c, 'User').filter(u => u !== ownerOf(c));
  const usedBy = users.length
    ? ` It is used by ${users.slice(0, 3).join(', ')}${users.length > 3 ? ' and others' : ''}.`
    : '';
  if (!hasPower(c)) {
    return `${c.center_name} is in ${placeOf(c)} and is owned by ${ownerOf(c)}.${usedBy} ` +
      `Its power hasn't been reported yet, usually because it's still planned or in early construction.`;
  }
  return `${c.center_name} is in ${placeOf(c)} and is owned by ${ownerOf(c)}.${usedBy} ` +
    `At about ${fmt(c.power_mw)} MW, running at ${DEFAULT_LOAD}% for a year, it would use ` +
    `roughly as much electricity as ${fmtK(homesFor(c.power_mw))} U.S. homes.`;
}

/* ==========================================================
   INTRO: headline numbers, takeaways, how to read the page
========================================================== */

/* ---------- count-up animation for the headline numbers ---------- */

function countUp(root) {
  const els = root.querySelectorAll('[data-to]');
  const write = (el, v) => {
    const d = Number(el.dataset.decimals);
    el.textContent = v.toLocaleString('en-US', {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    }) + el.dataset.suffix;
  };

  // people who turn off motion in their settings just see the final numbers
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    els.forEach(el => write(el, Number(el.dataset.to)));
    return;
  }

  const run = el => {
    const end = Number(el.dataset.to);
    const start = performance.now();
    const duration = 1600;
    const step = now => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);   // fast start, gentle finish
      write(el, end * eased);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  // only start when the numbers are actually on screen
  const watcher = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        run(entry.target);
        watcher.unobserve(entry.target);
      }
    });
  }, { threshold: 0.4 });

  els.forEach(el => watcher.observe(el));
}


function renderIntro() {
  const totalMW = sum(centers, 'power_mw');
  const usMW = sum(centers.filter(c => c.country === 'United States'), 'power_mw');
  const countries = new Set(centers.map(c => c.country)).size;
  const biggest = [...centers].sort((a, b) => b.power_mw - a.power_mw)[0];

  const ownerMW = {};
  centers.forEach(c => { ownerMW[ownerOf(c)] = (ownerMW[ownerOf(c)] || 0) + Number(c.power_mw || 0); });
  const [topOwner, topOwnerMW] = Object.entries(ownerMW)
    .filter(([n]) => n !== 'Not recorded').sort((a, b) => b[1] - a[1])[0] || ['—', 0];

  const stateCount = {};
  centers.forEach(c => { const s = stateOf(c); if (s) stateCount[s] = (stateCount[s] || 0) + 1; });
  const [topState, topStateN] = Object.entries(stateCount).sort((a, b) => b[1] - a[1])[0] || ['—', 0];

  const rentedOut = centers.filter(c => namesFor(c, 'User').some(u => u !== ownerOf(c))).length;

   if ($('stats')) {
    const tiles = [
      [centers.length, 0, '', 'AI data centers tracked'],
      [totalMW / 1000, 1, ' GW', 'combined power capacity'],
      [homesFor(totalMW) / 1e6, 1, 'M', `homes' worth of electricity per year (at ${DEFAULT_LOAD}% load)`],
      [countries, 0, '', 'countries']
    ];
    $('stats').innerHTML = tiles.map(([value, decimals, suffix, label]) => `
      <div>
        <strong data-to="${value}" data-decimals="${decimals}" data-suffix="${suffix}">0${suffix}</strong>
        <small>${label}</small>
      </div>`).join('');
    countUp($('stats'));
  }

  let guide = $('ai-guide');
  if (!guide) {
    guide = document.createElement('div');
    guide.id = 'ai-guide';
    const tabs = document.querySelector('.ai-tabs');
    tabs.parentNode.insertBefore(guide, tabs);
  }

  guide.innerHTML = `
    <p class="ai-kicker">START HERE</p>
    <h2>AI isn't just software. It lives in giant buildings.</h2>
    <p class="ai-lead">Every chatbot answer runs on chips inside a data center that needs land,
      money and a huge amount of electricity. This page maps ${centers.length} of the
      biggest AI data centers and shows who owns them, who uses them and how much power they need.</p>

    <div class="ai-takeaways">
      <article>
        <span>01 · WHERE</span>
        <p><strong>${fmt(usMW / totalMW * 100)}%</strong>
        of the tracked power is in the United States.
        ${topState !== '—' ? `${STATE_NAMES[topState] || topState} has the most sites, with ${topStateN}.` : ''}</p>
      </article>
      <article>
        <span>02 · WHO</span>
        <p><strong>${esc(topOwner)}</strong>
        owns the most power, about ${fmt(topOwnerMW)} MW. At ${rentedOut} sites, the AI running
        inside belongs to a different company than the building.</p>
      </article>
      <article>
        <span>03 · HOW BIG</span>
        <p><strong>${esc(biggest.center_name)}</strong>
        is the largest site at about ${fmt(biggest.power_mw)} MW, enough electricity for
        roughly ${fmtK(homesFor(biggest.power_mw))} homes.</p>
      </article>
    </div>

    <details class="ai-glossary">
      <summary>Quick glossary: MW, H100s, owner vs. user</summary>
      <dl>
        <dt>MW (megawatt)</dt>
        <dd>How much power a site can draw at once. Think of it like the size of a pipe.
          1 MW running for a year is about the electricity of 800 homes.</dd>
        <dt>MWh (megawatt-hour)</dt>
        <dd>Power used over time, like water that actually flowed through the pipe.</dd>
        <dt>H100 equivalents</dt>
        <dd>A way to compare computing power. It counts how many NVIDIA H100 chips
          the site's chips are worth.</dd>
        <dt>Owner vs. user</dt>
        <dd>The owner controls the building. The user is the AI company whose models
          run there. They're often different companies.</dd>
        <dt>Estimates</dt>
        <dd>Power, cost and chip numbers are Epoch AI estimates, not meter readings.
          Cost is calculated from power, so we don't compare sites on cost.</dd>
      </dl>
    </details>
  `;
}

/* ==========================================================
   SHARED CONTROLS
========================================================== */

// Companies that appear most often (any role) – used for quick filter chips.
function topCompanies(n = 8) {
  const count = {};
  centers.forEach(c => new Set(c.roles.map(r => r.name)).forEach(name => {
    count[name] = (count[name] || 0) + 1;
  }));
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name]) => name);
}

// Search ideas built from the real data so they always return results.
function searchIdeas() {
  const ideas = [];
  const stateCount = {};
  centers.forEach(c => { const s = stateOf(c); if (s) stateCount[s] = (stateCount[s] || 0) + 1; });
  const topState = Object.entries(stateCount).sort((a, b) => b[1] - a[1])[0];
  if (topState) ideas.push(STATE_NAMES[topState[0]] || topState[0]);
  const chipCount = {};
  centers.forEach(c => c.chips.forEach(ch => { chipCount[ch] = (chipCount[ch] || 0) + 1; }));
  Object.entries(chipCount).sort((a, b) => b[1] - a[1]).slice(0, 2).forEach(([ch]) => ideas.push(ch));
  const abroad = centers.find(c => c.country && c.country !== 'United States');
  if (abroad) ideas.push(abroad.country);
  return [...new Set(ideas)].slice(0, 4);
}

function controlsHTML() {
  const quick = topCompanies();
  if (filters.company && !quick.includes(filters.company)) quick.unshift(filters.company);
  return `
    <div class="ai-filter-box">
      <div class="ai-search-row" role="search">
        <label class="ai-field ai-field-grow">
          <span>Search</span>
          <input id="search" type="search" autocomplete="off"
            placeholder="Type a data center, city, state, country, company or chip"
            value="${esc(filters.q)}">
        </label>
        <button type="button" class="ai-clear" id="clearFilters">Clear all</button>
      </div>
      <p class="ai-ideas"><span>Try:</span>
        ${searchIdeas().map(t => `<button type="button" class="ai-chip ai-chip-soft" data-idea="${esc(t)}">${esc(t)}</button>`).join('')}
      </p>
      <div class="ai-chip-row" role="group" aria-label="Filter by company">
        <span class="ai-chip-label">Company</span>
        <button type="button" class="ai-chip ${filters.company ? '' : 'active'}" data-co="">All</button>
        ${quick.map(name => `
          <button type="button" class="ai-chip ${name === filters.company ? 'active' : ''}" data-co="${esc(name)}">
            ${ownerColors[name] ? `<i style="background:${ownerColors[name]}"></i>` : ''}${esc(name)}
          </button>`).join('')}
      </div>
    </div>
  `;
}

function bindControls(onChange) {
  const input = $('search');
  const syncChips = () => document.querySelectorAll('[data-co]').forEach(b =>
    b.classList.toggle('active', b.dataset.co === filters.company));

  input.addEventListener('input', e => { filters.q = e.target.value; onChange(); });
  document.querySelectorAll('[data-idea]').forEach(b => {
    b.onclick = () => { filters.q = b.dataset.idea; input.value = filters.q; onChange(); };
  });
  document.querySelectorAll('[data-co]').forEach(b => {
    b.onclick = () => { filters.company = b.dataset.co; syncChips(); onChange(); };
  });
  $('clearFilters').addEventListener('click', () => {
    filters = { q: '', country: '', company: '' };
    input.value = '';
    syncChips();
    onChange();
  });
}

function tabIntro(question, howToRead) {
  return `
    <header class="ai-tab-intro">
      <h3>${question}</h3>
      <p>${howToRead}</p>
    </header>
  `;
}

/* ---------- facility card (used by map + data tab) ---------- */

function profileHTML(c) {
  if (!c) return '<p class="ai-empty">No facility matches these filters. Try clearing them.</p>';
  const first = firstOperational(c);
  return `
    <article class="ai-profile">
      <p class="ai-kicker">SELECTED FACILITY</p>
      <h3>${esc(c.center_name)}</h3>
      <p class="ai-place">${esc(c.address || placeOf(c))}</p>

      <p class="ai-story">${esc(storyOf(c))}</p>

      <div class="ai-profile-stats">
        <div><strong>${hasPower(c) ? `${fmt(c.power_mw)} MW` : '<em class="ai-na">Not reported</em>'}</strong><span>power capacity</span></div>
        <div><strong>${hasPower(c) ? fmtK(homesFor(c.power_mw)) : '<em class="ai-na">Not reported</em>'}</strong><span>homes' worth of electricity per year</span></div>
        <div><strong>${c.h100_equivalents > 0 ? `${fmt(c.h100_equivalents / 1000)}K` : '<em class="ai-na">Not reported</em>'}</strong><span>H100-equivalent chips</span></div>
        <div><strong>${c.capital_cost_billions > 0 ? `$${fmt(c.capital_cost_billions, 1)}B` : '<em class="ai-na">Not reported</em>'}</strong><span>estimated cost (2025 USD)</span></div>
      </div>

      <dl class="ai-profile-list">
        <div><dt>Owner</dt><dd>${esc(listFor(c, 'Owner'))}</dd></div>
        <div><dt>Used by</dt><dd>${esc(listFor(c, 'User'))}</dd></div>
        <div><dt>Chips</dt><dd>${esc(c.chips.join(', ') || 'Not recorded')}</dd></div>
        <div><dt>First building running</dt><dd>${first ? friendlyDate(first.observation_date) : 'Not recorded'}</dd></div>
        <div><dt>Investors</dt><dd>${esc(listFor(c, 'Investor'))}</dd></div>
        <div><dt>Built by</dt><dd>${esc(listFor(c, 'Construction'))}</dd></div>
        <div><dt>Power supplied by</dt><dd>${esc(listFor(c, 'Energy'))}</dd></div>
        <div><dt>Map location</dt><dd>${isApproximate(c) ? 'Approximate (city or region)' : 'Address-level estimate'}</dd></div>
      </dl>

      <p class="ai-links">
        <a target="_blank" rel="noopener noreferrer"
          href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((c.address || c.center_name) + ' ' + (c.country || ''))}">
          See it on Google Maps ↗</a>
        <button type="button" class="ai-link-btn" data-energy="${c.center_id}">Calculate its electricity →</button>
      </p>
    </article>
  `;
}

function bindProfileButtons(root) {
  root.querySelectorAll('[data-energy]').forEach(btn => {
    btn.onclick = () => {
      selected = centers.find(c => c.center_id === Number(btn.dataset.energy));
      show('energy');
    };
  });
}

/* ==========================================================
   TAB 1 — MAP: "Where are AI data centers?"
========================================================== */

let worldData = null;

async function renderMap() {
  const panel = $('panel');

  const topOwners = Object.keys(ownerColors);
  const sizeSteps = [100, 500, 1000];

  panel.innerHTML = `
    ${tabIntro('Where are AI data centers being built?',
      'Each circle is one data center. <strong>Bigger circles use more power.</strong> ' +
      'Color shows who owns it. Hover or tap a circle for details, and scroll or use + / − to zoom.')}

    ${controlsHTML()}

    <div class="ai-map-wrap">
      <div class="ai-map-views" role="group" aria-label="Map view">
        <button type="button" data-view="world" class="active">World</button>
        <button type="button" data-view="us">United States</button>
        <button type="button" data-view="europe">Europe</button>
        <button type="button" data-view="asia">Asia</button>
      </div>
      <div id="ai-map" class="ai-map" aria-label="Map of AI data centers"></div>
      <div id="ai-tip" class="ai-tip" hidden></div>
      <div class="ai-zoom">
        <button type="button" id="zoomIn" aria-label="Zoom in">+</button>
        <button type="button" id="zoomOut" aria-label="Zoom out">−</button>
      </div>
    </div>

    <div class="ai-legend">
      <div>
        <span class="ai-legend-title">OWNER</span>
        ${topOwners.map(o => `<span class="ai-key"><i style="background:${ownerColors[o]}"></i>${esc(o)}</span>`).join('')}
        <span class="ai-key"><i style="background:${OTHER_COLOR}"></i>Other</span>
      </div>
      <div>
        <span class="ai-legend-title">SIZE = POWER</span>
        ${sizeSteps.map(mw => `<span class="ai-key"><i class="ai-size" data-mw="${mw}"></i>${fmt(mw)} MW</span>`).join('')}
        <span class="ai-key"><i class="ai-dashed"></i>Dashed = approximate location</span>
      </div>
    </div>

    <p id="ai-map-count" class="ai-note" aria-live="polite"></p>

    <div id="ai-map-profile"></div>

    <section class="ai-ranking">
      <h4>Biggest sites in your current view</h4>
      <ol id="ai-top-list"></ol>
    </section>
  `;

  if (typeof d3 === 'undefined' || typeof topojson === 'undefined') {
    $('ai-map').innerHTML = '<p class="ai-empty">The map library didn\'t load. Check that d3 and topojson are included on the page.</p>';
    return;
  }

  try {
    if (!worldData) {
      const res = await fetch(WORLD_URL);
      if (!res.ok) throw new Error('World map unavailable');
      worldData = await res.json();
    }
  } catch (err) {
    $('ai-map').innerHTML = `<p class="ai-empty">${esc(err.message)}. The list below still works.</p>`;
  }

  const W = 1000, H = 520;
  const svg = d3.select('#ai-map').append('svg')
    .attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img')
    .attr('aria-label', 'World map of AI data centers');

  const layer = svg.append('g');
  const projection = d3.geoNaturalEarth1().fitExtent([[10, 10], [W - 10, H - 10]], { type: 'Sphere' });
  const path = d3.geoPath(projection);

  let land = [];
  if (worldData) {
    land = topojson.feature(worldData, worldData.objects.countries).features;
    layer.append('path').attr('class', 'ai-sphere').attr('d', path({ type: 'Sphere' }));
    layer.append('g').selectAll('path').data(land).join('path')
      .attr('class', 'ai-land').attr('d', path);
  }

  const dots = layer.append('g');
  const maxMW = d3.max(centers, c => Number(c.power_mw) || 0) || 1;
  const radius = d3.scaleSqrt().domain([0, maxMW]).range([4, 18]);

  // size legend uses the same scale
  document.querySelectorAll('.ai-size').forEach(el => {
    const d = radius(Number(el.dataset.mw)) * 2 * 0.6;
    el.style.width = el.style.height = `${Math.max(6, d)}px`;
  });

  let k = 1;
  const zoom = d3.zoom().scaleExtent([1, 12])
    .translateExtent([[0, 0], [W, H]])
    .on('zoom', event => {
      k = event.transform.k;
      layer.attr('transform', event.transform);
      // keep circles the same size on screen while zoomed, so overlaps separate
      dots.selectAll('circle')
        .attr('r', c => radius(c.power_mw) / k);
      hideTip();
      renderTopList();
    });
  svg.call(zoom);

  $('zoomIn').onclick = () => svg.transition().duration(400).call(zoom.scaleBy, 1.6);
  $('zoomOut').onclick = () => svg.transition().duration(400).call(zoom.scaleBy, 1 / 1.6);

  // Named regions as [west, south, east, north] in degrees
  const views = {
    world: null,
    us: [-125, 24, -66, 50],
    europe: [-12, 35, 32, 66],
    asia: [60, -10, 150, 50]
  };

  function zoomToBox(box) {
    if (!box) {
      svg.transition().duration(700).call(zoom.transform, d3.zoomIdentity);
      return;
    }
    const [[x0, y0], [x1, y1]] = [projection([box[0], box[3]]), projection([box[2], box[1]])];
    const scale = Math.min(12, 0.92 / Math.max((x1 - x0) / W, (y1 - y0) / H));
    const t = d3.zoomIdentity
      .translate(W / 2, H / 2).scale(scale)
      .translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svg.transition().duration(700).call(zoom.transform, t);
  }

  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b === btn));
      zoomToBox(views[btn.dataset.view]);
    };
  });

  /* tooltip that follows the cursor */
  const tip = $('ai-tip');
  const wrap = document.querySelector('.ai-map-wrap');

  function showTip(event, c) {
    tip.hidden = false;
    tip.innerHTML = `
      <strong>${esc(c.center_name)}</strong>
      <span>${esc(placeOf(c))}</span>
      <span>Owner: ${esc(ownerOf(c))}</span>
      <span>${hasPower(c) ? `${fmt(c.power_mw)} MW · ≈ ${fmtK(homesFor(c.power_mw))} homes` : 'Power not reported yet'}</span>
      <em>Click for the full profile</em>
    `;
    const box = wrap.getBoundingClientRect();
    let x, y;
    if (event && event.clientX) {
      x = event.clientX - box.left + 14;
      y = event.clientY - box.top + 14;
    } else {
      const r = event.target.getBoundingClientRect();
      x = r.right - box.left + 8; y = r.top - box.top;
    }
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    if (x + tw > box.width - 8) x -= tw + 28;
    if (y + th > box.height - 8) y -= th + 28;
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  }
  function hideTip() { tip.hidden = true; }

  function select(c, pan = false) {
    selected = c;
    dots.selectAll('circle').classed('is-selected', d => d === c);
    $('ai-map-profile').innerHTML = profileHTML(c);
    bindProfileButtons($('ai-map-profile'));
    if (pan && c && locationOf(c)) {
      const [x, y] = projection([locationOf(c).longitude, locationOf(c).latitude]);
      const scale = Math.max(k, 4);
      svg.transition().duration(700).call(zoom.transform,
        d3.zoomIdentity.translate(W / 2, H / 2).scale(scale).translate(-x, -y));
    }
  }

  function inView(c) {
    const loc = locationOf(c);
    if (!loc) return false;
    const t = d3.zoomTransform(svg.node());
    const [x, y] = t.apply(projection([loc.longitude, loc.latitude]));
    return x >= 0 && x <= W && y >= 0 && y <= H;
  }

  function renderTopList() {
    const list = filtered().filter(inView)
      .sort((a, b) => b.power_mw - a.power_mw).slice(0, 5);
    $('ai-top-list').innerHTML = list.length
      ? list.map(c => `
          <li>
            <button type="button" data-pick="${c.center_id}">
              <i style="background:${colorOf(c)}"></i>
              <span class="ai-top-name">${esc(c.center_name)}</span>
              <span class="ai-top-meta">${esc(placeOf(c))} · ${esc(ownerOf(c))}</span>
              <strong>${hasPower(c) ? `${fmt(c.power_mw)} MW` : '—'}</strong>
            </button>
          </li>`).join('')
      : '<li class="ai-empty">No sites in this part of the map.</li>';
    document.querySelectorAll('[data-pick]').forEach(b => {
      b.onclick = () => select(centers.find(c => c.center_id === Number(b.dataset.pick)), true);
    });
  }

  function update() {
    const data = filtered();
    const mapped = data.filter(locationOf)
      .sort((a, b) => b.power_mw - a.power_mw);   // big first, small drawn on top

    dots.selectAll('circle')
      .data(mapped, c => c.center_id)
      .join('circle')
      .attr('cx', c => projection([locationOf(c).longitude, locationOf(c).latitude])[0])
      .attr('cy', c => projection([locationOf(c).longitude, locationOf(c).latitude])[1])
      .attr('r', c => radius(c.power_mw) / k)
      .attr('fill', colorOf)
      .attr('stroke-dasharray', c => isApproximate(c) ? '2 1.5' : null)
      .attr('tabindex', 0)
      .attr('role', 'button')
      .attr('aria-label', c => `${c.center_name}, ${placeOf(c)}, ${fmt(c.power_mw)} megawatts`)
      .classed('is-selected', c => c === selected)
      .on('mouseenter', (e, c) => showTip(e, c))
      .on('mousemove', (e, c) => showTip(e, c))
      .on('mouseleave', hideTip)
      .on('focus', (e, c) => showTip(e, c))
      .on('blur', hideTip)
      .on('click', (e, c) => { e.stopPropagation(); select(c); })
      .on('keydown', (e, c) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(c); }
      });

    const missing = data.length - mapped.length;
    $('ai-map-count').textContent =
      `Showing ${mapped.length} of ${centers.length} data centers on the map` +
      (missing ? ` · ${missing} matching site${missing > 1 ? 's have' : ' has'} no map location yet` : '') + '.';

    if (!data.includes(selected)) selected = data[0] || null;
    select(selected);
    renderTopList();
  }

  bindControls(update);
  update();
}

/* ==========================================================
   TAB 2 — COMPANIES: "Who is involved?"
========================================================== */

function renderCompanies() {
  const totalMW = sum(centers, 'power_mw');

  // 1. Share of power by owner
  const ownerMW = {};
  centers.forEach(c => { ownerMW[ownerOf(c)] = (ownerMW[ownerOf(c)] || 0) + c.power_mw; });
  const named = Object.keys(ownerColors);
  const otherMW = Object.entries(ownerMW)
    .filter(([n]) => !named.includes(n)).reduce((t, [, v]) => t + v, 0);
  const shares = [
    ...named.map(n => ({ name: n, mw: ownerMW[n] || 0, color: ownerColors[n] })),
    { name: 'Everyone else', mw: otherMW, color: OTHER_COLOR, other: true }
  ].filter(s => s.mw > 0);
  const pct = mw => (mw / totalMW) * 100;

  // 2. Which owners host each AI company
  const hosts = {};
  centers.forEach(c => {
    const owner = ownerOf(c);
    new Set(namesFor(c, 'User')).forEach(user => {
      hosts[user] = hosts[user] || { sites: 0, owners: {} };
      hosts[user].sites += 1;
      hosts[user].owners[owner] = (hosts[user].owners[owner] || 0) + 1;
    });
  });
  const topUsers = Object.entries(hosts).sort((a, b) => b[1].sites - a[1].sites).slice(0, 6);

  // 3. Simple ranked lists for builders and energy suppliers
  const ranked = role => {
    const count = {};
    centers.forEach(c => new Set(namesFor(c, role)).forEach(n => { count[n] = (count[n] || 0) + 1; }));
    return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 5);
  };
  const listHTML = rows => rows.length
    ? `<ol class="ai-simple-list">${rows.map(([name, n]) => `
        <li><button type="button" data-company="${esc(name)}">${esc(name)}</button>
        <span>${n} site${n > 1 ? 's' : ''}</span></li>`).join('')}</ol>`
    : '<p class="ai-empty">None recorded.</p>';

  const builders = ranked('Construction');
  const energy = ranked('Energy');
  const namedBuilders = centers.filter(c => namesFor(c, 'Construction').length).length;
  const namedEnergy = centers.filter(c => namesFor(c, 'Energy').length).length;

  $('panel').innerHTML = `
    ${tabIntro('Who is behind AI infrastructure?',
      'Four kinds of companies make an AI data center happen: an <strong>owner</strong> controls the building, ' +
      'an <strong>AI company</strong> runs its models inside, a <strong>builder</strong> constructs it and a ' +
      '<strong>utility</strong> supplies the power. Click any name to see its sites on the map.')}

    <section class="ai-card ai-who-block">
      <div class="ai-who-head">
        <h4>Who owns the power?</h4>
        <p class="ai-note">Share of all ${fmt(totalMW / 1000, 1)} GW tracked, by building owner.</p>
      </div>
      <div class="ai-share-bar" role="img"
        aria-label="${shares.map(s => `${s.name} ${fmt(pct(s.mw))}%`).join(', ')}">
        ${shares.map(s => `<span style="width:${pct(s.mw)}%;background:${s.color}"
          title="${esc(s.name)}: ${fmt(s.mw)} MW (${fmt(pct(s.mw))}%)"></span>`).join('')}
      </div>
      <ul class="ai-share-legend">
        ${shares.map(s => `
          <li>
            ${s.other ? `<span class="ai-share-name"><i style="background:${s.color}"></i>${esc(s.name)}</span>`
              : `<button type="button" data-company="${esc(s.name)}" class="ai-share-name"><i style="background:${s.color}"></i>${esc(s.name)}</button>`}
            <strong>${fmt(pct(s.mw))}%</strong>
            <span>${fmt(s.mw)} MW</span>
          </li>`).join('')}
      </ul>
    </section>

    <section class="ai-card ai-who-block">
      <div class="ai-who-head">
        <h4>Who uses whose buildings?</h4>
        <p class="ai-note">The biggest AI companies and the owners of the sites they run in. The dot color matches the owner.</p>
      </div>
      <div class="ai-host-table">
        ${topUsers.map(([user, v]) => `
          <div class="ai-host-row">
            <button type="button" class="ai-host-user" data-company="${esc(user)}">
              ${esc(user)}<small>${v.sites} site${v.sites > 1 ? 's' : ''}</small>
            </button>
            <div class="ai-host-owners">
              ${Object.entries(v.owners).sort((a, b) => b[1] - a[1]).map(([owner, n]) => `
                <span class="ai-host-chip">
                  <i style="background:${ownerColors[owner] || OTHER_COLOR}"></i>
                  ${owner === user ? 'Its own buildings' : esc(owner)}${n > 1 ? ` <b>×${n}</b>` : ''}
                </span>`).join('')}
            </div>
          </div>`).join('')}
      </div>
    </section>

    <div class="ai-two-col">
      <section class="ai-card">
        <h4>The builders</h4>
        <p class="ai-note">Named for ${namedBuilders} of ${centers.length} sites.</p>
        ${listHTML(builders)}
      </section>
      <section class="ai-card">
        <h4>The power suppliers</h4>
        <p class="ai-note">Named for ${namedEnergy} of ${centers.length} sites.</p>
        ${listHTML(energy)}
      </section>
    </div>

    <p class="ai-note">Only relationships recorded in the dataset are counted, so missing names
      don't mean nobody built or powers a site.</p>
  `;

  document.querySelectorAll('[data-company]').forEach(btn => {
    btn.onclick = () => {
      filters = { q: '', country: '', company: btn.dataset.company };
      show('map');
    };
  });
}

/* ==========================================================
   TAB 3 — ENERGY: "How much electricity is that?"
========================================================== */

function renderEnergy() {
  const sorted = [...centers].sort((a, b) => b.power_mw - a.power_mw);
  const start = selected && hasPower(selected) ? String(selected.center_id) : 'all';

  $('panel').innerHTML = `
    ${tabIntro('How much electricity does AI use?',
      'Choose a data center and how busy it is. We turn its power capacity into everyday terms: ' +
      'how many homes the same electricity could run for a year.')}

    <section class="ai-card ai-energy-controls">
      <label class="ai-field ai-field-grow">
        <span>1 · Pick a data center</span>
        <select id="facility">
          <option value="all">All ${centers.length} data centers combined</option>
          ${sorted.filter(hasPower).map(c => `<option value="${c.center_id}" ${String(c.center_id) === start ? 'selected' : ''}>
            ${esc(c.center_name)} (${fmt(c.power_mw)} MW)</option>`).join('')}
        </select>
        <span class="ai-quick">
          <button type="button" class="ai-chip ai-chip-soft" data-pickfac="${sorted[0].center_id}">Biggest site</button>
          <button type="button" class="ai-chip ai-chip-soft" data-pickfac="all">All sites</button>
        </span>
      </label>
      <label class="ai-field ai-field-slider" for="load">
        <span>2 · How busy is it? <strong id="loadValue"></strong></span>
        <input id="load" class="ai-range" type="range" min="10" max="100" step="5" value="${DEFAULT_LOAD}">
        <small class="ai-note">Most AI data centers run 70–90% of the time.</small>
      </label>
    </section>

    <div class="ai-energy-stats" id="energyStats" aria-live="polite"></div>

    <section class="ai-card">
      <h4>If this data center were a city…</h4>
      <p class="ai-compare-line" id="energyCompareLine"></p>
      <p class="ai-note">Each bar is a number of homes. The teal bar is the data center you picked.
        The grey bars are real cities, so you can picture the size.</p>
      <div class="ai-compare" id="energyCompare"></div>
    </section>

    <p class="ai-note">This is a rough estimate. It assumes a typical U.S. home uses about
      10,500 kWh of electricity a year. Companies don't publish how much power their data centers
      actually use, and the city home counts are rounded.</p>
  `;

  const cities = [
    ['Little Rock, AR', 90000],
    ['Austin, TX', 400000],
    ['Chicago, IL', 1100000],
    ['New York City', 3300000]
  ];

  function update() {
    const pick = $('facility').value;
    const site = pick === 'all' ? null : centers.find(c => String(c.center_id) === pick);
    const mw = site ? site.power_mw : sum(centers, 'power_mw');
    const load = Number($('load').value);
    const twh = mw * (load / 100) * 8760 / 1e6;
    const homes = homesFor(mw, load);

    $('loadValue').textContent = `${load}% of capacity`;

    $('energyStats').innerHTML = `
      <div class="ai-card ai-stat-card">
        <span>Power capacity</span>
        <strong>${fmt(mw)} MW</strong>
        <small>${site ? esc(site.center_name) : 'all sites combined'}</small>
      </div>
      <div class="ai-card ai-stat-card">
        <span>Electricity in a year</span>
        <strong>${fmt(twh, 2)} TWh</strong>
        <small>${fmt(mw)} MW × ${load}% × 8,760 hours</small>
      </div>
      <div class="ai-card ai-stat-card ai-stat-hero">
        <span>Same as about</span>
        <strong>${fmtK(homes)}</strong>
        <small>U.S. homes for a year</small>
      </div>
    `;

    // one plain sentence comparing the pick to the closest city
    const label = site ? site.center_name : `All ${centers.length} data centers together`;
    const below = cities.filter(([, h]) => h <= homes).at(-1);
    const above = cities.find(([, h]) => h > homes);
    let compare;
    if (below) {
      const times = homes / below[1];
      compare = times < 1.15
        ? `about the same as all the homes in ${below[0]}`
        : `about ${fmt(times, 1)}× all the homes in ${below[0]}`;
    } else {
      compare = `about ${fmt(homes / above[1] * 100)}% of all the homes in ${above[0]}`;
    }
    const line = $('energyCompareLine');
    if (line) {
      line.innerHTML =
        `<strong>${esc(label)}</strong> ${site ? 'uses' : 'use'} about as much electricity as ` +
        `<strong>${fmtK(homes)} homes</strong>. That's ${compare}.`;
    }

    const rows = [...cities.map(([name, h]) => ({ name, h })),
      { name: site ? site.center_name : 'All AI sites', h: homes, me: true }]
      .sort((a, b) => a.h - b.h);
    const max = Math.max(...rows.map(r => r.h));
    $('energyCompare').innerHTML = rows.map(r => `
      <div class="ai-compare-row ${r.me ? 'is-me' : ''}">
        <span class="ai-compare-name">${esc(r.name)}</span>
        <span class="ai-compare-track"><span style="width:${Math.max(1, r.h / max * 100)}%"></span></span>
        <span class="ai-compare-val">${fmtK(r.h)}</span>
      </div>`).join('');
  }

  $('facility').onchange = update;
  $('load').oninput = update;
  document.querySelectorAll('[data-pickfac]').forEach(b => {
    b.onclick = () => { $('facility').value = b.dataset.pickfac; update(); };
  });
  update();
}

/* ==========================================================
   TAB 4 — GROWTH: "How fast is it growing?"
========================================================== */

function renderGrowth() {
  const dates = [...new Set(D.timelines.map(t => t.observation_date))].filter(Boolean).sort();
  if (!dates.length) {
    $('panel').innerHTML = tabIntro('How fast is AI infrastructure growing?',
      'No timeline data was found in results.json.');
    return;
  }
  const todayIndex = Math.max(0, dates.findLastIndex(d => d <= TODAY));

  const powerAt = (c, date) => {
    const rec = c.history.filter(h => h.observation_date <= date &&
      h.power_mw !== null && h.power_mw !== '' && h.power_mw !== undefined).at(-1);
    return rec ? Number(rec.power_mw) : null;
  };

  $('panel').innerHTML = `
    ${tabIntro('How fast is AI infrastructure growing?',
      'Press play or drag the slider to travel through time. The bars show the ten biggest sites at each ' +
      'date. Dates after today are planned, not built yet.')}

    <section class="ai-card">
      <div class="ai-timeline-top">
        <button type="button" id="play" class="ai-btn">▶ Play</button>
        <div>
          <div id="growthDate" class="ai-big"></div>
          <span id="growthTag" class="ai-tag"></span>
        </div>
        <div class="ai-total">
          <strong id="growthTotal"></strong>
          <span>total tracked power</span>
        </div>
      </div>

      <input id="time" class="ai-range" type="range" aria-label="Timeline date"
        min="0" max="${dates.length - 1}" value="${todayIndex}">
      <div class="ai-range-ends"><span>${friendlyDate(dates[0])}</span><span>Today</span><span>${friendlyDate(dates.at(-1))}</span></div>

      <div id="bars" class="ai-bars"></div>
    </section>

    <p class="ai-note">Each site keeps its last known estimate until a newer one appears. Missing
      records aren't counted as zero, and dates aren't evenly spaced. These totals come from Epoch's
      timeline estimates, which include sites still being built, so they can be higher than the
      ${fmt(sum(centers, 'power_mw') / 1000, 1)} GW headline number.</p>
  `;

  // position "Today" label roughly where today falls
  const ends = document.querySelector('.ai-range-ends span:nth-child(2)');
  ends.style.left = `${todayIndex / Math.max(1, dates.length - 1) * 100}%`;

  function update() {
    const date = dates[Number($('time').value)];
    const future = date > TODAY;
    const values = centers.map(c => ({ c, mw: powerAt(c, date) })).filter(v => v.mw);
    const top = values.sort((a, b) => b.mw - a.mw).slice(0, 10);
    const max = Math.max(1, ...top.map(v => v.mw));

    $('growthDate').textContent = friendlyDate(date);
    $('growthTag').textContent = future ? 'Planned' : 'Built or under construction';
    $('growthTag').classList.toggle('is-future', future);
    $('growthTotal').textContent = `${fmt(sum(values, 'mw') / 1000, 1)} GW`;

    $('bars').innerHTML = top.map(({ c, mw }) => `
      <div class="ai-bar-row">
        <span class="ai-bar-label">${esc(c.center_name)} <small>${esc(ownerOf(c))}</small></span>
        <span class="ai-bar-track"><span style="width:${mw / max * 100}%; background:${colorOf(c)}"></span></span>
        <strong>${fmt(mw)} MW</strong>
      </div>`).join('') || '<p class="ai-empty">No sites recorded yet at this date.</p>';
  }

  function stop() {
    clearInterval(timer); timer = null;
    $('play').textContent = '▶ Play';
  }

  $('time').oninput = update;
  $('play').onclick = () => {
    if (timer) return stop();
    if (Number($('time').value) >= dates.length - 1) $('time').value = 0;
    $('play').textContent = '❚❚ Pause';
    timer = setInterval(() => {
      if (Number($('time').value) >= dates.length - 1) return stop();
      $('time').value = Number($('time').value) + 1;
      update();
    }, 250);
  };

  update();
}

/* ==========================================================
   TAB 5 — DATA: "Explore the database"
========================================================== */

function renderData() {
  $('panel').innerHTML = `
    ${tabIntro('Explore the database',
      'Every data center in one searchable table. Click a name to see its full profile.')}

    ${controlsHTML()}

    <div class="ai-split">
      <section class="ai-card">
        <p id="dataCount" class="ai-note"></p>
        <div class="ai-table-wrap">
          <table class="ai-table">
            <thead><tr><th>Data center</th><th>Owner</th><th>Used by</th><th class="num">Power</th></tr></thead>
            <tbody id="dataRows"></tbody>
          </table>
        </div>
      </section>
      <aside id="dataProfile"></aside>
    </div>

    <section class="ai-card ai-how">
      <h4>How the database is built</h4>
      <p>The original spreadsheet packs several companies into one cell (for example,
        “Anthropic, Cursor, SpaceXAI”). I split those into related tables so each relationship
        is its own row and can be counted with SQL.</p>
      <ul>
        <li><strong>data_centers</strong>: one row per site: name, country, address, power, cost, chips</li>
        <li><strong>companies</strong>: one row per company</li>
        <li><strong>company_roles</strong>: links a company to a site as owner, user, investor, builder or energy supplier, with Epoch's confidence label</li>
        <li><strong>chips</strong> and <strong>center_chips</strong>: which chip models each site uses</li>
        <li><strong>timelines</strong>: power and building estimates over time</li>
      </ul>
            <h5 class="ai-queries-title">Sample queries</h5>
      <p>Three questions this page answers, written in SQL. Click one to see the query.</p>
      <div class="ai-queries">
        <details>
          <summary>Which companies own the most AI power?</summary>
          <p class="ai-note">Adds up the power of every site each company owns, then ranks them. This is the "Who owns the power?" chart on the Who? tab.</p>
          <pre><code>SELECT co.company_name AS owner,
       COUNT(*) AS sites,
       ROUND(SUM(dc.power_mw)) AS total_mw
FROM company_roles cr
JOIN companies co ON co.company_id = cr.company_id
JOIN data_centers dc ON dc.center_id = cr.center_id
WHERE cr.role = 'Owner'
GROUP BY co.company_name
ORDER BY total_mw DESC
LIMIT 10;</code></pre>
        </details>
        <details>
          <summary>Which AI companies run inside someone else's building?</summary>
          <p class="ai-note">Joins the roles table to itself to match each site's AI company with its owner, and keeps only the pairs where they're different. This is "Who uses whose buildings?"</p>
          <pre><code>SELECT u.company_name AS ai_company,
       o.company_name AS building_owner,
       COUNT(*) AS sites
FROM company_roles ur
JOIN company_roles orl ON orl.center_id = ur.center_id AND orl.role = 'Owner'
JOIN companies u ON u.company_id = ur.company_id
JOIN companies o ON o.company_id = orl.company_id
WHERE ur.role = 'User'
  AND ur.company_id &lt;&gt; orl.company_id
GROUP BY u.company_name, o.company_name
ORDER BY sites DESC;</code></pre>
        </details>
        <details>
          <summary>How much of the power is in each country?</summary>
          <p class="ai-note">Groups sites by country and works out each one's share of the total. This is where the "84% in the United States" number comes from.</p>
          <pre><code>SELECT country,
       COUNT(*) AS sites,
       ROUND(SUM(power_mw)) AS total_mw,
       ROUND(100.0 * SUM(power_mw) /
         (SELECT SUM(power_mw) FROM data_centers), 1) AS pct_of_power
FROM data_centers
GROUP BY country
ORDER BY total_mw DESC;</code></pre>
        </details>
      </div>
      <p class="ai-files">
        ${['ai-infrastructure.db', 'schema.sql', 'queries.sql', 'results.json']
          .map(f => `<a href="${BASE + f}" download>${f} ↓</a>`).join('')}
      </p>
      <p class="ai-note">Source: <a href="https://epoch.ai/data/ai-data-centers" target="_blank"
        rel="noopener noreferrer">Epoch AI, AI Data Centers</a> (CC BY 4.0). Power, cost and
        chip figures are Epoch's estimates. Company roles are recorded relationships, not
        verified contracts.</p>
    </section>
  `;

  function update() {
    const data = filtered().sort((a, b) => b.power_mw - a.power_mw);
    if (!data.includes(selected)) selected = data[0] || null;

    $('dataCount').textContent = `${data.length} of ${centers.length} data centers`;
    $('dataRows').innerHTML = data.map(c => `
      <tr class="${c === selected ? 'is-selected' : ''}">
        <td><button type="button" data-row="${c.center_id}">${esc(c.center_name)}</button>
          <small>${esc(placeOf(c))}</small></td>
        <td>${esc(ownerOf(c))}</td>
        <td>${esc(namesFor(c, 'User').join(', ') || '—')}</td>
        <td class="num">${hasPower(c) ? `${fmt(c.power_mw)} MW` : '—'}</td>
      </tr>`).join('');

    $('dataProfile').innerHTML = profileHTML(selected);
    bindProfileButtons($('dataProfile'));

    document.querySelectorAll('[data-row]').forEach(btn => {
      btn.onclick = () => {
        selected = centers.find(c => c.center_id === Number(btn.dataset.row));
        update();
      };
    });
  }

  bindControls(update);
  update();
}

/* ==========================================================
   TABS
========================================================== */

const VIEWS = {
  map:       { label: 'Where?',       render: renderMap },
  companies: { label: 'Who?',         render: renderCompanies },
  energy:    { label: 'How much power?', render: renderEnergy },
  growth:    { label: 'How fast?',    render: renderGrowth },
  data:      { label: 'The data',     render: renderData }
};

async function show(name) {
  if (timer) { clearInterval(timer); timer = null; }
  currentTab = name;
  if ($('error')) $('error').textContent = '';

  document.querySelectorAll('.ai-tabs button').forEach(btn => {
    const on = btn.dataset.tab === name;
    btn.setAttribute('aria-selected', String(on));
    btn.tabIndex = on ? 0 : -1;
  });

  try {
    await VIEWS[name].render();
  } catch (err) {
    if ($('error')) $('error').textContent = 'Something went wrong loading this view: ' + err.message;
    console.error(err);
  }
}

function buildTabs() {
  const tabs = document.querySelector('.ai-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.innerHTML = Object.entries(VIEWS).map(([key, v], i) => `
    <button type="button" role="tab" data-tab="${key}" aria-controls="panel">
      <span class="ai-tab-num">0${i + 1}</span> ${v.label}
    </button>`).join('');
  tabs.querySelectorAll('button').forEach(btn => { btn.onclick = () => show(btn.dataset.tab); });

  // arrow keys move between tabs
  tabs.addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    const keys = Object.keys(VIEWS);
    const i = keys.indexOf(currentTab) + (e.key === 'ArrowRight' ? 1 : -1);
    const next = keys[(i + keys.length) % keys.length];
    show(next);
    tabs.querySelector(`[data-tab="${next}"]`).focus();
  });
}

/* ==========================================================
   LOAD
========================================================== */

async function init() {
  try {
    const [res, locRes] = await Promise.all([
      fetch(BASE + 'results.json'),
      fetch(BASE + 'locations.json').catch(() => null)
    ]);
    if (!res.ok) throw new Error('results.json not found');
    D = await res.json();
    if (locRes && locRes.ok) locations = await locRes.json();

    const companyName = Object.fromEntries(D.companies.map(c => [c.company_id, c.company_name]));
    const chipName = Object.fromEntries(D.chips.map(c => [c.chip_id, c.chip_name]));

    centers = D.data_centers.map(c => ({
      ...c,
      power_mw: Number(c.power_mw) || 0,
      h100_equivalents: Number(c.h100_equivalents) || 0,
      capital_cost_billions: Number(c.capital_cost_billions) || 0,
      roles: D.company_roles
        .filter(r => r.center_id === c.center_id)
        .map(r => ({ ...r, name: companyName[r.company_id] || 'Unknown' })),
      chips: D.center_chips
        .filter(ch => ch.center_id === c.center_id && Number(ch.is_current) === 1)
        .map(ch => chipName[ch.chip_id])
        .filter(Boolean),
      history: (D.timelines || [])
        .filter(t => t.center_id === c.center_id)
        .sort((a, b) => a.observation_date.localeCompare(b.observation_date))
    }));

    // give the six biggest owners (by power) their own color
    const ownerMW = {};
    centers.forEach(c => {
      const o = ownerOf(c);
      if (o !== 'Not recorded') ownerMW[o] = (ownerMW[o] || 0) + c.power_mw;
    });
    Object.entries(ownerMW).sort((a, b) => b[1] - a[1]).slice(0, PALETTE.length)
      .forEach(([name], i) => { ownerColors[name] = PALETTE[i]; });

    selected = [...centers].sort((a, b) => b.power_mw - a.power_mw)[0];

    renderIntro();
    buildTabs();
    show(currentTab);
  } catch (err) {
    if ($('error')) {
      $('error').textContent = 'Unable to load the data: ' + err.message +
        '. Open the page with Live Server (or python3 -m http.server) and check the results.json path.';
    }
    console.error(err);
  }
}

init();