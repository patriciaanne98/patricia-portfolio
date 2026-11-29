/* ==========================================
   THE PRICE OF PLACE
   Data from properties.csv (25 listings,
   collected Nov 28, 2026). Averages match
   the SQL results in results.json.
========================================== */

(() => {
  "use strict";

  const CITIES = [
    { id: 5, name: "Little Rock",   state: "AR", color: "var(--c-lr)"  },
    { id: 4, name: "Austin",        state: "TX", color: "var(--c-aus)" },
    { id: 3, name: "Miami",         state: "FL", color: "var(--c-mia)" },
    { id: 2, name: "San Francisco", state: "CA", color: "var(--c-sf)"  },
    { id: 1, name: "New York",      state: "NY", color: "var(--c-ny)"  }
  ];

  const TYPES = {
    1: "Single-family home",
    2: "Condo",
    3: "Townhouse",
    4: "Co-op",
    5: "Multi-family home"
  };

  // [city_id, type_id, listing_price, square_feet, bedrooms, bathrooms, source_url]
  const LISTINGS = [
    [1, 2, 999000, 752, 2, 2, "https://www.redfin.com/NY/Long-Island-City/11-52-44th-Dr-11101/unit-B/home/205548146"],
    [1, 2, 999000, 984, 2, 1, "https://www.redfin.com/NY/New-York/321-E-48th-St-10017/unit-14A/home/45130756"],
    [1, 2, 995000, 1067, 2, 2, "https://www.redfin.com/NY/New-York/68-Bradhurst-Ave-10039/unit-1U/home/45193603"],
    [1, 2, 950000, 841, 2, 1, "https://www.redfin.com/NY/New-York/505-W-47th-St-10036/unit-5DN/home/45320599"],
    [1, 2, 999000, 928, 1, 1, "https://www.redfin.com/NY/New-York/305-E-4th-St-10009/unit-5/home/45119765"],
    [2, 2, 1095000, 998, 2, 1, "https://www.redfin.com/CA/San-Francisco/150-Prospect-Ave-94110/home/1179424"],
    [2, 2, 995000, 917, 2, 1, "https://www.redfin.com/CA/San-Francisco/17-Ashbury-St-94117/unit-3/home/110052244"],
    [2, 2, 998000, 1050, 1, 1.5, "https://www.redfin.com/CA/San-Francisco/690-Market-St-94104/unit-1605/home/21967104"],
    [2, 2, 1095000, 957, 2, 1, "https://www.redfin.com/CA/San-Francisco/1405-Greenwich-St-94109/unit-1/home/858529"],
    [2, 2, 925000, 1030, 1, 1, "https://www.redfin.com/CA/San-Francisco/101-Lombard-St-94111/unit-105E/home/1738047"],
    [3, 1, 999000, 2418, 3, 2, "https://www.redfin.com/FL/Miami/515-SW-65th-Ave-33144/home/43408761"],
    [3, 1, 950000, 2196, 5, 2, "https://www.redfin.com/FL/Miami/55-SW-60th-Ave-33144/home/42731775"],
    [3, 5, 998000, 2381, 5, 3, "https://www.redfin.com/FL/Miami/2790-SW-26th-St-33133/home/43451027"],
    [3, 2, 995000, 1281, 3, 2.5, "https://www.redfin.com/FL/Miami/1300-S-Miami-Ave-33130/unit-1905/home/56742651"],
    [3, 1, 985000, 1366, 3, 2, "https://www.redfin.com/FL/Miami/111-NW-46th-St-33127/home/42690011"],
    [4, 1, 999000, 1816, 3, 2, "https://www.redfin.com/TX/Austin/2100-Highgrove-Ter-78703/home/31219579"],
    [4, 1, 995510, 1524, 3, 2, "https://www.redfin.com/TX/Austin/510-Terrace-Dr-78704/home/31618248"],
    [4, 1, 1074000, 3589, 4, 3.5, "https://www.realtor.com/realestateandhomes-detail/2908-Raspberry-Rd_Austin_TX_78748_M82478-91056"],
    [4, 1, 999000, 3218, 4, 3.5, "https://www.redfin.com/TX/Austin/3615-Capistrano-Trl-78739/home/31823582"],
    [4, 1, 925000, 2477, 4, 2.5, "https://www.zillow.com/homedetails/5404-Travis-Green-Ln-Austin-TX-78735/29474258_zpid/"],
    [5, 1, 995000, 3924, 5, 4, "https://www.redfin.com/AR/Little-Rock/361-Valley-Club-Cir-72212/home/81391550"],
    [5, 1, 998500, 4426, 5, 4.5, "https://www.redfin.com/AR/Little-Rock/43-Falstone-Dr-72223/home/169891221"],
    [5, 1, 995000, 3722, 4, 3.5, "https://www.redfin.com/AR/Little-Rock/5-Mereville-Pl-72223/home/187470724"],
    [5, 1, 950000, 3691, 4, 3.5, "https://www.redfin.com/AR/Little-Rock/73-Falstone-Dr-72223/home/169891234"],
    [5, 1, 1099500, 4977, 5, 4, "https://www.redfin.com/AR/Little-Rock/7108-Rockwood-Rd-72207/home/81392030"]
  ].map(([city, type, price, sqft, beds, baths, url]) => ({ city, type, price, sqft, beds, baths, url }));

  /* ---------- CALCULATIONS (same math as the SQL) ---------- */

  const avg = (list, fn) => list.reduce((sum, item) => sum + fn(item), 0) / list.length;

  CITIES.forEach((city) => {
    const homes = LISTINGS.filter((home) => home.city === city.id);
    city.homes = homes;
    city.ppsf = avg(homes, (h) => h.price / h.sqft);
    city.beds = avg(homes, (h) => h.beds);
    city.baths = avg(homes, (h) => h.baths);
    city.sqftFor = (budget) => budget / city.ppsf;

    const counts = {};
    homes.forEach((h) => { counts[h.type] = (counts[h.type] || 0) + 1; });
    const topType = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    city.typeSummary = counts[topType] === homes.length
      ? `All ${TYPES[topType].toLowerCase()}s`
      : `Mostly ${TYPES[topType].toLowerCase()}s`;
  });

  const newYork = CITIES.find((c) => c.id === 1);
  const MAX_BUDGET = 2000000;
  const MAX_AREA = Math.max(...CITIES.map((c) => c.sqftFor(MAX_BUDGET)));

  const money = (n) => "$" + Math.round(n).toLocaleString("en-US");
  const number = (n) => Math.round(n).toLocaleString("en-US");
  const oneDecimal = (n) => (Math.round(n * 10) / 10).toFixed(1);
  const source = (url) => (url.includes("zillow") ? "Zillow" : url.includes("realtor") ? "Realtor.com" : "Redfin");

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 01: FLOOR AREA TO SCALE ---------- */

  const plan = document.getElementById("plan");
  const legend = document.getElementById("legend");
  const budgetInput = document.getElementById("budget");
  const budgetOutput = document.getElementById("budget-value");

  if (plan && legend && budgetInput) {

    CITIES.forEach((city) => {
      const room = document.createElement("div");
      room.className = "pp-room";
      room.style.setProperty("--color", city.color);
      plan.appendChild(room);
      city.room = room;

      const item = document.createElement("li");
      item.tabIndex = 0;
      item.innerHTML =
        `<span class="pp-swatch" style="--color:${city.color}"></span>` +
        `<span class="pp-legend-city">${city.name}</span>` +
        `<span class="pp-legend-sqft"></span>`;
      legend.appendChild(item);
      city.legendValue = item.querySelector(".pp-legend-sqft");

      const focus = (on) => {
        plan.classList.toggle("is-focused", on);
        city.room.classList.toggle("is-active", on);
      };
      item.addEventListener("mouseenter", () => focus(true));
      item.addEventListener("mouseleave", () => focus(false));
      item.addEventListener("focus", () => focus(true));
      item.addEventListener("blur", () => focus(false));
    });

    const sizeGrid = () => {
      const cell = plan.clientWidth * Math.sqrt(100 / MAX_AREA);
      plan.style.setProperty("--cell", cell + "px");
    };

    const draw = () => {
      const budget = Number(budgetInput.value);
      budgetOutput.textContent = money(budget);

      const fill = ((budget - budgetInput.min) / (budgetInput.max - budgetInput.min)) * 100;
      budgetInput.style.setProperty("--fill", fill + "%");

      CITIES.forEach((city) => {
        const area = city.sqftFor(budget);
        city.room.style.setProperty("--side", Math.sqrt(area / MAX_AREA) * 100 + "%");
        city.legendValue.innerHTML = `${number(area)} <small>sq ft</small>`;
      });

      const ratio = CITIES[0].sqftFor(budget) / newYork.sqftFor(budget);
      plan.setAttribute(
        "aria-label",
        `At ${money(budget)}: ` +
          CITIES.map((c) => `${c.name} ${number(c.sqftFor(budget))} square feet`).join(", ") +
          `. Little Rock gives ${oneDecimal(ratio)} times the space of New York.`
      );
    };

    budgetInput.addEventListener("input", draw);
    window.addEventListener("resize", sizeGrid);
    sizeGrid();
    draw();
  }

  /* ---------- 02: PRICE PER SQUARE FOOT CHART ---------- */

  const chart = document.getElementById("ppsf-chart");

  if (chart) {
    const top = Math.max(...CITIES.map((c) => c.ppsf));

    [...CITIES].sort((a, b) => b.ppsf - a.ppsf).forEach((city) => {
      const row = document.createElement("div");
      row.className = "pp-bar-row";
      row.innerHTML =
        `<span class="pp-bar-city">${city.name}</span>` +
        `<div class="pp-bar-track"><div class="pp-bar-fill" style="--w:${(city.ppsf / top) * 100}%;--color:${city.color === "var(--c-lr)" ? "#b9a6e8" : city.color}"></div></div>` +
        `<span class="pp-bar-value">${money(city.ppsf)}</span>`;
      chart.appendChild(row);
    });
  }

  /* ---------- 03: CITY EXPLORER ---------- */

  const tabs = document.getElementById("city-tabs");
  const panel = document.getElementById("city-panel");

  if (tabs && panel) {

    const maxSqft = Math.max(...LISTINGS.map((h) => h.sqft));

    const show = (city) => {
      tabs.querySelectorAll(".pp-tab").forEach((tab) => {
        const active = Number(tab.dataset.city) === city.id;
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
      });

      const ratio = city.sqftFor(1000000) / newYork.sqftFor(1000000);
      const compare = city.id === 1
        ? "The least space per dollar in this study"
        : `${oneDecimal(ratio)}× the space of New York`;

      const rows = [...city.homes]
        .sort((a, b) => b.sqft - a.sqft)
        .map((h) => `
          <tr>
            <td>${TYPES[h.type]}</td>
            <td>${number(h.sqft)}<span class="pp-mini"><i style="width:${(h.sqft / maxSqft) * 100}%"></i></span></td>
            <td>${h.beds} bd · ${h.baths} ba</td>
            <td class="pp-hide-sm">${money(h.price)}</td>
            <td class="pp-hide-sm">${money(h.price / h.sqft)}</td>
            <td><a href="${h.url}" target="_blank" rel="noopener">${source(h.url)}</a></td>
          </tr>`)
        .join("");

      panel.innerHTML = `
        <div class="pp-city-top">
          <h3>${city.name}, ${city.state}</h3>
          <p class="pp-city-compare">${compare}</p>
        </div>

        <div class="pp-metrics">
          <div class="pp-metric"><span>$1M buys about</span><strong>${number(city.sqftFor(1000000))} sq ft</strong></div>
          <div class="pp-metric"><span>Price per sq ft</span><strong>${money(city.ppsf)}</strong></div>
          <div class="pp-metric"><span>Typical home</span><strong>${oneDecimal(city.beds)} bd · ${oneDecimal(city.baths)} ba</strong></div>
          <div class="pp-metric"><span>Home type</span><strong>${city.typeSummary}</strong></div>
        </div>

        <p class="pp-listings-title">THE 5 LISTINGS BEHIND THESE NUMBERS</p>
        <table class="pp-listings">
          <thead>
            <tr>
              <th>Type</th>
              <th>Sq ft</th>
              <th>Rooms</th>
              <th class="pp-hide-sm">Asking</th>
              <th class="pp-hide-sm">$/sq ft</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;

      panel.style.animation = "none";
      void panel.offsetWidth;
      panel.style.animation = "";
    };

    CITIES.forEach((city, index) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "pp-tab";
      tab.setAttribute("role", "tab");
      tab.dataset.city = city.id;
      tab.textContent = city.name;
      tab.addEventListener("click", () => show(city));
      tab.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        const step = event.key === "ArrowRight" ? 1 : -1;
        const next = CITIES[(index + step + CITIES.length) % CITIES.length];
        show(next);
        tabs.querySelector(`[data-city="${next.id}"]`).focus();
      });
      tabs.appendChild(tab);
    });

    show(newYork);
  }

  /* ---------- SCROLL EFFECTS ---------- */

  const countUp = (el) => {
    const target = Number(el.dataset.count);
    const decimals = Number(el.dataset.decimals || 0);
    const format = (n) => (decimals ? n.toFixed(decimals) : Math.round(n).toLocaleString("en-US"));
    if (reduceMotion) { el.textContent = format(target); return; }

    const start = performance.now();
    const duration = 1400;
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = format(target * eased);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  document.querySelectorAll(".pp-section-head, .pp-takeaway, .pp-term, .pp-driver-grid article, .pp-steps li, .pp-answer")
    .forEach((el) => el.classList.add("pp-reveal"));

  if (!("IntersectionObserver" in window) || reduceMotion) {
    document.querySelectorAll(".pp-reveal").forEach((el) => el.classList.add("is-in"));
    if (plan) plan.classList.add("is-drawn");
    if (chart) chart.classList.add("is-drawn");
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;

      if (el === plan || el === chart) {
        el.classList.add("is-drawn");
        if (el === plan) {
          [...plan.children].forEach((room, i) => { room.style.transitionDelay = `0s, 0s, ${i * 0.15}s, 0s`; });
          setTimeout(() => [...plan.children].forEach((room) => { room.style.transitionDelay = ""; }), 2000);
        }
      } else if (el.dataset.count) {
        countUp(el);
      } else {
        el.classList.add("is-in");
      }
      observer.unobserve(el);
    });
  }, { threshold: 0.25 });

  [plan, chart, ...document.querySelectorAll("[data-count], .pp-reveal")]
    .filter(Boolean)
    .forEach((el) => observer.observe(el));
})();
