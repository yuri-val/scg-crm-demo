// @ts-nocheck
// CRM mock server — a fake of the proposed /api/crm/v1 (JSON:API, underscored keys, like Finvisor's
// jsonapi-resources setup) plus devise_token_auth's /auth endpoints. For building and testing the
// CRM UI client without a backend. No dependencies: `node server.mjs`. The contract is described in
// ../crm-ui-spec.md, section «API». Data is fictional and lives in memory: a restart or
// POST /__reset brings it back to the seed.

function randomBytes(n){const a=new Uint8Array(n);crypto.getRandomValues(a);return{toString(enc){if(enc==='base64url'){let s='';a.forEach((b)=>{s+=String.fromCharCode(b);});return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}return Array.from(a).map((b)=>b.toString(16).padStart(2,'0')).join('');}};}
import {
  buildSeed, ENUMS, FREE_MAIL_DOMAINS, ROLE_LOCAL_PARTS, addDays, daysBetween, normEmail, normLinkedin, statusLabel
} from './seed.mjs';

const LATENCY_MS = 0;
const QUIET = true;
const SEED = 20261216;
const TODAY = localDate();
const BASE = '/api/crm/v1';
const JSONAPI = 'application/vnd.api+json';
const AUTH_HEADERS = ['access-token', 'client', 'uid', 'expiry', 'token-type'];

let db;
// Demo persistence: sessions survive page reloads (stored in localStorage).
class SessionStore extends Map {
  constructor() { super(); try { const raw = localStorage.getItem('scg_demo_sessions'); if (raw) for (const [k, v] of JSON.parse(raw)) super.set(k, v); } catch {} }
  persist() { try { localStorage.setItem('scg_demo_sessions', JSON.stringify([...this.entries()])); } catch {} }
  set(k, v) { super.set(k, v); this.persist(); return this; }
  delete(k) { const r = super.delete(k); this.persist(); return r; }
}
const sessions = new SessionStore();
function reset() { db = buildSeed({ today: TODAY, seed: SEED }); }
reset();

function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const nowIso = () => `${TODAY}T${new Date().toISOString().slice(11, 19)}Z`;
const nextId = (t) => (db._counters[t] = (db._counters[t] || 0) + 1);
const addMonth = (date) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString().slice(0, 10); };
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const EMAIL_RE = /^[^\s@;,]+@[^\s@;,]+\.[^\s@;,]+$/;
const values = (list) => list.map((x) => x.value);
const IN_WORK = ['planned_for_contact', 'contact_attempted', 'interested', 'demo_requested', 'negotiations'];
const STAGES = ['planned_for_contact', 'contact_attempted', 'interested', 'demo_requested', 'negotiations', 'client'];
const CLOSE_WITH_REASON = ['postponed', 'not_interested', 'offer_rejected'];
const NEEDS_NEXT_STEP = ['interested', 'negotiations'];
const INDIRECT = ENUMS.person_source.filter((s) => s.indirect).map((s) => s.value);

// ---------- errors ----------
class ApiError extends Error {
  constructor(status, code, title, detail = title, extra = {}) {
    super(detail);
    this.status = status;
    this.errors = [{ status: String(status), code, title, detail, ...extra }];
  }
}
class Invalid {
  constructor() { this.errors = []; }
  add(attr, code, detail, meta) {
    const e = { status: '422', code, title: detail, detail, source: { pointer: attr.startsWith('/') ? attr : `/data/attributes/${attr}` } };
    if (meta) e.meta = meta;
    this.errors.push(e);
    return this;
  }
  check() {
    if (!this.errors.length) return;
    const err = new ApiError(422, this.errors[0].code, this.errors[0].title);
    err.errors = this.errors;
    throw err;
  }
}
const notFound = (type, id) => new ApiError(404, 'not_found', 'Record not found', `${type} ${id} not found`);
const notAllowed = (code, detail) => new ApiError(405, code, 'Method not allowed', detail);
const forbidden = (code, detail) => new ApiError(403, code, 'Forbidden', detail);

// ---------- per-request index ----------
function groupBy(arr, key) {
  const m = new Map();
  for (const x of arr) {
    const k = x[key];
    if (k === null || k === undefined) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}
function buildIndex() {
  const activeSupp = new Map();
  for (const s of db.suppressions) if (!s.lifted_on) activeSupp.set(s.kind + ':' + s.value, s);
  return {
    byId: Object.fromEntries(Object.keys(TABLES).map((t) => [t, new Map(db[TABLES[t]].map((x) => [x.id, x]))])),
    peopleByCompany: groupBy(db.people, 'company_id'),
    emailsByCompany: groupBy(db.emails, 'company_id'),
    emailsByPerson: groupBy(db.emails, 'person_id'),
    interactionsByCompany: groupBy(db.interactions, 'company_id'),
    interactionsByPerson: groupBy(db.interactions, 'person_id'),
    remindersByCompany: groupBy(db.reminders, 'company_id'),
    historiesByCompany: groupBy(db.status_histories, 'company_id'),
    rulesByCountry: new Map(db.country_rules.map((r) => [r.country_id, r])),
    activeSupp,
    computed: new Map()
  };
}
const TABLES = {
  users: 'users', countries: 'countries', cities: 'cities', company_types: 'company_types', companies: 'companies',
  people: 'people', emails: 'emails', interactions: 'interactions', reminders: 'reminders', status_histories: 'status_histories',
  saved_views: 'saved_views', suppressions: 'suppressions', country_rules: 'country_rules', data_requests: 'data_requests', exports: 'exports'
};
const isOpen = (r) => !r.done_at && !r.auto_closed_at;
const domainOf = (address) => (String(address).split('@')[1] || '').trim().toLowerCase();
const suppressedEmail = (ctx, address) => ctx.idx.activeSupp.get('email:' + normEmail(address)) || null;
const suppressedLinkedin = (ctx, url) => (url ? ctx.idx.activeSupp.get('linkedin:' + normLinkedin(url)) || null : null);

function companyInfo(c, ctx) {
  if (ctx.idx.computed.has(c.id)) return ctx.idx.computed.get(c.id);
  const open = (ctx.idx.remindersByCompany.get(c.id) || []).filter(isOpen).sort((a, b) => a.due_on.localeCompare(b.due_on));
  const next = open[0] || null;
  const state = !next ? 'none' : next.due_on < TODAY ? 'overdue' : next.due_on === TODAY ? 'today' : 'planned';
  const ints = ctx.idx.interactionsByCompany.get(c.id) || [];
  let last = null;
  for (const i of ints) if (!last || i.occurred_at > last) last = i.occurred_at;
  const emails = [...(ctx.idx.emailsByCompany.get(c.id) || [])];
  const info = {
    next, state, last,
    people: (ctx.idx.peopleByCompany.get(c.id) || []).length,
    hasEmail: emails.some((e) => e.status === 'valid' && !e.needs_split),
    rule: c.country_id ? ctx.idx.rulesByCountry.get(c.country_id) || null : null
  };
  ctx.idx.computed.set(c.id, info);
  return info;
}
function noticeState(p) {
  if (!INDIRECT.includes(p.source)) return 'not_needed';
  if (p.notice_sent_on) return 'sent';
  return addDays(p.collected_on, 30) < TODAY ? 'overdue' : 'due';
}
const noticeDueOn = (p) => (INDIRECT.includes(p.source) ? addDays(p.collected_on, 30) : null);
function emailFlags(e, ctx) {
  const domain = domainOf(e.address);
  const localPart = String(e.address).split('@')[0].toLowerCase();
  return {
    domain,
    role_address: ROLE_LOCAL_PARTS.includes(localPart),
    free_mail: FREE_MAIL_DOMAINS.includes(domain),
    domain_has_mx: !(db.domains[domain] && db.domains[domain].mx === false),
    suppressed: !!suppressedEmail(ctx, e.address)
  };
}

// ---------- resources ----------
const R = {};
const one = (type, get) => ({ type, get });
const many = (type, get) => ({ type, many: true, get });
const inList = (field) => (rec, vals) => vals.includes(String(rec[field]));
const boolF = (fn) => (rec, vals, ctx) => fn(rec, ctx) === (vals[0] === 'true');
const relId = (doc, name) => {
  const rel = doc.relationships && doc.relationships[name];
  if (!rel || rel.data === undefined) return undefined;
  return rel.data === null ? null : Number(rel.data.id);
};
const relIds = (doc, name) => {
  const rel = doc.relationships && doc.relationships[name];
  if (!rel || !Array.isArray(rel.data)) return undefined;
  return rel.data.map((d) => Number(d.id));
};
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const pickAttrs = (attrs, allowed, inv) => {
  const out = {};
  for (const [k, v] of Object.entries(attrs || {})) {
    if (allowed.includes(k)) out[k] = v;
    else inv.add(k, 'read_only', `${k} cannot be set here`);
  }
  return out;
};
const userIdOrMe = (v, ctx) => (v === 'me' ? String(ctx.user.id) : v);

R.users = {
  table: 'users', readOnly: true, defaultSort: 'name',
  scope: (rows) => rows.filter((u) => u.crm_access),
  attrs: (u) => ({ name: u.name, email: u.email, initials: u.initials, role: u.role, crm_access: u.crm_access }),
  filters: { q: (u, v) => u.name.toLowerCase().includes(v[0].toLowerCase()) },
  sorts: { name: (u) => u.name }
};
R.countries = {
  table: 'countries', readOnly: true, defaultSort: 'name',
  attrs: (c) => ({ name: c.name, iso_code: c.iso_code }),
  rels: { country_rule: one('country_rules', (c, ctx) => (ctx.idx.rulesByCountry.get(c.id) || {}).id || null) },
  filters: { iso_code: (c, v) => v.includes(c.iso_code) },
  sorts: { name: (c) => c.name }
};
R.cities = {
  table: 'cities', readOnly: true, defaultSort: 'name',
  attrs: (c) => ({ name: c.name, locode: c.locode }),
  rels: { country: one('countries', (c) => c.country_id) },
  filters: { country: inList('country_id') },
  sorts: { name: (c) => c.name }
};
R.company_types = {
  table: 'company_types', readOnly: true, defaultSort: 'name',
  attrs: (t) => ({ name: t.name }), sorts: { name: (t) => t.name }
};

const COMPANY_FILTERS = {
  q: (c, v) => (c.name + ' ' + c.short_name).toLowerCase().includes(v[0].toLowerCase()),
  client_status: inList('client_status'),
  country: (c, v) => v.some((x) => (x === 'none' ? !c.country_id : String(c.country_id) === x || (db.countries.find((k) => k.id === c.country_id) || {}).iso_code === x)),
  city: inList('city_id'),
  company_type: (c, v) => c.company_type_ids.some((t) => v.includes(String(t))),
  owner: (c, v, ctx) => v.map((x) => userIdOrMe(x, ctx)).some((x) => (x === 'none' ? !c.owner_id : String(c.owner_id) === x)),
  crm_source: inList('crm_source'),
  include_in_campaigns: (c, v) => c.include_in_campaigns === (v[0] === 'true'),
  next_step_state: (c, v, ctx) => v.includes(companyInfo(c, ctx).state),
  has_email: boolF((c, ctx) => companyInfo(c, ctx).hasEmail),
  not_touched_days: (c, v, ctx) => { const last = companyInfo(c, ctx).last; return !last || daysBetween(last, TODAY) >= Number(v[0]); },
  tag: (c, v) => c.tags.some((t) => v.includes(t)),
  in_work: boolF((c) => IN_WORK.includes(c.client_status))
};
const STATE_ORDER = { overdue: 0, today: 1, none: 2, planned: 3 };
R.companies = {
  table: 'companies', defaultSort: 'name',
  attrs: (c, ctx) => {
    const i = companyInfo(c, ctx);
    return {
      name: c.name, short_name: c.short_name, address: c.address, site: c.site, phones: c.phones,
      client_status: c.client_status, crm_source: c.crm_source, include_in_campaigns: c.include_in_campaigns,
      crm_note: c.crm_note, tags: c.tags,
      next_step_state: i.state, next_step_on: i.next ? i.next.due_on : null, next_step_text: i.next ? i.next.text : null,
      last_touch_at: i.last, people_count: i.people, has_email: i.hasEmail,
      campaign_regime: c.country_id ? (i.rule ? i.rule.regime : 'not_researched') : 'country_not_set',
      created_at: c.created_at, updated_at: c.updated_at
    };
  },
  rels: {
    owner: one('users', (c) => c.owner_id),
    country: one('countries', (c) => c.country_id),
    city: one('cities', (c) => c.city_id),
    company_types: many('company_types', (c) => c.company_type_ids),
    people: many('people', (c, ctx) => (ctx.idx.peopleByCompany.get(c.id) || []).map((p) => p.id)),
    emails: many('emails', (c, ctx) => (ctx.idx.emailsByCompany.get(c.id) || []).map((e) => e.id)),
    interactions: many('interactions', (c, ctx) => (ctx.idx.interactionsByCompany.get(c.id) || []).map((i) => i.id)),
    reminders: many('reminders', (c, ctx) => (ctx.idx.remindersByCompany.get(c.id) || []).map((r) => r.id)),
    status_histories: many('status_histories', (c, ctx) => (ctx.idx.historiesByCompany.get(c.id) || []).map((h) => h.id))
  },
  filters: COMPANY_FILTERS,
  sorts: {
    name: (c) => c.name.toLowerCase(), created_at: (c) => c.created_at, updated_at: (c) => c.updated_at,
    last_touch_at: (c, ctx) => companyInfo(c, ctx).last || '', client_status: (c) => c.client_status,
    country: (c) => (db.countries.find((k) => k.id === c.country_id) || { name: '~' }).name,
    people_count: (c, ctx) => companyInfo(c, ctx).people,
    next_step_on: (c, ctx) => (companyInfo(c, ctx).next ? companyInfo(c, ctx).next.due_on : '9999-12-31'),
    next_step: (c, ctx) => { const i = companyInfo(c, ctx); return `${STATE_ORDER[i.state]}|${i.next ? i.next.due_on : '9999-12-31'}`; }
  },
  create(doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['name', 'short_name', 'address', 'site', 'phones', 'crm_source', 'include_in_campaigns', 'crm_note', 'tags'], inv);
    if (!a.name || !String(a.name).trim()) inv.add('name', 'blank', 'Name is required');
    if (a.crm_source !== undefined && !values(ENUMS.crm_source).includes(a.crm_source)) inv.add('crm_source', 'inclusion', 'Unknown source');
    if (db.companies.some((c) => c.name.toLowerCase() === String(a.name || '').trim().toLowerCase())) inv.add('name', 'taken', 'A company with this name already exists', { company_id: String(db.companies.find((c) => c.name.toLowerCase() === String(a.name).trim().toLowerCase()).id) });
    const rels = companyRels(doc, ctx, inv);
    inv.check();
    const c = {
      id: nextId('companies'), name: a.name.trim(), short_name: (a.short_name || a.name).trim(), address: a.address || '', site: a.site || '',
      phones: Array.isArray(a.phones) ? a.phones.map(String) : [], country_id: rels.country ?? null, city_id: rels.city ?? null,
      company_type_ids: rels.company_types || [], owner_id: rels.owner === undefined ? ctx.user.id : rels.owner, client_status: 'planned_for_contact',
      crm_source: a.crm_source || 'our_base', include_in_campaigns: a.include_in_campaigns !== false, crm_note: a.crm_note || '', tags: Array.isArray(a.tags) ? a.tags : [],
      created_at: nowIso(), updated_at: nowIso()
    };
    db.companies.push(c);
    db.status_histories.push({ id: nextId('status_histories'), company_id: c.id, previous_status: null, current_status: 'planned_for_contact', date: nowIso(), author_id: ctx.user.id, _reason: null });
    return c;
  },
  update(c, doc, ctx) {
    const inv = new Invalid();
    if (doc.attributes && has(doc.attributes, 'client_status')) inv.add('client_status', 'use_status_changes', 'Change the status with POST /status_changes: some statuses need a reason or a next step');
    const attrs = { ...(doc.attributes || {}) };
    delete attrs.client_status;
    const a = pickAttrs(attrs, ['name', 'short_name', 'address', 'site', 'phones', 'crm_source', 'include_in_campaigns', 'crm_note', 'tags'], inv);
    if (has(a, 'name') && !String(a.name || '').trim()) inv.add('name', 'blank', 'Name is required');
    if (has(a, 'crm_source') && !values(ENUMS.crm_source).includes(a.crm_source)) inv.add('crm_source', 'inclusion', 'Unknown source');
    if (has(a, 'phones') && !Array.isArray(a.phones)) inv.add('phones', 'invalid', 'phones must be an array of strings');
    const rels = companyRels(doc, ctx, inv, c);
    inv.check();
    Object.assign(c, a);
    for (const [k, field] of [['owner', 'owner_id'], ['country', 'country_id'], ['city', 'city_id'], ['company_types', 'company_type_ids']]) if (rels[k] !== undefined) c[field] = rels[k];
    c.updated_at = nowIso();
    return c;
  },
  destroy() { throw notAllowed('finvisor_owned', 'Companies belong to Finvisor and are not deleted from the CRM'); }
};
function companyRels(doc, ctx, inv, current = {}) {
  const out = { owner: relId(doc, 'owner'), country: relId(doc, 'country'), city: relId(doc, 'city'), company_types: relIds(doc, 'company_types') };
  if (out.owner && !ctx.idx.byId.users.get(out.owner)) inv.add('/data/relationships/owner', 'not_found', 'Unknown user');
  if (out.country && !ctx.idx.byId.countries.get(out.country)) inv.add('/data/relationships/country', 'not_found', 'Unknown country');
  if (out.city) {
    const city = ctx.idx.byId.cities.get(out.city);
    const country = out.country !== undefined ? out.country : current.country_id;
    if (!city) inv.add('/data/relationships/city', 'not_found', 'Unknown city');
    else if (country && city.country_id !== country) inv.add('/data/relationships/city', 'mismatch', 'The city is in another country');
  }
  if (out.company_types && out.company_types.some((t) => !ctx.idx.byId.company_types.get(t))) inv.add('/data/relationships/company_types', 'not_found', 'Unknown company type');
  return out;
}

