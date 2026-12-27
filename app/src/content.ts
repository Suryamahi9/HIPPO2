// Agency content used by the 3D world, the marketing tools and the assistant.
// All figures are illustrative planning values for the demo and are labelled as such in the UI.
import type { FinishDef, JourneyAnswer, JourneyPlan, PartId } from './types';

export const FINISHES: FinishDef[] = [
  {
    id: 'titanium',
    label: 'Brushed titanium',
    color: 0xc9ccd1,
    metalness: 1,
    roughness: 0.36,
    anisotropy: 0.6,
    emissive: 0x000000,
    emissiveIntensity: 0,
    clearcoat: 0.12,
    description: 'Aerospace-grade shell. The default heavyweight.',
  },
  {
    id: 'blackoxide',
    label: 'Black oxide',
    color: 0x2a2c30,
    metalness: 0.95,
    roughness: 0.42,
    anisotropy: 0.45,
    emissive: 0x000000,
    emissiveIntensity: 0,
    clearcoat: 0.25,
    description: 'Heat-treated, low-glare. For the night shift.',
  },
  {
    id: 'ivory',
    label: 'Ivory ceramic',
    color: 0xf1eadf,
    metalness: 0.05,
    roughness: 0.32,
    anisotropy: 0.0,
    emissive: 0x000000,
    emissiveIntensity: 0,
    clearcoat: 0.8,
    description: 'Glazed ceramic over steel. Museum condition.',
  },
  {
    id: 'copper',
    label: 'Burnt copper',
    color: 0xb8602f,
    metalness: 1,
    roughness: 0.3,
    anisotropy: 0.5,
    emissive: 0x2a0b00,
    emissiveIntensity: 0.35,
    clearcoat: 0.2,
    description: 'Runs hot. Reserved for heavy lifters.',
  },
];

export interface PartDef {
  id: PartId;
  name: string;
  role: string; // mechanical description
  service: string; // agency capability it stands for
  detail: string;
}

export const PARTS: PartDef[] = [
  {
    id: 'plates',
    name: 'Outer shell',
    role: 'The outer rim defines the silhouette.',
    service: 'Brand & Positioning',
    detail: 'A brand needs thick skin: a position that holds under competitive pressure and an identity system every channel can carry without bending.',
  },
  {
    id: 'legs',
    name: 'Momentum',
    role: 'The segments rotate together.',
    service: 'Performance Media',
    detail: 'Paid search, paid social and programmatic doing the heavy lifting, tuned weekly against contribution margin rather than vanity metrics.',
  },
  {
    id: 'jaw',
    name: 'Finish',
    role: 'The polished surface catches the light as it spins.',
    service: 'Content & Creative',
    detail: 'Ideas with bite. Platform-native creative, produced in volumes that performance media actually needs, tested and iterated.',
  },
  {
    id: 'eye',
    name: 'Light paths',
    role: 'Reflections reveal the depth of each turn.',
    service: 'Data & Analytics',
    detail: 'Always watching the numbers: clean tracking, attribution you can defend in a board meeting, dashboards the whole team reads.',
  },
  {
    id: 'ear',
    name: 'Segments',
    role: 'Eight segments form a single wheel.',
    service: 'Social & Influencer',
    detail: 'Listening at scale. Community management, creator partnerships and social campaigns built on what your audience already talks about.',
  },
  {
    id: 'core',
    name: 'Rotor',
    role: 'The rotor drives the wheel.',
    service: 'Marketing Technology & CRO',
    detail: 'The power source: landing pages, lifecycle automation, experimentation programmes and a martech stack that compounds results.',
  },
  {
    id: 'frame',
    name: 'Spine',
    role: 'The segments turn around a shared axis.',
    service: 'Strategy & Planning',
    detail: 'Everything bolts onto a plan: quarterly roadmaps, clear ownership and senior people who stay on your account.',
  },
  {
    id: 'tail',
    name: 'Counterweight',
    role: 'The opposite segment balances the wheel.',
    service: 'Reporting',
    detail: 'Keeps the machine balanced: monthly reporting in plain language, with the numbers that matter to a CFO.',
  },
];

