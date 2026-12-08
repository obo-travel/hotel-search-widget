/* hotel-search-widget 0.1.0, MIT licence, One Booking Online.
 * Two custom elements, <obo-hotel-search> and <obo-budget-planner>.
 * No network request: the button opens a page of the site in a new tab. */
(function () {
  "use strict";

  var BASE = "https://onebookingonline.com";
  var UTM = "utm_source=github&utm_medium=widget&utm_campaign=hotel-search-widget";
  var VIBES = Object.freeze(["beach", "ski", "party", "spa", "adults_only"]);
  var NIGHTS = Object.freeze([2, 3, 4, 5, 7]);
  var STARS = Object.freeze([0, 3, 4, 5]);
  var LABELS = Object.freeze({
    "destination": "Destination",
    "check-in": "Check-in",
    "check-out": "Check-out",
    "adults": "Adults",
    "rooms": "Rooms",
    "search": "Search",
    "budget": "Total budget",
    "nights": "Nights",
    "stars": "Stars",
    "stars-any": "Any",
    "vibes": "Vibe",
    "beach": "Beach",
    "ski": "Ski",
    "party": "Party",
    "spa": "Spa",
    "adults-only": "Adults only",
    "show-trips": "Show trips",
    "error-destination": "Enter a destination of 2 to 80 characters.",
    "error-check-in": "Choose a check-in date from today on.",
    "error-check-out": "Choose a check-out date after check-in.",
    "error-nights": "A stay can be at most 30 nights.",
    "error-guests": "Each room needs at least one adult.",
    "error-budget": "Enter a budget from 50 to 100000."
  });

  function str(v) { return v == null ? "" : String(v); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function intIn(v, min, max, dflt) {
    var s = str(v).trim();
    if (!/^\d{1,6}$/.test(s)) return dflt;
    var n = parseInt(s, 10);
    return n >= min && n <= max ? n : dflt;
  }

  function validCurrency(v) {
    return typeof v === "string" && /^[A-Za-z]{3}$/.test(v) ? v.toUpperCase() : null;
  }

  function validAccent(v) {
    return typeof v === "string" && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : null;
  }

  // Dark or light text on the accent colour, whichever reads better.
  function textOn(hex) {
    var h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    var y = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    return y > 150 ? "#111111" : "#ffffff";
  }

  function cleanDestination(v) { return str(v).replace(/\s+/g, " ").trim(); }

  function validateDestination(v) {
    var s = cleanDestination(v), n = Array.from(s).length;
    if (n < 2 || n > 80) return "error-destination";
    try { encodeURIComponent(s); } catch (e) { return "error-destination"; }
    return null;
  }

  // A YYYY-MM-DD calendar date as a UTC time value, or null.
  function parseDay(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(s));
    if (!m) return null;
    var y = +m[1], mo = +m[2] - 1, d = +m[3], t = Date.UTC(y, mo, d), x = new Date(t);
    return x.getUTCFullYear() === y && x.getUTCMonth() === mo && x.getUTCDate() === d ? t : null;
  }

  // The visitor's local date as YYYY-MM-DD.
  function todayString(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function validateDates(checkIn, checkOut, today) {
    var a = parseDay(checkIn), b = parseDay(checkOut), t = parseDay(today || todayString());
    if (a === null || (t !== null && a < t)) return "error-check-in";
    if (b === null || b <= a) return "error-check-out";
    if ((b - a) / 864e5 > 30) return "error-nights";
    return null;
  }

  function validateSearch(o, today) {
    return validateDestination(o.destination) ||
      validateDates(o.checkIn, o.checkOut, today) ||
      (intIn(o.adults, 1, 8, 2) < intIn(o.rooms, 1, 4, 1) ? "error-guests" : null);
  }

  function validateBudget(v) {
    var s = str(v).trim();
    if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(s)) return "error-budget";
    var n = Math.round(Number(s));
    return n >= 50 && n <= 100000 ? null : "error-budget";
  }

  function buildSearchUrl(o) {
    if (validateDestination(o.destination) || parseDay(o.checkIn) === null || parseDay(o.checkOut) === null) {
      throw new TypeError("invalid search values");
    }
    var cur = validCurrency(o.currency);
    return BASE + "/search?destination=" + encodeURIComponent(cleanDestination(o.destination)) +
      "&check_in=" + o.checkIn + "&check_out=" + o.checkOut +
      "&adults=" + intIn(o.adults, 1, 8, 2) + "&rooms=" + intIn(o.rooms, 1, 4, 1) +
      (cur ? "&cur=" + cur : "") + "&" + UTM;
  }

  function buildPlannerUrl(o) {
    if (validateBudget(o.budget)) throw new TypeError("invalid budget");
    var n = intIn(o.nights, 2, 7, 3), s = intIn(o.stars, 0, 5, 0), picked = o.vibes || [];
    if (NIGHTS.indexOf(n) < 0) n = 3;
    if (STARS.indexOf(s) < 0) s = 0;
    var vibes = VIBES.filter(function (v) { return picked.indexOf(v) >= 0; });
    return BASE + "/travel-budget-planner?budget=" + Math.round(Number(str(o.budget).trim())) +
      "&n=" + n + (vibes.length ? "&vibes=" + vibes.join(",") : "") + "&stars=" + s + "&" + UTM;
  }

  // Visible texts: a label-<key> attribute wins, then the labels JSON, then English.
  function labelsFrom(json, attr) {
    var extra = null, out = {};
    try { extra = JSON.parse(json || "{}"); } catch (e) { extra = null; }
    if (!extra || typeof extra !== "object") extra = {};
    Object.keys(LABELS).forEach(function (k) {
      var v = attr ? attr("label-" + k) : null;
      if (v == null && Object.prototype.hasOwnProperty.call(extra, k) && typeof extra[k] === "string") v = extra[k];
      out[k] = v != null && v.trim() ? v.trim().slice(0, 200) : LABELS[k];
    });
    return out;
  }

  var api = {
    BASE: BASE, UTM: UTM, VIBES: VIBES, NIGHTS: NIGHTS, STARS: STARS, LABELS: LABELS,
    buildSearchUrl: buildSearchUrl, buildPlannerUrl: buildPlannerUrl,
    validateDestination: validateDestination, validateDates: validateDates,
    validateSearch: validateSearch, validateBudget: validateBudget,
    validCurrency: validCurrency, validAccent: validAccent, intIn: intIn,
    labelsFrom: labelsFrom, todayString: todayString, textOn: textOn
  };
  if (typeof module === "object" && module && module.exports) module.exports = api;

  if (typeof customElements === "undefined" || typeof HTMLElement === "undefined" || typeof document === "undefined") return;

  var CSS = ":host{display:block;max-width:100%;color-scheme:light dark;font:15px/1.4 system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;color:#1b1f24}" +
    "*{box-sizing:border-box}" +
    "form{--a:#0b5cad;--t:#fff;display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));padding:12px;border:1px solid #c9d1d9;border-radius:10px;background:#fff}" +
    "label,.g{display:flex;flex-direction:column;gap:4px;min-width:0;font-size:13px;font-weight:600}" +
    ".w{grid-column:1/-1}.g{flex-flow:row wrap;gap:6px}.g>span{width:100%}" +
    "input,select{font:inherit;font-size:16px;font-weight:400;width:100%;min-width:0;padding:8px;border:1px solid #8b949e;border-radius:6px;background:#fff;color:inherit}" +
    "button{font:inherit;cursor:pointer;border-radius:6px;border:1px solid var(--a)}" +
    ".go{grid-column:1/-1;padding:10px;background:var(--a);color:var(--t);font-weight:700}" +
    ".c{padding:6px 12px;font-weight:400;background:transparent;color:inherit;border-color:#8b949e}" +
    ".c[aria-pressed=true]{background:var(--a);border-color:var(--a);color:var(--t)}" +
    ":focus-visible{outline:3px solid var(--a);outline-offset:2px}" +
    "p{grid-column:1/-1;margin:0;color:#b42318;font-size:14px}p:empty{display:none}" +
    "@media (prefers-color-scheme:dark){:host{color:#e6edf3}form{background:#161b22;border-color:#30363d}" +
    "input,select{background:#0d1117;border-color:#6e7681}p{color:#ff9b8f}}" +
    "@media (prefers-reduced-motion:no-preference){button{transition:filter .15s}button:hover{filter:brightness(1.1)}}";

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }

  function field(text, control, wide) {
    var l = el("label", wide ? { "class": "w" } : null);
    l.appendChild(el("span", null, text));
    l.appendChild(control);
    return l;
  }

  function choice(values, texts, selected) {
    var s = el("select");
    values.forEach(function (v, i) { s.appendChild(el("option", { value: String(v) }, texts[i])); });
    s.value = String(selected);
    return s;
  }

  function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }

  class Base extends HTMLElement {
    connectedCallback() { this.render(); }
    attributeChangedCallback() { if (this.shadowRoot) this.render(); }
    render() {
      var root = this.shadowRoot || this.attachShadow({ mode: "open" });
      var L = labelsFrom(this.getAttribute("labels"), this.getAttribute.bind(this));
      var form = el("form", { novalidate: "" }), msg = el("p", { role: "alert" });
      var accent = validAccent(this.getAttribute("accent"));
      if (accent) {
        form.style.setProperty("--a", accent);
        form.style.setProperty("--t", textOn(accent));
      }
      var box = this.build(form, L);
      form.appendChild(msg);
      form.appendChild(el("button", { type: "submit", "class": "go" }, box.button));
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var err = box.check();
        msg.textContent = err ? L[err] : "";
        if (!err) window.open(box.link(), "_blank", "noopener");
      });
      root.replaceChildren(el("style", null, CSS), form);
    }
  }

  class HotelSearch extends Base {
    static get observedAttributes() { return ["destination", "currency", "accent", "labels"]; }
    build(form, L) {
      var today = todayString();
      var dest = el("input", { type: "text", autocomplete: "off", spellcheck: "false" });
      var ci = el("input", { type: "date", min: today }), co = el("input", { type: "date", min: today });
      var ad = choice(range(1, 8), range(1, 8), 2), rm = choice(range(1, 4), range(1, 4), 1);
      var currency = this.getAttribute("currency");
      dest.value = cleanDestination(this.getAttribute("destination")).slice(0, 200);
      ci.addEventListener("change", function () { if (parseDay(ci.value) !== null) co.min = ci.value; });
      form.appendChild(field(L.destination, dest, true));
      form.appendChild(field(L["check-in"], ci));
      form.appendChild(field(L["check-out"], co));
      form.appendChild(field(L.adults, ad));
      form.appendChild(field(L.rooms, rm));
      function values() {
        return { destination: dest.value, checkIn: ci.value, checkOut: co.value, adults: ad.value, rooms: rm.value, currency: currency };
      }
      return {
        button: L.search,
        check: function () { return validateSearch(values(), todayString()); },
        link: function () { return buildSearchUrl(values()); }
      };
    }
  }

  class BudgetPlanner extends Base {
    static get observedAttributes() { return ["budget", "nights", "stars", "accent", "labels"]; }
    build(form, L) {
      var budget = el("input", { type: "number", min: "50", max: "100000", step: "1", inputmode: "numeric" });
      var b = str(this.getAttribute("budget")).trim();
      if (!validateBudget(b)) budget.value = b;
      var n = intIn(this.getAttribute("nights"), 2, 7, 3), s = intIn(this.getAttribute("stars"), 0, 5, 0);
      var nights = choice(NIGHTS, NIGHTS, NIGHTS.indexOf(n) < 0 ? 3 : n);
      var stars = choice(STARS, [L["stars-any"], "3", "4", "5"], STARS.indexOf(s) < 0 ? 0 : s);
      var group = el("div", { "class": "w g", role: "group", "aria-labelledby": "vl" });
      var picked = [];
      group.appendChild(el("span", { id: "vl" }, L.vibes));
      VIBES.forEach(function (v) {
        var chip = el("button", { type: "button", "class": "c", "aria-pressed": "false" }, L[v.replace(/_/g, "-")]);
        chip.addEventListener("click", function () {
          var i = picked.indexOf(v);
          if (i < 0) picked.push(v); else picked.splice(i, 1);
          chip.setAttribute("aria-pressed", i < 0 ? "true" : "false");
        });
        group.appendChild(chip);
      });
      form.appendChild(field(L.budget, budget, true));
      form.appendChild(field(L.nights, nights));
      form.appendChild(field(L.stars, stars));
      form.appendChild(group);
      return {
        button: L["show-trips"],
        check: function () { return validateBudget(budget.value); },
        link: function () {
          return buildPlannerUrl({ budget: budget.value, nights: nights.value, stars: stars.value, vibes: picked });
        }
      };
    }
  }

  if (!customElements.get("obo-hotel-search")) customElements.define("obo-hotel-search", HotelSearch);
  if (!customElements.get("obo-budget-planner")) customElements.define("obo-budget-planner", BudgetPlanner);
})();
