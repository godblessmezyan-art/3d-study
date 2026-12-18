import { createReadingEntry, listReadingEntries, updateReadingEntry } from '../js/reading-client.js';
import { withAppBase } from '../js/runtime-paths.js';
import { icon } from './icons.js';

export const notebookPage = `
  <section id="train-notes" class="tr-paper tr-notes" tabindex="-1" aria-label="随书笔记">
    <header>
      <button data-return class="tr-narrow" aria-label="收起笔记">收起</button>
      <h2><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 21 18 6M6 18l1-8 10-7 4 4-7 10-8 1Zm6-12 6 6M3 21h15"/>
      </svg>随书笔记</h2>
      <button data-entries disabled aria-expanded="false">笔记簿</button>
      <button data-add disabled>新建</button>
      <button data-leave aria-label="合上书本">${icon('close')}</button>
    </header>
    <form class="tr-manuscript">
      <input aria-label="笔记标题" placeholder="笔记标题" maxlength="255" name="title" autocomplete="off" disabled>
      <textarea aria-label="笔记正文" placeholder="写下这一页的想法…" name="content" maxlength="50000" disabled></textarea>
      <footer>
        <small role="status"></small>
        <button type="submit" disabled>保存笔记</button>
      </footer>
    </form>
    <div class="tr-entries" data-listing hidden></div>
  </section>`;

// A draft is local until its author explicitly saves it. Scope both drafts
// and in-flight writes to the original identity, book and individual note.
const transient = new Map();
const pending = new Map();
const scope = (user, slug) => 'train:notes:' + JSON.stringify([user, slug]);
function drafts(key) {
  if (transient.has(key)) return transient.get(key);
  try {
    const items = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(items)) return items;
  } catch { /* Storage unavailable. */ }
  return [];
}
function store(key, id, row) {
  const items = drafts(key).filter(item => item.localId !== id);
  if (row) items.unshift(row);
  try {
    if (items.length) localStorage.setItem(key, JSON.stringify(items));
    else localStorage.removeItem(key);
    transient.delete(key);
    return true;
  } catch {
    transient.set(key, items);
    return false;
  }
}

