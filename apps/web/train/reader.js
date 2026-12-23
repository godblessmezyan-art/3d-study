import './reader.css';
import './spread.css';
import { icon } from './icons.js';
import { getStoredUser, login, clearAuth } from '../js/auth-client.js';
import { loadShelfBooks, refreshCatalogBooks, updateShelfBook } from '../js/book-catalog.js';
import { getBookSpace, getPublicBookContent, resourceContentUrl, updateResourceProgress } from '../js/book-resources-client.js';
import { notebookPage, bindNotebook } from './notebook.js';
import { renderReadingMarkdown } from '../js/reading-markdown.js';
import { readChapterExcerpts } from '../js/chapter-excerpts.js';
import { withAppBase } from '../js/runtime-paths.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const owner = () => getStoredUser()?.username || '';
const key = name => `train:${owner() || '@guest'}:${name}`;
function recall(name) {
  try { return localStorage.getItem(key(name)); } catch { return null; }
}
function remember(name, value) {
  try { localStorage.setItem(key(name), value); } catch { /* Storage may be disabled. */ }
}
const limit = value => Math.max(0, Math.min(100, Number(value) || 0));
const latest = items => items.sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]?.item;
const closeIcon = '<svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 4l12 12m0-12L4 16"/></svg>';
const loading = '<p class="tr-message" role="status">正在翻开书页…</p>';
// The pack can still be read when travelling without the bookshelf service.
const pocketStory = `<article tabindex="0">
  <h1>最后一张车票</h1>
  <p>列车从南岭起飞时，检票员在空座上捡到一张车票。票根上写着明天的日期，背面有一行小字。</p>
  <p>“过银镜湖时，请把窗帘拉开。”</p>
  <p>他照做了。窗外漆黑一片，只有车厢里的灯映在湖上。倒影里，那个空座却坐着一个小姑娘。她踮着脚，正费劲地去够窗帘的拉绳。</p>
  <p>看见他，她松开手，朝岸上指了指。芦苇深处，一盏小灯亮了三下。</p>
  <p>检票员也把手里的提灯遮了三次。湖面的列车渐渐停稳，小姑娘背起书包，一步跳上岸。有人从芦苇里迎出来，牵住了她的手。</p>
  <p>第二天早上，车票上的墨迹已经褪尽。他把它夹进书里。从那以后，每逢夜班经过银镜湖，他总会给那扇窗留一道缝。</p>
</article>`;

async function loadBooks() {
  try { return await refreshCatalogBooks(); }
  catch {
    // The shared catalog times out in 3s. Allow a second try on slow connections.
    const [response, mine] = await Promise.all([
      fetch(withAppBase('/api/books'), { cache: 'no-store', signal: AbortSignal.timeout(15000) }),
      owner() ? loadShelfBooks().catch(() => []) : [],
    ]);
    if (!response.ok) return [];
    const shelves = new Map(mine.map(book => [book.slug, book.shelf]));
    return (await response.json()).map(book => ({ ...book, shelf: shelves.get(book.slug) }));
  }
}

function renderMarkdown(raw) {
  // Some migrated notebooks include the old theme picker in the opening lines.
  const clean = raw.replace(/\r\n?/g, '\n')
    .replace(/^([^\n]+)\n+(?:\p{Extended_Pictographic}[^\n]{1,14}\n){8,}/u, (_, first) => raw.includes('\n# ') ? '' : first + '\n\n')
    .replace(/<!-- study-chapter-excerpts:[^>]+ -->/g, marker =>
      readChapterExcerpts(marker).excerpts.map(({ text }) => '\n\n> ' + text.replace(/\n/g, '\n> ')).join('\n'));
  return renderReadingMarkdown(clean);
}

function formatPrelude(article) {
  // In some legacy editions the old chapter menu was exported as a single
  // unbroken string. Only separate labels that also precede real headings.
  const labels = [...article.querySelectorAll('h2')].flatMap(heading => {
    const label = heading.previousElementSibling?.textContent.trim() || '';
    if (label.length > 14) return [];
    return label.split(' · ').filter(part => part.length >= 2);
  });
  if (labels.length < 5) return;
  for (const p of article.querySelectorAll('p')) {
    const text = p.textContent;
    if (text.length < 12 || text.length > 180) continue;
    const menu = labels.filter(label => text.includes(label)).sort((a, b) => text.indexOf(a) - text.indexOf(b));
    if (menu.length >= 5 && menu.join('') === text) {
      p.textContent = menu.join(' · ');
      p.className = 'tr-itinerary';
      break;
    }
  }
}

