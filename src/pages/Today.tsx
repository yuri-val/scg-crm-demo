import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiFetch, docBody, patchRaw } from '../api';
import { LogDialog, PlanStepDialog, SnoozeDialog } from '../dialogs';
import { Avatar, CountUp, Empty, ErrorPanel, Pill, Skeleton, enumLabel, errText, fmtDate, fmtNum, stepTone, toast, useEnums } from '../ui';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

type User = { id: string; name: string; initials?: string; role?: string; crm_access?: boolean; email?: string };

export default function Today({ user }: { user: User }) {
  const { enums } = useEnums(); const navigate = useNavigate(); const qc = useQueryClient();
  const [scope, setScope] = useState<'mine' | 'team'>('mine');
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [planFor, setPlanFor] = useState<any>(null);
  const [snoozeFor, setSnoozeFor] = useState<any>(null);
  const [logFor, setLogFor] = useState<any>(null);
  const [doneBusy, setDoneBusy] = useState<string>('');

  const q = useQuery({ queryKey: ['today', scope], queryFn: () => apiFetch(`/api/crm/v1/today?scope=${scope}`) });
  const data = q.data?.data?.attributes || {};
  const report = period === 'week' ? data.team_report : null;
  const reportQ = useQuery({
    queryKey: ['team-report', period], enabled: period === 'month',
    queryFn: async () => {
      const to = data.date || '2026-12-17'; const from = new Date(to + 'T12:00:00'); from.setDate(from.getDate() - 29);
      const f = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
      const doc = await apiFetch(`/api/crm/v1/reports/team?from=${f}&to=${to}`); return doc.data?.attributes;
    },
  });
  const rows = (period === 'week' ? report : reportQ.data)?.rows || [];

  const doneMut = useMutation({
    mutationFn: async (r: any) => patchRaw(`/api/crm/v1/reminders/${r.reminder_id}`, docBody('reminders', { done: true }, {}, r.reminder_id)),
    onSuccess: (_d: any, r: any) => {
      qc.invalidateQueries({ queryKey: ['today'] }); qc.invalidateQueries({ queryKey: ['companies'] }); qc.invalidateQueries({ queryKey: ['company'] });
      setDoneBusy('');
      if (_d?.meta?.ask_next_step) setPlanFor({ company_id: r.company?.id, companyName: r.company?.name, person_id: r.person?.id, presetText: '' });
      else toast('ok', 'Done', r.text || '');
    },
    onError: (e: any) => { setDoneBusy(''); toast('err', 'Could not mark done', errText(e)); },
  });

  const openCompany = (id: string) => navigate(`/companies/${id}`);
  const exportReport = () => {
    const head = ['Person', 'Calls', 'Meetings', 'Emails', 'LinkedIn', 'Comments', 'Status changes', 'Campaigns', 'All actions'];
    const lines = [head.join(',')];
    rows.forEach((r: any) => lines.push([r.user?.name, r.calls, r.meetings, r.emails, r.linkedin, r.comments, r.status_changes, r.exports, r.total].join(',')));
    const tot = rows.reduce((a: any, r: any) => ({ calls: a.calls + r.calls, meetings: a.meetings + r.meetings, emails: a.emails + r.emails, linkedin: a.linkedin + r.linkedin, comments: a.comments + r.comments, status_changes: a.status_changes + r.status_changes, exports: a.exports + r.exports, total: a.total + r.total }), { calls: 0, meetings: 0, emails: 0, linkedin: 0, comments: 0, status_changes: 0, exports: 0, total: 0 });
    lines.push(['Total', tot.calls, tot.meetings, tot.emails, tot.linkedin, tot.comments, tot.status_changes, tot.exports, tot.total].join(','));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' }); const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `team-report-${period}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  const RemRow = ({ r }: { r: any }) => (
    <div className="rem-row">
      <span className="chip-dot" style={{ background: r.due_state === 'overdue' ? '#A3322A' : r.due_state === 'today' ? '#C69C6D' : '#9AA3AE', marginTop: 7 }} />
      <div className="rem-main">
        <span className="co" onClick={() => openCompany(r.company.id)}>{r.company.name}</span>
        {r.person && <span className="muted"> · {r.person.full_name}</span>}
        <div style={{ fontSize: 14 }}>{r.text}</div>
        <div className="small muted">{fmtDate(r.due_on)}{scope === 'team' && r.assignee ? ` · ${r.assignee.name}` : ''} · {enumLabel(enums, 'client_status', r.company.client_status)}</div>
      </div>
      <div className="rem-actions">
        <button type="button" className="btn btn-primary btn-sm" disabled={doneBusy === r.reminder_id} onClick={() => { setDoneBusy(r.reminder_id); doneMut.mutate(r); }}>{doneBusy === r.reminder_id ? <span className="spinner" /> : 'Done'}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSnoozeFor(r)}>Snooze</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLogFor({ companyId: r.company.id, companyName: r.company.name, personId: r.person?.id, personName: r.person?.full_name })}>Log call</button>
      </div>
    </div>
  );

  const firstName = (user.name || '').split(' ')[0];
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Good <span className="serif-accent">morning</span>, {firstName}</h1>
          <p className="sub">What’s overdue, what’s today, and who still needs a first contact. {data.date ? `Today is ${fmtDate(data.date)}.` : ''}</p>
        </div>
        <div className="head-stats">
          <div className="stat"><b><CountUp value={data.overdue?.length || 0} /></b><span>overdue</span></div>
          <div className="stat"><b><CountUp value={data.today?.length || 0} /></b><span>today</span></div>
          <div className="stat"><b><CountUp value={data.tomorrow?.length || 0} /></b><span>tomorrow</span></div>
        </div>
      </div>

      {(data.overdue || []).length > 0 && (
        <motion.div className="notice notice-gold" style={{ margin: '14px 0 0' }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <Sparkles size={17} style={{ flex: 'none', marginTop: 2, color: 'var(--gold-bright)' }} />
          <span style={{ flex: 1 }}><b>Copilot insight.</b> {data.overdue.length} steps are overdue — the longest waits at <b>{[...data.overdue].sort((a: any, b: any) => String(a.due_on).localeCompare(String(b.due_on)))[0]?.company?.name}</b> since {fmtDate([...data.overdue].sort((a: any, b: any) => String(a.due_on).localeCompare(String(b.due_on)))[0]?.due_on)}. Signals: due dates passed, status unchanged.</span>
          <button type="button" className="btn btn-gold btn-sm" style={{ flex: 'none' }} onClick={() => navigate('/companies?filter[next_step_state]=overdue')}>Review overdue</button>
        </motion.div>
      )}

      <div className="panel mt14">
        <div className="flex flex-wrap mb10">
          <h2>Next steps</h2>
          <span className="grow" />
          <div className="seg" role="group" aria-label="Scope">
            <button type="button" className={scope === 'mine' ? 'on' : ''} onClick={() => setScope('mine')}>Mine</button>
            <button type="button" className={scope === 'team' ? 'on' : ''} onClick={() => setScope('team')}>Team</button>
          </div>
        </div>
        {q.isLoading ? <Skeleton lines={5} /> : q.error ? <ErrorPanel error={q.error} onRetry={() => q.refetch()} /> : (
          <>
            {(['overdue', 'today', 'tomorrow'] as const).map(g => (
              <section key={g}>
                <div className="group-title"><Pill tone={stepTone(g)}>{g === 'today' ? 'Today' : g[0].toUpperCase() + g.slice(1)}</Pill><span className="count">{data[g]?.length || 0}</span></div>
                {(data[g] || []).length ? data[g].map((r: any, i: number) => (<motion.div key={r.reminder_id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.045, 0.4), duration: 0.3, ease: [0.22, 0.9, 0.3, 1] }}><RemRow r={r} /></motion.div>)) : <p className="muted small" style={{ padding: '6px 6px 12px' }}>Nothing here.</p>}
              </section>
            ))}
            <p className="muted small" style={{ paddingTop: 8 }}>{fmtNum(data.later_count || 0)} later — open <a href="/companies" onClick={e => { e.preventDefault(); navigate('/companies'); }}>Companies</a> to see them by date.</p>
          </>
        )}
      </div>

      <div className="grid-2 mt14">
        <div className="panel">
          <h2>In work, no next step</h2>
          <p className="panel-sub">Companies being worked on without a planned step.</p>
          {q.isLoading ? <Skeleton lines={4} /> : (data.no_next_step || []).length ? data.no_next_step.map((n: any) => (
            <div className="rem-row" key={n.company.id}>
              <div className="rem-main">
                <span className="co" onClick={() => openCompany(n.company.id)}>{n.company.name}</span>
                <div className="small muted">{n.days_since_touch != null ? `${n.days_since_touch} days since last touch` : 'Never touched'} · {enumLabel(enums, 'client_status', n.company.client_status)} · {n.campaign_regime}</div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPlanFor({ company_id: n.company.id, companyName: n.company.name })}>Plan</button>
            </div>
          )) : <Empty title="Nothing in work without a next step. Good." />}
        </div>

        <div className="panel">
          <h2>First contact due</h2>
          <p className="panel-sub">People contacted within 30 days of collection (Art. 14 notice).</p>
          {q.isLoading ? <Skeleton lines={4} /> : (data.first_contact_due || []).length ? data.first_contact_due.map((f: any) => (
            <div className="rem-row" key={f.person.id}>
              <Avatar name={f.person.full_name} size={34} />
              <div className="rem-main">
                <span className="co" onClick={() => openCompany(f.company.id)}>{f.person.full_name}</span>
                <span className="muted"> · {f.company.name}</span>
                <div className="small muted">{enumLabel(enums, 'person_source', f.source)} · collected {fmtDate(f.collected_on)} · notice due {fmtDate(f.notice_due_on)}</div>
              </div>
              <Pill tone={f.days_left <= 7 ? 'red' : 'gold'}>{f.days_left < 0 ? `${Math.abs(f.days_left)}d overdue` : f.days_left === 0 ? 'due today' : `${f.days_left}d left`}</Pill>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPlanFor({ company_id: f.company.id, companyName: f.company.name, person_id: f.person.id, presetText: `First contact with ${f.person.full_name}: say who we are and where the contact came from` })}>Plan first contact</button>
            </div>
          )) : <Empty title="No first contacts due. New LinkedIn and website contacts will appear here." />}
        </div>
      </div>

      {(data.auto_closed || []).length > 0 && (
        <div className="panel mt14">
          <h2>Closed by itself <span className="muted small">(last 7 days)</span></h2>
          <p className="panel-sub">“Come back” steps that closed because the status changed earlier. For information only.</p>
          {data.auto_closed.map((r: any) => (
            <div className="rem-row" key={r.reminder_id}>
              <span className="chip-dot" style={{ background: '#9AA3AE', marginTop: 7 }} />
              <div className="rem-main">
                <span className="co" onClick={() => openCompany(r.company.id)}>{r.company.name}</span>
                <div style={{ fontSize: 14 }}>{r.text} — was due {fmtDate(r.due_on)}</div>
                <div className="small muted">Auto-closed {fmtDate((r.auto_closed_at || '').slice(0, 10))} · now {enumLabel(enums, 'client_status', r.company.client_status)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="panel mt14">
        <div className="flex flex-wrap mb10">
          <div><h2>Team activity</h2><p className="panel-sub">{period === 'week' ? 'Last 7 days' : 'Last 30 days'} · counters, not a ranking.</p></div>
          <span className="grow" />
          <div className="seg" role="group" aria-label="Period">
            <button type="button" className={period === 'week' ? 'on' : ''} onClick={() => setPeriod('week')}>Week</button>
            <button type="button" className={period === 'month' ? 'on' : ''} onClick={() => setPeriod('month')}>Month</button>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={exportReport} disabled={!rows.length}>⭳ Export CSV</button>
        </div>
        {reportQ.isLoading && period === 'month' ? <Skeleton lines={3} /> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Person</th><th>Calls</th><th>Meetings</th><th>Emails</th><th>LinkedIn</th><th>Comments</th><th>Status changes</th><th>Campaigns</th><th>All actions</th></tr></thead>
            <tbody>
              {rows.map((r: any) => <tr key={r.user.id}><td><span className="flex"><Avatar name={r.user.name} size={28} /><b>{r.user.name}</b></span></td><td>{r.calls}</td><td>{r.meetings}</td><td>{r.emails}</td><td>{r.linkedin}</td><td>{r.comments}</td><td>{r.status_changes}</td><td>{r.exports}</td><td><b>{r.total}</b></td></tr>)}
              {rows.length > 0 && <tr><td><b>Total</b></td>{['calls', 'meetings', 'emails', 'linkedin', 'comments', 'status_changes', 'exports', 'total'].map(k => <td key={k}><b>{rows.reduce((a: number, r: any) => a + (r[k] || 0), 0)}</b></td>)}</tr>}
            </tbody>
          </table></div>
        )}
        <p className="small muted mt8">An export counts as one action, however many companies it reached.</p>
      </div>

      {snoozeFor && <SnoozeDialog reminder={{ id: snoozeFor.reminder_id, text: snoozeFor.text }} onClose={() => setSnoozeFor(null)} />}
      {planFor && <PlanStepDialog open onClose={() => setPlanFor(null)} companyId={planFor.company_id} companyName={planFor.companyName} personId={planFor.person_id} presetText={planFor.presetText} />}
      {logFor && <LogDialog open onClose={() => setLogFor(null)} companyId={logFor.companyId} companyName={logFor.companyName} presetKind="call" presetPersonId={logFor.personId} askNextStep people={logFor.personId ? [{ id: logFor.personId, full_name: logFor.personName || 'Selected person' }] : []} />}
    </div>
  );
}
