// Packed into the sandboxed hub preload, never into the page's main world.
// Each document owns its native rows. Only a trusted click in this closed
// shadow tree can ask the main process to select a different window.
;(function installProjectSidebar() {
  if (!process.isMainFrame || !process.contextIsolated || !process.argv.includes('--hakimi-projects')) return;
  if (!['http:', 'https:'].includes(location.protocol) || !['127.0.0.1', 'localhost'].includes(location.hostname)) return;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installProjectSidebar, { once: true });
    return;
  }
  const ipc = electron_1.ipcRenderer;
  const remote = process.argv.includes('--agy-backend=ssh') || process.argv.includes('--hakimi-projects-remote');
  const channel = 'hakimi:projects';
  const rowSelector = '[data-testid="conversation-row-sidebar"][data-cascade-id]';
  const newSelector = '[data-testid="new-conversation-button"]';
  const css = ":host {\n  display: block;\n  position: relative;\n  flex: none;\n  z-index: 2;\n  min-width: 0;\n  color: inherit;\n  font: inherit;\n  --subtle: color-mix(in srgb, currentColor 62%, transparent);\n  --hover: color-mix(in srgb, currentColor 7%, transparent);\n  --selection: color-mix(in srgb, currentColor 11%, transparent);\n  -webkit-app-region: no-drag;\n}\n* { box-sizing: border-box; }\n:host([hidden]), [hidden] { display: none !important; }\nbutton, input {\n  -webkit-app-region: no-drag;\n  color: inherit;\n  font: inherit;\n  background: transparent;\n  border: none;\n  border-radius: 8px;\n  min-width: 0;\n  text-align: left;\n  padding: 0;\n}\nbutton {\n  cursor: pointer;\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  height: 31px;\n  flex-shrink: 0;\n  user-select: none;\n}\nbutton:enabled:hover, .project:hover, .project:focus-within { background: var(--hover); }\nbutton:focus-visible, input:focus-visible { outline: 2px solid var(--ring, #478dff); outline-offset: -2px; }\nbutton:disabled { opacity: .45; cursor: default; }\nsvg { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }\n.header, .project, .search { display: flex; align-items: center; gap: 2px; }\n.header { padding: 0 10px 3px; }\n.heading { padding: 0 6px; font-size: .92em; color: var(--subtle); font-weight: 550; gap: 5px; margin-right: auto; }\n.heading svg { width: 13px; height: 13px; }\n.heading[aria-expanded=false] svg { transform: rotate(-90deg); }\n.tool, .submit { justify-content: center; width: 26px; height: 26px; color: var(--subtle); }\n.tool:hover, .submit:enabled { color: inherit; }\n.panel {\n  position: absolute;\n  inset: 100% 0 auto;\n  display: flex;\n  flex-direction: column;\n  min-height: 0;\n  overflow: hidden;\n}\n.tree, .choices { overflow-y: auto; overscroll-behavior: contain; padding: 0 8px 12px; scrollbar-width: thin; scrollbar-color: transparent transparent; }\n.tree:hover, .choices:hover { scrollbar-color: var(--selection) transparent; }\nsection + section { margin-top: 6px; }\n.project { border-radius: 9px; padding: 0 5px 0 2px; min-height: 32px; }\n.folder { width: 28px; position: relative; justify-content: center; }\n.folder svg + svg { width: 10px; height: 10px; color: #30a3cf; position: absolute; right: 3px; bottom: 4px; background: var(--sidebar,Canvas); border-radius: 50%; stroke-width: 2; }\n.folder:hover svg:first-child, .folder:hover svg + svg { visibility: hidden; }\n.folder:hover::after {\n  content: ''; position: absolute; width: 6px; height: 6px; border: solid currentColor;\n  border-width: 0 1.5px 1.5px 0; transform: rotate(45deg) translateY(-2px);\n}\n.folder[aria-expanded=false]:hover::after { transform: rotate(-45deg); }\n.name { flex: 1; font-weight: 470; padding-right: 3px; }\n.name:enabled:hover { background: transparent; }\n.label, .alias { min-width: 0; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }\n.alias { color: var(--subtle); max-width: 45%; margin-left: auto; font-size: .86em; }\n.dot, .running { width: 8px; height: 8px; flex: none; border-radius: 50%; margin: 0 6px; background: var(--subtle); }\n.online { background: #16b45d; }\n.running { background: #478dff; margin-left: auto; }\n.compose { display: none; }\n.project:hover .compose, .project:focus-within .compose, .current .compose { display: flex; }\n.chat { width: 100%; padding: 0 8px 0 34px; font-weight: 400; border-radius: 10px; }\n.chat[aria-current=page] { background: var(--selection); font-weight: 500; }\n.more { height: 25px; color: var(--subtle); font-size: .88em; }\n.restore { width: 100%; padding: 0 8px; }\n.picker { display: flex; flex-direction: column; min-height: 0; margin: 0; }\n.search { margin: 4px 11px 7px; padding: 2px 3px; background: var(--hover); border: 1px solid var(--selection); border-radius: 10px; }\n.search input { padding: 6px; flex: 1; user-select: text; }\n.choice { width: 100%; padding: 0 8px; }\n.choice svg { color: var(--subtle); }\n.notice { font-size: .92em; line-height: 1.45; color: var(--subtle); overflow-wrap: anywhere; overflow-y: auto; padding: 4px 15px 8px; max-height: 44%; }\n.error { color: light-dark(#b33624,#ff9f88); }\n";
  const icons = {
    folder: 'M3 7V5a1 1 0 0 1 1-1h5l2.5 3H20a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',
    open: 'M3 17V5a1 1 0 0 1 1-1h5l2.5 3H19a1 1 0 0 1 1 1v2M3 18l3-7h16l-3 8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-2Z',
    globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z',
    new: 'M13 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-7M10 14l1-4 8-8 3 3-8 8-4 1Z',
    plus: 'M5 12h14M12 5v14', close: 'M6 6l12 12M6 18 18 6', down: 'm6 9 6 6 6-6',
    list: 'M4 6h1m3 0h12M4 12h1m3 0h12M4 18h1m3 0h12',
    terminal: 'M3 4h18v16H3ZM7 9l3 3-3 3m6 0h4',
  };
  const language = process.argv.find(arg => arg.startsWith('--hakimi-projects-lang='))?.split('=')[1];
  const locale = (language || document.documentElement?.lang || navigator.language).toLowerCase();
  const zh = locale.startsWith('zh');
  const tw = /^zh-(tw|hk|hant)/.test(locale);
  const tr = (cn, en, traditional = cn) => zh ? (tw ? traditional : cn) : en;
  const title = tr('项目', 'Projects', '專案');
  const connect = tr('连接 SSH', 'Connect SSH', '連接 SSH');
  const showAll = tr('全部会话', 'All conversations', '所有對話');
  const newChat = tr('新建会话', 'New conversation', '新增對話');

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', icons[name]);
    svg.append(path);
    return svg;
  }
  function button(cls, label, action, symbol) {
    const b = el('button', cls);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    if (symbol) b.append(icon(symbol));
    b.addEventListener('click', e => {
      e.stopPropagation();
      if (e.isTrusted) action();
    });
    return b;
  }
  const send = (type, id, chat) => ipc.send(channel, { type, id, chat });
  let self, projects = [], source, nav, lastSnapshot, statusTimer, pending;
  let expanded = true, picker = false, online = !remote, busy = false;
  const host = el('div');
  host.id = 'hakimi-project-sidebar';
  host.hidden = true;
  const root = host.attachShadow({ mode: 'closed' });
  const header = el('div', 'header');
  const toggle = button('heading', title, () => setExpanded(!expanded));
  toggle.append(el('span', '', title), icon('down'));
  const listButton = button('tool', showAll, () => setExpanded(false), 'list');
  const add = button('tool', connect, () => {
    const local = projects.find(p => !p.remote);
    if (!remote) {
      if (picker) closePicker();
      else openPicker();
    } else if (local) {
      send('picker', local.id);
    } else {
      // No local hub left: ask the official SSH bridge to restore one.
      ipc.invoke('ssh:open-local-window').catch(() => notice(tr('无法打开本机窗口', 'Unable to open Mac window', '無法開啟本機視窗')));
    }
  }, 'plus');
  header.append(toggle, listButton, add);
  const panel = el('div', 'panel');
  const tree = el('div', 'tree');
  const status = el('div', 'notice');
  status.setAttribute('role', 'status');
  status.hidden = true;
  const form = el('form', 'picker');
  form.hidden = true;
  const input = el('input');
  input.placeholder = tr('搜索或输入 user@host', 'Search or enter user@host', '搜尋或輸入 user@host');
  input.setAttribute('aria-label', connect);
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.maxLength = 256;
  const submit = button('submit', connect, connectTypedHost, 'terminal');
  const choices = el('div', 'choices');
  const search = el('div', 'search');
  search.append(input, submit);
  form.append(search, choices);
  panel.append(status, form, tree);
  root.append(el('style', '', css), header, panel);

  function notice(text, error = true) {
    status.textContent = text;
    status.hidden = !text;
    status.classList.toggle('error', error);
  }
  function setExpanded(value) {
    expanded = value;
    panel.hidden = !value;
    toggle.setAttribute('aria-expanded', String(value));
    listButton.hidden = !value;
    if (!value) closePicker();
    // Keep the native virtual list laid out and populated for session routing.
    if (source) source.style.visibility = self && value ? 'hidden' : '';
  }
  function render() {
    const scrollTop = tree.scrollTop;
    const focusKey = root.activeElement?.dataset.key;
    const fragment = document.createDocumentFragment();
    if (!projects.some(p => !p.remote) && remote) {
      const local = button('restore', 'Mac', () => ipc.invoke('ssh:open-local-window').catch(() => {}), 'folder');
      local.append(el('span', '', 'Mac'));
      fragment.append(local);
    }
    for (const p of projects) {
      const active = p.id === self;
      const group = el('section', active ? 'current' : '');
      const row = el('div', 'project');
      const label = p.name || (p.remote ? p.host || 'SSH' : 'Mac');
      const hint = p.remote && label !== p.host ? p.host : '';
      const folder = button('folder', (p.collapsed ? tr('展开', 'Expand', '展開') : tr('收起', 'Collapse')) + ' ' + label,
        () => send('collapse', p.id), p.collapsed ? 'folder' : 'open');
      folder.dataset.key = 'fold' + p.id;
      folder.setAttribute('aria-expanded', String(!p.collapsed));
      if (p.remote) folder.append(icon('globe'));
      const name = button('name', hint ? label + ' · ' + hint : label, () => {
        if (p.collapsed) send('collapse', p.id);
        if (!active) send('focus', p.id);
      });
      if (active) name.setAttribute('aria-current', 'true');
      name.dataset.key = 'host' + p.id;
      name.append(el('span', 'label', label));
      if (hint) name.append(el('span', 'alias', hint));
      row.append(folder, name);
      if (p.remote) {
        const dot = el('span', p.connected ? 'dot online' : 'dot');
        dot.title = p.connected ? tr('SSH 已连接', 'SSH connected', 'SSH 已連線') : tr('SSH 未连接', 'SSH offline', 'SSH 未連線');
        dot.setAttribute('role', 'img');
        dot.setAttribute('aria-label', dot.title);
        row.append(dot);
      }
      const compose = button('tool compose', newChat + ' · ' + label, () => send('new', p.id), 'new');
      compose.disabled = !p.connected;
      compose.dataset.key = 'new' + p.id;
      row.append(compose);
      group.append(row);
      if (!p.collapsed) {
        const available = p.rows.slice(0, 4);
        const selected = p.rows.find(item => item.selected);
        if (selected && !available.includes(selected)) available[3] = selected;
        for (const item of available) {
          const b = button('chat', item.title, () => send('chat', p.id, item.id));
          b.dataset.key = p.id + '/' + item.id;
          b.append(el('span', 'label', item.title));
          if (item.running) b.append(el('span', 'running'));
          if (item.selected && active) b.setAttribute('aria-current', 'page');
          group.append(b);
        }
        if (p.rows.length > available.length || (active && !available.length)) {
          const more = button('chat more', showAll, () => send('all', p.id));
          more.textContent = showAll;
          group.append(more);
        }
      }
      fragment.append(group);
    }
    tree.replaceChildren(fragment);
    tree.scrollTop = scrollTop;
    if (focusKey) Array.from(tree.querySelectorAll('button')).find(b => b.dataset.key === focusKey)?.focus({ preventScroll: true });
  }

  // The host picker is local-only. Always pass the original config file
  // through to the official bridge, including for identically named hosts.
  let hosts = [];
  function filterHosts() {
    const term = input.value.trim().toLowerCase();
    choices.replaceChildren();
    for (const item of hosts.filter(h => h.host.toLowerCase().includes(term)).slice(0, 60)) {
      const b = button('choice', item.host + (item.configFile ? '\n' + item.configFile : ''),
        () => connectHost(item.host, item.configFile), 'terminal');
      b.append(el('span', 'label', item.host));
      if (item.configFile) b.append(el('span', 'alias', item.configFile.split('/').pop()));
      b.disabled = busy;
      choices.append(b);
    }
    submit.disabled = busy || !term;
  }
  function closePicker() {
    picker = false;
    tree.hidden = false;
    form.hidden = true;
    add.replaceChildren(icon('plus'));
    add.setAttribute('aria-label', add.title = connect);
    if (!busy) notice('');
  }
  async function openPicker() {
    if (remote) return;
    setExpanded(true);
    picker = true;
    tree.hidden = true;
    form.hidden = false;
    add.replaceChildren(icon('close'));
    add.setAttribute('aria-label', add.title = tr('返回项目', 'Back to projects', '返回專案'));
    input.value = '';
    input.focus();
    filterHosts();
    try {
      const res = await ipc.invoke('ssh:list-hosts', {});
      const recent = res.recent || (res.recentHosts || []).map(h => ({ host: h }));
      const configured = (res.configHosts || []).map(h => ({ host: h }));
      const seen = new Set();
      hosts = [...recent, ...configured].filter(entry => {
        if (!entry || typeof entry.host !== 'string' || !entry.host.trim()) return false;
        const key = JSON.stringify([entry.host, entry.configFile]);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      filterHosts();
    } catch {
      if (picker) notice(tr('读取主机列表失败，可手动输入地址', 'Type a host to connect', '讀取主機列表失敗，可手動輸入地址'));
    }
  }
  function connectTypedHost() {
    const text = input.value.trim();
    const matches = hosts.filter(h => h.host === text);
    if (matches.length > 1) return notice(tr('请选择下方对应的配置文件', 'Choose the configuration below', '請選擇下方對應的設定檔'));
    connectHost(text, matches[0]?.configFile);
  }
  async function connectHost(hostname, configFile) {
    if (remote || !hostname || busy) return;
    busy = true;
    input.disabled = true;
    filterHosts();
    notice(tr('正在连接 ', 'Connecting to ', '正在連接 ') + hostname + '…', false);
    try {
      const result = await ipc.invoke('ssh:connect', hostname, { configFile });
      if (result?.ok) closePicker();
      notice(result?.ok ? '' : result?.message || tr('连接失败', 'Connection failed', '連接失敗'));
    } catch (err) {
      notice(err.message);
    } finally {
      busy = false;
      input.disabled = false;
      filterHosts();
    }
  }
  form.addEventListener('submit', e => e.preventDefault());
  input.addEventListener('input', filterHosts);
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (!e.isTrusted || e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      connectTypedHost();
    }
    if (e.key === 'Escape') {
      closePicker();
      add.focus();
    }
  });

  function nativeRows() {
    return Array.from(nav?.querySelectorAll(rowSelector) || []);
  }
  function publish() {
    const rows = [];
    for (const row of nativeRows()) {
      const link = row.querySelector('a[href]');
      if (!link || link.getAttribute('aria-disabled') === 'true') continue;
      const id = row.dataset.cascadeId;
      const title = link.getAttribute('aria-label') || row.querySelector('[data-testid="conversation-title"]')?.textContent;
      if (!title || !id) continue;
      const selected = row.dataset.selected === 'true' || location.pathname === '/c/' + id;
      const running = Boolean(row.querySelector('[data-testid="status-loading-spinner"],[data-testid="status-task-running"]'));
      if (rows.length < 12) rows.push({ id, title, selected, running });
      else if (selected) rows[11] = { id, title, selected, running };
    }
    const folders = nav?.querySelectorAll('[data-testid="project-header"][data-project-label]');
    const name = remote && folders?.length === 1 ? folders[0].dataset.projectLabel : '';
    const snapshot = { type: 'snapshot', rows, name, connected: online };
    const key = JSON.stringify(snapshot);
    if (lastSnapshot !== key) {
      lastSnapshot = key;
      ipc.send(channel, snapshot);
    }
  }

  function receive(_event, msg) {
    if (msg.type === 'list') {
      if (!self) {
        self = msg.self;
        host.hidden = false;
        setExpanded(expanded);
        if (source) panel.style.height = source.offsetHeight + 'px';
      }
      projects = msg.projects;
      render();
      return;
    }
    if (msg.type === 'picker') return void openPicker();
    if (msg.type === 'all') return setExpanded(false);
    if (msg.type !== 'new' && msg.type !== 'chat') return;
    const target = msg.type === 'new' ? nav?.querySelector(newSelector)
      : nativeRows().find(row => row.dataset.cascadeId === msg.chat)?.querySelector('a[href]');
    if (target && target.getAttribute('aria-disabled') !== 'true') {
      closePicker();
      setExpanded(true);
      target.click();
    } else {
      // A filter or scroll may have changed the native list since the click.
      // Never construct a cross-host URL or guess another matching chat.
      setExpanded(false);
      publish();
    }
  }
  ipc.on(channel, receive);

  const resize = new ResizeObserver(() => {
    if (source) panel.style.height = source.offsetHeight + 'px';
  });
  const watch = new MutationObserver(changes => {
    if (pending) return;
    if (nav?.isConnected && source?.isConnected && host.isConnected &&
        !changes.some(change => nav.contains(change.target))) return;
    pending = setTimeout(() => { pending = null; refresh(); }, 125);
  });
  function refresh() {
    const list = document.querySelector('[data-testid="conversation-list-sidebar"]');
    const next = list?.closest('[role="navigation"], nav, aside') ||
      document.querySelector('[data-testid="sidebar-navigation-items"]')?.closest('[role="navigation"], nav, aside');
    let wrap = next?.contains(list) ? list : null;
    if (!wrap && next) wrap = next.querySelector(':scope > [data-sidebar-scroll-container], :scope > .flex-1.overflow-y-auto');
    while (wrap && wrap.parentElement !== next) wrap = wrap.parentElement;
    if (!next || !wrap || next === wrap || !wrap.parentElement) {
      if (source) {
        source.style.visibility = '';
        resize.disconnect();
        host.remove();
        source = nav = null;
      }
      return;
    }
    if (wrap !== source || host.parentNode !== next) {
      if (source) source.style.visibility = '';
      resize.disconnect();
      nav = next;
      source = wrap;
      nav.insertBefore(host, source);
      setExpanded(expanded);
      resize.observe(source);
      panel.style.height = source.offsetHeight + 'px';
    }
    publish();
  }
  async function checkConnection() {
    if (!remote) return;
    try {
      const state = await ipc.invoke('ssh:get-state');
      online = Boolean(state.currentHost && state.connectedHosts?.includes(state.currentHost));
    } catch { online = false; }
    if (nav || !lastSnapshot) publish();
  }
  function start() {
    refresh();
    if (!lastSnapshot) publish();
    watch.observe(document.body, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ['data-selected', 'data-cascade-id', 'data-project-label', 'aria-label'],
    });
    if (remote) {
      checkConnection();
      statusTimer = setInterval(checkConnection, 20000);
    }
    window.addEventListener('focus', checkConnection);
  }
  window.addEventListener('pagehide', () => {
    watch.disconnect();
    resize.disconnect();
    clearInterval(statusTimer);
    clearTimeout(pending);
    ipc.removeListener(channel, receive);
    window.removeEventListener('focus', checkConnection);
    if (source) source.style.visibility = '';
    host.remove();
  }, { once: true });
  start();
})();
