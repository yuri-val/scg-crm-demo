// Single JSON:API adapter (spec 4.4). Rest of the app works with flat domain objects.
export const API_BASE = (import.meta as any).env?.VITE_API_URL || '';

export type Flat = Record<string, any> & { id: string; _type?: string };

export class ApiError extends Error {
  status: number; code: string; errors: any[]; meta: any;
  constructor(status: number, body: any) {
    const first = body?.errors?.[0];
    super(body?.errors?.map((e: any) => e.detail || e.title).join('. ') || `Request failed (${status})`);
    this.status = status; this.code = first?.code || ''; this.errors = body?.errors || []; this.meta = body?.meta;
  }
  /** field -> message, from source.pointer (spec 9.6). Pointer /data/attributes/x or /data/relationships/x */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const e of this.errors) {
      const p: string = e?.source?.pointer || '';
      const m = p.match(/^\/data\/(?:attributes|relationships)\/([^/]+)/);
      const key = m ? m[1] : '_general';
      if (!out[key]) out[key] = e.detail || e.title || 'Invalid';
    }
    return out;
  }
}

// ---------- tokens ----------
const TK = 'scg_crm_tokens_v1';
export interface Tokens { 'access-token': string; client: string; uid: string; expiry: string; 'token-type': string }
export const getTokens = (): Tokens | null => { try { const t = localStorage.getItem(TK); return t ? JSON.parse(t) : null; } catch { return null; } };
export const setTokens = (t: Tokens) => localStorage.setItem(TK, JSON.stringify(t));
export const clearTokens = () => localStorage.removeItem(TK);
export const tokenHeaders = (): Record<string, string> => {
  const t = getTokens(); if (!t) return {};
  return { 'access-token': t['access-token'], client: t.client, uid: t.uid, expiry: t.expiry, 'token-type': t['token-type'] || 'Bearer' };
};

let onUnauthorized: (() => void) | null = null;
export const setOnUnauthorized = (fn: () => void) => { onUnauthorized = fn; };

async function handle(res: Response) {
  const text = await res.text();
  let body: any = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = {}; }
  if (res.status === 401 && !res.url.includes('/auth/')) { onUnauthorized?.(); }
  if (!res.ok) throw new ApiError(res.status, body);
  return body;
}

export async function apiFetch(path: string, opts: { method?: string; body?: any; raw?: boolean } = {}): Promise<any> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/vnd.api+json', Accept: 'application/vnd.api+json', ...tokenHeaders() },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  return handle(res);
}

// ---------- auth ----------
export async function signIn(email: string, password: string) {
  const res = await fetch(`${API_BASE}/auth/sign_in`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, { errors: [{ status: String(res.status), code: 'sign_in_failed', detail: 'Invalid email or password' }] });
  const tokens: Tokens = {
    'access-token': res.headers.get('access-token') || '', client: res.headers.get('client') || '',
    uid: res.headers.get('uid') || res.headers.get('access-token') ? (res.headers.get('uid') || email) : email,
    expiry: res.headers.get('expiry') || '', 'token-type': res.headers.get('token-type') || 'Bearer',
  };
  tokens.uid = res.headers.get('uid') || email;
  setTokens(tokens);
  return body.data;
}
export async function validateToken() {
  const res = await fetch(`${API_BASE}/auth/validate_token`, { headers: { ...tokenHeaders() } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body);
  return body.data;
}
export async function signOut() {
  try { await fetch(`${API_BASE}/auth/sign_out`, { method: 'DELETE', headers: { ...tokenHeaders() } }); } catch { /* tokens cleared anyway */ }
  clearTokens();
}

// ---------- JSON:API flatten ----------
function flattenOne(res: any, included: Map<string, any>): Flat {
  if (!res) return null as any;
  const out: Flat = { ...(res.attributes || {}), id: String(res.id) };
  out._type = res.type;
  if (res.relationships) {
    for (const [name, rel] of Object.entries<any>(res.relationships)) {
      const data = rel?.data;
      if (Array.isArray(data)) {
        const items = data.map((d: any) => included.get(`${d.type}:${d.id}`)).filter(Boolean).map((r: any) => flattenOne(r, included));
        out[name] = items.length ? items : data.map((d: any) => ({ id: String(d.id), _type: d.type }));
        out[`_${name}_ids`] = data.map((d: any) => String(d.id));
      } else if (data) {
        const inc = included.get(`${data.type}:${data.id}`);
        out[name] = inc ? flattenOne(inc, included) : { id: String(data.id), _type: data.type };
        out[`_${name}_id`] = String(data.id);
      } else { out[name] = null; out[`_${name}_id`] = null; }
    }
  }
  return out;
}
export function flattenDoc(doc: any): { rows: Flat[]; row: Flat | null; meta: any; raw: any } {
  const included = new Map<string, any>();
  for (const inc of doc?.included || []) included.set(`${inc.type}:${inc.id}`, inc);
  const data = doc?.data;
  if (Array.isArray(data)) return { rows: data.map((r: any) => flattenOne(r, included)), row: null, meta: doc.meta || {}, raw: doc };
  if (data) return { rows: [], row: flattenOne(data, included), meta: doc.meta || {}, raw: doc };
  return { rows: [], row: null, meta: doc?.meta || {}, raw: doc };
}

export const qs = (params: Record<string, any>) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    u.set(k, Array.isArray(v) ? v.join(',') : String(v));
  }
  const s = u.toString(); return s ? `?${s}` : '';
};
export const listParams = (filters: Record<string, any>, extra: Record<string, any> = {}) => {
  const p: Record<string, any> = { ...extra };
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    p[`filter[${k}]`] = Array.isArray(v) ? v.join(',') : v;
  }
  return p;
};