// people
function personEmails(p, ctx) { return ctx.idx.emailsByPerson.get(p.id) || []; }
function primaryEmail(list) { return list.find((e) => e.primary) || list[0] || null; }
R.people = {
  table: 'people', defaultSort: 'full_name',
  attrs: (p, ctx) => {
    const emails = personEmails(p, ctx);
    const prim = primaryEmail(emails);
    return {
      full_name: p.full_name, position: p.position, phone: p.phone, linkedin_url: p.linkedin_url, comment: p.comment,
      include_in_campaigns: p.include_in_campaigns, contact_status: p.contact_status, source: p.source, collected_on: p.collected_on,
      legal_basis: p.legal_basis, consent_on: p.consent_on, consent_proof: p.consent_proof,
      notice_due_on: noticeDueOn(p), notice_sent_on: p.notice_sent_on, notice_state: noticeState(p),
      last_inbound_at: p.last_inbound_at, last_outbound_at: p.last_outbound_at, role_in_decision: p.role_in_decision,
      no_email: p.no_email, no_phone: p.no_phone, no_linkedin: p.no_linkedin,
      primary_email: prim ? prim.address : null,
      suppressed: emails.some((e) => suppressedEmail(ctx, e.address)) || !!suppressedLinkedin(ctx, p.linkedin_url),
      created_at: p.created_at
    };
  },
  rels: {
    company: one('companies', (p) => p.company_id),
    emails: many('emails', (p, ctx) => personEmails(p, ctx).map((e) => e.id)),
    interactions: many('interactions', (p, ctx) => (ctx.idx.interactionsByPerson.get(p.id) || []).map((i) => i.id)),
    created_by: one('users', (p) => p.created_by_id),
    exports: many('exports', (p) => db.exports.filter((x) => x.recipient_person_ids.includes(p.id)).map((x) => x.id))
  },
  filters: {
    company: inList('company_id'), contact_status: inList('contact_status'), source: inList('source'),
    q: (p, v) => p.full_name.toLowerCase().includes(v[0].toLowerCase()),
    notice_state: (p, v) => v.includes(noticeState(p)),
    has_email: boolF((p, ctx) => personEmails(p, ctx).some((e) => e.status === 'valid')),
    include_in_campaigns: (p, v) => p.include_in_campaigns === (v[0] === 'true')
  },
  sorts: { full_name: (p) => p.full_name.toLowerCase(), created_at: (p) => p.created_at, collected_on: (p) => p.collected_on, notice_due_on: (p) => noticeDueOn(p) || '9999-12-31' },
  create(doc, ctx) {
    const inv = new Invalid();
    const attrs = { ...(doc.attributes || {}) };
    const newEmails = attrs.new_emails; delete attrs.new_emails;
    const notDup = attrs.not_duplicate_of_ids; delete attrs.not_duplicate_of_ids;
    const a = pickAttrs(attrs, PERSON_WRITABLE, inv);
    const companyId = relId(doc, 'company');
    const company = companyId ? ctx.idx.byId.companies.get(companyId) : null;
    if (!company) inv.add('/data/relationships/company', 'blank', 'A person belongs to a company');
    validatePerson(a, inv, ctx, null, true);
    const emails = Array.isArray(newEmails) ? newEmails : newEmails === undefined ? [] : null;
    if (emails === null) inv.add('new_emails', 'invalid', 'new_emails must be an array');
    (emails || []).forEach((e, n) => validateNewEmail(e, inv, ctx, `/data/attributes/new_emails/${n}`, emails));
    if ((emails || []).filter((e) => e.primary).length > 1) inv.add('new_emails', 'one_primary', 'Only one address can be primary');
    if (notDup !== undefined && (!Array.isArray(notDup) || notDup.some((id) => !ctx.idx.byId.people.get(Number(id))))) inv.add('not_duplicate_of_ids', 'not_found', 'Unknown person in not_duplicate_of_ids');
    inv.check();
    const p = {
      id: nextId('people'), company_id: company.id, full_name: a.full_name.trim(), position: a.position || '', phone: a.phone || '',
      linkedin_url: a.linkedin_url || '', comment: a.comment || '', include_in_campaigns: a.include_in_campaigns !== false,
      contact_status: a.contact_status || 'ok', source: a.source, collected_on: a.collected_on, legal_basis: a.legal_basis,
      consent_on: a.consent_on || null, consent_proof: a.consent_proof || '', notice_sent_on: null,
      last_inbound_at: null, last_outbound_at: null, role_in_decision: a.role_in_decision || null,
      no_email: !!a.no_email, no_phone: !!a.no_phone, no_linkedin: !!a.no_linkedin, created_at: nowIso(), created_by_id: ctx.user.id
    };
    db.people.push(p);
    const list = emails || [];
    const hasPrimary = list.some((e) => e.primary);
    list.forEach((e, n) => db.emails.push(makeEmail({ company_id: company.id, person_id: p.id, address: e.address, kind: e.kind || 'named', primary: hasPrimary ? !!e.primary : n === 0 })));
    for (const id of notDup || []) db.not_duplicates.push({ id: nextId('not_duplicates'), a: Number(id), b: p.id, created_by_id: ctx.user.id, created_at: nowIso() });
    return p;
  },
  update(p, doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, [...PERSON_WRITABLE, 'notice_sent_on'], inv);
    if (relId(doc, 'company') !== undefined && relId(doc, 'company') !== p.company_id) inv.add('/data/relationships/company', 'immutable', 'A person cannot move to another company; add them there as a new person');
    validatePerson({ ...p, ...a }, inv, ctx, p, false, a);
    inv.check();
    Object.assign(p, a);
    return p;
  },
  destroy(p) {
    db.emails = db.emails.filter((e) => e.person_id !== p.id);
    for (const i of db.interactions) if (i.person_id === p.id) i.person_id = null;
    for (const r of db.reminders) if (r.person_id === p.id) r.person_id = null;
    db.people = db.people.filter((x) => x.id !== p.id);
  }
};
const PERSON_WRITABLE = ['full_name', 'position', 'phone', 'linkedin_url', 'comment', 'include_in_campaigns', 'contact_status', 'source', 'collected_on', 'legal_basis', 'consent_on', 'consent_proof', 'role_in_decision', 'no_email', 'no_phone', 'no_linkedin'];
function validatePerson(a, inv, ctx, current, creating, changed = a) {
  if (creating || has(changed, 'full_name')) if (!a.full_name || !String(a.full_name).trim()) inv.add('full_name', 'blank', 'Name is required');
  if (creating || has(changed, 'source')) if (!values(ENUMS.person_source).includes(a.source)) inv.add('source', 'inclusion', 'Where the contact came from is required');
  if (creating || has(changed, 'collected_on')) {
    if (!isDate(a.collected_on)) inv.add('collected_on', 'blank', 'Collected on is required (YYYY-MM-DD)');
    else if (a.collected_on > TODAY) inv.add('collected_on', 'in_future', 'Collected on cannot be in the future');
  }
  if (creating || has(changed, 'legal_basis') || has(changed, 'consent_on') || has(changed, 'consent_proof')) {
    if (!values(ENUMS.legal_basis).includes(a.legal_basis)) inv.add('legal_basis', 'inclusion', 'Pick the legal basis');
    if (a.legal_basis === 'consent') {
      if (!isDate(a.consent_on)) inv.add('consent_on', 'blank', 'Consent needs its date');
      if (!a.consent_proof || !String(a.consent_proof).trim()) inv.add('consent_proof', 'blank', 'Consent needs a proof: where and how it was given');
    }
  }
  if (has(changed, 'contact_status')) {
    if (!values(ENUMS.contact_status).includes(a.contact_status)) inv.add('contact_status', 'inclusion', 'Unknown contact status');
    if (a.contact_status === 'do_not_write' && !String(a.comment || '').trim()) inv.add('comment', 'blank', '“Do not write” needs a reason in the comment');
  }
  if (has(changed, 'role_in_decision') && a.role_in_decision !== null && !values(ENUMS.role_in_decision).includes(a.role_in_decision)) inv.add('role_in_decision', 'inclusion', 'Unknown role');
  if (has(changed, 'linkedin_url') && a.linkedin_url) {
    if (!/^https?:\/\/[^\s]+\/in\/[^\s]+/i.test(a.linkedin_url)) inv.add('linkedin_url', 'invalid', 'Expected a profile link like https://www.linkedin.com/in/…');
    const n = normLinkedin(a.linkedin_url);
    const twin = db.people.find((x) => x.linkedin_url && normLinkedin(x.linkedin_url) === n && (!current || x.id !== current.id));
    if (twin) inv.add('linkedin_url', 'duplicate_linkedin', `${twin.full_name} already has this LinkedIn profile`, { person_id: String(twin.id), person_name: twin.full_name, company_id: String(twin.company_id) });
  }
}
function validateNewEmail(e, inv, ctx, pointer, batch) {
  if (!e || typeof e !== 'object') { inv.add(pointer, 'invalid', 'Each address is an object { address, kind, primary }'); return; }
  if (!EMAIL_RE.test(String(e.address || '').trim())) { inv.add(pointer + '/address', 'invalid', 'Not an email address (one address per row)'); return; }
  if (e.kind !== undefined && !values(ENUMS.email_kind).includes(e.kind)) inv.add(pointer + '/kind', 'inclusion', 'kind is named or general');
  const n = normEmail(e.address);
  const twin = db.emails.find((x) => normEmail(x.address) === n);
  if (twin) {
    const owner = twin.person_id ? db.people.find((p) => p.id === twin.person_id) : null;
    const company = db.companies.find((c) => c.id === twin.company_id);
    inv.add(pointer + '/address', 'duplicate_email', owner ? `${owner.full_name} at ${company.name} already has this address` : `${company.name} already has this address`,
      { email_id: String(twin.id), person_id: owner ? String(owner.id) : null, person_name: owner ? owner.full_name : null, company_id: String(company.id), company_name: company.name });
  }
  if (batch.filter((x) => x && normEmail(x.address) === n).length > 1) inv.add(pointer + '/address', 'duplicate_in_request', 'The same address twice');
}
function makeEmail({ company_id, person_id, address, kind, primary }) {
  const e = { id: nextId('emails'), company_id, person_id: person_id || null, address: String(address).trim(), kind, primary: !!primary, status: 'valid', verification_result: null, verified_on: null, needs_split: false, created_at: nowIso() };
  if (primary) for (const x of db.emails) if (x.company_id === company_id && x.person_id === e.person_id) x.primary = false;
  return e;
}

