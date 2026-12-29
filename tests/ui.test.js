'use strict';
/* Test dymny interfejsu na minimalnej atrapie DOM: formularz i wyniki renderują się bez wyjątków. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeDom() {
  const byId = {};
  class Node {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.attrs = {};
      this.listeners = {};
      this._text = '';
      this.className = '';
      this.disabled = false;
      this.checked = false;
      this.hidden = false;
      this.innerHTML = '';
    }
    setAttribute(k, v) {
      this.attrs[k] = v;
      if (k === 'id') byId[v] = this;
      if (k === 'checked') this.checked = true;
      if (k === 'hidden') this.hidden = true;
    }
    appendChild(c) {
      this.children.push(c);
      return c;
    }
    removeChild(c) {
      this.children = this.children.filter((x) => x !== c);
    }
    addEventListener(t, fn) {
      (this.listeners[t] = this.listeners[t] || []).push(fn);
    }
    set textContent(v) {
      this._text = v;
      this.children = [];
    }
    get textContent() {
      return this._text + this.children.map((c) => c.textContent).join('');
    }
    click() {}
    walk(fn) {
      fn(this);
      this.children.forEach((c) => c.walk && c.walk(fn));
    }
  }
  const document = {
    body: new Node('body'),
    createElement: (t) => new Node(t),
    createTextNode: (t) => {
      const n = new Node('#text');
      n._text = t;
      n.walk = (fn) => fn(n);
      return n;
    },
    getElementById: (id) => byId[id] || (byId[id] = new Node('div')),
    querySelectorAll: (sel) => {
      const m = /name="([^"]+)"/.exec(sel);
      const out = [];
      (byId['form-root'] || document.body).walk((n) => {
        if (m && n.attrs && n.attrs.name === m[1]) out.push(n);
      });
      return out;
    }
  };
  return { document, byId };
}

function boot() {
  const { document, byId } = makeDom();
  const store = {};
  const window = {
    localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => (store[k] = v) },
    print() {},
    confirm: () => true
  };
  const ctx = { window, document, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob: class {}, setTimeout, Date };
  ctx.self = window;
  vm.createContext(ctx);
  ['engine/questions.js', 'engine/audit.js', 'engine/report.js'].forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
  });
  window.B3Questions = ctx.window.B3Questions || window.B3Questions;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets/app.js'), 'utf8'), ctx, { filename: 'app.js' });
  return { document, byId, window, store };
}

test('interfejs: formularz ma 14 pytań w fieldset z legend, a wyniki renderują się', () => {
  const { document } = boot();
  let fieldsets = 0;
  let legends = 0;
  let radios = 0;
  document.getElementById('form-root').walk((n) => {
    if (n.tag === 'fieldset') fieldsets++;
    if (n.tag === 'legend') legends++;
    if (n.tag === 'input' && n.attrs.type === 'radio') radios++;
  });
  assert.equal(fieldsets, 14);
  assert.equal(legends, 14);
  assert.ok(radios >= 14 * 3);
  const results = document.getElementById('results-body').textContent;
  assert.ok(results.includes('Brak odpowiedzi'));
  assert.ok(!results.includes('NaN'));
});

test('interfejs: odpowiedź uruchamia przeliczenie i pokazuje czerwoną flagę', () => {
  const { document, store } = boot();
  const inputs = document.querySelectorAll('input[name="q-7"]');
  const nie = inputs.find((i) => i.attrs.value === 'nie');
  nie.listeners.change.forEach((fn) => fn());
  const results = document.getElementById('results-body').textContent;
  assert.ok(results.includes('Czerwone flagi'));
  assert.ok(results.includes('Wysokie'));
  assert.ok(JSON.parse(Object.values(store)[0])['7'] === 'nie');
});

test('interfejs: pytanie 4 = Nie wyłącza pytanie 5', () => {
  const { document } = boot();
  document
    .querySelectorAll('input[name="q-4"]')
    .find((i) => i.attrs.value === 'nie')
    .listeners.change.forEach((fn) => fn());
  document.querySelectorAll('input[name="q-5"]').forEach((i) => assert.equal(i.disabled, true));
});
