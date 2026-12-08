"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeWindow } = require("./dom-stub.js");
const w = require("../hotel-search-widget.js");

const UTM = "utm_source=github&utm_medium=widget&utm_campaign=hotel-search-widget";

function inDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return w.todayString(d);
}

function setup() {
  const win = makeWindow();
  win.load();
  return win;
}

const byTag = (t) => (n) => n.tagName === t;
const inputs = (root) => root.all(byTag("input"));
const selects = (root) => root.all(byTag("select"));
const form = (root) => root.find(byTag("form"));
const alertText = (root) => root.find((n) => n.getAttribute("role") === "alert").textContent;
const labelTexts = (root) => root.all(byTag("label")).map((l) => l.children[0].textContent);

test("loading defines both elements and nothing else global", () => {
  const win = makeWindow();
  const before = Object.keys(win.context).sort();
  win.load();
  assert.deepEqual(Object.keys(win.context).sort(), before);
  assert.ok(win.registry.get("obo-hotel-search"));
  assert.ok(win.registry.get("obo-budget-planner"));
});

test("loading the file twice is safe", () => {
  const win = makeWindow();
  win.load();
  const first = win.registry.get("obo-hotel-search");
  assert.doesNotThrow(() => win.load());
  assert.equal(win.registry.get("obo-hotel-search"), first);
  assert.deepEqual(win.defineCalls, ["obo-hotel-search", "obo-budget-planner"]);
});

test("hotel search builds an open shadow root with bound labels and a submit button", () => {
  const win = setup();
  const e = win.create("obo-hotel-search", { destination: "Lisbon" });
  assert.equal(e.shadowMode, "open");
  const root = e.shadowRoot;
  assert.equal(root.children[0].tagName, "style");
  assert.deepEqual(labelTexts(root), ["Destination", "Check-in", "Check-out", "Adults per room", "Rooms"]);
  root.all(byTag("label")).forEach((l) => assert.match(l.children[1].tagName, /^(input|select)$/));
  const [dest, ci, co] = inputs(root);
  assert.equal(dest.value, "Lisbon");
  assert.equal(ci.getAttribute("type"), "date");
  assert.equal(co.getAttribute("type"), "date");
  assert.equal(ci.value, undefined, "no date prefilled");
  assert.equal(ci.getAttribute("min"), w.todayString());
  const [ad, rm] = selects(root);
  assert.equal(ad.children.length, 8);
  assert.equal(rm.children.length, 4);
  assert.equal(ad.value, "2");
  assert.equal(rm.value, "1");
  const btn = root.find(byTag("button"));
  assert.equal(btn.getAttribute("type"), "submit");
  assert.equal(btn.textContent, "Search");
  assert.equal(form(root).getAttribute("novalidate"), "");
});

test("invalid search shows an inline alert and opens nothing", () => {
  const win = setup();
  const root = win.create("obo-hotel-search").shadowRoot;
  let ev = form(root).dispatch("submit");
  assert.equal(ev.defaultPrevented, true);
  assert.equal(alertText(root), w.LABELS["error-destination"]);
  const [dest, ci, co] = inputs(root);
  dest.value = "Lisbon";
  ci.value = inDays(-1);
  co.value = inDays(2);
  form(root).dispatch("submit");
  assert.equal(alertText(root), w.LABELS["error-check-in"]);
  ci.value = inDays(10);
  co.value = inDays(10);
  form(root).dispatch("submit");
  assert.equal(alertText(root), w.LABELS["error-check-out"]);
  co.value = inDays(41);
  form(root).dispatch("submit");
  assert.equal(alertText(root), w.LABELS["error-nights"]);
  assert.equal(win.opened.length, 0);
});

test("valid search opens the search page in a new tab with noopener and noreferrer", () => {
  const win = setup();
  const root = win.create("obo-hotel-search", { destination: "São Paulo & Co", currency: "brl" }).shadowRoot;
  const [, ci, co] = inputs(root);
  const [ad, rm] = selects(root);
  ci.value = inDays(30);
  co.value = inDays(33);
  ad.value = "3";
  rm.value = "2";
  ci.dispatch("change");
  assert.equal(co.min, ci.value);
  const ev = form(root).dispatch("submit");
  assert.equal(ev.defaultPrevented, true);
  assert.equal(alertText(root), "");
  assert.equal(win.opened.length, 1);
  assert.deepEqual(win.opened[0], [
    "https://onebookingonline.com/search?destination=S%C3%A3o%20Paulo%20%26%20Co&check_in=" + ci.value +
      "&check_out=" + co.value + "&adults=3&rooms=2&cur=BRL&" + UTM,
    "_blank",
    "noopener,noreferrer"
  ]);
});