R.emails = {
  table: 'emails', defaultSort: 'address',
  attrs: (e, ctx) => ({
    address: e.address, normalized: normEmail(e.address), kind: e.kind, primary: e.primary, status: e.status,
    verification_result: e.verification_result, verified_on: e.verified_on, needs_split: e.needs_split, ...emailFlags(e, ctx), created_at: e.created_at
  }),
  rels: { company: one('companies', (e) => e.company_id), person: one('people', (e) => e.person_id) },
  filters: {
    company: inList('company_id'), person: (e, v) => v.some((x) => (x === 'none' ? !e.person_id : String(e.person_id) === x)),
    kind: inList('kind'), status: inList('status'), needs_split: (e, v) => e.needs_split === (v[0] === 'true'),
    suppressed: boolF((e, ctx) => !!suppressedEmail(ctx, e.address))
  },
  sorts: { address: (e) => normEmail(e.address), created_at: (e) => e.created_at },
  create(doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['address', 'kind', 'primary'], inv);
    const company = ctx.idx.byId.companies.get(relId(doc, 'company'));
    const personId = relId(doc, 'person');
    const person = personId ? ctx.idx.byId.people.get(personId) : null;
    if (!company) inv.add('/data/relationships/company', 'blank', 'An address belongs to a company');
    if (personId && !person) inv.add('/data/relationships/person', 'not_found', 'Unknown person');
    if (company && person && person.company_id !== company.id) inv.add('/data/relationships/person', 'mismatch', 'The person works at another company');
    validateNewEmail(a, inv, ctx, '/data/attributes', [a]);
    inv.check();
    const siblings = db.emails.filter((x) => x.company_id === company.id && x.person_id === (person ? person.id : null));
    const e = makeEmail({ company_id: company.id, person_id: person ? person.id : null, address: a.address, kind: a.kind || (person ? 'named' : 'general'), primary: a.primary === true || !siblings.length });
    db.emails.push(e);
    return e;
  },
  update(e, doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['address', 'kind', 'primary', 'status'], inv);
    if (has(a, 'kind') && !values(ENUMS.email_kind).includes(a.kind)) inv.add('kind', 'inclusion', 'kind is named or general');
    if (has(a, 'status') && !values(ENUMS.email_status).includes(a.status)) inv.add('status', 'inclusion', 'Unknown status');
    if (has(a, 'address') && normEmail(a.address) !== normEmail(e.address)) {
      if (!EMAIL_RE.test(String(a.address).trim())) inv.add('address', 'invalid', 'Not an email address');
      const twin = db.emails.find((x) => x.id !== e.id && normEmail(x.address) === normEmail(a.address));
      if (twin) inv.add('address', 'duplicate_email', 'This address is already in the CRM', { email_id: String(twin.id), person_id: twin.person_id ? String(twin.person_id) : null, company_id: String(twin.company_id) });
    }
    if (has(a, 'primary') && a.primary === false && e.primary) inv.add('primary', 'need_primary', 'Make another address primary instead');
    inv.check();
    if (has(a, 'address') && normEmail(a.address) !== normEmail(e.address)) { e.address = a.address.trim(); e.verified_on = null; e.verification_result = null; e.needs_split = false; e.status = 'valid'; }
    if (has(a, 'kind')) e.kind = a.kind;
    if (has(a, 'status')) e.status = a.status;
    if (a.primary === true) { for (const x of db.emails) if (x.company_id === e.company_id && x.person_id === e.person_id) x.primary = false; e.primary = true; }
    return e;
  },
  destroy(e) {
    db.emails = db.emails.filter((x) => x.id !== e.id);
    const rest = db.emails.filter((x) => x.company_id === e.company_id && x.person_id === e.person_id);
    if (e.primary && rest.length) rest[0].primary = true;
  }
};

const USER_KINDS = ['comment', 'call', 'email', 'linkedin', 'meeting'];
R.interactions = {
  table: 'interactions', defaultSort: '-occurred_at',
  attrs: (i) => ({
    kind: i.kind, text: i.text, outcome: i.outcome, direction: i.direction, status_from: i.status_from, status_to: i.status_to,
    reason: i.reason, occurred_at: i.occurred_at
  }),
  rels: {
    company: one('companies', (i) => i.company_id), person: one('people', (i) => i.person_id),
    author: one('users', (i) => i.author_id), export: one('exports', (i) => i.export_id)
  },
  filters: {
    company: inList('company_id'), person: inList('person_id'), kind: inList('kind'),
    author: (i, v, ctx) => v.map((x) => userIdOrMe(x, ctx)).includes(String(i.author_id)),
    from: (i, v) => i.occurred_at.slice(0, 10) >= v[0], to: (i, v) => i.occurred_at.slice(0, 10) <= v[0],
    q: (i, v) => i.text.toLowerCase().includes(v[0].toLowerCase())
  },
  sorts: { occurred_at: (i) => i.occurred_at },
  create(doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['kind', 'text', 'outcome', 'direction'], inv);
    const company = ctx.idx.byId.companies.get(relId(doc, 'company'));
    const personId = relId(doc, 'person');
    const person = personId ? ctx.idx.byId.people.get(personId) : null;
    if (!company) inv.add('/data/relationships/company', 'blank', 'An entry belongs to a company');
    if (personId && !person) inv.add('/data/relationships/person', 'not_found', 'Unknown person');
    if (company && person && person.company_id !== company.id) inv.add('/data/relationships/person', 'mismatch', 'The person works at another company');
    if (!USER_KINDS.includes(a.kind)) inv.add('kind', 'inclusion', `kind is one of ${USER_KINDS.join(', ')}; status changes and exports are written by the CRM itself`);
    if (a.kind === 'comment' && !String(a.text || '').trim()) inv.add('text', 'blank', 'A comment needs text');
    if (a.kind === 'call' && !values(ENUMS.call_outcome).includes(a.outcome)) inv.add('outcome', 'blank', 'A call is saved only with its outcome');
    if (a.kind === 'meeting' && !values(ENUMS.meeting_outcome).includes(a.outcome)) inv.add('outcome', 'blank', 'A meeting is saved only with its outcome');
    if (!['call', 'meeting'].includes(a.kind) && a.outcome) inv.add('outcome', 'not_applicable', 'Only calls and meetings have an outcome');
    if (a.direction !== undefined && a.direction !== null && !['in', 'out'].includes(a.direction)) inv.add('direction', 'inclusion', 'direction is in or out');
    inv.check();
    const direction = ['email', 'call', 'linkedin'].includes(a.kind) ? a.direction || 'out' : null;
    const i = {
      id: nextId('interactions'), company_id: company.id, person_id: person ? person.id : null, kind: a.kind, text: String(a.text || '').trim(),
      outcome: a.outcome || null, direction, status_from: null, status_to: null, reason: null, export_id: null, occurred_at: nowIso(), author_id: ctx.user.id
    };
    db.interactions.push(i);
    if (person && direction) {
      if (direction === 'in') person.last_inbound_at = i.occurred_at;
      else { person.last_outbound_at = i.occurred_at; if (!person.notice_sent_on && INDIRECT.includes(person.source)) person.notice_sent_on = TODAY; }
    }
    company.updated_at = nowIso();
    return i;
  },
  update() { throw notAllowed('log_is_append_only', 'Log entries are not edited; add a new comment instead'); },
  destroy() { throw notAllowed('log_is_append_only', 'Log entries are not deleted'); }
};

