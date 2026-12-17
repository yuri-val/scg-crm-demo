import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ApiError, apiFetch, docBody, getList, patchRaw, postRaw, qs } from './api';
import { Avatar, Field, Modal, addDays, addMonths, enumLabel, errText, fmtDate, toast, todayLocal, useDebounced, useEnums } from './ui';

// ---------------- shared error state ----------------
const useFieldErrors = () => {
  const [errs, setErrs] = useState<Record<string, string>>({});
  const apply = (e: any) => {
    if (e instanceof ApiError) { const fe = e.fieldErrors(); setErrs(fe); return fe; }
    setErrs({ _general: errText(e) }); return { _general: errText(e) };
  };
  return { errs, setErrs, apply };
};
const GeneralError = ({ errs }: { errs: Record<string, string> }) => errs._general ? <div className="notice notice-red" role="alert">{errs._general}</div> : null;

// ---------------- Plan next step ----------------
export function PlanStepDialog({ open, onClose, companyId, companyName, personId, presetText, initialDate, onDone }: {
  open: boolean; onClose: () => void; companyId?: string; companyName?: string; personId?: string; presetText?: string; initialDate?: string; onDone?: () => void;
}) {
  const { enums, today } = useEnums(); const qc = useQueryClient();
  const { errs, apply, setErrs } = useFieldErrors();
  const [due, setDue] = useState(''); const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setDue(initialDate || addDays(today || todayLocal(), 3)); setText(presetText || ''); setErrs({}); } }, [open]);
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); if (!companyId) return; setBusy(true);
    try {
      await postRaw('/api/crm/v1/reminders', docBody('reminders', { due_on: due, text, kind: 'next_step' }, { company: companyId, ...(personId ? { person: personId } : {}) }));
      toast('ok', 'Next step planned', `${fmtDate(due)}${text ? ' · ' + text : ''}`);
      qc.invalidateQueries(); onDone?.(); onClose();
    } catch (e) { apply(e); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Plan next step" subtitle={companyName}>
      <form onSubmit={save} noValidate>
        <GeneralError errs={errs} />
        <Field label="Date" required error={errs.due_on}><input type="date" value={due} onChange={e => setDue(e.target.value)} /></Field>
        <Field label="What to do" error={errs.text}><textarea rows={3} value={text} onChange={e => setText(e.target.value)} placeholder="Call back about the demo…" /></Field>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <span className="spinner" /> : null}Save step</button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Snooze ----------------
