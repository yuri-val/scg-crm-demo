import React, { useEffect, useState } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Building2, Kanban, LayoutDashboard, Search, Send, ShieldCheck, Sparkles, X } from 'lucide-react';
import { clearTokens, getList, getTokens, setOnUnauthorized, signIn, signOut, validateToken } from './api';
import { PersonDialog } from './dialogs';
import { CommandPalette, CopilotPanel } from './ai';
import { Avatar, EnumProvider, Logo, Modal, Skeleton, ThemeToggle, Toasts, toast } from './ui';
import Today from './pages/Today';
import Companies from './pages/Companies';
import CompanyCard from './pages/CompanyCard';
import Campaign from './pages/Campaign';
import Rules from './pages/Rules';
import Pipeline from './pages/Pipeline';

export default function App() {
  return (
    <EnumProvider>
      <BrowserRouter basename={(((import.meta as any).env.BASE_URL || '/').replace(/\/$/, '') || undefined)}>
        <Shell />
        <Toasts />
      </BrowserRouter>
    </EnumProvider>
  );
}

function Shell() {
  const navigate = useNavigate(); const location = useLocation(); const qc = useQueryClient();
  const [user, setUser] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [noAccess, setNoAccess] = useState<any>(null);
  const [returnTo, setReturnTo] = useState<string>('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [addPersonOpen, setAddPersonOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    setOnUnauthorized(() => { clearTokens(); setUser(null); setReturnTo(location.pathname + location.search); });
  }, [location.pathname]);

  useEffect(() => {
    (async () => {
      const t = getTokens();
      if (!t?.['access-token']) { setAuthReady(true); return; }
      try {
        const u: any = await validateToken();
        if (u?.crm_access === false) setNoAccess(u); else setUser(u);
      } catch { clearTokens(); setUser(null); }
      finally { setAuthReady(true); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Spotlight tracking: panels glow under the cursor (Aceternity-style spotlight cards)
  useEffect(() => {
    const fn = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest?.('.panel,.step-card') as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
      el.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
    };
    document.addEventListener('mousemove', fn); return () => document.removeEventListener('mousemove', fn);
  }, []);

  // Keyboard-first navigation (2026 standard): ⌘K palette · ⌘J copilot · g-sequences · ? shortcuts
  useEffect(() => {
    if (!user) return;
    let lastG = 0;
    const isTyping = (e: KeyboardEvent) => /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName || '');
    const fn = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(v => !v); return; }
      if (mod && e.key.toLowerCase() === 'j') { e.preventDefault(); setCopilotOpen(v => !v); return; }
      if (isTyping(e)) return;
      if (e.key === '?' ) { setShortcutsOpen(v => !v); return; }
      if (e.key.toLowerCase() === 'g') { lastG = Date.now(); return; }
      if (Date.now() - lastG < 700) {
        const map: Record<string, string> = { t: '/today', c: '/companies', e: '/campaign', r: '/rules', p: '/pipeline' };
        const to = map[e.key.toLowerCase()];
        if (to) { e.preventDefault(); navigate(to); lastG = 0; }
      }
    };
    document.addEventListener('keydown', fn); return () => document.removeEventListener('keydown', fn);
  }, [user, navigate]);

  const handleSignIn = async (email: string, password: string) => {
    const u: any = await signIn(email, password);
    if (u?.crm_access === false) { setNoAccess(u); return; }
    setNoAccess(null); setUser(u); qc.invalidateQueries();
    const dest = returnTo && returnTo !== '/login' ? returnTo : '/today';
    setReturnTo(''); navigate(dest, { replace: true });
  };
  const handleSignOut = async () => {
    await signOut(); setUser(null); setNoAccess(null); qc.clear(); navigate('/login', { replace: true });
  };

  if (!authReady) return <div className="login-screen"><div className="login-card"><Skeleton lines={5} /></div></div>;
  if (noAccess) return <NoAccess user={noAccess} onSignOut={handleSignOut} />;
  if (!user) return <Login onSignIn={handleSignIn} />;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link to="/today" aria-label="SCG CRM home" style={{ textDecoration: 'none', color: 'inherit' }}><Logo /></Link>
        <div className="search-box"><Search size={16} /><input placeholder="Search companies ↵" aria-label="Search companies" onKeyDown={e => { if (e.key === 'Enter') navigate(`/companies?${new URLSearchParams({ 'filter[q]': (e.target as HTMLInputElement).value })}`); }} /><kbd>↵</kbd></div>
        <nav aria-label="Main">
          <NavItem to="/today" icon={<LayoutDashboard size={18} />} label="Today" kbd="g t" />
          <NavItem to="/companies" icon={<Building2 size={18} />} label="Companies" kbd="g c" />
          <NavItem to="/campaign" icon={<Send size={18} />} label="Campaigns" kbd="g e" />
          <NavItem to="/rules" icon={<ShieldCheck size={18} />} label="Contact rules" kbd="g r" />
          <NavItem to="/pipeline" icon={<Kanban size={18} />} label="Pipeline" kbd="g p" badge="V2" />
        </nav>
        <SavedViewsNav />
        <div className="sidebar-foot">
          <div style={{ position: 'relative' }}>
            <button type="button" className="user-chip" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => setMenuOpen(v => !v)} aria-haspopup="menu" aria-expanded={menuOpen}>
              <Avatar name={user.name} size={36} />
              <span className="who"><b>{user.name}</b><span>{user.role === 'admin' ? 'Admin' : 'Editor'} · SCG CRM</span></span>
              <span style={{ marginLeft: 'auto', color: 'var(--muted)' }}>▾</span>
            </button>
            {menuOpen && (
              <div role="menu" style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, right: 0, background: '#101A2E', border: '1px solid var(--line)', borderRadius: 16, boxShadow: 'var(--shadow)', padding: 8, zIndex: 5 }}>
                <div className="small muted" style={{ padding: '6px 10px' }}>{user.email}</div>
                <button type="button" className="nav-item" role="menuitem" onClick={() => { setMenuOpen(false); handleSignOut(); }}>Sign out</button>
                <button type="button" className="nav-item" role="menuitem" onClick={() => { setMenuOpen(false); setShortcutsOpen(true); }}>Keyboard shortcuts <span style={{ marginLeft: 'auto' }}><kbd>?</kbd></span></button>
              </div>
            )}
          </div>
          <p className="small" style={{ color: 'var(--faint)', padding: '10px 6px 0', fontSize: 11.5 }}>
            <kbd>⌘K</kbd> search · <kbd>⌘J</kbd> copilot · <kbd>?</kbd> shortcuts
          </p>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button type="button" className="crumb-back" aria-label="Go back" onClick={() => navigate(-1)}>←</button>
          <nav className="crumbs" aria-label="Breadcrumb"><Link to="/today" style={{ color: 'inherit', textDecoration: 'none' }}>Dashboard</Link><span>/</span><b>{pageTitle(location.pathname)}</b></nav>
          <div className="topbar-right">
            <ThemeToggle />
            <button type="button" className="cmd-trigger" onClick={() => setPaletteOpen(true)} aria-label="Open command palette">
              <Search size={16} /><span className="growhint">Ask Copilot or search anything…</span><kbd>⌘K</kbd>
            </button>
            <button type="button" className={`copilot-toggle ${copilotOpen ? '' : 'off'}`} onClick={() => setCopilotOpen(v => !v)} aria-pressed={copilotOpen}>
              <Sparkles size={16} /> Copilot <kbd style={{ background: 'rgba(0,0,0,.18)', borderColor: 'transparent', color: 'inherit' }}>⌘J</kbd>
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddPersonOpen(true)}>+ Add person</button>
            <Avatar name={user.name} size={38} />
          </div>
        </header>

        <motion.div key={location.pathname + location.search} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .32, ease: [0.22, 0.9, 0.3, 1] }}>
          <Routes>
            <Route path="/" element={<Today user={user} />} />
            <Route path="/today" element={<Today user={user} />} />
            <Route path="/companies" element={<Companies user={user} />} />
            <Route path="/companies/:id" element={<CompanyCard user={user} />} />
            <Route path="/campaign" element={<Campaign />} />
            <Route path="/rules" element={<Rules user={user} />} />
            <Route path="/pipeline" element={<Pipeline />} />
            <Route path="*" element={<Today user={user} />} />
          </Routes>
        </motion.div>
      </div>

      <AnimatePresence>
        {copilotOpen && <CopilotPanel key="copilot" userName={user.name || 'there'} onClose={() => setCopilotOpen(false)} onAddPerson={() => setAddPersonOpen(true)} />}
      </AnimatePresence>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onAddPerson={() => setAddPersonOpen(true)} />
      {addPersonOpen && <PersonDialog open onClose={() => setAddPersonOpen(false)} onDone={(p: any) => { qc.invalidateQueries(); if (p?.id) navigate(`/companies/${p._company_id || p.company?._id || ''}`); }} />}
      {shortcutsOpen && (
        <Modal open onClose={() => setShortcutsOpen(false)} title="Keyboard shortcuts">
          <div className="shortcuts-grid">
            <span>Command palette — search &amp; actions</span><span><kbd>⌘K</kbd> / <kbd>Ctrl K</kbd></span>
            <span>AI Copilot panel</span><span><kbd>⌘J</kbd></span>
            <span>Go to Today</span><span><kbd>g</kbd> then <kbd>t</kbd></span>
            <span>Go to Companies</span><span><kbd>g</kbd> then <kbd>c</kbd></span>
            <span>Go to Campaigns</span><span><kbd>g</kbd> then <kbd>e</kbd></span>
            <span>Go to Contact rules</span><span><kbd>g</kbd> then <kbd>r</kbd></span>
            <span>Go to Pipeline</span><span><kbd>g</kbd> then <kbd>p</kbd></span>
            <span>This shortcuts dialog</span><span><kbd>?</kbd></span>
            <span>Close dialog / palette</span><span><kbd>esc</kbd></span>
          </div>
          <div className="modal-actions"><button type="button" className="btn btn-primary" onClick={() => setShortcutsOpen(false)}>Done</button></div>
        </Modal>
      )}
    </div>
  );
}