export const SERVICES = [
  {
    id: 'brand',
    part: 'plates' as PartId,
    name: 'Brand & Positioning',
    tag: 'Thick-skinned strategy',
    text: 'Positioning, messaging, identity systems and brand architecture that give performance teams something worth scaling.',
    deliverables: ['Positioning & narrative', 'Visual identity', 'Brand guidelines', 'Launch campaigns'],
  },
  {
    id: 'performance',
    part: 'legs' as PartId,
    name: 'Performance Media',
    tag: 'The heavy lift',
    text: 'Paid search, paid social, shopping and programmatic managed against profit, with full-funnel measurement and weekly optimisation.',
    deliverables: ['Google & Microsoft Ads', 'Meta, TikTok, LinkedIn', 'Programmatic & DOOH', 'Feed management'],
  },
  {
    id: 'content',
    part: 'jaw' as PartId,
    name: 'Content & Creative',
    tag: 'Ideas with bite',
    text: 'Platform-native creative in production volumes: concepting, studio production, iteration sprints and a learning library per channel.',
    deliverables: ['Creative strategy', 'Studio & location production', 'Motion & design', 'Creative testing sprints'],
  },
  {
    id: 'data',
    part: 'eye' as PartId,
    name: 'Data & Analytics',
    tag: 'Always watching',
    text: 'Server-side tracking, attribution modelling, marketing dashboards and forecastable reporting your finance team will trust.',
    deliverables: ['GA4 & server-side tagging', 'Attribution & MMM-ready data', 'Dashboarding', 'Forecast models'],
  },
  {
    id: 'social',
    part: 'ear' as PartId,
    name: 'Social & Influencer',
    tag: 'Listening at scale',
    text: 'Organic social, community management and creator programmes built on social listening rather than guesswork.',
    deliverables: ['Social strategy & always-on', 'Creator & influencer programmes', 'Community management', 'Social listening'],
  },
  {
    id: 'cro',
    part: 'core' as PartId,
    name: 'Marketing Tech & CRO',
    tag: 'The power source',
    text: 'Landing pages, lifecycle automation and a structured experimentation programme that raises conversion before you spend another euro.',
    deliverables: ['Landing page systems', 'Email & lifecycle', 'A/B testing programmes', 'Martech integration'],
  },
];

export interface CaseStudy {
  id: string;
  client: string;
  sector: string;
  title: string;
  services: string[];
  challenge: string;
  approach: string;
  results: { label: string; value: string }[];
  hue: number; // poster accent
}

