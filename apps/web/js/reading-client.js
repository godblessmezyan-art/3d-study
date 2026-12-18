import { authHeaders, getStoredUser } from './auth-client.js';
import { withAppBase } from './runtime-paths.js';

const isLocalStaticPreview = ['localhost', '127.0.0.1'].includes(window.location.hostname) && window.location.port === '5175';
const apiBase = globalThis.DIGITAL_STUDY_API_BASE || (isLocalStaticPreview ? `http://${window.location.hostname}:3000/api` : withAppBase('/api'));

async function request(path = '', options = {}) {
  if (!getStoredUser()) {
    window.dispatchEvent(new CustomEvent('study-auth-required'));
    throw new Error('请先登录后使用静阅室');
  }
  const response = await fetch(`${apiBase}/reading/entries${path}`, {
    cache: 'no-store',
    ...options,
    headers: { ...authHeaders(), ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  const payload = await response.json().catch(() => null);
  if (response.status === 401) window.dispatchEvent(new CustomEvent('study-auth-required'));
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join('、') : payload?.message;
    throw new Error(message || `阅读记录请求失败（${response.status}）`);
  }
  return payload;
}

async function assistantRequest(path, options = {}) {
  if (!getStoredUser()) {
    window.dispatchEvent(new CustomEvent('study-auth-required'));
    throw new Error('请先登录后使用静阅室');
  }
  const response = await fetch(`${apiBase}/reading/ai/notebook${path}`, {
    cache: 'no-store', ...options,
    headers: { ...authHeaders(), ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  const payload = await response.json().catch(() => null);
  if (response.status === 401) window.dispatchEvent(new CustomEvent('study-auth-required'));
  if (!response.ok) throw new Error((Array.isArray(payload?.message) ? payload.message.join('、') : payload?.message) || `AI 辅助请求失败（${response.status}）`);
  return payload;
}

export const listReadingEntries = filters => {
  if (typeof filters === 'string') filters = { type: filters };
  const query = new URLSearchParams(Object.entries(filters || {}).filter(([, value]) => value !== undefined && value !== null && value !== ''));
  return request(query.size ? `?${query}` : '');
};
export const createReadingEntry = input => request('', { method: 'POST', body: JSON.stringify(input) });
export const updateReadingEntry = async (id, input) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    return await request(`/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input), signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new Error('保存等待超时，服务器可能仍在处理。请先复制当前修改，刷新页面核对保存结果后再试。');
    throw error;
  } finally { clearTimeout(timeout); }
};
export const deleteReadingEntry = id => request(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const listNoteTemplates = () => assistantRequest('/templates');
export const getReadingOutline = bookSlug => assistantRequest(`/outline?bookSlug=${encodeURIComponent(bookSlug)}`);
export const generateReadingOutline = (bookSlug, regenerate = false) => assistantRequest('/outline', { method: 'POST', body: JSON.stringify({ bookSlug, regenerate }) });
export const generateNoteTemplate = input => assistantRequest('/template', { method: 'POST', body: JSON.stringify(input) });
