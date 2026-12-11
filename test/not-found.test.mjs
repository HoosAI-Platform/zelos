/**
 * test/not-found.test.mjs — the window title (TT-4071) and the not-found view
 * (TT-4072).
 *
 * ui/app.js is a module with side effects at load (it renders and starts
 * timers), so its routing and title functions are read out of the real source
 * and run in a vm context, the way test/connection-recovery.test.mjs reads
 * parseHash. The pieces that are modules of their own are imported.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { installDom, walk, text } from './helpers/ui-dom.mjs';

const APP = fs.readFileSync(new URL('../ui/app.js', import.meta.url), 'utf8');

function fn(name) {
  const found = new RegExp(`function ${name}\\(\\) \\{[\\s\\S]*?\\n\\}`).exec(APP);
  assert.ok(found, `ui/app.js no longer declares ${name}() where this can read it`);
  return found[0];
}

/** The real VIEWS table, ids and labels only. */
function views() {
  const block = /const VIEWS = \[([\s\S]*?)\];/.exec(APP);
  return [...block[1].matchAll(/\{ id: '([a-z]+)', label: '([A-Za-z]+)'/g)].map(([, id, label]) => ({ id, label }));
}

function parse(location) {
  const context = vm.createContext({ window: { location }, VIEWS: views(), parseConnectionTarget: (t) => t ?? null });
  return vm.runInContext(`${fn('parseHash')}\nparseHash()`, context);
}

test('pageTitle names the screen first and the app second', async () => {
  const { pageTitle } = await import('../ui/lib/title.js');
  assert.equal(pageTitle('Now'), 'Now · Zelos');
  assert.equal(pageTitle(null), 'Zelos');
});

test('every view in the rail gets its own window title, and the title follows the route (TT-4071)', async () => {
  const { pageTitle } = await import('../ui/lib/title.js');
  const context = vm.createContext({
    VIEWS: views(), pageTitle, NOT_FOUND_TITLE: 'Page not found',
    hasToken: () => true, showOnboarding: () => false,
    state: { phase: 'ready', fatal: null }, route: { view: 'now' },
  });
  vm.runInContext(fn('screenTitle'), context);
  const seen = new Set();
  for (const { id, label } of views()) {
    context.route = { view: id };
    const title = vm.runInContext('screenTitle()', context);
    assert.equal(title, `${label} · Zelos`);
    seen.add(title);
  }
  assert.equal(seen.size, views().length, 'two views share a title');

  context.route = { view: 'missing' };
  assert.equal(vm.runInContext('screenTitle()', context), 'Page not found · Zelos');

  context.showOnboarding = () => true;
  assert.equal(vm.runInContext('screenTitle()', context), 'Set up · Zelos');

  context.state = { phase: 'boot', fatal: null };
  assert.equal(vm.runInContext('screenTitle()', context), 'Zelos', 'the loading screen is not a view');
});

test('the title is set on every render that changes the screen, from the shell, not per view', () => {
  // render() is the one place every route change and every phase change passes
  // through; setting it there is what makes the title follow the view.
  const render = /function render\(\{ force = false \} = \{\}\) \{[\s\S]*?\n\}/.exec(APP)[0];
  assert.match(render, /lastRenderKey = key;\s*(?:\/\/.*\n\s*)*document\.title = screenTitle\(\);/);
});

test('an unknown hash or path is the not-found view, never a quiet Now (TT-4072)', () => {
  assert.equal(parse({ pathname: '/', hash: '#/no-such-view' }).view, 'missing');
  assert.equal(parse({ pathname: '/', hash: '#/constructor' }).view, 'missing');
  assert.equal(parse({ pathname: '/old/bookmark', hash: '#/today' }).view, 'missing');
  // ...while every real address still lands where it did.
  assert.equal(parse({ pathname: '/', hash: '' }).view, 'now');
  assert.equal(parse({ pathname: '/', hash: '#/' }).view, 'now');
  assert.equal(parse({ pathname: '/index.html', hash: '#/today' }).view, 'today');
  assert.deepEqual({ ...parse({ pathname: '/', hash: '#/settings/mail' }) }, { view: 'settings', sub: 'mail', connectionId: null });
  assert.equal(parse({ pathname: '/', hash: '#/welcome' }).view, 'welcome');
  for (const { id } of views()) assert.equal(parse({ pathname: '/', hash: `#/${id}` }).view, id);
});

test('the not-found view has a heading, says what happened, and links home', async (t) => {
  installDom(t);
  const { renderNotFound, NOT_FOUND_HEADING_ID } = await import('../ui/views/not-found.js');
  const node = renderNotFound();
  const headings = walk(node).filter((n) => n.tag === 'h1');
  assert.equal(headings.length, 1, 'one level-one heading');
  assert.equal(headings[0].textContent, 'Page not found');
  assert.equal(headings[0].getAttribute('id'), NOT_FOUND_HEADING_ID);
  assert.equal(headings[0].getAttribute('tabindex'), '-1', 'the heading must take focus from script, and only from script');
  assert.match(text(node), /no page at this address/);

  const controls = walk(node).filter((n) => n.tag === 'a' || n.tag === 'button' || n.tag === 'input');
  assert.equal(controls.length, 1, 'the way back is the only control, so it is the first Tab from the heading');
  assert.equal(controls[0].tag, 'a');
  assert.equal(controls[0].getAttribute('href'), '/#/now', 'a full address: a bare hash would keep an unknown path');
  assert.equal(controls[0].textContent, 'Go to Now');
});

test('arriving on the not-found view puts focus on its heading', async (t) => {
  const document = installDom(t);
  const { focusQuietly } = await import('../ui/lib/dom.js');
  const { renderNotFound, NOT_FOUND_HEADING_ID } = await import('../ui/views/not-found.js');
  const main = document.body.appendChild(document.createElement('main'));
  main.appendChild(renderNotFound());
  const context = vm.createContext({ main, focusQuietly, NOT_FOUND_HEADING_ID });
  assert.equal(vm.runInContext(`${fn('focusNotFound')}\nfocusNotFound()`, context), true);
  assert.equal(document.activeElement.tag, 'h1');
  assert.equal(document.activeElement.textContent, 'Page not found');

  // Every road in calls it: a first load (render) and a route change (onRoute).
  const render = /function render\(\{ force = false \} = \{\}\) \{[\s\S]*?\n\}/.exec(APP)[0];
  assert.match(render, /if \(arrivedMissing\) focusNotFound\(\);/);
  assert.match(fn('onRoute'), /focusNotFound\(\)/);
});
