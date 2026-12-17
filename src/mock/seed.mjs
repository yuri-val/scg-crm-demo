// @ts-nocheck
// Demo data and dictionaries for the CRM mock server.
// Every company, person, address and phone here is fictional: domains are *.example,
// phones start with +00. Dates are relative to TODAY, so the data never goes stale.
// The same seed always gives the same data.

export const DEMO_PASSWORD = 'crm-demo';

export const ENUMS = {
  client_status: [
    { value: 'planned_for_contact', label: 'Planned for contact', group: 'in_work', stage: 0 },
    { value: 'contact_attempted', label: 'Contact attempted', group: 'in_work', stage: 1 },
    { value: 'contact_failed', label: 'Contact failed', group: 'in_work', funnel: 'lost' },
    { value: 'interested', label: 'Interested', group: 'in_work', stage: 2, requires: 'next_step' },
    { value: 'demo_requested', label: 'Demo requested', group: 'in_work', stage: 3, proposed: true },
    { value: 'negotiations', label: 'Negotiations', group: 'in_work', stage: 4, requires: 'next_step' },
    { value: 'postponed', label: 'Postponed', group: 'on_hold_or_closed', funnel: 'postponed', requires: 'reason_and_come_back' },
    { value: 'not_interested', label: 'Not interested', group: 'on_hold_or_closed', funnel: 'lost', requires: 'reason_and_come_back' },
    { value: 'offer_rejected', label: 'Offer rejected', group: 'on_hold_or_closed', funnel: 'lost', requires: 'reason_and_come_back' },
    { value: 'negotiations_failed', label: 'Negotiations failed', group: 'on_hold_or_closed', funnel: 'lost' },
    { value: 'failed', label: 'Failed', group: 'on_hold_or_closed', funnel: 'lost' },
    { value: 'client', label: 'Client', group: 'result', stage: 5 },
    { value: 'past_client', label: 'Past client', group: 'result' }
  ],
  status_reason: [
    { value: 'budget', label: 'Budget' },
    { value: 'timing', label: 'Timing' },
    { value: 'system', label: 'Already has a system' },
    { value: 'noneed', label: 'No need now' },
    { value: 'optout', label: 'Asked us not to write', note: 'Adds the addresses to the do-not-contact list; no come-back step' },
    { value: 'other', label: 'Other' }
  ],
  crm_source: [
    { value: 'our_base', label: 'Our base' },
    { value: 'linkedin', label: 'LinkedIn' },
    { value: 'old_crm', label: 'Old CRM' }
  ],
  person_source: [
    { value: 'linkedin', label: 'LinkedIn', indirect: true },
    { value: 'company_site', label: 'Company website', indirect: true },
    { value: 'old_crm', label: 'Old CRM', indirect: true },
    { value: 'personal', label: 'Personal contact', indirect: false },
    { value: 'inbound_form', label: 'Inbound form', indirect: false }
  ],
  legal_basis: [
    { value: 'legitimate_interest', label: 'Legitimate interest' },
    { value: 'consent', label: 'Consent', requires: ['consent_on', 'consent_proof'] }
  ],
  contact_status: [
    { value: 'ok', label: 'OK to contact' },
    { value: 'bounced', label: 'Bounced' },
    { value: 'do_not_write', label: 'Do not write' }
  ],
  role_in_decision: [
    { value: 'decision_maker', label: 'Decides' },
    { value: 'influencer', label: 'Influences' },
    { value: 'user', label: 'Uses the system' },
    { value: 'gatekeeper', label: 'Gatekeeper' }
  ],
  email_kind: [
    { value: 'named', label: 'Named' },
    { value: 'general', label: 'Company' }
  ],
  email_status: [
    { value: 'valid', label: 'Valid' },
    { value: 'invalid', label: 'Invalid' },
    { value: 'unsubscribed', label: 'Unsubscribed' }
  ],
  verification_result: [
    { value: 'deliverable', label: 'Deliverable' },
    { value: 'risky', label: 'Risky' },
    { value: 'undeliverable', label: 'Undeliverable' },
    { value: 'unknown', label: 'Unknown' }
  ],
  interaction_kind: [
    { value: 'comment', label: 'Comment' },
    { value: 'call', label: 'Call', requires: ['outcome'] },
    { value: 'email', label: 'Email' },
    { value: 'linkedin', label: 'LinkedIn message' },
    { value: 'meeting', label: 'Meeting', requires: ['outcome'] },
    { value: 'status_change', label: 'Status change', system: true },
    { value: 'export', label: 'Exported to a campaign', system: true }
  ],
  call_outcome: [
    { value: 'reached', label: 'Reached' },
    { value: 'no_answer', label: 'No answer' },
    { value: 'left_message', label: 'Left a message' },
    { value: 'call_back_later', label: 'Asked to call back' },
    { value: 'wrong_number', label: 'Wrong number' }
  ],
  meeting_outcome: [
    { value: 'held', label: 'Held' },
    { value: 'no_show', label: 'No-show' },
    { value: 'rescheduled', label: 'Rescheduled' }
  ],
  direction: [
    { value: 'out', label: 'We contacted them' },
    { value: 'in', label: 'They contacted us' }
  ],
  reminder_kind: [
    { value: 'next_step', label: 'Next step' },
    { value: 'come_back', label: 'Come back', note: 'Created by a status change; closes by itself if the status changes earlier' }
  ],
  next_step_state: [
    { value: 'overdue', label: 'Overdue' },
    { value: 'today', label: 'Today' },
    { value: 'none', label: 'No step' },
    { value: 'planned', label: 'Planned' }
  ],
  suppression_reason: [
    { value: 'objection', label: 'Objected', lift: 'person' },
    { value: 'erasure', label: 'Asked to be erased', lift: 'person' },
    { value: 'complaint', label: 'Complained', lift: 'person' },
    { value: 'bounce', label: 'Bounced', lift: 'new_check' }
  ],
  suppression_kind: [
    { value: 'email', label: 'Email address' },
    { value: 'linkedin', label: 'LinkedIn profile' }
  ],
  country_regime: [
    { value: 'consent', label: 'Consent required' },
    { value: 'opt_out', label: 'Opt-out' },
    { value: 'general_only', label: 'Company addresses only' },
    { value: 'on_hold', label: 'On hold' },
    { value: 'not_researched', label: 'Not researched' }
  ],
  address_permission: [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
    { value: 'to_confirm', label: 'Yes · to confirm' },
    { value: 'ask_lawyer', label: 'Ask lawyer' },
    { value: 'later', label: 'Later' }
  ],
  data_request_kind: [
    { value: 'erase', label: 'Erase' },
    { value: 'access', label: 'Access' },
    { value: 'object', label: 'Object' },
    { value: 'rectify', label: 'Correct' }
  ],
  data_request_channel: [
    { value: 'email', label: 'Email' },
    { value: 'phone', label: 'Phone' },
    { value: 'linkedin', label: 'LinkedIn' },
    { value: 'letter', label: 'Letter' }
  ],
  // Order matters: an address is left out for the FIRST reason that matches.
  exclusion_reason: [
    { value: 'dnc', group: 'do_not_contact', label: 'On the do-not-contact list', hint: 'Objected or erased — the address stays blocked for good.' },
    { value: 'bounced', group: 'do_not_contact', label: 'Bounced', hint: 'The address did not accept mail.' },
    { value: 'dnw', group: 'do_not_contact', label: 'Do not write', hint: 'Marked by a colleague, with a reason.' },
    { value: 'consent', group: 'country_rules', label: 'Country requires consent', hint: 'Germany, Greece, Italy; the Netherlands until the lawyer answers.' },
    { value: 'named', group: 'country_rules', label: 'Named address, company addresses only', hint: 'Cyprus, Norway: company addresses only. Latvia, Estonia, Bulgaria: named ones wait for the lawyer.' },
    { value: 'country', group: 'country_rules', label: 'Country not set, on hold or not researched', hint: 'Fill in the country, or wait for the rule.' },
    { value: 'bgreg', group: 'country_rules', label: 'Bulgaria: register not checked', hint: 'Check the refusal register before each wave.' },
    { value: 'noemail', group: 'address_quality', label: 'No email', hint: 'Add an address on the person or the company.' },
    { value: 'multi', group: 'address_quality', label: 'Several addresses in one field', hint: 'Old data: split them into separate rows.' },
    { value: 'nomx', group: 'address_quality', label: 'Domain has no mail server', hint: 'No MX record — the email would bounce for sure.' },
    { value: 'unverified', group: 'address_quality', label: 'Not verified, or checked over 6 months ago', hint: 'Run the check again before the wave.' }
  ],
  exclusion_group: [
    { value: 'do_not_contact', label: 'Do not contact' },
    { value: 'country_rules', label: 'Country rules' },
    { value: 'address_quality', label: 'Address quality' }
  ]
};