export const CASES: CaseStudy[] = [
  {
    id: 'northwind',
    client: 'Northwind Athletics',
    sector: 'Sportswear · DTC',
    title: 'Relaunching a running brand across 5 markets',
    services: ['Performance Media', 'Content & Creative', 'Marketing Tech & CRO'],
    challenge: 'Rising paid social costs and a checkout that leaked on mobile held back a multi-market relaunch.',
    approach: 'Rebuilt the funnel from the landing page up: 40 creative variants per month, server-side tracking and a checkout experiment programme, then scaled spend on the winners.',
    results: [
      { label: 'Return on ad spend', value: '4.6x' },
      { label: 'Cost per purchase', value: '−38%' },
      { label: 'Launch window', value: '9 weeks' },
    ],
    hue: 18,
  },
  {
    id: 'kiln',
    client: 'Kiln & Co.',
    sector: 'Homeware · Brand',
    title: 'A ceramics studio goes from market stall to national retail',
    services: ['Brand & Positioning', 'Social & Influencer', 'Content & Creative'],
    challenge: 'A beloved local maker with no distinct brand system and no route into wholesale.',
    approach: 'Positioned the studio around its glazing craft, built an identity with real shelf presence and a creator-led launch that reached buyers before the trade show.',
    results: [
      { label: 'Retail stockists', value: '34' },
      { label: 'Direct revenue', value: '+212%' },
      { label: 'Engagement rate', value: '7.1%' },
    ],
    hue: 36,
  },
  {
    id: 'kestrel',
    client: 'Kestrel Energy',
    sector: 'Energy · B2C',
    title: 'Performance search across 6 markets, one playbook',
    services: ['Performance Media', 'Data & Analytics'],
    challenge: 'Six agencies in six countries, six reporting formats, no comparable numbers.',
    approach: 'Consolidated search into one account structure, one measurement framework and one weekly optimisation rhythm, with local creative refreshed monthly.',
    results: [
      { label: 'Cost per acquisition', value: '−31%' },
      { label: 'Qualified leads', value: '+64%' },
      { label: 'Markets', value: '6' },
    ],
    hue: 205,
  },
  {
    id: 'marlow',
    client: 'Marlow',
    sector: 'Fintech · B2B',
    title: 'Demand generation for a payments platform',
    services: ['Performance Media', 'Content & Creative', 'Marketing Tech & CRO'],
    challenge: 'Long sales cycles and a pipeline that depended entirely on outbound.',
    approach: 'Built an inbound engine: LinkedIn and search tuned to high-intent segments, gated tools instead of whitepapers, and lifecycle nurture routed straight to sales.',
    results: [
      { label: 'Pipeline sourced', value: '€4.1M' },
      { label: 'Sales-qualified leads', value: '+118%' },
      { label: 'Sales cycle', value: '−22 days' },
    ],
    hue: 12,
  },
  {
    id: 'tandem',
    client: 'Tandem Health',
    sector: 'Healthcare · B2C',
    title: 'Turning traffic into appointments',
    services: ['Marketing Tech & CRO', 'Data & Analytics'],
    challenge: 'Strong organic traffic, a booking flow that lost two thirds of users.',
    approach: 'Rebuilt the booking journey, ran 14 controlled experiments in two quarters and gave the team a dashboard that showed drop-off by step.',
    results: [
      { label: 'Booking conversion', value: '+71%' },
      { label: 'Experiments shipped', value: '14' },
      { label: 'Time to book', value: '−48%' },
    ],
    hue: 150,
  },
  {
    id: 'oldharbour',
    client: 'Old Harbour Hotels',
    sector: 'Hospitality · Social',
    title: 'A creator-led season for a coastal hotel group',
    services: ['Social & Influencer', 'Content & Creative', 'Performance Media'],
    challenge: 'Seasonal demand concentrated in eight weeks with an audience that ignored paid ads.',
    approach: 'Twelve creators over one summer, each with a brief built around a real stay, with the best-performing content licensed into paid social within 48 hours.',
    results: [
      { label: 'Bookings in season', value: '+44%' },
      { label: 'Reach', value: '6.2M' },
      { label: 'Cost per booking', value: '−27%' },
    ],
    hue: 190,
  },
];

export const QUOTE_SERVICES = [
  { id: 'performance', label: 'Performance Media', monthly: 3200, setup: 1500 },
  { id: 'content', label: 'Content & Creative', monthly: 2800, setup: 900 },
  { id: 'brand', label: 'Brand & Positioning', monthly: 2400, setup: 0 },
  { id: 'data', label: 'Data & Analytics', monthly: 1800, setup: 2400 },
  { id: 'social', label: 'Social & Influencer', monthly: 2200, setup: 600 },
  { id: 'cro', label: 'Marketing Tech & CRO', monthly: 2000, setup: 1800 },
];

export const QUOTE_ADDONS = [
  { id: 'landing', label: 'Landing page system', monthly: 0, setup: 3500 },
  { id: 'studio', label: 'Creative studio days (per quarter)', monthly: 600, setup: 0 },
  { id: 'workshops', label: 'Quarterly strategy workshops', monthly: 450, setup: 0 },
];