async function textContent(item, slug, signal) {
  let raw = item.contentHtml;
  if (!item.isLegacy) {
    const response = await fetch(resourceContentUrl(slug, item.id), { cache: 'no-store', signal });
    if (!response.ok) throw new Error('正文暂时无法读取');
    raw = await response.text();
  }
  if (!raw?.trim()) throw new Error('暂无正文');
  if (item.format === 'markdown') return renderMarkdown(raw);
  if (item.format === 'txt') return `<pre>${esc(raw)}</pre>`;
  const { default: purify } = await import('dompurify');
  return purify.sanitize(raw, {
    ALLOWED_TAGS: 'article section div span p br hr h1 h2 h3 h4 h5 h6 blockquote ol ul li pre code strong b em i u small sup sub table thead tbody tr td th'.split(' '),
    ALLOWED_ATTR: ['colspan', 'rowspan'], ALLOW_DATA_ATTR: false,
  });
}

function trackPosition(article, paper, book, item, toast, signal) {
  const user = owner();
  const cache = `position:${book.slug}:${item.id}`;
  let version = item.progress?.updatedAt;
  let position = limit(item.progress?.progress ?? recall(cache) ?? book.shelf?.progress);
  let pending = false, writing = false, conflict = false, timer;
  const scale = paper.querySelector('[data-position]');
  const label = paper.querySelector('output');
  const range = () => Math.max(0, article.scrollHeight - article.clientHeight);
  function update() {
    scale.value = position;
    label.textContent = `${Math.round(position)}%`;
  }
  const restore = () => { article.scrollTop = range() * position / 100; };
  restore();
  update();
  scale.oninput = () => { article.scrollTop = range() * scale.value / 100; };
  const resize = new ResizeObserver(restore);
  resize.observe(article);
  // Serialize updates so the next write can include the last server revision.
  async function flush() {
    clearTimeout(timer);
    if (!pending || writing || user !== owner() || conflict) return;
    pending = false;
    const value = Math.round(position);
    remember(cache, position);
    if (!user) return;
    writing = true;
    try {
      if (!item.isLegacy) {
        const saved = await updateResourceProgress(book.slug, item.id, value, undefined, version);
        version = saved.updatedAt;
      }
      if (book.shelf && user === owner()) await updateShelfBook(book.slug, { progress: value });
    } catch (error) {
      conflict = error.message.includes('另一设备');
      toast(conflict ? error.message : '已在本机记录进度，暂未同步');
    } finally {
      writing = false;
      if (pending && signal.aborted) void flush();
      else if (pending) timer = setTimeout(flush, 1200);
    }
  }
  article.addEventListener('scroll', () => {
    if (!range()) return;
    const next = limit(article.scrollTop / range() * 100);
    if (Math.abs(position - next) * range() < 100) return;
    position = next;
    update();
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(flush, 1400);
  }, { passive: true, signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); }, { signal });
  signal.addEventListener('abort', () => { resize.disconnect(); void flush(); });
}

// The shared EPUB controller normally moves its full-screen shell to document.body.
// Adopt it before layout so selections, chapters, CFI and notes stay in one reader.
async function openEpub(host, book, item, toast, signal) {
  const { createEpubReaderPage, destroyEpubReader } = await import('../js/epub-reader.js');
  if (signal.aborted) return;
  const adopt = new MutationObserver(() => {
    const shell = document.querySelector('body > .epub-reader');
    if (!shell) return;
    adopt.disconnect();
    const back = shell.querySelector('[data-back]');
    back.textContent = '退出全屏';
    back.onclick = () => document.exitFullscreen();
    // Keep the train and the page in the same fullscreen element. Fullscreening
    // just the shared EPUB shell would hide both the window button and the scene.
    shell.addEventListener('click', async event => {
      if (!event.target.closest('[data-fullscreen]')) return;
      event.stopPropagation();
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch { toast('此浏览器暂不支持全屏阅读'); }
    }, { capture: true, signal });
    host.replaceChildren(shell);
  });
  adopt.observe(document.body, { childList: true });
  signal.addEventListener('abort', () => {
    if (document.fullscreenElement === document.documentElement) void document.exitFullscreen();
    adopt.disconnect();
    destroyEpubReader();
  });
  await createEpubReaderPage(host, { slug: book.slug, resourceId: item.id, showToast: toast });
  adopt.disconnect();
  const error = host.querySelector('.epub-reader-error p');
  if (error) throw new Error(error.textContent);
}