const dueState = (r) => (r.due_on < TODAY ? 'overdue' : r.due_on === TODAY ? 'today' : r.due_on === addDays(TODAY, 1) ? 'tomorrow' : 'later');
R.reminders = {
  table: 'reminders', defaultSort: 'due_on',
  attrs: (r) => ({
    kind: r.kind, due_on: r.due_on, text: r.text, done_at: r.done_at, auto_closed_at: r.auto_closed_at, close_reason: r.close_reason,
    state: r.done_at ? 'done' : r.auto_closed_at ? 'auto_closed' : 'open', due_state: isOpen(r) ? dueState(r) : null, created_at: r.created_at
  }),
  rels: {
    company: one('companies', (r) => r.company_id), person: one('people', (r) => r.person_id),
    assignee: one('users', (r) => r.assignee_id), created_by: one('users', (r) => r.created_by_id)
  },
  filters: {
    company: inList('company_id'), kind: inList('kind'),
    assignee: (r, v, ctx) => v.map((x) => userIdOrMe(x, ctx)).includes(String(r.assignee_id)),
    state: (r, v) => v.includes(r.done_at ? 'done' : r.auto_closed_at ? 'auto_closed' : 'open'),
    due: (r, v) => isOpen(r) && v.includes(dueState(r))
  },
  sorts: { due_on: (r) => r.due_on, created_at: (r) => r.created_at },
  create(doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['due_on', 'text'], inv);
    const company = ctx.idx.byId.companies.get(relId(doc, 'company'));
    const personId = relId(doc, 'person');
    const person = personId ? ctx.idx.byId.people.get(personId) : null;
    const assigneeId = relId(doc, 'assignee');
    if (!company) inv.add('/data/relationships/company', 'blank', 'A next step belongs to a company');
    if (personId && (!person || (company && person.company_id !== company.id))) inv.add('/data/relationships/person', 'mismatch', 'Unknown person or another company');
    if (assigneeId && !ctx.idx.byId.users.get(assigneeId)) inv.add('/data/relationships/assignee', 'not_found', 'Unknown user');
    if (!isDate(a.due_on)) inv.add('due_on', 'blank', 'When is required (YYYY-MM-DD)');
    else if (a.due_on < TODAY) inv.add('due_on', 'in_past', 'A next step cannot be in the past');
    if (!String(a.text || '').trim()) inv.add('text', 'blank', 'What to do is required');
    inv.check();
    const r = {
      id: nextId('reminders'), company_id: company.id, person_id: person ? person.id : null, kind: 'next_step', due_on: a.due_on, text: a.text.trim(),
      assignee_id: assigneeId || ctx.user.id, created_by_id: ctx.user.id, done_at: null, auto_closed_at: null, close_reason: null,
      status_at_creation: company.client_status, created_at: nowIso()
    };
    db.reminders.push(r);
    return r;
  },
  update(r, doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['due_on', 'text', 'done'], inv);
    if (!isOpen(r)) inv.add('/data', 'closed', 'This step is already closed');
    if (has(a, 'done') && a.done !== true) inv.add('done', 'invalid', 'Only done: true is accepted; a closed step is not reopened');
    if (has(a, 'due_on') && (!isDate(a.due_on) || a.due_on < TODAY)) inv.add('due_on', 'invalid', 'A date from today on');
    if (has(a, 'text') && !String(a.text || '').trim()) inv.add('text', 'blank', 'What to do is required');
    const assigneeId = relId(doc, 'assignee');
    if (assigneeId && !ctx.idx.byId.users.get(assigneeId)) inv.add('/data/relationships/assignee', 'not_found', 'Unknown user');
    inv.check();
    if (has(a, 'due_on')) r.due_on = a.due_on;
    if (has(a, 'text')) r.text = a.text.trim();
    if (assigneeId) r.assignee_id = assigneeId;
    if (a.done === true) { r.done_at = nowIso(); r.close_reason = 'done'; ctx.meta = { ask_next_step: true }; }
    return r;
  },
  destroy(r) {
    if (!isOpen(r)) throw notAllowed('closed', 'Closed steps stay in the history');
    db.reminders = db.reminders.filter((x) => x.id !== r.id);
  }
};

R.status_histories = {
  table: 'status_histories', readOnly: true, defaultSort: 'date',
  attrs: (h) => ({ previous_status: h.previous_status, current_status: h.current_status, date: h.date }),
  rels: { company: one('companies', (h) => h.company_id), author: one('users', (h) => h.author_id) },
  filters: { company: inList('company_id'), current_status: inList('current_status') },
  sorts: { date: (h) => h.date }
};

const VIEW_KEYS = Object.keys(COMPANY_FILTERS);
R.saved_views = {
  table: 'saved_views', defaultSort: 'name',
  scope: (rows, ctx) => rows.filter((v) => v.shared || v.author_id === ctx.user.id),
  attrs: (v) => ({ name: v.name, filters: v.filters, shared: v.shared, created_at: v.created_at }),
  rels: { author: one('users', (v) => v.author_id) },
  filters: { author: (v, vals, ctx) => vals.map((x) => userIdOrMe(x, ctx)).includes(String(v.author_id)) },
  sorts: { name: (v) => v.name.toLowerCase(), created_at: (v) => v.created_at },
  create(doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['name', 'filters', 'shared'], inv);
    validateView(a, inv, true);
    inv.check();
    const v = { id: nextId('saved_views'), name: a.name.trim(), filters: normalizeViewFilters(a.filters), shared: a.shared !== false, author_id: ctx.user.id, created_at: nowIso() };
    db.saved_views.push(v);
    return v;
  },
  update(v, doc, ctx) {
    if (v.author_id !== ctx.user.id && ctx.user.role !== 'admin') throw forbidden('not_author', 'Only the author changes a saved view');
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['name', 'filters', 'shared'], inv);
    validateView(a, inv, false);
    inv.check();
    if (has(a, 'name')) v.name = a.name.trim();
    if (has(a, 'filters')) v.filters = normalizeViewFilters(a.filters);
    if (has(a, 'shared')) v.shared = !!a.shared;
    return v;
  },
  destroy(v, ctx) {
    if (v.author_id !== ctx.user.id && ctx.user.role !== 'admin') throw forbidden('not_author', 'Only the author deletes a saved view');
    db.saved_views = db.saved_views.filter((x) => x.id !== v.id);
  }
};
function validateView(a, inv, creating) {
  if ((creating || has(a, 'name')) && !String(a.name || '').trim()) inv.add('name', 'blank', 'A view needs a name');
  if (creating || has(a, 'filters')) {
    if (!a.filters || typeof a.filters !== 'object' || Array.isArray(a.filters)) inv.add('filters', 'invalid', 'filters is an object of company filters');
    else for (const k of Object.keys(a.filters)) if (!VIEW_KEYS.includes(k)) inv.add('filters', 'unknown_filter', `Unknown filter ${k}; allowed: ${VIEW_KEYS.join(', ')}`);
  }
}
const normalizeViewFilters = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) ? v.map(String) : String(v)]));

R.country_rules = {
  table: 'country_rules', defaultSort: 'country',
  attrs: (r, ctx) => {
    const companies = db.companies.filter((c) => c.country_id === r.country_id);
    return {
      regime: r.regime, general_ok: r.general_ok, named_ok: r.named_ok, extra_check: r.extra_check, note: r.note, reviewed_on: r.reviewed_on,
      companies_count: companies.length, companies_with_email_count: companies.filter((c) => companyInfo(c, ctx).hasEmail).length
    };
  },
  rels: { country: one('countries', (r) => r.country_id) },
  filters: { regime: inList('regime') },
  sorts: { country: (r) => (db.countries.find((c) => c.id === r.country_id) || {}).name || '' },
  collectionMeta: () => ({ version: db.meta.country_rules_version, reviewed_on: db.meta.country_rules_reviewed_on }),
  update(r, doc, ctx) {
    if (ctx.user.role !== 'admin') throw forbidden('admin_only', 'Only an admin changes country rules');
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['regime', 'general_ok', 'named_ok', 'extra_check', 'note'], inv);
    if (has(a, 'regime') && !values(ENUMS.country_regime).includes(a.regime)) inv.add('regime', 'inclusion', 'Unknown regime');
    for (const k of ['general_ok', 'named_ok']) if (has(a, k) && !values(ENUMS.address_permission).includes(a[k])) inv.add(k, 'inclusion', 'Unknown value');
    inv.check();
    Object.assign(r, a, { reviewed_on: TODAY });
    db.meta.country_rules_version += 1;
    db.meta.country_rules_reviewed_on = TODAY;
    ctx.meta = { version: db.meta.country_rules_version };
    return r;
  }
};

R.suppressions = {
  table: 'suppressions', defaultSort: '-created_on',
  attrs: (s) => ({ value: s.value, kind: s.kind, reason: s.reason, note: s.note, created_on: s.created_on, lifted_on: s.lifted_on, lift_note: s.lift_note, active: !s.lifted_on }),
  rels: { created_by: one('users', (s) => s.created_by_id), data_request: one('data_requests', (s) => s.data_request_id) },
  filters: { kind: inList('kind'), reason: inList('reason'), active: (s, v) => !s.lifted_on === (v[0] === 'true'), q: (s, v) => s.value.includes(v[0].toLowerCase()) },
  sorts: { created_on: (s) => s.created_on + String(s.id).padStart(6, '0') },
  create(doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['value', 'kind', 'reason', 'note'], inv);
    const kind = a.kind || (String(a.value || '').includes('@') ? 'email' : 'linkedin');
    const value = kind === 'email' ? normEmail(a.value) : normLinkedin(a.value);
    if (!values(ENUMS.suppression_kind).includes(kind)) inv.add('kind', 'inclusion', 'kind is email or linkedin');
    if (!value || (kind === 'email' && !EMAIL_RE.test(value)) || (kind === 'linkedin' && !value.includes('/in/'))) inv.add('value', 'invalid', 'An email address or a LinkedIn profile link');
    if (!values(ENUMS.suppression_reason).includes(a.reason)) inv.add('reason', 'inclusion', 'Pick the reason');
    const live = ctx.idx.activeSupp.get(kind + ':' + value);
    if (live) inv.add('value', 'already_on_list', 'Already on the do-not-contact list', { suppression_id: String(live.id) });
    const reqId = relId(doc, 'data_request');
    if (reqId && !ctx.idx.byId.data_requests.get(reqId)) inv.add('/data/relationships/data_request', 'not_found', 'Unknown request');
    inv.check();
    const s = { id: nextId('suppressions'), value, kind, reason: a.reason, note: a.note || '', data_request_id: reqId || null, created_on: TODAY, created_by_id: ctx.user.id, lifted_on: null, lift_note: '' };
    db.suppressions.push(s);
    return s;
  },
  update() { throw notAllowed('use_lift', 'Rows are never edited; POST /suppressions/:id/lift when the person asks'); },
  destroy() { throw notAllowed('never_deleted', 'Do-not-contact rows are never deleted, even with the person'); }
};

R.data_requests = {
  table: 'data_requests', defaultSort: '-received_on',
  attrs: (d) => ({
    kind: d.kind, channel: d.channel, received_on: d.received_on, due_on: d.due_on, status: d.status, answered_on: d.answered_on,
    actions_taken: d.actions_taken, subject_ref: d.subject_ref, days_left: d.status === 'open' ? daysBetween(TODAY, d.due_on) : null
  }),
  rels: { person: one('people', (d) => d.person_id), created_by: one('users', (d) => d.created_by_id) },
  filters: { status: inList('status'), kind: inList('kind') },
  sorts: { received_on: (d) => d.received_on + String(d.id).padStart(6, '0'), due_on: (d) => d.due_on },
  create(doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['kind', 'channel', 'received_on', 'actions_taken'], inv);
    if (!values(ENUMS.data_request_kind).includes(a.kind)) inv.add('kind', 'inclusion', 'Pick what the person asked for');
    if (!values(ENUMS.data_request_channel).includes(a.channel)) inv.add('channel', 'inclusion', 'Pick how the request came');
    const received = a.received_on || TODAY;
    if (!isDate(received) || received > TODAY) inv.add('received_on', 'invalid', 'A date up to today');
    const personId = relId(doc, 'person');
    if (personId && !ctx.idx.byId.people.get(personId)) inv.add('/data/relationships/person', 'not_found', 'Unknown person');
    inv.check();
    const id = nextId('data_requests');
    const d = { id, kind: a.kind, channel: a.channel, received_on: received, due_on: addMonth(received), status: 'open', answered_on: null, actions_taken: a.actions_taken || '', person_id: personId || null, subject_ref: `Request #${id}`, created_by_id: ctx.user.id };
    db.data_requests.push(d);
    return d;
  },
  update(d, doc) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['status', 'actions_taken'], inv);
    if (has(a, 'status') && a.status !== 'answered') inv.add('status', 'invalid', 'A request can only be closed as answered');
    if (d.status === 'answered' && has(a, 'status')) inv.add('status', 'closed', 'Already answered');
    if (a.status === 'answered' && !String(a.actions_taken ?? d.actions_taken).trim()) inv.add('actions_taken', 'blank', 'Write what was done before closing');
    inv.check();
    if (has(a, 'actions_taken')) d.actions_taken = a.actions_taken;
    if (a.status === 'answered') { d.status = 'answered'; d.answered_on = TODAY; }
    return d;
  },
  destroy() { throw notAllowed('kept_for_accountability', 'The request log is kept'); }
};

R.exports = {
  table: 'exports', defaultSort: '-created_at',
  attrs: (x) => ({
    name: x.name, created_at: x.created_at, filters: x.filters, country_rules_version: x.country_rules_version, included_count: x.included_count,
    excluded_count: x.excluded_count, excluded_by_reason: x.excluded_by_reason, bg_register_checked: !!x.bg_register_checked, marked_sent_at: x.marked_sent_at
  }),
  rels: {
    author: one('users', (x) => x.author_id), saved_view: one('saved_views', (x) => x.saved_view_id),
    people: many('people', (x) => x.recipient_person_ids), companies: many('companies', (x) => x.recipient_company_ids)
  },
  filters: { author: (x, v, ctx) => v.map((y) => userIdOrMe(y, ctx)).includes(String(x.author_id)) },
  sorts: { created_at: (x) => x.created_at },
  create(doc, ctx) {
    const inv = new Invalid();
    const a = pickAttrs(doc.attributes, ['name', 'filters', 'bg_register_checked'], inv);
    if (!String(a.name || '').trim()) inv.add('name', 'blank', 'Name the campaign');
    const plan = audience(doc, ctx, inv);
    inv.check();
    const result = campaignRows(plan.companies, ctx, { bgRegisterChecked: !!a.bg_register_checked });
    if (!result.included.length) throw new ApiError(422, 'nothing_to_export', 'Nothing to export', 'Every address in this view is left out; see /exports/preview');
    const x = {
      id: nextId('exports'), name: a.name.trim(), created_at: nowIso(), author_id: ctx.user.id, saved_view_id: plan.viewId,
      filters: plan.filters, country_rules_version: db.meta.country_rules_version, included_count: result.included.length,
      excluded_count: result.excluded.length, excluded_by_reason: result.counts, bg_register_checked: !!a.bg_register_checked, marked_sent_at: null,
      recipient_person_ids: [...new Set(result.included.filter((r) => r.person_id).map((r) => Number(r.person_id)))],
      recipient_company_ids: [...new Set(result.included.map((r) => Number(r.company_id)))],
      _recipients: result.included
    };
    db.exports.push(x);
    ctx.meta = { csv: toCsv(result.included), csv_filename: `${x.name.replace(/[^\w.-]+/g, '-').toLowerCase()}-${TODAY}.csv`, note: 'The CSV is not stored. Download it now.' };
    return x;
  },
  update() { throw notAllowed('use_mark_sent', 'Use POST /exports/:id/mark_sent'); },
  destroy() { throw notAllowed('kept_for_accountability', 'The export log is kept'); }
};

