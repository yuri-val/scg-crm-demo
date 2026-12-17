import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { docBody, getList, listParams, postRaw } from '../api';
import { StatusDialog } from '../dialogs';
import { Avatar, Empty, ErrorPanel, Field, Modal, Pill, Skeleton, csvEscape, downloadCSV, enumLabel, fmtDate, fmtNum, relTime, statusTone, stepTone, toast, useDebounced, useEnums } from '../ui';

const MULTI = ['client_status', 'country', 'city', 'company_type', 'crm_source', 'tag', 'next_step_state'];
const KNOWN = [...MULTI, 'q', 'owner', 'has_email', 'include_in_campaigns', 'not_touched_days', 'in_work', 'saved_view'];

function parseParams(sp: URLSearchParams) {
  const filters: Record<string, any> = {}; const unknown: string[] = []; const sort = sp.get('sort') || 'next_step'; const page = Number(sp.get('page') || 1) || 1;
  for (const [k, v] of sp.entries()) {
    if (k.startsWith('filter[')) {
      const key = k.slice(7, -1);
      if (!KNOWN.includes(key)) { unknown.push(key); continue; }
      filters[key] = MULTI.includes(key) ? v.split(',').filter(Boolean) : v;
    }
  }
  return { filters, unknown, sort, page };
}
function toSearch(filters: Record<string, any>, sort: string, page: number) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    u.set(`filter[${k}]`, Array.isArray(v) ? v.join(',') : String(v));
  }
  if (sort && sort !== 'next_step') u.set('sort', sort);
  if (page > 1) u.set('page', String(page));
  return u;
}