// Keep the original document and EPUB rendition alive during a glance outside.
// Moving focus to the carriage can clear a native selection, including in a chapter iframe.
function holdPage(root) {
  const scroll = root.querySelector('.tr-body > article, .epub-container');
  const top = scroll?.scrollTop;
  const height = scroll?.scrollHeight;
  const viewport = scroll?.clientHeight;
  const focus = root.contains(document.activeElement) ? document.activeElement : root;
  const docs = [document, ...Array.from(root.querySelectorAll('iframe'), frame => frame.contentDocument)];
  const selection = docs.map(doc => doc?.getSelection()).find(sel => sel?.rangeCount && !sel.isCollapsed);
  const range = selection?.getRangeAt(0).cloneRange();
  const backwards = range && selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset;
  return () => {
    (focus.isConnected ? focus : root).focus({ preventScroll: true });
    // Let the existing position/CFI handler handle a resize or rotation during the glance.
    if (scroll?.isConnected && scroll.scrollHeight === height && scroll.clientHeight === viewport && scroll.scrollTop !== top) {
      scroll.scrollTop = top;
    }
    if (range && !range.collapsed && range.startContainer.isConnected &&
        range.startContainer.ownerDocument?.getSelection() === selection) {
      const { startContainer, startOffset, endContainer, endOffset } = range;
      if (!selection.setBaseAndExtent) return;
      if (backwards) selection.setBaseAndExtent(endContainer, endOffset, startContainer, startOffset);
      else selection.setBaseAndExtent(startContainer, startOffset, endContainer, endOffset);
    }
  };
}