// ---------- campaign: who is in, who is out ----------
function audience(doc, ctx, inv) {
  const attrs = doc.attributes || {};
  const viewId = relId(doc, 'saved_view');
  let filters = {};
  if (viewId) {
    const view = ctx.idx.byId.saved_views.get(viewId);
    if (!view) inv.add('/data/relationships/saved_view', 'not_found', 'Unknown saved view');
    else filters = { ...view.filters };
  }
  if (attrs.filters && typeof attrs.filters === 'object') Object.assign(filters, normalizeViewFilters(attrs.filters));
  for (const k of Object.keys(filters)) if (!VIEW_KEYS.includes(k)) inv.add('filters', 'unknown_filter', `Unknown filter ${k}`);
  if (!viewId && !attrs.filters) inv.add('filters', 'blank', 'Pass a saved_view relationship or filters');
  let rows = db.companies.filter((c) => c.include_in_campaigns);
  for (const [k, v] of Object.entries(filters)) {
    if (!VIEW_KEYS.includes(k)) continue;
    const vals = Array.isArray(v) ? v : String(v).split(',');
    rows = rows.filter((c) => COMPANY_FILTERS[k](c, vals, ctx));
  }
  return { companies: rows, filters, viewId: viewId || null };
}
const REASON_ORDER = values(ENUMS.exclusion_reason);
function campaignRows(companies, ctx, { bgRegisterChecked }) {
  const rows = [];
  for (const c of companies) {
    const rule = c.country_id ? ctx.idx.rulesByCountry.get(c.country_id) || null : null;
    const country = c.country_id ? ctx.idx.byId.countries.get(c.country_id) : null;
    const base = { company_id: String(c.id), company_name: c.name, country_iso: country ? country.iso_code : null, country_name: country ? country.name : null };
    const candidates = [];
    for (const p of ctx.idx.peopleByCompany.get(c.id) || []) {
      if (!p.include_in_campaigns) continue;
      candidates.push({ person: p, email: primaryEmail(personEmails(p, ctx)), kind: 'named' });
    }
    const general = primaryEmail((ctx.idx.emailsByCompany.get(c.id) || []).filter((e) => !e.person_id));
    if (general) candidates.push({ person: null, email: general, kind: 'general' });
    if (!candidates.length) candidates.push({ person: null, email: null, kind: 'general' });
    for (const cand of candidates) {
      const reason = firstReason(cand, rule, c, ctx, bgRegisterChecked);
      rows.push({
        ...base, person_id: cand.person ? String(cand.person.id) : null, person_name: cand.person ? cand.person.full_name : null,
        email_id: cand.email ? String(cand.email.id) : null, address: cand.email ? cand.email.address : null,
        kind: cand.email ? cand.email.kind : cand.kind, source: cand.person ? cand.person.source : null, reason
      });
    }
  }
  const included = rows.filter((r) => !r.reason);
  const excluded = rows.filter((r) => r.reason);
  const counts = {};
  for (const r of excluded) counts[r.reason] = (counts[r.reason] || 0) + 1;
  return { included, excluded, counts };
}
function firstReason({ person, email, kind }, rule, company, ctx, bgRegisterChecked) {
  const supp = email ? suppressedEmail(ctx, email.address) : null;
  const tests = {
    dnc: () => (supp && supp.reason !== 'bounce') || (email && email.status === 'unsubscribed') || (person && suppressedLinkedin(ctx, person.linkedin_url)),
    bounced: () => (email && (email.status === 'invalid' || (supp && supp.reason === 'bounce'))) || (person && person.contact_status === 'bounced'),
    dnw: () => person && (person.contact_status === 'do_not_write' || person.no_email),
    consent: () => rule && rule.regime === 'consent',
    named: () => kind === 'named' && rule && (rule.regime === 'general_only' || (rule.regime === 'opt_out' && rule.named_ok !== 'yes')),
    country: () => !company.country_id || !rule || ['on_hold', 'not_researched'].includes(rule.regime) || (kind === 'general' && rule.general_ok === 'no'),
    bgreg: () => rule && rule.extra_check === 'bg_register' && !bgRegisterChecked,
    noemail: () => !email,
    multi: () => email.needs_split,
    nomx: () => db.domains[domainOf(email.address)] && db.domains[domainOf(email.address)].mx === false,
    unverified: () => !email.verified_on || daysBetween(email.verified_on, TODAY) > 183 || ['risky', 'unknown'].includes(email.verification_result)
  };
  for (const key of REASON_ORDER) if (tests[key]()) return key;
  return null;
}
const SOURCE_PHRASE = { linkedin: 'on LinkedIn', company_site: 'on your website', old_crm: 'in our earlier correspondence', personal: 'from our earlier conversation', inbound_form: 'from your request on dax.example' };
function toCsv(rows) {
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [['name', 'email', 'company', 'country', 'source'].join(',')];
  for (const r of rows) lines.push([r.person_name ? r.person_name.split(' ')[0] : 'team', r.address, r.company_name, r.country_name, r.source ? SOURCE_PHRASE[r.source] : 'on your website'].map(esc).join(','));
  return lines.join('\n') + '\n';
}

// ---------- JSON:API plumbing ----------
function rowsOf(type, ctx) {
  const r = R[type];
  const rows = db[r.table];
  return r.scope ? r.scope(rows, ctx) : rows;
}
function findRec(type, id, ctx) {
  const rec = ctx.idx.byId[type] ? ctx.idx.byId[type].get(Number(id)) : db[R[type].table].find((x) => x.id === Number(id));
  if (!rec) return null;
  if (R[type].scope && !R[type].scope([rec], ctx).length) return null;
  return rec;
}
function parseInclude(str) {
  const tree = {};
  if (!str) return tree;
  for (const path of str.split(',').map((s) => s.trim()).filter(Boolean)) {
    let node = tree;
    for (const part of path.split('.')) node = node[part] = node[part] || {};
  }
  return tree;
}
function checkInclude(type, tree) {
  for (const [name, sub] of Object.entries(tree)) {
    const rel = (R[type].rels || {})[name];
    if (!rel) throw new ApiError(400, 'invalid_include', 'Invalid include', `${name} is not a relationship of ${type}`);
    checkInclude(rel.type, sub);
  }
}
function serialize(type, rec, ctx, tree = {}) {
  const r = R[type];
  let attributes = r.attrs(rec, ctx);
  const fields = ctx.fields[type];
  if (fields) attributes = Object.fromEntries(Object.entries(attributes).filter(([k]) => fields.includes(k)));
  const self = `${BASE}/${type}/${rec.id}`;
  const relationships = {};
  for (const [name, rel] of Object.entries(r.rels || {})) {
    if (fields && !fields.includes(name)) continue;
    const entry = { links: { related: `${self}/${name}` } };
    if (!rel.many) {
      const id = rel.get(rec, ctx);
      entry.data = id === null || id === undefined ? null : { type: rel.type, id: String(id) };
    } else if (tree[name]) {
      entry.data = (rel.get(rec, ctx) || []).map((id) => ({ type: rel.type, id: String(id) }));
    }
    relationships[name] = entry;
  }
  const out = { type, id: String(rec.id), attributes, links: { self } };
  if (Object.keys(relationships).length) out.relationships = relationships;
  return out;
}
function collectIncluded(type, recs, tree, ctx, out) {
  for (const [name, sub] of Object.entries(tree)) {
    const rel = R[type].rels[name];
    for (const rec of recs) {
      const got = rel.get(rec, ctx);
      const ids = rel.many ? got || [] : got === null || got === undefined ? [] : [got];
      const related = ids.map((id) => findRec(rel.type, id, ctx)).filter(Boolean);
      for (const rr of related) {
        const key = rel.type + ':' + rr.id;
        if (!out.has(key)) out.set(key, serialize(rel.type, rr, ctx, sub));
      }
      collectIncluded(rel.type, related, sub, ctx, out);
    }
  }
}
function document(type, data, ctx, { many: isMany, meta, links } = {}) {
  const tree = ctx.include;
  checkInclude(type, tree);
  const recs = isMany ? data : data ? [data] : [];
  const doc = { data: isMany ? recs.map((r) => serialize(type, r, ctx, tree)) : data ? serialize(type, data, ctx, tree) : null };
  const included = new Map();
  collectIncluded(type, recs, tree, ctx, included);
  for (const p of recs) included.delete(type + ':' + p.id);
  if (included.size) doc.included = [...included.values()];
  const m = { ...(meta || {}), ...(ctx.meta || {}) };
  if (Object.keys(m).length) doc.meta = m;
  if (links) doc.links = links;
  return doc;
}
function listCollection(type, rows, ctx, url) {
  const r = R[type];
  let list = rows;
  for (const [key, vals] of Object.entries(ctx.filter)) {
    const fn = (r.filters || {})[key];
    if (!fn) throw new ApiError(400, 'unknown_filter', 'Invalid filter', `${key} is not a filter of ${type}; allowed: ${Object.keys(r.filters || {}).join(', ') || 'none'}`);
    list = list.filter((rec) => fn(rec, vals, ctx));
  }
  const sortStr = url.searchParams.get('sort') || r.defaultSort;
  const keys = sortStr.split(',').map((s) => s.trim()).filter(Boolean).map((s) => ({ desc: s.startsWith('-'), key: s.replace(/^-/, '') }));
  for (const k of keys) if (!(r.sorts || {})[k.key]) throw new ApiError(400, 'invalid_sort', 'Invalid sort', `${k.key} is not a sort of ${type}; allowed: ${Object.keys(r.sorts || {}).join(', ')}`);
  list = [...list].sort((a, b) => {
    for (const k of keys) {
      const va = r.sorts[k.key](a, ctx); const vb = r.sorts[k.key](b, ctx);
      if (va < vb) return k.desc ? 1 : -1;
      if (va > vb) return k.desc ? -1 : 1;
    }
    return a.id - b.id;
  });
  const size = Math.min(Math.max(Number(url.searchParams.get('page[size]') || 25), 1), 500);
  const number = Math.max(Number(url.searchParams.get('page[number]') || 1), 1);
  const total = list.length;
  const pages = Math.max(Math.ceil(total / size), 1);
  const page = list.slice((number - 1) * size, number * size);
  const pageLink = (n) => { const u = new URL(url); u.searchParams.set('page[number]', String(n)); u.searchParams.set('page[size]', String(size)); return u.pathname + u.search; };
  const links = { first: pageLink(1), last: pageLink(pages) };
  if (number > 1) links.prev = pageLink(number - 1);
  if (number < pages) links.next = pageLink(number + 1);
  const meta = { record_count: total, page_count: pages, ...(r.collectionMeta ? r.collectionMeta() : {}) };
  return document(type, page, ctx, { many: true, meta, links });
}
function parseQuery(url, ctx) {
  ctx.filter = {};
  ctx.fields = {};
  for (const [k, v] of url.searchParams) {
    let m = k.match(/^filter\[(\w+)\]$/);
    if (m) { ctx.filter[m[1]] = v.split(',').map((s) => s.trim()).filter((s) => s !== ''); continue; }
    m = k.match(/^fields\[(\w+)\]$/);
    if (m) ctx.fields[m[1]] = v.split(',').map((s) => s.trim());
  }
  ctx.include = parseInclude(url.searchParams.get('include'));
  if (ctx.filter.saved_view) {
    const view = db.saved_views.find((v) => String(v.id) === ctx.filter.saved_view[0]);
    if (!view) throw new ApiError(404, 'not_found', 'Saved view not found');
    const merged = {};
    for (const [k, v] of Object.entries(view.filters)) merged[k] = Array.isArray(v) ? v : String(v).split(',');
    delete ctx.filter.saved_view;
    ctx.filter = { ...merged, ...ctx.filter };
  }
}
function requireDoc(body, type, id) {
  if (!body || typeof body !== 'object' || !body.data || typeof body.data !== 'object') throw new ApiError(400, 'invalid_document', 'Invalid document', 'Expected { "data": { "type": …, "attributes": … } }');
  if (type && body.data.type !== type) throw new ApiError(409, 'type_mismatch', 'Type mismatch', `data.type must be ${type}`);
  if (id !== undefined && String(body.data.id) !== String(id)) throw new ApiError(409, 'id_mismatch', 'Id mismatch', 'data.id must match the URL');
  return body.data;
}

