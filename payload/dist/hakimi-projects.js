'use strict';

// Only the isolated preload of a tabbed hub participates. No new API is
// exposed to the (possibly SSH-served) page or to embedded browser views.
const CHANNEL = 'hakimi:projects';
const peers = new Map();
const clean = (s, max) => typeof s === 'string'
  ? s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max)
  : '';

function normalizeRows(rows) {
  const result = new Map();
  if (!Array.isArray(rows)) return [];
  for (const row of rows.slice(0, 12)) {
    if (typeof row?.id !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(row.id)) continue;
    const title = clean(row.title, 120);
    if (!title || result.has(row.id)) continue;
    result.set(row.id, { id: row.id, title, selected: row.selected === true, running: row.running === true });
  }
  return [...result.values()];
}

function hubPage(wc) {
  if (wc.isDestroyed()) return false;
  try {
    const url = new URL(wc.getURL());
    return ['http:', 'https:'].includes(url.protocol) && ['127.0.0.1', 'localhost'].includes(url.hostname);
  } catch { return false; }
}

function deliver(peer, message) {
  if (!peer.ready || !hubPage(peer.wc)) return;
  try { peer.wc.send(CHANNEL, message); } catch { /* Closing or reloading. */ }
}

function broadcast() {
  const projects = Array.from(peers.values(), p => ({
    id: p.wc.id, remote: p.remote, host: p.host, collapsed: p.collapsed,
    connected: p.ready && p.connected, name: p.name, rows: p.rows,
  })).sort((a, b) => Number(a.remote) - Number(b.remote));
  for (const p of peers.values()) deliver(p, { type: 'list', self: p.wc.id, projects });
}

function attachProjectWindow(win, wc, remote, label) {
  if (!wc?.ipc || peers.has(wc.id)) return;
  const bus = wc.ipc;
  const peer = {
    wc, win, remote, host: remote ? clean(label, 160) : '', ready: false,
    connected: false, collapsed: false, name: '', rows: [],
  };
  peers.set(wc.id, peer);
  const receive = (event, msg) => {
    if (event.sender !== wc || event.senderFrame !== wc.mainFrame || !hubPage(wc) || !msg) return;
    if (msg.type === 'snapshot') {
      peer.ready = true;
      peer.connected = !remote || msg.connected === true;
      peer.rows = normalizeRows(msg.rows);
      peer.name = clean(msg.name, 64);
      broadcast();
      return;
    }
    if (!peer.ready || !win.isFocused() || !Number.isSafeInteger(msg.id)) return;
    const target = peers.get(msg.id);
    if (!target || target.win.isDestroyed()) return;
    if (msg.type === 'collapse') {
      target.collapsed = !target.collapsed;
      broadcast();
      return;
    }
    if (!['focus', 'chat', 'new', 'all', 'picker'].includes(msg.type)) return;
    if (msg.type === 'picker' && target.remote) return;
    if (msg.type === 'chat' && !target.rows.some(r => r.id === msg.chat)) return;
    if (msg.type !== 'focus' && (!target.ready || !hubPage(target.wc))) return;
    if (target.win.isMinimized()) target.win.restore();
    // Selecting an existing native tab keeps its session and SOCKS tunnel alive.
    if (!target.win.isFocused()) {
      target.win.show();
      target.win.focus();
    }
    if (msg.type !== 'focus') deliver(target, { type: msg.type, chat: msg.type === 'chat' ? msg.chat : undefined });
  };
  const reset = () => {
    if (!peer.ready) return;
    peer.ready = false;
    peer.rows = [];
    peer.name = '';
    broadcast();
  };
  const navigation = (_event, details, sameDocument, mainFrame) => {
    if (typeof details === 'object' && details) {
      if (details.isMainFrame && !details.isSameDocument) reset();
    } else if (mainFrame && !sameDocument) reset();
  };
  const dispose = () => {
    if (!peers.delete(wc.id)) return;
    bus.removeListener(CHANNEL, receive);
    wc.removeListener('did-start-navigation', navigation);
    wc.removeListener('render-process-gone', reset);
    wc.removeListener('destroyed', dispose);
    win.removeListener('closed', dispose);
    broadcast();
  };
  bus.on(CHANNEL, receive);
  wc.on('did-start-navigation', navigation);
  wc.on('render-process-gone', reset);
  wc.once('destroyed', dispose);
  win.once('closed', dispose);
  broadcast();
}

module.exports = { attachProjectWindow, normalizeRows };
