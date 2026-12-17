# SCG CRM UI

**Live demo for stakeholders:** https://yuri-val.github.io/scg-crm-demo/ — sign in with `alex.m@scg.example` / `crm-demo` (or the one-click demo buttons). The mock API runs entirely in the browser (`VITE_DEMO=1`, see `src/mock/`), so the link works standalone; data starts from the seed in every browser and changes made during a session stay in that visitor's browser.

Vite + React 19 + TypeScript client for the CRM mock API (`/api/crm/v1`, spec: `../_spec/crm-ui-spec.md`).

**Design — “Mission Control” (2026 AI-native).** Researched against current AI-UX / agent-UX patterns
(human-in-the-loop copilot with visible signals, generative/context-aware UI), command-palette-first
navigation (Linear/Raycast), dark-first tokens, liquid-glass layers, aurora mesh + grain, bento panels,
physics-based motion (Framer Motion), Lucide icons and cmdk. SCG anchors stay: navy `#131F33`,
brand-blue `#164779`, gold `#C69C6D`; typography is Inter Tight + Instrument Serif italic accents.

- **⌘K command palette** — navigation, actions and live company search.
- **⌘J AI Copilot dock** — insight cards computed from real CRM signals (each shows *why* it fired),
  plus a chat that understands intents (“show overdue steps”, “first contact”, a company name…)
  and executes them. Nothing is automated without the user clicking.
- **Keyboard-first** — `g` then `t/c/e/r/p` jumps between sections, `?` opens the shortcut sheet.
- Spotlight-hover glass panels, animated counters, serif-accent display headings, page transitions.

## Run

Mock server must be running on `http://127.0.0.1:4019`:

```bash
npm install
npm run dev        # http://127.0.0.1:5173 (proxies /api and /auth to the mock)
```

Point at another backend with `VITE_API_URL=http://127.0.0.1:4019 npm run dev`
(empty = same origin / dev proxy).

Demo users (password `crm-demo`): `alex.m@` editor · `sam.a@` admin ·
`dana.k@` editor · `fin.viewer@` (no CRM access → “No CRM access” screen).

## What's inside

- Auth: devise-token headers persisted, `validate_token` on start, return-to after 401, sign-out clears tokens even on failure.
- Today: overdue/today/tomorrow groups, Done→ask-next-step, Snooze, Log call, no-next-step, first-contact-due, auto-closed, team report (week/month + CSV).
- Companies: URL filters/sort/page, saved views, bulk status / bulk next step, companies CSV export, unknown-filter chips.
- Company card: status path, owner, campaign toggle/regime hints, General info / General contacts / People tabs, journal + log form, next-step bar.
- Dialogs: status change (reason/come-back/opt-out/next-step rules), plan step, snooze, log activity (outcome required for call/meeting), new/edit person (duplicate checks, consent), erase-on-request.
- Campaigns: preview with exclusion reasons in server order, BG register re-check, Plan-LinkedIn steps, plain-text template + checks, one-time CSV download, mark-as-sent, export log.
- Contact rules (admin edits countries): country rules, do-not-contact list (+lift rules), data requests log.
- Pipeline (V2): board, funnel flow + table, by-source.

All API knowledge is isolated in `src/api.ts` (JSON:API flattening, filter params, field errors by `source.pointer`).