// ---------- custom endpoints ----------
const summary = {
  company: (c, ctx) => { const country = c.country_id ? ctx.idx.byId.countries.get(c.country_id) : null; return { id: String(c.id), name: c.name, client_status: c.client_status, country: country ? country.name : null, owner_id: c.owner_id ? String(c.owner_id) : null }; },
  person: (p) => (p ? { id: String(p.id), full_name: p.full_name, position: p.position } : null),
  user: (u) => (u ? { id: String(u.id), name: u.name, initials: u.initials } : null)
};

function statusChange(body, ctx) {
  const doc = requireDoc(body, 'status_changes');
  const inv = new Invalid();
  const a = pickAttrs(doc.attributes, ['to', 'reason', 'details', 'come_back_on', 'next_step_on', 'next_step_text'], inv);
  const company = ctx.idx.byId.companies.get(relId(doc, 'company'));
  const personId = relId(doc, 'person');
  const person = personId ? ctx.idx.byId.people.get(personId) : null;
  if (!company) inv.add('/data/relationships/company', 'blank', 'Which company');
  if (personId && (!person || (company && person.company_id !== company.id))) inv.add('/data/relationships/person', 'mismatch', 'Unknown person or another company');
  if (!values(ENUMS.client_status).includes(a.to)) inv.add('to', 'inclusion', 'Unknown status');
  if (company && a.to === company.client_status) inv.add('to', 'unchanged', 'The company already has this status');
  if (CLOSE_WITH_REASON.includes(a.to)) {
    if (!values(ENUMS.status_reason).includes(a.reason)) inv.add('reason', 'blank', 'Pick a reason to save');
    if (a.reason !== 'optout') {
      if (!isDate(a.come_back_on)) inv.add('come_back_on', 'blank', 'Pick when to come back');
      else if (a.come_back_on <= TODAY) inv.add('come_back_on', 'in_past', 'Come back on a later date');
    }
  } else if (a.reason) inv.add('reason', 'not_applicable', 'Only Postponed, Not interested and Offer rejected take a reason');
  if (NEEDS_NEXT_STEP.includes(a.to)) {
    if (!isDate(a.next_step_on) || a.next_step_on < TODAY) inv.add('next_step_on', 'blank', 'Set when the next step happens to save');
    if (!String(a.next_step_text || '').trim()) inv.add('next_step_text', 'blank', 'Say what the next step is');
  }
  inv.check();
  const from = company.client_status;
  const now = nowIso();
  company.client_status = a.to;
  company.updated_at = now;
  const h = { id: nextId('status_histories'), company_id: company.id, previous_status: from, current_status: a.to, date: now, author_id: ctx.user.id, _reason: a.reason || null };
  db.status_histories.push(h);
  const reasonLabel = a.reason ? ENUMS.status_reason.find((x) => x.value === a.reason).label : null;
  db.interactions.push({
    id: nextId('interactions'), company_id: company.id, person_id: person ? person.id : null, kind: 'status_change',
    text: [reasonLabel ? `Reason: ${reasonLabel}` : '', a.details || ''].filter(Boolean).join('. '), outcome: null, direction: null,
    status_from: from, status_to: a.to, reason: a.reason || null, export_id: null, occurred_at: now, author_id: ctx.user.id
  });
  const closed = [];
  for (const r of db.reminders) {
    if (r.company_id === company.id && r.kind === 'come_back' && isOpen(r)) { r.auto_closed_at = now; r.close_reason = 'status_changed'; closed.push(String(r.id)); }
  }
  const created = [];
  if (CLOSE_WITH_REASON.includes(a.to) && a.reason !== 'optout') {
    const r = { id: nextId('reminders'), company_id: company.id, person_id: person ? person.id : null, kind: 'come_back', due_on: a.come_back_on, text: `Come back — ${reasonLabel.toLowerCase()}`, assignee_id: company.owner_id || ctx.user.id, created_by_id: ctx.user.id, done_at: null, auto_closed_at: null, close_reason: null, status_at_creation: a.to, created_at: now };
    db.reminders.push(r);
    created.push(String(r.id));
  }
  if (NEEDS_NEXT_STEP.includes(a.to)) {
    const r = { id: nextId('reminders'), company_id: company.id, person_id: person ? person.id : null, kind: 'next_step', due_on: a.next_step_on, text: a.next_step_text.trim(), assignee_id: company.owner_id || ctx.user.id, created_by_id: ctx.user.id, done_at: null, auto_closed_at: null, close_reason: null, status_at_creation: a.to, created_at: now };
    db.reminders.push(r);
    created.push(String(r.id));
  }
  const suppressed = [];
  if (a.reason === 'optout') {
    const targets = person ? personEmails(person, ctx) : (ctx.idx.emailsByCompany.get(company.id) || []).filter((e) => !e.person_id);
    for (const e of targets) {
      const v = normEmail(e.address);
      if (!db.suppressions.some((s) => !s.lifted_on && s.kind === 'email' && s.value === v)) {
        db.suppressions.push({ id: nextId('suppressions'), value: v, kind: 'email', reason: 'objection', note: 'Asked us not to write (status change)', data_request_id: null, created_on: TODAY, created_by_id: ctx.user.id, lifted_on: null, lift_note: '' });
        suppressed.push(v);
      }
    }
    if (person && person.linkedin_url && !db.suppressions.some((s) => !s.lifted_on && s.kind === 'linkedin' && s.value === normLinkedin(person.linkedin_url))) {
      db.suppressions.push({ id: nextId('suppressions'), value: normLinkedin(person.linkedin_url), kind: 'linkedin', reason: 'objection', note: 'Asked us not to write (status change)', data_request_id: null, created_on: TODAY, created_by_id: ctx.user.id, lifted_on: null, lift_note: '' });
      suppressed.push(normLinkedin(person.linkedin_url));
    }
    if (person) person.contact_status = 'do_not_write';
  }
  ctx.idx = buildIndex();
  ctx.include = { company: {} };
  const out = {
    data: {
      type: 'status_changes', id: String(h.id),
      attributes: { from, to: a.to, reason: a.reason || null, details: a.details || '', come_back_on: a.come_back_on || null, created_reminder_ids: created, auto_closed_reminder_ids: closed, suppressed_values: suppressed, date: now },
      relationships: { company: { data: { type: 'companies', id: String(company.id) } } }
    },
    included: [serialize('companies', company, ctx)]
  };
  return out;
}

function duplicates(url, ctx) {
  const email = url.searchParams.get('email');
  const linkedin = url.searchParams.get('linkedin_url');
  const name = (url.searchParams.get('full_name') || '').trim().toLowerCase();
  const companyId = Number(url.searchParams.get('company_id') || 0);
  const excludeId = Number(url.searchParams.get('exclude_person_id') || 0);
  const blocking = [];
  const similar = [];
  const domainMatches = [];
  const personOut = (p, why) => ({ person_id: String(p.id), full_name: p.full_name, company_id: String(p.company_id), company_name: (ctx.idx.byId.companies.get(p.company_id) || {}).name, match: why });
  if (email) {
    const n = normEmail(email);
    for (const e of db.emails.filter((x) => normEmail(x.address) === n)) {
      const p = e.person_id ? ctx.idx.byId.people.get(e.person_id) : null;
      if (p && p.id === excludeId) continue;
      blocking.push(p ? personOut(p, 'email') : { person_id: null, full_name: null, company_id: String(e.company_id), company_name: ctx.idx.byId.companies.get(e.company_id).name, match: 'email' });
    }
    const domain = domainOf(n);
    if (domain && !FREE_MAIL_DOMAINS.includes(domain)) {
      const ids = new Set(db.emails.filter((x) => domainOf(x.address) === domain && x.company_id !== companyId).map((x) => x.company_id));
      for (const id of ids) domainMatches.push({ company_id: String(id), company_name: ctx.idx.byId.companies.get(id).name, domain });
    }
    const s = suppressedEmail(ctx, n);
    if (s) blocking.push({ person_id: null, full_name: null, company_id: null, company_name: null, match: 'do_not_contact', suppression_id: String(s.id), reason: s.reason });
  }
  if (linkedin) {
    const n = normLinkedin(linkedin);
    for (const p of db.people.filter((x) => x.linkedin_url && normLinkedin(x.linkedin_url) === n && x.id !== excludeId)) blocking.push(personOut(p, 'linkedin'));
  }
  if (name && companyId) {
    const parts = name.split(/\s+/);
    const pairs = new Set(db.not_duplicates.flatMap((d) => [`${d.a}`, `${d.b}`]));
    for (const p of ctx.idx.peopleByCompany.get(companyId) || []) {
      if (p.id === excludeId) continue;
      const pn = p.full_name.toLowerCase();
      const pParts = pn.split(/\s+/);
      const sameLast = parts.length > 1 && pParts[pParts.length - 1] === parts[parts.length - 1];
      const close = levenshtein(pn, name) <= 2;
      if ((sameLast || close) && !blocking.some((b) => b.person_id === String(p.id))) similar.push({ ...personOut(p, 'similar_name'), remembered_not_duplicate: excludeId ? db.not_duplicates.some((d) => (d.a === p.id && d.b === excludeId) || (d.b === p.id && d.a === excludeId)) : false, has_not_duplicate_pairs: pairs.has(String(p.id)) });
    }
  }
  return { meta: { blocking, similar: similar.filter((s) => !s.remembered_not_duplicate), domain_matches: domainMatches } };
}
function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

function erase(id, body, ctx) {
  const p = ctx.idx.byId.people.get(Number(id));
  if (!p) throw notFound('people', id);
  const doc = requireDoc(body, 'people', id);
  const inv = new Invalid();
  const a = doc.attributes || {};
  const reqId = relId(doc, 'data_request');
  const req = reqId ? ctx.idx.byId.data_requests.get(reqId) : null;
  if (a.identity_checked !== true) inv.add('identity_checked', 'required', 'Confirm that the request comes from this person');
  if (!req) inv.add('/data/relationships/data_request', 'blank', 'Link the erase request (Data requests)');
  else if (req.kind !== 'erase' || req.status !== 'open') inv.add('/data/relationships/data_request', 'invalid', 'The request must be an open erase request');
  inv.check();
  const emails = personEmails(p, ctx);
  const kept = [];
  for (const e of emails) {
    const v = normEmail(e.address);
    if (!db.suppressions.some((s) => !s.lifted_on && s.kind === 'email' && s.value === v)) db.suppressions.push({ id: nextId('suppressions'), value: v, kind: 'email', reason: 'erasure', note: `Erased — ${req.subject_ref}`, data_request_id: req.id, created_on: TODAY, created_by_id: ctx.user.id, lifted_on: null, lift_note: '' });
    kept.push(v);
  }
  if (p.linkedin_url) {
    const v = normLinkedin(p.linkedin_url);
    if (!db.suppressions.some((s) => !s.lifted_on && s.kind === 'linkedin' && s.value === v)) db.suppressions.push({ id: nextId('suppressions'), value: v, kind: 'linkedin', reason: 'erasure', note: `Erased — ${req.subject_ref}`, data_request_id: req.id, created_on: TODAY, created_by_id: ctx.user.id, lifted_on: null, lift_note: '' });
    kept.push(v);
  }
  const notify = db.exports.filter((x) => x.recipient_person_ids.includes(p.id)).map((x) => ({ export_id: String(x.id), name: x.name, created_at: x.created_at, author: summary.user(ctx.idx.byId.users.get(x.author_id)) }));
  let scrubbed = 0;
  for (const i of db.interactions) if (i.person_id === p.id) { i.person_id = null; i.text = '[erased on request]'; scrubbed++; }
  for (const r of db.reminders) if (r.person_id === p.id) { r.person_id = null; r.text = '[erased on request]'; }
  for (const x of db.exports) x.recipient_person_ids = x.recipient_person_ids.filter((pid) => pid !== p.id);
  db.not_duplicates = db.not_duplicates.filter((d) => d.a !== p.id && d.b !== p.id);
  db.emails = db.emails.filter((e) => e.person_id !== p.id);
  db.people = db.people.filter((x) => x.id !== p.id);
  req.status = 'answered';
  req.answered_on = TODAY;
  req.person_id = null;
  req.actions_taken = `Erased the person, ${emails.length} address(es) and the text of ${scrubbed} log entr${scrubbed === 1 ? 'y' : 'ies'}. Kept on the do-not-contact list: ${kept.length}. Exports to tell: ${notify.length}.`;
  return { meta: { erased_person_id: String(p.id), kept_on_do_not_contact: kept, log_entries_scrubbed: scrubbed, exports_to_notify: notify, data_request: { id: String(req.id), status: req.status, actions_taken: req.actions_taken } } };
}