export const getList = async (path: string, params: Record<string, any> = {}) => {
  const doc = await apiFetch(`${path}${qs(params)}`);
  const f = flattenDoc(doc);
  return { rows: f.rows, meta: f.meta, raw: doc };
};
export const getOne = async (path: string, params: Record<string, any> = {}) => {
  const doc = await apiFetch(`${path}${qs(params)}`);
  return { ...flattenDoc(doc).row, _meta: doc.meta, _raw: doc } as Flat;
};
export const postDoc = async (path: string, type: string, attributes: any = {}, relationships: any = {}) => {
  const rels: any = {};
  for (const [k, v] of Object.entries<any>(relationships)) {
    if (v === undefined || v === null) continue;
    rels[k] = { data: Array.isArray(v) ? v.map((id: any) => ({ type: pluralType(k, id), id: String(id) })) : { type: relType(k), id: String(v) } };
  }
  const doc = await apiFetch(path, { method: 'POST', body: { data: { type, attributes, ...(Object.keys(rels).length ? { relationships: rels } : {}) } } });
  return flattenDoc(doc);
};
export const patchDoc = async (path: string, type: string, id: string, attributes: any = {}, relationships: any = {}) => {
  const rels: any = {};
  for (const [k, v] of Object.entries<any>(relationships)) {
    if (v === undefined) continue;
    rels[k] = { data: v === null ? null : Array.isArray(v) ? v.map((x: any) => ({ type: typeof x === 'object' ? x._type || relType(k) : relType(k), id: String(typeof x === 'object' ? x.id : x) })) : { type: relType(k), id: String(v) } };
  }
  const doc = await apiFetch(path, { method: 'PATCH', body: { data: { type, id: String(id), attributes, ...(Object.keys(rels).length ? { relationships: rels } : {}) } } });
  return flattenDoc(doc);
};
export const deleteDoc = (path: string) => apiFetch(path, { method: 'DELETE' });
export const postRaw = async (path: string, body: any) => apiFetch(path, { method: 'POST', body });
export const patchRaw = async (path: string, body: any) => apiFetch(path, { method: 'PATCH', body });

// relationship type guessing (kept in adapter only)
const REL_TYPES: Record<string, string> = { owner: 'users', assignee: 'users', author: 'users', created_by: 'users', country: 'countries', city: 'cities', company: 'companies', person: 'people', company_types: 'company_types', data_request: 'data_requests', saved_view: 'saved_views' };
const relType = (k: string) => REL_TYPES[k] || k;
const pluralType = (k: string, _v: any) => REL_TYPES[k] || k;

export const relBody = (type: string, id: any) => ({ data: { type, id: String(id) } });
export function docBody(type: string, attributes: any = {}, rels: Record<string, any> = {}, id?: string) {
  const relationships: any = {};
  for (const [k, v] of Object.entries(rels)) {
    if (v === undefined) continue;
    relationships[k] = v === null ? { data: null } : { data: Array.isArray(v) ? v.map((x: any) => typeof x === 'object' ? { type: x._type || relType(k), id: String(x.id) } : { type: relType(k), id: String(x) }) : { type: relType(k), id: String(v) } };
  }
  return { data: { type, ...(id ? { id: String(id) } : {}), attributes, ...(Object.keys(relationships).length ? { relationships } : {}) } };
}