export function SnoozeDialog({ reminder, onClose, onDone }: { reminder: any; onClose: () => void; onDone?: () => void }) {
  const { today } = useEnums(); const qc = useQueryClient(); const { errs, apply } = useFieldErrors();
  const base = today || todayLocal();
  const [date, setDate] = useState(addDays(base, 1)); const [busy, setBusy] = useState(false);
  const presets = [{ label: '+1 day', value: addDays(base, 1) }, { label: '+3 days', value: addDays(base, 3) }, { label: '+1 week', value: addDays(base, 7) }];
  const save = async (dueOn: string) => {
    setBusy(true);
    try {
      await patchRaw(`/api/crm/v1/reminders/${reminder.id}`, docBody('reminders', { due_on: dueOn }, {}, reminder.id));
      toast('ok', 'Snoozed', `Moved to ${fmtDate(dueOn)}`); qc.invalidateQueries(); onDone?.(); onClose();
    } catch (e) { apply(e); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Snooze" subtitle={reminder.text || reminder.company?.name}>
      <GeneralError errs={errs} />
      <div className="radio-pill mb10">{presets.map(p => <button type="button" key={p.label} className={date === p.value ? 'on' : ''} onClick={() => setDate(p.value)}>{p.label}</button>)}</div>
      <Field label="Pick a date" error={errs.due_on}><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={busy || !date} onClick={() => save(date)}>{busy && <span className="spinner" />}Snooze</button>
      </div>
    </Modal>
  );
}

// ---------------- Log interaction ----------------
export function LogDialog({ open, onClose, companyId, companyName, people = [], presetKind, presetPersonId, askNextStep, onDone }: {
  open: boolean; onClose: () => void; companyId: string; companyName?: string; people?: any[]; presetKind?: string; presetPersonId?: string; askNextStep?: boolean; onDone?: () => void;
}) {
  const { enums } = useEnums(); const qc = useQueryClient(); const { errs, apply, setErrs } = useFieldErrors();
  const [kind, setKind] = useState('call'); const [personId, setPersonId] = useState(''); const [direction, setDirection] = useState('out');
  const [outcome, setOutcome] = useState(''); const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (open) { setKind(presetKind || 'call'); setPersonId(presetPersonId || ''); setOutcome(''); setText(''); setDirection('out'); setErrs({}); setSaved(false); } }, [open]);
  const kinds = (enums.interaction_kind || []).filter((k: any) => !k.system);
  const needsOutcome = kind === 'call' || kind === 'meeting';
  const outcomes = kind === 'call' ? enums.call_outcome || [] : kind === 'meeting' ? enums.meeting_outcome || [] : [];
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true);
    try {
      await postRaw('/api/crm/v1/interactions', docBody('interactions', { kind, text: text || undefined, outcome: outcome || undefined, direction: ['email', 'call', 'linkedin'].includes(kind) ? direction : undefined }, { company: companyId, ...(personId ? { person: personId } : {}) }));
      qc.invalidateQueries();
      if (askNextStep) { setSaved(true); toast('ok', 'Logged'); }
      else { toast('ok', 'Added to the journal'); onDone?.(); onClose(); }
    } catch (e) { apply(e); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={saved ? 'Plan next step?' : 'Log activity'} subtitle={companyName}>
      {saved ? (
        <PlanStepInline companyId={companyId} {...(personId ? { personId } : {})} onDone={() => { onDone?.(); onClose(); }} onSkip={() => { onDone?.(); onClose(); }} />
      ) : (
        <form onSubmit={save} noValidate>
          <GeneralError errs={errs} />
          <div className="form-row">
            <Field label="Type" required>
              <select value={kind} onChange={e => { setKind(e.target.value); setOutcome(''); }}>
                {kinds.map((k: any) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
            </Field>
            <Field label="Person (optional)">
              <select value={personId} onChange={e => setPersonId(e.target.value)}>
                <option value="">No person</option>
                {people.map((p: any) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
              </select>
            </Field>
          </div>
          {['email', 'call', 'linkedin'].includes(kind) && (
            <Field label="Direction">
              <select value={direction} onChange={e => setDirection(e.target.value)}>
                {(enums.direction || []).map((d: any) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </Field>
          )}
          {needsOutcome && (
            <Field label={kind === 'call' ? 'Call outcome' : 'Meeting outcome'} required error={errs.outcome}>
              <select value={outcome} onChange={e => setOutcome(e.target.value)}>
                <option value="">Choose outcome…</option>
                {outcomes.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
          )}
          <Field label={kind === 'comment' ? 'Comment' : 'Notes'} required={kind === 'comment'} error={errs.text} hint={kind === 'comment' ? 'A comment needs text.' : undefined}>
            <textarea rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={kind === 'call' ? 'What was said…' : 'Write what happened…'} />
          </Field>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}{kind === 'call' ? 'Log call' : 'Save to journal'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
export function PlanStepInline({ companyId, personId, onDone, onSkip }: { companyId: string; personId?: string; onDone: () => void; onSkip: () => void }) {
  const { today } = useEnums(); const [due, setDue] = useState(addDays(today || todayLocal(), 3)); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const { errs, apply } = useFieldErrors();
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true);
    try { await postRaw('/api/crm/v1/reminders', docBody('reminders', { due_on: due, text, kind: 'next_step' }, { company: companyId, ...(personId ? { person: personId } : {}) })); toast('ok', 'Next step planned'); onDone(); }
    catch (e) { apply(e); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} noValidate>
      <GeneralError errs={errs} />
      <p className="muted mb10 small">Logged. Do you want to plan the next step?</p>
      <Field label="Date" error={errs.due_on}><input type="date" value={due} onChange={e => setDue(e.target.value)} /></Field>
      <Field label="What to do" error={errs.text}><textarea rows={2} value={text} onChange={e => setText(e.target.value)} placeholder="Follow up…" /></Field>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onSkip}>Not now</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}Plan step</button>
      </div>
    </form>
  );
}

// ---------------- Status change ----------------
const REASON_STATUSES = ['postponed', 'not_interested', 'offer_rejected'];
export function StatusDialog({ company, people = [], onClose, onDone }: { company: any; people?: any[]; onClose: () => void; onDone?: (attrs: any) => void }) {
  const { enums, today } = useEnums(); const navigate = useNavigate(); const qc = useQueryClient();
  const { errs, apply, setErrs } = useFieldErrors();
  const base = today || todayLocal();
  const groups = [
    { key: 'in_work', label: 'In work' }, { key: 'on_hold_or_closed', label: 'On hold or closed' }, { key: 'result', label: 'Result' },
  ];
  const [to, setTo] = useState(''); const [reason, setReason] = useState(''); const [details, setDetails] = useState('');
  const [cbPreset, setCbPreset] = useState('3m'); const [cbDate, setCbDate] = useState(addMonths(base, 3));
  const [nsOn, setNsOn] = useState(addDays(base, 3)); const [nsText, setNsText] = useState('');
  const [personId, setPersonId] = useState(''); const [busy, setBusy] = useState(false);
  const sel = (enums.client_status || []).find((s: any) => s.value === to);
  const askReason = REASON_STATUSES.includes(to);
  const askStep = sel?.requires === 'next_step';
  const isOptout = askReason && reason === 'optout';
  const comeBackOn = cbPreset === '1m' ? addMonths(base, 1) : cbPreset === '6m' ? addMonths(base, 6) : cbPreset === 'pick' ? cbDate : addMonths(base, 3);
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true);
    try {
      const attrs: any = { to };
      if (askReason) { attrs.reason = reason; attrs.details = details || undefined; if (!isOptout) attrs.come_back_on = cbPreset === 'pick' ? cbDate : comeBackOn; }
      if (askStep) { attrs.next_step_on = nsOn; attrs.next_step_text = nsText; }
      const rels: any = { company: company.id, ...(isOptout && personId ? { person: personId } : {}) };
      const doc = await postRaw('/api/crm/v1/status_changes', docBody('status_changes', attrs, rels));
      const a = doc.data?.attributes || {};
      const bits: string[] = [];
      if (a.created_reminder_ids?.length) bits.push(`Created ${a.created_reminder_ids.length} step(s).`);
      if (a.auto_closed_reminder_ids?.length) bits.push(`Closed ${a.auto_closed_reminder_ids.length} come-back step(s) by itself.`);
      if (a.suppressed_values?.length) bits.push(`Added to do-not-contact: ${a.suppressed_values.join(', ')}`);
      toast('ok', `Status changed to ${enumLabel(enums, 'client_status', to)}`, bits.join(' ') || undefined);
      qc.invalidateQueries(); onDone?.(a); onClose();
    } catch (e) { const fe = apply(e); if ((e as ApiError).code === 'use_status_changes') setErrs(fe); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Change status" subtitle={`${company.name} · now: ${enumLabel(enums, 'client_status', company.client_status)}`} wide>
      <form onSubmit={save} noValidate>
        <GeneralError errs={errs} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 250px', gap: 22 }} className="status-grid">
          <div>
            <Field label="New status" required error={errs.to}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {groups.map(g => (
                  <div key={g.key}>
                    <div className="small muted" style={{ fontWeight: 700, marginBottom: 5, textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 11 }}>{g.label}</div>
                    <div className="radio-pill">
                      {(enums.client_status || []).filter((s: any) => s.group === g.key).map((s: any) => (
                        <button type="button" key={s.value} className={to === s.value ? 'on' : ''} disabled={s.value === company.client_status} onClick={() => { setTo(s.value); setErrs({}); }}>{s.label}{s.value === company.client_status ? ' (current)' : ''}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Field>
            {askReason && (
              <>
                <Field label="Reason" required error={errs.reason}>
                  <select value={reason} onChange={e => setReason(e.target.value)}>
                    <option value="">Choose a reason…</option>
                    {(enums.status_reason || []).map((r: any) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </Field>
                <Field label="Details (optional)" error={errs.details}><input type="text" value={details} onChange={e => setDetails(e.target.value)} placeholder="Uses an in-house tool…" /></Field>
                {isOptout ? (
                  <>
                    <Field label="Whose addresses go to the do-not-contact list?">
                      <select value={personId} onChange={e => setPersonId(e.target.value)}>
                        <option value="">Company addresses only</option>
                        {people.map((p: any) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                      </select>
                    </Field>
                    <div className="notice notice-gold">These addresses can only be unblocked if the person asks.</div>
                  </>
                ) : (
                  <Field label="Come back on" required error={errs.come_back_on}>
                    <div className="radio-pill mb10">
                      {[{ v: '1m', l: '1 month' }, { v: '3m', l: '3 months' }, { v: '6m', l: '6 months' }, { v: 'pick', l: 'Pick a date' }].map(o => (
                        <button type="button" key={o.v} className={cbPreset === o.v ? 'on' : ''} onClick={() => setCbPreset(o.v)}>{o.l}</button>
                      ))}
                    </div>
                    {cbPreset === 'pick' && <input type="date" className="inp" value={cbDate} onChange={e => setCbDate(e.target.value)} />}
                    {cbPreset !== 'pick' && <p className="field-hint">Come back on {fmtDate(comeBackOn)}.</p>}
                  </Field>
                )}
              </>
            )}
            {askStep && (
              <>
                <div className="form-row">
                  <Field label="Next step on" required error={errs.next_step_on}><input type="date" value={nsOn} onChange={e => setNsOn(e.target.value)} /></Field>
                </div>
                <Field label="What to do" required error={errs.next_step_text}><textarea rows={2} value={nsText} onChange={e => setNsText(e.target.value)} placeholder="Send the demo invite…" /></Field>
              </>
            )}
          </div>
          <aside>
            <h3 style={{ fontSize: 14, marginBottom: 8 }}>What each status asks for</h3>
            <ul className="check-list" style={{ marginTop: 0 }}>
              <li><span>•</span><span><b>Interested / Negotiations</b> — a next step (date + what to do).</span></li>
              <li><span>•</span><span><b>Postponed / Not interested / Offer rejected</b> — a reason and a “come back” date.</span></li>
              <li><span>•</span><span><b>Asked us not to write</b> — no come-back date; addresses go to the do-not-contact list.</span></li>
              <li><span>•</span><span>Changing status earlier closes an open “come back” step by itself.</span></li>
            </ul>
            <div className="notice notice-grey small">Current status: <b>{enumLabel(enums, 'client_status', company.client_status)}</b></div>
          </aside>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !to}>{busy && <span className="spinner" />}Save status</button>
        </div>
      </form>
      <style>{`@media(max-width:760px){.status-grid{grid-template-columns:1fr !important}}`}</style>
    </Modal>
  );
}

// ---------------- Person (new / edit) ----------------
export function PersonDialog({ open, onClose, company: presetCompany, person, onDone }: {
  open: boolean; onClose: () => void; company?: any; person?: any; onDone?: (p: any) => void;
}) {
  const { enums, today } = useEnums(); const navigate = useNavigate(); const qc = useQueryClient();
  const { errs, apply, setErrs } = useFieldErrors();
  const isEdit = !!person;
  const [companyId, setCompanyId] = useState(presetCompany?.id || person?._company_id || '');
  const [q, setQ] = useState(''); const dq = useDebounced(q, 300);
  const companiesQ = useQuery({ queryKey: ['person-companies', dq], enabled: open && !isEdit && !presetCompany, queryFn: () => getList('/api/crm/v1/companies', { 'filter[q]': dq || undefined, 'page[size]': 12, include: 'country' }) });
  const [fullName, setFullName] = useState(''); const [position, setPosition] = useState(''); const [role, setRole] = useState('');
  const [emails, setEmails] = useState<{ address: string; kind: string; primary: boolean }[]>([{ address: '', kind: 'named', primary: true }]);
  const [phone, setPhone] = useState(''); const [linkedin, setLinkedin] = useState('');
  const [source, setSource] = useState(''); const [collected, setCollected] = useState(''); const [basis, setBasis] = useState('legitimate_interest');
  const [consentOn, setConsentOn] = useState(''); const [consentProof, setConsentProof] = useState('');
  const [noEmail, setNoEmail] = useState(false); const [noPhone, setNoPhone] = useState(false); const [noLinkedin, setNoLinkedin] = useState(false);
  const [includeCampaigns, setIncludeCampaigns] = useState(true); const [comment, setComment] = useState('');
  const [contactStatus, setContactStatus] = useState('ok');
  const [notDupIds, setNotDupIds] = useState<string[]>([]);
  const [dup, setDup] = useState<any>(null); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return; setErrs({}); setDup(null); setNotDupIds([]);
    setCompanyId(presetCompany?.id || person?._company_id || presetCompany?._id || '');
    if (person) {
      setFullName(person.full_name || ''); setPosition(person.position || ''); setRole(person.role_in_decision || '');
      setPhone(person.phone || ''); setLinkedin(person.linkedin_url || ''); setSource(person.source || '');
      setCollected(person.collected_on || ''); setBasis(person.legal_basis || 'legitimate_interest');
      setConsentOn(person.consent_on || ''); setConsentProof(person.consent_proof || '');
      setNoEmail(!!person.no_email); setNoPhone(!!person.no_phone); setNoLinkedin(!!person.no_linkedin);
      setIncludeCampaigns(person.include_in_campaigns !== false); setComment(person.comment || ''); setContactStatus(person.contact_status || 'ok');
      const pe = (person.emails || []).filter((e: any) => e && typeof e === 'object' && e.address);
      setEmails(pe.length ? pe.map((e: any) => ({ address: e.address, kind: e.kind || 'named', primary: !!e.primary })) : [{ address: person.primary_email || '', kind: 'named', primary: true }]);
    } else {
      setFullName(''); setPosition(''); setRole(''); setPhone(''); setLinkedin(''); setSource('');
      setCollected(today || todayLocal()); setBasis('legitimate_interest'); setConsentOn(''); setConsentProof('');
      setNoEmail(false); setNoPhone(false); setNoLinkedin(false); setIncludeCampaigns(true); setComment(''); setContactStatus('ok');
      setEmails([{ address: '', kind: 'named', primary: true }]);
    }
  }, [open]);
  const companyOptions = useMemo(() => {
    const rows = companiesQ.data?.rows || [];
    if (presetCompany) return [presetCompany];
    return rows;
  }, [companiesQ.data, presetCompany]);
  const checkDuplicates = async () => {
    if (isEdit) return;
    const email = emails.find(e => e.address.trim())?.address.trim(); const ln = linkedin.trim();
    if (!email && !ln && !fullName.trim()) return;
    try {
      const doc = await apiFetch(`/api/crm/v1/people/duplicates${qs({ email: email || undefined, linkedin_url: ln || undefined, full_name: fullName.trim() || undefined, company_id: companyId || undefined, exclude_person_id: person?.id || undefined })}`);
      setDup(doc.meta || {});
    } catch { /* warnings only */ }
  };
  const blocking = (dup?.blocking || []).filter((b: any) => b.match !== 'do_not_contact');
  const dncMatches = (dup?.blocking || []).filter((b: any) => b.match === 'do_not_contact');
  const similar = (dup?.similar || []).filter((s: any) => !notDupIds.includes(String(s.person_id)) && !s.remembered_not_duplicate);
  const domainMatches = dup?.domain_matches || [];
  const emailRowError = (row: { address: string }) => /[,;]/.test(row.address.trim()) ? 'One address per row' : undefined;
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const local: Record<string, string> = {};
    emails.forEach((r, i) => { const e = emailRowError(r); if (e) local[`new_emails_${i}`] = e; });
    if (Object.keys(local).length) { setErrs(local); return; }
    setBusy(true);
    const attrs: any = {
      full_name: fullName, position: position || undefined, role_in_decision: role || null, phone: phone || undefined, linkedin_url: linkedin || undefined,
      source: source || undefined, collected_on: collected || undefined, legal_basis: basis,
      consent_on: basis === 'consent' ? (consentOn || undefined) : null, consent_proof: basis === 'consent' ? (consentProof || undefined) : '',
      no_email: noEmail, no_phone: noPhone, no_linkedin: noLinkedin, include_in_campaigns: includeCampaigns, comment: comment || '',
      contact_status: contactStatus,
    };
    try {
      let saved: any;
      if (isEdit) {
        await patchRaw(`/api/crm/v1/people/${person.id}`, docBody('people', attrs, {}, person.id));
        // Addresses are separate rows in edit mode (spec 8.7): sync additions/removals/changes.
        try {
          const current = (person.emails || []).filter((e: any) => e && e.address);
          const desired = emails.filter(e => e.address.trim());
          for (const d of desired) {
            const match = current.find((c: any) => c.address?.toLowerCase() === d.address.trim().toLowerCase());
            if (!match) await postRaw('/api/crm/v1/emails', docBody('emails', { address: d.address.trim(), kind: d.kind, primary: d.primary }, { company: person._company_id, person: person.id }));
            else if (match.kind !== d.kind || !!match.primary !== d.primary) await patchRaw(`/api/crm/v1/emails/${match.id}`, docBody('emails', { kind: d.kind, primary: d.primary }, {}, match.id));
          }
          for (const c of current) {
            if (!desired.some(d => d.address.trim().toLowerCase() === c.address.toLowerCase())) {
              try { await apiFetch(`/api/crm/v1/emails/${c.id}`, { method: 'DELETE' }); } catch { /* e.g. last primary — server refuses */ }
            }
          }
        } catch { /* person itself is saved; address sync failures are surfaced by re-opening Edit */ }
        saved = { ...person };
      } else {
        const cleanEmails = emails.filter(e => e.address.trim()).map(e => ({ address: e.address.trim(), kind: e.kind, primary: e.primary }));
        if (cleanEmails.length && !cleanEmails.some(e => e.primary)) cleanEmails[0].primary = true;
        const body = docBody('people', { ...attrs, new_emails: cleanEmails, ...(notDupIds.length ? { not_duplicate_of_ids: notDupIds } : {}) }, { company: companyId });
        const doc = await postRaw('/api/crm/v1/people', body);
        saved = doc.data;
      }
      qc.invalidateQueries(); toast('ok', isEdit ? 'Person updated' : 'Person added'); onDone?.(saved); onClose();
    } catch (e) { apply(e); } finally { setBusy(false); }
  };
  const openExisting = (b: any) => { onClose(); if (b.company_id) navigate(`/companies/${b.company_id}`); };
  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Edit person' : 'New person'} subtitle={presetCompany?.name || (isEdit ? person.full_name : 'Company, source and basis are required — email is optional')} wide>
      <form onSubmit={save} noValidate>
        <GeneralError errs={errs} />
        {!isEdit && !presetCompany && (
          <>
            <Field label="Company" required error={errs.company}>
              <input type="text" placeholder="Search companies…" value={q} onChange={e => setQ(e.target.value)} style={{ marginBottom: 7 }} />
              <div className="radio-pill" style={{ maxHeight: 130, overflowY: 'auto' }}>
                {companyOptions.map((c: any) => <button type="button" key={c.id} className={companyId === c.id ? 'on' : ''} onClick={() => setCompanyId(c.id)}>{c.name}</button>)}
                {!companyOptions.length && <span className="muted small">No companies match.</span>}
              </div>
            </Field>
          </>
        )}
        {presetCompany && <p className="small muted mb10">Company: <b>{presetCompany.name}</b></p>}
        <div className="form-row">
          <Field label="Full name" required error={errs.full_name}><input type="text" value={fullName} onChange={e => setFullName(e.target.value)} onBlur={checkDuplicates} placeholder="Nikos Andreou" /></Field>
          <Field label="Position" error={errs.position}><input type="text" value={position} onChange={e => setPosition(e.target.value)} placeholder="Fleet Manager" /></Field>
        </div>
        <div className="form-row">
          <Field label="Role in decision" error={errs.role_in_decision}>
            <select value={role} onChange={e => setRole(e.target.value)}>
              <option value="">Not known yet</option>
              {(enums.role_in_decision || []).map((r: any) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </Field>
          <Field label="Contact status" error={errs.contact_status} hint={contactStatus === 'do_not_write' ? '“Do not write” needs a comment below.' : undefined}>
            <select value={contactStatus} onChange={e => setContactStatus(e.target.value)}>
              {(enums.contact_status || []).map((s: any) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Email addresses" hint={!emails.some(e => e.address.trim()) ? 'No email — this person will be left out of campaigns.' : 'One address per row. Email is optional.'} error={errs.new_emails || errs.emails}>
          {emails.map((row, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 7, alignItems: 'flex-start' }}>
              <input type="text" className="inp" style={{ flex: 1 }} value={row.address} placeholder="name@company.example" onChange={e => { const n = [...emails]; n[i] = { ...n[i], address: e.target.value }; setEmails(n); }} onBlur={checkDuplicates} />
              <select className="inp" style={{ width: 130 }} value={row.kind} onChange={e => { const n = [...emails]; n[i] = { ...n[i], kind: e.target.value }; setEmails(n); }}>
                {(enums.email_kind || [{ value: 'named', label: 'Named' }, { value: 'general', label: 'Company' }]).map((k: any) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
              <label className="small" style={{ display: 'flex', gap: 5, alignItems: 'center', paddingTop: 9 }}><input type="radio" name="primary-email" checked={row.primary} onChange={() => setEmails(emails.map((r, j) => ({ ...r, primary: j === i })))} /> Primary</label>
              {emails.length > 1 && <button type="button" className="icon-btn" aria-label="Remove email row" onClick={() => setEmails(emails.filter((_, j) => j !== i))}>✕</button>}
            </div>
          ))}
          {emails.map((r, i) => emailRowError(r) ? <span key={i} className="field-error">{emailRowError(r)}</span> : null)}
          <button type="button" className="btn btn-ghost btn-sm mt8" onClick={() => setEmails([...emails, { address: '', kind: 'named', primary: false }])}>+ Add email</button>
        </Field>
        {blocking.map((b: any, i: number) => (
          <div key={i} className="notice notice-red" role="alert">
            <span><b>This {b.match === 'linkedin' ? 'LinkedIn profile' : 'email'} already belongs to {b.full_name}</b>{b.company_name ? ` at ${b.company_name}` : ''}. Saving is blocked.</span>
            <span className="flex" style={{ marginLeft: 'auto', flex: 'none' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => openExisting(b)}>Open existing record</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setEmails(emails.map(r => ({ ...r, address: '' }))); setLinkedin(''); setDup(null); }}>Use another email</button>
            </span>
          </div>
        ))}
        {dncMatches.map((b: any, i: number) => <div key={i} className="notice notice-gold">This address is on the do-not-contact list{b.reason ? ` (${enumLabel(enums, 'suppression_reason', b.reason)})` : ''}.</div>)}
        {similar.map((s: any, i: number) => (
          <div key={i} className="notice notice-gold">
            <span><b>Looks like {s.full_name}</b>{s.company_name ? ` at ${s.company_name}` : ''}. Same person?</span>
            <span className="flex" style={{ marginLeft: 'auto', flex: 'none' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => openExisting(s)}>Open {s.full_name?.split(' ')[0]}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNotDupIds(prev => [...prev, String(s.person_id)])}>Not the same person</button>
            </span>
          </div>
        ))}
        {domainMatches.map((d: any, i: number) => <div key={i} className="notice notice-grey small">Same domain as {d.company_name}.</div>)}
        <div className="form-row">
          <Field label="Phone" error={errs.phone}><input type="text" value={phone} onChange={e => setPhone(e.target.value)} /></Field>
          <Field label="LinkedIn URL" error={errs.linkedin_url}><input type="text" value={linkedin} onChange={e => setLinkedin(e.target.value)} onBlur={checkDuplicates} placeholder="https://www.linkedin.com/in/…" /></Field>
        </div>
        <Field label="Where the contact came from" required error={errs.source}>
          <select value={source} onChange={e => setSource(e.target.value)}>
            <option value="">Choose source…</option>
            {(enums.person_source || []).map((s: any) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </Field>
        <div className="form-row">
          <Field label="Collected on" required error={errs.collected_on}><input type="date" value={collected} onChange={e => setCollected(e.target.value)} max={today || undefined} /></Field>
          <Field label="Legal basis" required error={errs.legal_basis}>
            <select value={basis} onChange={e => setBasis(e.target.value)}>
              {(enums.legal_basis || []).map((b: any) => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
          </Field>
        </div>
        {basis === 'consent' && (
          <div className="form-row">
            <Field label="Consent given on" required error={errs.consent_on}><input type="date" value={consentOn} onChange={e => setConsentOn(e.target.value)} /></Field>
            <Field label="Proof" required error={errs.consent_proof}><input type="text" value={consentProof} onChange={e => setConsentProof(e.target.value)} placeholder="Form / email / screenshot ref" /></Field>
          </div>
        )}
        <Field label="Do not contact via">
          <div className="flex flex-wrap">
            <label className="check"><input type="checkbox" checked={noEmail} onChange={e => setNoEmail(e.target.checked)} /> Email</label>
            <label className="check"><input type="checkbox" checked={noPhone} onChange={e => setNoPhone(e.target.checked)} /> Phone</label>
            <label className="check"><input type="checkbox" checked={noLinkedin} onChange={e => setNoLinkedin(e.target.checked)} /> LinkedIn</label>
          </div>
        </Field>
        <label className="switch mb10"><input type="checkbox" checked={includeCampaigns} onChange={e => setIncludeCampaigns(e.target.checked)} /> Include in campaigns</label>
        <Field label="Comment" error={errs.comment} hint={contactStatus === 'do_not_write' ? 'Required for “Do not write”.' : undefined}><textarea rows={2} value={comment} onChange={e => setComment(e.target.value)} /></Field>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" />}{isEdit ? 'Save changes' : 'Add person'}</button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Erase on request ----------------
export function EraseDialog({ person, onClose, onDone }: { person: any; onClose: () => void; onDone?: () => void }) {
  const { enums } = useEnums(); const qc = useQueryClient(); const navigate = useNavigate();
  const { errs, apply, setErrs } = useFieldErrors();
  const [channel, setChannel] = useState('email'); const [receivedOn, setReceivedOn] = useState(todayLocal());
  const [checked, setChecked] = useState(false); const [busy, setBusy] = useState(false); const [result, setResult] = useState<any>(null);
  const [reqId, setReqId] = useState<string>('');
  const detailQ = useQuery({ queryKey: ['erase-person', person.id], enabled: !!person.id, queryFn: async () => {
    const doc = await apiFetch(`/api/crm/v1/people/${person.id}?include=emails,exports`);
    const { flattenDoc } = await import('./api'); return flattenDoc(doc).row;
  }});
  const p: any = detailQ.data || person;
  const exportsList = p?.exports || [];
  const go = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setErrs({});
    try {
      let drId = reqId || matchedRequest?.id || '';
      if (!drId) {
        // look for open erase request for this person first
        try {
          const list = await getList('/api/crm/v1/data_requests', { 'filter[kind]': 'erase', 'page[size]': 50 });
          const found = list.rows.find((r: any) => String(r._person_id) === String(person.id) && r.status === 'open');
          drId = found?.id || '';
        } catch { /* create below */ }
      }
      if (!drId) {
        const doc = await postRaw('/api/crm/v1/data_requests', docBody('data_requests', { kind: 'erase', channel, received_on: receivedOn }, { person: person.id }));
        drId = String(doc.data?.id); setReqId(drId);
      }
      const doc = await postRaw(`/api/crm/v1/people/${person.id}/erase`, { data: { type: 'people', id: String(person.id), attributes: { identity_checked: checked }, relationships: { data_request: { data: { type: 'data_requests', id: String(drId) } } } } });
      setResult({ meta: doc.meta || {}, attrs: doc.data?.attributes || {} });
      qc.invalidateQueries(); toast('ok', 'Erased on request');
    } catch (e) { apply(e); } finally { setBusy(false); }
  };
  const matchedRequest = (detailQ.data as any)?._data_request_id;
  if (result) {
    const m = result.meta; const kept = m.kept_on_do_not_contact || []; const notify = m.exports_to_notify || [];
    return (
      <Modal open onClose={onClose} title="Erased on request" subtitle={`${person.full_name} has been removed`}>
        <div className="notice notice-blue">
          <div>
            {kept.length > 0 && <p><b>Kept on the do-not-contact list:</b> {kept.map((k: any) => typeof k === 'string' ? k : k.value || JSON.stringify(k)).join(', ')}</p>}
            <p><b>Journal entries scrubbed:</b> {m.log_entries_scrubbed ?? '—'}</p>
            {notify.length > 0 && <p><b>Tell whoever got this data:</b> {notify.map((n: any) => typeof n === 'string' ? n : n.name || n.export_name || `#${n.id ?? ''}`).join(', ')}</p>}
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => { onClose(); navigate('/rules'); }}>Open the requests log</button>
          <button type="button" className="btn btn-primary" onClick={() => { onDone?.(); onClose(); }}>Done</button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal open onClose={onClose} title="Delete on request" subtitle={`${person.full_name}${person.position ? ' · ' + person.position : ''}`} wide>
      <form onSubmit={go} noValidate>
        <GeneralError errs={errs} />
        <div className="form-row">
          <Field label="Request channel" required error={errs.channel}>
            <select value={channel} onChange={e => setChannel(e.target.value)}>
              {(enums.data_request_channel || []).map((c: any) => <option key={c.value} value={c.value}>{c.label === 'Email' ? 'Reply to our email' : c.label === 'Phone' ? 'Phone call' : c.label === 'Letter' ? 'Letter' : c.label === 'LinkedIn' ? 'LinkedIn message' : c.label}</option>)}
            </select>
          </Field>
          <Field label="Received on" required error={errs.received_on}><input type="date" value={receivedOn} onChange={e => setReceivedOn(e.target.value)} /></Field>
        </div>
        <div className="grid-2">
          <div className="notice notice-red" style={{ margin: 0 }}>
            <div><b>Removed</b><ul className="check-list" style={{ marginTop: 6 }}>
              <li>The person and their email addresses</li>
              <li>Their name in journal entries (text is scrubbed)</li>
              <li>Their open reminders</li>
            </ul></div>
          </div>
          <div className="notice notice-grey" style={{ margin: 0 }}>
            <div><b>Stays, on purpose</b><ul className="check-list" style={{ marginTop: 6 }}>
              <li>Addresses and LinkedIn in the do-not-contact list</li>
              <li>A requests-log row with no name</li>
              <li>The fact of past exports</li>
            </ul></div>
          </div>
        </div>
        {exportsList.length > 0 && (
          <div className="notice notice-gold mt14"><div><b>Tell whoever got this data (Art. 19):</b> {exportsList.map((e: any) => e.name || `#${e.id}`).join(', ')}</div></div>
        )}
        <label className="check mt14" style={{ marginTop: 14 }}>
          <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
          <span>I checked that the request comes from {person.full_name} {person.full_name?.split(' ').slice(-1)[0]?.endsWith('a') ? 'herself' : 'himself'}.</span>
        </label>
        {errs.identity_checked && <span className="field-error">{errs.identity_checked}</span>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-danger" disabled={busy}>{busy && <span className="spinner" />}Erase person</button>
        </div>
      </form>
    </Modal>
  );
}
