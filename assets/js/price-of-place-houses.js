/* ==========================================
   THE PRICE OF PLACE: HOUSES ON A STREET
   Each house's area matches the sq ft the
   budget buys in that city.
========================================== */

(() => {
  "use strict";

  const stage = document.querySelector(".pp-scale-stage");
  const budgetInput = document.getElementById("budget");
  if (!stage || !budgetInput) return;

  // Average price per sq ft from the SQL results
  const CITIES = [
    { name: "Little Rock",   ppsf: 244.96,  color: "#cbb8f2", roof: "#9a7ee0" },
    { name: "Austin",        ppsf: 437.29,  color: "#a684e6", roof: "#7b55d0" },
    { name: "Miami",         ppsf: 552.55,  color: "#7b4fd1", roof: "#5530ad" },
    { name: "San Francisco", ppsf: 1035.0,  color: "#4b14a8", roof: "#300a78" },
    { name: "New York",      ppsf: 1096.47, color: "#23005d", roof: "#12002f" }
  ];

  const MAX_BUDGET = Number(budgetInput.max);
  const biggest = MAX_BUDGET / CITIES[0].ppsf;
  const sideAt = (city, budget) => Math.sqrt((budget / city.ppsf) / biggest);
  const totalSidesAtMax = CITIES.reduce((sum, c) => sum + sideAt(c, MAX_BUDGET), 0);

  const houseSVG = (color, roof) => `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect class="h-chimney" x="68" y="10" width="10" height="22" fill="${roof}"/>
      <path class="h-roof" d="M2 44 L50 6 L98 44 Z" fill="${roof}"/>
      <rect class="h-body" x="10" y="42" width="80" height="58" fill="${color}"/>
      <rect class="h-window" x="20" y="54" width="18" height="16" rx="1"/>
      <rect class="h-window" x="62" y="54" width="18" height="16" rx="1"/>
      <rect class="h-door" x="42" y="70" width="16" height="30" rx="1"/>
    </svg>`;

  // Swap the old squares + list for the street
  stage.innerHTML = "";
  stage.classList.add("pp-street-stage");

  const street = document.createElement("div");
  street.className = "pp-street";
  street.setAttribute("role", "img");
  stage.appendChild(street);

  CITIES.forEach((city, i) => {
    const lot = document.createElement("div");
    lot.className = "pp-lot";
    lot.style.setProperty("--delay", i * 0.12 + "s");
    lot.innerHTML = `
      <div class="pp-house">${houseSVG(city.color, city.roof)}</div>
      <div class="pp-lot-label">
        <strong class="pp-lot-sqft"></strong>
        <span>${city.name}</span>
      </div>`;
    street.appendChild(lot);
    city.lot = lot;
    city.sqftEl = lot.querySelector(".pp-lot-sqft");
  });

  const draw = () => {
    const budget = Number(budgetInput.value);
    CITIES.forEach((city) => {
      const share = sideAt(city, budget) / totalSidesAtMax;
      city.lot.style.setProperty("--w", (share * 91).toFixed(2) + "%");
      city.sqftEl.textContent = Math.round(budget / city.ppsf).toLocaleString("en-US") + " sq ft";
    });

    const lr = budget / CITIES[0].ppsf;
    const ny = budget / CITIES[4].ppsf;
    street.setAttribute(
      "aria-label",
      `At $${budget.toLocaleString("en-US")}: ` +
        CITIES.map((c) => `${c.name} ${Math.round(budget / c.ppsf).toLocaleString("en-US")} square feet`).join(", ") +
        `. Little Rock gives ${(lr / ny).toFixed(1)} times the space of New York.`
    );
  };

  budgetInput.addEventListener("input", draw);
  draw();

  // Houses rise up when the street scrolls into view
  const build = () => street.classList.add("is-built");
  if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    build();
  } else {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { build(); io.disconnect(); }
    }, { threshold: 0.3 });
    io.observe(street);
  }
})();
