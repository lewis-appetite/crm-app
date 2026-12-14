// Types
export interface Contact {
  rowIndex: number;
  firstName: string;
  lastName: string;
  fullName: string;
  url: string;
  company: string;
  position: string;
  list: string;
  function: string;
  connectedOn: string;
  message: string;
  reply: string;
  followUps: string;
  followUpMessage1: string;
  followUpMessage2: string;
  followUpMessage3: string;
  followUpMessage4: string;
  followUpMessage5: string;
  followUpMessage6: string;
  lastContacted: string;
  comment: string;
  email: string;
  phone: string;
  callBooked: string;
  priority: string;
  region: string;
}

export interface Message {
  messageType: string;
  target: string;
  abbreviation: string;
  fullMessage: string;
  hidden: boolean; // set client-side (browser-local hide list); dropped from pickers/suggestions, kept in all stats
  favorite: boolean; // set client-side (browser-local); a favourite initial message beats the computed suggestion
}

export interface SuggestedMessage {
  favorite?: boolean;
  abbreviation: string;
  fullMessage: string;
  replyRate: number | null;
  sentCount: number;
  repliedCount: number;
}

// Connections columns are resolved by HEADER TEXT, not fixed position — the
// sheet can be reordered (columns inserted/moved) without touching any code.
// Only the header row's wording matters; keep these strings in sync with it.
const CONNECTIONS_FIELD_HEADERS: Record<string, string> = {
  firstName: 'First Name',
  lastName: 'Last Name',
  url: 'URL',
  company: 'Company',
  position: 'Position',
  list: 'List',
  function: 'Function',
  connectedOn: 'Connected On',
  message: 'Message',
  reply: 'Reply?',
  followUps: 'Follow ups',
  followUpMessage1: 'Follow Up Message 1',
  followUpMessage2: 'Follow Up Message 2',
  followUpMessage3: 'Follow Up Message 3',
  followUpMessage4: 'Follow Up Message 4',
  followUpMessage5: 'Follow Up Message 5',
  followUpMessage6: 'Follow Up Message 6',
  lastContacted: 'Last Contacted',
  comment: 'Comment',
  email: 'Email',
  phone: 'Phone',
  callBooked: 'Call booked',
  priority: 'Priority',
  region: 'Region',
};

