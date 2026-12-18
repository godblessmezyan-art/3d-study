import { authHeaders, getStoredUser } from './auth-client.js';
import { withAppBase } from './runtime-paths.js';

const apiBase = globalThis.DIGITAL_STUDY_API_BASE || withAppBase('/api');
const MAX_RESOURCE_UPLOAD_BYTES = 50 * 1024 * 1024;
async function request(path, options = {}) {
  const response = await fetch(`${apiBase}${path}`, { cache: 'no-store', ...options, headers: { ...authHeaders(), ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  const payload = await response.json().catch(() => null);
  if (!response.ok) { const error = new Error((Array.isArray(payload?.message) ? payload.message.join('；') : payload?.message) || `请求失败（${response.status}）`); error.status = response.status; throw error; }
  return payload;
}
export const getBookSpace = slug => request(`${getStoredUser() ? '/my/books' : '/books'}/${encodeURIComponent(slug)}/space`).catch(() => request(`/books/${encodeURIComponent(slug)}/space`));
export const getReaderBookSpace = async slug => {
  if (!getStoredUser()) return { space:await request(`/books/${encodeURIComponent(slug)}/space`), progressAvailable:true };
  try { return { space:await request(`/my/books/${encodeURIComponent(slug)}/space`), progressAvailable:true }; }
  catch { return { space:await request(`/books/${encodeURIComponent(slug)}/space`), progressAvailable:false }; }
};
export const resourceContentUrl = (slug, id) => `${apiBase}/books/${encodeURIComponent(slug)}/resources/${encodeURIComponent(id)}/content`;
export const getPublicBookContent = slug => request(`/books/${encodeURIComponent(slug)}`);
export const getPrivateEpub = async (slug, id) => {
  const response = await fetch(resourceContentUrl(slug, id), { cache:'no-store' });
  if (!response.ok) { const payload = await response.json().catch(() => null); throw new Error(payload?.message || `读取 EPUB 失败（${response.status}）`); }
  return response.arrayBuffer();
};
export const getAdminResourceContent = async (slug, id) => {
  const response = await fetch(`${apiBase}/admin/books/${encodeURIComponent(slug)}/resources/${encodeURIComponent(id)}/content`, { cache:'no-store', headers:authHeaders() });
  if (!response.ok) throw new Error(`读取精读正文失败（${response.status}）`);
  return response.text();
};
export const listAdminResources = slug => request(`/admin/books/${encodeURIComponent(slug)}/resources`);
export const createBookResource = (slug, input) => request(`/admin/books/${encodeURIComponent(slug)}/resources`, { method: 'POST', body: JSON.stringify(input) });
export const updateBookResource = (slug, id, input) => request(`/admin/books/${encodeURIComponent(slug)}/resources/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });
export const deleteBookResource = (slug, id) => request(`/admin/books/${encodeURIComponent(slug)}/resources/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const setDefaultBookResource = (slug, id) => request(`/admin/books/${encodeURIComponent(slug)}/resources/${encodeURIComponent(id)}/default`, { method: 'POST' });
export const uploadBookResource = (slug, file, fields, onProgress) => {
  if (!file || typeof file.size !== 'number') return Promise.reject(new Error('请选择需要上传的 EPUB 文件'));
  if (file.size > MAX_RESOURCE_UPLOAD_BYTES) return Promise.reject(new Error('文件超过 50MB 上传上限，请压缩后重试'));
  if (!onProgress) { const body = new FormData(); body.append('file', file); Object.entries(fields).forEach(([key, value]) => value != null && body.append(key, value)); return request(`/admin/books/${encodeURIComponent(slug)}/resources/upload`, { method: 'POST', body }); }
  return new Promise((resolve, reject) => {
    const body = new FormData(); body.append('file', file); Object.entries(fields).forEach(([key, value]) => value != null && body.append(key, value));
    const xhr = new XMLHttpRequest(); xhr.open('POST', `${apiBase}/admin/books/${encodeURIComponent(slug)}/resources/upload`);
    Object.entries(authHeaders()).forEach(([key, value]) => xhr.setRequestHeader(key, value));
    xhr.upload.onprogress = event => event.lengthComputable && onProgress(Math.round(event.loaded / event.total * 100));
    xhr.onerror = () => reject(new Error('EPUB 上传网络中断'));
    xhr.onload = () => { const payload = (() => { try { return JSON.parse(xhr.responseText); } catch { return null; } })(); if (xhr.status >= 200 && xhr.status < 300) resolve(payload); else reject(new Error((Array.isArray(payload?.message) ? payload.message.join('；') : payload?.message) || (xhr.status === 413 ? '文件超过服务器 50MB 上传上限' : `上传失败（${xhr.status}）`))); };
    xhr.send(body);
  });
};
export const updateResourceProgress = async (slug, id, progress, locator, expectedUpdatedAt, options = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try { return await request(`/my/books/${encodeURIComponent(slug)}/resources/${encodeURIComponent(id)}/progress`, { signal:controller.signal, keepalive:Boolean(options.keepalive), method: 'PATCH', body:JSON.stringify({ progress, locator, ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}) }) }); }
  finally { clearTimeout(timer); }
};
