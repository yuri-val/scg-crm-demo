import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, docBody, getList, patchRaw, postRaw } from '../api';
import { Empty, ErrorPanel, Field, Modal, Pill, Skeleton, enumLabel, fmtDate, fmtNum, toast, useDebounced, useEnums } from '../ui';

export default function Rules({ user }: { user: any }) {
  const { enums } = useEnums(); const qc = useQueryClient();
  const isAdmin = user.role === 'admin';
  const [tab, setTab] = useState<'countries' | 'dnc' | 'requests'>('countries');
  return (
    <div>
      <div className="page-head"><div><h1>Contact rules</h1><p className="sub">Country rules for cold email, the do-not-contact list, and data requests. Rules are law here, not preference.</p></div></div>
      <div className="panel mt14">
        <div className="tabs" role="tablist">
          <button type="button" role="tab" className={tab === 'countries' ? 'on' : ''} onClick={() => setTab('countries')}>Countries</button>
          <button type="button" role="tab" className={tab === 'dnc' ? 'on' : ''} onClick={() => setTab('dnc')}>Do-not-contact list</button>
          <button type="button" role="tab" className={tab === 'requests' ? 'on' : ''} onClick={() => setTab('requests')}>Data requests</button>
        </div>
        {tab === 'countries' && <Countries isAdmin={isAdmin} />}
        {tab === 'dnc' && <Suppressions />}
        {tab === 'requests' && <DataRequests />}
      </div>
    </div>
  );
}

function Countries({ isAdmin }: { isAdmin: boolean }) {
  const { enums } = useEnums(); const qc = useQueryClient();
  const [editFor, setEditFor] = useState<any>(null);
  const q = useQuery({ queryKey: ['country-rules'], queryFn: () => getList('/api/crm/v1/country_rules', { include: 'country', 'page[size]': 100 }) });
  const noCountryQ = useQuery({ queryKey: ['companies-no-country'], queryFn: () => getList('/api/crm/v1/companies', { 'filter[country]': 'none', 'page[size]': 1 }) });
  const meta = q.data?.meta || {};
  if (q.isLoading) return <Skeleton lines={7} />;
  if (q.error) return <ErrorPanel error={q.error} onRetry={() => q.refetch()} />;
  return (
    <div>
      <p className="small muted mb10">Version {meta.version ?? '—'}, reviewed {meta.reviewed_on ? fmtDate(meta.reviewed_on) : '—'}.{isAdmin ? ' You can edit rules — saving bumps the version.' : ' Only an admin can edit country rules.'} “Other or not set”: {fmtNum(noCountryQ.data?.meta?.record_count || 0)} companies have no rule or no country.</p>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>Country</th><th>Cold email</th><th>Company address</th><th>Named address</th><th>Note</th><th>Companies · with email</th><th>Reviewed</th>{isAdmin && <th />}</tr></thead>
        <tbody>
          {(q.data?.rows || []).map((r: any) => (
            <tr key={r.id}>
              <td><b>{r.country?.name || '—'}</b>{r.country?.iso_code && <span className="sub-cell">{r.country.iso_code}</span>}</td>
              <td><Pill tone={r.regime === 'consent' ? 'red' : r.regime === 'opt_out' ? 'ok' : r.regime === 'general_only' ? 'gold' : 'grey'}>{enumLabel(enums2Regime(enums), 'country_regime', r.regime)}</Pill></td>
              <td>{permLabel(enums, r.general_ok)}</td><td>{permLabel(enums, r.named_ok)}</td>
              <td className="small">{r.note || '—'}{r.extra_check && <span className="sub-cell">Extra check: {r.extra_check === 'bg_register' ? 'BG register' : r.extra_check}</span>}</td>
              <td>{fmtNum(r.companies_count)} · {fmtNum(r.companies_with_email_count)}</td>
              <td>{fmtDate(r.reviewed_on)}</td>
              {isAdmin && <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditFor(r)}>Edit</button></td>}
            </tr>
          ))}
        </tbody>
      </table></div>
      {editFor && <CountryEdit rule={editFor} onClose={() => setEditFor(null)} onDone={() => { qc.invalidateQueries(); setEditFor(null); }} />}
    </div>
  );
}
const enums2Regime = (e: any) => e;
function permLabel(enums: any, v: string) { return enumLabel(enums, 'address_permission', v); }

