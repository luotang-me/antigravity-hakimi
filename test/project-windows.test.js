'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { attachProjectWindow, normalizeRows } = require('../payload/dist/hakimi-projects');
const tabs = require('../payload/dist/hakimi-window-tabs');

const CHANNEL = 'hakimi:projects';
const CHAT = '11111111-0000-4000-8000-000000000001';
const OTHER = '22222222-0000-4000-8000-000000000002';

function workspace(t) {
  let focused;
  const windows = [];
  const merged = [];
  t.after(() => {
    for (const win of windows) win.emit('closed');
  });
  function open(id, host = '', context) {
    const messages = [];
    const wc = Object.assign(new EventEmitter(), {
      id, mainFrame: {}, ipc: new EventEmitter(),
      url: `https://127.0.0.1:${8000 + id}/`,
      getURL: () => wc.url,
      isDestroyed: () => false,
      send: (channel, message) => messages.push({ channel, message }),
    });
    const win = Object.assign(new EventEmitter(), {
      webContents: wc, tabbingIdentifier: context?.windowOptions.tabbingIdentifier,
      isDestroyed: () => false,
      isFocused: () => win === focused,
      isMinimized: () => win.minimized,
      restore: () => { win.minimized = false; },
      show: () => { win.shown = true; },
      focus: () => { focused = win; win.emit('focus'); },
      addTabbedWindow: child => merged.push(child.webContents.id),
    });
    windows.push(win);
    focused ??= win;
    if (context) tabs.attachWindowToTabGroup(win, context);
    else attachProjectWindow(win, wc, Boolean(host), host);
    function send(msg, overrides = {}) {
      wc.ipc.emit(CHANNEL, { sender: wc, senderFrame: wc.mainFrame, ...overrides }, msg);
    }
    return {
      win, wc, send,
      snapshot: (title, chat = CHAT) => send({ type: 'snapshot', connected: true, rows: [{ id: chat, title }] }),
      projects: () => {
        const entry = messages.findLast(m => m.message.type === 'list');
        assert.equal(entry?.channel, CHANNEL);
        assert.equal(entry.message.self, id);
        return entry.message.projects;
      },
      actions: () => messages.filter(m => m.message.type !== 'list').map(m => m.message),
    };
  }
  return { open, merged };
}

test('one local and two SSH projects keep same-ID chats scoped to their own windows', t => {
  const { open } = workspace(t);
  const a = open(31, 'dev-a');
  const local = open(1);
  const b = open(63, 'dev-b');
  local.win.focus();
  local.snapshot('Mac');
  a.snapshot('Build');
  b.snapshot('Deploy');
  for (const peer of [local, a, b]) {
    assert.deepEqual(peer.projects().map(p => [p.id, p.host, p.remote, p.connected, p.rows[0].title]), [
      [1, '', false, true, 'Mac'], [31, 'dev-a', true, true, 'Build'], [63, 'dev-b', true, true, 'Deploy'],
    ]);
  }
  a.win.minimized = true;
  local.send({ type: 'chat', id: 31, chat: CHAT });
  assert.equal(a.win.minimized, false);
  assert.ok(a.win.shown && a.win.isFocused());
  assert.deepEqual(a.actions(), [{ type: 'chat', chat: CHAT }]);
  assert.deepEqual(b.actions(), []);
  a.send({ type: 'chat', id: 63, chat: CHAT });
  assert.ok(b.win.isFocused());
  assert.deepEqual(b.actions(), [{ type: 'chat', chat: CHAT }]);
  assert.equal(a.actions().length, 1);
  assert.deepEqual(local.actions(), []);
  b.send({ type: 'new', id: 1 });
  assert.ok(local.win.isFocused());
  assert.equal(local.actions().at(-1).type, 'new');
  assert.equal(local.projects().length, 3);
});

test('project actions require a focused hub main frame and a valid destination', t => {
  const { open } = workspace(t);
  const local = open(1);
  const remote = open(2, 'dev');
  local.snapshot('Local', OTHER);
  remote.snapshot('Remote');
  const focus = { type: 'focus', id: 2 };
  for (const overrides of [{ sender: remote.wc }, { senderFrame: {} }]) {
    local.send(focus, overrides);
    local.send({ type: 'snapshot', rows: [] }, overrides);
    assert.ok(local.win.isFocused());
    assert.equal(remote.projects()[0].rows[0].id, OTHER);
  }
  local.wc.url = 'https://localhost.example.org/';
  local.send(focus);
  local.send({ type: 'snapshot', rows: [] });
  assert.ok(local.win.isFocused());
  assert.equal(remote.projects()[0].rows[0].id, OTHER);
  local.wc.url = 'http://localhost:8001/';
  local.send({ type: 'chat', id: 2, chat: OTHER });
  local.send({ type: 'chat', id: '2', chat: CHAT });
  local.send({ type: 'picker', id: 2 });
  local.send({ type: 'unknown', id: 2 });
  remote.send({ type: 'collapse', id: 1 });
  assert.equal(local.projects()[0].collapsed, false);
  assert.ok(local.win.isFocused());
  assert.deepEqual(remote.actions(), []);
  local.send(focus);
  assert.ok(remote.win.isFocused());
  remote.send({ type: 'picker', id: 1 });
  assert.ok(local.win.isFocused());
  assert.equal(local.actions().at(-1).type, 'picker');
});

