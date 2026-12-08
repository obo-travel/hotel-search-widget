"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const w = require("../hotel-search-widget.js");

const UTM = "utm_source=github&utm_medium=widget&utm_campaign=hotel-search-widget";
const stay = { destination: "Lisbon", checkIn: "2027-05-12", checkOut: "2027-05-15", adults: "2", rooms: "1" };

function parts(url) {
  const u = new URL(url);
  return { origin: u.origin, path: u.pathname, keys: [...u.searchParams.keys()], params: u.searchParams };
}

test("search URL has exactly the documented parameters plus utm, in order", () => {
  const url = w.buildSearchUrl(stay);
  assert.equal(url, "https://onebookingonline.com/search?destination=Lisbon&check_in=2027-05-12&check_out=2027-05-15&adults=2&rooms=1&" + UTM);
  const p = parts(url);
  assert.equal(p.origin, "https://onebookingonline.com");
  assert.equal(p.path, "/search");
  assert.deepEqual(p.keys, ["destination", "check_in", "check_out", "adults", "rooms", "utm_source", "utm_medium", "utm_campaign"]);
});

test("utm values are exact", () => {
  for (const url of [w.buildSearchUrl(stay), w.buildPlannerUrl({ budget: "900" })]) {
    const p = parts(url).params;
    assert.equal(p.get("utm_source"), "github");
    assert.equal(p.get("utm_medium"), "widget");
    assert.equal(p.get("utm_campaign"), "hotel-search-widget");
    assert.ok(url.endsWith("&" + UTM));
    assert.equal(url.split("utm_").length, 4);
  }
});

test("currency adds cur, upper case, only when valid", () => {
  assert.equal(parts(w.buildSearchUrl({ ...stay, currency: "eur" })).params.get("cur"), "EUR");
  assert.deepEqual(parts(w.buildSearchUrl({ ...stay, currency: "EUR" })).keys.slice(5, 6), ["cur"]);
  for (const bad of ["EU", "EURO", "E1R", "", null, undefined, "&x=", " eur", "€UR"]) {
    assert.equal(parts(w.buildSearchUrl({ ...stay, currency: bad })).params.has("cur"), false, String(bad));
  }
});