function CountryEdit({ rule, onClose, onDone }: { rule: any; onClose: () => void; onDone: () => void }) {
  const { enums } = useEnums(); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const [regime, setRegime] = useState(rule.regime || ''); const [generalOk, setGeneralOk] = useState(rule.general_ok || ''); const [namedOk, setNamedOk] = useState(rule.named_ok || '');
  const [extra, setExtra] = useState(rule.extra_check || ''); const [note, setNote] = useState(rule.note || '');
  const hasBg = rule.country?.iso_code === 'BG';
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setErrs({});
    try {
      const doc = await patchRaw(`/api/crm/v1/country_rules/${rule.id}`, docBody('country_rules', { regime, general_ok: generalOk, named_ok: namedOk, extra_check: extra || null, note }, {}, rule.id));
      toast('ok', 'Country rule saved', `Version ${doc.meta?.version ?? ''}`); onDone();
    } catch (e: any) {
      if (e.status === 403) toast('err', 'Admins only', e.message);
      if (e.fieldErrors) setErrs(e.fieldErrors()); else setErrs({ _general: e.message });
    } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Edit rule — ${rule.country?.name}`} subtitle="Saving sets “reviewed” to today and bumps the directory version.">
      <form onSubmit={save} noValidate>
        {errs._general && <div className="notice notice-red">{errs._general}</div>}
        <Field label="Cold email regime" error={errs.regime}><select value={regime} onChange={e => setRegime(e.target.value)}>{(enums.country_regime || []).map((r: any) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></Field>
        <div className="form-row">
          <Field label="Company address" error={errs.general_ok}><select value={generalOk} onChange={e => setGeneralOk(e.target.value)}>{(enums.address_permission || []).map((r: any) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></Field>
          <Field label="Named address" error={errs.named_ok}><select value={namedOk} onChange={e => setNamedOk(e.target.value)}>{(enums.address_permission || []).map((r: any) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></Field>
        </div>
        <Field label="Extra check" error={errs.extra_check}><select value={extra} onChange={e => setExtra(e.target.value)}><option value="">None</option><option value="bg_register">BG register</option></select></Field>
        <Field label="Note" error={errs.note}><textarea rows={2} value={note} onChange={e => setNote(e.target.value)} /></Field>
        <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}Save rule</button></div>
      </form>
    </Modal>
  );
}

function Suppressions() {
  const { enums } = useEnums(); const qc = useQueryClient();
  const [search, setSearch] = useState(''); const dSearch = useDebounced(search, 300);
  const [showLifted, setShowLifted] = useState(false);
  const [addOpen, setAddOpen] = useState(false); const [liftFor, setLiftFor] = useState<any>(null);
  const params: Record<string, any> = { 'page[size]': 100, ...(showLifted ? {} : { 'filter[active]': 'true' }), ...(dSearch ? { 'filter[q]': dSearch } : {}) };
  const q = useQuery({ queryKey: ['suppressions', params], queryFn: () => getList('/api/crm/v1/suppressions', params) });
  return (
    <div>
      <div className="flex flex-wrap mb10">
        <span className="search-inp">⌕ <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search address or LinkedIn…" aria-label="Search do-not-contact list" /></span>
        <label className="check"><input type="checkbox" checked={showLifted} onChange={e => setShowLifted(e.target.checked)} /> Show lifted</label>
        <span className="grow" />
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}>+ Add</button>
      </div>
      <p className="small muted mb10">Rows are never deleted. A row can only be lifted — by the person themselves, or after a fresh successful check for bounces.</p>
      {q.isLoading ? <Skeleton lines={5} /> : q.error ? <ErrorPanel error={q.error} onRetry={() => q.refetch()} /> : !(q.data?.rows || []).length ? (
        <Empty title="Nothing on the do-not-contact list matches." />
      ) : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Address or LinkedIn</th><th>Reason</th><th>Since</th><th>Who can lift it</th><th>Note</th><th /></tr></thead>
          <tbody>{(q.data?.rows || []).map((s: any) => {
            const reasonOpt = (enums.suppression_reason || []).find((r: any) => r.value === s.reason);
            return (
              <tr key={s.id}>
                <td><b>{s.value}</b><span className="sub-cell">{s.kind === 'linkedin' ? 'LinkedIn profile' : 'Email address'}</span></td>
                <td><Pill tone={s.reason === 'bounce' ? 'red' : 'gold'}>{enumLabel(enums, 'suppression_reason', s.reason)}</Pill></td>
                <td>{fmtDate(s.created_on)}{s.lifted_on && <span className="sub-cell">lifted {fmtDate(s.lifted_on)}</span>}</td>
                <td>{reasonOpt?.lift === 'new_check' ? 'Anyone, after a new check passes' : 'Only the person'}</td>
                <td className="small">{s.note || '—'}{s.lift_note && <span className="sub-cell">Lift: {s.lift_note}</span>}</td>
                <td>{s.active && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLiftFor(s)}>Lift</button>}</td>
              </tr>
            );
          })}</tbody></table></div>
      )}
      {addOpen && <SuppressionAdd onClose={() => setAddOpen(false)} onDone={() => { qc.invalidateQueries(); setAddOpen(false); }} />}
      {liftFor && <SuppressionLift row={liftFor} onClose={() => setLiftFor(null)} onDone={() => { qc.invalidateQueries(); setLiftFor(null); }} />}
    </div>
  );
}

function SuppressionAdd({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { enums } = useEnums(); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const [value, setValue] = useState(''); const [kind, setKind] = useState(''); const [reason, setReason] = useState('objection'); const [note, setNote] = useState('');
  const guessedKind = kind || (value.includes('@') ? 'email' : 'linkedin');
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setErrs({});
    try { await postRaw('/api/crm/v1/suppressions', docBody('suppressions', { value: value.trim(), kind: guessedKind, reason, note })); toast('ok', 'Added to the do-not-contact list'); onDone(); }
    catch (e: any) { if (e.fieldErrors) setErrs(e.fieldErrors()); else setErrs({ _general: e.message }); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Add to do-not-contact list">
      <form onSubmit={save} noValidate>
        {errs._general && <div className="notice notice-red">{errs._general}</div>}
        <Field label="Address or LinkedIn URL" required error={errs.value} hint="The kind is guessed from “@” — override below if needed."><input type="text" value={value} onChange={e => setValue(e.target.value)} placeholder="name@company.example" /></Field>
        <div className="form-row">
          <Field label="Kind"><select value={guessedKind} onChange={e => setKind(e.target.value)}>{(enums.suppression_kind || []).map((k: any) => <option key={k.value} value={k.value}>{k.label}</option>)}</select></Field>
          <Field label="Reason" required error={errs.reason}><select value={reason} onChange={e => setReason(e.target.value)}>{(enums.suppression_reason || []).map((r: any) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></Field>
        </div>
        <Field label="Note" error={errs.note}><textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Replied “no”, 17.12.2026…" /></Field>
        <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}Add</button></div>
      </form>
    </Modal>
  );
}

function SuppressionLift({ row, onClose, onDone }: { row: any; onClose: () => void; onDone: () => void }) {
  const { enums } = useEnums(); const qc = useQueryClient();
  const [note, setNote] = useState(''); const [confirmed, setConfirmed] = useState(false); const [busy, setBusy] = useState(false); const [errs, setErrs] = useState<Record<string, string>>({});
  const reasonOpt = (enums.suppression_reason || []).find((r: any) => r.value === row.reason);
  const isBounce = reasonOpt?.lift === 'new_check';
  const [verified, setVerified] = useState(false);
  const verify = async () => {
    setBusy(true);
    try {
      const list = await getList('/api/crm/v1/emails', { 'filter[q]': row.value, 'page[size]': 5 });
      const em = list.rows.find((e: any) => e.address?.toLowerCase() === String(row.value).toLowerCase());
      if (!em) { toast('info', 'No email row found for this address to verify'); setBusy(false); return; }
      const doc = await postRaw(`/api/crm/v1/emails/${em.id}/verify`, {});
      const okRes = doc.data?.attributes?.verification_result === 'deliverable';
      setVerified(okRes); toast(okRes ? 'ok' : 'info', okRes ? 'Address verifies now — you can lift' : 'Address still does not verify', doc.data?.attributes?.verification_result || '');
      qc.invalidateQueries({ queryKey: ['suppressions'] });
    } catch (e: any) { toast('err', 'Verify failed', e.message); } finally { setBusy(false); }
  };
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setErrs({});
    try {
      await postRaw(`/api/crm/v1/suppressions/${row.id}/lift`, docBody('suppressions', { note, ...(isBounce ? {} : { confirmed_by_person: confirmed }) }, {}, row.id));
      toast('ok', 'Lifted from the do-not-contact list'); onDone();
    } catch (e: any) { if (e.fieldErrors) setErrs(e.fieldErrors()); else if (e.code === 'needs_new_check') setErrs({ _general: 'Run Verify first — a bounce can only be lifted after a fresh successful check.' }); else setErrs({ _general: e.message }); }
    finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Lift from do-not-contact list" subtitle={row.value}>
      <form onSubmit={save} noValidate>
        {errs._general && <div className="notice notice-red">{errs._general}</div>}
        {errs.note && <div className="notice notice-red">{errs.note}</div>}
        {isBounce ? (
          <div className="notice notice-grey"><span><b>Bounced.</b> Verify the address first — lifting needs a fresh successful check.{verified ? ' ✓ Verified.' : ''}</span>
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={verify} disabled={busy}>Verify</button></div>
        ) : (
          <label className="check mb10"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> The person asked us themselves</label>
        )}
        <Field label="Note" required error={errs.note}><textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="How it was lifted…" /></Field>
        <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}Lift</button></div>
      </form>
    </Modal>
  );
}

function DataRequests() {
  const { enums } = useEnums(); const qc = useQueryClient();
  const [addOpen, setAddOpen] = useState(false); const [answerFor, setAnswerFor] = useState<any>(null);
  const q = useQuery({ queryKey: ['data-requests'], queryFn: () => getList('/api/crm/v1/data_requests', { 'page[size]': 100 }) });
  return (
    <div>
      <div className="flex mb10"><span className="grow" /><button type="button" className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}>+ Add request</button></div>
      <p className="small muted mb10">No person names here on purpose — the request log must not become a second copy of personal data. A request is due one month after it was received.</p>
      {q.isLoading ? <Skeleton lines={5} /> : q.error ? <ErrorPanel error={q.error} onRetry={() => q.refetch()} /> : !(q.data?.rows || []).length ? (
        <Empty title="No data requests yet." />
      ) : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Request #</th><th>Kind</th><th>Channel</th><th>Received</th><th>Due</th><th>Status</th><th>What was done</th><th /></tr></thead>
          <tbody>{(q.data?.rows || []).map((r: any) => (
            <tr key={r.id}>
              <td>{r.subject_ref || `#${r.id}`}</td>
              <td><Pill tone={r.kind === 'erase' ? 'red' : 'blue'}>{enumLabel(enums, 'data_request_kind', r.kind)}</Pill></td>
              <td>{enumLabel(enums, 'data_request_channel', r.channel)}</td>
              <td>{fmtDate(r.received_on)}</td>
              <td>{fmtDate(r.due_on)}{r.status === 'open' && r.days_left != null && <span className="sub-cell" style={{ color: r.days_left <= 7 ? 'var(--red)' : undefined, fontWeight: r.days_left <= 7 ? 700 : 400 }}>{r.days_left} days left</span>}</td>
              <td><Pill tone={r.status === 'answered' ? 'ok' : 'gold'}>{r.status === 'answered' ? 'Answered' : 'Open'}</Pill>{r.answered_on && <span className="sub-cell">{fmtDate(r.answered_on)}</span>}</td>
              <td className="small">{r.actions_taken || <span className="muted">—</span>}</td>
              <td>{r.status === 'open' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAnswerFor(r)}>Mark answered</button>}</td>
            </tr>
          ))}</tbody></table></div>
      )}
      {addOpen && <DataRequestAdd onClose={() => setAddOpen(false)} onDone={() => { qc.invalidateQueries(); setAddOpen(false); }} />}
      {answerFor && <DataRequestAnswer req={answerFor} onClose={() => setAnswerFor(null)} onDone={() => { qc.invalidateQueries(); setAnswerFor(null); }} />}
    </div>
  );
}

