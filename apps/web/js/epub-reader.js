import ePub from 'epubjs';
import IframeView from 'epubjs/src/managers/views/iframe.js';
import { getStoredUser } from './auth-client.js';
import { getReaderBookSpace, getPrivateEpub, updateResourceProgress } from './book-resources-client.js';
import { createReadingEntry, deleteReadingEntry, listReadingEntries, updateReadingEntry } from './reading-client.js';
import { locationsCacheKey, readLocationsCache, writeLocationsCache, readerStorageKey, readReaderState, writeReaderState, normalizeReaderPlace, readReaderSession, writeReaderSession } from './epub-reader-storage.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[character]));
const colors = { yellow:'#ecd77a', green:'#a9d3a7', blue:'#9dc9df', purple:'#c7addb' };
const defaults = { theme:'paper', fontSize:18, lineHeight:1.85, margin:7, font:'serif' };
const OPEN_TIMEOUT_MS = 30000;
const RENDER_TIMEOUT_MS = 15000;
const MAX_BOOKMARKS = 200;
const MAX_RETURN_PLACES = 20;
let activeReader = null;

function settingsKey() { return `epub-reader-settings:${getStoredUser()?.username || 'anonymous'}`; }
function loadSettings() { try { const { flow: _legacyFlow, ...saved } = JSON.parse(localStorage.getItem(settingsKey()) || '{}') || {}; return { ...defaults, ...saved }; } catch { return { ...defaults }; } }
function saveSettings(value) { try { localStorage.setItem(settingsKey(), JSON.stringify(value)); } catch { /* Settings still apply when browser storage is unavailable. */ } }
function flattenToc(items, depth = 0) { return (items || []).flatMap(item => [{ ...item, depth }, ...flattenToc(item.subitems, depth + 1)]); }
function chapterForHref(items, href) { const flat = flattenToc(items); return flat.find(item => href && href === item.href) || flat.find(item => href && href.split('#')[0] === item.href?.split('#')[0]); }
function anchorOf(entry) { return entry?.anchor && typeof entry.anchor === 'object' ? entry.anchor : {}; }

function noteDialog({ title, note = '', submitLabel = '保存书摘', onInput, onSave, signal }) {
  return new Promise(resolve => {
    const shell = document.createElement('div'); shell.className = 'epub-note-dialog';
    shell.innerHTML = `<button class="epub-dialog-backdrop" aria-label="关闭"></button><form role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><small>EPUB ANNOTATION</small><h2>${esc(title)}</h2></header><label>批注<textarea maxlength="10000" placeholder="写下你的理解，也可以暂时留空">${esc(note)}</textarea></label><p data-draft-status role="status"></p><footer><button type="button" data-cancel>稍后继续</button><button class="primary" type="submit">${esc(submitLabel)}</button></footer></form>`;
    (document.fullscreenElement || document.body).append(shell);
    const close = value => { signal?.removeEventListener('abort', onAbort); shell.remove(); resolve(value); };
    const onAbort = () => close(null);
    signal?.addEventListener('abort', onAbort, { once:true });
    shell.querySelector('[data-cancel]').onclick = () => close(null); shell.querySelector('.epub-dialog-backdrop').onclick = () => close(null);
    shell.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(null); } });
    shell.querySelector('textarea').oninput = event => { if (onInput) shell.querySelector('[data-draft-status]').textContent = onInput(event.target.value) ? '草稿已保存在本机' : '本机保存不可用，请复制批注后再关闭'; };
    shell.querySelector('form').onsubmit = async event => {
      event.preventDefault();
      const note = shell.querySelector('textarea').value.trim();
      try { if (onSave) await onSave(note); close(note); }
      catch (error) { shell.querySelector('[data-draft-status]').textContent = error.message || '保存失败，请复制批注后重试'; }
    };
    shell.querySelector('textarea').focus();
  });
}

class EpubReaderController {
  constructor(root, options) {
    this.root = root; this.options = options; this.book = null; this.rendition = null; this.entries = []; this.toc = []; this.settings = loadSettings(); this.currentCfi = ''; this.currentChapter = ''; this.progressVersion = null; this.saveTimer = null; this.pendingProgress = null; this.progressSaving = false; this.progressFailures = 0; this.progressConflict = false; this.progressInteracting = false; this.navigating = false; this.destroyed = false; this.selection = null;
    this.owner = getStoredUser()?.username || 'anonymous'; this.localSaved = true; this.annotationCache = []; this.annotationJobs = []; this.annotationDrafts = {}; this.annotationError = ''; this.annotationsLoaded = this.owner === 'anonymous'; this.progressState = this.owner === 'anonymous' ? 'local' : 'saved';
    this.bookmarks = []; this.returnPlaces = [];
    this.boundBeforeUnload = () => this.flushProgress(true); this.boundNavigation = () => this.destroy();
  }