// 0-based column index -> spreadsheet letter (A, B, ..., Z, AA, AB, ...)
export function colLetter(index: number): string {
  let s = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export interface ConnectionsColumnMap {
  index: Record<string, number>; // field key -> 0-based column index
  letter: Record<string, string>; // field key -> column letter, for writes
}

// Generic header-text column resolver, shared by any tab that wants
// reorder-safe column access — match a field key to whatever column
// currently has the matching header text, instead of a fixed position.
function buildColumnMap(headerRow: string[], fieldHeaders: Record<string, string>): ConnectionsColumnMap {
  const index: Record<string, number> = {};
  const letter: Record<string, string> = {};
  const normalized = (headerRow || []).map(h => (h || '').trim().toLowerCase());
  for (const [key, headerText] of Object.entries(fieldHeaders)) {
    const target = headerText.toLowerCase();
    const idx = normalized.findIndex(h => h === target);
    if (idx !== -1) {
      index[key] = idx;
      letter[key] = colLetter(idx);
    }
  }
  return { index, letter };
}

export function buildConnectionsColumnMap(headerRow: string[]): ConnectionsColumnMap {
  return buildColumnMap(headerRow, CONNECTIONS_FIELD_HEADERS);
}

export function parseConnections(rows: string[][]): Contact[] {
  const { index: col } = buildConnectionsColumnMap(rows[0] || []);
  const get = (row: string[], key: string) => (row[col[key]] ?? '').trim();

  // Skip header row (index 0)
  return rows.slice(1).map((row, i) => ({
    rowIndex: i + 2, // 1-based, +1 for header
    firstName: get(row, 'firstName'),
    lastName: get(row, 'lastName'),
    fullName: `${get(row, 'firstName')} ${get(row, 'lastName')}`.trim(),
    url: get(row, 'url'),
    company: get(row, 'company'),
    position: get(row, 'position'),
    list: get(row, 'list'),
    function: get(row, 'function'),
    connectedOn: get(row, 'connectedOn'),
    message: get(row, 'message'),
    reply: get(row, 'reply'),
    followUps: get(row, 'followUps'),
    followUpMessage1: get(row, 'followUpMessage1'),
    followUpMessage2: get(row, 'followUpMessage2'),
    followUpMessage3: get(row, 'followUpMessage3'),
    followUpMessage4: get(row, 'followUpMessage4'),
    followUpMessage5: get(row, 'followUpMessage5'),
    followUpMessage6: get(row, 'followUpMessage6'),
    lastContacted: get(row, 'lastContacted'),
    comment: get(row, 'comment'),
    email: cleanContactField(row[col.email]),
    phone: cleanContactField(row[col.phone]),
    callBooked: get(row, 'callBooked'),
    priority: get(row, 'priority'),
    region: get(row, 'region'),
  }));
}

// "Not Found" / "None" placeholders from manual research sheets shouldn't be treated as real values
function cleanContactField(v: string | undefined): string {
  const s = (v || '').trim();
  return /^(not found|none|n\/a)$/i.test(s) ? '' : s;
}

// Activity tab: A Date | B Row | C Name | D Company | E Action | F Template | G Detail
export interface ActivityEvent {
  date: string;
  rowIndex: number;
  name?: string;
  action: string; // 'new' | 'followup1' | 'followup2' | 'followup3' | 'reply' | 'snooze' | 'scheduled'
  template: string;
  detail: string;
}

export function parseActivity(rows: string[][]): ActivityEvent[] {
  return rows
    .slice(1)
    .map(row => ({
      date: (row[0] || '').trim(),
      rowIndex: parseInt(row[1]) || 0,
      name: (row[2] || '').trim(),
      action: (row[4] || '').trim().toLowerCase(),
      template: (row[5] || '').trim(),
      detail: (row[6] || '').trim(),
    }))
    .filter(e => e.date && e.action);
}

// Campaigns tab — like Connections, columns are resolved by HEADER TEXT, not
// fixed position (see buildCampaignsColumnMap below). The sheet has grown a
// firmographic/ICP section (Industry, Company Size, Funding Stage, ICP Fit)
// alongside the original cake-campaign columns; a field simply reads as ''
// if its header isn't found, rather than silently reading the wrong column.
//
// Not every row is a real campaign — the firmographic/ICP fields let signal
// from ordinary (no-cake) outreach live alongside real cake campaigns, so
// patterns can be found across both. Status/Cake sent stay meaningful only
// for actual campaigns; blank Status is normal and expected for ICP-only rows.
//
// Focus is independent of Status: it's "do I want this company in my Focus
// shortlist right now", set explicitly (or via a one-tap suggestion), not
// implied by cake-campaign stage.
const CAMPAIGNS_FIELD_HEADERS: Record<string, string> = {
  company: 'Company',
  status: 'Status',
  cakeSentDate: 'Cake sent',
  notes: 'Notes',
  industry: 'Industry',
  companySize: 'Company Size',
  fundingStage: 'Funding Stage',
  region: 'Region',
  icpFit: 'ICP Fit',
  focus: 'Focus',
};

export function buildCampaignsColumnMap(headerRow: string[]): ConnectionsColumnMap {
  return buildColumnMap(headerRow, CAMPAIGNS_FIELD_HEADERS);
}

export interface CampaignEntry {
  company: string;
  status: string;
  cakeSentDate: string;
  notes: string;
  industry: string;
  companySize: string;
  fundingStage: string;
  region: string;
  icpFit: string;
  focus: boolean;
}

export function parseCampaigns(rows: string[][]): CampaignEntry[] {
  const { index: col } = buildCampaignsColumnMap(rows[0] || []);
  const get = (row: string[], key: string) => (row[col[key]] ?? '').trim();

  return rows
    .slice(1)
    .map(row => ({
      company: get(row, 'company'),
      status: get(row, 'status'),
      cakeSentDate: get(row, 'cakeSentDate'),
      notes: get(row, 'notes'),
      industry: get(row, 'industry'),
      companySize: get(row, 'companySize'),
      fundingStage: get(row, 'fundingStage'),
      region: get(row, 'region'),
      icpFit: get(row, 'icpFit'),
      focus: get(row, 'focus').toUpperCase() === 'TRUE',
    }))
    .filter(c => c.company);
}

// Prospects tab — the pre-contact pipeline, deliberately separate from
// Campaigns (which is companies actually caked, or genuinely interested,
// and is used to refine ICP). A prospect graduates INTO Campaigns when a
// cake is sent; until then it lives here.
//
// One row per CONTACT with company fields repeated, matching the shape the
// research step emits (same as the Connections tab). The UI groups them by
// company, since approve/reject is a company-level judgement.
const PROSPECTS_FIELD_HEADERS: Record<string, string> = {
  company: 'Company',
  websiteUrl: 'Website URL',
  companyLinkedinUrl: 'Company LinkedIn URL',
  industry: 'Industry',
  companySize: 'Company Size',
  fundingStage: 'Funding Stage',
  location: 'Location',
  outboundEvidence: 'Outbound Evidence',
  recentNews: 'Recent News',
  fitRating: 'Fit Rating',
  reasoning: 'Reasoning',
  contactName: 'Contact Name',
  position: 'Position',
  url: 'LinkedIn URL',
  status: 'Status',
  rejectionReason: 'Rejection Reason',
  channel: 'Channel',
  address: 'Address',
  addressConfirmedBy: 'Address Confirmed By',
  dateAdded: 'Date Added',
  dateReviewed: 'Date Reviewed',
};

export function buildProspectsColumnMap(headerRow: string[]): ConnectionsColumnMap {
  return buildColumnMap(headerRow, PROSPECTS_FIELD_HEADERS);
}

export const PROSPECT_STATUSES = ['Pending', 'Approved', 'Ready to send', 'Rejected', 'Graduated'] as const;
export type ProspectStatus = typeof PROSPECT_STATUSES[number];

// Set at approval time. 'Cake' implies both channels (physical cake outreach
// plus digital follow-up); 'Digital' is digital-only — there's no reverse
// case, a company never gets cake without also being fair game digitally.
export const PROSPECT_CHANNELS = ['Cake', 'Digital'] as const;
export type ProspectChannel = typeof PROSPECT_CHANNELS[number];

// Which channel sections (for Working-list segmentation / Phase 2 routine
// targeting) a company belongs to, given its stored Channel value.
export function prospectChannels(channel: string): ProspectChannel[] {
  return channel.trim().toLowerCase() === 'cake' ? ['Cake', 'Digital'] : ['Digital'];
}

// Location is free text from the research step (e.g. "London, UK" or "New
// York (HQ), with Berlin and London offices") rather than a controlled
// field, so this is a best-effort keyword scan, not exact matching — a
// company can show both flags (offices in both countries) or neither.
const UK_LOCATION_MARKERS = /\b(uk|u\.k\.|united kingdom|england|scotland|wales|london|manchester|birmingham|edinburgh|glasgow|bristol|leeds|cambridge|oxford)\b/i;
const US_LOCATION_MARKERS = /\b(us|u\.s\.|usa|u\.s\.a\.|united states|new york|san francisco|los angeles|chicago|boston|seattle|austin|denver|atlanta|miami|nyc|silicon valley)\b/i;

export function prospectLocationFlags(location: string): ('🇬🇧' | '🇺🇸')[] {
  const flags: ('🇬🇧' | '🇺🇸')[] = [];
  if (UK_LOCATION_MARKERS.test(location)) flags.push('🇬🇧');
  if (US_LOCATION_MARKERS.test(location)) flags.push('🇺🇸');
  return flags;
}

export const PROSPECT_REJECTION_REASONS = [
  'Wrong industry',
  'Too small',
  'Too large',
  'Wrong funding stage',
  'Wrong location',
  'No outbound motion',
  'Already in CRM',
  'Other',
];

export interface Prospect {
  rowIndex: number;
  company: string;
  websiteUrl: string;
  companyLinkedinUrl: string;
  industry: string;
  companySize: string;
  fundingStage: string;
  location: string;
  outboundEvidence: string;
  recentNews: string;
  fitRating: string;
  reasoning: string;
  contactName: string;
  position: string;
  url: string;
  status: string;
  rejectionReason: string;
  channel: string;
  address: string;
  addressConfirmedBy: string;
  dateAdded: string;
  dateReviewed: string;
}

export function parseProspects(rows: string[][]): Prospect[] {
  const { index: col } = buildProspectsColumnMap(rows[0] || []);
  const get = (row: string[], key: string) => (row[col[key]] ?? '').trim();

  return rows
    .slice(1)
    .map((row, i) => ({
      rowIndex: i + 2, // 1-based, +1 for header
      company: get(row, 'company'),
      websiteUrl: get(row, 'websiteUrl'),
      companyLinkedinUrl: get(row, 'companyLinkedinUrl'),
      industry: get(row, 'industry'),
      companySize: get(row, 'companySize'),
      fundingStage: get(row, 'fundingStage'),
      location: get(row, 'location'),
      outboundEvidence: get(row, 'outboundEvidence'),
      recentNews: get(row, 'recentNews'),
      fitRating: get(row, 'fitRating'),
      reasoning: get(row, 'reasoning'),
      contactName: get(row, 'contactName'),
      position: get(row, 'position'),
      url: get(row, 'url'),
      status: get(row, 'status') || 'Pending',
      rejectionReason: get(row, 'rejectionReason'),
      channel: get(row, 'channel'),
      address: get(row, 'address'),
      addressConfirmedBy: get(row, 'addressConfirmedBy'),
      dateAdded: get(row, 'dateAdded'),
      dateReviewed: get(row, 'dateReviewed'),
    }))
    .filter(p => p.company);
}

export interface ProspectCompany {
  company: string;
  websiteUrl: string;
  companyLinkedinUrl: string;
  industry: string;
  companySize: string;
  fundingStage: string;
  location: string;
  outboundEvidence: string;
  recentNews: string;
  fitRating: string;
  reasoning: string;
  status: string;
  rejectionReason: string;
  channel: string;
  address: string;
  addressConfirmedBy: string;
  dateAdded: string;
  dateReviewed: string;
  contacts: Prospect[];
  // Dedupe signals — at 3,000+ existing contacts, research will inevitably
  // resurface people already in the CRM. Flagged rather than auto-rejected,
  // since an existing connection at a new-to-you company is still useful.
  inConnections: boolean;
  inCampaigns: boolean;
  knownContactCount: number;
}

// Company-level fields are repeated across a company's contact rows; the
// first row wins. Status likewise — approve/reject writes every row of the
// company, so they shouldn't diverge in practice.
export function groupProspects(
  prospects: Prospect[],
  contacts: Contact[] = [],
  campaigns: CampaignEntry[] = []
): ProspectCompany[] {
  const connectionCompanies = new Set(contacts.map(c => normalizeCompany(c.company)).filter(Boolean));
  const campaignCompanies = new Set(campaigns.map(c => normalizeCompany(c.company)).filter(Boolean));
  const connectionNames = new Set(contacts.map(c => c.fullName.trim().toLowerCase()).filter(Boolean));

  const groups = new Map<string, ProspectCompany>();
  prospects.forEach(p => {
    const key = normalizeCompany(p.company);
    if (!groups.has(key)) {
      groups.set(key, {
        company: p.company,
        websiteUrl: p.websiteUrl,
        companyLinkedinUrl: p.companyLinkedinUrl,
        industry: p.industry,
        companySize: p.companySize,
        fundingStage: p.fundingStage,
        location: p.location,
        outboundEvidence: p.outboundEvidence,
        recentNews: p.recentNews,
        fitRating: p.fitRating,
        reasoning: p.reasoning,
        status: p.status,
        rejectionReason: p.rejectionReason,
        channel: p.channel,
        address: p.address,
        addressConfirmedBy: p.addressConfirmedBy,
        dateAdded: p.dateAdded,
        dateReviewed: p.dateReviewed,
        contacts: [],
        inConnections: connectionCompanies.has(key),
        inCampaigns: campaignCompanies.has(key),
        knownContactCount: 0,
      });
    }
    const g = groups.get(key)!;
    g.contacts.push(p);
    if (p.contactName && connectionNames.has(p.contactName.trim().toLowerCase())) g.knownContactCount++;
  });

  return Array.from(groups.values());
}

export function parseMessages(rows: string[][]): Message[] {
  return rows.slice(1).map(row => ({
    messageType: (row[0] || '').trim(),
    target: (row[1] || '').trim(),
    abbreviation: (row[2] || '').trim(),
    fullMessage: (row[3] || '').trim(),
    hidden: false, // overlaid client-side from the browser's hide list
    favorite: false, // overlaid client-side from the browser's favourites list
  }));
}

// Experiments tab — header-driven like Campaigns/Connections: Test ID | Name |
// Stage | Variant A | Variant B | Status | Started | Ended | Winner | Notes.
// One Active test per stage at a time (enforced by the Tests screen, not the
// sheet itself) - but Initial Message / Follow-up 1 / Follow-up 2 each run
// independently, so up to three tests can be active simultaneously.
const EXPERIMENTS_FIELD_HEADERS: Record<string, string> = {
  testId: 'Test ID',
  name: 'Name',
  stage: 'Stage',
  variantA: 'Variant A',
  variantB: 'Variant B',
  status: 'Status',
  started: 'Started',
  ended: 'Ended',
  winner: 'Winner',
  notes: 'Notes',
};

export function buildExperimentsColumnMap(headerRow: string[]): ConnectionsColumnMap {
  return buildColumnMap(headerRow, EXPERIMENTS_FIELD_HEADERS);
}

// Matches the app's existing new/followup1/followup2 action-type vocabulary
// (see getFocusQueue, handleAction) rather than inventing new stage names.
export type ExperimentStage = 'new' | 'followup1' | 'followup2';

export const EXPERIMENT_STAGE_LABELS: Record<ExperimentStage, string> = {
  new: 'Initial Message',
  followup1: 'Follow-up 1',
  followup2: 'Follow-up 2',
};

function normalizeStage(raw: string): ExperimentStage {
  const s = raw.trim().toLowerCase();
  if (s === 'followup1' || s === 'follow-up 1' || s === 'fu1') return 'followup1';
  if (s === 'followup2' || s === 'follow-up 2' || s === 'fu2') return 'followup2';
  return 'new';
}

export interface Experiment {
  testId: string;
  name: string;
  stage: ExperimentStage;
  variantA: string; // template abbreviation
  variantB: string; // template abbreviation
  status: string; // 'Active' | 'Completed' | ...
  started: string; // DD/MM/YYYY
  ended: string;
  winner: string; // '' | 'A' | 'B' | 'No clear winner'
  notes: string;
}

export function parseExperiments(rows: string[][]): Experiment[] {
  const { index: col } = buildExperimentsColumnMap(rows[0] || []);
  const get = (row: string[], key: string) => (row[col[key]] ?? '').trim();

  return rows
    .slice(1)
    .map(row => ({
      testId: get(row, 'testId'),
      name: get(row, 'name'),
      stage: normalizeStage(get(row, 'stage')),
      variantA: get(row, 'variantA'),
      variantB: get(row, 'variantB'),
      status: get(row, 'status'),
      started: get(row, 'started'),
      ended: get(row, 'ended'),
      winner: get(row, 'winner'),
      notes: get(row, 'notes'),
    }))
    .filter(e => e.testId);
}

export function isExperimentActive(e: Experiment): boolean {
  return e.status.trim().toLowerCase() === 'active';
}

export function getActiveExperiment(experiments: Experiment[], stage: ExperimentStage): Experiment | null {
  return experiments.find(e => e.stage === stage && isExperimentActive(e)) ?? null;
}

// Deterministic hash of (rowIndex, testId) so the same contact always lands
// on the same variant for a given test - nothing needs to be written or
// tracked per-contact. Deliberately not rowIndex % 2: sheet position
// correlates with import batch/company/region and would confound results.
export function assignVariant(rowIndex: number, testId: string): 'A' | 'B' {
  const str = `${rowIndex}:${testId}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return (hash & 1) === 0 ? 'A' : 'B';
}

export function assignedTemplate(e: Experiment, rowIndex: number): string {
  return assignVariant(rowIndex, e.testId) === 'A' ? e.variantA : e.variantB;
}

export interface ExperimentVariantStats {
  variant: 'A' | 'B';
  template: string;
  sent: number;
  replied: number;
  rate: number | null; // null until sample clears MIN_SAMPLE_PER_VARIANT - "too early to call"
}

export interface ExperimentResults {
  testId: string;
  a: ExperimentVariantStats;
  b: ExperimentVariantStats;
}

const MIN_SAMPLE_PER_VARIANT = 20;

// Driven off the Activity log (timestamped, per-send) rather than current
// sheet state, filtered to the test's date window - so pre-existing use of
// the same templates before the test started never gets miscounted in.
export function computeExperimentResults(
  experiment: Experiment,
  activity: ActivityEvent[],
  contacts: Contact[]
): ExperimentResults {
  const contactByRow = new Map(contacts.map(c => [c.rowIndex, c]));
  const startDate = parseDate(experiment.started);
  const endDate = experiment.ended ? parseDate(experiment.ended) : null;

  function statsFor(variant: 'A' | 'B', template: string): ExperimentVariantStats {
    // Dedup by rowIndex - a contact only counts once per variant even if
    // touched at this stage more than once during the test window
    const rowIndexes = new Set<number>();
    activity.forEach(a => {
      if (a.action !== experiment.stage) return;
      if (!template || normAbbr(a.template) !== normAbbr(template)) return;
      const d = parseDate(a.date);
      if (!d) return;
      if (startDate && d.getTime() < startDate.getTime()) return;
      if (endDate && d.getTime() > endDate.getTime()) return;
      rowIndexes.add(a.rowIndex);
    });

    let replied = 0;
    rowIndexes.forEach(rowIndex => {
      const c = contactByRow.get(rowIndex);
      if (!c) return;
      if (MESSAGE_WIN_REPLIES.includes(c.reply.toLowerCase())) replied++;
    });

    const sent = rowIndexes.size;
    const rate = sent >= MIN_SAMPLE_PER_VARIANT ? Math.round((replied / sent) * 100) : null;
    return { variant, template, sent, replied, rate };
  }

  return {
    testId: experiment.testId,
    a: statsFor('A', experiment.variantA),
    b: statsFor('B', experiment.variantB),
  };
}

// 'referred' (the contact pointed us to a colleague) is deliberately NOT in
// here: this drives follow-up cadence, Tier 2, badges and the Replied tab, where
// a referral shouldn't queue the original contact. Reply-rate/message stats use
// MESSAGE_WIN_REPLIES instead, which does count it.
export const POSITIVE_REPLIES = ['interested', 'yes'];

// Template abbreviations in Connections have case/punctuation variants
// ("One-off" / "one-off" / "One off") — compare normalized
export function normAbbr(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Follow-up messages are sent sequentially into Follow Up Message 1..6 -
// these helpers are the single place that knows how many columns exist and
// which one is next, so the sheet can grow more follow-up columns later by
// only changing this list.
export const FOLLOW_UP_FIELD_KEYS = [
  'followUpMessage1', 'followUpMessage2', 'followUpMessage3',
  'followUpMessage4', 'followUpMessage5', 'followUpMessage6',
] as const;
export type FollowUpFieldKey = typeof FOLLOW_UP_FIELD_KEYS[number];
export const FOLLOW_UP_MAX = FOLLOW_UP_FIELD_KEYS.length;

// All follow-up templates actually sent to this contact, in order (skips
// any gaps, though sends should never leave one since they fill in order).
export function followUpMessages(c: Contact): string[] {
  return FOLLOW_UP_FIELD_KEYS.map(k => c[k]).filter(Boolean);
}

// 1-based stage of the next empty follow-up slot, or null once all
// FOLLOW_UP_MAX columns are filled (further touches still get logged, just
// without a dedicated template column).
export function nextFollowUpStage(c: Contact): number | null {
  const i = FOLLOW_UP_FIELD_KEYS.findIndex(k => !c[k]);
  return i === -1 ? null : i + 1;
}

export function followUpFieldKey(stage: number): FollowUpFieldKey | null {
  return FOLLOW_UP_FIELD_KEYS[stage - 1] ?? null;
}

// "One-off" is a placeholder for custom messages, not a real template —
// it stays in stats for comparison but is never suggested
// Name with any "(FU1)"/"(X)" suffix and trailing "v2" stripped, so renamed or
// re-versioned copies of one message share a key
function messageFamily(abbr: string): string {
  return normAbbr(abbr.replace(/\([^)]*\)/g, '').replace(/\bv\d+\b/gi, ''));
}

// "One-off", "One-off (FU1)", "One-off (X)" ... are all bespoke messages whose
// text the app never sees, so none of them is a repeatable template to suggest
function isOneOff(abbr: string): boolean {
  return normAbbr(abbr).startsWith('oneoff');
}

// Replies that still warrant a follow-up
const FOLLOW_UP_WORTHY = ['interested', 'yes', ''];

export function isDead(contact: Contact): boolean {
  return !FOLLOW_UP_WORTHY.includes(contact.reply.toLowerCase());
}

export function parseDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  const cleaned = dateStr.trim();

  // DD/MM/YYYY or D/M/YYYY (sheet format) — must come before JS Date() which assumes MM/DD
  const slashParts = cleaned.split('/');
  if (slashParts.length === 3) {
    const day = parseInt(slashParts[0]);
    const month = parseInt(slashParts[1]) - 1;
    const year = parseInt(slashParts[2]);
    const fullYear = year < 100 ? 2000 + year : year;
    const attempt = new Date(fullYear, month, day);
    if (!isNaN(attempt.getTime())) return attempt;
  }

  // YYYY-MM-DD (ISO format)
  const d = new Date(cleaned);
  if (!isNaN(d.getTime())) return d;

  return null;
}

export function daysAgo(dateStr: string): number | null {
  const d = parseDate(dateStr);
  if (!d) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.floor((today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
}

export function businessDaysAgo(dateStr: string): number | null {
  const days = daysAgo(dateStr);
  if (days === null) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let count = 0;
  const cursor = new Date(today);
  for (let i = 0; i < days; i++) {
    cursor.setDate(cursor.getDate() - 1);
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

// Once someone's replied (Interested/Yes), they're a live conversation, not
// cold outreach — chase them back up faster than the standard cadence
// rather than waiting the full no-reply interval.
const REPLIED_FOLLOW_UP_DAYS = 3;

export function isFollowUpDue(c: Contact, intervalDays: number): boolean {
  if (!c.message) return false;
  if (!FOLLOW_UP_WORTHY.includes(c.reply.toLowerCase())) return false;
  const days = daysAgo(c.lastContacted);
  if (days === null) return false;
  const threshold = c.reply ? REPLIED_FOLLOW_UP_DAYS : intervalDays;
  return days >= threshold;
}

// Replied contacts (Interested/Yes) come before no-reply-yet, then longest
// time since last contacted first. Exported so OutreachApp.tsx's client-side
// stable sort can reapply this exact tier explicitly (rather than relying on
// array order) once other criteria are interleaved above and below it.
export function compareFollowUpCadence(a: Contact, b: Contact): number {
  const aReplied = a.reply ? 0 : 1;
  const bReplied = b.reply ? 0 : 1;
  if (aReplied !== bReplied) return aReplied - bReplied;
  const da = parseDate(a.lastContacted);
  const db = parseDate(b.lastContacted);
  if (!da || !db) return 0;
  return da.getTime() - db.getTime();
}

// Focus-company contacts are included here too (not excluded) — they also
// show in Focus with its own cadence tiers, but the client-side sort in
// OutreachApp.tsx pins them to the top of this queue as well, per Lewis's
// request to prioritize Focus-shortlisted companies across both tabs.
export function getFollowUpQueue(
  contacts: Contact[],
  intervalDays: number
): Contact[] {
  return contacts
    .filter(c => isFollowUpDue(c, intervalDays))
    .sort(compareFollowUpCadence);
}

export function getNewContactsQueue(contacts: Contact[]): Contact[] {
  return contacts.filter(c => !c.message && !c.lastContacted && !isDead(c));
}

// Every live conversation (Interested/Yes reply), independent of follow-up
// cadence gating - dedicated visibility so they can't get buried inside the
// Follow-ups queue while waiting for their next due date. Call booked drops
// a contact off this list since the conversation has already moved past
// "reply tracking" into a scheduled meeting. Sorted oldest-last-contacted
// first, same convention as Follow-ups, so whoever's waited longest for a
// response from you surfaces first.
export function getRepliedQueue(contacts: Contact[]): Contact[] {
  return contacts
    .filter(c => POSITIVE_REPLIES.includes(c.reply.toLowerCase()) && !c.callBooked)
    .sort((a, b) => {
      const da = parseDate(a.lastContacted);
      const db = parseDate(b.lastContacted);
      if (!da || !db) return 0;
      return da.getTime() - db.getTime();
    });
}

// Region-based time-of-day prioritization: UK waking hours favor UK contacts,
// US waking hours favor US contacts. UK and US both outrank every other
// country (and blank) regardless of which one matches the current window -
// only the two of them ever get pushed to voicemail-hours targeting.
const REGION_ALIASES: Record<string, 'uk' | 'us'> = {
  'united kingdom': 'uk',
  uk: 'uk',
  gb: 'uk',
  'great britain': 'uk',
  'united states': 'us',
  us: 'us',
  usa: 'us',
};

// Functions that are real buyers for the outreach (the rest - Finance, HR &
// People, Operations, Tech & Engineering, Other - are out of scope)
export const OUTREACH_FUNCTIONS = ['Sales', 'Marketing', 'Account Management', 'Customer Success', 'Leadership & Executive'];

export function normalizeRegion(region: string): 'uk' | 'us' | '' {
  return REGION_ALIASES[region.trim().toLowerCase()] ?? '';
}

// 06:00-21:59 favors UK contacts, 22:00-05:59 favors US contacts
export function getRegionMode(now: Date = new Date()): 'uk' | 'us' {
  const h = now.getHours();
  return h >= 6 && h < 22 ? 'uk' : 'us';
}

export function regionSortRank(region: string, mode: 'uk' | 'us'): number {
  const r = normalizeRegion(region);
  if (!r) return 2; // blank or any other country - lowest priority
  return r === mode ? 0 : 1; // matching time-zone first, then the other of UK/US
}

// Same normalization used for cake-image filename matching — reused here so
// Campaigns tab company names match Connections company names consistently
export function normalizeCompany(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Campaign lifecycle — mirrors the Appetite platform's stages.
// "Closed-lost" (legacy hyphenated form) still matches the closed keywords.
export const CAMPAIGN_STAGES = ['Planned', 'Delivered', 'Reply', 'Meeting', 'Pipeline', 'Closed Won', 'Closed Lost'] as const;

const CLOSED_CAMPAIGN_KEYWORDS = ['closed', 'won', 'lost', 'dead'];
const ACTIVE_CAMPAIGN_KEYWORDS = ['delivered', 'reply', 'meeting', 'pipeline', 'cake sent'];

export function isCampaignClosed(status: string): boolean {
  const s = status.toLowerCase();
  return CLOSED_CAMPAIGN_KEYWORDS.some(k => s.includes(k));
}

export function isCampaignPlanned(status: string): boolean {
  return status.toLowerCase().includes('planned');
}

// Active = the cake is out in the world and the account is being worked.
// Deliberately an ALLOWLIST, not "anything that isn't closed/planned" - the
// Campaigns tab also holds no-cake ICP-signal rows (see CampaignEntry) whose
// Status is blank. Those must default to inactive, or they'd silently get
// pulled into Today's Tier 1 cake-chase cadence.
export function isCampaignActive(status: string): boolean {
  const s = status.toLowerCase();
  return ACTIVE_CAMPAIGN_KEYWORDS.some(k => s.includes(k));
}

// Materializes "why is this contact being tracked closely" into a plain-text
// label written back to Connections col S (Priority) — so it's visible when
// browsing the raw sheet, not just inside the Today tab. This mirrors
// getFocusQueue's tier assignment but deliberately skips the cadence/due-date
// gating: Priority reflects the stable reason (cake company / positive
// reply), not "due today", so it doesn't need rewriting every day.
export function computePriorityLabel(contact: Contact, isActiveCakeCompany: boolean): string {
  if (isDead(contact)) return '';
  if (isActiveCakeCompany) return '\u{1F382} Cake';
  if (POSITIVE_REPLIES.includes(contact.reply.toLowerCase())) return '\u{1F525} Interested';
  return '';
}

// No "Next Follow-up Date" column exists, so snoozing a Today-view contact
// is recorded as an Activity log entry instead — the most recent 'snooze'
// action per contact holds the date they should reappear
export function getActiveSnoozes(activity: ActivityEvent[]): Record<number, Date> {
  const result: Record<number, Date> = {};
  activity.forEach(a => {
    if (a.action !== 'snooze') return;
    const until = parseDate(a.detail);
    if (until) result[a.rowIndex] = until;
  });
  return result;
}

export interface ScheduledFollowUp {
  until: string; // DD/MM/YYYY
  untilTime: number;
  tag: string;
  due: boolean; // false = still hidden from the queues
}

// "Contact me next quarter": set from the All tab, stored as a 'scheduled'
// Activity event (detail = date, template = tag, blank detail = removed), latest
// one wins. The contact is hidden until the date, then due until they're
// contacted on or after it. Events are matched by name as well as row because
// these live for months, long enough for sheet rows to move.
export function getScheduledFollowUps(contacts: Contact[], activity: ActivityEvent[]): Map<number, ScheduledFollowUp> {
  const byRow = new Map(contacts.map(c => [c.rowIndex, c]));
  const byName = new Map(contacts.map(c => [normAbbr(c.fullName), c]));
  const latest = new Map<number, ActivityEvent>();
  activity.forEach(e => {
    if (e.action !== 'scheduled') return;
    const atRow = byRow.get(e.rowIndex);
    const c = atRow && (!e.name || normAbbr(atRow.fullName) === normAbbr(e.name))
      ? atRow
      : byName.get(normAbbr(e.name ?? ''));
    if (c) latest.set(c.rowIndex, e);
  });

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const result = new Map<number, ScheduledFollowUp>();
  latest.forEach((e, rowIndex) => {
    const c = byRow.get(rowIndex)!;
    const until = parseDate(e.detail);
    if (!until || isDead(c)) return;
    const due = until.getTime() <= today.getTime();
    const contacted = parseDate(c.lastContacted);
    if (due && contacted && contacted.getTime() >= until.getTime()) return;
    result.set(rowIndex, { until: e.detail, untilTime: until.getTime(), tag: e.template, due });
  });
  return result;
}

// "Keep warm": prospects who replied/showed interest then went quiet, parked
// on a shortlist for marketing instead of the outreach queues. Stored as a
// `keepwarm` Activity event (detail `off` removes it; latest wins), matched by
// name as well as row for the same reason as scheduled follow-ups.
export function getKeepWarm(contacts: Contact[], activity: ActivityEvent[]): Set<number> {
  const byRow = new Map(contacts.map(c => [c.rowIndex, c]));
  const byName = new Map(contacts.map(c => [normAbbr(c.fullName), c]));
  const latest = new Map<number, ActivityEvent>();
  activity.forEach(e => {
    if (e.action !== 'keepwarm') return;
    const atRow = byRow.get(e.rowIndex);
    const c = atRow && (!e.name || normAbbr(atRow.fullName) === normAbbr(e.name))
      ? atRow
      : byName.get(normAbbr(e.name ?? ''));
    if (c) latest.set(c.rowIndex, e);
  });
  const result = new Set<number>();
  latest.forEach((e, rowIndex) => {
    if (e.detail.toLowerCase() !== 'off') result.add(rowIndex);
  });
  return result;
}

// Tier 3 ("chasing silence" — regular overdue follow-ups) was dropped from
// this queue: it's high-volume and already lives in the Follow-ups tab.
// Today is deliberately small — only the two tiers worth daily attention.
export type Tier = 1 | 2;

export interface TierContact extends Contact {
  tier: Tier;
  overdueDays: number | null;
  followUpDue: boolean; // also independently due in Follow-ups — badged, not duplicated there
}

export interface CompanyGroup {
  company: string;
  tier: Tier;
  stage: string | null; // campaign stage for Tier 1 companies, null for pure Tier 2 groups
  contacts: TierContact[];
  maxOverdueDays: number | null;
}

// Focus queue, cadence-based, scoped to companies the user has explicitly
// shortlisted (Campaigns!Focus = TRUE) — this is the "manual shortlist"
// half of the Focus tab; getFocusSuggestions surfaces auto-suggest candidates
// for one-tap adding to the shortlist.
// - Tier 1: shortlisted companies with an active cake campaign (Delivered/
//   Reply/Meeting/Pipeline). Due when never touched, or >= cakeTouchDays
//   WORKING days since last touch.
// - Tier 2: shortlisted companies' Interested/Yes replies, due >= hotTouchDays
//   calendar days after last touch.
// - A booked call (col R) graduates a contact out of both tiers.
export function getFocusQueue(
  contacts: Contact[],
  campaigns: CampaignEntry[],
  cakeTouchDays: number,
  hotTouchDays: number,
  intervalDays: number,
  snoozes: Record<number, Date> = {}
): CompanyGroup[] {
  const stageByCompany = new Map<string, string>();
  const focusedKeys = new Set<string>();
  campaigns.forEach(c => {
    const key = normalizeCompany(c.company);
    if (isCampaignActive(c.status)) stageByCompany.set(key, c.status);
    if (c.focus) focusedKeys.add(key);
  });

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const groups = new Map<string, CompanyGroup>();

  contacts.forEach(c => {
    if (isDead(c)) return;
    if (!c.company) return;
    if (c.callBooked) return;
    const key = normalizeCompany(c.company);
    if (!focusedKeys.has(key)) return;
    const snoozedUntil = snoozes[c.rowIndex];
    if (snoozedUntil && snoozedUntil.getTime() >= today.getTime()) return;

    const campaignStage = stageByCompany.get(key) ?? null;
    const isPositive = POSITIVE_REPLIES.includes(c.reply.toLowerCase());

    let tier: Tier | null = null;
    let overdueDays: number | null = null;

    if (campaignStage) {
      const bdays = businessDaysAgo(c.lastContacted);
      if (bdays === null || bdays >= cakeTouchDays) {
        tier = 1;
        overdueDays = bdays !== null ? bdays - cakeTouchDays : null;
      }
    } else if (isPositive) {
      const days = daysAgo(c.lastContacted);
      if (days === null || days >= hotTouchDays) {
        tier = 2;
        overdueDays = days !== null ? days - hotTouchDays : null;
      }
    }

    if (tier === null) return;

    if (!groups.has(key)) {
      groups.set(key, { company: c.company, tier, stage: campaignStage, contacts: [], maxOverdueDays: null });
    }
    const group = groups.get(key)!;
    if (tier < group.tier) group.tier = tier;
    group.contacts.push({ ...c, tier, overdueDays, followUpDue: isFollowUpDue(c, intervalDays) });
  });

  const result = Array.from(groups.values());
  result.forEach(g => {
    g.contacts.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      // Within a company: engaged contacts (positive reply) come first
      const aPos = POSITIVE_REPLIES.includes(a.reply.toLowerCase()) ? 0 : 1;
      const bPos = POSITIVE_REPLIES.includes(b.reply.toLowerCase()) ? 0 : 1;
      if (aPos !== bPos) return aPos - bPos;
      return (b.overdueDays ?? -Infinity) - (a.overdueDays ?? -Infinity);
    });
    g.maxOverdueDays = g.contacts.reduce<number | null>(
      (max, c) => (c.overdueDays !== null && (max === null || c.overdueDays > max) ? c.overdueDays : max),
      null
    );
  });
  result.sort((a, b) => a.tier - b.tier || (b.maxOverdueDays ?? -Infinity) - (a.maxOverdueDays ?? -Infinity));

  return result;
}

// Auto-suggest candidates for the Focus shortlist: companies with an active
// cake campaign, or any contact with an Interested/Yes reply, not already
// shortlisted. One-tap-add surface, not automatic membership.
export function getFocusSuggestions(contacts: Contact[], campaigns: CampaignEntry[]): string[] {
  const focusedKeys = new Set(campaigns.filter(c => c.focus).map(c => normalizeCompany(c.company)));
  const candidates = new Map<string, string>(); // key -> display name

  campaigns.forEach(c => {
    const key = normalizeCompany(c.company);
    if (isCampaignActive(c.status) && !focusedKeys.has(key)) candidates.set(key, c.company);
  });
  contacts.forEach(c => {
    if (!c.company) return;
    const key = normalizeCompany(c.company);
    if (focusedKeys.has(key)) return;
    if (POSITIVE_REPLIES.includes(c.reply.toLowerCase())) candidates.set(key, c.company);
  });

  return Array.from(candidates.values()).sort((a, b) => a.localeCompare(b));
}

// Samples this small can't separate a good template from a lucky one (2/2 =
// "100%"), so the suggestion ignores any tier below this many sends
const SUGGESTION_MIN_SENDS = 20;

export function suggestMessage(
  contact: Contact,
  allContacts: Contact[],
  messages: Message[],
  isFollowUp: boolean,
  sends: AttributedSend[] = [],
  stage: ReplyStage | null = null
): SuggestedMessage | null {
  // Never suggest a message this contact has already received - judged by
  // abbreviation, by the same wording under another name ("(FU1)" vs "(FU2)"),
  // and by base name ("Results" vs "Results v2", or an older name that has
  // since gained a suffix and no longer matches any template exactly)
  const sentAbbrs = [contact.message, ...followUpMessages(contact)].filter(Boolean);
  const alreadySent = new Set(sentAbbrs.map(normAbbr));
  const sentFamilies = new Set(sentAbbrs.map(messageFamily));
  const sentTexts = new Set(
    messages.filter(m => alreadySent.has(normAbbr(m.abbreviation))).map(m => normAbbr(m.fullMessage)).filter(Boolean)
  );
  const isRepeat = (m: Message) =>
    alreadySent.has(normAbbr(m.abbreviation)) ||
    sentFamilies.has(messageFamily(m.abbreviation)) ||
    sentTexts.has(normAbbr(m.fullMessage));
  const wantedType = isFollowUp ? 'Follow Up' : 'Initial Outreach';
  const allCandidates = messages.filter(
    m => m.messageType === wantedType && !m.hidden && !isRepeat(m) && !isOneOff(m.abbreviation)
  );
  // Starred initial messages take precedence over the computed pick; with
  // several starred, the best-performing of those wins (same tiers below)
  const favourites = isFollowUp ? [] : allCandidates.filter(m => m.favorite);
  const candidates = favourites.length > 0 ? favourites : allCandidates;
  if (candidates.length === 0) return null;

  const roleKeyword = contact.position.toLowerCase().split(' ')[0];
  const func = contact.function.toLowerCase();
  const isSimilar = (c: Contact) =>
    (!!roleKeyword && c.position.toLowerCase().includes(roleKeyword)) || (!!func && c.function.toLowerCase() === func);

  type Tally = { sent: number; replied: number };
  const candidateKeys = new Set(candidates.map(m => normAbbr(m.abbreviation)));
  const tally = (match: (s: AttributedSend) => boolean): Record<string, Tally> => {
    const out: Record<string, Tally> = {};
    sends.forEach(s => {
      const key = normAbbr(s.template);
      if (!candidateKeys.has(key) || !match(s)) return;
      const t = out[key] || (out[key] = { sent: 0, replied: 0 });
      t.sent++;
      if (s.credited && MESSAGE_WIN_REPLIES.includes(s.contact.reply.toLowerCase())) t.replied++;
    });
    return out;
  };

  // Same attribution as the Messages screen (dated replies credit one send),
  // judged at this contact's own stage first: best for similar roles at this
  // stage -> best overall at this stage -> best overall across stages
  const atStage = (s: AttributedSend) => stage === null || s.stage === stage;
  const tiers = [
    tally(s => atStage(s) && isSimilar(s.contact)),
    tally(atStage),
    tally(() => true),
  ];

  for (const stats of tiers) {
    let best: string | null = null;
    let bestRate = -1;
    candidates.forEach(m => {
      const t = stats[normAbbr(m.abbreviation)];
      if (!t || t.sent < SUGGESTION_MIN_SENDS) return;
      const rate = t.replied / t.sent;
      if (rate > bestRate) {
        bestRate = rate;
        best = m.abbreviation;
      }
    });
    if (best) {
      const t = stats[normAbbr(best)];
      return {
        abbreviation: best,
        fullMessage: personalise(candidates.find(m => m.abbreviation === best)!.fullMessage, contact),
        replyRate: Math.round((t.replied / t.sent) * 100),
        sentCount: t.sent,
        repliedCount: t.replied,
        favorite: favourites.length > 0,
      };
    }
  }

  // Not enough data anywhere yet: first unused template, with no rate claimed
  return {
    abbreviation: candidates[0].abbreviation,
    fullMessage: personalise(candidates[0].fullMessage, contact),
    replyRate: null,
    sentCount: 0,
    repliedCount: 0,
    favorite: favourites.length > 0,
  };
}

function personalise(template: string, contact: Contact): string {
  return template
    .replace(/\{NAME\}/gi, contact.firstName || '')
    .replace(/NAME/g, contact.firstName || 'there')
    .replace(/COMPANY NAME/gi, contact.company || 'your company')
    .replace(/COMPANY/gi, contact.company || 'your company')
    .replace(/XX/gi, contact.position || 'professional');
}

export interface AttributedSend {
  stage: ReplyStage;
  template: string;
  contact: Contact;
  credited: boolean; // this contact's reply is attributed to this send
  approx: boolean; // credited without a reply date, so every send in the sequence got the credit
}

// One record per template send (contact x stage), with each reply credited to
// a single send instead of every template in the contact's sequence. Sends made
// AFTER the contact replied are dropped entirely - messaging someone who has
// already replied isn't a cold test of that template.
//
// The Reply column has no date, so the Activity log supplies it: the reply is
// credited to the last send on or before the date of the contact's most recent
// matching `reply` event. Sends without a logged date predate the log, and so
// (since the reply itself is logged) predate the reply. A reply with no log
// entry (set directly in the sheet, or pre-log) can't be dated, so nothing can
// say which message earned it: every send in that contact's sequence is
// credited and flagged `approx` (an upper bound for each message). Guessing one
// send (first or last) silently zeroes the others - e.g. a follow-up that really
// did earn replies - and leaving these contacts out removes repliers while
// keeping every non-replier, biasing every rate downward. Dated replies are
// exact, and the approximate share shrinks as replies get logged with dates.
export interface AttributionResult {
  sends: AttributedSend[];
  unattributedReplies: number;
  undated: { contact: Contact; sends: { stage: ReplyStage; template: string }[] }[]; // real replies that can't be pinned to one send
}

export function attributeSends(contacts: Contact[], activity: ActivityEvent[]): AttributionResult {
  const eventsByRow = new Map<number, ActivityEvent[]>();
  activity.forEach(e => {
    const list = eventsByRow.get(e.rowIndex);
    if (list) list.push(e);
    else eventsByRow.set(e.rowIndex, [e]);
  });

  const latestTime = (events: ActivityEvent[], pred: (e: ActivityEvent) => boolean): number | null => {
    let best: number | null = null;
    events.forEach(e => {
      if (!pred(e)) return;
      const t = parseDate(e.date)?.getTime();
      if (t !== undefined && (best === null || t > best)) best = t;
    });
    return best;
  };

  const out: AttributedSend[] = [];
  let unattributedReplies = 0;
  const undated: AttributionResult['undated'] = [];
  contacts.forEach(c => {
    const events = eventsByRow.get(c.rowIndex) ?? [];
    const sends = [
      { stage: 'new' as ReplyStage, template: c.message },
      ...FOLLOW_UP_FIELD_KEYS.map((k, i) => ({ stage: `followup${i + 1}` as ReplyStage, template: c[k] })),
    ]
      .filter(s => s.template)
      .map(s => ({ ...s, time: latestTime(events, e => e.action === s.stage) }));

    // Dead lead / Wrong location / Blocked etc. are the sender's own call, not a
    // reply from the contact - those sends all count as unanswered
    const reply = c.reply.toLowerCase();
    if (!REPLY_BREAKDOWN_ANY.includes(reply)) {
      sends.forEach(s => out.push({ stage: s.stage, template: s.template, contact: c, credited: false, approx: false }));
      return;
    }

    const replyTime = latestTime(events, e => e.action === 'reply' && e.detail.toLowerCase() === reply);
    if (replyTime === null) {
      // A single send has nothing to be ambiguous with: the reply can only be to it
      if (sends.length === 1) {
        out.push({ stage: sends[0].stage, template: sends[0].template, contact: c, credited: true, approx: false });
        return;
      }
      if (sends.length > 0) {
        unattributedReplies++;
        undated.push({ contact: c, sends: sends.map(s => ({ stage: s.stage, template: s.template })) });
        sends.forEach(s => out.push({ stage: s.stage, template: s.template, contact: c, credited: true, approx: true }));
      }
      return;
    }
    // Dates only have day granularity, so a send on the reply day is ambiguous.
    // A real template stays exposed (send then reply the same day is common); a
    // One-off that day is a follow-up to the reply, not what earned it, so it
    // only counts when there's nothing earlier to credit.
    const hasEarlier = sends.some(s => s.time === null || s.time < replyTime);
    const exposed = sends.filter(
      s => s.time === null || s.time < replyTime || (s.time === replyTime && (!hasEarlier || !isOneOff(s.template)))
    );
    exposed.forEach((s, i) =>
      out.push({ stage: s.stage, template: s.template, contact: c, credited: i === exposed.length - 1, approx: false })
    );
  });
  return { sends: out, unattributedReplies, undated };
}

// What counts as a "win" for template performance. Broader than POSITIVE_REPLIES
// (which also drives follow-up cadence/Tier 2/badges, so can't change here):
// Opportunity and Client are the best outcomes a message can produce, and
// Referred counts too - someone confirming a colleague is the right person to
// contact is a positive reply to the message.
const MESSAGE_WIN_REPLIES = ['interested', 'yes', 'opportunity', 'client', 'referred'];

export interface MessageStageStats {
  stage: ReplyStage;
  sent: number;
  replied: number;
  confirmed: number; // of `replied`, how many are backed by a logged reply date
  replyRate: number | null; // positive replies / sent
  anyReplied: number; // any genuine reply (positive or not interested / gone cold)
  anyRate: number | null; // anyReplied / sent
}

export interface MessageStats {
  abbreviation: string;
  sent: number; // sends before any reply, across all stages
  replied: number;
  confirmed: number;
  replyRate: number | null; // positive replies / sent, blended across every stage the template was used at
  anyReplied: number;
  anyRate: number | null; // any reply / sent, blended
  byStage: MessageStageStats[]; // same numbers split by the stage each send happened at
}

function stageOrder(stage: ReplyStage): number {
  return stage === 'new' ? 0 : parseInt(stage.slice('followup'.length), 10);
}

export function getMessageStats(
  contacts: Contact[],
  messages: Message[],
  activity: ActivityEvent[] = []
): MessageStats[] {
  const stats = new Map<string, Map<ReplyStage, { sent: number; replied: number; confirmed: number; anyReplied: number }>>();

  // A contact who got the same template at two stages is one winning contact,
  // not two, in the blended total (the per-stage split still counts each stage)
  const winners = new Map<string, Set<number>>();
  const confirmedWinners = new Map<string, Set<number>>();
  const anyRepliers = new Map<string, Set<number>>();

  attributeSends(contacts, activity).sends.forEach(s => {
    const key = normAbbr(s.template);
    if (!stats.has(key)) stats.set(key, new Map());
    const stages = stats.get(key)!;
    if (!stages.has(s.stage)) stages.set(s.stage, { sent: 0, replied: 0, confirmed: 0, anyReplied: 0 });
    const g = stages.get(s.stage)!;
    g.sent++;
    if (s.credited && REPLY_BREAKDOWN_ANY.includes(s.contact.reply.toLowerCase())) {
      g.anyReplied++;
      if (!anyRepliers.has(key)) anyRepliers.set(key, new Set());
      anyRepliers.get(key)!.add(s.contact.rowIndex);
    }
    if (s.credited && MESSAGE_WIN_REPLIES.includes(s.contact.reply.toLowerCase())) {
      g.replied++;
      if (!s.approx) g.confirmed++;
      if (!winners.has(key)) winners.set(key, new Set());
      winners.get(key)!.add(s.contact.rowIndex);
      if (!s.approx) {
        if (!confirmedWinners.has(key)) confirmedWinners.set(key, new Set());
        confirmedWinners.get(key)!.add(s.contact.rowIndex);
      }
    }
  });

  const rate = (g: { sent: number; replied: number }) =>
    g.sent >= 2 ? Math.round((g.replied / g.sent) * 100) : null;
  const anyRate = (g: { sent: number; anyReplied: number }) =>
    g.sent >= 2 ? Math.round((g.anyReplied / g.sent) * 100) : null;

  return messages.map(m => {
    const stages = stats.get(normAbbr(m.abbreviation));
    const byStage: MessageStageStats[] = Array.from(stages ?? [])
      .map(([stage, g]) => ({ stage, sent: g.sent, replied: g.replied, confirmed: g.confirmed, replyRate: rate(g), anyReplied: g.anyReplied, anyRate: anyRate(g) }))
      .sort((a, b) => stageOrder(a.stage) - stageOrder(b.stage));
    const key = normAbbr(m.abbreviation);
    const total = {
      sent: byStage.reduce((n, g) => n + g.sent, 0),
      replied: winners.get(key)?.size ?? 0,
      confirmed: confirmedWinners.get(key)?.size ?? 0,
      anyReplied: anyRepliers.get(key)?.size ?? 0,
    };
    return {
      abbreviation: m.abbreviation,
      sent: total.sent,
      replied: total.replied,
      confirmed: total.confirmed,
      replyRate: rate(total),
      anyReplied: total.anyReplied,
      anyRate: anyRate(total),
      byStage,
    };
  });
}

// Positive replies count Interested/Yes/Referred/Opportunity - deliberately
// broader than the app-wide POSITIVE_REPLIES constant (Interested/Yes only,
// used for follow-up-cadence/Tier-2 gating). This is a reporting split only,
// scoped to this breakdown, not a change to how those contacts are treated
// elsewhere in the app.
const REPLY_BREAKDOWN_POSITIVE = ['interested', 'yes', 'referred', 'opportunity', 'client'];
// "Did they reply at all" - excludes Blocked and the disqualification-only
// values (Dead lead/Wrong location/Wrong role/Wrong business), since those
// are the sender's own call, not something the contact said.
const REPLY_BREAKDOWN_ANY = [...REPLY_BREAKDOWN_POSITIVE, 'not interested', 'gone cold'];

// Broader than ExperimentStage (which stays capped at new/followup1/followup2
// - A/B tests are deliberately scoped to those three), since reply-rate
// reporting should cover every follow-up column that exists.
export type ReplyStage = 'new' | `followup${number}`;

export interface ReplyBreakdownRow {
  stage: ReplyStage;
  template: string;
  sent: number;
  replied: number; // any-reply count
  positive: number; // positive-reply count
  replyRate: number | null; // replied / sent, null under min sample
  positiveRate: number | null; // positive / sent, null under min sample
}

// Per-template, per-stage reply/positive-reply rates, split by stage
// (new/followup1/followup2/...) instead of merged into one "Follow Up"
// bucket, since a template can be used at any follow-up stage.
export function getReplyBreakdown(contacts: Contact[], activity: ActivityEvent[] = []): ReplyBreakdownRow[] {
  const groups = new Map<string, { stage: ReplyStage; template: string; sent: number; replied: number; positive: number }>();

  attributeSends(contacts, activity).sends.forEach(s => {
    const key = `${s.stage}|${normAbbr(s.template)}`;
    if (!groups.has(key)) groups.set(key, { stage: s.stage, template: s.template, sent: 0, replied: 0, positive: 0 });
    const g = groups.get(key)!;
    g.sent++;
    if (!s.credited) return;
    const r = s.contact.reply.toLowerCase();
    if (REPLY_BREAKDOWN_ANY.includes(r)) g.replied++;
    if (REPLY_BREAKDOWN_POSITIVE.includes(r)) g.positive++;
  });

  return Array.from(groups.values())
    .map(g => ({
      ...g,
      replyRate: g.sent >= 2 ? Math.round((g.replied / g.sent) * 100) : null,
      positiveRate: g.sent >= 2 ? Math.round((g.positive / g.sent) * 100) : null,
    }))
    .sort((a, b) => (b.replyRate ?? -1) - (a.replyRate ?? -1));
}

export function todayDMY(): string {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()}`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

// ── Stats ──────────────────────────────────────────────────────────────────

export interface WeekBucket {
  weekStart: Date;
  label: string;
  newOutreach: number;
  followUps: number;
  total: number;
}

export interface StageRate {
  sent: number; // raw total ever sent at this stage - matches what you'd count by eye in the sheet
  replied: number; // positive replies
  rate: number | null; // positive replies / sent
  anyReplied: number;
  anyRate: number | null; // any reply / sent
}

export interface Stats {
  todayCount: number;
  todayNew: number;
  todayFollowUps: number;
  streak: number;
  thisWeek: WeekBucket;
  lastWeek: WeekBucket;
  sixWeeks: WeekBucket[];
  replyRates: {
    initialMessage: StageRate;
    followUps: StageRate[]; // index 0 = 1st follow-up ... index FOLLOW_UP_MAX-1 = last
  };
}

function getWeekStart(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return d;
}

function weekLabel(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function contactStage(c: Contact): 'new' | 'followup' {
  return followUpMessages(c).length > 0 ? 'followup' : 'new';
}

function emptyBucket(weekStart: Date): WeekBucket {
  return { weekStart, label: weekLabel(weekStart), newOutreach: 0, followUps: 0, total: 0 };
}

// Log entries that aren't a message going out, so don't count towards activity
const NON_TOUCH_ACTIONS = ['reply', 'snooze', 'scheduled', 'keepwarm'];

export function getStats(contacts: Contact[], activity: ActivityEvent[] = [], dailyNewGoal = 25): Stats {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Build 6 week buckets (most recent first)
  const buckets: WeekBucket[] = [];
  for (let i = 0; i < 6; i++) {
    const ws = getWeekStart(new Date(today));
    ws.setDate(ws.getDate() - i * 7);
    buckets.unshift(emptyBucket(ws));
  }

  // Merge activity log with lastContacted-derived events.
  // Log wins on same contact+day, so re-touches don't erase history and
  // events aren't double-counted during the transition period.
  const logged = new Set<string>();
  const events: { date: Date; stage: 'new' | 'followup' }[] = [];

  const logDates = activity
    .filter(a => !NON_TOUCH_ACTIONS.includes(a.action))
    .map(a => parseDate(a.date))
    .filter((d): d is Date => !!d);
  const firstLogTime = logDates.length ? Math.min(...logDates.map(d => d.getTime())) : null;

  activity.forEach(a => {
    if (NON_TOUCH_ACTIONS.includes(a.action)) return;
    const d = parseDate(a.date);
    if (!d) return;
    const key = `${a.rowIndex}|${dayKey(d)}`;
    if (logged.has(key)) return;
    logged.add(key);
    events.push({ date: d, stage: a.action === 'new' ? 'new' : 'followup' });
  });

  contacts.forEach(c => {
    const d = parseDate(c.lastContacted);
    if (!d) return;
    if (logged.has(`${c.rowIndex}|${dayKey(d)}`)) return;
    events.push({ date: d, stage: contactStage(c) });
  });

  const dayNew: Record<string, number> = {};
  const dayFollowUp: Record<string, number> = {};

  events.forEach(({ date, stage }) => {
    const k = dayKey(date);
    if (stage === 'new') dayNew[k] = (dayNew[k] || 0) + 1;
    else dayFollowUp[k] = (dayFollowUp[k] || 0) + 1;

    const ws = getWeekStart(date);
    const bucket = buckets.find(b => b.weekStart.getTime() === ws.getTime());
    if (!bucket) return;

    bucket.total++;
    if (stage === 'new') bucket.newOutreach++;
    else bucket.followUps++;
  });

  const todayNew = dayNew[dayKey(today)] || 0;
  const todayFollowUps = dayFollowUp[dayKey(today)] || 0;

  // Streak: goal-based once the activity log exists; any-activity for
  // days before it (history from lastContacted can't measure daily volume)
  const qualifies = (d: Date): boolean => {
    const k = dayKey(d);
    if (firstLogTime !== null && d.getTime() >= firstLogTime) {
      return (dayNew[k] || 0) >= dailyNewGoal;
    }
    return (dayNew[k] || 0) + (dayFollowUp[k] || 0) >= 1;
  };

  let streak = 0;
  const cursor = new Date(today);
  if (!qualifies(cursor)) cursor.setDate(cursor.getDate() - 1); // today still in progress
  while (qualifies(cursor)) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  const thisWeek = buckets[5];
  const lastWeek = buckets[4];

  // Reply rates by stage - each stage is checked independently, not as an
  // if/else-if chain on "latest stage reached". A contact who's progressed
  // to FU2 still had an initial message and an FU1 sent; excluding them from
  // those counts (the previous bug here) undercounted every stage except
  // whichever one each contact happened to be sitting at right now.
  type StageAccum = { sent: number; replied: number; anyReplied: number };
  const bump = (s: StageAccum, isPositive: boolean, isAny: boolean) => {
    s.sent++;
    if (isPositive) s.replied++;
    if (isAny) s.anyReplied++;
  };
  const initialStage: StageAccum = { sent: 0, replied: 0, anyReplied: 0 };
  const followUpStages: StageAccum[] = FOLLOW_UP_FIELD_KEYS.map(() => ({ sent: 0, replied: 0, anyReplied: 0 }));
  attributeSends(contacts, activity).sends.forEach(s => {
    const isPositive = s.credited && MESSAGE_WIN_REPLIES.includes(s.contact.reply.toLowerCase());
    const isAny = s.credited && REPLY_BREAKDOWN_ANY.includes(s.contact.reply.toLowerCase());
    bump(s.stage === 'new' ? initialStage : followUpStages[stageOrder(s.stage) - 1], isPositive, isAny);
  });

  const toRate = (s: StageAccum): StageRate => ({
    sent: s.sent,
    replied: s.replied,
    rate: s.sent >= 2 ? Math.round((s.replied / s.sent) * 100) : null,
    anyReplied: s.anyReplied,
    anyRate: s.sent >= 2 ? Math.round((s.anyReplied / s.sent) * 100) : null,
  });

  return {
    todayCount: todayNew + todayFollowUps,
    todayNew,
    todayFollowUps,
    streak,
    thisWeek,
    lastWeek,
    sixWeeks: buckets,
    replyRates: {
      initialMessage: toRate(initialStage),
      followUps: followUpStages.map(toRate),
    },
  };
}