test("odd destination text is encoded and round trips", () => {
  const odd = [
    "Tom & Jerry",
    "Hash #1 ?x=1",
    "Quote \"double\" 'single'",
    "<script>alert(1)</script>",
    "Plus+Sign / slash = eq % pct",
    "東京",
    "Москва",
    "São Paulo",
    "القاهرة",
    "Zürich, CH",
    "a\u200bb emoji \u{1F3D6}"
  ];
  for (const d of odd) {
    const url = w.buildSearchUrl({ ...stay, destination: d });
    const p = parts(url);
    assert.equal(p.params.get("destination"), d, d);
    assert.deepEqual(p.keys, ["destination", "check_in", "check_out", "adults", "rooms", "utm_source", "utm_medium", "utm_campaign"], d);
    assert.doesNotMatch(url.split("?")[1], /[ "<>#]/, d);
  }
  assert.ok(w.buildSearchUrl({ ...stay, destination: "Tom & Jerry" }).includes("destination=Tom%20%26%20Jerry&"));
});

test("destination whitespace is collapsed and trimmed", () => {
  assert.equal(parts(w.buildSearchUrl({ ...stay, destination: "  New \n  York  " })).params.get("destination"), "New York");
});

test("adults and rooms fall back to defaults when out of range", () => {
  const p = parts(w.buildSearchUrl({ ...stay, adults: "9", rooms: "0" })).params;
  assert.equal(p.get("adults"), "2");
  assert.equal(p.get("rooms"), "1");
  const q = parts(w.buildSearchUrl({ ...stay, adults: "8", rooms: "4" })).params;
  assert.equal(q.get("adults"), "8");
  assert.equal(q.get("rooms"), "4");
  assert.equal(parts(w.buildSearchUrl({ ...stay, adults: "2&x=1" })).params.get("adults"), "2");
});

test("buildSearchUrl refuses invalid values", () => {
  assert.throws(() => w.buildSearchUrl({ ...stay, destination: "x" }), TypeError);
  assert.throws(() => w.buildSearchUrl({ ...stay, checkIn: "2027-02-30" }), TypeError);
  assert.throws(() => w.buildSearchUrl({ ...stay, checkOut: "2027-05-15&x=1" }), TypeError);
  assert.throws(() => w.buildSearchUrl({ ...stay, destination: "ab\ud800" }), TypeError);
});

test("validateDestination: 2 to 80 characters", () => {
  assert.equal(w.validateDestination(""), "error-destination");
  assert.equal(w.validateDestination(" a "), "error-destination");
  assert.equal(w.validateDestination(null), "error-destination");
  assert.equal(w.validateDestination("ab"), null);
  assert.equal(w.validateDestination("x".repeat(80)), null);
  assert.equal(w.validateDestination("x".repeat(81)), "error-destination");
  assert.equal(w.validateDestination("\u{1F3D6}".repeat(80)), null, "counts characters, not code units");
  assert.equal(w.validateDestination("lone \udc00 half"), "error-destination");
});

test("validateDates", () => {
  const today = "2027-05-10";
  assert.equal(w.validateDates("2027-05-12", "2027-05-15", today), null);
  assert.equal(w.validateDates("2027-05-10", "2027-05-11", today), null, "check-in today is fine");
  assert.equal(w.validateDates("2027-05-09", "2027-05-11", today), "error-check-in", "past");
  assert.equal(w.validateDates("", "2027-05-11", today), "error-check-in");
  assert.equal(w.validateDates("2027-02-29", "2027-03-02", "2027-01-01"), "error-check-in", "no such day");
  assert.equal(w.validateDates("2028-02-29", "2028-03-02", today), null, "leap day");
  assert.equal(w.validateDates("12/05/2027", "2027-05-15", today), "error-check-in");
  assert.equal(w.validateDates("2027-05-12", "2027-05-12", today), "error-check-out", "same day");
  assert.equal(w.validateDates("2027-05-12", "2027-05-11", today), "error-check-out", "before");
  assert.equal(w.validateDates("2027-05-12", "", today), "error-check-out");
  assert.equal(w.validateDates("2027-05-01", "2027-05-31", "2027-04-01"), null, "30 nights");
  assert.equal(w.validateDates("2027-05-01", "2027-06-01", "2027-04-01"), "error-nights", "31 nights");
  assert.equal(w.validateDates("2027-03-20", "2027-04-19", "2027-03-01"), null, "30 nights across a clock change");
  assert.equal(w.validateDates("2027-12-20", "2028-01-03", "2027-12-01"), null, "year end");
});

test("validateSearch checks destination and dates; adults are per room", () => {
  const today = "2027-05-01";
  assert.equal(w.validateSearch(stay, today), null);
  assert.equal(w.validateSearch({ ...stay, destination: "" }, today), "error-destination");
  assert.equal(w.validateSearch({ ...stay, checkOut: "2027-05-11" }, today), "error-check-out");
  assert.equal(w.validateSearch({ ...stay, adults: "1", rooms: "4" }, today), null, "1 adult in each of 4 rooms");
  assert.equal(w.validateSearch({ ...stay, adults: "8", rooms: "4" }, today), null);
  assert.equal(w.LABELS["error-guests"], undefined);
  assert.equal(w.LABELS.adults, "Adults per room");
});

test("todayString is the local date", () => {
  assert.equal(w.todayString(new Date(2027, 0, 5, 23, 59)), "2027-01-05");
  assert.equal(w.todayString(new Date(2027, 11, 31, 0, 1)), "2027-12-31");
  assert.match(w.todayString(), /^\d{4}-\d{2}-\d{2}$/);
});

test("planner URL has exactly budget, n, vibes, stars plus utm", () => {
  const url = w.buildPlannerUrl({ budget: "1500", nights: "4", stars: "4", vibes: ["spa", "beach"] });
  assert.equal(url, "https://onebookingonline.com/travel-budget-planner?budget=1500&n=4&vibes=beach,spa&stars=4&" + UTM);
  const p = parts(url);
  assert.equal(p.path, "/travel-budget-planner");
  assert.deepEqual(p.keys, ["budget", "n", "vibes", "stars", "utm_source", "utm_medium", "utm_campaign"]);
});

test("planner leaves vibes out when none chosen and ignores unknown vibes", () => {
  const url = w.buildPlannerUrl({ budget: 800, nights: 3, stars: 0, vibes: [] });
  assert.equal(url, "https://onebookingonline.com/travel-budget-planner?budget=800&n=3&stars=0&" + UTM);
  const u2 = w.buildPlannerUrl({ budget: 800, vibes: ["casino", "adults_only", "<x>", "ski", "ski"] });
  assert.equal(parts(u2).params.get("vibes"), "ski,adults_only");
});

test("planner nights and stars accept only the listed values", () => {
  for (const n of [2, 3, 4, 5, 7]) assert.equal(parts(w.buildPlannerUrl({ budget: 500, nights: n })).params.get("n"), String(n));
  for (const n of [1, 6, 8, "x", "4&a=b"]) assert.equal(parts(w.buildPlannerUrl({ budget: 500, nights: n })).params.get("n"), "3");
  for (const s of [0, 3, 4, 5]) assert.equal(parts(w.buildPlannerUrl({ budget: 500, stars: s })).params.get("stars"), String(s));
  for (const s of [1, 2, 6, "x"]) assert.equal(parts(w.buildPlannerUrl({ budget: 500, stars: s })).params.get("stars"), "0");
});

test("validateBudget: 100 to 100000", () => {
  for (const ok of ["100", "100000", "1500", " 750 ", "99.5", 2000]) assert.equal(w.validateBudget(ok), null, String(ok));
  for (const bad of ["", "50", "99", "99.49", "100001", "-100", "1e5", "abc", "1,000", "150&x=1", null, "0x100"]) {
    assert.equal(w.validateBudget(bad), "error-budget", String(bad));
  }
  assert.throws(() => w.buildPlannerUrl({ budget: "50" }), TypeError);
  assert.equal(parts(w.buildPlannerUrl({ budget: "99.5" })).params.get("budget"), "100");
});

test("validCurrency and validAccent", () => {
  assert.equal(w.validCurrency("usd"), "USD");
  assert.equal(w.validCurrency("GbP"), "GBP");
  for (const bad of ["US", "USDD", "U$D", "", null, 123]) assert.equal(w.validCurrency(bad), null);
  for (const ok of ["#fff", "#0B5CAD", "#a1b2c3"]) assert.equal(w.validAccent(ok), ok);
  for (const bad of ["red", "#ffff", "#12345", "fff", "#ggg", "#fff;background:url(x)", "rgb(0,0,0)", "", null]) {
    assert.equal(w.validAccent(bad), null, String(bad));
  }
  assert.equal(w.textOn("#ffffff"), "#111111");
  assert.equal(w.textOn("#ff0"), "#111111");
  assert.equal(w.textOn("#0b5cad"), "#ffffff");
});

test("intIn", () => {
  assert.equal(w.intIn("3", 1, 8, 2), 3);
  assert.equal(w.intIn(" 4 ", 1, 8, 2), 4);
  for (const bad of ["", "0", "9", "2.5", "-1", "1e1", null, undefined, "x"]) assert.equal(w.intIn(bad, 1, 8, 2), 2, String(bad));
});

test("labels: attribute beats JSON beats English default", () => {
  const attrs = { "label-search": "Buscar", "label-adults": "   " };
  const L = w.labelsFrom(JSON.stringify({ search: "Suchen", rooms: "Zimmer", nights: 5, __proto__x: "y" }), (k) => (k in attrs ? attrs[k] : null));
  assert.equal(L.search, "Buscar");
  assert.equal(L.rooms, "Zimmer");
  assert.equal(L.adults, "Adults per room", "blank falls back");
  assert.equal(L.nights, "Nights", "non string ignored");
  assert.equal(L["adults-only"], "Adults only");
  assert.equal(Object.keys(L).length, Object.keys(w.LABELS).length);
  assert.equal(w.labelsFrom("not json", null).search, "Search");
  assert.equal(w.labelsFrom("[1,2]", null).search, "Search");
  assert.equal(w.labelsFrom(JSON.stringify({ search: "x".repeat(500) }), null).search.length, 200);
  assert.equal(w.labelsFrom('{"__proto__": {"search": "bad"}}', null).search, "Search");
});

test("constants are frozen", () => {
  assert.ok(Object.isFrozen(w.LABELS));
  assert.ok(Object.isFrozen(w.VIBES));
  assert.equal(w.BASE, "https://onebookingonline.com");
});