test('reload, renderer exit and closure invalidate only the affected project', t => {
  const { open } = workspace(t);
  const local = open(1);
  const a = open(2, 'first');
  const b = open(3, 'second');
  local.snapshot('Local');
  a.snapshot('First');
  b.snapshot('Second');
  attachProjectWindow(a.win, a.wc, true, 'duplicate');
  assert.equal(a.wc.ipc.listenerCount(CHANNEL), 1);
  a.wc.emit('did-start-navigation', {}, { isMainFrame: true, isSameDocument: true });
  a.wc.emit('did-start-navigation', {}, { isMainFrame: false, isSameDocument: false });
  assert.equal(local.projects()[1].rows[0].title, 'First');
  a.wc.emit('did-start-navigation', {}, { isMainFrame: true, isSameDocument: false });
  assert.equal(local.projects()[1].connected, false);
  assert.deepEqual(local.projects()[1].rows, []);
  local.send({ type: 'chat', id: 2, chat: CHAT });
  assert.ok(local.win.isFocused());
  a.snapshot('Reconnected');
  assert.equal(local.projects()[1].connected, true);
  a.wc.emit('render-process-gone');
  assert.equal(local.projects()[1].connected, false);
  assert.equal(local.projects()[2].rows[0].title, 'Second');
  a.wc.emit('destroyed');
  assert.deepEqual(local.projects().map(p => p.id), [1, 3]);
  b.win.emit('closed');
  assert.deepEqual(local.projects().map(p => p.id), [1]);
  for (const peer of [a, b]) {
    assert.equal(peer.wc.ipc.listenerCount(CHANNEL), 0);
    assert.equal(peer.wc.listenerCount('did-start-navigation'), 0);
    assert.equal(peer.wc.listenerCount('render-process-gone'), 0);
    peer.snapshot('Stale');
  }
  assert.deepEqual(local.projects().map(p => p.id), [1]);
});

test('only compact, unique conversation metadata appears in project snapshots', () => {
  assert.deepEqual(normalizeRows([
    null, { id: '/c/123', title: 'Invalid' }, { id: OTHER, title: '  ' },
    { id: CHAT, title: '  A\nB\u202e ', running: true, selected: 'false', content: 'private' },
    { id: CHAT, title: 'Duplicate' },
  ]), [{ id: CHAT, title: 'A B', running: true, selected: false }]);
});

test('only all-window tabs opt in, retaining SSH arguments, partitions and preload preferences', t => {
  const before = process.env.AG_METER_STATE_DIR;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakimi-projects-'));
  process.env.AG_METER_STATE_DIR = dir;
  tabs.resetWindowTabsStateForTest();
  const { open, merged } = workspace(t);
  t.after(() => {
    tabs.resetWindowTabsStateForTest();
    if (before === undefined) delete process.env.AG_METER_STATE_DIR;
    else process.env.AG_METER_STATE_DIR = before;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const electron = { app: new EventEmitter() };
  const env = { platform: 'darwin', electron };
  const setMode = mode => tabs.saveWindowTabsSettings({ mode, alwaysShowTabBar: false }, env);
  const args = ['--agy-backend=ssh', '--existing-option'];
  const remote = { partition: 'persist:ssh-dev', additionalArguments: args, titleSuffix: ' (SSH: dev)' };
  for (const mode of ['off', 'ssh-only']) {
    setMode(mode);
    const opts = { webPreferences: { additionalArguments: args.slice() } };
    tabs.applyWindowTabOptions(opts, { ...env, options: remote });
    assert.deepEqual(opts.webPreferences.additionalArguments, args);
  }
  setMode('all');
  function attach(id, options) {
    const prefs = { preload: '/fixture/preload.js', contextIsolation: true, sandbox: true,
      partition: options.partition, additionalArguments: options.additionalArguments };
    const windowOptions = { webPreferences: { ...prefs } };
    const context = { ...env, options, windowOptions };
    tabs.applyWindowTabOptions(windowOptions, context);
    tabs.applyWindowTabOptions(windowOptions, context);
    assert.equal(windowOptions.tabbingIdentifier, tabs.TAB_GROUP_ALL);
    assert.deepEqual(windowOptions.webPreferences, {
      ...prefs, additionalArguments: [...(options.additionalArguments || []), '--hakimi-projects', '--hakimi-projects-lang=zh-CN'],
    });
    return open(id, '', context);
  }
  const local = attach(1, {});
  const ssh = attach(2, remote);
  assert.deepEqual(merged, [2]);
  local.snapshot('Local');
  ssh.snapshot('Remote');
  assert.deepEqual(local.projects().map(p => [p.remote, p.host]), [[false, ''], [true, 'dev']]);
  const partitionOnly = { webPreferences: { partition: 'persist:ssh-other' } };
  tabs.applyWindowTabOptions(partitionOnly, env);
  assert.ok(partitionOnly.webPreferences.additionalArguments.includes('--hakimi-projects-remote'));
});