function pageTitle(p: string) {
  if (p.startsWith('/companies/')) return 'Company';
  if (p.startsWith('/companies')) return 'Companies';
  if (p.startsWith('/campaign')) return 'Campaigns';
  if (p.startsWith('/rules')) return 'Contact rules';
  if (p.startsWith('/pipeline')) return 'Pipeline';
  return 'Today';
}
function NavItem({ to, icon, label, badge, kbd }: { to: string; icon: React.ReactNode; label: string; badge?: string; kbd?: string }) {
  return (
    <NavLink to={to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`} end={to === '/today'} title={kbd ? `${label} (${kbd})` : label}>
      <span className="ico" aria-hidden>{icon}</span>{label}{badge && <span className="nav-badge gold">{badge}</span>}
    </NavLink>
  );
}
function SavedViewsNav() {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['saved_views'], queryFn: () => getList('/api/crm/v1/saved_views', { 'page[size]': 50 }) });
  const views = q.data?.rows || [];
  const noNext = views.find((v: any) => v.name === 'No next step');
  return (
    <>
      <div className="nav-label">Saved views</div>
      {views.map((v: any) => (
        <button key={v.id} type="button" className="nav-view" onClick={() => navigate(`/companies?${new URLSearchParams({ 'filter[saved_view]': v.id })}`)}>
          <span className="dot" />{v.name}{v.shared && <span className="nav-badge" style={{ marginLeft: 'auto' }}>shared</span>}
        </button>
      ))}
      {!views.length && <p className="small muted" style={{ padding: '2px 12px' }}>No views yet</p>}
      <div className="nav-label">Shortcuts</div>
      <button type="button" className="nav-view" onClick={() => navigate(`/companies?${new URLSearchParams({ 'filter[in_work]': 'true', 'filter[next_step_state]': 'none' })}`)}><span className="dot" style={{ background: '#E06A5F' }} />No next step</button>
      {noNext && <button type="button" className="nav-view" onClick={() => navigate(`/companies?${new URLSearchParams({ 'filter[saved_view]': noNext.id })}`)}>Open “No next step” view</button>}
    </>
  );
}

function Login({ onSignIn }: { onSignIn: (e: string, p: string) => Promise<void> }) {
  const [email, setEmail] = useState('alex.m@scg.example');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setError('');
    try { await onSignIn(email.trim(), password); }
    catch { setError('Invalid email or password'); }
    finally { setBusy(false); }
  };
  const quick = async (em: string) => { setEmail(em); setPassword('crm-demo'); setBusy(true); setError(''); try { await onSignIn(em, 'crm-demo'); } catch { setError('Invalid email or password'); } finally { setBusy(false); } };
  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="flex" style={{ justifyContent: 'space-between' }}><div className="login-logo"><Logo /></div><ThemeToggle iconOnly /></div>
        <h1>Sign in to <span className="serif-accent">CRM</span></h1>
        <p className="sub">Company memory and contact permission for DAX sales — no financial data, just who we talked to and whether we may write.</p>
        {error && <div className="login-err" role="alert">{error}</div>}
        <form onSubmit={submit} noValidate>
          <label className="field"><span className="field-label">Email</span><input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label className="field"><span className="field-label">Password</span><input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="crm-demo" /></label>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '13px 18px' }} disabled={busy}>{busy && <span className="spinner" />}Sign in</button>
        </form>
        <div className="demo-box">
          <p>Demo users (password <b>crm-demo</b>) — click to sign in:</p>
          <div className="demo-users">
            <button type="button" onClick={() => quick('alex.m@scg.example')}>Alex · editor</button>
            <button type="button" onClick={() => quick('sam.a@scg.example')}>Sam · admin</button>
            <button type="button" onClick={() => quick('dana.k@scg.example')}>Dana · editor</button>
            <button type="button" onClick={() => quick('fin.viewer@scg.example')}>Fin · no access</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function NoAccess({ user, onSignOut }: { user: any; onSignOut: () => Promise<void> }) {
  return (
    <div className="login-screen">
      <div className="login-card access-card">
        <div className="big" aria-hidden>🔒</div>
        <h1 style={{ fontWeight: 600, fontSize: 26, marginTop: 0, fontFamily: 'var(--font-display)' }}>No CRM access</h1>
        <p className="sub">{user.name || user.email} is signed in to Finvisor but has no CRM permission (<code>crm_access_required</code>). Ask an admin for access.</p>
        <button type="button" className="btn btn-primary" onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  );
}