export const TIERS = [
  { id: 'essential', label: 'Essential', multiplier: 1 },
  { id: 'advanced', label: 'Advanced', multiplier: 1.6 },
  { id: 'heavyweight', label: 'Heavyweight', multiplier: 2.4 },
];

// ---------- personalised journey ----------
export function buildPlan(a: JourneyAnswer): JourneyPlan {
  const stageLabels: Record<JourneyAnswer['stage'], string> = { startup: 'starting out', scaleup: 'scaling', enterprise: 'an established team' };
  const stageLabel = stageLabels[a.stage];
  const byGoal: Record<JourneyAnswer['goal'], { title: string; summary: string; services: string[]; focus: string[][] }> = {
    leads: {
      title: 'The Lead Machine',
      summary: `Built for ${stageLabel} businesses that need a predictable pipeline: high-intent paid media, a conversion path that holds, and measurement sales can trust.`,
      services: ['Performance Media', 'Marketing Tech & CRO', 'Data & Analytics', 'Content & Creative'],
      focus: [
        ['Measurement audit', 'Landing page rebuild', 'Search & LinkedIn launch'],
        ['Creative testing sprints', 'Lifecycle nurture', 'Weekly optimisation'],
        ['Scale winning channels', 'Attribution review', 'Quarterly roadmap'],
      ],
    },
    ecommerce: {
      title: 'The Revenue Engine',
      summary: `For ${stageLabel} e-commerce: full-funnel media, creative volume and a checkout that converts, managed against contribution margin.`,
      services: ['Performance Media', 'Content & Creative', 'Marketing Tech & CRO', 'Data & Analytics'],
      focus: [
        ['Tracking & feed audit', 'Checkout experiments', 'Paid social & shopping launch'],
        ['Creative volume: 40+ variants / month', 'Email & lifecycle flows', 'Incrementality checks'],
        ['Expand to new markets', 'Programmatic & DOOH', 'Margin-based bidding'],
      ],
    },
    awareness: {
      title: 'The Brand Heavyweight',
      summary: `For ${stageLabel} brands that need to be known before they can be bought: sharp positioning, distinctive creative and earned reach.`,
      services: ['Brand & Positioning', 'Content & Creative', 'Social & Influencer', 'Performance Media'],
      focus: [
        ['Positioning workshops', 'Identity & messaging', 'Channel plan'],
        ['Launch campaign', 'Creator programme', 'Always-on social'],
        ['Sustaining media', 'Brand tracking', 'Seasonal campaigns'],
      ],
    },
    growth: {
      title: 'The Full Herd',
      summary: `For ${stageLabel} teams that want one machine across brand and performance: strategy, creative, media and measurement under a single plan.`,
      services: ['Strategy & Planning', 'Brand & Positioning', 'Performance Media', 'Content & Creative', 'Data & Analytics'],
      focus: [
        ['Full-funnel audit', 'Quarterly roadmap', 'Account structure'],
        ['All channels live', 'Creative sprints', 'Experiment programme'],
        ['Scale what works', 'Team enablement', 'Quarterly reviews'],
      ],
    },
  };
  const g = byGoal[a.goal];
  const investment =
    a.budget < 4000
      ? '€3,500 – €6,000 / month'
      : a.budget < 12000
        ? '€6,000 – €12,000 / month'
        : a.budget < 30000
          ? '€12,000 – €25,000 / month'
          : '€25,000+ / month';
  return {
    title: g.title,
    summary: g.summary,
    phases: [
      { name: 'Phase 1 · Foundation', weeks: 'Weeks 1–4', focus: g.focus[0] },
      { name: 'Phase 2 · Build', weeks: 'Weeks 5–12', focus: g.focus[1] },
      { name: 'Phase 3 · Scale', weeks: 'Week 13 onward', focus: g.focus[2] },
    ],
    services: g.services,
    investment,
  };
}
