import React, { useEffect, useRef, useState } from 'react';
import { Command } from 'cmdk';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle, ArrowRight, Building2, Clock3, Kanban, LayoutDashboard, Search, Send, ShieldCheck, Sparkles, UserPlus, X, Zap,
} from 'lucide-react';
import { apiFetch, getList } from './api';
import { fmtDate, useDebounced } from './ui';

/* ================= Command palette (⌘K) ================= */
export function CommandPalette({ open, onClose, onAddPerson }: { open: boolean; onClose: () => void; onAddPerson: () => void }) {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const dValue = useDebounced(value, 220);
  useEffect(() => { if (open) setValue(''); }, [open]);
  useEffect(() => {
    if (!open) return;
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', fn); return () => document.removeEventListener('keydown', fn);
  }, [open, onClose]);

  const companiesQ = useQuery({
    queryKey: ['palette-companies', dValue], enabled: open && dValue.trim().length >= 2,
    queryFn: () => getList('/api/crm/v1/companies', { 'filter[q]': dValue.trim(), 'page[size]': 6, include: 'country' }),
  });

  if (!open) return null;
  const go = (to: string) => { onClose(); navigate(to); };
  const nav = [
    { label: 'Today — your day at a glance', icon: <LayoutDashboard size={17} />, hint: '⌘1', run: () => go('/today') },
    { label: 'Companies — all', icon: <Building2 size={17} />, hint: '⌘2', run: () => go('/companies') },
    { label: 'Companies — overdue next steps', icon: <AlertTriangle size={17} />, hint: '', run: () => go('/companies?filter[next_step_state]=overdue') },
    { label: 'Companies — in work, no next step', icon: <Clock3 size={17} />, hint: '', run: () => go('/companies?filter[in_work]=true&filter[next_step_state]=none') },
    { label: 'Prepare campaign — who is in, who is out', icon: <Send size={17} />, hint: '⌘3', run: () => go('/campaign') },
    { label: 'Contact rules — countries & do-not-contact', icon: <ShieldCheck size={17} />, hint: '⌘4', run: () => go('/rules') },
    { label: 'Pipeline — board & funnel', icon: <Kanban size={17} />, hint: '⌘5', run: () => go('/pipeline') },
  ];
  const filteredNav = nav.filter(n => !value.trim() || n.label.toLowerCase().includes(value.trim().toLowerCase()));
  const companies = companiesQ.data?.rows || [];

  return (
    <>
      <div className="cmdk-overlay" onClick={onClose} />
      <Command className="cmdk-root" label="Command palette" shouldFilter={false} loop>
        <div className="cmdk-input">
          <Search size={19} />
          <Command.Input value={value} onValueChange={setValue} placeholder="Search companies, jump to views, run actions…" autoFocus />
          <kbd>esc</kbd>
        </div>
        <Command.List className="cmdk-list">
          {companies.length > 0 && (
            <Command.Group heading="Companies">
              <div className="cmdk-group-label">Companies</div>
              {companies.map((c: any) => (
                <Command.Item key={c.id} value={`company-${c.id}`} className="cmdk-item" onSelect={() => go(`/companies/${c.id}`)}>
                  <Building2 size={17} />
                  <span>{c.name}<span className="sub-cell">{c.country?.name || 'No country'}</span></span>
                  <span className="tail"><ArrowRight size={15} /></span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          {filteredNav.length > 0 && (
            <div>
              <div className="cmdk-group-label">Go to</div>
              {filteredNav.map((n, i) => (
                <Command.Item key={n.label} value={`nav-${i}`} className="cmdk-item" onSelect={n.run}>
                  {n.icon}<span>{n.label}</span>
                  <span className="tail">{n.hint && <kbd>{n.hint}</kbd>}<ArrowRight size={15} /></span>
                </Command.Item>
              ))}
            </div>
          )}
          <div>
            <div className="cmdk-group-label">Actions</div>
            <Command.Item value="act-add-person" className="cmdk-item" onSelect={() => { onClose(); onAddPerson(); }}>
              <UserPlus size={17} /><span>Add person</span><span className="tail"><kbd>⌘N</kbd></span>
            </Command.Item>
            <Command.Item value="act-overdue" className="cmdk-item" onSelect={() => go('/companies?filter[next_step_state]=overdue')}>
              <Zap size={17} /><span>Show overdue steps</span>
            </Command.Item>
          </div>
          {!companies.length && !filteredNav.length && dValue.trim().length >= 2 && !companiesQ.isFetching && (
            <div className="cmdk-empty">No companies match “{dValue}”.</div>
          )}
          {companiesQ.isFetching && <div className="cmdk-empty">Searching companies…</div>}
        </Command.List>
        <div className="cmdk-footer"><span><kbd>↑↓</kbd> navigate</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span><span style={{ marginLeft: 'auto' }}>SCG CRM ⌘K</span></div>
      </Command>
    </>
  );
}

/* ================= AI Copilot dock ================= */
interface ChatAction { label: string; to?: string; act?: 'addPerson' }
interface Msg { role: 'user' | 'ai'; text: string; actions?: ChatAction[] }

export function CopilotPanel({ onClose, onAddPerson, userName }: { onClose: () => void; onAddPerson: () => void; userName: string }) {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([{
    role: 'ai',
    text: `Hi ${userName.split(' ')[0]} — I watch your CRM signals (due dates, first-contact deadlines, stuck deals) and can act on them. Ask me to “show overdue steps”, “who needs a first contact”, or type a company name.`,
  }]);
  const [thinking, setThinking] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const timer = useRef<any>(null);

  const todayQ = useQuery({ queryKey: ['today', 'mine'], queryFn: () => apiFetch('/api/crm/v1/today?scope=mine') });
  const t = todayQ.data?.data?.attributes || {};
  const todayStr: string = t.date || '';
  const daysAgo = (iso?: string) => { if (!iso || !todayStr) return 0; return Math.round((new Date(todayStr + 'T12:00:00').getTime() - new Date(iso + 'T12:00:00').getTime()) / 86400000); };
  const oldest = [...(t.overdue || [])].sort((a: any, b: any) => String(a.due_on).localeCompare(String(b.due_on)))[0];

  useEffect(() => { bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' }); }, [msgs, thinking]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const runAction = (a: ChatAction) => { if (a.act === 'addPerson') onAddPerson(); else if (a.to) navigate(a.to); onClose(); };

  const respond = async (raw: string) => {
    const text = raw.trim(); if (!text) return;
    setMsgs(m => [...m, { role: 'user', text }]); setInput(''); setThinking(true);
    const lower = text.toLowerCase();
    const reply = async (msg: Msg) => { await new Promise(r => { timer.current = setTimeout(r, 550); }); setThinking(false); setMsgs(m => [...m, msg]); };

    if (/overdue|простроч|просроч/.test(lower)) {
      return reply({ role: 'ai', text: `You have ${t.overdue?.length || 0} overdue steps${oldest ? ` — the oldest is “${oldest.text}” at ${oldest.company?.name} (due ${fmtDate(oldest.due_on)}, ${daysAgo(oldest.due_on)} days ago)` : ''}.`, actions: [{ label: 'Review overdue steps', to: '/companies?filter[next_step_state]=overdue' }] });
    }
    if (/no next step|stuck|без кроку|застря/.test(lower)) {
      return reply({ role: 'ai', text: `${t.no_next_step?.length || 0} companies are in work without a next step. They go cold quietly — worth a pass.`, actions: [{ label: 'See companies with no next step', to: '/companies?filter[in_work]=true&filter[next_step_state]=none' }] });
    }
    if (/first contact|перший контакт|notice|повідомлення/.test(lower)) {
      const due = t.first_contact_due || [];
      const urgent = due.find((f: any) => f.days_left <= 7);
      return reply({ role: 'ai', text: due.length ? `${due.length} people are inside the 30-day first-contact window${urgent ? ` — ${urgent.person.full_name} (${urgent.company.name}) is ${urgent.days_left < 0 ? `${Math.abs(urgent.days_left)} days overdue` : 'due within a week'}` : ''}.` : 'Nobody is inside the first-contact window right now.', actions: [{ label: 'Open Today', to: '/today' }] });
    }
    if (/pipeline|funnel|воронк|конвейер/.test(lower)) {
      return reply({ role: 'ai', text: 'The pipeline shows all six stages as a board, plus the funnel flow with medians and loss reasons. Column counts update live.', actions: [{ label: 'Open Pipeline', to: '/pipeline' }] });
    }
    if (/campaign|export|csv|розсил|кампан/.test(lower)) {
      return reply({ role: 'ai', text: 'Prepare campaign walks you through who is excluded and why (do-not-contact → country rules → address quality), then generates the CSV once.', actions: [{ label: 'Prepare campaign', to: '/campaign' }] });
    }
    if (/rules|do.?not.?contact|dnc|не пиши|правила/.test(lower)) {
      return reply({ role: 'ai', text: 'Contact rules hold country regimes, the do-not-contact list and the data-requests log — the permission layer of the CRM.', actions: [{ label: 'Open Contact rules', to: '/rules' }] });
    }
    if (/add person|new person|nova|нова людина|add contact/.test(lower)) {
      return reply({ role: 'ai', text: 'Opening the new-person form. Remember: source, collected date and legal basis are required — email is optional.', actions: [{ label: 'Add person', act: 'addPerson' }] });
    }
    if (/^hi|hello|привіт|добрий/.test(lower)) {
      return reply({ role: 'ai', text: `Hello. Today you have ${t.overdue?.length || 0} overdue steps and ${t.today?.length || 0} due today. Want the overdue list?`, actions: [{ label: 'Show overdue steps', to: '/companies?filter[next_step_state]=overdue' }] });
    }
    // treat as company search
    try {
      const doc = await getList('/api/crm/v1/companies', { 'filter[q]': text, 'page[size]': 5, include: 'country' });
      const rows = doc.rows || [];
      if (rows.length) {
        return reply({ role: 'ai', text: `Found ${rows.length} compan${rows.length === 1 ? 'y' : 'ies'} matching “${text}”:`, actions: rows.map((c: any) => ({ label: c.name, to: `/companies/${c.id}` })) });
      }
    } catch { /* fall through */ }
    return reply({ role: 'ai', text: `I couldn't match “${text}” to a company or a known intent. Try “show overdue steps”, “first contact due”, “prepare campaign”, or just a company name like “Bosphorus”.`, actions: [{ label: 'Open command palette search', act: 'addPerson' }] });
  };

  const chips = [
  'Show overdue steps',
  'Who needs first contact?',
  'Companies with no next step',
  'Open pipeline',
  'Win rate / conversion',
  'About to go cold / out of touch',
  'Recommend next best action'
];

  return (
    <motion.aside className="copilot" initial={{ opacity: 0, x: 40, scale: .98 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 40, scale: .98 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }} aria-label="AI Copilot">
      <div className="copilot-head">
        <span className="copilot-orb"><Sparkles size={20} /></span>
        <div className="grow"><h3>SCG Copilot</h3><p>Signals → actions · you approve everything</p></div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close copilot"><X size={16} /></button>
      </div>
      <div className="copilot-body" ref={bodyRef}>
        {oldest && (
          <div className="insight-card">
            <b><AlertTriangle size={14} style={{ verticalAlign: -2, marginRight: 6, color: 'var(--gold-bright)' }} />{t.overdue.length} overdue steps</b>
            <p>Oldest: “{oldest.text}” — {oldest.company?.name}, due {fmtDate(oldest.due_on)}.</p>
            <div className="insight-signal">signal · due_on &lt; today · {daysAgo(oldest.due_on)}d overdue</div>
            <button type="button" className="btn btn-gold btn-sm" onClick={() => { navigate('/companies?filter[next_step_state]=overdue'); onClose(); }}>Review overdue</button>
          </div>
        )}
        {(t.first_contact_due || []).length > 0 && (
          <div className="insight-card blue">
            <b><Clock3 size={14} style={{ verticalAlign: -2, marginRight: 6, color: '#9CC4EC' }} />First contact window closing</b>
            <p>{t.first_contact_due.length} people collected less than 30 days ago still need a first message with the Art. 14 notice.</p>
            <div className="insight-signal">signal · notice_due_on − today ≤ 30d</div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { navigate('/today'); onClose(); }}>See in Today</button>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`chat-msg ${m.role === 'ai' ? 'ai' : 'user'}`}>
            {m.text}
            {m.actions && m.actions.length > 0 && (
              <div className="acts">{m.actions.map((a, j) => <button type="button" key={j} className="btn btn-ghost btn-sm" onClick={() => runAction(a)}>{a.label}<ArrowRight size={14} /></button>)}</div>
            )}
          </div>
        ))}
        {thinking && <div className="chat-msg ai typing" aria-label="Copilot is thinking"><i /><i /><i /></div>}
      </div>
      <div className="copilot-chips">
        {chips.map(c => <button type="button" key={c} onClick={() => respond(c)}>{c}</button>)}
      </div>
      <form className="copilot-input" onSubmit={e => { e.preventDefault(); respond(input); }}>
        <input value={input} onChange={e => setInput(e.target.value)} placeholder="Ask, search a company, or type “overdue”…" aria-label="Message Copilot" />
        <button type="submit" className="btn btn-gold btn-sm" disabled={!input.trim() || thinking} aria-label="Send"><Send size={15} /></button>
      </form>
    </motion.aside>
  );
}
