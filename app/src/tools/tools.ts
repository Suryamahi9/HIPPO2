// ROI calculator, quotation builder and lead helpers (pure functions, no DOM).
import { QUOTE_ADDONS, QUOTE_SERVICES, TIERS } from '../content';
import type { Lead, ProposalData, QuoteLine, QuoteResult, RoiInputs, RoiResult } from '../types';

export const DEFAULT_ROI: RoiInputs = { spend: 10000, cpm: 8, ctr: 0.012, cvr: 0.02, aov: 120 };

export function computeRoi(i: RoiInputs): RoiResult {
  const impressions = i.cpm > 0 ? (i.spend / i.cpm) * 1000 : 0;
  const clicks = impressions * i.ctr;
  const conversions = clicks * i.cvr;
  const revenue = conversions * i.aov;
  return {
    impressions,
    clicks,
    conversions,
    revenue,
    roas: i.spend > 0 ? revenue / i.spend : 0,
    cpa: conversions > 0 ? i.spend / conversions : 0,
    cpc: clicks > 0 ? i.spend / clicks : 0,
  };
}

export const ROI_SCENARIOS = [
  { id: 'conservative', label: 'Conservative', multiplier: 0.7 },
  { id: 'expected', label: 'Expected', multiplier: 1 },
  { id: 'ambitious', label: 'Ambitious', multiplier: 1.35 },
];

export function defaultQuoteLines(): QuoteLine[] {
  return [
    ...QUOTE_SERVICES.map((s, i) => ({ ...s, selected: i < 2, kind: 'service' as const })),
    ...QUOTE_ADDONS.map((a) => ({ ...a, selected: false, kind: 'addon' as const })),
  ];
}

export function computeQuote(lines: QuoteLine[], tierId: string, termMonths: number): QuoteResult {
  const tier = TIERS.find((t) => t.id === tierId) ?? TIERS[0];
  const termDiscount = termMonths >= 12 ? 0.1 : termMonths >= 6 ? 0.05 : 0;
  const monthlyBase = lines.filter((l) => l.selected).reduce((s, l) => s + l.monthly, 0);
  const setup = lines.filter((l) => l.selected).reduce((s, l) => s + l.setup, 0);
  const monthly = monthlyBase * tier.multiplier * (1 - termDiscount);
  const totalYear = monthly * 12 + setup;
  const ref = 'HP-' + lines.filter((l) => l.selected).map((l) => l.id[0]).join('').toUpperCase() + '-' + tier.id[0].toUpperCase() + termMonths;
  return { monthly, setup, termMonths, termDiscount, tierMultiplier: tier.multiplier, totalYear, reference: ref };
}

export function makeLead(type: Lead['type'], data: { name: string; email: string; company?: string; summary: string }): Lead {
  return { type, name: data.name, email: data.email, company: data.company ?? '', summary: data.summary, createdAt: new Date().toISOString() };
}

export const CONTACT_EMAIL = 'hello@hippo.agency'; // demo address — replace with the agency mailbox

export function mailto(subject: string, body: string) {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function proposalText(p: ProposalData): string {
  const lines = [
    `PROJECT PROPOSAL · ${p.reference}`,
    `Prepared for ${p.client}${p.company ? ' at ' + p.company : ''} · ${p.date}`,
    '',
    'EXECUTIVE SUMMARY',
    `${p.client}, this proposal sets out how HIPPO would deploy ${p.services.length ? p.services.join(', ').toLowerCase() : 'a tailored marketing programme'} against your goal of ${p.goal.toLowerCase()}. It is generated from the selections you made in the quotation builder and reviewed by a strategist before it is issued.`,
    '',
    'OBJECTIVES',
    `Primary goal: ${p.goal}. Working budget: ${p.budget}.`,
    '',
    'SCOPE OF WORK',
    ...p.services.map((s) => `- ${s}`),
    '',
    'ROADMAP',
    `Phase 1 · Foundation (weeks 1–4): audit, measurement setup, account structure and creative platform.`,
    `Phase 2 · Build (weeks 5–12): launch across agreed channels, weekly optimisation, first experiment results.`,
    `Phase 3 · Scale (week 13 onward): scale what works, expand channels, quarterly planning.`,
    `Proposed engagement: ${p.timeline}.`,
    '',
    'INVESTMENT',
    `Monthly retainer: €${p.monthly.toLocaleString('en-IE')}`,
    `One-off setup: €${p.setup.toLocaleString('en-IE')}`,
    '',
    'NEXT STEPS',
    '1. Review this proposal and share it with your stakeholders.',
    '2. Book a 45-minute working session with a HIPPO strategist.',
    '3. We issue a final scope and a kickoff date within five working days.',
    '',
    p.notes ? `NOTES\n${p.notes}\n` : '',
    'HIPPO — Independent Creative & Performance Marketing Agency',
  ];
  return lines.join('\n');
}
