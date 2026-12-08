"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const WIDGET = path.join(ROOT, "hotel-search-widget.js");
const source = fs.readFileSync(WIDGET, "utf8");

function repoFiles(dir = ROOT, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) repoFiles(full, out);
    else out.push(full);
  }
  return out;
}

test("the widget has no network, storage, tracking or dynamic code", () => {
  const banned = [
    "fetch(", "XMLHttpRequest", "sendBeacon", "document.cookie", "localStorage", "sessionStorage",
    "indexedDB", "WebSocket", "EventSource", "import(", "eval(", "new Function", "innerHTML",
    "navigator.userAgent", "outerHTML", "insertAdjacentHTML", "document.write", "setTimeout",
    "setInterval", "navigator.", "location", "<img", "url("
  ];
  for (const word of banned) assert.ok(!source.includes(word), "found " + word);
});

test("the only host in the widget is onebookingonline.com", () => {
  const hosts = [...source.matchAll(/[a-z][a-z0-9+.-]*:\/\/([^/\s"'`)?#]+)/gi)].map((m) => m[1].toLowerCase());
  assert.ok(hosts.length > 0);
  for (const h of hosts) assert.equal(h, "onebookingonline.com");
  assert.doesNotMatch(source, /["'`]\/\/[a-z0-9]/i, "no protocol relative address");
  assert.equal((source.match(/https:\/\/onebookingonline\.com/g) || []).length, 1, "one base constant");
});

test("the widget opens pages only with noopener,noreferrer and has no fallback navigation", () => {
  assert.equal(source.split("window.open(").length, 2, "exactly one window.open");
  assert.ok(source.includes('window.open(box.link(), "_blank", "noopener,noreferrer");'));
  assert.equal(source.split("referrer").length, 2, "the word referrer appears exactly once");
  assert.equal(source.indexOf("referrer"), source.indexOf('"noopener,noreferrer"') + 12, "only inside the features string");
  assert.doesNotMatch(source, /\.href\s*=|\.assign\(|\.replace\(\s*box/, "no navigation of the host page");
});

test("size: under 16 KB", () => {
  const bytes = fs.statSync(WIDGET).size;
  assert.ok(bytes < 16384, bytes + " bytes");
});

test("no em dash, en dash or emoji in any file", () => {
  for (const file of repoFiles()) {
    const text = fs.readFileSync(file, "utf8");
    assert.ok(!/[\u2013\u2014]/.test(text), "dash in " + path.relative(ROOT, file));
    assert.ok(!/\p{Extended_Pictographic}/u.test(text), "emoji in " + path.relative(ROOT, file));
  }
});

test("no e-mail address other than the support one", () => {
  for (const file of repoFiles()) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []) {
      assert.equal(m, "support@onebookingonline.com", "address in " + path.relative(ROOT, file));
    }
  }
});

test("the demo page loads the widget by relative path and references no external host", () => {
  const html = fs.readFileSync(path.join(ROOT, "demo", "index.html"), "utf8");
  assert.match(html, /<script src="\.\.\/hotel-search-widget\.js"><\/script>/);
  assert.doesNotMatch(html, /[a-z][a-z0-9+.-]*:\/\//i, "no absolute URL");
  assert.doesNotMatch(html, /(src|href|action)\s*=\s*["']?\/\//i, "no protocol relative URL");
  assert.doesNotMatch(html, /@import|url\(/i, "no CSS imports");
  assert.ok(html.includes("<obo-hotel-search"));
  assert.ok(html.includes("<obo-budget-planner"));
});

test("package.json has no dependencies", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.private, true);
  assert.deepEqual(pkg.scripts, { test: "node --test" });
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
});
