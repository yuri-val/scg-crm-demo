import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiFetch, docBody, flattenDoc, getList, getOne, patchRaw, postRaw, qs } from '../api';
import { EraseDialog, LogDialog, PersonDialog, PlanStepDialog, SnoozeDialog, StatusDialog } from '../dialogs';
import { Avatar, Empty, ErrorPanel, Field, Modal, Pill, Skeleton, enumLabel, errText, fmtDate, fmtDateShort, fmtDateTime, fmtDateWeekday, relTime, statusTone, stepTone, toast, useEnums } from '../ui';
import { ArrowRightLeft, AtSign, CalendarDays, Download, Mail, MessagesSquare, Phone } from 'lucide-react';

const STAGES = [
  { key: 'planned_for_contact', label: 'Planned' }, { key: 'contact_attempted', label: 'Attempted' }, { key: 'interested', label: 'Interested' },
  { key: 'demo_requested', label: 'Demo' }, { key: 'negotiations', label: 'Negotiations' }, { key: 'client', label: 'Client' },
];
const J_ICON: Record<string, any> = { comment: <MessagesSquare size={17} />, call: <Phone size={17} />, email: <Mail size={17} />, linkedin: <AtSign size={17} />, meeting: <CalendarDays size={17} />, status_change: <ArrowRightLeft size={17} />, export: <Download size={17} /> };
const REGIME_HINT: Record<string, string> = {
  consent: 'Consent required for cold email — use LinkedIn by hand or wait for consent.',
  general_only: 'Campaigns go to the company address only.',
  on_hold: 'This country is on hold for campaigns.',
  not_researched: 'Country rule not researched yet — this company will not be exported.',
  country_not_set: 'No country set — this company will not be exported. Fill in the country.',
};

