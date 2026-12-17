import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiFetch, getList } from '../api';
import { ErrorPanel, Pill, Skeleton, enumLabel, fmtDate, fmtNum, useEnums } from '../ui';

const STAGES = ['planned_for_contact', 'contact_attempted', 'interested', 'demo_requested', 'negotiations', 'client'];
const CLOSED = ['contact_failed', 'postponed', 'not_interested', 'offer_rejected', 'negotiations_failed', 'failed', 'past_client'];

export default function Pipeline() {
  const { enums, today } = useEnums(); const navigate = useNavigate();
  const [view, setView] = useState<'board' | 'flow' | 'table'>('board');
  const [mine, setMine] = useState(false);
  const [source, setSource] = useState('all');
  const [selectedNode, setSelectedNode] = useState<any>(null);
  const to = today || new Date().toISOString().slice(0, 10);
  const from = (() => { const d = new Date(to + 'T12:00:00'); d.setDate(d.getDate() - 90); return d.toISOString().slice(0, 10); })();

  const colsQ = useQuery({
    queryKey: ['pipeline-cols', mine], queryFn: async () => {
      const out: Record<string, any> = {};
      await Promise.all(STAGES.map(async s => {
        const p: Record<string, any> = { include: 'country', sort: 'next_step', 'page[size]': 8, 'filter[client_status]': s };
        if (mine) p['filter[owner]'] = 'me';
        out[s] = await getList('/api/crm/v1/companies', p);
      }));
      return out;
    },
  });
  const closedQ = useQuery({
    queryKey: ['pipeline-closed', mine], queryFn: async () => {
      const out: Record<string, any> = {};
      await Promise.all(CLOSED.map(async s => {
        const p: Record<string, any> = { 'page[size]': 1, 'filter[client_status]': s };
        if (mine) p['filter[owner]'] = 'me';
        out[s] = await getList('/api/crm/v1/companies', p);
      }));
      return out;
    },
  });
  const funnelQ = useQuery({ queryKey: ['funnel', source, from, to], queryFn: () => apiFetch(`/api/crm/v1/reports/funnel?from=${from}&to=${to}&source=${source}`), enabled: view !== 'board' });
  const funnel = funnelQ.data?.data?.attributes;

  const openCompanies = (status: string) => navigate(`/companies?${new URLSearchParams({ 'filter[client_status]': status, ...(mine ? { 'filter[owner]': 'me' } : {}) })}`);

  return (
    <div>
      <div className="page-head">
        <div><h1>Pipeline</h1><p className="sub">Six stages from planned to client. Dragging isn’t needed — open a card and change its status properly.</p></div>
        <span className="grow" />
        <div className="seg" role="group" aria-label="View">
          <button type="button" className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>Board</button>
          <button type="button" className={view === 'flow' ? 'on' : ''} onClick={() => setView('flow')}>Flow</button>
          <button type="button" className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>Table</button>
        </div>
        <div className="seg" role="group" aria-label="Owner">
          <button type="button" className={!mine ? 'on' : ''} onClick={() => setMine(false)}>Everyone</button>
          <button type="button" className={mine ? 'on' : ''} onClick={() => setMine(true)}>Mine</button>
        </div>
      </div>

      {(view === 'flow' || view === 'table') && (
        <div className="filter-bar mt14">
          <span className="f-select"><select aria-label="Funnel source" value={source} onChange={e => setSource(e.target.value)}>
            <option value="all">All sources</option><option value="linkedin">LinkedIn</option><option value="old_crm">Old CRM</option><option value="our_base">Our base</option>
          </select></span>
          <span className="small muted">Cohort: entered “Planned” between {fmtDate(from)} and {fmtDate(to)}.</span>
        </div>
      )}

      {view === 'board' && (
        <>
          {colsQ.isLoading ? <Skeleton lines={6} /> : colsQ.error ? <ErrorPanel error={colsQ.error} onRetry={() => colsQ.refetch()} /> : (
            <div className="pipe-board mt14">
              {STAGES.map(s => {
                const col = colsQ.data?.[s]; const rows = col?.rows || []; const count = col?.meta?.record_count ?? 0;
                return (
                  <div className="pipe-col" key={s}>
                    <div className="pipe-col-head"><span className="chip-dot" style={{ background: '#4A90D9' }} />{enumLabel(enums, 'client_status', s)}<span className="count">{fmtNum(count)}</span></div>
                    {rows.map((c: any) => (
                      <div key={c.id} className="pipe-card" role="button" tabIndex={0} onClick={() => navigate(`/companies/${c.id}`)} onKeyDown={e => { if (e.key === 'Enter') navigate(`/companies/${c.id}`); }}>
                        <div className="nm">{c.name}</div>
                        <div className="mt">{c.country?.name || 'No country'} · {c.people_count ?? 0} people</div>
                        <div className="mt">{c.next_step_state === 'none' ? 'No next step' : `${c.next_step_state} · ${c.next_step_on ? fmtDate(c.next_step_on) : ''}`}</div>
                      </div>
                    ))}
                    {count > rows.length && <button type="button" className="btn btn-ghost btn-sm" style={{ width: '100%' }} onClick={() => openCompanies(s)}>+ {fmtNum(count - rows.length)} more</button>}
                    {rows.length === 0 && <p className="small muted">Empty</p>}
                  </div>
                );
              })}
            </div>
          )}
          <div className="panel mt14">
            <h2 style={{ fontSize: 15 }}>Closed &amp; postponed</h2>
            <div className="flex flex-wrap mt8">
              {CLOSED.map(s => (
                <button type="button" key={s} className="btn btn-ghost btn-sm" onClick={() => openCompanies(s)}>
                  <Pill tone={s === 'past_client' ? 'grey' : s === 'postponed' ? 'gold' : 'red'}>{enumLabel(enums, 'client_status', s)}</Pill> {fmtNum(closedQ.data?.[s]?.meta?.record_count || 0)}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {(view === 'flow' || view === 'table') && (
        funnelQ.isLoading ? <div className="panel mt14"><Skeleton lines={7} /></div> : funnelQ.error ? <ErrorPanel error={funnelQ.error} onRetry={() => funnelQ.refetch()} /> : funnel ? (
          view === 'table' ? (
            <div className="panel mt14">
              <div className="tbl-wrap"><table className="tbl">
                <thead><tr><th>Stage</th><th>Reached</th><th>Moved on</th><th>Still here</th><th>Postponed</th><th>Lost</th><th>Moved, %</th><th>Median days to next</th></tr></thead>
                <tbody>{funnel.steps.map((s: any) => (
                  <tr key={s.stage}><td><b>{s.label}</b></td><td>{s.reached}</td><td>{s.moved}</td><td>{s.still}</td><td>{s.postponed}</td><td>{s.lost}</td><td>{s.moved_share != null ? s.moved_share + '%' : '—'}</td><td>{s.median_days_to_next ?? '—'}</td></tr>
                ))}</tbody>
              </table></div>
              <BySource funnel={funnel} enums={enums} />
            </div>
          ) : (
            <div className="panel mt14">
              <p className="small muted mb10">Legend: <span className="chip-dot" style={{ background: '#4A90D9' }} /> moved on · <span className="chip-dot" style={{ background: '#7C8AA0' }} /> still here · <span className="chip-dot" style={{ background: '#C69C6D' }} /> postponed · <span className="chip-dot" style={{ background: '#E06A5F' }} /> lost. Click a node for detail.</p>
              <div>
                {(funnel.nodes || []).filter((n: any) => n.count > 0).map((n: any) => {
                  const max = Math.max(...(funnel.nodes || []).map((x: any) => x.count), 1);
                  const color = n.type === 'stage' ? '#4A90D9' : n.type === 'still' ? '#7C8AA0' : n.type === 'postponed' ? '#C69C6D' : '#E06A5F';
                  return (
                    <div className="funnel-row" key={n.id}>
                      <div className="funnel-label">{n.label}</div>
                      <div className="funnel-bar-wrap">
                        <button type="button" onClick={() => setSelectedNode(n)} style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', padding: 0 }} aria-label={`${n.label}: ${n.count}`}>
                          <div className="funnel-bar" style={{ width: `${Math.max(4, (n.count / max) * 100)}%`, background: color }} />
                        </button>
                      </div>
                      <b style={{ minWidth: 44, textAlign: 'right' }}>{fmtNum(n.count)}</b>
                    </div>
                  );
                })}
              </div>
              {selectedNode && (
                <div className="notice notice-grey mt14">
                  <span style={{ flex: 1 }}><b>{selectedNode.label}</b> — {fmtNum(selectedNode.count)} companies.
                    {selectedNode.reasons?.length ? ` Reasons: ${selectedNode.reasons.map((r: any) => `${r.label} ${r.count}`).join(', ')}.` : ''}
                    {(() => { const step = (funnel.steps || []).find((s: any) => s.stage === selectedNode.key); return step?.median_days_to_next != null ? ` Median ${step.median_days_to_next} days to the next stage.` : ''; })()}
                  </span>
                  {selectedNode.type === 'stage' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => openCompanies(selectedNode.key)}>Open these {selectedNode.count} companies</button>}
                </div>
              )}
              <BySource funnel={funnel} enums={enums} />
            </div>
          )
        ) : null
      )}
    </div>
  );
}

function BySource({ funnel, enums }: { funnel: any; enums: any }) {
  const rows = funnel.by_source || [];
  if (!rows.length) return null;
  return (
    <div className="mt14">
      <h3 style={{ fontSize: 15, marginBottom: 8 }}>By source</h3>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Source</th><th>Entered</th><th>Attempted → interested</th></tr></thead>
        <tbody>{rows.map((r: any, i: number) => <tr key={i}><td>{enumLabel(enums, 'crm_source', r.source, r.source)}</td><td>{r.entered ?? r.reached ?? '—'}</td><td>{r.attempted_to_interested_pct != null ? r.attempted_to_interested_pct + '%' : r.attempted_to_interested != null ? fmtNum(r.attempted_to_interested) + '%' : '—'}</td></tr>)}</tbody></table></div>
    </div>
  );
}