export function bindNotebook(page, { slug, owner, signal, login, admin, progress }) {
  const user = owner();
  const key = scope(user,slug);
  const current = () => !signal.aborted && owner() === user;
  const find = selector => page.querySelector(selector);
  const form = find('form');
  const title = form.elements.namedItem('title');
  const content = form.elements.namedItem('content');
  const save = find('[type=submit]');
  const status = find('[role=status]');
  const history = find('[data-entries]');
  const add = find('[data-add]');
  const list = find('[data-listing]');
  let note, listVersion = 0;

  function showList(visible) {
    listVersion++;
    form.hidden = visible;
    list.hidden = !visible;
    history.textContent = visible ? '返回编辑' : '笔记簿';
    history.setAttribute('aria-expanded', String(visible));
  }
  function edit(row = {}, keepCursor = false) {
    showList(false);
    note = {
      localId: row.localId || row.id || globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random(),
      id: row.id, updatedAt: row.updatedAt, tags: row.tags,
      chapterId: row.chapterId, chapterTitle: row.chapterTitle,
      readingProgress: row.readingProgress,
    };
    const top = keepCursor ? content.scrollTop : 0;
    if (title.value !== (row.title || '')) title.value = row.title || '';
    if (content.value !== (row.content || '')) content.value = row.content || '';
    content.scrollTop = top;
    title.disabled = content.disabled = history.disabled = add.disabled = false;
    save.textContent = user ? '保存笔记' : '登录后保存';
    save.disabled = !!user && (!row.localId || !content.value.trim());
    status.textContent = row.localId ? draftLabel() : row.id ? '已保存到静阅室' : user ? '' : '草稿仅存本机';
    const saving = pending.get(key + note.localId);
    if (saving) void follow(saving);
  }
  function draftLabel() {
    if (transient.has(key)) return '草稿仅在本次会话保留';
    if (admin && note.id) return '草稿已存本机，保存会同步已发布的笔记';
    return '草稿已存本机';
  }
  function draft() {
    return { ...note, title:title.value, content:content.value };
  }
  form.oninput = () => {
    if (!current() || content.readOnly) return;
    note.readingProgress ??= progress();
    const keep = title.value.trim() || content.value.trim();
    store(key, note.localId, keep ? draft() : null);
    save.disabled = !!user && !content.value.trim();
    status.textContent = keep ? draftLabel() : '';
  };
  add.onclick = () => {
    edit();
    content.focus({preventScroll:true});
  };

  // The history replaces only the right page. Never remount the chapter, or
  // turn a book excerpt (with its EPUB anchor) into an ordinary text note.
  function append(row, local = false) {
    const line = document.createElement('div');
    const quote = row.type === 'quote';
    const label = document.createElement(quote ? 'details' : 'button');
    const heading = document.createElement(quote ? 'summary' : 'span');
    heading.textContent = (local ? '草稿 · ' : quote ? '书摘 · ' : '') +
      (row.title || (row.quote || row.content || '').trim().slice(0, 36) || '未命名笔记');
    label.append(heading);
    if (quote) {
      const body = document.createElement('p');
      body.textContent = [row.quote, row.quote !== row.content && row.content].filter(Boolean).join('\n\n');
      label.append(body);
    } else {
      label.onclick = () => edit(row);
    }
    line.append(label);
    if (!local || row.id) {
      const link = document.createElement('a');
      const params = new URLSearchParams({ tab:quote ? 'quotes' : 'notes', entry:row.id });
      link.href = withAppBase('/index.html') + '#reading?' + params;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = local ? '查看原文 ↗' : '静阅室 ↗';
      line.append(link);
    }
    list.append(line);
  }
  history.onclick = async () => {
    if (form.hidden) return showList(false);
    showList(true);
    const version = listVersion;
    list.replaceChildren();
    list.scrollTop = 0;
    const local = drafts(key);
    local.forEach(item => append(item, true));
    const hint = document.createElement('p');
    list.append(hint);
    if (!user || !current()) {
      hint.textContent = '登录后可查看这本书的笔记和书摘。';
      return;
    }
    hint.textContent = '正在读取…';
    try {
      const rows = await listReadingEntries({bookSlug:slug});
      if (!current() || version !== listVersion) return;
      hint.remove();
      // A local edit links directly to its server version.
      const editing = new Set(local.map(item => item.id));
      rows.filter(row => !editing.has(row.id)).forEach(row => append(row));
      if (!rows.length && !local.length) list.textContent = '这本书还没有笔记。';
    } catch (error) { hint.textContent = error.message; }
  };

  async function follow(request) {
    title.readOnly = content.readOnly = history.disabled = add.disabled = save.disabled = true;
    status.textContent = '正在保存…';
    try {
      const saved = await request;
      if (current()) edit(saved, true);
    } catch (error) {
      if (!current()) return;
      status.textContent = error.message;
      // Recover a stale edit as a new note, without replacing the newer text.
      if (note.id && /更新|不存在/.test(error.message)) {
        note.id = note.updatedAt = undefined;
        save.textContent = '另存新笔记';
      }
      save.disabled = false;
    } finally {
      if (current()) title.readOnly = content.readOnly = history.disabled = add.disabled = false;
    }
  }
  form.onsubmit = event => {
    event.preventDefault();
    if (save.disabled || !current()) return;
    if (!user) {
      // Carry just the open guest draft through an explicit login from this
      // editor. Never associate other guest notes with the new account.
      const guest = draft();
      return login(username => {
        if (!guest.title.trim() && !guest.content.trim()) return;
        if (store(scope(username,slug), guest.localId, guest)) store(key, guest.localId, null);
      });
    }
    const contentText = content.value.trim();
    if (!contentText) return;
    const input = {
      type:'note', bookSlug:slug, content:contentText,
      title:title.value.trim() || contentText.split('\n')[0].slice(0,36),
      readingProgress:note.readingProgress ?? progress(),
      chapterId:note.chapterId ?? undefined, chapterTitle:note.chapterTitle ?? undefined,
      tags:note.tags, expectedUpdatedAt:note.updatedAt,
    };
    const { localId:id, title:sentTitle, content:sentContent } = draft();
    const flight = key + id;
    const request = (note.id ? updateReadingEntry(note.id,input) : createReadingEntry(input))
      .then(saved => {
        const local = drafts(key).find(item => item.localId === id);
        if (local?.content === sentContent && local.title === sentTitle) store(key, id, null);
        return saved;
      }).finally(() => pending.delete(flight));
    pending.set(flight,request);
    void follow(request);
  };
  form.onkeydown = event => {
    if (event.key === 's' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      if (!save.disabled) form.requestSubmit();
    }
  };
  // Keep the writing area and its save button above the virtual keyboard.
  // The left page retains its measurements, including EPUB scroll anchors.
  const viewport = window.visualViewport;
  if (viewport) {
    const fit = () => {
      const covered = viewport.scale === 1 && innerHeight - viewport.height > 90 && form.contains(document.activeElement);
      if (!covered) {
        page.style.removeProperty('padding-block');
        page.classList.remove('tr-short');
        return;
      }
      const rect = page.getBoundingClientRect();
      const top = Math.max(0, viewport.offsetTop - rect.top);
      const bottom = Math.max(0, rect.bottom - viewport.offsetTop - viewport.height);
      page.style.paddingBlock = top + 'px ' + bottom + 'px';
      page.classList.toggle('tr-short', rect.height - top - bottom < 240);
    };
    viewport.addEventListener('resize', fit, {signal});
    viewport.addEventListener('scroll', fit, {signal});
    form.addEventListener('focusin', fit, {signal});
    form.addEventListener('focusout', () => requestAnimationFrame(fit), {signal});
  }
  edit(drafts(key)[0]);
}
