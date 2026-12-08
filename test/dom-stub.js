"use strict";
// A very small hand-made DOM, just enough to run the widget's elements in node:vm.
// It is not a browser: it records what the widget builds so the tests can inspect it.

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "..", "hotel-search-widget.js"), "utf8");

class Node {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.textContent = "";
    const props = {};
    this.style = { props, setProperty(k, v) { props[k] = String(v); } };
  }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
  appendChild(c) { this.children.push(c); return c; }
  replaceChildren(...c) { this.children = c; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  dispatch(type) {
    const ev = { type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    (this.listeners[type] || []).forEach((fn) => fn.call(this, ev));
    return ev;
  }
  all(pred, out = []) {
    if (pred(this)) out.push(this);
    this.children.forEach((c) => c.all(pred, out));
    return out;
  }
  find(pred) { return this.all(pred)[0] || null; }
}

function makeWindow() {
  const opened = [];
  const registry = new Map();
  const defineCalls = [];
  class HTMLElement extends Node {
    constructor() { super("host"); this.shadowRoot = null; }
    attachShadow(opts) {
      if (this.shadowRoot) throw new Error("shadow root already attached");
      this.shadowMode = opts.mode;
      this.shadowRoot = new Node("#shadow");
      return this.shadowRoot;
    }
  }
  const customElements = {
    define(name, cls) {
      defineCalls.push(name);
      if (registry.has(name)) throw new Error("already defined: " + name);
      registry.set(name, cls);
    },
    get(name) { return registry.get(name); }
  };
  const document = { createElement: (tag) => new Node(tag) };
  const win = { open(...args) { opened.push(args); return null; } };
  const context = vm.createContext({ HTMLElement, customElements, document, window: win });
  const load = () => vm.runInContext(SOURCE, context, { filename: "hotel-search-widget.js" });
  function create(name, attrs = {}) {
    const Cls = registry.get(name);
    const e = new Cls();
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.connectedCallback();
    return e;
  }
  return { context, load, create, opened, registry, defineCalls };
}

module.exports = { makeWindow, Node };
