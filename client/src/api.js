async function request(method, url, body) {
  const opts = { method, headers: {} };
  if (body instanceof FormData) {
    opts.body = body;
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch('/api' + url, opts);
  } catch {
    throw new Error('Cannot reach the server. Is it running?');
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body) => request('POST', url, body),
  put: (url, body) => request('PUT', url, body),
  patch: (url, body) => request('PATCH', url, body),
  del: (url) => request('DELETE', url)
};

export const fileUrl = (id, download = false) => `/api/files/${id}/raw${download ? '?download=1' : ''}`;

export function fileMeta(f) {
  const ext = (f.original_name || '').split('.').pop().toLowerCase();
  const type = f.mime === 'application/pdf' || ext === 'pdf'
    ? 'PDF'
    : ['xlsx', 'xls', 'csv', 'ods'].includes(ext)
      ? 'Sheet'
      : f.mime?.startsWith('image/')
        ? 'Image'
        : (ext || 'File').toUpperCase();
  return [type, fileSize(f.size), f.year].filter(Boolean).join(' · ');
}

export function fileSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