export const FREE_MAIL_DOMAINS = ['freemail.example', 'webmail.example'];
export const ROLE_LOCAL_PARTS = ['info', 'office', 'ops', 'operations', 'crew', 'crewing', 'manning', 'hr', 'admin', 'contact', 'mail', 'sales', 'technical', 'fleet', 'chartering'];

// ---------- helpers ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const isoDate = (d) => d.toISOString().slice(0, 10);
export function addDays(date, n) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return isoDate(d);
}
export function daysBetween(a, b) {
  return Math.round((Date.parse(b.slice(0, 10) + 'T00:00:00Z') - Date.parse(a.slice(0, 10) + 'T00:00:00Z')) / 86400000);
}
export const at = (date, h = 10, m = 0) => `${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`;
export const normEmail = (s) => String(s || '').trim().toLowerCase();
export function normLinkedin(url) {
  const s = String(url || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  return s;
}
export const statusLabel = (v) => (ENUMS.client_status.find((s) => s.value === v) || { label: v }).label;

// ---------- reference data ----------
const COUNTRIES = [
  ['DE', 'Germany', [['Hamburg', 'DEHAM'], ['Bremen', 'DEBRE']]],
  ['GR', 'Greece', [['Piraeus', 'GRPIR'], ['Athens', 'GRATH']]],
  ['IT', 'Italy', [['Genoa', 'ITGOA']]],
  ['NL', 'Netherlands', [['Rotterdam', 'NLRTM']]],
  ['GB', 'United Kingdom', [['London', 'GBLON'], ['Aberdeen', 'GBABD']]],
  ['BG', 'Bulgaria', [['Varna', 'BGVAR']]],
  ['LV', 'Latvia', [['Riga', 'LVRIX']]],
  ['EE', 'Estonia', [['Tallinn', 'EETLL']]],
  ['CY', 'Cyprus', [['Limassol', 'CYLMS']]],
  ['NO', 'Norway', [['Oslo', 'NOOSL'], ['Bergen', 'NOBGO']]],
  ['TR', 'Türkiye', [['Istanbul', 'TRIST']]],
  ['PL', 'Poland', [['Gdynia', 'PLGDY']]],
  ['UA', 'Ukraine', [['Odesa', 'UAODS']]],
  ['SG', 'Singapore', [['Singapore', 'SGSIN']]],
  ['AE', 'United Arab Emirates', [['Dubai', 'AEDXB']]],
  ['RO', 'Romania', [['Constanța', 'ROCND']]],
  ['PT', 'Portugal', [['Lisbon', 'PTLIS']]],
  ['MT', 'Malta', [['Valletta', 'MTMLA']]]
];

// Our reading of the outreach research (reports/Розсилки LinkedIn дані GDPR для CRM.md). Not legal advice.
const RULES = {
  DE: ['consent', 'no', 'no', null, 'LinkedIn by hand, trade shows, webinars, demo form with consent.'],
  GR: ['consent', 'no', 'no', null, 'Same as Germany.'],
  IT: ['consent', 'no', 'no', null, 'Consent even for company addresses.'],
  NL: ['consent', 'ask_lawyer', 'no', null, 'Narrow exception for addresses a company published for this purpose — question for the lawyer.'],
  GB: ['opt_out', 'yes', 'yes', null, 'Sender named, a working way to say no, notice in the first email.'],
  BG: ['opt_out', 'yes', 'ask_lawyer', 'bg_register', 'Check the national refusal register before each wave.'],
  LV: ['opt_out', 'yes', 'ask_lawyer', null, 'Named work addresses — open question for the lawyer.'],
  EE: ['opt_out', 'yes', 'ask_lawyer', null, 'Named work addresses — open question for the lawyer.'],
  CY: ['general_only', 'to_confirm', 'no', null, 'Company addresses at most, until the lawyer answers.'],
  NO: ['general_only', 'yes', 'no', null, 'Company addresses only.'],
  TR: ['on_hold', 'later', 'no', null, 'Company addresses only, and only after the İYS decision.'],
  RO: ['on_hold', 'ask_lawyer', 'ask_lawyer', null, 'Does the regulator require consent from companies too?'],
  PL: ['not_researched', 'no', 'no', null, 'Not exported until researched.'],
  UA: ['not_researched', 'no', 'no', null, 'Not exported until researched.'],
  SG: ['not_researched', 'no', 'no', null, 'Not exported until researched.'],
  AE: ['not_researched', 'no', 'no', null, 'Not exported until researched.']
};

const TYPES = ['Ship management', 'Crewing', 'Shipowner', 'Manning agency', 'Other'];

const USERS = [
  ['Alex M.', 'alex.m@scg.example', 'editor', true, 'AM'],
  ['Dana K.', 'dana.k@scg.example', 'editor', true, 'DK'],
  ['Rita S.', 'rita.s@scg.example', 'editor', true, 'RS'],
  ['Sam A.', 'sam.a@scg.example', 'admin', true, 'SA'],
  ['Finance Viewer', 'fin.viewer@scg.example', 'viewer', false, 'FV']
];

const FIRST = ['Nikos', 'Elena', 'Kostas', 'Sofia', 'Jonas', 'Ruth', 'Marek', 'Anna', 'Lars', 'Petra', 'Tomas', 'Ingrid', 'Mehmet', 'Aylin', 'Daniel', 'Laura', 'Andrei', 'Ioana', 'Kristjan', 'Liis', 'Janis', 'Ilze', 'Hristo', 'Desislava', 'Mateusz', 'Olena', 'Ravi', 'Wei', 'Omar', 'Pieter', 'Sanne', 'Marco', 'Giulia', 'Erik', 'Hanne', 'Paulo', 'Ines', 'Stefan', 'Mira', 'Victor'];
const LAST = ['Andreadis', 'Konstantinou', 'Vlachos', 'Brandt', 'Hughes', 'Novotny', 'Larsen', 'Papadaki', 'Berg', 'Aksoy', 'Yildiz', 'Ricci', 'Moretti', 'Ionescu', 'Tamm', 'Kalnins', 'Petrova', 'Nowak', 'Bondar', 'Lim', 'Rahman', 'Visser', 'Jansen', 'Santos', 'Ferreira', 'Nielsen', 'Fischer', 'Doyle', 'Haugen', 'Camilleri'];
const POSITIONS = ['Crewing Manager', 'Fleet Manager', 'Technical Superintendent', 'Operations Manager', 'Managing Director', 'HR Manager', 'Marine Superintendent', 'Procurement Manager', 'Crew Coordinator'];
const NAME_A = ['Aegean', 'Baltic', 'Nordic', 'Adriatic', 'Ionian', 'Hanseatic', 'Celtic', 'Danube', 'Tagus', 'Marmara', 'Ligurian', 'Biscay', 'Kattegat', 'Skagen', 'Thames', 'Humber', 'Solent', 'Levant', 'Cycladic', 'Doric', 'Pontic', 'Frisian', 'Zeeland', 'Iberian', 'Gulf', 'Arabian', 'Straits', 'Fjord', 'Tyrrhenian', 'Euxine'];
const NAME_B = ['Crest', 'Lantern', 'Keel', 'Anchor', 'Tide', 'Wave', 'Harbour', 'Meridian', 'Compass', 'Beacon', 'Pelican', 'Gull', 'Fathom', 'Bollard', 'Helm', 'Mast', 'Pilot', 'Quay', 'Reef', 'Sextant', 'Halyard', 'Capstan'];
const NAME_C = { 1: ['Shipmanagement', 'Ship Management', 'Marine Management'], 2: ['Crewing', 'Crew Agency', 'Crew Services'], 3: ['Shipping', 'Maritime', 'Navigation'], 4: ['Manning', 'Manning Agency'], 5: ['Marine Services', 'Maritime Consulting'] };
const NEXT_STEPS = ['Call back', 'Send the intro email', 'Follow up on the intro', 'Agree on the demo date', 'Send the offer', 'Check who decides on crewing', 'Send the case study', 'Ask for the fleet list'];
const COMMENTS = ['Uses spreadsheets for crew planning.', 'Fleet of about 20 vessels, mostly bulkers.', 'The crewing manager changed this year.', 'Asked about the price per vessel.', 'Prefers email to calls.', 'Works with two manning agencies in Odesa and Manila.', 'Interested in the maintenance module first.', 'Decision in Q1, budget not yet approved.'];

const DEMO = [
  // key, name, iso, city, type, crm_source, final status, owner initials, started days ago
  ['aegean', 'Aegean Crest Shipmanagement', 'GR', 'Piraeus', 1, 'linkedin', 'interested', 'DK', 70],
  ['harbor', 'Harbor Meridian Ship Mgmt', 'CY', 'Limassol', 1, 'old_crm', 'demo_requested', 'AM', 80],
  ['northsea', 'Northsea Kestrel Marine', 'NL', 'Rotterdam', 1, 'our_base', 'planned_for_contact', 'AM', 12],
  ['danube', 'Danube Delta Crew Agency', 'RO', 'Constanța', 2, 'our_base', 'planned_for_contact', null, 30],
  ['tagus', 'Tagus Harbour Crewing', 'PT', 'Lisbon', 2, 'linkedin', 'planned_for_contact', 'RS', 9],
  ['bosphorus', 'Bosphorus Anchor Management', 'TR', 'Istanbul', 1, 'our_base', 'contact_attempted', 'AM', 40],
  ['baltic', 'Baltic Lantern Crewing', 'LV', 'Riga', 2, 'linkedin', 'contact_attempted', 'DK', 35],
  ['hanseatic', 'Hanseatic Tide Technical', 'DE', 'Hamburg', 1, 'our_base', 'contact_attempted', 'RS', 50],
  ['ligurian', 'Ligurian Wave Management', 'IT', 'Genoa', 1, 'linkedin', 'interested', 'AM', 45],
  ['ionian', 'Ionian Keel Shipping', 'GR', 'Athens', 1, 'our_base', 'negotiations', 'RS', 120],
  ['pelican', 'Gulf Pelican Crewing', 'BG', 'Varna', 2, 'old_crm', 'client', 'AM', 200],
  ['elbe', 'Elbe Harbour Crewing', 'DE', 'Bremen', 2, 'linkedin', 'planned_for_contact', 'AM', 19],
  ['celtic', 'Celtic Fathom Marine', 'GB', 'Aberdeen', 1, 'linkedin', 'planned_for_contact', 'DK', 26],
  ['tideway', 'Tideway Freight', 'TR', 'Istanbul', 3, 'our_base', 'not_interested', 'RS', 110],
  ['marmara', 'Marmara Gate Shipping', 'TR', 'Istanbul', 1, 'our_base', 'not_interested', 'DK', 70]
];

// Where a company goes next from each stage, by source: [next, weight] pairs.
const FLOW = {
  planned_for_contact: { all: [['contact_attempted', 73], ['stay', 27]] },
  contact_attempted: {
    linkedin: [['interested', 39], ['stay', 19], ['postponed', 3], ['contact_failed', 20], ['not_interested', 19]],
    old_crm: [['interested', 20], ['stay', 18], ['postponed', 5], ['contact_failed', 41], ['not_interested', 16]],
    our_base: [['interested', 35], ['stay', 20], ['postponed', 3], ['contact_failed', 25], ['not_interested', 17]]
  },
  interested: { all: [['demo_requested', 45], ['stay', 26], ['postponed', 15], ['not_interested', 14]] },
  demo_requested: { all: [['negotiations', 54], ['stay', 19], ['postponed', 12], ['offer_rejected', 15]] },
  negotiations: { all: [['client', 36], ['stay', 43], ['negotiations_failed', 21]] }
};
const GAP = { planned_for_contact: 6, contact_attempted: 11, interested: 9, demo_requested: 13, negotiations: 21 };
const REASONS = {
  not_interested: [['system', 4], ['noneed', 3], ['budget', 1.5], ['optout', 1], ['other', 0.5]],
  offer_rejected: [['budget', 2], ['system', 1], ['other', 1]],
  postponed: [['timing', 5], ['budget', 4], ['other', 1]]
};

export function buildSeed({ today, seed = 20261216 } = {}) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const chance = (p) => r() < p;
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const weighted = (pairs) => {
    const total = pairs.reduce((s, p) => s + p[1], 0);
    let x = r() * total;
    for (const p of pairs) { x -= p[1]; if (x < 0) return p[0]; }
    return pairs[pairs.length - 1][0];
  };
  const D = (n) => addDays(today, n);
  const counters = {};
  const nid = (t) => (counters[t] = (counters[t] || 0) + 1);

  const db = {
    meta: { today, country_rules_version: 3, country_rules_reviewed_on: D(-1) },
    users: [], countries: [], cities: [], company_types: [], companies: [], people: [], emails: [],
    interactions: [], reminders: [], status_histories: [], saved_views: [], suppressions: [],
    country_rules: [], data_requests: [], exports: [], not_duplicates: [], domains: {}
  };

  // users
  for (const [name, email, role, crm, ini] of USERS) {
    db.users.push({ id: nid('users'), name, email, role, crm_access: crm, initials: ini, password: DEMO_PASSWORD });
  }
  const userBy = (ini) => (ini ? db.users.find((u) => u.initials === ini).id : null);
  const sales = db.users.filter((u) => ['AM', 'DK', 'RS'].includes(u.initials)).map((u) => u.id);

  // countries, cities, rules
  const countryId = {};
  const cityId = {};
  for (const [iso, name, cities] of COUNTRIES) {
    const id = nid('countries');
    countryId[iso] = id;
    db.countries.push({ id, name, iso_code: iso });
    for (const [cname, locode] of cities) {
      const cid = nid('cities');
      cityId[iso + ':' + cname] = cid;
      db.cities.push({ id: cid, name: cname, locode, country_id: id });
    }
  }
  for (const [iso, [regime, general, named, extra, note]] of Object.entries(RULES)) {
    db.country_rules.push({ id: nid('country_rules'), country_id: countryId[iso], regime, general_ok: general, named_ok: named, extra_check: extra, note, reviewed_on: D(-1 - int(0, 30)) });
  }
  TYPES.forEach((name) => db.company_types.push({ id: nid('company_types'), name }));

  // ---------- companies ----------
  const usedNames = new Set(DEMO.map((d) => d[1]));
  const demoPrefixes = new Set(DEMO.map((d) => d[1].split(' ').slice(0, 2).join(' ')));
  const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const countryWeights = [['GR', 16], ['DE', 15], ['CY', 9], ['GB', 5], ['NO', 3], ['TR', 4], ['BG', 3], ['LV', 2], ['EE', 2], ['IT', 2], ['NL', 2], ['PL', 3], ['UA', 6], ['SG', 3], ['AE', 3], ['RO', 2], ['PT', 2], ['MT', 2], [null, 12]];
  const plan = DEMO.map((d) => ({ demo: d[0], name: d[1], iso: d[2], city: d[3], type: d[4], source: d[5], target: d[6], owner: userBy(d[7]), started: d[8] }));
  while (plan.length < 240) {
    const type = weighted([[1, 45], [2, 35], [3, 10], [4, 7], [5, 3]]);
    let name;
    do { name = `${pick(NAME_A)} ${pick(NAME_B)} ${pick(NAME_C[type])}`; } while (usedNames.has(name) || demoPrefixes.has(name.split(' ').slice(0, 2).join(' ')));
    usedNames.add(name);
    const iso = weighted(countryWeights);
    const cityRow = iso ? pick(COUNTRIES.find((c) => c[0] === iso)[2]) : null;
    plan.push({ name, iso, city: cityRow ? cityRow[0] : null, type, source: weighted([['our_base', 40], ['linkedin', 30], ['old_crm', 30]]), target: null, owner: chance(0.92) ? pick(sales) : null, started: int(1, 300) });
  }

  const IMPORT_DATE = '2024-01-15'; // amoCRM import date in Finvisor (data migration 20240115123426)
  const statusPath = (target) => {
    const chain = ['planned_for_contact', 'contact_attempted', 'interested', 'demo_requested', 'negotiations', 'client'];
    const via = { contact_failed: 'contact_attempted', not_interested: 'contact_attempted', postponed: 'interested', offer_rejected: 'demo_requested', negotiations_failed: 'negotiations', past_client: 'client', failed: 'contact_attempted' };
    const last = via[target] || target;
    const path = chain.slice(0, chain.indexOf(last) + 1);
    if (via[target]) path.push(target);
    return path;
  };

  const companyByKey = {};
  for (const p of plan) {
    const id = nid('companies');
    const slug = slugOf(p.name);
    const domain = (chance(0.06) && !p.demo ? pick(FREE_MAIL_DOMAINS) : slug + '.example');
    if (!db.domains[slug + '.example']) db.domains[slug + '.example'] = { mx: p.demo ? true : !chance(0.04) };
    const created = p.source === 'old_crm' ? IMPORT_DATE : D(-p.started - int(0, 20));
    const c = {
      id, name: p.name, short_name: p.name.split(' ').slice(0, 2).join(' '),
      address: `${int(1, 120)} ${pick(['Harbour', 'Quay', 'Akti', 'Dock', 'Marina', 'Port'])} ${pick(['Street', 'Road', 'Avenue'])}`,
      site: `https://www.${slug}.example`,
      phones: [`+00 ${int(10, 99)} ${int(100, 999)} ${int(1000, 9999)}`],
      country_id: p.iso ? countryId[p.iso] : null,
      city_id: p.iso && p.city ? cityId[p.iso + ':' + p.city] : null,
      company_type_ids: [p.type],
      owner_id: p.owner,
      client_status: 'planned_for_contact',
      crm_source: p.source,
      include_in_campaigns: chance(0.88),
      crm_note: chance(0.25) ? pick(COMMENTS) : '',
      tags: p.source === 'old_crm' ? ['OLD_TG_CRM'] : [],
      created_at: at(created, 9, int(0, 59)),
      updated_at: at(D(-int(0, 30)), 12),
      _slug: slug, _domain: domain, _demo: p.demo || null
    };
    if (p.demo) c.include_in_campaigns = true;
    db.companies.push(c);
    if (p.demo) companyByKey[p.demo] = c;

    // status history: planned at the start, then either the demo path or a simulated one
    const enteredOn = D(-p.started);
    const hist = [{ status: 'planned_for_contact', date: enteredOn, reason: null }];
    if (p.target) {
      const path = statusPath(p.target);
      let d = enteredOn;
      const steps = path.length - 1;
      for (let i = 1; i < path.length; i++) {
        const left = daysBetween(d, today) - (steps - i) * 2;
        d = addDays(d, Math.max(1, Math.min(GAP[path[i - 1]] || 7, left > 2 ? Math.floor(left / (steps - i + 1)) : 1)));
        if (d > today) d = today;
        hist.push({ status: path[i], date: d, reason: REASONS[path[i]] ? weighted(REASONS[path[i]].filter((x) => x[0] !== 'optout')) : null });
      }
    } else {
      let cur = 'planned_for_contact';
      let d = enteredOn;
      for (;;) {
        const flow = FLOW[cur];
        if (!flow) break;
        const next = weighted(flow.all || flow[p.source]);
        const gap = Math.max(1, Math.round(GAP[cur] * (0.4 + r() * 1.4)));
        const nd = addDays(d, gap);
        if (next === 'stay' || nd > today) break;
        d = nd;
        cur = next;
        hist.push({ status: next, date: d, reason: REASONS[next] ? weighted(REASONS[next]) : null });
        if (!FLOW[next]) break;
      }
      if (cur === 'client' && chance(0.1)) hist.push({ status: 'past_client', date: addDays(d, int(30, 90)) > today ? today : addDays(d, int(30, 90)), reason: null });
    }
    let prev = null;
    for (const h of hist) {
      db.status_histories.push({ id: nid('status_histories'), company_id: id, previous_status: prev, current_status: h.status, date: at(h.date, h.date === today ? 6 : 11, int(0, 59)), author_id: c.owner_id || sales[0], _reason: h.reason });
      prev = h.status;
    }
    c.client_status = hist[hist.length - 1].status;
    c._hist = hist;
  }

  // ---------- emails & people ----------
  const addEmail = (company, person, address, kind, extra = {}) => {
    const e = {
      id: nid('emails'), company_id: company.id, person_id: person ? person.id : null,
      address, kind, primary: true, status: 'valid', verification_result: null, verified_on: null, needs_split: false,
      created_at: company.created_at, ...extra
    };
    const domain = address.split('@')[1] || '';
    if (db.domains[domain] === undefined) db.domains[domain] = { mx: true };
    if (!extra.verified_on && extra.verified_on !== null && chance(0.72)) {
      e.verified_on = D(-(chance(0.7) ? int(3, 150) : int(190, 420)));
      e.verification_result = weighted([['deliverable', 85], ['risky', 8], ['unknown', 4], ['undeliverable', 3]]);
      if (e.verification_result === 'undeliverable') e.status = 'invalid';
    }
    if (db.domains[domain] && db.domains[domain].mx === false) { e.verified_on = null; e.verification_result = null; e.status = 'valid'; }
    const sameOwner = db.emails.filter((x) => x.company_id === company.id && x.person_id === e.person_id && x.primary);
    if (sameOwner.length) e.primary = false;
    db.emails.push(e);
    return e;
  };
  const addPerson = (company, attrs) => {
    const p = {
      id: nid('people'), company_id: company.id, full_name: attrs.full_name, position: attrs.position || pick(POSITIONS),
      phone: attrs.phone === undefined ? (chance(0.4) ? `+00 ${int(10, 99)} ${int(100, 999)} ${int(1000, 9999)}` : '') : attrs.phone,
      linkedin_url: attrs.linkedin_url || '', comment: attrs.comment || '', include_in_campaigns: attrs.include_in_campaigns !== false,
      contact_status: attrs.contact_status || 'ok', source: attrs.source, collected_on: attrs.collected_on,
      legal_basis: attrs.legal_basis || 'legitimate_interest', consent_on: attrs.consent_on || null, consent_proof: attrs.consent_proof || '',
      notice_sent_on: attrs.notice_sent_on || null, last_inbound_at: null, last_outbound_at: null,
      role_in_decision: attrs.role_in_decision || null, no_email: !!attrs.no_email, no_phone: !!attrs.no_phone, no_linkedin: !!attrs.no_linkedin,
      created_at: at(attrs.collected_on, 10, int(0, 59)), created_by_id: company.owner_id || sales[0]
    };
    db.people.push(p);
    return p;
  };
  const personSource = (c) => (c.crm_source === 'linkedin' ? 'linkedin' : c.crm_source === 'old_crm' ? 'old_crm' : weighted([['company_site', 60], ['personal', 25], ['inbound_form', 15]]));
  const local = (full) => full.toLowerCase().split(' ').map((x) => x.replace(/[^a-z]/g, '')).join('.');

  for (const c of db.companies) {
    // company address(es)
    if (c._demo === 'danube') { /* no email at all */ } else if (!c._demo && chance(0.03)) {
      addEmail(c, null, `office@${c._domain}; crew@${c._domain}`, 'general', { needs_split: true, verified_on: null });
    } else if (c._demo || chance(0.78)) {
      const lp = c._domain.endsWith('.example') && !FREE_MAIL_DOMAINS.includes(c._domain) ? pick(['info', 'office', 'ops', 'crewing', 'crew']) : `crewing.${c._slug.slice(0, 10)}`;
      addEmail(c, null, `${lp}@${c._domain}`, 'general');
    }
    if (c._demo) continue;
    const nPeople = weighted([[0, 35], [1, 35], [2, 20], [3, 10]]);
    const used = new Set();
    for (let i = 0; i < nPeople; i++) {
      let full;
      do { full = `${pick(FIRST)} ${pick(LAST)}`; } while (used.has(full));
      used.add(full);
      const source = personSource(c);
      const collected = source === 'old_crm' ? IMPORT_DATE : addDays(c.created_at.slice(0, 10), int(0, 10)) > today ? today : addDays(c.created_at.slice(0, 10), int(0, 10));
      const consent = source === 'inbound_form' && chance(0.6);
      const p = addPerson(c, {
        full_name: full, source, collected_on: collected,
        linkedin_url: source === 'linkedin' || chance(0.3) ? `https://linkedin.example/in/${local(full).replace('.', '-')}-${c.id}` : '',
        legal_basis: consent ? 'consent' : 'legitimate_interest', consent_on: consent ? collected : null, consent_proof: consent ? 'Demo request form on dax.example' : '',
        role_in_decision: chance(0.4) ? pick(['decision_maker', 'influencer', 'user', 'gatekeeper']) : null,
        contact_status: weighted([['ok', 94], ['bounced', 3], ['do_not_write', 3]]),
        comment: chance(0.15) ? pick(['Decides on crewing software.', 'Not the decision maker — do not write.', 'Met at a trade show.', 'Prefers LinkedIn.']) : ''
      });
      if (p.contact_status === 'do_not_write') p.comment = p.comment || 'Asked colleagues not to contact them again.';
      if (chance(0.62)) {
        const e = addEmail(c, p, `${local(full)}@${c._domain.endsWith('.example') && !FREE_MAIL_DOMAINS.includes(c._domain) ? c._domain : pick(FREE_MAIL_DOMAINS)}`, 'named');
        if (p.contact_status === 'bounced') { e.status = 'invalid'; e.verification_result = 'undeliverable'; e.verified_on = D(-int(5, 60)); }
      }
    }
  }

  // demo people (the ones the mockup shows)
  const C = companyByKey;
  const demoPeople = [
    ['harbor', 'Nikos Andreou', 'Crewing Manager', 'linkedin', D(-35), { email: 'n.andreou@harbormeridianshipmgmt.example', notice_sent_on: D(-33), role_in_decision: 'decision_maker' }],
    ['harbor', 'Elena Markou', 'Fleet Manager', 'old_crm', IMPORT_DATE, { email: 'e.markou@harbormeridianshipmgmt.example' }],
    ['harbor', 'George Pavlou', 'Operations Manager', 'old_crm', IMPORT_DATE, { email: 'g.pavlou@harbormeridianshipmgmt.example', contact_status: 'do_not_write', comment: 'Asked to be erased — request #3.' }],
    ['harbor', 'Maria Ioannou', 'HR Manager', 'old_crm', IMPORT_DATE, { email: 'm.ioannou@harbormeridianshipmgmt.example', contact_status: 'bounced', bounced: true }],
    ['aegean', 'Dimitra Lazarou', 'Managing Director', 'linkedin', D(-60), { email: 'd.lazarou@aegeancrestshipmanagement.example', notice_sent_on: D(-55), role_in_decision: 'decision_maker' }],
    ['elbe', 'Jonas Weber', 'Crewing Manager', 'linkedin', D(-19), { email: 'j.weber@elbeharbourcrewing.example' }],
    ['celtic', 'Ruth Evans', 'Marine Superintendent', 'linkedin', D(-26), { email: 'r.evans@celticfathommarine.example' }],
    ['baltic', 'Marek Novak', 'Crew Coordinator', 'linkedin', D(-23), { comment: 'Found on LinkedIn — the first LinkedIn message carries the notice.' }],
    ['tideway', 'Mert Demir', 'Operations Manager', 'company_site', D(-120), { email: 'm.demir@tidewayfreight.example', contact_status: 'do_not_write', comment: 'Objected by phone.' }],
    ['ligurian', 'Giulia Moretti', 'Technical Superintendent', 'linkedin', D(-44), { email: 'g.moretti@ligurianwavemanagement.example', notice_sent_on: D(-40) }],
    ['ionian', 'Kostas Vlachos', 'Managing Director', 'personal', D(-120), { email: 'k.vlachos@ioniankeelshipping.example', role_in_decision: 'decision_maker' }],
    ['pelican', 'Hristo Petrov', 'Crewing Manager', 'old_crm', IMPORT_DATE, { email: 'h.petrov@gulfpelicancrewing.example', notice_sent_on: D(-190) }],
    ['bosphorus', 'Aylin Yildiz', 'Fleet Manager', 'company_site', D(-38), { email: 'a.yildiz@bosphorusanchormanagement.example', notice_sent_on: D(-36) }],
    ['hanseatic', 'Stefan Fischer', 'Technical Superintendent', 'company_site', D(-48), { email: 's.fischer@hanseatictidetechnical.example', notice_sent_on: D(-47) }]
  ];
  const personByName = {};
  for (const [key, full, position, source, collected, extra] of demoPeople) {
    const c = C[key];
    const p = addPerson(c, {
      full_name: full, position, source, collected_on: collected, phone: '',
      linkedin_url: source === 'linkedin' ? `https://linkedin.example/in/${local(full).replace('.', '-')}` : '',
      contact_status: extra.contact_status, comment: extra.comment, notice_sent_on: extra.notice_sent_on || null, role_in_decision: extra.role_in_decision
    });
    personByName[full] = p;
    if (extra.email) {
      const e = addEmail(c, p, extra.email, 'named', { verified_on: D(-int(10, 90)), verification_result: 'deliverable' });
      if (extra.bounced) { e.status = 'invalid'; e.verification_result = 'undeliverable'; e.verified_on = D(-15); }
    }
  }
  // Marmara Gate: the general address objected
  const marmaraOps = db.emails.find((e) => e.company_id === C.marmara.id && !e.person_id);
  if (marmaraOps) marmaraOps.address = 'ops@marmaragateshipping.example';

  // ---------- interactions ----------
  const addInteraction = (c, kind, date, extra = {}) => {
    const i = {
      id: nid('interactions'), company_id: c.id, person_id: extra.person_id || null, kind,
      text: extra.text || '', outcome: extra.outcome || null, direction: extra.direction || null,
      status_from: extra.status_from || null, status_to: extra.status_to || null, reason: extra.reason || null,
      export_id: extra.export_id || null,
      // entries dated today happen early in the morning, so "last touch" is never in the future
      occurred_at: date.slice(0, 10) === today ? at(today, 7, int(0, 59)) : at(date.slice(0, 10), int(8, 17), int(0, 59)), author_id: extra.author_id || c.owner_id || sales[0]
    };
    db.interactions.push(i);
    return i;
  };
  const peopleOf = (c) => db.people.filter((p) => p.company_id === c.id);
  for (const c of db.companies) {
    const hist = c._hist;
    // demo people who were never written to keep their first-contact notice due (Today shows them)
    const ppl = peopleOf(c).filter((p) => !c._demo || p.notice_sent_on || ['personal', 'inbound_form'].includes(p.source));
    for (let k = 0; k < hist.length; k++) {
      const h = hist[k];
      if (k > 0) {
        addInteraction(c, 'status_change', h.date, { status_from: hist[k - 1].status, status_to: h.status, reason: h.reason, text: h.reason ? `Reason: ${(ENUMS.status_reason.find((x) => x.value === h.reason) || {}).label}` : '' });
      }
      const end = hist[k + 1] ? hist[k + 1].date : today;
      const span = Math.max(0, daysBetween(h.date, end));
      const touches = h.status === 'planned_for_contact' ? int(0, 1) : ['contact_attempted', 'interested', 'demo_requested', 'negotiations'].includes(h.status) ? int(1, 3) : int(0, 1);
      for (let t = 0; t < touches; t++) {
        const d = addDays(h.date, span ? int(0, span) : 0);
        const person = ppl.length && chance(0.7) ? pick(ppl) : null;
        const kind = weighted([['email', 35], ['call', 25], ['comment', 20], ['linkedin', 12], ['meeting', ['interested', 'demo_requested', 'negotiations', 'client'].includes(h.status) ? 15 : 0]]);
        const direction = ['email', 'call', 'linkedin'].includes(kind) ? (['interested', 'demo_requested', 'negotiations', 'client'].includes(h.status) && chance(0.35) ? 'in' : 'out') : null;
        const outcome = kind === 'call' ? weighted([['reached', 45], ['no_answer', 30], ['left_message', 15], ['call_back_later', 8], ['wrong_number', 2]]) : kind === 'meeting' ? weighted([['held', 85], ['no_show', 5], ['rescheduled', 10]]) : null;
        const text = kind === 'comment' ? pick(COMMENTS) : kind === 'call' ? pick(['Talked about crew planning.', 'Asked to send details by email.', 'No answer, will try again.', 'Short call, they will come back.']) : kind === 'meeting' ? pick(['Demo of crew planning, 40 min.', 'Intro meeting with the fleet team.', 'Went through the offer.']) : kind === 'linkedin' ? pick(['Connected and sent a short intro.', 'Replied to our message.']) : pick(['Sent the intro email.', 'Sent the case study.', 'Replied with questions about pricing.']);
        if (d <= today) addInteraction(c, kind, d, { person_id: person ? person.id : null, direction, outcome, text });
      }
    }
  }

  // ---------- reminders ----------
  const addReminder = (c, kind, due, extra = {}) => {
    const rm = {
      id: nid('reminders'), company_id: c.id, person_id: extra.person_id || null, kind, due_on: due, text: extra.text || pick(NEXT_STEPS),
      assignee_id: extra.assignee_id || c.owner_id || sales[0], created_by_id: c.owner_id || sales[0],
      done_at: extra.done_at || null, auto_closed_at: extra.auto_closed_at || null, close_reason: extra.close_reason || null,
      status_at_creation: extra.status_at_creation || c.client_status, created_at: at(extra.created_on || D(-int(1, 20)), 9)
    };
    db.reminders.push(rm);
    return rm;
  };
  for (const c of db.companies) {
    const st = c.client_status;
    if (c._demo) continue;
    if (['interested', 'negotiations'].includes(st) || (['planned_for_contact', 'contact_attempted', 'demo_requested'].includes(st) && chance(0.68))) {
      addReminder(c, 'next_step', D(chance(0.15) ? -int(1, 10) : chance(0.12) ? int(0, 1) : int(2, 25)));
    }
    if (['postponed', 'not_interested', 'offer_rejected'].includes(st) && c._hist[c._hist.length - 1].reason !== 'optout') {
      const last = c._hist[c._hist.length - 1];
      const due = addDays(last.date, pick([30, 90, 180]));
      // older come-backs were already handled; a few stay overdue
      const handled = due < D(-5) && !chance(0.15);
      addReminder(c, 'come_back', due, { text: `Come back — ${(ENUMS.status_reason.find((x) => x.value === last.reason) || { label: 'no reason' }).label.toLowerCase()}`, created_on: last.date, status_at_creation: st, done_at: handled ? at(due, 12) : null });
    }
    if (chance(0.35)) addReminder(c, 'next_step', D(-int(20, 90)), { done_at: at(D(-int(1, 19)), 15) });
  }
  // demo steps
  addReminder(C.bosphorus, 'next_step', D(-2), { text: 'Call back about the crew planning demo', person_id: personByName['Aylin Yildiz'].id });
  addReminder(C.aegean, 'next_step', D(27), { text: 'Send the case study', person_id: personByName['Dimitra Lazarou'].id });
  addReminder(C.harbor, 'next_step', D(2), { text: 'Agree on the demo date', person_id: personByName['Nikos Andreou'].id });
  addReminder(C.northsea, 'next_step', D(2), { text: 'Send the intro email' });
  addReminder(C.tagus, 'next_step', D(4), { text: 'Connect on LinkedIn' });
  addReminder(C.baltic, 'next_step', D(7), { text: 'Send a LinkedIn message with the notice', person_id: personByName['Marek Novak'].id });
  addReminder(C.ligurian, 'next_step', D(0), { text: 'Follow up on the demo request', person_id: personByName['Giulia Moretti'].id });
  addReminder(C.ionian, 'next_step', D(1), { text: 'Send the updated offer', person_id: personByName['Kostas Vlachos'].id });
  addReminder(C.celtic, 'next_step', D(-1), { text: 'Send the intro email with the notice', person_id: personByName['Ruth Evans'].id });
  // Gulf Pelican came back earlier than planned: its come-back step closed by itself
  addReminder(C.pelican, 'come_back', D(29), { text: 'Come back — timing', auto_closed_at: at(D(-1), 11), close_reason: 'status_changed', status_at_creation: 'postponed', created_on: D(-60) });
  for (const key of ['tideway', 'marmara']) addReminder(C[key], 'come_back', D(80), { text: 'Come back — already has a system', status_at_creation: 'not_interested', created_on: D(-10) });

  // ---------- suppressions, data requests ----------
  const addSuppression = (value, kind, reason, date, byIni, extra = {}) => {
    db.suppressions.push({ id: nid('suppressions'), value: kind === 'email' ? normEmail(value) : normLinkedin(value), kind, reason, note: extra.note || '', data_request_id: extra.data_request_id || null, created_on: date, created_by_id: userBy(byIni), lifted_on: null, lift_note: '' });
  };
  db.data_requests.push({ id: nid('data_requests'), kind: 'object', channel: 'email', received_on: D(-92), due_on: addDays(D(-92), 30), status: 'answered', answered_on: D(-92), actions_taken: 'Added the address to the do-not-contact list. Answered the same day.', person_id: null, subject_ref: 'Request #1', created_by_id: userBy('DK') });
  db.data_requests.push({ id: nid('data_requests'), kind: 'access', channel: 'email', received_on: D(-47), due_on: addDays(D(-47), 30), status: 'answered', answered_on: D(-40), actions_taken: 'Sent the data we hold and where it came from.', person_id: null, subject_ref: 'Request #2', created_by_id: userBy('AM') });
  db.data_requests.push({ id: nid('data_requests'), kind: 'erase', channel: 'email', received_on: D(-2), due_on: addDays(D(-2), 30), status: 'open', answered_on: null, actions_taken: '', person_id: personByName['George Pavlou'].id, subject_ref: 'Request #3', created_by_id: userBy('RS') });
  addSuppression('g.pavlou@harbormeridianshipmgmt.example', 'email', 'erasure', D(-2), 'RS', { data_request_id: 3, note: 'Erase request #3' });
  addSuppression('ops@marmaragateshipping.example', 'email', 'objection', D(-44), 'DK', { note: 'Replied “no”.' });
  addSuppression('https://linkedin.example/in/example-ship-ops', 'linkedin', 'objection', D(-50), 'AM', { note: 'Objected on LinkedIn.' });
  addSuppression('m.demir@tidewayfreight.example', 'email', 'objection', D(-92), 'RS', { note: 'Objected by phone.', data_request_id: 1 });
  addSuppression('m.ioannou@harbormeridianshipmgmt.example', 'email', 'bounce', D(-15), 'DK', { note: 'NDR: mailbox unavailable.' });
  // generated opt-outs: a "not interested — asked us not to write" closes the person's address for good
  for (const c of db.companies) {
    const last = c._hist[c._hist.length - 1];
    if (c._demo || last.reason !== 'optout') continue;
    const e = db.emails.find((x) => x.company_id === c.id && x.person_id) || db.emails.find((x) => x.company_id === c.id);
    if (e && !e.needs_split) addSuppression(e.address, 'email', 'objection', last.date, pick(['AM', 'DK', 'RS']), { note: 'Asked us not to write (status change).' });
  }

  // ---------- exports (log only — the CSV is never stored) ----------
  const peopleWithEmail = db.people.filter((p) => db.emails.some((e) => e.person_id === p.id && e.status === 'valid'));
  const harborPeople = db.people.filter((p) => p.company_id === C.harbor.id);
  const makeExport = (name, date, ini, version, recipients, excluded) => {
    const ex = {
      id: nid('exports'), name, created_at: at(date, 14), author_id: userBy(ini), saved_view_id: null,
      filters: { crm_source: ['old_crm'] }, country_rules_version: version, included_count: recipients.length,
      excluded_count: excluded.total, excluded_by_reason: excluded.by, marked_sent_at: at(date, 16),
      recipient_person_ids: recipients.map((p) => p.id), recipient_company_ids: [...new Set(recipients.map((p) => p.company_id))]
    };
    db.exports.push(ex);
    for (const cid of ex.recipient_company_ids) {
      const c = db.companies.find((x) => x.id === cid);
      addInteraction(c, 'export', date, { export_id: ex.id, author_id: ex.author_id, text: `Exported to “${name}”` });
    }
    for (const p of recipients) {
      p.last_outbound_at = at(date, 16);
      if (!p.notice_sent_on) p.notice_sent_on = date;
    }
    return ex;
  };
  const oldCrm = peopleWithEmail.filter((p) => p.source === 'old_crm' && !harborPeople.includes(p)).slice(0, 14);
  makeExport('Old CRM — hello', D(-22), 'AM', 1, [...harborPeople, ...oldCrm], { total: 41, by: { noemail: 17, consent: 15, country: 6, unverified: 3 } });
  const optOut = peopleWithEmail.filter((p) => { const c = db.companies.find((x) => x.id === p.company_id); return c.country_id === countryId.GB; }).slice(0, 22);
  makeExport('UK · intro', D(-12), 'DK', 2, optOut, { total: 37, by: { country: 21, noemail: 11, dnc: 1, nomx: 2, unverified: 2 } });
  // George was exported before he asked to be erased; the erase must tell whoever got his data (Art. 19)

  // ---------- last touches on people from interactions ----------
  for (const i of db.interactions) {
    if (!i.person_id || !i.direction) continue;
    const p = db.people.find((x) => x.id === i.person_id);
    if (!p) continue;
    const key = i.direction === 'in' ? 'last_inbound_at' : 'last_outbound_at';
    if (!p[key] || p[key] < i.occurred_at) p[key] = i.occurred_at;
    if (i.direction === 'out' && !p.notice_sent_on && ['linkedin', 'company_site', 'old_crm'].includes(p.source)) p.notice_sent_on = i.occurred_at.slice(0, 10);
  }
  // people collected long ago from public sources were told in the past; the recent ones are what Today shows
  for (const p of db.people) {
    if (!p.notice_sent_on && ['linkedin', 'company_site', 'old_crm'].includes(p.source) && daysBetween(p.collected_on, today) > 45 && !['Marek Novak'].includes(p.full_name)) {
      p.notice_sent_on = addDays(p.collected_on, int(3, 25));
    }
  }

  // ---------- saved views ----------
  const eu = ['DE', 'GR', 'IT', 'NL', 'BG', 'LV', 'EE', 'CY', 'RO', 'PT', 'MT', 'PL'].map((iso) => String(countryId[iso]));
  db.saved_views.push({ id: nid('saved_views'), name: 'Ship mgmt + Crewing · EU', filters: { company_type: ['1', '2'], country: eu }, shared: true, author_id: userBy('AM'), created_at: at(D(-30), 9) });
  db.saved_views.push({ id: nid('saved_views'), name: 'No next step', filters: { in_work: 'true', next_step_state: ['none'] }, shared: true, author_id: userBy('DK'), created_at: at(D(-20), 9) });
  db.saved_views.push({ id: nid('saved_views'), name: 'Not touched for 90 days', filters: { not_touched_days: '90' }, shared: true, author_id: userBy('RS'), created_at: at(D(-15), 9) });
  db.saved_views.push({ id: nid('saved_views'), name: 'No country — fill in', filters: { country: ['none'] }, shared: true, author_id: userBy('AM'), created_at: at(D(-1), 9) });

  for (const c of db.companies) delete c._hist;
  db._counters = counters;
  return db;
}
