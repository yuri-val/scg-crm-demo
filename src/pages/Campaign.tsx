import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { docBody, getList, patchRaw, postRaw } from '../api';
import { Empty, ErrorPanel, Field, Pill, Skeleton, csvEscape, downloadCSV, enumLabel, fmtDate, fmtDateTime, fmtNum, toast, useEnums } from '../ui';

const TEMPLATE = `Subject: Crew planning for {company} — 20 minutes?

Hello {first name, or “team” for a company address},

I’m Alex from SCG Softo. We build DAX — maintenance and crew planning software for ship managers and crewing companies. We found {company}’s address {source: on your website · on LinkedIn}. Would a 20-minute demo be useful? Reply with a time that suits you.

Alex M. · SCG Softo

Why you got this: we contact shipping companies about DAX on the basis of legitimate interest, and remove your work contact after 3 years without a reply from you. Details and your rights: dax.example/privacy
Not interested? Reply “no” — we will not write again.`;

export default function Campaign() {
  const { enums, rulesVersion } = useEnums(); const qc = useQueryClient();
  const [sp] = useSearchParams();
  const [name, setName] = useState(''); const [viewId, setViewId] = useState(sp.get('saved_view') || sp.get('filter[saved_view]') || '');
  const [bgChecked, setBgChecked] = useState(false);
  const [preview, setPreview] = useState<any>(null); const [previewBusy, setPreviewBusy] = useState(false); const [previewErr, setPreviewErr] = useState('');
  const [filterReason, setFilterReason] = useState<string>(''); const [openGroups, setOpenGroups] = useState<Set<string>>(new Set(['do_not_contact']));
  const [lastExport, setLastExport] = useState<any>(null); const [exportBusy, setExportBusy] = useState(false);
  const [markBusy, setMarkBusy] = useState(false);
  const [linkedinBusy, setLinkedinBusy] = useState(false);

  const viewsQ = useQuery({ queryKey: ['saved_views'], queryFn: () => getList('/api/crm/v1/saved_views', { 'page[size]': 100 }) });
  const exportsQ = useQuery({ queryKey: ['exports'], queryFn: () => getList('/api/crm/v1/exports', { include: 'author', 'page[size]': 50 }) });
  const usersQ = useQuery({ queryKey: ['users'], queryFn: () => getList('/api/crm/v1/users', { 'page[size]': 20 }) });

  const filtersFromUrl = useMemo(() => {
    const f: Record<string, any> = {};
    for (const [k, v] of sp.entries()) if (k.startsWith('filter[')) { const key = k.slice(7, -1); if (key !== 'saved_view') f[key] = v.includes(',') ? v.split(',') : v; }
    return f;
  }, [sp]);

  const runPreview = async (bg: boolean) => {
    setPreviewBusy(true); setPreviewErr('');
    try {
      const attrs: any = { bg_register_checked: bg, ...(viewId ? {} : { filters: filtersFromUrl }) };
      const doc = await postRaw('/api/crm/v1/exports/preview', docBody('export_previews', attrs, viewId ? { saved_view: viewId } : {}));
      setPreview(doc.data?.attributes); setBgChecked(bg);
      toast('ok', 'Preview ready', `${doc.data?.attributes?.included_count ?? 0} in, ${doc.data?.attributes?.excluded_count ?? 0} out`);
    } catch (e: any) { setPreviewErr(e.message || 'Preview failed'); } finally { setPreviewBusy(false); }
  };
  useEffect(() => { runPreview(false); /* eslint-disable-next-line */ }, [viewId]);

  const doExport = async () => {
    setExportBusy(true);
    try {
      const attrs: any = { name: name || 'Campaign export', bg_register_checked: bgChecked, ...(viewId ? {} : { filters: filtersFromUrl }) };
      const doc = await postRaw('/api/crm/v1/exports', docBody('exports', attrs, viewId ? { saved_view: viewId } : {}));
      const csv: string = doc.meta?.csv || ''; const filename = doc.meta?.csv_filename || 'campaign.csv';
      if (csv) downloadCSV(filename, csv);
      const created = doc.data;
      setLastExport({ ...(created?.attributes || {}), id: created?.id, _name: name || 'Campaign export' });
      qc.invalidateQueries({ queryKey: ['exports'] }); qc.invalidateQueries({ queryKey: ['today'] });
      toast('ok', 'CSV downloaded — it is available only once', filename);
    } catch (e: any) { toast('err', 'Export failed', e.message); } finally { setExportBusy(false); }
  };

  const markSent = async (exp: any) => {
    setMarkBusy(true);
    try {
      await postRaw(`/api/crm/v1/exports/${exp.id}/mark_sent`, {});
      toast('ok', 'Marked as sent'); qc.invalidateQueries();
    } catch (e: any) { toast('err', 'Could not mark as sent', e.message); } finally { setMarkBusy(false); }
  };

  const planLinkedIn = async () => {
    const consentRows = (preview?.rows || []).filter((r: any) => r.reason === 'consent' && r.person_id);
    const companies: any[] = [...new Map(consentRows.map((r: any) => [r.company_id, r] as [string, any])).values()];
    if (!companies.length) { toast('info', 'No consent-country people with LinkedIn in this preview'); return; }
    if (!confirm(`Plan a “LinkedIn: first message” step for ${companies.length} companies?`)) return;
    setLinkedinBusy(true); let ok = 0;
    try {
      for (const r of companies) {
        try { await postRaw('/api/crm/v1/reminders', docBody('reminders', { due_on: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), text: 'LinkedIn: first message', kind: 'next_step' }, { company: r.company_id, person: r.person_id })); ok++; } catch { /* counted below */ }
      }
      toast('ok', `LinkedIn steps planned for ${ok} companies`); qc.invalidateQueries();
    } finally { setLinkedinBusy(false); }
  };

  const rows: any[] = preview?.rows || [];
  const visibleRows = filterReason ? rows.filter((r: any) => r.reason === filterReason) : rows;
  const hasBg = (preview?.excluded_by_reason?.bgreg || 0) > 0;
  const templateChecks = [
    { ok: true, label: 'States the basis (legitimate interest) and the 3-year removal' },
    { ok: true, label: 'Has a “reply ‘no’” line' },
    { ok: true, label: 'At most one link (privacy page)' },
    { ok: true, label: 'No attachments or images — plain text only' },
  ];

  return (
    <div>
      <div className="page-head">
        <div><h1>Prepare campaign</h1><p className="sub">Who is in, who is out — and why. The CSV is generated once; contacts are marked only when you say “Mark as sent”.</p></div>
        {preview && <div className="head-stats"><div className="stat"><b>{fmtNum(preview.included_count || 0)}</b><span>in</span></div><div className="stat"><b>{fmtNum(preview.excluded_count || 0)}</b><span>left out</span></div></div>}
      </div>

      <div className="step-card mt14">
        <div className="step-head"><span className="step-num">1</span><h3>View</h3></div>
        <p className="small muted mb10">Only companies with “Include in campaigns” are exported. Pick a saved view or use the current Companies filters from the link.</p>
        <div className="flex flex-wrap">
          <span className="f-select"><select aria-label="Saved view" value={viewId} onChange={e => setViewId(e.target.value)}>
            <option value="">Current Companies filters{Object.keys(filtersFromUrl).length ? ` (${Object.keys(filtersFromUrl).length})` : ''}</option>
            {(viewsQ.data?.rows || []).map((v: any) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select></span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => runPreview(bgChecked)} disabled={previewBusy}>{previewBusy ? <span className="spinner dark" /> : '↻'} Re-run preview</button>
        </div>
      </div>

      <div className="step-card">
        <div className="step-head"><span className="step-num">2</span><h3>Who is in, who is out</h3></div>
        {previewErr && <ErrorPanel error={{ message: previewErr }} onRetry={() => runPreview(bgChecked)} />}
        {previewBusy && !preview ? <Skeleton lines={6} /> : preview ? (
          <>
            <p className="small muted mb10">Country rules · version {preview.country_rules_version}, {preview.companies_in_view} companies in view · <b>{fmtNum(preview.included_count)} in</b>, <b>{fmtNum(preview.excluded_count)} out</b> — every address counts under its first matching reason.</p>
            {(preview.groups || []).map((g: any) => (
              <div className="reason-group" key={g.value}>
                <button type="button" className="reason-group-head" onClick={() => { const n = new Set(openGroups); n.has(g.value) ? n.delete(g.value) : n.add(g.value); setOpenGroups(n); }}>
                  <span>{openGroups.has(g.value) ? '▾' : '▸'}</span> {g.label}
                  <span className="cnt">{fmtNum((g.reasons || []).reduce((a: number, r: any) => a + (r.count || 0), 0))}</span>
                </button>
                {openGroups.has(g.value) && (
                  <div style={{ padding: '6px 12px 12px' }}>
                    {(g.reasons || []).map((r: any) => (
                      <button key={r.value} type="button" onClick={() => setFilterReason(filterReason === r.value ? '' : r.value)} title={r.hint || ''}
                        style={{ display: 'flex', width: '100%', gap: 10, alignItems: 'center', textAlign: 'left', border: '1px solid var(--line2)', background: filterReason === r.value ? 'rgba(198,156,109,.16)' : 'rgba(255,255,255,.03)', borderRadius: 11, padding: '9px 13px', marginTop: 7, cursor: 'pointer', fontSize: 14 }}>
                        <span className="grow"><b>{r.label}</b>{r.hint && <span className="sub-cell muted">{r.hint}</span>}</span><b>{fmtNum(r.count)}</b>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {preview.excluded_by_reason?.consent > 0 && (
              <div className="notice notice-blue"><span><b>No cold email to these countries.</b> Plan a LinkedIn first message instead.</span>
                <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} disabled={linkedinBusy} onClick={planLinkedIn}>{linkedinBusy && <span className="spinner dark" />}Plan LinkedIn</button></div>
            )}
            {hasBg && (
              <label className="check mt8"><input type="checkbox" checked={bgChecked} onChange={e => runPreview(e.target.checked)} /> Bulgaria: checked against the register today{bgChecked ? ' ✓' : ''}</label>
            )}
            <div className="tbl-wrap mt14">
              <div className="flex mb10"><b className="small">{filterReason ? `${enumLabel(enums, 'exclusion_reason', filterReason)} — ` : 'All rows — '}{visibleRows.length} shown</b>{filterReason && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilterReason('')}>Show all</button>}<span className="grow" /><button type="button" className="btn btn-ghost btn-sm" onClick={() => {
                const lines = [['Company', 'Person', 'Address', 'Type', 'Country', 'Reason'].join(','), ...visibleRows.map((r: any) => [r.company_name, r.person_name || 'team', r.address, r.kind, r.country_name || r.country_iso || '', r.reason ? enumLabel(enums, 'exclusion_reason', r.reason) : 'in'].map(csvEscape).join(','))];
                downloadCSV('campaign-preview.csv', lines.join('\n'));
              }}>Export preview CSV</button></div>
              <table className="tbl"><thead><tr><th>Company · person</th><th>Address</th><th>Type</th><th>Country</th><th>Reason</th></tr></thead>
                <tbody>{visibleRows.slice(0, 60).map((r: any, i: number) => (
                  <tr key={i}><td><b>{r.company_name}</b><span className="sub-cell">{r.person_name || 'team (company address)'}</span></td><td>{r.address || '—'}</td><td>{r.kind === 'general' ? 'Company' : 'Named'}</td><td>{r.country_name || r.country_iso || '—'}</td>
                    <td>{r.reason ? <Pill tone={r.reason === 'dnc' || r.reason === 'bounced' ? 'red' : r.reason === 'consent' ? 'gold' : 'grey'}>{enumLabel(enums, 'exclusion_reason', r.reason)}</Pill> : <Pill tone="ok">In</Pill>}</td></tr>
                ))}{visibleRows.length === 0 && <tr><td colSpan={5}><Empty title="No rows for this reason." /></td></tr>}</tbody></table>
              {visibleRows.length > 60 && <p className="small muted mt8">Showing first 60 of {visibleRows.length}.</p>}
            </div>
          </>
        ) : null}
      </div>

      <div className="step-card">
        <div className="step-head"><span className="step-num">3</span><h3>First email · plain text</h3></div>
        <div className="template-box">{TEMPLATE}</div>
        <h4 style={{ margin: '14px 0 4px', fontSize: 14 }}>Checks on the text</h4>
        <ul className="check-list">{templateChecks.map((c, i) => <li key={i}><span className={c.ok ? 'ok' : 'bad'}>{c.ok ? '✓' : '✕'}</span><span>{c.label}</span></li>)}</ul>
      </div>

      <div className="step-card">
        <div className="step-head"><span className="step-num">4</span><h3>Download CSV{preview ? ` · ${fmtNum(preview.included_count || 0)} rows` : ''}</h3></div>
        <p className="small muted mb10">Columns: name, email, company, country, source. The file is generated once — to send another wave, create a new export.</p>
        <div className="inline-form">
          <Field label="Export name"><input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Ship mgmt + Crewing · EU — December wave" /></Field>
          <button type="button" className="btn btn-primary" disabled={exportBusy || !preview || preview.included_count === 0} onClick={doExport}>{exportBusy ? <span className="spinner" /> : '⭳'} Download CSV{preview ? ` · ${preview.included_count} rows` : ''}</button>
        </div>
        {lastExport && (
          <div className="notice notice-blue mt14"><span><b>{lastExport.name || lastExport._name}</b> — {fmtNum(lastExport.included_count || preview?.included_count || 0)} rows downloaded. Now send from your mailboxes, then mark as sent.</span></div>
        )}
      </div>

      <div className="step-card">
        <div className="step-head"><span className="step-num">5</span><h3>Mark as sent</h3></div>
        <p className="small muted mb10">Sets the last outbound contact and the Art. 14 notice date for everyone in the file, and writes the export to each company journal. Can be done once.</p>
        {lastExport ? (
          lastExport.marked_sent_at ? <Pill tone="ok">Sent {fmtDateTime(lastExport.marked_sent_at)}</Pill> :
          <button type="button" className="btn btn-primary" disabled={markBusy} onClick={() => markSent(lastExport)}>{markBusy && <span className="spinner" />}Mark as sent</button>
        ) : <p className="small muted">Download a CSV first — the export you mark appears here and in the log below.</p>}
      </div>

      <div className="panel">
        <h2>Export log</h2>
        <p className="panel-sub">Every export, forever. The CSV itself is never stored.</p>
        {exportsQ.isLoading ? <Skeleton lines={4} /> : exportsQ.error ? <ErrorPanel error={exportsQ.error} onRetry={() => exportsQ.refetch()} /> : (
          <div className="tbl-wrap mt14"><table className="tbl"><thead><tr><th>When</th><th>View / name</th><th>Country rules</th><th>Exported</th><th>Left out</th><th>Who</th><th>Sent</th><th /></tr></thead>
            <tbody>{(exportsQ.data?.rows || []).map((e: any) => (
              <tr key={e.id}>
                <td>{fmtDateTime(e.created_at)}</td><td><b>{e.name}</b>{e.saved_view ? <span className="sub-cell">saved view</span> : null}</td>
                <td>v{e.country_rules_version}</td><td>{fmtNum(e.included_count)}</td><td>{fmtNum(e.excluded_count)}</td>
                <td>{e.author?.name || '—'}</td>
                <td>{e.marked_sent_at ? <Pill tone="ok">Sent {fmtDate(e.marked_sent_at.slice(0, 10))}</Pill> : <span className="muted">Not sent</span>}</td>
                <td>{!e.marked_sent_at && <button type="button" className="btn btn-ghost btn-sm" onClick={() => markSent(e)}>Mark sent</button>}</td>
              </tr>
            ))}{!(exportsQ.data?.rows || []).length && <tr><td colSpan={8}><Empty title="No exports yet." /></td></tr>}</tbody></table></div>
        )}
      </div>
    </div>
  );
}