export default function CompanyCard({ user }: { user: any }) {
  const { id } = useParams(); const navigate = useNavigate(); const { enums, today: serverToday } = useEnums(); const qc = useQueryClient();
  const [tab, setTab] = useState<'info' | 'contacts' | 'people'>('info');
  const [statusOpen, setStatusOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [snoozeFor, setSnoozeFor] = useState<any>(null);
  const [personOpen, setPersonOpen] = useState(false);
  const [editPerson, setEditPerson] = useState<any>(null);
  const [eraseFor, setEraseFor] = useState<any>(null);
  const [jKind, setJKind] = useState(''); const [jPerson, setJPerson] = useState(''); const [jPage, setJPage] = useState(1);

  const compQ = useQuery({
    queryKey: ['company', id], queryFn: () => getOne(`/api/crm/v1/companies/${id}`, { include: 'owner,country,city,company_types' }),
    retry: false,
  });
  const company: any = compQ.data;
  const peopleQ = useQuery({ queryKey: ['company-people', id], queryFn: () => getList(`/api/crm/v1/companies/${id}/people`, { include: 'emails', 'page[size]': 100 }) });
  const generalEmailsQ = useQuery({ queryKey: ['company-general-emails', id], queryFn: () => getList('/api/crm/v1/emails', { 'filter[company]': id, 'filter[person]': 'none', 'page[size]': 50 }) });
  const remindersQ = useQuery({ queryKey: ['company-reminders', id], queryFn: () => getList(`/api/crm/v1/companies/${id}/reminders`, { 'filter[state]': 'open', 'page[size]': 20 }) });
  const journalParams = useMemo(() => ({ 'filter[company]': id!, ...(jKind ? { 'filter[kind]': jKind } : {}), ...(jPerson ? { 'filter[person]': jPerson } : {}), include: 'author,person', 'page[size]': 15, 'page[number]': jPage }), [id, jKind, jPerson, jPage]);
  const journalQ = useQuery({ queryKey: ['company-journal', journalParams], queryFn: () => getList('/api/crm/v1/interactions', journalParams) });
  const usersQ = useQuery({ queryKey: ['users'], queryFn: () => getList('/api/crm/v1/users', { 'page[size]': 50 }) });
  const countriesQ = useQuery({ queryKey: ['countries-all'], queryFn: () => getList('/api/crm/v1/countries', { 'page[size]': 100, sort: 'name' }) });

  const people = peopleQ.data?.rows || [];
  const openReminder = (remindersQ.data?.rows || [])[0];

  if (compQ.isLoading) return <div className="panel"><Skeleton lines={8} /></div>;
  if (compQ.error) {
    const code = (compQ.error as ApiError).code; const status = (compQ.error as ApiError).status;
    return (
      <div className="panel">
        <button type="button" className="btn btn-ghost btn-sm mb10" onClick={() => navigate('/companies')}>← Companies</button>
        {status === 404 || code === 'not_found' ? (
          <Empty title="This company is not in the CRM." action={<Link className="btn btn-primary btn-sm" to="/companies">Back to companies</Link>} />
        ) : <ErrorPanel error={compQ.error} onRetry={() => compQ.refetch()} />}
      </div>
    );
  }
  if (!company) return null;

  const stageIdx = STAGES.findIndex(s => s.key === company.client_status);
  const isClosedStatus = stageIdx === -1;
  const doneReminder = async (r: any) => {
    try {
      const doc = await patchRaw(`/api/crm/v1/reminders/${r.id}`, docBody('reminders', { done: true }, {}, r.id));
      qc.invalidateQueries();
      if (doc.meta?.ask_next_step) setPlanOpen(true); else toast('ok', 'Done');
    } catch (e: any) { toast('err', 'Could not mark done', errText(e)); }
  };

  return (
    <div>
      <div className="flex flex-wrap mb10">
        <button type="button" className="crumb-back" aria-label="Back to companies" onClick={() => navigate('/companies')}>←</button>
        <span className="muted small">Companies / <b style={{ color: 'var(--ink)' }}>{company.name}</b></span>
        <span className="grow" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLogOpen(true)}>+ Log activity</button>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setStatusOpen(true)}>Change status</button>
      </div>

      <div className="panel">
        <div className="flex flex-wrap" style={{ alignItems: 'flex-start' }}>
          <div className="grow" style={{ minWidth: 260 }}>
            <h1 style={{ fontSize: 30, fontWeight: 300 }}>{company.name}</h1>
            <p className="muted small mt8">
              {(company.company_types || []).map((t: any) => t.name).join(' · ') || '—'}{company.city?.name || company.country?.name ? ` · ${[company.city?.name, company.country?.name].filter(Boolean).join(', ')}` : ''}
              {' · '}Source: {enumLabel(enums, 'crm_source', company.crm_source)}
            </p>
            <div className="flex flex-wrap mt8">
              <label className="switch small"><input type="checkbox" checked={!!company.include_in_campaigns} onChange={async e => {
                try { await patchRaw(`/api/crm/v1/companies/${company.id}`, docBody('companies', { include_in_campaigns: e.target.checked }, {}, company.id)); qc.invalidateQueries(); toast('ok', e.target.checked ? 'Included in campaigns' : 'Excluded from campaigns'); }
                catch (err: any) { toast('err', 'Could not update', errText(err)); }
              }} /> Include in campaigns</label>
              {(company.tags || []).map((t: string) => <span key={t} className="tag-chip">{t}</span>)}
            </div>
          </div>
          <div style={{ minWidth: 240 }}>
            {!isClosedStatus ? (
              <div className="path" aria-label={`Status path, current ${enumLabel(enums, 'client_status', company.client_status)}`}>
                {STAGES.map((s, i) => (
                  <React.Fragment key={s.key}>
                    {i > 0 && <span className={`path-line ${i <= stageIdx ? 'done' : ''}`} />}
                    <span className={`path-step ${i < stageIdx ? 'done' : i === stageIdx ? 'current' : ''}`}><span className="pdot">{i < stageIdx ? '✓' : i === stageIdx ? '●' : i + 1}</span>{s.label}</span>
                  </React.Fragment>
                ))}
              </div>
            ) : (
              <Pill tone={statusTone(company.client_status)}>{enumLabel(enums, 'client_status', company.client_status)}</Pill>
            )}
            <div className="small muted mt8">Status: <b style={{ color: 'var(--ink)' }}>{enumLabel(enums, 'client_status', company.client_status)}</b></div>
          </div>
        </div>

        <div className="flex flex-wrap mt14" style={{ gap: 16, alignItems: 'center' }}>
          <span className="small">Owner: <b>{company.owner?.name || 'None'}</b></span>
          <select className="inp" style={{ width: 190 }} aria-label="Change owner" value={company._owner_id || ''} onChange={async e => {
            const v = e.target.value || null;
            try { await patchRaw(`/api/crm/v1/companies/${company.id}`, docBody('companies', {}, { owner: v }, company.id)); qc.invalidateQueries(); toast('ok', 'Owner updated'); }
            catch (err: any) { toast('err', 'Could not change owner', errText(err)); }
          }}>
            <option value="">No owner</option>
            {(usersQ.data?.rows || []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <span className="small muted">Last touch: {relTime(company.last_touch_at, serverToday || undefined)}{company.last_touch_at ? ` · ${fmtDate(company.last_touch_at.slice(0, 10))}` : ''}</span>
          <span className="small muted">People: {company.people_count ?? people.length}</span>
        </div>

        {REGIME_HINT[company.campaign_regime] && company.country && (
          <div className="notice notice-gold mt14"><span>{company.country.name}: {REGIME_HINT[company.campaign_regime]}</span></div>
        )}
        {!company.country && <div className="notice notice-red mt14"><span><b>No country set.</b> This company will not be exported to campaigns until the country is filled in.</span></div>}

        <div className="notice notice-grey mt14" style={{ justifyContent: 'space-between' }}>
          {openReminder ? (
            <>
              <span><Pill tone={stepTone(openReminder.due_state)}>{enumLabel(enums, 'next_step_state', openReminder.due_state)}</Pill>{' '}
                <b>{openReminder.text}</b> — {fmtDateWeekday(openReminder.due_on)}{openReminder.kind === 'come_back' ? ' · come back' : ''}</span>
              <span className="flex">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSnoozeFor(openReminder)}>Snooze</button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => doneReminder(openReminder)}>Done</button>
              </span>
            </>
          ) : (
            <>
              <span><b>Next step:</b> none planned.</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPlanOpen(true)}>Plan next step</button>
            </>
          )}
        </div>
      </div>

      <div className="two-col mt14">
        <div className="panel">
          <div className="tabs" role="tablist">
            <button type="button" role="tab" className={tab === 'info' ? 'on' : ''} onClick={() => setTab('info')}>General info</button>
            <button type="button" role="tab" className={tab === 'contacts' ? 'on' : ''} onClick={() => setTab('contacts')}>General contacts</button>
            <button type="button" role="tab" className={tab === 'people' ? 'on' : ''} onClick={() => setTab('people')}>People ({people.length})</button>
          </div>
          {tab === 'info' && <GeneralInfo company={company} users={usersQ.data?.rows || []} onSaved={() => qc.invalidateQueries()} />}
          {tab === 'contacts' && <GeneralContacts company={company} emails={generalEmailsQ.data?.rows || []} loading={generalEmailsQ.isLoading} onChanged={() => qc.invalidateQueries()} />}
          {tab === 'people' && (
            <PeopleTab people={people} loading={peopleQ.isLoading} onAdd={() => setPersonOpen(true)} onEdit={p => setEditPerson(p)} onErase={p => setEraseFor(p)} onChanged={() => qc.invalidateQueries()} />
          )}
        </div>

        <div className="panel">
          <div className="flex flex-wrap mb10"><h2>Journal</h2><span className="grow" /><button type="button" className="btn btn-primary btn-sm" onClick={() => setLogOpen(true)}>+ Log</button></div>
          <div className="flex flex-wrap mb10">
            <select className="inp" style={{ width: 150 }} aria-label="Filter journal by type" value={jKind} onChange={e => { setJKind(e.target.value); setJPage(1); }}>
              <option value="">All types</option>
              {(enums.interaction_kind || []).map((k: any) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
            <select className="inp" style={{ width: 160 }} aria-label="Filter journal by person" value={jPerson} onChange={e => { setJPerson(e.target.value); setJPage(1); }}>
              <option value="">Everyone</option>
              {people.map((p: any) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
          </div>
          {journalQ.isLoading ? <Skeleton lines={5} /> : journalQ.error ? <ErrorPanel error={journalQ.error} onRetry={() => journalQ.refetch()} /> : !(journalQ.data?.rows || []).length ? (
            <Empty title="No journal entries yet. Log the first call, email or comment." />
          ) : (
            <>
              {(journalQ.data?.rows || []).map((j: any) => <JournalItem key={j.id} j={j} enums={enums} />)}
              {(journalQ.data?.meta?.page_count || 1) > 1 && (
                <div className="flex mt14">
                  <button type="button" className="btn btn-ghost btn-sm" disabled={jPage <= 1} onClick={() => setJPage(jPage - 1)}>← Newer</button>
                  <span className="small muted">Page {jPage} of {journalQ.data?.meta?.page_count}</span>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={jPage >= (journalQ.data?.meta?.page_count || 1)} onClick={() => setJPage(jPage + 1)}>Older →</button>
                </div>
              )}
            </>
          )}
          <button type="button" className="btn btn-ghost btn-sm mt14" onClick={() => setLogOpen(true)}>Log activity…</button>
        </div>
      </div>

      {statusOpen && <StatusDialog company={company} people={people} onClose={() => setStatusOpen(false)} />}
      {logOpen && <LogDialog open onClose={() => setLogOpen(false)} companyId={company.id} companyName={company.name} people={people} askNextStep />}
      {planOpen && <PlanStepDialog open onClose={() => setPlanOpen(false)} companyId={company.id} companyName={company.name} />}
      {snoozeFor && <SnoozeDialog reminder={snoozeFor} onClose={() => setSnoozeFor(null)} />}
      {(personOpen || editPerson) && (
        <PersonDialog open onClose={() => { setPersonOpen(false); setEditPerson(null); }} company={company} person={editPerson || undefined} onDone={() => { qc.invalidateQueries(); setTab('people'); }} />
      )}
      {eraseFor && <EraseDialog person={eraseFor} onClose={() => setEraseFor(null)} onDone={() => qc.invalidateQueries()} />}
    </div>
  );
}

function JournalItem({ j, enums }: { j: any; enums: any }) {
  const { today: serverToday } = useEnums();
  const kindLabel = enumLabel(enums, 'interaction_kind', j.kind);
  const outcomeLabel = j.kind === 'call' ? enumLabel(enums, 'call_outcome', j.outcome) : j.kind === 'meeting' ? enumLabel(enums, 'meeting_outcome', j.outcome) : j.outcome;
  return (
    <div className="j-item">
      <span className="j-ico" aria-hidden>{J_ICON[j.kind] || <MessagesSquare size={17} />}</span>
      <div className="j-body">
        <div className="j-meta">
          <b style={{ color: 'var(--ink)' }}>{kindLabel}</b>
          {j.direction ? ` · ${j.direction === 'in' ? 'In — they contacted us' : 'Out — we contacted them'}` : ''}
          {' · '}{j.author?.name || 'System'}{j.person ? ` · ${j.person.full_name}` : ''}
          {' · '}<span title={fmtDateTime(j.occurred_at)}>{relTime(j.occurred_at, serverToday || undefined)} · {fmtDateTime(j.occurred_at)}</span>
        </div>
        {j.kind === 'status_change' && <div className="j-text">{j.status_from ? `${enumLabel(enums, 'client_status', j.status_from)} → ` : ''}{j.status_to ? enumLabel(enums, 'client_status', j.status_to) : ''}{j.reason ? ` · ${enumLabel(enums, 'status_reason', j.reason)}` : ''}</div>}
        {j.text && <div className="j-text">{j.text}</div>}
        {j.outcome && j.kind !== 'status_change' && <div className="j-outcome"><Pill tone="blue">{outcomeLabel}</Pill></div>}
      </div>
    </div>
  );
}

function GeneralInfo({ company, users, onSaved }: { company: any; users: any[]; onSaved: () => void }) {
  const { enums, today: serverToday } = useEnums();
  const [name, setName] = useState(company.name || ''); const [shortName, setShortName] = useState(company.short_name || '');
  const [countryId, setCountryId] = useState(company._country_id || ''); const [cityId, setCityId] = useState(company._city_id || '');
  const [source, setSource] = useState(company.crm_source || ''); const [note, setNote] = useState(company.crm_note || '');
  const [tags, setTags] = useState((company.tags || []).join(', '));
  const [typeIds, setTypeIds] = useState<string[]>(company._company_types_ids || (company.company_types || []).map((t: any) => t.id));
  const { errs, apply, setErrs } = (window as any).__noop || { errs: {}, apply: () => ({}), setErrs: () => {} };
  const [localErrs, setLocalErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const countriesQ = useQuery({ queryKey: ['countries-all'], queryFn: () => getList('/api/crm/v1/countries', { 'page[size]': 100, sort: 'name' }) });
  const citiesQ = useQuery({ queryKey: ['cities-for', countryId], enabled: !!countryId, queryFn: () => getList('/api/crm/v1/cities', { 'filter[country]': countryId, 'page[size]': 200, sort: 'name' }) });
  const typesQ = useQuery({ queryKey: ['company-types'], queryFn: () => getList('/api/crm/v1/company_types', { 'page[size]': 50 }) });
  const prevCountry = React.useRef(countryId);
  useEffect(() => { if (prevCountry.current !== countryId) { setCityId(''); prevCountry.current = countryId; } }, [countryId]);
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setLocalErrs({});
    try {
      await patchRaw(`/api/crm/v1/companies/${company.id}`, docBody('companies',
        { name, short_name: shortName || undefined, crm_source: source || undefined, crm_note: note, tags: tags.split(',').map((t: string) => t.trim()).filter(Boolean) },
        { country: countryId || null, ...(cityId ? { city: cityId } : { city: null }), company_types: typeIds }, company.id));
      toast('ok', 'Company saved'); onSaved();
    } catch (e: any) { if (e instanceof ApiError) setLocalErrs(e.fieldErrors()); else setLocalErrs({ _general: errText(e) }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} noValidate>
      {localErrs._general && <div className="notice notice-red">{localErrs._general}</div>}
      <div className="form-row">
        <Field label="Name" required error={localErrs.name}><input type="text" value={name} onChange={e => setName(e.target.value)} /></Field>
        <Field label="Short name" error={localErrs.short_name}><input type="text" value={shortName} onChange={e => setShortName(e.target.value)} /></Field>
      </div>
      <Field label="Company types" error={localErrs.company_types}>
        <div className="flex flex-wrap">
          {(typesQ.data?.rows || []).map((t: any) => (
            <label key={t.id} className="check"><input type="checkbox" checked={typeIds.includes(String(t.id))} onChange={e => setTypeIds(e.target.checked ? [...typeIds, String(t.id)] : typeIds.filter(x => x !== String(t.id)))} />{t.name}</label>
          ))}
        </div>
      </Field>
      <div className="form-row">
        <Field label="Country" error={localErrs.country}>
          <select value={countryId} onChange={e => setCountryId(e.target.value)}>
            <option value="">No country</option>
            {(countriesQ.data?.rows || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="City" error={localErrs.city} hint={countryId ? 'Cities are filtered by country.' : 'Pick a country first.'}>
          <select value={cityId} onChange={e => setCityId(e.target.value)} disabled={!countryId}>
            <option value="">No city</option>
            {(citiesQ.data?.rows || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
      </div>
      <div className="form-row">
        <Field label="Source" error={localErrs.crm_source}>
          <select value={source} onChange={e => setSource(e.target.value)}>
            {(enums.crm_source || []).map((s: any) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Tags (comma separated)" error={localErrs.tags}><input type="text" value={tags} onChange={e => setTags(e.target.value)} placeholder="OLD_TG_CRM" /></Field>
      </div>
      <Field label="Company comment" error={localErrs.crm_note}><textarea rows={3} value={note} onChange={e => setNote(e.target.value)} /></Field>
      <p className="small muted">Owner is changed in the header above. Status is changed with “Change status”.</p>
      <div className="modal-actions" style={{ justifyContent: 'flex-start' }}>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}Save</button>
      </div>
    </form>
  );
}

function emailBadges(e: any, enums: any): { tone: string; label: string }[] {
  const out: { tone: string; label: string }[] = [];
  if (e.primary) out.push({ tone: 'blue', label: 'Primary' });
  if (e.role_address) out.push({ tone: 'grey', label: 'Role address' });
  if (e.free_mail) out.push({ tone: 'grey', label: 'Free mail' });
  if (!e.domain_has_mx) out.push({ tone: 'red', label: 'No mail server' });
  if (e.suppressed) out.push({ tone: 'gold', label: 'On do-not-contact list' });
  if (e.needs_split) out.push({ tone: 'red', label: 'Needs split' });
  if (!e.verification_result) out.push({ tone: 'grey', label: 'Not verified' });
  else if (e.verification_result === 'deliverable') out.push({ tone: 'ok', label: `Verified ${e.verified_on ? fmtDate(e.verified_on) : ''}`.trim() });
  else out.push({ tone: e.verification_result === 'undeliverable' ? 'red' : 'gold', label: `${enumLabel(enums, 'verification_result', e.verification_result)}${e.verified_on ? ' · ' + fmtDate(e.verified_on) : ''}` });
  return out;
}

function GeneralContacts({ company, emails, loading, onChanged }: { company: any; emails: any[]; loading: boolean; onChanged: () => void }) {
  const { enums, today: serverToday } = useEnums(); const qc = useQueryClient();
  const [addr, setAddr] = useState(''); const [kind, setKind] = useState('general'); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<any>, okMsg: string) => { try { await fn(); toast('ok', okMsg); qc.invalidateQueries(); onChanged(); } catch (e: any) { toast('err', 'Could not do that', errText(e)); } };
  const add = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setErrs({});
    try { await postRaw('/api/crm/v1/emails', docBody('emails', { address: addr.trim(), kind, primary: emails.length === 0 }, { company: company.id })); setAddr(''); toast('ok', 'Address added'); qc.invalidateQueries(); onChanged(); }
    catch (e: any) { if (e instanceof ApiError) setErrs(e.fieldErrors()); else setErrs({ _general: errText(e) }); } finally { setBusy(false); }
  };
  return (
    <div>
      <dl className="kv mb10">
        <dt>Website</dt><dd>{company.site ? <a href={company.site} target="_blank" rel="noreferrer">{company.site}</a> : '—'}</dd>
        <dt>Phones</dt><dd>{(company.phones || []).length ? company.phones.join(', ') : '—'}</dd>
        <dt>Address</dt><dd>{company.address || '—'}</dd>
      </dl>
      <h3 style={{ fontSize: 15, margin: '14px 0 8px' }}>Company addresses</h3>
      {loading ? <Skeleton lines={3} /> : emails.length === 0 ? <Empty title="No company addresses yet. Add the general inbox below." /> : emails.map((e: any) => (
        <div key={e.id} className="rem-row">
          <div className="rem-main">
            <b>{e.address}</b>{e.kind === 'general' ? <span className="muted"> · company</span> : <span className="muted"> · named</span>}
            <div className="flex flex-wrap mt8">{emailBadges(e, enums).map((b, i) => <Pill key={i} tone={b.tone}>{b.label}</Pill>)}</div>
            {e.needs_split && <div className="notice notice-gold mt8">This field contains several addresses. Split them into separate rows.</div>}
          </div>
          <div className="rem-actions">
            {!e.primary && <button type="button" className="btn btn-ghost btn-sm" onClick={() => act(() => patchRaw(`/api/crm/v1/emails/${e.id}`, docBody('emails', { primary: true }, {}, e.id)), 'Made primary')}>Make primary</button>}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => act(() => postRaw(`/api/crm/v1/emails/${e.id}/verify`, {}), 'Address checked')}>Verify</button>
            {e.needs_split && <button type="button" className="btn btn-ghost btn-sm" onClick={() => act(() => postRaw(`/api/crm/v1/emails/${e.id}/split`, {}), 'Split done')}>Split</button>}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (confirm(`Remove ${e.address}?`)) act(() => apiFetch(`/api/crm/v1/emails/${e.id}`, { method: 'DELETE' }), 'Address removed'); }}>Remove</button>
          </div>
        </div>
      ))}
      <form onSubmit={add} className="inline-form mt14" noValidate>
        {errs._general && <div className="notice notice-red" style={{ flexBasis: '100%' }}>{errs._general}</div>}
        <Field label="New address" error={errs.address}><input type="text" value={addr} onChange={e => setAddr(e.target.value)} placeholder="crew@company.example" /></Field>
        <Field label="Type"><select value={kind} onChange={e => setKind(e.target.value)}>{(enums.email_kind || []).map((k: any) => <option key={k.value} value={k.value}>{k.label}</option>)}</select></Field>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy && <span className="spinner" />}Add</button>
      </form>
    </div>
  );
}

function PeopleTab({ people, loading, onAdd, onEdit, onErase, onChanged }: { people: any[]; loading: boolean; onAdd: () => void; onEdit: (p: any) => void; onErase: (p: any) => void; onChanged: () => void }) {
  const { enums, today: serverToday } = useEnums(); const qc = useQueryClient();
  const markNotice = async (p: any) => {
    try { await patchRaw(`/api/crm/v1/people/${p.id}`, docBody('people', { notice_sent_on: new Date().toISOString().slice(0, 10) }, {}, p.id)); toast('ok', 'Notice marked as sent'); qc.invalidateQueries(); onChanged(); }
    catch (e: any) { toast('err', 'Could not mark notice sent', errText(e)); }
  };
  const contactTone = (p: any) => p.contact_status === 'do_not_write' ? 'gold' : p.contact_status === 'bounced' ? 'red' : 'ok';
  const noticeTone = (s: string) => s === 'sent' ? 'ok' : s === 'overdue' ? 'red' : s === 'due' ? 'gold' : 'grey';
  if (loading) return <Skeleton lines={5} />;
  return (
    <div>
      <div className="flex mb10"><span className="grow" /><button type="button" className="btn btn-primary btn-sm" onClick={onAdd}>+ Add person</button></div>
      {people.length === 0 ? <Empty title="No people yet. Add the first contact — email is optional, source and basis are not." action={<button type="button" className="btn btn-primary btn-sm" onClick={onAdd}>Add person</button>} /> : (
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Person</th><th>Email · phone</th><th>Source · basis</th><th>Contact status</th><th>First-contact notice</th><th /></tr></thead>
          <tbody>
            {people.map((p: any) => {
              const caps = [p.no_email && 'no email', p.no_phone && 'no phone', p.no_linkedin && 'no LinkedIn'].filter(Boolean).join(' · ');
              return (
                <tr key={p.id}>
                  <td><span className="flex"><Avatar name={p.full_name} size={32} /><span><b>{p.full_name}</b><span className="sub-cell">{[p.position, enumLabel(enums, 'role_in_decision', p.role_in_decision, '')].filter(Boolean).join(' · ')}</span></span></span></td>
                  <td>{p.primary_email || <span className="muted">no email</span>}{p.phone ? <span className="sub-cell">{p.phone}</span> : null}{caps && <span className="sub-cell">Do not contact via: {caps}</span>}</td>
                  <td>{enumLabel(enums, 'person_source', p.source)}<span className="sub-cell">{fmtDate(p.collected_on)} · {enumLabel(enums, 'legal_basis', p.legal_basis)}</span></td>
                  <td><Pill tone={contactTone(p)}>{enumLabel(enums, 'contact_status', p.contact_status)}</Pill>{p.suppressed && <span className="sub-cell" style={{ color: 'var(--gold-text)', fontWeight: 600 }}>On do-not-contact list</span>}<span className="sub-cell">Last in {relTime(p.last_inbound_at)} · out {relTime(p.last_outbound_at)}</span></td>
                  <td><Pill tone={noticeTone(p.notice_state)}>{p.notice_state === 'sent' ? 'Sent' : p.notice_state === 'due' ? 'Due' : p.notice_state === 'overdue' ? 'Overdue' : 'Not needed'}</Pill>{p.notice_due_on && p.notice_state !== 'sent' && p.notice_state !== 'not_needed' && <span className="sub-cell">by {fmtDate(p.notice_due_on)}</span>}</td>
                  <td><div className="flex flex-wrap">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEdit(p)}>Edit</button>
                    {p.notice_state !== 'sent' && p.notice_state !== 'not_needed' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => markNotice(p)}>Mark notice sent</button>}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => onErase(p)}>Delete on request</button>
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      )}
    </div>
  );
}