function liftSuppression(id, body, ctx) {
  const s = db.suppressions.find((x) => x.id === Number(id));
  if (!s) throw notFound('suppressions', id);
  const a = (body && body.data && body.data.attributes) || {};
  const inv = new Invalid();
  if (s.lifted_on) inv.add('/data', 'already_lifted', 'Already lifted');
  if (!String(a.note || '').trim()) inv.add('note', 'blank', 'Say how the person asked (or how the address was checked)');
  if (s.reason === 'bounce') {
    const e = db.emails.find((x) => normEmail(x.address) === s.value);
    if (!e || !e.verified_on || e.verified_on < s.created_on || e.verification_result !== 'deliverable') inv.add('/data', 'needs_new_check', 'A bounce is lifted only after a new check of the address passes (POST /emails/:id/verify)');
  } else if (a.confirmed_by_person !== true) inv.add('confirmed_by_person', 'required', 'Only the person can lift an objection or an erasure; confirm they asked');
  inv.check();
  s.lifted_on = TODAY;
  s.lift_note = a.note.trim();
  return { data: serialize('suppressions', s, ctx) };
}

function verifyEmail(id, ctx) {
  const e = db.emails.find((x) => x.id === Number(id));
  if (!e) throw notFound('emails', id);
  if (e.needs_split) throw new ApiError(422, 'needs_split', 'Split first', 'Split the field into separate addresses before checking');
  const d = db.domains[domainOf(e.address)];
  e.verified_on = TODAY;
  e.verification_result = d && d.mx === false ? 'undeliverable' : /^(test|noreply|bounce)/.test(e.address) ? 'undeliverable' : 'deliverable';
  if (e.verification_result === 'undeliverable') e.status = 'invalid';
  else if (e.status === 'invalid') e.status = 'valid';
  ctx.idx = buildIndex();
  return { data: serialize('emails', e, ctx), meta: { note: 'Fake check: no-MX domains and addresses starting with test/noreply/bounce fail; the rest pass.' } };
}
function splitEmail(id, ctx) {
  const e = db.emails.find((x) => x.id === Number(id));
  if (!e) throw notFound('emails', id);
  if (!e.needs_split) throw new ApiError(422, 'not_multi', 'Nothing to split', 'This row holds one address');
  const parts = e.address.split(/[;,\s]+/).map((s) => s.trim()).filter(Boolean);
  const valid = parts.filter((s) => EMAIL_RE.test(s));
  db.emails = db.emails.filter((x) => x.id !== e.id);
  const created = [];
  valid.forEach((address, n) => {
    if (db.emails.some((x) => normEmail(x.address) === normEmail(address))) return;
    const ne = makeEmail({ company_id: e.company_id, person_id: e.person_id, address, kind: e.kind, primary: e.primary && n === 0 });
    db.emails.push(ne);
    created.push(ne);
  });
  ctx.idx = buildIndex();
  return { data: created.map((x) => serialize('emails', x, ctx)), meta: { skipped: parts.filter((p) => !valid.includes(p)) } };
}

function previewExport(body, ctx) {
  const doc = requireDoc(body, 'export_previews');
  const inv = new Invalid();
  const plan = audience(doc, ctx, inv);
  inv.check();
  const bg = !!(doc.attributes && doc.attributes.bg_register_checked);
  const res = campaignRows(plan.companies, ctx, { bgRegisterChecked: bg });
  const groups = ENUMS.exclusion_group.map((g) => ({ ...g, reasons: ENUMS.exclusion_reason.filter((x) => x.group === g.value).map((x) => ({ ...x, count: res.counts[x.value] || 0 })) }));
  return {
    data: {
      type: 'export_previews', id: 'preview',
      attributes: {
        country_rules_version: db.meta.country_rules_version, bg_register_checked: bg, companies_in_view: plan.companies.length,
        included_count: res.included.length, included_companies: new Set(res.included.map((r) => r.company_id)).size,
        excluded_count: res.excluded.length, excluded_by_reason: res.counts, groups, rows: [...res.included, ...res.excluded]
      }
    }
  };
}
function markSent(id, ctx) {
  const x = db.exports.find((e) => e.id === Number(id));
  if (!x) throw notFound('exports', id);
  if (x.marked_sent_at) throw new ApiError(409, 'already_marked', 'Already marked as sent', `Marked on ${x.marked_sent_at}`);
  const now = nowIso();
  x.marked_sent_at = now;
  for (const pid of x.recipient_person_ids) {
    const p = db.people.find((y) => y.id === pid);
    if (!p) continue;
    p.last_outbound_at = now;
    if (!p.notice_sent_on && INDIRECT.includes(p.source)) p.notice_sent_on = TODAY;
  }
  for (const cid of x.recipient_company_ids) {
    db.interactions.push({ id: nextId('interactions'), company_id: cid, person_id: null, kind: 'export', text: `Exported to “${x.name}”`, outcome: null, direction: null, status_from: null, status_to: null, reason: null, export_id: x.id, occurred_at: now, author_id: ctx.user.id });
  }
  ctx.idx = buildIndex();
  return { data: serialize('exports', x, ctx), meta: { people_updated: x.recipient_person_ids.length, log_entries: x.recipient_company_ids.length, note: 'Last outbound set; last inbound not touched.' } };
}

function today(url, ctx) {
  const scope = url.searchParams.get('scope') === 'team' ? 'team' : 'mine';
  const me = ctx.user.id;
  const mine = (uid) => scope === 'team' || uid === me;
  const item = (r) => ({
    reminder_id: String(r.id), kind: r.kind, text: r.text, due_on: r.due_on, due_state: dueState(r),
    company: summary.company(ctx.idx.byId.companies.get(r.company_id), ctx), person: summary.person(r.person_id ? ctx.idx.byId.people.get(r.person_id) : null),
    assignee: summary.user(ctx.idx.byId.users.get(r.assignee_id))
  });
  const open = db.reminders.filter((r) => isOpen(r) && mine(r.assignee_id)).sort((a, b) => a.due_on.localeCompare(b.due_on) || a.id - b.id);
  const noStep = db.companies.filter((c) => IN_WORK.includes(c.client_status) && (scope === 'team' || c.owner_id === me) && companyInfo(c, ctx).state === 'none')
    .map((c) => ({ company: summary.company(c, ctx), last_touch_at: companyInfo(c, ctx).last, days_since_touch: companyInfo(c, ctx).last ? daysBetween(companyInfo(c, ctx).last, TODAY) : null, campaign_regime: R.companies.attrs(c, ctx).campaign_regime }))
    .sort((a, b) => (b.days_since_touch ?? 9999) - (a.days_since_touch ?? 9999));
  const firstContact = db.people.filter((p) => ['due', 'overdue'].includes(noticeState(p)) && p.contact_status === 'ok')
    .filter((p) => { const c = ctx.idx.byId.companies.get(p.company_id); return scope === 'team' || c.owner_id === me; })
    .map((p) => ({ person: summary.person(p), company: summary.company(ctx.idx.byId.companies.get(p.company_id), ctx), source: p.source, collected_on: p.collected_on, notice_due_on: noticeDueOn(p), days_left: daysBetween(TODAY, noticeDueOn(p)), has_email: personEmails(p, ctx).some((e) => e.status === 'valid') }))
    .sort((a, b) => a.days_left - b.days_left);
  const weekAgo = addDays(TODAY, -7);
  const autoClosed = db.reminders.filter((r) => r.auto_closed_at && r.auto_closed_at.slice(0, 10) >= weekAgo && mine(r.assignee_id))
    .map((r) => ({ ...item(r), due_state: null, auto_closed_at: r.auto_closed_at, close_reason: r.close_reason }));
  return {
    data: {
      type: 'today', id: scope,
      attributes: {
        date: TODAY, scope,
        overdue: open.filter((r) => r.due_on < TODAY).map(item),
        today: open.filter((r) => r.due_on === TODAY).map(item),
        tomorrow: open.filter((r) => r.due_on === addDays(TODAY, 1)).map(item),
        later_count: open.filter((r) => r.due_on > addDays(TODAY, 1)).length,
        no_next_step: noStep, first_contact_due: firstContact, auto_closed: autoClosed,
        team_report: teamReport(addDays(TODAY, -6), TODAY, ctx)
      }
    }
  };
}
function teamReport(from, to, ctx) {
  const users = db.users.filter((u) => u.crm_access);
  const rows = users.map((u) => {
    const ints = db.interactions.filter((i) => i.author_id === u.id && i.occurred_at.slice(0, 10) >= from && i.occurred_at.slice(0, 10) <= to);
    const count = (k) => ints.filter((i) => i.kind === k).length;
    const exports = db.exports.filter((x) => x.author_id === u.id && x.created_at.slice(0, 10) >= from && x.created_at.slice(0, 10) <= to).length;
    const row = { user: summary.user(u), calls: count('call'), meetings: count('meeting'), emails: count('email'), linkedin: count('linkedin'), comments: count('comment'), status_changes: count('status_change'), exports };
    row.total = row.calls + row.meetings + row.emails + row.linkedin + row.comments + row.status_changes + row.exports;
    return row;
  }).filter((r) => r.total > 0 || r.user.initials !== 'SA');
  return { from, to, rows, note: 'An export counts as one action, however many companies it reached.' };
}

function funnel(url, ctx) {
  const to = url.searchParams.get('to') || TODAY;
  const from = url.searchParams.get('from') || addDays(to, -89);
  const source = url.searchParams.get('source') || 'all';
  if (!isDate(from) || !isDate(to) || from > to) throw new ApiError(400, 'invalid_range', 'Invalid range', 'from and to are dates, from ≤ to');
  if (source !== 'all' && !values(ENUMS.crm_source).includes(source)) throw new ApiError(400, 'invalid_source', 'Invalid source');
  const companiesBySource = (src) => db.companies.filter((c) => src === 'all' || c.crm_source === src);
  const compute = (src) => {
    const steps = STAGES.map((stage, i) => ({ index: i, stage, label: statusLabel(stage), reached: 0, moved: 0, still: 0, postponed: 0, lost: {}, reasons: {}, days: [] }));
    for (const c of companiesBySource(src)) {
      const hist = (ctx.idx.historiesByCompany.get(c.id) || []).slice().sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
      const start = hist.find((h) => h.current_status === 'planned_for_contact');
      if (!start) continue;
      const entered = start.date.slice(0, 10);
      if (entered < from || entered > to) continue;
      const seq = [];
      let stageIdx = -1;
      for (const h of hist.slice(hist.indexOf(start))) {
        const idx = STAGES.indexOf(h.current_status);
        if (idx >= 0) {
          if (idx > stageIdx) { for (let k = stageIdx + 1; k <= idx; k++) seq.push({ stage: k, date: h.date }); stageIdx = idx; }
        } else seq.push({ terminal: h.current_status, date: h.date, reason: h._reason });
      }
      for (let k = 0; k < seq.length; k++) {
        const el = seq[k];
        if (el.stage === undefined) continue;
        const st = steps[el.stage];
        st.reached++;
        if (el.stage === STAGES.length - 1) continue;
        const next = seq[k + 1];
        if (!next) st.still++;
        else if (next.stage !== undefined) { st.moved++; st.days.push(daysBetween(el.date, next.date)); }
        else if (next.terminal === 'postponed') { st.postponed++; if (next.reason) st.reasons['postponed:' + next.reason] = (st.reasons['postponed:' + next.reason] || 0) + 1; }
        else { st.lost[next.terminal] = (st.lost[next.terminal] || 0) + 1; if (next.reason) st.reasons[next.terminal + ':' + next.reason] = (st.reasons[next.terminal + ':' + next.reason] || 0) + 1; }
      }
    }
    return steps;
  };
  const steps = compute(source);
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const nodes = [];
  const links = [];
  const reasonList = (st, key) => Object.entries(st.reasons).filter(([k]) => k.startsWith(key + ':')).map(([k, n]) => ({ value: k.split(':')[1], label: ENUMS.status_reason.find((x) => x.value === k.split(':')[1]).label, count: n })).sort((a, b) => b.count - a.count);
  nodes.push({ id: '0:planned_for_contact', step: 0, key: 'planned_for_contact', label: statusLabel('planned_for_contact'), type: 'stage', count: steps[0].reached });
  for (let i = 0; i < STAGES.length - 1; i++) {
    const st = steps[i];
    if (!st.reached) break;
    const fromNode = `${i}:${STAGES[i]}`;
    const add = (key, label, type, count, reasons) => {
      if (!count) return;
      const id = `${i + 1}:${key}`;
      nodes.push({ id, step: i + 1, key, label, type, count, ...(reasons && reasons.length ? { reasons } : {}) });
      links.push({ source: fromNode, target: id, count });
    };
    add(STAGES[i + 1], statusLabel(STAGES[i + 1]), 'stage', st.moved);
    add('still', `Still ${statusLabel(STAGES[i]).toLowerCase()}`, 'still', st.still);
    add('postponed', 'Postponed', 'postponed', st.postponed, reasonList(st, 'postponed'));
    for (const [status, n] of Object.entries(st.lost)) add(status, statusLabel(status), 'lost', n, reasonList(st, status));
  }
  const bySource = ['all', ...values(ENUMS.crm_source)].map((src) => {
    const s = compute(src);
    return { source: src, entered: s[0].reached, attempted: s[1].reached, interested: s[2].reached, clients: s[5].reached, attempted_to_interested: s[1].reached ? Math.round((s[2].reached / s[1].reached) * 100) : null };
  });
  return {
    data: {
      type: 'funnels', id: `${source}:${from}:${to}`,
      attributes: {
        from, to, source,
        steps: steps.map((st) => ({ index: st.index, stage: st.stage, label: st.label, reached: st.reached, moved: st.moved, still: st.still, postponed: st.postponed, lost: Object.values(st.lost).reduce((a, b) => a + b, 0), moved_share: st.reached && st.index < STAGES.length - 1 ? Math.round((st.moved / st.reached) * 100) : null, median_days_to_next: median(st.days) })),
        nodes, links, by_source: bySource,
        note: 'Cohort: companies that entered Planned for contact between from and to. Each company counts once per step, by the status it moved to next; a skipped stage counts as passed.'
      }
    }
  };
}