export default function Companies({ user }: { user: any }) {
  const { enums, today: serverToday } = useEnums(); const navigate = useNavigate(); const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();
  const { filters, unknown, sort, page } = parseParams(sp);
  const [search, setSearch] = useState(filters.q || '');
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [saveOpen, setSaveOpen] = useState(false); const [saveName, setSaveName] = useState(''); const [saveShared, setSaveShared] = useState(true); const [saveBusy, setSaveBusy] = useState(false); const [saveErr, setSaveErr] = useState('');
  const [bulkStatusFor, setBulkStatusFor] = useState<any[] | null>(null);
  const [bulkStepOpen, setBulkStepOpen] = useState(false);

  const dSearch = useDebounced(search, 300);
  useEffect(() => { if ((filters.q || '') !== dSearch) setFilters({ q: dSearch || undefined }, 1); /* eslint-disable-next-line */ }, [dSearch]);

  const countriesQ = useQuery({ queryKey: ['countries-all'], queryFn: () => getList('/api/crm/v1/countries', { 'page[size]': 100, sort: 'name' }) });
  const citiesQ = useQuery({ queryKey: ['cities-all'], queryFn: () => getList('/api/crm/v1/cities', { 'page[size]': 200, sort: 'name' }) });
  const typesQ = useQuery({ queryKey: ['company-types'], queryFn: () => getList('/api/crm/v1/company_types', { 'page[size]': 50 }) });
  const usersQ = useQuery({ queryKey: ['users'], queryFn: () => getList('/api/crm/v1/users', { 'page[size]': 50 }) });
  const viewsQ = useQuery({ queryKey: ['saved_views'], queryFn: () => getList('/api/crm/v1/saved_views', { 'page[size]': 100 }) });

  const params = useMemo(() => listParams(filters, { page: { number: page, size: 50 } } as any), [JSON.stringify(filters), page]);
  // listParams puts page via extra keys; build manually for bracket keys:
  const queryParams = useMemo(() => {
    const p: Record<string, any> = { include: 'owner,country,city,company_types', sort, 'page[size]': 50, 'page[number]': page };
    for (const [k, v] of Object.entries(filters)) {
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
      p[`filter[${k}]`] = Array.isArray(v) ? v.join(',') : v;
    }
    return p;
  }, [JSON.stringify(filters), sort, page]);

  const q = useQuery({ queryKey: ['companies', queryParams], queryFn: () => getList('/api/crm/v1/companies', queryParams), placeholderData: (prev: any) => prev });
  const rows = q.data?.rows || []; const meta = q.data?.meta || {}; const recordCount = meta.record_count ?? 0; const pageCount = meta.page_count ?? 1;

  function setFilters(patch: Record<string, any>, newPage = 1) {
    const next = { ...filters };
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete next[k]; else next[k] = v; }
    setSp(toSearch(next, sort, newPage), { replace: true });
  }
  const setSort = (s: string) => setSp(toSearch(filters, s, 1), { replace: true });
  const clearFilters = () => { setSearch(''); setSp(new URLSearchParams(), { replace: true }); };

  const toggleMulti = (key: string, value: string) => {
    const cur: string[] = Array.isArray(filters[key]) ? filters[key] : filters[key] ? [filters[key]] : [];
    const next = cur.includes(value) ? cur.filter(v => v !== value) : [...cur, value];
    setFilters({ [key]: next.length ? next : undefined });
  };

  const saveView = async (ev: React.FormEvent) => {
    ev.preventDefault(); setSaveBusy(true); setSaveErr('');
    try {
      const f: Record<string, any> = {};
      for (const [k, v] of Object.entries(filters)) { if (k !== 'saved_view') f[k] = Array.isArray(v) && v.length === 1 ? v[0] : v; }
      await postRaw('/api/crm/v1/saved_views', docBody('saved_views', { name: saveName, filters: f, shared: saveShared }));
      toast('ok', 'View saved', saveName); qc.invalidateQueries({ queryKey: ['saved_views'] }); setSaveOpen(false); setSaveName('');
    } catch (e: any) { setSaveErr(e.message || 'Could not save'); } finally { setSaveBusy(false); }
  };

  const exportCSV = () => {
    const head = ['Name', 'City', 'Country', 'Status', 'Source', 'People', 'Last touch', 'Next step', 'Owner'];
    const byId = new Map(rows.map((r: any) => [r.id, r]));
    const lines = [head.join(',')];
    rows.forEach((r: any) => lines.push([r.name, r.city?.name || '', r.country?.name || '', enumLabel(enums, 'client_status', r.client_status), enumLabel(enums, 'crm_source', r.crm_source), r.people_count ?? '', r.last_touch_at || '', r.next_step_text || '', r.owner?.name || ''].map(csvEscape).join(',')));
    downloadCSV('companies.csv', lines.join('\n'));
    toast('ok', `Exported ${rows.length} companies (this page)`);
  };

  const copyLink = async () => { try { await navigator.clipboard.writeText(window.location.href); toast('ok', 'Link copied'); } catch { toast('info', window.location.href); } };

  const bulkStepMut = useMutation({
    mutationFn: async (payload: { due_on: string; text: string }) => {
      const results: { ok: number; failed: { name: string; error: string }[] } = { ok: 0, failed: [] };
      for (const r of rows.filter((x: any) => checked.has(x.id))) {
        try { await postRaw('/api/crm/v1/reminders', docBody('reminders', { due_on: payload.due_on, text: payload.text, kind: 'next_step' }, { company: r.id })); results.ok++; }
        catch (e: any) { results.failed.push({ name: r.name, error: e.message }); }
      }
      return results;
    },
    onSuccess: res => { qc.invalidateQueries(); setBulkStepOpen(false); setChecked(new Set()); toast(res.failed.length ? 'info' : 'ok', `Done for ${res.ok}, failed for ${res.failed.length}`, res.failed.map(f => `${f.name}: ${f.error}`).join(' · ') || undefined); },
  });

  const FSelect = ({ label, k, options, render }: { label: string; k: string; options: any[]; render?: (o: any) => string }) => {
    const val = filters[k];
    const isOn = Array.isArray(val) ? val.length : val !== undefined && val !== '';
    return (
      <span className="f-select" title={label}>
        <select aria-label={label} className={isOn ? 'on' : ''} value={Array.isArray(val) ? '' : (val || '')} onChange={e => {
          const v = e.target.value;
          if (MULTI.includes(k)) { if (v) toggleMulti(k, String(v)); }
          else setFilters({ [k]: v || undefined });
        }}>
          <option value="">{label}{isOn ? `: ${(Array.isArray(val) ? val : [val]).map((x: any) => options.find((o: any) => String(o.value ?? o.id) === String(x)) ? render ? render(options.find((o: any) => String(o.value ?? o.id) === String(x))) : (options.find((o: any) => String(o.value ?? o.id) === String(x))?.label || options.find((o: any) => String(o.value ?? o.id) === String(x))?.name || x) : x).join(', ')}` : ''}</option>
          {options.filter((o: any) => !(MULTI.includes(k) && Array.isArray(val) && val.includes(String(o.value ?? o.id)))).map((o: any) => (
            <option key={String(o.value ?? o.id)} value={String(o.value ?? o.id)}>{render ? render(o) : (o.label || o.name)}</option>
          ))}
        </select>
      </span>
    );
  };

  const sortOpts = [
    { v: 'next_step', l: 'Next step' }, { v: 'name', l: 'Name' }, { v: '-last_touch_at', l: 'Last touch' }, { v: 'client_status', l: 'Status' }, { v: 'country', l: 'Country' }, { v: '-people_count', l: 'People' },
  ];

  return (
    <div>
      <div className="page-head">
        <div><h1>Companies</h1><p className="sub">{fmtNum(recordCount)} companies · filters and sorting live in the URL — share the link, the list stays the same.</p></div>
        <div className="head-stats">
          <div className="stat"><b>{fmtNum(recordCount)}</b><span>matching</span></div>
          <div className="stat"><b>{fmtNum(rows.reduce((a: number, r: any) => a + (r.people_count || 0), 0))}</b><span>people on page</span></div>
        </div>
      </div>

      <div className="panel mt14">
        <div className="filter-bar mb10">
          <span className="search-inp">⌕ <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search companies…" aria-label="Search companies" /></span>
          <FSelect label="Type" k="company_type" options={typesQ.data?.rows || []} />
          <FSelect label="Status" k="client_status" options={enums.client_status || []} />
          <FSelect label="Country" k="country" options={[{ id: 'none', name: 'No country' }, ...((countriesQ.data?.rows || []).map((c: any) => ({ id: c.id, name: c.name })) )]} />
          <FSelect label="City" k="city" options={citiesQ.data?.rows || []} />
          <FSelect label="Source" k="crm_source" options={enums.crm_source || []} />
          <FSelect label="Owner" k="owner" options={[{ value: 'me', label: 'Me' }, { value: 'none', label: 'No owner' }, ...((usersQ.data?.rows || []).map((u: any) => ({ value: u.id, label: u.name })) )]} />
          <FSelect label="Next step" k="next_step_state" options={enums.next_step_state || []} />
          <FSelect label="Has email" k="has_email" options={[{ value: 'true', label: 'Has email' }, { value: 'false', label: 'No email' }]} />
          <FSelect label="In campaigns" k="include_in_campaigns" options={[{ value: 'true', label: 'In campaigns' }, { value: 'false', label: 'Excluded' }]} />
          <FSelect label="Tag" k="tag" options={[{ value: 'OLD_TG_CRM', label: 'OLD_TG_CRM' }]} />
          <FSelect label="In work" k="in_work" options={[{ value: 'true', label: 'In work only' }]} />
          <span className="f-select" title="Not touched for N days"><select aria-label="Not touched for" className={filters.not_touched_days ? 'on' : ''} value={filters.not_touched_days || ''} onChange={e => setFilters({ not_touched_days: e.target.value || undefined })}><option value="">Not touched…</option><option value="30">30+ days</option><option value="90">90+ days</option><option value="180">180+ days</option></select></span>
          <span className="f-select" title="Sort"><select aria-label="Sort companies" value={sort} onChange={e => setSort(e.target.value)}>{sortOpts.map(o => <option key={o.v} value={o.v}>Sort: {o.l}</option>)}</select></span>
        </div>
        <div className="filter-bar mb10">
          {Object.entries(filters).filter(([k]) => k !== 'q').map(([k, v]) => {
            const label = Array.isArray(v) ? v.join(', ') : String(v);
            return <span key={k} className="pill pill-blue">{k}: {label}<button type="button" aria-label={`Remove filter ${k}`} style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 700 }} onClick={() => setFilters({ [k]: undefined })}>✕</button></span>;
          })}
          {unknown.map(k => <span key={k} className="unknown-chip">Unknown filter “{k}”<button type="button" aria-label="Remove unknown filter" onClick={() => { const u = new URLSearchParams(sp); u.delete(`filter[${k}]`); setSp(u, { replace: true }); }}>✕</button></span>)}
          {(Object.keys(filters).length > 0 || unknown.length > 0) && <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear filters</button>}
          <span className="grow" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSaveOpen(true)}>Save view</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={copyLink}>Copy link</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={exportCSV}>⭳ Export CSV</button>
        </div>

        {checked.size > 0 && (
          <div className="notice notice-blue">
            <span><b>{checked.size} selected.</b></span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBulkStatusFor(rows.filter((r: any) => checked.has(r.id)))}>Change status</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBulkStepOpen(true)}>Set next step</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChecked(new Set())}>Clear</button>
          </div>
        )}

        {q.isLoading ? <Skeleton lines={8} /> : q.error ? <ErrorPanel error={q.error} onRetry={() => q.refetch()} /> : rows.length === 0 ? (
          <Empty title="No companies match. Clear filters" action={<button type="button" className="btn btn-primary btn-sm" onClick={clearFilters}>Clear filters</button>} />
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr>
                <th><input type="checkbox" aria-label="Select all on page" checked={rows.every((r: any) => checked.has(r.id)) && rows.length > 0} onChange={e => setChecked(e.target.checked ? new Set(rows.map((r: any) => r.id)) : new Set())} /></th>
                <th><button type="button" className="sort-head" onClick={() => setSort(sort === 'name' ? '-name' : 'name')}>Company {sort.includes('name') ? '↕' : ''}</button></th>
                <th>Status</th><th>People</th><th>Last touch</th><th><button type="button" className="sort-head" onClick={() => setSort('next_step')}>Next step</button></th><th>Owner</th><th aria-label="Open" />
              </tr></thead>
              <tbody>
                {rows.map((r: any) => (
                  <tr key={r.id} className="clickable" onClick={() => navigate(`/companies/${r.id}`)}>
                    <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.name}`} checked={checked.has(r.id)} onChange={e => { const n = new Set(checked); e.target.checked ? n.add(r.id) : n.delete(r.id); setChecked(n); }} /></td>
                    <td><a href="#" onClick={e => { e.preventDefault(); navigate(`/companies/${r.id}`); }}>{r.name}</a><span className="sub-cell">{[r.city?.name, r.country?.name].filter(Boolean).join(', ') || 'No country — fill in'}</span>{(r.tags || []).map((t: string) => <span key={t} className="tag-chip">{t}</span>)}</td>
                    <td><Pill tone={statusTone(r.client_status)}>{enumLabel(enums, 'client_status', r.client_status)}</Pill></td>
                    <td>{r.people_count ?? 0}{r.has_email ? '' : <span className="sub-cell">no email</span>}</td>
                    <td title={r.last_touch_at || ''}>{relTime(r.last_touch_at, serverToday || undefined)}<span className="sub-cell">{r.last_touch_at ? fmtDate(r.last_touch_at.slice(0, 10)) : ''}</span></td>
                    <td><Pill tone={stepTone(r.next_step_state)}>{enumLabel(enums, 'next_step_state', r.next_step_state)}</Pill><span className="sub-cell">{r.next_step_on ? `${fmtDate(r.next_step_on)}${r.next_step_text ? ' · ' + r.next_step_text : ''}` : ''}</span></td>
                    <td>{r.owner ? <span className="flex"><Avatar name={r.owner.name} size={26} />{r.owner.name}{String(r.owner.id) === String(user.id) ? ' (me)' : ''}</span> : <span className="muted">None</span>}</td>
                    <td aria-hidden>↗</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pageCount > 1 && (
          <div className="flex mt14">
            <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setSp(toSearch(filters, sort, page - 1))}>← Prev</button>
            <span className="muted small">Page {page} of {pageCount}</span>
            <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pageCount} onClick={() => setSp(toSearch(filters, sort, page + 1))}>Next →</button>
          </div>
        )}
      </div>

      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title="Save view" subtitle="Filters are stored as-is; the link stays sharable.">
        <form onSubmit={saveView}>
          {saveErr && <div className="notice notice-red">{saveErr}</div>}
          <Field label="View name" required><input type="text" value={saveName} onChange={e => setSaveName(e.target.value)} placeholder="e.g. Germany · Planned" /></Field>
          <label className="switch"><input type="checkbox" checked={saveShared} onChange={e => setSaveShared(e.target.checked)} /> Share with team</label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setSaveOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saveBusy || !saveName.trim()}>{saveBusy && <span className="spinner" />}Save view</button>
          </div>
        </form>
      </Modal>

      <BulkStepModal open={bulkStepOpen} count={checked.size} busy={bulkStepMut.isPending} onClose={() => setBulkStepOpen(false)} onSave={v => bulkStepMut.mutate(v)} />
      {bulkStatusFor && <BulkStatus companies={bulkStatusFor} onClose={() => setBulkStatusFor(null)} />}
    </div>
  );
}

function BulkStepModal({ open, count, busy, onClose, onSave }: { open: boolean; count: number; busy: boolean; onClose: () => void; onSave: (v: { due_on: string; text: string }) => void }) {
  const [due, setDue] = useState(''); const [text, setText] = useState('');
  useEffect(() => { if (open) { const d = new Date(); d.setDate(d.getDate() + 3); setDue(d.toISOString().slice(0, 10)); setText(''); } }, [open]);
  return (
    <Modal open={open} onClose={onClose} title="Set next step" subtitle={`For ${count} selected companies — one step each.`}>
      <form onSubmit={e => { e.preventDefault(); onSave({ due_on: due, text }); }}>
        <Field label="Date" required><input type="date" value={due} onChange={e => setDue(e.target.value)} /></Field>
        <Field label="What to do" required><textarea rows={2} value={text} onChange={e => setText(e.target.value)} /></Field>
        <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}Set step for {count}</button></div>
      </form>
    </Modal>
  );
}

function BulkStatus({ companies, onClose }: { companies: any[]; onClose: () => void }) {
  const { enums, today } = useEnums() as any; const qc = useQueryClient();
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<{ name: string; ok: boolean; error?: string }[]>([]);
  const [to, setTo] = useState(''); const [reason, setReason] = useState(''); const [comeBack, setComeBack] = useState('');
  const [nsOn, setNsOn] = useState(''); const [nsText, setNsText] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const base = today || new Date().toISOString().slice(0, 10);
  useEffect(() => { const d = new Date(base + 'T12:00:00'); d.setMonth(d.getMonth() + 3); setComeBack(d.toISOString().slice(0, 10)); const d2 = new Date(base + 'T12:00:00'); d2.setDate(d2.getDate() + 3); setNsOn(d2.toISOString().slice(0, 10)); }, [idx]);
  const current = companies[idx];
  const finish = () => { qc.invalidateQueries(); onClose(); };
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault(); if (!current) return; setBusy(true); setErr('');
    const askReason = ['postponed', 'not_interested', 'offer_rejected'].includes(to);
    const sel = (enums.client_status || []).find((s: any) => s.value === to);
    const attrs: any = { to };
    if (askReason) { attrs.reason = reason; if (reason !== 'optout') attrs.come_back_on = comeBack; }
    if (sel?.requires === 'next_step') { attrs.next_step_on = nsOn; attrs.next_step_text = nsText; }
    try { await postRaw('/api/crm/v1/status_changes', docBody('status_changes', attrs, { company: current.id })); setResults(r => [...r, { name: current.name, ok: true }]); }
    catch (e: any) { setErr(e.message); setResults(r => [...r, { name: current.name, ok: false, error: e.message }]); }
    finally { setBusy(false); }
    if (idx + 1 < companies.length) { setIdx(idx + 1); setTo(''); setReason(''); setNsText(''); }
    else { qc.invalidateQueries(); }
  };
  if (!current) {
    const ok = results.filter(r => r.ok).length;
    return (
      <Modal open onClose={finish} title="Bulk status change">
        <p className="mb10">Done for {ok}, failed for {results.length - ok}.</p>
        {results.filter(r => !r.ok).map((r, i) => <div key={i} className="notice notice-red">{r.name}: {r.error}</div>)}
        <div className="modal-actions"><button type="button" className="btn btn-primary" onClick={finish}>Close</button></div>
      </Modal>
    );
  }
  const askReason = ['postponed', 'not_interested', 'offer_rejected'].includes(to);
  const sel = (enums.client_status || []).find((s: any) => s.value === to);
  return (
    <Modal open onClose={finish} title={`Change status — ${idx + 1} of ${companies.length}`} subtitle={`${current.name} · now: ${enumLabel(enums, 'client_status', current.client_status)}`}>
      <form onSubmit={submit} noValidate>
        {err && <div className="notice notice-red" role="alert">{err}</div>}
        <div className="radio-pill mb10">
          {(enums.client_status || []).map((s: any) => <button type="button" key={s.value} className={to === s.value ? 'on' : ''} disabled={s.value === current.client_status} onClick={() => setTo(s.value)}>{s.label}</button>)}
        </div>
        {askReason && <>
          <Field label="Reason" required><select value={reason} onChange={e => setReason(e.target.value)}><option value="">Choose…</option>{(enums.status_reason || []).map((r: any) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></Field>
          {reason !== 'optout' && <Field label="Come back on" required><input type="date" value={comeBack} onChange={e => setComeBack(e.target.value)} /></Field>}
          {reason === 'optout' && <div className="notice notice-gold">Company addresses go to the do-not-contact list. No come-back step is created.</div>}
        </>}
        {sel?.requires === 'next_step' && <>
          <Field label="Next step on" required><input type="date" value={nsOn} onChange={e => setNsOn(e.target.value)} /></Field>
          <Field label="What to do" required><textarea rows={2} value={nsText} onChange={e => setNsText(e.target.value)} /></Field>
        </>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={finish}>Stop</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !to}>{busy && <span className="spinner" />}Save &amp; next</button>
        </div>
      </form>
    </Modal>
  );
}