function DataRequestAdd({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { enums, today } = useEnums(); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState('object'); const [channel, setChannel] = useState('email'); const [received, setReceived] = useState(today || new Date().toISOString().slice(0, 10)); const [actions, setActions] = useState('');
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setErrs({});
    try { await postRaw('/api/crm/v1/data_requests', docBody('data_requests', { kind, channel, received_on: received, actions_taken: actions || undefined })); toast('ok', 'Request logged — due in one month'); onDone(); }
    catch (e: any) { if (e.fieldErrors) setErrs(e.fieldErrors()); else setErrs({ _general: e.message }); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Add data request" subtitle="The person is not named in the log — link them only from their card if needed.">
      <form onSubmit={save} noValidate>
        {errs._general && <div className="notice notice-red">{errs._general}</div>}
        <div className="form-row">
          <Field label="Kind" required><select value={kind} onChange={e => setKind(e.target.value)}>{(enums.data_request_kind || []).map((k: any) => <option key={k.value} value={k.value}>{k.label}</option>)}</select></Field>
          <Field label="Channel" required><select value={channel} onChange={e => setChannel(e.target.value)}>{(enums.data_request_channel || []).map((c: any) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Field>
        </div>
        <Field label="Received on" required error={errs.received_on}><input type="date" value={received} onChange={e => setReceived(e.target.value)} /></Field>
        <Field label="Actions taken (so far)"><textarea rows={2} value={actions} onChange={e => setActions(e.target.value)} /></Field>
        <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}Add request</button></div>
      </form>
    </Modal>
  );
}

function DataRequestAnswer({ req, onClose, onDone }: { req: any; onClose: () => void; onDone: () => void }) {
  const [actions, setActions] = useState(''); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setErrs({});
    try { await patchRaw(`/api/crm/v1/data_requests/${req.id}`, docBody('data_requests', { status: 'answered', actions_taken: actions }, {}, req.id)); toast('ok', 'Marked answered'); onDone(); }
    catch (e: any) { if (e.fieldErrors) setErrs(e.fieldErrors()); else setErrs({ _general: e.message }); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Mark answered — ${req.subject_ref || '#' + req.id}`} subtitle={`Due ${fmtDate(req.due_on)}`}>
      <form onSubmit={save} noValidate>
        {errs._general && <div className="notice notice-red">{errs._general}</div>}
        <Field label="What was done" required error={errs.actions_taken}><textarea rows={3} value={actions} onChange={e => setActions(e.target.value)} placeholder="Added the address to the do-not-contact list. Answered the same day." /></Field>
        <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}Mark answered</button></div>
      </form>
    </Modal>
  );
}