  async mount() {
    const { slug, resourceId, showToast } = this.options;
    const { space, progressAvailable } = await getReaderBookSpace(slug); const resource = space.resources.find(item => item.id === resourceId && item.format === 'epub');
    if(this.destroyed || !this.sameOwner())return;
    if (!resource) throw new Error('EPUB 资源不存在、未发布或已删除');
    this.space = space; this.resource = resource; this.progressVersion = resource.progress?.updatedAt || null;
    this.progressAvailable = progressAvailable;
    this.storageKey = readerStorageKey(this.owner, slug, resource);
    this.progressStorageKey = `${this.storageKey}:progress`;
    this.placesStorageKey = this.storageKey.replace('epub-reader-state:', 'epub-reader-places:');
    this.returnStorageKey = `${this.placesStorageKey}:history`;
    this.bookmarks = this.readBookmarks();
    const returns = readReaderSession(this.returnStorageKey);
    this.returnPlaces = Array.isArray(returns) ? returns.filter(item => typeof item?.id === 'string' && normalizeReaderPlace(item)).map(item => ({ ...normalizeReaderPlace(item), id:item.id })).slice(-MAX_RETURN_PLACES) : [];
    this.localState = readReaderState(this.storageKey);
    const progressRecord = readReaderState(this.progressStorageKey);
    if (progressRecord.cfi) this.localState.progress = progressRecord;
    this.annotationCache = Array.isArray(this.localState.entries) ? this.localState.entries : [];
    this.annotationJobs = Array.isArray(this.localState.jobs) ? this.localState.jobs.filter(job => job?.payload?.anchor?.cfiRange).map(job => ({ ...job, attempts:0 })) : [];
    this.annotationDrafts = this.localState.drafts && typeof this.localState.drafts === 'object' ? this.localState.drafts : {};
    this.mergeAnnotations();
    this.root.innerHTML = `<section class="epub-reader" data-theme="${esc(this.settings.theme)}">
      <header class="epub-reader-header"><button data-back aria-label="返回书籍">←<span class="epub-back-label"> 返回书籍</span></button><div><small>${esc(space.book.title)}</small><strong data-chapter>${esc(resource.title)}</strong></div><nav><button data-toc aria-label="目录">目录</button><button data-bookmarks aria-label="书签" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg><span>书签</span></button><button data-annotations aria-label="高亮与书摘">${getStoredUser()?'标注':'登录后标注'}</button><button data-settings aria-label="阅读设置">阅读设置</button><button data-focus aria-pressed="false">专注</button></nav></header>
      <button class="epub-focus-exit" data-exit-focus hidden>退出专注 · Esc</button>
      <button class="epub-focus-return" data-return-focus aria-label="返回刚才位置" hidden>返回刚才位置</button>
      <aside class="epub-reader-drawer" data-drawer hidden></aside>
      <main class="epub-reader-stage"><div class="epub-reader-viewport" data-view><div class="epub-loading"><span></span><p>正在载入原著……</p></div></div></main>
      <footer class="epub-reader-footer"><span class="epub-scroll-hint">上下滚动阅读</span><div class="epub-progress-controls"><input data-progress type="range" min="0" max="100" step="0.1" value="${resource.progress?.progress || 0}" aria-label="全书阅读进度" aria-describedby="epub-progress-help" disabled><span data-progress-label>${resource.progress?.progress || 0}%</span></div><div class="epub-reader-statusbar"><span data-save-status role="status" aria-live="polite"></span><button data-return aria-label="返回刚才位置" hidden>返回刚才位置</button><button data-retry-sync hidden>重试同步</button><span data-index-status role="status">正在准备全书进度…</span><button data-retry-index hidden>重试进度</button></div><span id="epub-progress-help" class="epub-sr-only">拖动预览全书进度，松开后跳转</span></footer>
      <div class="epub-selection-toolbar" data-selection hidden><button data-action="highlight">高亮</button><button data-action="excerpt">书摘</button><button data-action="note">批注</button><button data-action="copy">复制</button><span>${Object.entries(colors).map(([name,color]) => `<button data-color="${name}" title="${name}" style="--swatch:${color}"></button>`).join('')}</span></div>
    </section>`;
    this.shell = this.root.querySelector('.epub-reader'); document.body.append(this.shell); this.drawer = this.shell.querySelector('[data-drawer]'); this.view = this.shell.querySelector('[data-view]');
    this.bindChrome(); window.addEventListener('beforeunload', this.boundBeforeUnload); window.addEventListener('pagehide', this.boundBeforeUnload, { signal:this.abortSignal() }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void this.flushProgress(true); }, { signal:this.abortSignal() }); window.addEventListener('hashchange', this.boundNavigation, {once:true});
    this.updateSaveStatus();
    this.updatePlacesChrome();
    if (this.owner !== 'anonymous') void this.loadAnnotations();
    const buffer = await getPrivateEpub(slug, resourceId);
    if(this.destroyed)return;
    let guestProgress;
    if (!getStoredUser()) { try { guestProgress = JSON.parse(localStorage.getItem(this.guestProgressKey()) || 'null'); } catch { /* Start at the first chapter if local progress is damaged. */ } }
    const local = this.localState.progress;
    const useLocal = local?.cfi && (this.owner === 'anonymous' || local.dirty || !progressAvailable);
    if (useLocal && this.owner !== 'anonymous') this.progressVersion = local.expectedUpdatedAt || null;
    if (this.owner !== 'anonymous' && local?.dirty) {
      this.progressVersion = local.expectedUpdatedAt || null;
      this.progressConflict = progressAvailable && this.progressVersion !== (resource.progress?.updatedAt || null);
      this.progressState = this.progressConflict ? 'conflict' : 'pending';
    }
    this.lastProgress = Number(useLocal ? local.percentage : resource.progress?.locator?.percentage ?? resource.progress?.progress ?? guestProgress?.progress ?? 0) || 0;
    this.paintProgress(this.lastProgress);
    this.updateSaveStatus();
    await this.initializeBook(buffer, this.options.cfi || (useLocal ? local.cfi : resource.progress?.locator?.cfi || guestProgress?.cfi) || undefined);
    this.checkRequestedAnnotation();
  }

  guestProgressKey() { return `epub-guest-progress:${this.options.slug}:${this.resource.id}:${this.resource.fileHash || ''}`; }

  bindChrome() {
    this.shell.querySelector('[data-back]').onclick = () => { location.hash = `#book?slug=${encodeURIComponent(this.options.slug)}&tab=original`; };
    this.shell.querySelector('[data-toc]').onclick = () => this.showToc(); this.shell.querySelector('[data-annotations]').onclick = () => this.showAnnotations(); this.shell.querySelector('[data-settings]').onclick = () => this.showSettings();
    this.shell.querySelector('[data-bookmarks]').onclick = () => this.drawer.dataset.kind === 'bookmarks' ? this.closeDrawer() : this.showBookmarks();
    this.shell.querySelectorAll('[data-return],[data-return-focus]').forEach(button => { button.onclick = () => { void this.returnToPreviousPlace(); }; });
    this.shell.querySelector('[data-focus]').onclick = () => this.setFocus(true);
    this.shell.querySelector('[data-exit-focus]').onclick = () => this.setFocus(false);
    document.addEventListener('keydown', event => this.onKeydown(event), { signal:this.abortSignal() });
    const progress = this.shell.querySelector('[data-progress]');
    progress.oninput = () => { this.progressInteracting = true; this.paintProgress(Number(progress.value)); };
    progress.onchange = () => {
      this.progressInteracting = false;
      if (this.book?.locations?.length()) void this.navigateTo(this.book.locations.cfiFromPercentage(Number(progress.value) / 100));
    };
    const cancelPreview = () => { this.progressInteracting = false; this.paintProgress(this.lastProgress ?? 0); };
    progress.addEventListener('pointercancel', cancelPreview);
    progress.addEventListener('blur', () => { if (this.progressInteracting) cancelPreview(); });
    this.shell.querySelectorAll('[data-color]').forEach(button => button.onclick = () => { if (this.selection) { this.selection.color = button.dataset.color; this.applySelection('highlight'); } });
    this.shell.querySelectorAll('[data-action]').forEach(button => button.onclick = () => this.applySelection(button.dataset.action));
    document.addEventListener('fullscreenchange', () => this.shell?.classList.toggle('fullscreen', Boolean(document.fullscreenElement)), { signal: this.abortSignal() });
    window.addEventListener('online', () => { void this.retrySync(); }, { signal:this.abortSignal() });
    window.addEventListener('offline', () => this.updateSaveStatus(), { signal:this.abortSignal() });
    window.addEventListener('study-auth-changed', () => { if (!this.sameOwner()) this.destroy(); }, { signal:this.abortSignal() });
    window.addEventListener('storage', event => { if (event.key === this.placesStorageKey) { this.bookmarks = this.readBookmarks(); if (this.drawer.dataset.kind === 'bookmarks' && !this.drawer.querySelector('[data-bookmark-editor]:not([hidden])')) this.showBookmarks(); } }, { signal:this.abortSignal() });
    this.shell.querySelector('[data-retry-sync]').onclick = () => { if (this.progressConflict) void this.showProgressConflict(); else if (this.annotationJobs.some(job => job.status === 'conflict')) this.showAnnotations(); else void this.retrySync(); };
    this.shell.querySelector('[data-retry-index]').onclick = () => { void this.prepareLocations(true); };
  }

  abortSignal() { if (!this.abortController) this.abortController = new AbortController(); return this.abortController.signal; }

  sameOwner() { return (getStoredUser()?.username || 'anonymous') === this.owner; }

  checkRequestedAnnotation() {
    if (this.options.entryId && this.annotationsLoaded && !this.annotationError && !this.warnedEntry && !this.entries.some(entry => entry.id === this.options.entryId)) {
      this.warnedEntry = true;
      this.options.showToast('书摘仍被保留，但对应 EPUB 版本或位置已不可用');
    }
  }

  persistState() {
    if (!this.storageKey) return false;
    this.localState.entries = this.annotationCache.slice(0, 50);
    this.localState.jobs = this.annotationJobs;
    this.localState.drafts = this.annotationDrafts;
    const { progress: _progress, ...annotations } = this.localState;
    this.annotationsStored = writeReaderState(this.storageKey, annotations);
    this.localSaved = this.annotationsStored && this.progressStored !== false;
    this.updateSaveStatus();
    return this.annotationsStored;
  }

  persistProgress() {
    this.progressStored = writeReaderState(this.progressStorageKey, this.localState.progress);
    this.localSaved = this.progressStored && this.annotationsStored !== false;
    this.updateSaveStatus();
    return this.progressStored;
  }

  updateSaveStatus() {
    if (!this.shell || this.destroyed) return;
    const jobs = this.annotationJobs;
    let text;
    if (!this.localSaved) text = '本机保存不可用，请复制未同步的批注';
    else if (this.progressConflict) text = '进度冲突，本机位置已保留';
    else if (jobs.some(job => job.status === 'conflict')) text = '标注有冲突，本机草稿已保留';
    else if (!navigator.onLine) text = '离线 · 已保存在本机';
    else if (this.progressSaving || this.annotationsSyncing) text = '正在同步…';
    else if (this.progressState === 'error' || jobs.some(job => job.attempts > 0)) text = '同步失败，已保留本机副本';
    else if (!this.progressAvailable && this.owner !== 'anonymous') text = '待核对云端进度 · 已存本机';
    else if (this.pendingProgress != null || jobs.length) text = this.owner === 'anonymous' ? '进度已保存在本机' : '已存本机，待同步';
    else if (this.annotationsLoading) text = '正在载入标注…';
    else if (Object.keys(this.annotationDrafts).length) text = '批注草稿已保存在本机';
    else text = this.owner === 'anonymous' ? '进度已保存在本机' : this.annotationError ? '进度已同步' : '进度与标注已同步';
    if (this.annotationError) text += ' · 标注载入失败';
    const status = this.shell.querySelector('[data-save-status]');
    if (status.textContent !== text) status.textContent = text;
    const retry = this.shell.querySelector('[data-retry-sync]');
    retry.hidden = this.owner === 'anonymous' || (!this.progressConflict && this.progressState !== 'error' && this.progressAvailable && !jobs.length && !this.annotationError);
    retry.textContent = this.progressConflict ? '处理冲突' : jobs.some(job => job.status === 'conflict') ? '处理标注冲突' : '重试同步';
    retry.disabled = this.progressSaving || this.annotationsSyncing;
  }

  mergeAnnotations() {
    const merged = new Map(this.annotationCache.filter(entry => anchorOf(entry).resourceId === this.resource?.id && (!anchorOf(entry).resourceFingerprint || anchorOf(entry).resourceFingerprint === this.resource?.fileHash)).map(entry => [anchorOf(entry).cfiRange, entry]));
    Object.entries(this.annotationDrafts).forEach(([cfi, draft]) => {
      if (draft?.payload?.anchor?.cfiRange && !merged.has(cfi)) merged.set(cfi, { ...draft.payload, id:`local:draft:${draft.key}`, updatedAt:draft.expectedUpdatedAt, _draft:true });
    });
    this.annotationJobs.forEach(job => merged.set(job.payload.anchor.cfiRange, { ...job.payload, id:job.entryId || `local:${job.key}`, updatedAt:job.expectedUpdatedAt, _pending:true, _conflict:job.status === 'conflict' }));
    this.entries = [...merged.values()];
  }

  refreshAnnotationsView() {
    if (this.destroyed) return;
    this.mergeAnnotations();
    this.renderHighlights();
    if (this.drawer?.dataset.kind === 'annotations') this.showAnnotations();
    this.updateSaveStatus();
  }

  async loadAnnotations() {
    if (this.annotationsLoading || this.owner === 'anonymous' || !this.sameOwner() || this.destroyed) return;
    this.annotationsLoading = true;
    const before = new Map(this.annotationCache.map(entry => [entry.id, entry.updatedAt]));
    this.refreshAnnotationsView();
    try {
      const entries = await listReadingEntries({ type:'quote', bookSlug:this.options.slug });
      if (this.destroyed || !this.sameOwner()) return;
      const fresh = new Map(entries.filter(entry => anchorOf(entry).resourceId === this.resource.id && (!anchorOf(entry).resourceFingerprint || anchorOf(entry).resourceFingerprint === this.resource.fileHash) && !this.deletedAnnotationIds?.has(entry.id)).map(entry => [entry.id, entry]));
      this.annotationCache.forEach(entry => { if (before.get(entry.id) !== entry.updatedAt) fresh.set(entry.id, entry); });
      this.annotationCache = [...fresh.values()];
      this.annotationJobs.forEach(job => { if (job.status === 'conflict') job.remoteChecked = true; });
      this.annotationsLoaded = true;
      this.annotationError = '';
      this.persistState();
    } catch (error) {
      if (!this.destroyed) this.annotationError = error.message || '暂时无法载入标注';
    } finally {
      this.annotationsLoading = false;
      this.refreshAnnotationsView();
      if (!this.destroyed) this.checkRequestedAnnotation();
    }
    if (!this.destroyed) void this.syncAnnotations();
  }

  rememberAnnotationDraft(cfi, note, entry) {
    const existing = this.annotationDrafts[cfi];
    this.annotationDrafts[cfi] = { key:existing?.key || crypto.randomUUID(), note, entryId:entry?.id || existing?.entryId, expectedUpdatedAt:existing?.expectedUpdatedAt ?? entry?.updatedAt, payload:existing?.payload || entry, updatedAt:Date.now() };
    return this.persistState();
  }

  queueAnnotation(payload, entry, expectedUpdatedAt = entry?.updatedAt) {
    if (!this.sameOwner() || this.owner === 'anonymous') throw new Error('账号已变更，请重新打开阅读器');
    const cfi = payload.anchor.cfiRange;
    const previous = this.annotationJobs.find(job => job.payload.anchor.cfiRange === cfi);
    const key = previous?.key || crypto.randomUUID();
    const entryId = previous?.entryId || (entry?.id?.startsWith('local:') ? null : entry?.id);
    const job = { key, revision:crypto.randomUUID(), entryId, expectedUpdatedAt:expectedUpdatedAt || previous?.expectedUpdatedAt, payload:{ ...payload, anchor:{ ...payload.anchor, clientDraftId:key } }, status:'pending', attempts:0 };
    const oldJobs = this.annotationJobs;
    this.annotationJobs = [...this.annotationJobs.filter(item => item.key !== key), job];
    if (!this.persistState()) {
      this.annotationJobs = oldJobs;
      throw new Error('本机保存空间不足，请复制批注后重试');
    }
    delete this.annotationDrafts[cfi];
    this.persistState();
    this.refreshAnnotationsView();
    void this.syncAnnotations();
    return job;
  }

  async syncAnnotations(manual = false) {
    if (this.annotationsSyncing || !navigator.onLine || !this.sameOwner() || this.owner === 'anonymous' || this.destroyed) return;
    if (manual) this.annotationJobs.forEach(job => { if (job.status !== 'conflict') job.attempts = 0; });
    this.annotationsSyncing = true;
    this.updateSaveStatus();
    try {
      let job;
      while (!this.destroyed && this.sameOwner() && (job = this.annotationJobs.find(item => item.status !== 'conflict' && item.attempts < 3))) {
        const revision = job.revision;
        this.annotationSendingKey = job.key;
        try {
          const saved = job.entryId ? await updateReadingEntry(job.entryId, { ...job.payload, ...(job.expectedUpdatedAt ? { expectedUpdatedAt:job.expectedUpdatedAt } : {}) }) : await createReadingEntry(job.payload);
          // Retried POSTs can return an existing quote. Never silently discard a different note.
          if (saved.content !== job.payload.content || anchorOf(saved).cfiRange !== job.payload.anchor.cfiRange || anchorOf(saved).color !== job.payload.anchor.color) throw new Error('该原文已有不同的标注，请核对其他页面或设备更新');
          this.annotationCache = [saved, ...this.annotationCache.filter(entry => entry.id !== saved.id && anchorOf(entry).cfiRange !== job.payload.anchor.cfiRange)];
          this.annotationJobs = this.annotationJobs.filter(item => item.key !== job.key || item.revision !== revision);
          const newer = this.annotationJobs.find(item => item.key === job.key);
          if (newer) { newer.entryId = saved.id; newer.expectedUpdatedAt = saved.updatedAt; }
          const draft = this.annotationDrafts[job.payload.anchor.cfiRange];
          if (draft && draft.expectedUpdatedAt === job.expectedUpdatedAt) { draft.expectedUpdatedAt = saved.updatedAt; draft.entryId = saved.id; }
          this.persistState();
        } catch (error) {
          const current = this.annotationJobs.find(item => item.key === job.key);
          if (current?.revision === revision) {
            current.attempts++;
            current.error = error.message || '标注同步失败';
            if (/其他页面|设备更新|另一设备/.test(current.error)) current.status = 'conflict';
            this.persistState();
          }
          if (current?.revision !== revision || current?.status === 'conflict' || current?.attempts >= 3) continue;
          break;
        }
      }
    } finally {
      this.annotationSendingKey = null;
      this.annotationsSyncing = false;
      this.refreshAnnotationsView();
      clearTimeout(this.annotationRetryTimer);
      const retry = this.annotationJobs.find(job => job.status !== 'conflict' && job.attempts > 0 && job.attempts < 3);
      if (retry && !this.destroyed) this.annotationRetryTimer = setTimeout(() => this.syncAnnotations(), 3000 * retry.attempts);
    }
  }

  async retrySync() {
    if (this.destroyed || !this.sameOwner()) return;
    this.progressFailures = 0;
    if (!this.progressAvailable && this.owner !== 'anonymous') {
      try {
        const { space, progressAvailable } = await getReaderBookSpace(this.options.slug);
        if (!progressAvailable || this.destroyed) return;
        const progress = space.resources.find(item => item.id === this.resource.id)?.progress;
        this.progressAvailable = true;
        if ((progress?.updatedAt || null) !== this.progressVersion) this.progressConflict = true;
      } catch { this.progressState = 'error'; this.updateSaveStatus(); return; }
    }
    if (!this.progressConflict) void this.flushProgress();
    void this.loadAnnotations();
    void this.syncAnnotations(true);
    this.updateSaveStatus();
  }

  async showProgressConflict() {
    try {
      const { space, progressAvailable } = await getReaderBookSpace(this.options.slug);
      if (!progressAvailable || this.destroyed) throw new Error('无法核对云端进度，请联网后重试');
      const remote = space.resources.find(item => item.id === this.resource.id)?.progress;
      this.openDrawer(`<header><h2>选择阅读位置</h2><button data-close aria-label="关闭">×</button></header><p>另一页面或设备更新了进度。本机位置仍然保留，请选择继续的位置。</p><p>本机：${(this.lastProgress || 0).toFixed(1)}% · 云端：${Number(remote?.locator?.percentage ?? remote?.progress ?? 0).toFixed(1)}%</p><footer><button data-use-local>继续本机位置</button><button data-use-remote ${remote?.locator?.cfi ? '' : 'disabled'}>使用云端位置</button></footer>`);
      const resolve = () => { this.progressAvailable = true; this.progressVersion = remote?.updatedAt || null; this.progressConflict = false; this.progressState = 'pending'; this.pendingProgress = this.lastProgress; this.closeDrawer(); };
      this.drawer.querySelector('[data-use-local]').onclick = () => { resolve(); this.storeProgress(); void this.flushProgress(); };
      this.drawer.querySelector('[data-use-remote]').onclick = async () => { resolve(); await this.navigateTo(remote.locator.cfi, { remember:false }); void this.flushProgress(); };
    } catch (error) { this.options.showToast(error.message || '暂时无法核对进度'); }
  }

  paintProgress(value) {
    const progress = this.shell.querySelector('[data-progress]');
    progress.value = value;
    progress.setAttribute('aria-valuetext', `全书 ${value.toFixed(1)}%`);
    this.shell.querySelector('[data-progress-label]').textContent = `${value.toFixed(1)}%`;
  }

  readBookmarks() {
    const items = readReaderState(this.placesStorageKey).bookmarks;
    return Array.isArray(items) ? items.filter(item => typeof item?.id === 'string' && item.id.length <= 128 && normalizeReaderPlace(item)).map(item => ({
      ...normalizeReaderPlace(item), id:item.id, name:String(item.name || item.chapterTitle || '未命名书签').slice(0, 100), createdAt:Number.isFinite(new Date(item.createdAt).getTime()) ? new Date(item.createdAt).getTime() : Date.now(),
    })) : [];
  }

  captureReadingPlace() {
    let location;
    try { location = this.rendition?.currentLocation(); } catch { /* The last reported CFI remains a usable fallback during reflow. */ }
    const cfi = location?.start?.cfi || this.currentCfi;
    if (!cfi) return null;
    const href = location?.start?.href || this.currentChapter;
    const chapter = chapterForHref(this.toc, href);
    let percentage = this.lastProgress ?? 0;
    if (this.locationsReady) {
      const value = this.book.locations.percentageFromCfi(cfi);
      if (Number.isFinite(value)) percentage = location?.atEnd ? 100 : Math.round(value * 1000) / 10;
    }
    let excerpt = '';
    try {
      const section = this.book.spine.get(cfi);
      const contents = this.rendition.getContents().find(item => item.sectionIndex === section.index);
      const range = new ePub.CFI(cfi).toRange(contents.document);
      const node = range.startContainer;
      excerpt = (node.nodeType === 3 ? node.textContent.slice(range.startOffset) : node.textContent).replace(/\s+/g, ' ').trim().slice(0, 160);
    } catch { /* A chapter title still identifies image-only or obsolete anchors. */ }
    return normalizeReaderPlace({ cfi, href, chapterTitle:chapter?.label || href || this.resource.title, excerpt, percentage });
  }

  updatePlacesChrome() {
    if (!this.shell || this.destroyed) return;
    const previous = this.returnPlaces.at(-1);
    this.shell.querySelectorAll('[data-return],[data-return-focus]').forEach(button => {
      button.hidden = !previous || (button.hasAttribute('data-return-focus') && !this.shell.classList.contains('focus'));
      button.disabled = this.navigating || !this.currentCfi;
      button.title = previous ? `返回 ${previous.chapterTitle} · ${previous.percentage.toFixed(1)}%` : '';
    });
    this.drawer?.querySelectorAll('[data-open-bookmark]').forEach(button => { button.disabled = this.navigating || !this.currentCfi; });
    const add = this.drawer?.querySelector('[data-add-bookmark]');
    if (add) {
      const exists = this.bookmarks.some(bookmark => bookmark.cfi === this.currentCfi);
      add.disabled = !this.currentCfi || this.navigating || exists;
      add.textContent = exists ? '此处已有书签' : '添加当前位置';
    }
  }

  saveBookmarks(items) {
    if (this.destroyed || !this.sameOwner()) return false;
    if (!writeReaderState(this.placesStorageKey, { bookmarks:items })) {
      const message = '无法保存书签，本机空间不足或存储不可用';
      this.options.showToast(message);
      const status = this.drawer.querySelector('[data-bookmark-status]');
      if (status) status.textContent = message;
      return false;
    }
    this.bookmarks = items;
    return true;
  }

  addBookmark() {
    if (this.navigating || !this.sameOwner()) return;
    const place = this.captureReadingPlace();
    if (!place) return this.options.showToast('正文仍在准备，请稍后再添加书签');
    const items = this.readBookmarks();
    if (items.some(item => item.cfi === place.cfi)) return this.options.showToast('当前位置已有书签');
    if (items.length >= MAX_BOOKMARKS) return this.options.showToast(`本书最多保存 ${MAX_BOOKMARKS} 个书签，可先删除不需要的书签`);
    const bookmark = { ...place, id:crypto.randomUUID(), name:(place.chapterTitle || '阅读书签').slice(0, 100), createdAt:Date.now() };
    if (this.saveBookmarks([bookmark, ...items])) {
      this.showBookmarks();
      this.options.showToast('书签已保存在本机');
    }
  }

  showBookmarks() {
    this.bookmarks = this.readBookmarks();
    this.openDrawer(`<header><h2>书签</h2><button data-close aria-label="关闭">×</button></header><p class="epub-bookmark-hint">保存在当前浏览器，按账号和书籍版本区分。</p><button class="epub-add-bookmark" data-add-bookmark>添加当前位置</button><p data-bookmark-status role="status"></p><div class="epub-bookmark-list">${this.bookmarks.length ? this.bookmarks.map(item => `<article data-bookmark-id="${esc(item.id)}"><button class="epub-bookmark-open" data-open-bookmark="${esc(item.id)}"><strong>${esc(item.name)}</strong><small>${esc(item.chapterTitle)} · ${item.percentage.toFixed(1)}%</small>${item.excerpt ? `<p>${esc(item.excerpt)}</p>` : ''}</button><div class="epub-bookmark-actions"><time datetime="${new Date(item.createdAt).toISOString()}">${esc(new Date(item.createdAt).toLocaleString('zh-CN', { month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' }))}</time><button data-rename-bookmark="${esc(item.id)}">重命名</button><button data-remove-bookmark="${esc(item.id)}" aria-label="删除书签：${esc(item.name)}">删除</button></div><form data-bookmark-editor="${esc(item.id)}" hidden><label>书签名称<input name="bookmarkName" maxlength="100" required value="${esc(item.name)}"></label><footer><button type="submit">保存名称</button><button type="button" data-cancel-rename>取消</button></footer></form></article>`).join('') : '<p class="epub-bookmark-empty">还没有书签。将当前位置保存下来，下次可从这里直接回到原文。</p>'}</div>`, 'bookmarks');
    this.drawer.querySelector('[data-add-bookmark]').onclick = () => this.addBookmark();
    this.drawer.querySelectorAll('[data-open-bookmark]').forEach(button => { button.onclick = () => {
      const bookmark = this.bookmarks.find(item => item.id === button.dataset.openBookmark);
      if (bookmark) { void this.navigateTo(bookmark.cfi); this.closeDrawer(); }
    }; });
    this.drawer.querySelectorAll('[data-rename-bookmark]').forEach(button => { button.onclick = () => {
      this.drawer.querySelectorAll('[data-bookmark-editor]').forEach(form => { form.hidden = form.dataset.bookmarkEditor !== button.dataset.renameBookmark; });
      const form = button.closest('article').querySelector('form');
      form.querySelector('input').focus(); form.querySelector('input').select();
    }; });
    this.drawer.querySelectorAll('[data-bookmark-editor]').forEach(form => {
      form.querySelector('input').oninput = event => event.target.setCustomValidity('');
      form.querySelector('[data-cancel-rename]').onclick = () => { form.hidden = true; form.closest('article').querySelector('[data-rename-bookmark]').focus(); };
      form.onsubmit = event => {
        event.preventDefault();
        const input = form.elements.bookmarkName;
        const name = input.value.trim();
        if (!name) { input.setCustomValidity('请填写书签名称'); input.reportValidity(); return; }
        const items = this.readBookmarks();
        if (!items.some(item => item.id === form.dataset.bookmarkEditor)) return this.options.showToast('这条书签已在其他页面删除');
        if (this.saveBookmarks(items.map(item => item.id === form.dataset.bookmarkEditor ? { ...item, name:name.slice(0, 100) } : item))) this.showBookmarks();
      };
    });
    this.drawer.querySelectorAll('[data-remove-bookmark]').forEach(button => { button.onclick = () => {
      if (this.saveBookmarks(this.readBookmarks().filter(item => item.id !== button.dataset.removeBookmark))) {
        this.showBookmarks(); this.options.showToast('书签已删除，阅读位置未改变');
      }
    }; });
    this.updatePlacesChrome();
  }

  rememberReturnPlace(place) {
    if (!place || this.returnPlaces.at(-1)?.cfi === place.cfi) return;
    this.returnPlaces = [...this.returnPlaces, { ...place, id:crypto.randomUUID() }].slice(-MAX_RETURN_PLACES);
    writeReaderSession(this.returnStorageKey, this.returnPlaces);
  }

  async returnToPreviousPlace() {
    if (this.navigating || this.destroyed) return;
    const previous = this.returnPlaces.at(-1);
    if (previous) { this.closeDrawer(); await this.navigateTo(previous.cfi, { remember:false, returnId:previous.id }); }
  }

  setFocus(enabled) {
    this.shell.classList.toggle('focus', enabled);
    this.shell.querySelector('[data-focus]').setAttribute('aria-pressed', String(enabled));
    this.shell.querySelector('[data-exit-focus]').hidden = !enabled;
    this.shell.querySelectorAll('.epub-reader-header,.epub-reader-footer').forEach(node => { node.inert = enabled; });
    this.closeDrawer();
    this.updatePlacesChrome();
    if (this.rendition?.manager?.rendered) this.rendition.resize(this.view.clientWidth, this.view.clientHeight, this.currentCfi || undefined);
  }

  onKeydown(event) {
    if (event.key !== 'Escape') return;
    if (!this.shell.querySelector('[data-selection]').hidden) this.hideSelection();
    else if (!this.drawer.hidden) this.closeDrawer();
    else if (this.shell.classList.contains('focus')) this.setFocus(false);
  }

  async navigateTo(target, { remember = true, returnId = null } = {}) {
    if (this.destroyed || !this.rendition || !target) return false;
    try {
      if (!this.book.spine.get(target)) throw new Error('missing section');
    } catch {
      this.options.showToast('该阅读位置已不可用，可以通过目录重新定位');
      return false;
    }
    this.navigationTarget = { target, remember, returnId };
    if (this.navigating) return this.navigationPromise;
    this.navigating = true;
    this.navigationPromise = this.performNavigation();
    return this.navigationPromise;
  }

  async performNavigation() {
    const origin = this.captureReadingPlace();
    let completed = null;
    let success = false;
    clearTimeout(this.saveTimer);
    this.hideSelection();
    this.view.setAttribute('aria-busy', 'true');
    this.updatePlacesChrome();
    try {
      // Coalesce rapid slider/TOC changes; never run overlapping EPUB displays.
      while (this.navigationTarget && !this.destroyed) {
        const next = this.navigationTarget;
        this.navigationTarget = null;
        await this.displayWithFeedback(next.target);
        completed = next;
      }
      success = true;
    } catch (error) {
      this.navigationTarget = null;
      if (!this.destroyed) this.options.showToast(error.message || '未能跳转到阅读位置，请重试');
    } finally {
      this.navigating = false;
      if (!this.destroyed) {
        try { this.onRelocated(await this.rendition.currentLocation()); } catch { /* A failed display must leave the existing return record available. */ }
        if (completed?.returnId) {
          this.returnPlaces = this.returnPlaces.filter(place => place.id !== completed.returnId);
          writeReaderSession(this.returnStorageKey, this.returnPlaces);
        } else if (completed?.remember && origin?.cfi !== this.currentCfi) this.rememberReturnPlace(origin);
        this.updatePlacesChrome();
        this.view.removeAttribute('aria-busy');
      }
    }
    return success;
  }

  async initializeBook(buffer, target) {
    this.setLoading('正在解析书籍结构……');
    this.book = ePub({ replacements: "blobUrl" });
    const openBook = Promise.all([this.book.open(buffer, "binary"), this.book.ready]);
    let openTimer;
    try { await Promise.race([openBook, new Promise((_, reject) => { openTimer = setTimeout(() => reject(new Error("EPUB 解析超时，请重新上传或更换文件")), OPEN_TIMEOUT_MS); })]); }
    finally { clearTimeout(openTimer); }
    this.toc = this.book.navigation?.toc || [];
    if (this.destroyed) return;
    this.setLoading('正在排版正文……');
    const reader = this;
    class ReaderView extends IframeView {
      async render(request, show) {
        await super.render(request, show);
        // Let the iframe stylesheet/layout settle before the manager measures a target.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (!reader.destroyed && this.contents) this.expand();
      }

      async load(markup) {
        const result = await super.load(markup);
        if (reader.destroyed) return result;
        // Apply reader typography before EPUB.js measures the chapter or resolves a CFI.
        // A late content hook otherwise measures the original publisher typography first.
        reader.secureAndStyle(this.contents);
        reader.applyDocumentTheme(this.contents);
        await this.document.fonts?.ready;
        return result;
      }
    }
    this.rendition = this.book.renderTo(this.view, { width:'100%', height:'100%', flow:'scrolled-doc', manager:'continuous', view:ReaderView, spread:'none', allowScriptedContent:false });
    this.rendition.hooks.content.register(contents => this.secureAndStyle(contents));
    this.rendition.on('selected', (cfiRange, contents) => this.onSelected(cfiRange, contents));
    this.rendition.on('relocated', location => this.onRelocated(location));
    this.applyTheme();
    const firstChapter = flattenToc(this.toc).find(item => item.href)?.href;
    const preferredTarget = target || firstChapter;
    try {
      await this.displayWithFeedback(preferredTarget);
    } catch (error) {
      if (!firstChapter || preferredTarget === firstChapter) throw error;
      this.setLoading('上次阅读位置不可用，正在打开第一章……');
      await this.displayWithFeedback(firstChapter);
      this.options.showToast('原阅读位置已失效，已为你打开第一个可读章节');
    }
    if (this.destroyed) return;
    this.view.querySelector('.epub-loading')?.remove();
    this.renderHighlights();
    void this.prepareLocations();
  }

  async prepareLocations(force = false) {
    if (this.indexBuilding || this.destroyed) return;
    this.indexBuilding = true;
    this.shell.querySelector('[data-retry-index]').hidden = true;
    this.shell.querySelector('[data-index-status]').textContent = '正在准备全书进度…';
    const key = locationsCacheKey(this.resource);
    try {
      let cached = false;
      if (!force) {
        try {
          const serialized = await readLocationsCache(key);
          const locations = serialized ? JSON.parse(serialized) : null;
          if (Array.isArray(locations) && locations.length && locations.every(cfi => typeof cfi === 'string' && cfi.startsWith('epubcfi(') && cfi.endsWith(')')) && this.book.spine.get(locations[0]) && this.book.spine.get(locations.at(-1))) {
            this.book.locations.load(locations);
            cached = true;
            void writeLocationsCache(key, serialized);
          }
        } catch { /* A damaged or inaccessible cache is rebuilt from the EPUB. */ }
      }
      if (this.destroyed) return;
      if (!cached) {
        await new Promise(resolve => {
          if ('requestIdleCallback' in window) this.indexIdle = requestIdleCallback(resolve, { timeout:1500 });
          else this.indexTimer = setTimeout(resolve, 0);
        });
        if (this.destroyed) return;
        this.book.locations.load([]);
        await this.book.locations.generate(1600);
      }
      if (this.destroyed) return;
      this.locationsReady = Boolean(this.book.locations.length());
      if (!this.locationsReady) throw new Error('没有可计算的正文');
      this.shell.querySelector('[data-progress]').disabled = false;
      this.shell.querySelector('[data-index-status]').textContent = '全书进度已就绪';
      this.shell.querySelector('[data-index-status]').dataset.source = cached ? 'cache' : 'generated';
      this.onRelocated(await this.rendition.currentLocation());
      if (!cached) void writeLocationsCache(key, this.book.locations.save());
    } catch {
      if (!this.destroyed) {
        this.shell.querySelector('[data-index-status]').textContent = '全书进度暂不可用，仍可阅读';
        this.shell.querySelector('[data-retry-index]').hidden = false;
      }
    } finally { this.indexBuilding = false; }
  }

  setLoading(message) {
    let loading = this.view?.querySelector('.epub-loading');
    if (!loading && this.view) { loading = document.createElement('div'); loading.className = 'epub-loading'; loading.innerHTML = '<span></span><p></p>'; this.view.prepend(loading); }
    const text = loading?.querySelector('p'); if (text) text.textContent = message;
  }

  displayWithFeedback(target) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const rendition = this.rendition;
      const finish = (callback, value) => { if (settled) return; settled = true; clearTimeout(timer); rendition.off('displayerror', onError); this.abortSignal().removeEventListener('abort', onAbort); callback(value); };
      const onError = error => finish(reject, new Error(`章节渲染失败：${error?.message || 'EPUB 页面无法载入'}`));
      const onAbort = () => finish(reject, new Error('阅读器已关闭'));
      const timer = setTimeout(() => finish(reject, new Error('章节渲染超时，请返回后重试或重新上传 EPUB')), RENDER_TIMEOUT_MS);
      this.abortSignal().addEventListener('abort', onAbort, { once:true });
      rendition.on('displayerror', onError);
      Promise.resolve(rendition.display(target)).then(section => finish(resolve, section), onError);
    });
  }

  secureAndStyle(contents) {
    const doc = contents.document;
    if (!this.securedDocuments) this.securedDocuments = new WeakSet();
    if (this.securedDocuments.has(doc)) return;
    this.securedDocuments.add(doc);
    doc.querySelectorAll('script,iframe,frame,object,embed,form,input,button,textarea,select,base').forEach(node => node.remove());
    doc.querySelectorAll('*').forEach(node => [...node.attributes].forEach(attribute => { if (/^on/i.test(attribute.name)) node.removeAttribute(attribute.name); if (['src','href','poster'].includes(attribute.name.toLowerCase()) && /^(?:https?:)?\/\//i.test(attribute.value.trim())) node.removeAttribute(attribute.name); }));
    if (!doc.head.querySelector('meta[http-equiv="Content-Security-Policy"]')) { const meta = doc.createElement('meta'); meta.httpEquiv = 'Content-Security-Policy'; meta.content = "default-src 'none'; img-src blob: data:; media-src blob: data:; font-src blob: data:; style-src 'unsafe-inline' blob:; script-src 'none'; frame-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'"; doc.head.prepend(meta); }
    contents.on('mouseup', () => setTimeout(() => this.captureNativeSelection(contents), 0));
    contents.on('touchend', () => setTimeout(() => this.captureNativeSelection(contents), 180));
    doc.addEventListener('keydown', event => this.onKeydown(event), { signal:this.abortSignal() });
    doc.addEventListener('click', event => {
      const link = event.target?.closest?.('a[href]');
      const href = link?.getAttribute('href')?.trim();
      if (!href || event.button > 0 || event.ctrlKey || event.metaKey || event.shiftKey || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) return;
      const section = this.book.spine.get(contents.sectionIndex);
      if (!section) return;
      try {
        const url = new URL(href, new URL(section.url || section.href, 'https://epub.invalid/'));
        const target = this.book.path.relative(url.pathname + url.hash);
        event.preventDefault(); event.stopImmediatePropagation();
        void this.navigateTo(target);
      } catch { /* The existing EPUB link handler remains available for unusual URLs. */ }
    }, { capture:true, signal:this.abortSignal() });
  }

  themeRules() {
    const palette = { paper:{ color:'#2c2922', background:'#fbf5e8' }, night:{ color:'#d7d5cf', background:'#15222a' }, sepia:{ color:'#393229', background:'#e8dfc5' } }[this.settings.theme] || { color:'#2c2922', background:'#fbf5e8' };
    return { body:{ color:`${palette.color} !important`, background:`${palette.background} !important`, 'font-family':`${this.settings.font === 'sans' ? 'system-ui, sans-serif' : 'Georgia, "Noto Serif SC", serif'} !important`, 'font-size':`${this.settings.fontSize}px !important`, 'line-height':`${this.settings.lineHeight} !important`, padding:`0 ${this.settings.margin}% !important` }, 'p, li':{ 'line-height':`${this.settings.lineHeight} !important` }, img:{ 'max-width':'100% !important', height:'auto !important' } };
  }

  applyTheme() {
    if (!this.rendition) return;
    this.shell.dataset.theme = this.settings.theme;
    this.rendition.getContents().forEach(contents => { this.applyDocumentTheme(contents); contents.resizeCheck(); });
  }

  applyDocumentTheme(contents) {
    // The layout formatter writes normal inline padding during every measurement.
    contents.addStylesheetCss(`
      body { padding: 0 ${this.settings.margin}% !important; overflow-wrap:anywhere; }
      a[href] { color:${this.settings.theme === 'night' ? '#e3bd74' : '#805521'} !important; text-decoration:underline; text-underline-offset:.16em; }
      p,li,blockquote,a { overflow-wrap:anywhere; }
      img,svg,video,figure,pre,blockquote { max-inline-size:100% !important; box-sizing:border-box; }
      img,svg,video { height:auto; object-fit:contain; }
      pre { overflow-x:auto; white-space:pre; }
      table { display:block; max-width:100% !important; overflow-x:auto; overscroll-behavior-x:contain; }
      td,th { min-width:8em; overflow-wrap:normal; word-break:normal; }
      @media (max-width:760px) {
        h1,h2,h3,h4,h5,h6 { max-inline-size:100%; min-inline-size:0; text-wrap:balance; overflow-wrap:anywhere; line-height:1.5 !important; padding-inline:0 !important; margin-block:1.25em .65em !important; }
        h1 { font-size:clamp(1.2em,6vw,1.55em) !important; }
        h2 { font-size:clamp(1.15em,5.4vw,1.4em) !important; }
        h3 { font-size:1.15em !important; }
        figure,blockquote { margin-inline:0 !important; }
        p,li,blockquote,td,th { font-size:1em !important; }
        table,pre { -webkit-overflow-scrolling:touch; }
      }
    `, 'reader-spacing');
    Object.entries(this.themeRules()).forEach(([selector, rules]) => {
      contents.document.querySelectorAll(selector).forEach(node => {
        Object.entries(rules).forEach(([name, value]) => node.style.setProperty(name, value.replace(/\s*!important$/, ''), 'important'));
      });
    });
  }

  captureNativeSelection(contents) { const selection = contents.window.getSelection(); if (selection && !selection.isCollapsed && selection.toString().trim()) this.positionSelectionToolbar(contents, selection.toString().trim()); }
  onSelected(cfiRange, contents) { const selection = contents.window.getSelection(); this.selection = { cfiRange, text:selection?.toString().trim() || '', contents, color:'yellow' }; this.positionSelectionToolbar(contents, this.selection.text); }
  positionSelectionToolbar(contents, fallbackText) {
    const selection = contents.window.getSelection(); if (!selection?.rangeCount || !(selection.toString().trim() || fallbackText)) return;
    if (!this.selection) this.selection = { cfiRange:null, text:selection.toString().trim(), contents, color:'yellow' };
    const rect = selection.getRangeAt(0).getBoundingClientRect(); const frame = contents.document.defaultView?.frameElement?.getBoundingClientRect(); const toolbar = this.shell.querySelector('[data-selection]');
    toolbar.hidden = false;
    toolbar.style.left = `${Math.max(10, Math.min(innerWidth - toolbar.offsetWidth - 10, (frame?.left || 0) + rect.left + rect.width / 2 - toolbar.offsetWidth / 2))}px`;
    const above = (frame?.top || 0) + rect.top - toolbar.offsetHeight - 8;
    toolbar.style.top = `${Math.max(10, Math.min(innerHeight - toolbar.offsetHeight - 10, above >= 10 ? above : (frame?.top || 0) + rect.bottom + 8))}px`;
  }

  selectionPayload(note = '', kind = 'excerpt') {
    const text = this.selection?.text?.trim(); if (!text || !this.selection?.cfiRange) throw new Error('无法取得稳定的 EPUB CFI，请重新选择文字');
    const bodyText = this.selection.contents.document.body?.innerText || ''; const index = bodyText.indexOf(text); const chapterHref = this.book?.spine?.get(this.selection.cfiRange)?.href || this.currentChapter; const chapter = chapterForHref(this.toc, chapterHref);
    return { type:'quote', content:note || text, quote:text, source:this.resource.title, bookSlug:this.options.slug, chapterId:chapterHref || undefined, chapterTitle:chapter?.label || chapterHref || undefined, readingProgress:Math.round(this.lastProgress ?? 0), anchor:{ resourceId:this.resource.id, resourceFingerprint:this.resource.fileHash, cfiRange:this.selection.cfiRange, chapterHref, chapterTitle:chapter?.label, exactText:text, prefix:index >= 0 ? bodyText.slice(Math.max(0,index-80),index) : undefined, suffix:index >= 0 ? bodyText.slice(index+text.length,index+text.length+80) : undefined, color:this.selection.color || 'yellow', kind }, tags:[], title:null };
  }

  async applySelection(action) {
    try {
      if (action === 'copy') { await navigator.clipboard.writeText(this.selection?.text || ''); this.options.showToast('已复制选中文字'); return this.hideSelection(); }
      if (!getStoredUser()) { window.dispatchEvent(new CustomEvent('study-auth-required')); return; }
      const payload = this.selectionPayload('', action === 'highlight' ? 'highlight' : 'excerpt');
      const existing = this.entries.find(entry => anchorOf(entry).cfiRange === payload.anchor.cfiRange);
      if (existing) {
        payload.tags = existing.tags || [];
        if (action === 'highlight') { payload.content = existing.content || payload.content; payload.anchor.kind = anchorOf(existing).kind || payload.anchor.kind; }
      }
      if (action === 'excerpt' || action === 'note') {
        const cfi = payload.anchor.cfiRange;
        const draft = this.annotationDrafts[cfi];
        const note = await noteDialog({ title:action === 'note' ? '添加批注' : '保存书摘', note:draft?.note ?? (existing && existing.content !== existing.quote ? existing.content : ''), signal:this.abortSignal(),
          onInput:value => this.rememberAnnotationDraft(cfi, value, existing || payload),
          onSave:value => this.queueAnnotation({ ...payload, content:value || payload.quote }, existing, draft?.expectedUpdatedAt ?? existing?.updatedAt),
        });
        if (note === null) return;
      } else this.queueAnnotation(payload, existing);
      this.options.showToast(navigator.onLine ? '标注已保存到本机，正在同步' : '标注已保存到本机，联网后自动同步');
      this.hideSelection();
    } catch (error) { this.options.showToast(error.message || '保存标注失败'); }
  }

  hideSelection() { const toolbar = this.shell.querySelector('[data-selection]'); toolbar.hidden = true; this.selection?.contents?.window?.getSelection()?.removeAllRanges(); this.selection = null; }
  renderHighlights() {
    if (!this.rendition || this.destroyed) return;
    const current = new Set();
    this.entries.forEach(entry => {
      const anchor = anchorOf(entry);
      if (!anchor.cfiRange || (entry._draft && entry.id.startsWith('local:'))) return;
      try {
        this.rendition.annotations.remove(anchor.cfiRange, 'highlight');
        this.rendition.annotations.highlight(anchor.cfiRange, { entryId:entry.id }, () => this.editAnnotation(entry.id), `epub-highlight-${anchor.color || 'yellow'}`, { fill:colors[anchor.color] || colors.yellow, 'fill-opacity':'0.42', 'mix-blend-mode':'multiply' });
        current.add(anchor.cfiRange);
      } catch { /* One obsolete anchor must not block other annotations or reading. */ }
    });
    this.highlightCfis?.forEach(cfi => { if (!current.has(cfi)) this.rendition.annotations.remove(cfi, 'highlight'); });
    this.highlightCfis = current;
  }

  async editAnnotation(id) {
    const entry = this.entries.find(item => item.id === id); if (!entry) return;
    const cfi = anchorOf(entry).cfiRange;
    const draft = this.annotationDrafts[cfi];
    const job = this.annotationJobs.find(item => item.payload.anchor.cfiRange === cfi);
    const server = this.annotationCache.find(item => item.id === job?.entryId || anchorOf(item).cfiRange === cfi);
    const conflict = job?.status === 'conflict';
    const note = draft?.note ?? (entry.content === entry.quote ? '' : entry.content);
    this.openDrawer(`<header><h2>标注</h2><button data-close aria-label="关闭">×</button></header><blockquote>${esc(entry.quote || entry.content)}</blockquote>${conflict ? `<div class="epub-inline-error" role="alert"><p>另一页面更新了标注。本机批注保留在下方，请重新载入后核对。</p><button data-refresh-note>重新载入标注</button>${job.remoteChecked ? `<p>云端批注：${esc(server?.content === server?.quote ? '（无）' : server?.content || '（该标注已不存在）')}</p>` : ''}</div>` : ''}<textarea data-note aria-label="批注" maxlength="10000" placeholder="补充批注">${esc(note)}</textarea><p data-draft-status role="status">${entry._pending ? '本机标注，待同步' : draft ? '已恢复本机草稿' : ''}</p><footer><button class="danger" data-remove ${this.annotationSendingKey === job?.key ? 'disabled' : ''}>${entry.id.startsWith('local:') ? '删除本机草稿' : '删除高亮与书摘'}</button><button data-save ${conflict && (!job.remoteChecked || !server) ? 'disabled' : ''}>${conflict ? '采用本机批注' : '保存批注'}</button><button data-jump>回到原文</button></footer>`, 'annotation-edit');
    this.drawer.querySelector('[data-note]').oninput = event => { this.drawer.querySelector('[data-draft-status]').textContent = this.rememberAnnotationDraft(cfi, event.target.value, this.entries.find(item => anchorOf(item).cfiRange === cfi) || entry) ? '草稿已保存在本机' : '本机保存不可用，请复制批注后再关闭'; };
    this.drawer.querySelector('[data-refresh-note]')?.addEventListener('click', async () => { await this.loadAnnotations(); if (!this.destroyed && this.drawer.dataset.kind === 'annotation-edit') void this.editAnnotation(id); });
    this.drawer.querySelector('[data-jump]').onclick = () => { void this.navigateTo(anchorOf(entry).cfiRange); this.closeDrawer(); };
    this.drawer.querySelector('[data-save]').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const current = conflict && server ? server : this.entries.find(item => item.id === id) || this.entries.find(item => anchorOf(item).cfiRange === cfi);
        const original = current.quote || current.content;
        const note = this.drawer.querySelector('[data-note]').value.trim();
        this.queueAnnotation({ type:'quote', content:note || original, quote:original, source:current.source || this.resource.title, bookSlug:this.options.slug, chapterId:current.chapterId || undefined, chapterTitle:current.chapterTitle || undefined, anchor:current.anchor || undefined, tags:current.tags || [], readingProgress:current.readingProgress ?? undefined }, current, conflict ? server.updatedAt : this.annotationDrafts[cfi]?.expectedUpdatedAt ?? current.updatedAt);
        this.drawer.querySelector('[data-draft-status]').textContent = '已保存到本机，等待同步';
        this.options.showToast('批注已保存到本机');
      } catch (error) { this.options.showToast(error.message || '批注保存失败，请重试'); }
      finally { button.disabled = false; }
    };
    this.drawer.querySelector('[data-remove]').onclick = async event => {
      if (!confirm('删除这条高亮、书摘和批注？')) return;
      const button = event.currentTarget;
      button.disabled = true;
      try {
        if (!entry.id.startsWith('local:')) await deleteReadingEntry(entry.id);
        this.rendition.annotations.remove(cfi, 'highlight');
        this.annotationJobs = this.annotationJobs.filter(item => item.payload.anchor.cfiRange !== cfi);
        if (!entry.id.startsWith('local:')) { this.annotationCache = this.annotationCache.filter(item => item.id !== entry.id); (this.deletedAnnotationIds ||= new Set()).add(entry.id); }
        delete this.annotationDrafts[cfi];
        this.persistState(); this.refreshAnnotationsView(); this.closeDrawer(); this.options.showToast('标注已删除');
      }
      catch (error) { this.options.showToast(error.message || '删除标注失败，请重试'); }
      finally { button.disabled = false; }
    };
  }

  showToc() { const items = flattenToc(this.toc); this.openDrawer(`<header><h2>目录</h2><button data-close>×</button></header><nav class="epub-toc">${items.length ? items.map(item => `<button style="--depth:${item.depth}" data-href="${esc(item.href)}">${esc(item.label)}</button>`).join('') : '<p>这份 EPUB 没有提供可用目录。</p>'}</nav>`); this.drawer.querySelectorAll('[data-href]').forEach(button => button.onclick = () => { void this.navigateTo(button.dataset.href); this.closeDrawer(); }); this.syncToc(); }
  syncToc() { const buttons = [...this.drawer.querySelectorAll('[data-href]')]; const current = chapterForHref(this.toc, this.currentChapter); buttons.forEach(button => { if (current && button.dataset.href === current.href) button.setAttribute('aria-current', 'location'); else button.removeAttribute('aria-current'); }); }
  showAnnotations() {
    if (this.owner === 'anonymous') { window.dispatchEvent(new CustomEvent('study-auth-required')); return; }
    this.openDrawer(`<header><h2>高亮与书摘</h2><button data-close aria-label="关闭">×</button></header>${this.annotationError ? `<div class="epub-inline-error" role="alert"><p>标注载入失败，${this.entries.length ? '当前显示本机保存的标注。' : '暂时无法确认云端标注，请重试。'}</p><button data-reload-annotations>重新载入标注</button></div>` : this.annotationsLoading ? '<p role="status">正在载入标注…</p>' : ''}<div class="epub-annotation-list">${this.entries.length ? this.entries.map(entry => `<article><button data-entry="${esc(entry.id)}"><blockquote>${esc(entry.quote || entry.content)}</blockquote><small>${esc(entry.chapterTitle || '未识别章节')}${entry._conflict ? ' · 冲突待处理' : entry._pending ? ' · 本机保存，待同步' : entry._draft ? ' · 本机草稿，未提交' : ''}</small></button><button data-edit-entry="${esc(entry.id)}">${entry._draft ? '继续编辑草稿' : entry._pending ? '查看本机标注' : '编辑批注'}</button></article>`).join('') : !this.annotationError && !this.annotationsLoading ? '<p>选中文字后可高亮、保存书摘或添加批注。</p>' : ''}</div>`, 'annotations');
    this.drawer.querySelector('[data-reload-annotations]')?.addEventListener('click', () => this.loadAnnotations());
    this.drawer.querySelectorAll('[data-entry]').forEach(button => button.onclick = () => { const entry = this.entries.find(item => item.id === button.dataset.entry); if (entry) { void this.navigateTo(anchorOf(entry).cfiRange); this.closeDrawer(); } });
    this.drawer.querySelectorAll('[data-edit-entry]').forEach(button => button.onclick = () => this.editAnnotation(button.dataset.editEntry));
  }
  showSettings() { this.openDrawer(`<header><h2>阅读设置</h2><button data-close>×</button></header><form class="epub-settings"><p class="epub-settings-mode">阅读模式：纵向连续滚动</p><label>主题<select name="theme"><option value="paper">浅色纸张</option><option value="sepia">柔和护眼</option><option value="night">深色夜间</option></select></label><label>字体<select name="font"><option value="serif">系统衬线</option><option value="sans">系统无衬线</option></select></label><label>字号 <output>${this.settings.fontSize}px</output><input name="fontSize" type="range" min="14" max="30" value="${this.settings.fontSize}"></label><label>行距 <output>${this.settings.lineHeight}</output><input name="lineHeight" type="range" min="1.35" max="2.4" step="0.05" value="${this.settings.lineHeight}"></label><label>页边距 <output>${this.settings.margin}%</output><input name="margin" type="range" min="2" max="16" value="${this.settings.margin}"></label><button type="button" data-fullscreen>切换全屏</button></form>`); const form = this.drawer.querySelector('form'); ['theme','font'].forEach(name => form.elements[name].value = this.settings[name]); form.oninput = event => { const name=event.target.name; if (!name) return; this.settings[name] = ['fontSize','lineHeight','margin'].includes(name) ? Number(event.target.value) : event.target.value; event.target.previousElementSibling && event.target.previousElementSibling.tagName === 'OUTPUT' && (event.target.previousElementSibling.value = name==='fontSize'?`${event.target.value}px`:name==='margin'?`${event.target.value}%`:event.target.value); saveSettings(this.settings); if (name === 'theme') this.applyTheme(); }; form.onchange = event => { if (!['font','fontSize','lineHeight','margin'].includes(event.target.name)) return; const cfi = this.currentCfi; this.applyTheme(); if (cfi) void this.navigateTo(cfi, { remember:false }); }; form.querySelector('[data-fullscreen]').onclick = () => document.fullscreenElement ? document.exitFullscreen() : this.shell.requestFullscreen(); }

  openDrawer(html, kind = '') { this.drawer.innerHTML=html; this.drawer.hidden=false; this.drawer.dataset.kind=kind; this.shell.querySelector('[data-bookmarks]').setAttribute('aria-expanded', String(kind === 'bookmarks')); this.drawer.querySelector('[data-close]')?.addEventListener('click',()=>this.closeDrawer()); }
  closeDrawer() { this.drawer.hidden=true; this.drawer.innerHTML=''; delete this.drawer.dataset.kind; this.shell.querySelector('[data-bookmarks]').setAttribute('aria-expanded', 'false'); }

  onRelocated(location) {
    if (this.destroyed || this.navigating || !location?.start?.cfi) return;
    const previousCfi = this.currentCfi;
    const previousProgress = this.lastProgress;
    this.currentCfi = location.start.cfi;
    this.currentChapter = location.start.href;
    const chapter = chapterForHref(this.toc, this.currentChapter);
    this.shell.querySelector('[data-chapter]').textContent = chapter?.label || this.currentChapter || this.resource.title;
    this.syncToc();
    this.updatePlacesChrome();
    // A paginated CFI remains valid in continuous mode; don't reset saved progress while indexing.
    // locations.generate() exposes a partial index while it is still running.
    let percent = this.locationsReady ? this.book.locations.percentageFromCfi(this.currentCfi) : undefined;
    if (location.atEnd && this.locationsReady) percent = 1;
    const value = Number.isFinite(percent) ? Math.max(0, Math.min(100, Math.round(percent * 1000) / 10)) : (this.lastProgress ?? 0);
    this.lastProgress = value;
    if (!this.progressInteracting) this.paintProgress(value);
    if (previousCfi === this.currentCfi && previousProgress === value) return;
    this.pendingProgress = value;
    this.progressState = this.progressConflict ? 'conflict' : 'pending';
    this.storeProgress();
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushProgress(), 2200);
  }

  storeProgress() {
    if (!this.currentCfi || !this.localState) return;
    this.localState.progress = { cfi:this.currentCfi, href:this.currentChapter, percentage:this.lastProgress ?? 0, dirty:this.owner !== 'anonymous', expectedUpdatedAt:this.progressVersion, revision:crypto.randomUUID(), updatedAt:Date.now() };
    this.persistProgress();
  }

  async flushProgress(keepalive = false) {
    if (!this.sameOwner()) return;
    if (this.owner === 'anonymous') {
      this.pendingProgress = null;
      this.updateSaveStatus();
      return;
    }
    if (this.pendingProgress == null || !this.currentCfi || (this.destroyed && !keepalive) || this.progressConflict || this.navigating) return;
    if (!navigator.onLine || !this.progressAvailable) { this.progressState = 'pending'; this.updateSaveStatus(); return; }
    if (this.progressSaving) {
      // Let the outstanding request finish, then save the latest position with its new version.
      this.saveOnExit = this.saveOnExit || keepalive;
      return;
    }
    const value = this.pendingProgress;
    const cfi = this.currentCfi;
    const href = this.currentChapter;
    const revision = this.localState.progress?.revision;
    this.pendingProgress = null;
    this.progressSaving = true;
    this.updateSaveStatus();
    try {
      const saved = await updateResourceProgress(this.options.slug, this.resource.id, Math.round(value), { cfi, href, percentage:value, fileHash:this.resource.fileHash }, this.progressVersion, { keepalive });
      this.progressVersion = saved.updatedAt;
      this.progressFailures = 0;
      if (this.localState.progress) {
        this.localState.progress.expectedUpdatedAt = saved.updatedAt;
        if (this.localState.progress.revision === revision) this.localState.progress.dirty = false;
      }
      this.progressState = this.pendingProgress == null ? 'saved' : 'pending';
      this.persistProgress();
    } catch (error) {
      if (error.status === 409 || error.message?.includes('另一设备')) {
        this.progressConflict = true;
        this.progressState = 'conflict';
        this.pendingProgress = null;
        if (!this.destroyed) this.options.showToast('另一设备更新了进度，本机位置已保留，可点击“处理冲突”选择');
      } else {
        // Keep the latest position, rather than replacing it with the failed older one.
        this.pendingProgress = this.pendingProgress ?? this.lastProgress ?? value;
        this.progressFailures++;
        this.progressState = 'error';
        if (!keepalive && !this.destroyed && this.progressFailures === 1) this.options.showToast('阅读进度暂未同步，将在后续阅读时重试');
      }
    } finally {
      this.progressSaving = false;
      this.updateSaveStatus();
      if (this.pendingProgress != null && !this.progressConflict) {
        clearTimeout(this.saveTimer);
        if (this.saveOnExit && !this.progressFailures) {
          this.saveOnExit = false;
          void this.flushProgress(true);
        } else if (!this.destroyed && this.progressFailures < 3) {
          this.saveTimer = setTimeout(() => this.flushProgress(), this.progressFailures ? 3000 * this.progressFailures : 300);
        }
      }
    }
  }
  destroy() { if(this.destroyed)return; clearTimeout(this.saveTimer); clearTimeout(this.annotationRetryTimer); clearTimeout(this.indexTimer); if (this.indexIdle != null && 'cancelIdleCallback' in window) cancelIdleCallback(this.indexIdle); void this.flushProgress(true); this.destroyed=true; window.removeEventListener('beforeunload',this.boundBeforeUnload); window.removeEventListener('hashchange',this.boundNavigation); this.shell?.remove(); this.abortController?.abort(); this.rendition?.destroy(); this.book?.destroy(); }
}

export async function createEpubReaderPage(root, options) {
  activeReader?.destroy();
  const reader = new EpubReaderController(root, options);
  activeReader = reader;
  try { await reader.mount(); }
  catch (error) {
    if (reader.destroyed || activeReader !== reader) return;
    reader.destroy();
    root.innerHTML=`<section class="epub-reader-error"><h1>无法打开 EPUB</h1><p>${esc(error.message)}</p><button data-back>返回书籍</button></section>`;
    root.querySelector('[data-back]').onclick=()=>location.hash=`#book?slug=${encodeURIComponent(options.slug)}&tab=original`;
  }
}

export function destroyEpubReader() { activeReader?.destroy(); activeReader=null; }
globalThis.__destroyEpubReader = destroyEpubReader;