test("attribute data is only ever text", () => {
  const win = setup();
  const evil = "<img src=x onerror=alert(1)>";
  const e = win.create("obo-hotel-search", {
    destination: evil,
    "label-search": evil,
    labels: JSON.stringify({ rooms: evil }),
    accent: "#fff;background:url(x)",
    currency: "<b>"
  });
  const root = e.shadowRoot;
  assert.equal(root.all(byTag("img")).length, 0);
  assert.equal(inputs(root)[0].value, evil);
  assert.equal(root.find(byTag("button")).textContent, evil);
  assert.ok(labelTexts(root).includes(evil));
  assert.deepEqual(form(root).style.props, {}, "invalid accent ignored");
  const style = root.children[0].textContent;
  assert.ok(!style.includes("url("));
});

test("valid accent sets the colour and a readable text colour", () => {
  const win = setup();
  const f = form(win.create("obo-budget-planner", { accent: "#ffcc00" }).shadowRoot);
  assert.deepEqual(f.style.props, { "--a": "#ffcc00", "--t": "#111111" });
});

test("label attributes translate the planner", () => {
  const win = setup();
  const root = win.create("obo-budget-planner", {
    labels: JSON.stringify({ budget: "Presupuesto total", "adults-only": "Solo adultos", "stars-any": "Cualquiera" }),
    "label-show-trips": "Ver viajes"
  }).shadowRoot;
  assert.deepEqual(labelTexts(root), ["Presupuesto total", "Nights", "Stars"]);
  assert.equal(root.find((n) => n.getAttribute("class") === "go").textContent, "Ver viajes");
  const chips = root.all((n) => n.getAttribute("class") === "c");
  assert.deepEqual(chips.map((c) => c.textContent), ["Beach", "Ski", "Party", "Spa", "Solo adultos"]);
  assert.equal(selects(root)[1].children[0].textContent, "Cualquiera");
});

test("planner defaults come from attributes and are validated", () => {
  const win = setup();
  let root = win.create("obo-budget-planner", { budget: "1200", nights: "5", stars: "4" }).shadowRoot;
  assert.equal(inputs(root)[0].value, "1200");
  assert.equal(inputs(root)[0].getAttribute("min"), "100");
  assert.equal(inputs(root)[0].getAttribute("max"), "100000");
  assert.equal(selects(root)[0].value, "5");
  assert.equal(selects(root)[1].value, "4");
  assert.deepEqual(selects(root)[0].children.map((o) => o.getAttribute("value")), ["2", "3", "4", "5", "7"]);
  assert.deepEqual(selects(root)[1].children.map((o) => o.getAttribute("value")), ["0", "3", "4", "5"]);
  root = win.create("obo-budget-planner", { budget: "60", nights: "6", stars: "2" }).shadowRoot;
  assert.equal(inputs(root)[0].value, undefined);
  assert.equal(selects(root)[0].value, "3");
  assert.equal(selects(root)[1].value, "0");
});

test("planner chips toggle aria-pressed and the planner page opens", () => {
  const win = setup();
  const root = win.create("obo-budget-planner").shadowRoot;
  const group = root.find((n) => n.getAttribute("role") === "group");
  assert.equal(group.getAttribute("aria-labelledby"), group.children[0].getAttribute("id"));
  const chips = root.all((n) => n.getAttribute("class") === "c");
  chips.forEach((c) => {
    assert.equal(c.getAttribute("type"), "button");
    assert.equal(c.getAttribute("aria-pressed"), "false");
  });
  form(root).dispatch("submit");
  assert.equal(alertText(root), w.LABELS["error-budget"]);
  assert.equal(win.opened.length, 0);

  inputs(root)[0].value = "2500";
  chips[4].dispatch("click");
  chips[0].dispatch("click");
  chips[2].dispatch("click");
  chips[2].dispatch("click");
  assert.deepEqual(chips.map((c) => c.getAttribute("aria-pressed")), ["true", "false", "false", "false", "true"]);
  selects(root)[0].value = "7";
  selects(root)[1].value = "5";
  form(root).dispatch("submit");
  assert.equal(alertText(root), "");
  assert.deepEqual(win.opened[0], [
    "https://onebookingonline.com/travel-budget-planner?budget=2500&n=7&vibes=beach,adults_only&stars=5&" + UTM,
    "_blank",
    "noopener,noreferrer"
  ]);
});

test("changing an attribute re-renders in the same shadow root", () => {
  const win = setup();
  const e = win.create("obo-hotel-search");
  const root = e.shadowRoot;
  e.setAttribute("label-search", "Go");
  e.attributeChangedCallback();
  assert.equal(e.shadowRoot, root);
  assert.equal(root.find(byTag("button")).textContent, "Go");
  assert.equal(root.all(byTag("form")).length, 1);
});