export function createReader({ onBook, onClose, onSelect, onReading, onLook }) {
  const root = document.createElement('section');
  root.className = 'tr-reader';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', '旅途阅读');
  root.tabIndex = -1;
  root.hidden = true;
  const dialog = document.createElement('dialog');
  dialog.className = 'tr-dialog';
  const message = document.createElement('div');
  message.className = 'tr-toast';
  message.setAttribute('role', 'status');
  document.body.append(root, dialog, message);
  let selected, catalog, session, toastTimer, reading = false, portable = false;
  let resume, backdropPress = false, pendingLogin = false;
  function peek(outside) {
    if (outside === root.inert || !reading || root.hidden) return;
    if (outside) resume = holdPage(root);
    root.inert = outside;
    if (!outside) {
      resume?.();
      resume = null;
      if (pendingLogin && !owner()) account();
      pendingLogin = false;
    }
  }
  // Avoid clearing the selection on press or treating a text drag onto the margin as a tap.
  root.addEventListener('pointerdown', event => {
    backdropPress = event.target === root;
    if (reading && (backdropPress || event.target.closest('header > [data-look]'))) event.preventDefault();
  });
  root.addEventListener('click', event => {
    if (portable || !reading || root.inert || dialog.open || document.querySelector('.epub-note-dialog')) return;
    if (backdropPress && event.target === root && find('.tr-text[inert]')) return find('[data-return]').click();
    if ((backdropPress && event.target === root) || event.target.closest('header > [data-look]')) onLook?.();
  });
  function toast(text) {
    clearTimeout(toastTimer);
    message.textContent = text;
    toastTimer = setTimeout(() => { message.textContent = ''; }, 3000);
  }
  const find = selector => root.querySelector(selector);
  function choose(book) {
    selected = book;
    onBook?.(book);
  }
  async function refresh(preferred) {
    const user = owner();
    const books = await loadBooks().catch(() => []);
    if (user !== owner()) return [];
    const recent = latest(books.filter(b => b.shelf?.lastReadAt).map(item => ({ item, date: item.shelf.lastReadAt })));
    const book = books.find(b => b.slug === (preferred || recall('book'))) || recent
      || books.find(b => b.slug === 'legacy-study-40') || books[0];
    if (book) choose(book);
    return books;
  }
  catalog = refresh();
  function begin(isReading, html) {
    session?.abort();
    session = new AbortController();
    root.hidden = false;
    root.classList.toggle('tr-reading', isReading);
    root.innerHTML = isReading
      ? `<div class="tr-spread">
          <section class="tr-paper tr-text" tabindex="-1" aria-label="正文">${html}</section>
          <button class="tr-scrim" tabindex="-1" aria-label="收起笔记" hidden></button>
          ${notebookPage}
        </div>`
      : `<div class="tr-paper">${html}</div>`;
    root.focus({ preventScroll: true });
    root.querySelectorAll('[data-leave]').forEach(button => { button.onclick = close; });
    if (isReading !== reading) {
      reading = isReading;
      onReading?.(reading);
    }
    return session.signal;
  }
  function dismiss() {
    session?.abort();
    root.hidden = true;
    root.inert = false;
    resume = null;
    pendingLogin = false;
    root.replaceChildren();
    if (reading) {
      reading = false;
      onReading?.(false);
    }
  }
  function close() {
    if (root.hidden || dialog.open) return;
    portable = false;
    dismiss();
    onClose?.();
  }
  function popup(title, html) {
    dialog.innerHTML = `<header><strong>${esc(title)}</strong><button aria-label="关闭">${closeIcon}</button></header>${html}`;
    dialog.querySelector('button').onclick = () => {
      if (dialog.requestClose) dialog.requestClose();
      else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
    };
    dialog.oncancel = null;
    dialog.onclose = null;
    dialog.showModal();
  }
  async function changeAccount(write = false) {
    const readingNow = reading;
    const preferred = readingNow ? selected?.slug : null;
    selected = null;
    dialog.onclose = null;
    dialog.close();
    catalog = refresh(preferred);
    if (readingNow) await open(undefined, write);
    else await shelf();
  }
  function account(afterLogin) {
    if (owner()) {
      popup('云天幻境', `<p>${esc(getStoredUser().display_name || owner())}</p>
        <p><a href="${withAppBase('/index.html')}#profile" target="_blank" rel="noopener">账号与个人资料 ↗</a></p>
        <button class="tr-confirm">退出登录</button>`);
      dialog.querySelector('.tr-confirm').onclick = () => { clearAuth(); void changeAccount(); };
      return;
    }
    popup('登录云天幻境', `<form>
      <label>用户名<input name="username" maxlength="64" autocomplete="username" required autofocus></label>
      <label>密码<input name="password" type="password" maxlength="256" autocomplete="current-password" required></label>
      <small role="alert"></small><button class="tr-confirm">登录</button></form>`);
    const form = dialog.querySelector('form');
    form.onsubmit = async event => {
      event.preventDefault();
      const data = new FormData(form);
      form.querySelector('button').disabled = true;
      dialog.oncancel = e => e.preventDefault();
      try {
        // Flush guest state before the shared auth client changes identity.
        if (reading) session.abort();
        await login(data.get('username').trim(), data.get('password'));
        afterLogin?.(owner());
        await changeAccount(!!afterLogin);
      } catch (error) {
        form.querySelector('small').textContent = error.message;
        if (reading) dialog.onclose = () => void open();
      } finally {
        form.querySelector('button').disabled = false;
        dialog.oncancel = null;
      }
    };
  }

  function fail(reason, retry) {
    const host = find('.tr-body');
    host.innerHTML = `<div class="tr-message"><p>${esc(reason)}</p><button>重新加载</button></div>`;
    host.querySelector('button').onclick = retry;
  }
  async function shelf() {
    const signal = begin(false, `<header><h2>随行书架</h2><button data-account>${esc(owner() ? '我的账号' : '登录')}</button>
      <button data-leave aria-label="返回座位">${closeIcon}</button></header>
      <div class="tr-body tr-library">${loading}</div>`);
    find('[data-account]').onclick = () => account();
    const books = await catalog;
    if (signal.aborted) return;
    if (!books.length) return fail('暂时无法连接书库', () => { catalog = refresh(); void shelf(); });
    const host = find('.tr-body');
    host.innerHTML = `<div class="tr-tools"><input type="search" placeholder="搜索书名、作者" aria-label="搜索书名、作者">
      ${owner() ? '<button aria-pressed="false">私人藏书</button>' : ''}</div><div class="tr-titles"></div>`;
    const search = host.querySelector('input');
    const list = find('.tr-titles');
    const filter = host.querySelector('button');
    function paint() {
      const query = search.value.trim().toLowerCase();
      const privateOnly = filter?.getAttribute('aria-pressed') === 'true';
      const matches = books.filter(b => (!privateOnly || b.shelf) && `${b.title} ${b.author}`.toLowerCase().includes(query));
      list.innerHTML = matches.map((book, i) => {
        const { hasOriginal, hasAiReading } = book.contentAvailability || {};
        const info = [book.author !== '佚名' && book.author, hasOriginal && '原著', hasAiReading && '精读',
          book.shelf?.progress > 0 && `${book.shelf.progress}%`].filter(Boolean);
        return `<button data-index="${i}" aria-current="${book.slug === selected?.slug}">
          <i aria-hidden="true">✧</i><span>${esc(book.title)}<small>${esc(info.join(' · '))}</small></span></button>`;
      }).join('') || '<p class="tr-message">没有找到书籍</p>';
      list.scrollTop = 0;
      list.onclick = event => {
        const button = event.target.closest('button');
        if (!button) return;
        const book = matches[Number(button.dataset.index)];
        remember('book', book.slug);
        choose(book);
        if (portable) return void open();
        dismiss();
        if (onSelect) onSelect();
        else void open();
      };
    }
    search.oninput = paint;
    if (filter) filter.onclick = () => {
      filter.setAttribute('aria-pressed', String(filter.getAttribute('aria-pressed') !== 'true'));
      paint();
    };
    paint();
  }

  function controls(host, book, item, signal) {
    const article = host.querySelector('article');
    const footer = find('.tr-text > footer');
    footer.hidden = false;
    const headings = [...article.querySelectorAll('h1,h2,h3')];
    const toc = footer.querySelector('[data-outline]');
    toc.disabled = !headings.length;
    toc.onclick = () => {
      popup('目录', `<nav>${headings.map((el, i) => `<button data-to="${i}">${esc(el.textContent)}</button>`).join('')}</nav>`);
      dialog.querySelector('nav').onclick = event => {
        const to = event.target.dataset.to;
        if (to == null) return;
        dialog.close();
        headings[to].scrollIntoView({ block: 'start' });
      };
    };
    let size = Math.min(26, Math.max(15, Number(recall('size')) || (innerWidth < 600 ? 17 : 19)));
    article.style.fontSize = size + 'px';
    footer.querySelectorAll('[data-size]').forEach(button => button.onclick = () => {
      const position = parseFloat(footer.querySelector('input').value);
      size = Math.min(26, Math.max(15, size + Number(button.dataset.size)));
      article.style.fontSize = size + 'px';
      article.scrollTop = (article.scrollHeight - article.clientHeight) * position / 100;
      remember('size', size);
    });
    trackPosition(article, find('.tr-text'), book, item, toast, signal);
  }

  async function open(id, writing = false) {
    const signal = begin(true, `<header>
      <button data-shelf>书架</button><div class="tr-source"></div>
      <button data-look>${icon('window')}看窗外</button>
      <button data-notes class="tr-narrow" aria-controls="train-notes" aria-expanded="false" disabled>笔记</button>
      <button class="tr-narrow" data-leave aria-label="合上书本">${closeIcon}</button></header>
      <div class="tr-body">${loading}</div>
      <footer hidden><button data-outline>目录</button>
        <input type="range" min="0" max="100" step="0.01" data-position aria-label="阅读进度">
        <output></output><button data-size="-1" aria-label="缩小字号">A−</button><button data-size="1" aria-label="增大字号">A+</button></footer>`);
    find('[data-shelf]').onclick = shelf;
    find('[data-look]').hidden = portable;
    // Phones keep a single continuous text viewport, even in landscape.
    // The notebook slides over it without resizing or replacing the EPUB.
    const narrow = matchMedia('(max-width: 880px), (max-height: 560px) and (any-pointer: coarse)');
    const spread = find('.tr-spread');
    const text = find('.tr-text');
    const notes = find('.tr-notes');
    const scrim = find('.tr-scrim');
    const toggle = find('[data-notes]');
    let localStory = false;
    function showNotes(open, focus = true) {
      const overlay = narrow.matches && open;
      spread.classList.toggle('tr-compact', localStory || narrow.matches);
      text.toggleAttribute('inert', overlay);
      notes.toggleAttribute('inert', narrow.matches && !open);
      scrim.hidden = !overlay;
      toggle.setAttribute('aria-expanded', String(overlay));
      if (focus && narrow.matches) (open ? find('[data-return]') : toggle).focus({ preventScroll:true });
    }
    showNotes(false, false);
    toggle.onclick = () => showNotes(true);
    scrim.onclick = find('[data-return]').onclick = () => showNotes(false);
    narrow.addEventListener('change', () => {
      showNotes(notes.contains(document.activeElement), false);
    }, { signal });
    await catalog;
    if (signal.aborted) return;
    if (!selected && portable) {
      localStory = true;
      notes.hidden = toggle.hidden = true;
      showNotes(false, false);
      const host = find('.tr-body');
      host.innerHTML = pocketStory;
      find('.tr-source').textContent = '随身书 · 离线短篇';
      controls(host, {slug:'pocket-story'}, {id:'local',isLegacy:true}, signal);
      return;
    }
    if (!selected) return fail('暂时无法连接书库', () => { catalog = refresh(); void open(); });
    const { slug } = selected;
    bindNotebook(notes, {
      slug, owner, signal, login: account, admin: getStoredUser()?.role === 'admin',
      progress() {
        const input = find('.tr-text [data-progress], .tr-text footer:not([hidden]) [data-position]');
        return input ? Math.round(limit(input.value)) : undefined;
      },
    });
    toggle.disabled = false;
    if (writing) showNotes(true);
    let edition;
    signal.addEventListener('abort', () => edition?.abort());
    async function loadEdition(id) {
      edition?.abort();
      edition = new AbortController();
      await renderEdition(id, edition.signal, loadEdition);
    }
    return loadEdition(id);
  }

  async function renderEdition(id, signal, loadEdition) {
    const { slug } = selected;
    const host = find('.tr-body');
    const source = find('.tr-source');
    source.textContent = selected.title;
    host.innerHTML = loading;
    find('.tr-text > footer').hidden = true;
    try {
      const { book, resources } = await getBookSpace(slug);
      if (signal.aborted) return;
      if (!resources.length) {
        const { contentHtml } = await getPublicBookContent(slug);
        if (signal.aborted) return;
        if (contentHtml?.trim()) resources.push({ isLegacy: true, id: 'legacy', title: book.title, format: 'html', contentHtml });
      }
      const recent = latest(resources.filter(r => r.progress?.updatedAt).map(item => ({ item, date: item.progress.updatedAt })));
      const item = resources.find(r => r.id === (id || recall('source:' + slug))) || recent
        || resources.find(r => r.contentType === book.contentAvailability?.defaultMode) || resources[0];
      if (!item) throw new Error('本书暂无已发布的正文，请在书架选择其他书籍。');
      remember('source:' + slug, item.id);
      const title = r => [r.contentType === 'original' ? '原著' : '精读', r.title || book.title].join(' · ');
      if (resources.length > 1) {
        source.innerHTML = `<select aria-label="切换阅读版本">${resources.map(r =>
          `<option value="${esc(r.id)}" ${r === item ? 'selected' : ''}>${esc(title(r))}</option>`).join('')}</select>`;
        source.querySelector('select').onchange = event => void loadEdition(event.target.value);
      } else source.textContent = item.title || book.title;
      if (item.format === 'epub') return await openEpub(host, book, item, toast, signal);
      if (['external', 'pdf'].includes(item.format)) {
        const url = new URL(item.externalUrl || resourceContentUrl(slug, item.id), location.origin);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('暂不支持此链接');
        host.innerHTML = `<div class="tr-message"><a href="${esc(url.href)}" rel="noopener noreferrer" target="_blank">打开${item.format === 'pdf' ? ' PDF ' : '外部'}原文 ↗</a></div>`;
        return;
      }
      const html = await textContent(item, slug, signal);
      if (signal.aborted) return;
      host.innerHTML = `<article tabindex="0">${html}</article>`;
      if (item.format === 'markdown') formatPrelude(host.querySelector('article'));
      controls(host, book, item, signal);
    } catch (error) {
      if (!signal.aborted) fail(error.message, () => void loadEdition(id));
    }
  }

  window.addEventListener('study-auth-required', () => {
    if (root.hidden || dialog.open || owner()) return;
    if (root.inert) pendingLogin = true;
    else account();
  });
  document.addEventListener('keydown', event => {
    if (root.hidden || root.inert || dialog.open || event.key !== 'Escape' || document.fullscreenElement ||
        event.defaultPrevented || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.target.closest?.('.tr-notes input, .tr-notes textarea')) return event.target.blur();
    if (find('.tr-notes:not([inert]) [data-listing]:not([hidden])')) return find('[data-entries]').click();
    if (find('.tr-text[inert]')) return find('[data-return]').click();
    const cancel = document.querySelector('.epub-note-dialog [data-cancel], .epub-reader [data-drawer]:not([hidden]) [data-close]');
    if (cancel) cancel.click();
    else close();
  });
  function openPortable(browse = false) {
    portable = true;
    return browse ? shelf() : open();
  }
  return { open, openPortable, shelf, close, peek, get active() { return !root.hidden; } };
}