// ---------- auth ----------
function issue(user) {
  const client = randomBytes(12).toString('base64url');
  const token = randomBytes(18).toString('base64url');
  const expiry = Math.floor(Date.now() / 1000) + 30 * 86400;
  sessions.set(user.email + '|' + client, { token, expiry, userId: user.id });
  return { 'access-token': token, client, uid: user.email, expiry: String(expiry), 'token-type': 'Bearer' };
}
function userFrom(req) {
  const mock = req.headers['x-mock-user'];
  if (mock) return db.users.find((u) => u.email === mock) || null;
  const uid = req.headers.uid;
  const client = req.headers.client;
  const token = req.headers['access-token'];
  if (!uid || !client || !token) return null;
  const s = sessions.get(uid + '|' + client);
  if (!s || s.token !== token || s.expiry * 1000 < Date.now()) return null;
  return db.users.find((u) => u.id === s.userId) || null;
}
const userJson = (u) => ({ id: u.id, email: u.email, uid: u.email, provider: 'email', name: u.name, initials: u.initials, role: u.role, crm_access: u.crm_access });

// ---------- http ----------
function cors(req) {
  return {
    'Access-Control-Allow-Origin': req.headers.origin || '*',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, accept, access-token, client, uid, expiry, token-type, x-mock-user, x-mock-fail',
    'Access-Control-Expose-Headers': AUTH_HEADERS.join(', '),
    Vary: 'Origin'
  };
}
function send(res, req, status, body, extra = {}, type = JSONAPI) {
  const headers = { ...cors(req), ...extra };
  if (status === 204 || body === undefined) { res.writeHead(status, headers); res.end(); return status; }
  headers['Content-Type'] = type;
  res.writeHead(status, headers);
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
  return status;
}
function concatBytes(chunks){const total=chunks.reduce((a,c)=>a+c.length,0);const out=new Uint8Array(total);let o=0;for(const c of chunks){out.set(c,o);o+=c.length;}return out;}
async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return null;
  const raw = new TextDecoder().decode(concatBytes(chunks));
  if (!raw.trim()) return null;
  try { return JSON.parse(raw); } catch { throw new ApiError(400, 'invalid_json', 'Invalid JSON', 'The body is not valid JSON'); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (req.method === 'OPTIONS') return send(res, req, 204);
  if (LATENCY_MS) await sleep(LATENCY_MS);

  if (path === '/__health') return send(res, req, 200, { ok: true, today: TODAY, seed: SEED, counts: Object.fromEntries(Object.keys(TABLES).map((t) => [t, db[TABLES[t]].length])) }, {}, 'application/json');
  if (path === '/__reset' && req.method === 'POST') { reset(); return send(res, req, 200, { ok: true, today: TODAY }, {}, 'application/json'); }

  const fail = req.headers['x-mock-fail'] || url.searchParams.get('__fail');
  if (fail && /^\d{3}$/.test(fail)) {
    const status = Number(fail);
    return send(res, req, status, { errors: [{ status: String(status), code: 'mock_failure', title: 'Forced failure', detail: `X-Mock-Fail: ${status}` }] });
  }

  if (path.startsWith('/auth')) {
    if (path === '/auth/sign_in' && req.method === 'POST') {
      const body = (await readBody(req)) || {};
      const user = db.users.find((u) => u.email === String(body.email || '').trim().toLowerCase());
      if (!user || user.password !== body.password) return send(res, req, 401, { success: false, errors: ['Invalid login credentials. Please try again.'] }, {}, 'application/json');
      return send(res, req, 200, { data: userJson(user) }, issue(user), 'application/json');
    }
    if (path === '/auth/validate_token' && req.method === 'GET') {
      const user = userFrom(req);
      if (!user) return send(res, req, 401, { success: false, errors: ['Invalid login credentials'] }, {}, 'application/json');
      return send(res, req, 200, { success: true, data: userJson(user) }, {}, 'application/json');
    }
    if (path === '/auth/sign_out' && req.method === 'DELETE') {
      const key = req.headers.uid + '|' + req.headers.client;
      if (!sessions.has(key)) return send(res, req, 404, { success: false, errors: ['User was not found or was not logged in.'] }, {}, 'application/json');
      sessions.delete(key);
      return send(res, req, 200, { success: true }, {}, 'application/json');
    }
    return send(res, req, 404, { success: false, errors: ['Not found'] }, {}, 'application/json');
  }

  if (!path.startsWith(BASE)) return send(res, req, 404, { errors: [{ status: '404', code: 'no_route', title: 'No route', detail: `${req.method} ${path}` }] });

  const user = userFrom(req);
  if (!user) return send(res, req, 401, { errors: [{ status: '401', code: 'unauthorized', title: 'Sign in first', detail: 'Pass access-token, client and uid from /auth/sign_in' }] });
  if (!user.crm_access) return send(res, req, 403, { errors: [{ status: '403', code: 'crm_access_required', title: 'No CRM access', detail: 'This user has no CRM access' }] });

  const ctx = { user, idx: buildIndex(), meta: null, include: {}, filter: {}, fields: {} };
  parseQuery(url, ctx);
  const seg = path.slice(BASE.length).split('/').filter(Boolean);
  const m = req.method;
  const body = ['POST', 'PATCH', 'PUT'].includes(m) ? await readBody(req) : null;

  // custom routes
  const route = seg.join('/');
  if (route === 'meta/enums' && m === 'GET') return send(res, req, 200, { meta: { today: TODAY, country_rules_version: db.meta.country_rules_version, enums: ENUMS } });
  if (route === 'today' && m === 'GET') return send(res, req, 200, today(url, ctx));
  if (route === 'reports/funnel' && m === 'GET') return send(res, req, 200, funnel(url, ctx));
  if (route === 'reports/team' && m === 'GET') {
    const to = url.searchParams.get('to') || TODAY;
    const from = url.searchParams.get('from') || addDays(to, -6);
    return send(res, req, 200, { data: { type: 'team_reports', id: `${from}:${to}`, attributes: teamReport(from, to, ctx) } });
  }
  if (route === 'status_changes' && m === 'POST') return send(res, req, 201, statusChange(body, ctx));
  if (route === 'people/duplicates' && m === 'GET') return send(res, req, 200, duplicates(url, ctx));
  if (route === 'exports/preview' && m === 'POST') return send(res, req, 200, previewExport(body, ctx));
  if (seg[0] === 'people' && seg[2] === 'erase' && m === 'POST') return send(res, req, 200, erase(seg[1], body, ctx));
  if (seg[0] === 'suppressions' && seg[2] === 'lift' && m === 'POST') return send(res, req, 200, liftSuppression(seg[1], body, ctx));
  if (seg[0] === 'emails' && seg[2] === 'verify' && m === 'POST') return send(res, req, 200, verifyEmail(seg[1], ctx));
  if (seg[0] === 'emails' && seg[2] === 'split' && m === 'POST') return send(res, req, 200, splitEmail(seg[1], ctx));
  if (seg[0] === 'exports' && seg[2] === 'mark_sent' && m === 'POST') return send(res, req, 200, markSent(seg[1], ctx));

  // generic JSON:API
  const type = seg[0];
  const r = R[type];
  if (!r) throw new ApiError(404, 'no_route', 'No such resource', `${type} is not a resource; see crm-ui-spec.md`);
  if (seg.length === 1) {
    if (m === 'GET') return send(res, req, 200, listCollection(type, rowsOf(type, ctx), ctx, url));
    if (m === 'POST') {
      if (r.readOnly || !r.create) throw notAllowed('read_only', `${type} is read-only`);
      const doc = requireDoc(body, type);
      const rec = r.create(doc, ctx);
      ctx.idx = buildIndex();
      return send(res, req, 201, document(type, rec, ctx), { Location: `${BASE}/${type}/${rec.id}` });
    }
    throw notAllowed('method', `${m} ${path}`);
  }
  const rec = findRec(type, seg[1], ctx);
  if (!rec) throw notFound(type, seg[1]);
  if (seg.length === 2) {
    if (m === 'GET') return send(res, req, 200, document(type, rec, ctx));
    if (m === 'PATCH' || m === 'PUT') {
      if (r.readOnly || !r.update) throw notAllowed('read_only', `${type} is read-only`);
      const doc = requireDoc(body, type, seg[1]);
      const out = r.update(rec, doc, ctx);
      ctx.idx = buildIndex();
      return send(res, req, 200, document(type, out, ctx));
    }
    if (m === 'DELETE') {
      if (r.readOnly || !r.destroy) throw notAllowed('read_only', `${type} is read-only`);
      r.destroy(rec, ctx);
      return send(res, req, 204);
    }
    throw notAllowed('method', `${m} ${path}`);
  }
  if (seg.length === 3 && m === 'GET') {
    const rel = (r.rels || {})[seg[2]];
    if (!rel) throw new ApiError(404, 'no_route', 'No such relationship', `${seg[2]} is not a relationship of ${type}`);
    if (!rel.many) {
      const id = rel.get(rec, ctx);
      return send(res, req, 200, document(rel.type, id ? findRec(rel.type, id, ctx) : null, ctx));
    }
    const ids = new Set((rel.get(rec, ctx) || []).map(Number));
    return send(res, req, 200, listCollection(rel.type, db[R[rel.type].table].filter((x) => ids.has(x.id)), ctx, url));
  }
  throw new ApiError(404, 'no_route', 'No route', `${m} ${path}`);
}

export async function handleMock(method, url, headers, bodyText) {
  const req = { method, url, headers };
  req[Symbol.asyncIterator] = async function* () { if (bodyText) yield new TextEncoder().encode(bodyText); };
  let status = 200, outHeaders = {}, outBody = '';
  const res = {
    writeHead(s, h) { status = s; outHeaders = h || {}; },
    end(data) { outBody = data ?? ''; },
  };
  try {
    await handle(req, res);
  } catch (err) {
    if (err instanceof ApiError) {
      status = err.status;
      outHeaders = { ...cors(req), 'Content-Type': JSONAPI };
      outBody = JSON.stringify({ errors: err.errors });
    } else {
      console.error(err);
      status = 500;
      outHeaders = { ...cors(req), 'Content-Type': JSONAPI };
      outBody = JSON.stringify({ errors: [{ status: '500', code: 'server_error', title: 'Mock', detail: String(err && err.message) }] });
    }
  }
  return { status, headers: outHeaders, body: typeof outBody === 'string' ? outBody : JSON.stringify(outBody) };
}
export { reset, TODAY };
