// Marketing tools UI: ROI calculator, personalised journey, quotation builder, proposal generator
// (printable document), audit request and contact forms with local lead capture + email hand-off.
import { QUOTE_ADDONS, QUOTE_SERVICES, buildPlan } from '../content';
import { CONTACT_EMAIL, computeQuote, computeRoi, defaultQuoteLines, mailto, makeLead, proposalText } from '../tools/tools';
import { DEFAULT_ROI, ROI_SCENARIOS } from '../tools/tools';
import type { JourneyAnswer, ProposalData, QuoteLine, QuoteResult, RoiInputs, RoiResult } from '../types';
import { compactNumber, formatEUR, formatNumber } from '../core/math';
import { getState } from '../state/store';
import { $, $$, download, el, fieldError, setRangeFill, toast, validate } from './dom';

export interface ToolHooks {
  onRoi: (ratios: number[]) => void;
  onQuote: (count: number, tier: string, label: string) => void;
  onPlan: (lit: number) => void;
  scrollTo: (sel: string) => void;
}

const GOAL_LABEL: Record<JourneyAnswer['goal'], string> = { leads: 'Generate qualified leads', ecommerce: 'Grow e-commerce revenue', awareness: 'Build brand awareness', growth: 'Full-funnel growth' };

export class ToolsUI {
  quoteLines: QuoteLine[] = defaultQuoteLines();
  quoteTier: 'essential' | 'advanced' | 'heavyweight' = 'advanced';
  term = 12;
  private plan: JourneyAnswer = { goal: 'ecommerce', stage: 'startup', budget: 10000 };
  private auditSent = false;
  private contactSent = false;
  private lastProposalText = '';
  private lastProposalRef = '';
  /** Re-emit hooks (used once the 3D props exist, since the UI is constructed before the scene). */
  private refreshers: (() => void)[] = [];

  constructor(private hooks: ToolHooks) {
    this.initRoi();
    this.initJourney();
    this.initQuote();
    this.initProposal();
    this.initAudit();
    this.initContact();
    $('#export-leads')!.addEventListener('click', () => {
      const leads = getState().leads;
      if (!leads.length) return toast('No saved requests yet.', true);
      download('hippo-requests.json', JSON.stringify(leads, null, 2), 'application/json');
    });
    $$<HTMLInputElement | HTMLTextAreaElement>('input, textarea').forEach((i) => i.addEventListener('input', () => fieldError(i)));
  }

  refresh() {
    this.refreshers.forEach((fn) => fn());
    this.updateQuote();
  }

  // ---------- ROI ----------
  private roiInputs(): RoiInputs {
    return {
      spend: Number(($('#roi-spend') as HTMLInputElement).value),
      cpm: Number(($('#roi-cpm') as HTMLInputElement).value),
      ctr: Number(($('#roi-ctr') as HTMLInputElement).value) / 100,
      cvr: Number(($('#roi-cvr') as HTMLInputElement).value) / 100,
      aov: Number(($('#roi-aov') as HTMLInputElement).value),
    };
  }

  private initRoi() {
    const update = () => {
      $$<HTMLInputElement>('#roi input[type=range]').forEach((r) => setRangeFill(r));
      const i = this.roiInputs();
      $('#roi-spend-out')!.textContent = formatEUR(i.spend);
      $('#roi-cpm-out')!.textContent = formatEUR(i.cpm, 2);
      $('#roi-ctr-out')!.textContent = `${(i.ctr * 100).toFixed(1)}%`;
      $('#roi-cvr-out')!.textContent = `${(i.cvr * 100).toFixed(1)}%`;
      $('#roi-aov-out')!.textContent = formatEUR(i.aov);
      const r = computeRoi(i);
      $('#roi-revenue')!.textContent = formatEUR(r.revenue);
      $('#roi-roas')!.textContent = `${r.roas.toFixed(1)}x`;
      $('#roi-cpa')!.textContent = r.conversions > 0 ? formatEUR(r.cpa) : '—';
      const tbody = $('#roi-table tbody')!;
      tbody.replaceChildren(
        ...([
          ['Impressions', formatNumber(r.impressions)],
          ['Clicks', formatNumber(r.clicks)],
          ['Cost per click', formatEUR(r.cpc, 2)],
          ['Conversions', formatNumber(r.conversions)],
          ['Revenue', formatEUR(r.revenue)],
        ] as [string, string][]).map(([a, b]) => el('tr', {}, [el('td', {}, [a]), el('td', {}, [b])])),
      );
      const d = computeRoi(DEFAULT_ROI);
      this.hooks.onRoi([r.impressions / d.impressions, r.clicks / d.clicks, r.conversions / d.conversions, r.revenue / d.revenue, r.roas / d.roas]);
      $('#roi-scenarios')!.replaceChildren(
        ...ROI_SCENARIOS.map((s) => {
          const rr = computeRoi({ ...i, ctr: i.ctr * s.multiplier, cvr: i.cvr * s.multiplier });
          return el('div', { class: s.id === 'expected' ? 'scenario mid' : 'scenario' }, [
            el('strong', {}, [s.label]),
            el('span', {}, [`${rr.roas.toFixed(1)}x ROAS`]),
            el('small', {}, [`${formatEUR(rr.revenue)} revenue · ${compactNumber(rr.conversions)} conversions`]),
          ]);
        }),
      );
    };
    $$('#roi input[type=range]').forEach((r) => r.addEventListener('input', update));
    update();
    this.refreshers.push(update);
  }

  // ---------- journey ----------
  private initJourney() {
    const update = () => {
      const goal = (document.querySelector('input[name=goal]:checked') as HTMLInputElement).value as JourneyAnswer['goal'];
      const stage = (document.querySelector('input[name=stage]:checked') as HTMLInputElement).value as JourneyAnswer['stage'];
      const budget = Number(($('#journey-budget') as HTMLInputElement).value);
      this.plan = { goal, stage, budget };
      setRangeFill($('#journey-budget') as HTMLInputElement);
      $('#journey-budget-out')!.textContent = `${formatEUR(budget)} / month`;
      this.renderPlan(buildPlan(this.plan));
      this.hooks.onPlan(3);
    };
    $$('#journey input').forEach((i) => i.addEventListener('change', update));
    update();
    this.refreshers.push(update);
    $('#plan-to-quote')!.addEventListener('click', () => {
      const p = buildPlan(this.plan);
      const ids = new Set(p.services.map((name) => QUOTE_SERVICES.find((q) => q.label === name)?.id).filter(Boolean));
      this.quoteLines.forEach((l) => (l.selected = ids.has(l.id)));
      this.quoteTier = this.plan.budget < 6000 ? 'essential' : this.plan.budget < 20000 ? 'advanced' : 'heavyweight';
      ($('#quote-tier') as HTMLSelectElement).value = this.quoteTier;
      this.updateQuote();
      toast('Plan applied to the quote builder.');
      this.hooks.scrollTo('#quote');
    });
  }

  private renderPlan(p: ReturnType<typeof buildPlan>) {
    const host = $('#plan')!;
    host.replaceChildren(
      el('p', { class: 'plan-title' }, [p.title]),
      el('p', { class: 'plan-summary' }, [p.summary]),
      el('div', { class: 'plan-phases' }, p.phases.map((ph) => el('div', { class: 'plan-phase' }, [el('div', {}, [el('strong', {}, [ph.name]), el('em', {}, [ph.weeks])]), el('ul', {}, ph.focus.map((f) => el('li', {}, [f])))]))),
      el('div', { class: 'plan-meta' }, [el('span', {}, ['Services ']), el('b', {}, [p.services.join(', ')]), el('span', {}, ['Investment ']), el('b', {}, [p.investment])]),
    );
  }

  // ---------- quote ----------
  selectService(id: string, on = true) {
    const l = this.quoteLines.find((x) => x.id === id);
    if (l) l.selected = on;
    this.updateQuote();
  }

  private initQuote() {
    const host = $('#quote-lines')!;
    const render = () => {
      host.replaceChildren(
        ...this.quoteLines.map((l) => {
          const label = el('label', { class: l.selected ? 'quote-line on' : 'quote-line' });
          const input = el('input', { type: 'checkbox', 'aria-label': l.label });
          input.checked = l.selected;
          input.addEventListener('change', () => {
            l.selected = input.checked;
            this.updateQuote();
          });
          label.append(input, el('span', { class: 'quote-check', 'aria-hidden': 'true' }), el('span', {}, [l.label]), el('span', { class: 'quote-price' }, [[l.monthly ? `${formatEUR(l.monthly)}/mo` : '', l.setup ? ` + ${formatEUR(l.setup)} setup` : ''].filter(Boolean).join('') || 'Included']));
          return label;
        }),
      );
    };
    $('#quote-tier')!.addEventListener('change', () => {
      this.quoteTier = ($('#quote-tier') as HTMLSelectElement).value as typeof this.quoteTier;
      this.updateQuote();
    });
    $('#quote-term')!.addEventListener('change', () => {
      this.term = Number(($('#quote-term') as HTMLSelectElement).value);
      this.updateQuote();
    });
    $('#quote-mail')!.addEventListener('click', () => {
      const q = this.currentQuote();
      const lines = this.quoteLines.filter((l) => l.selected).map((l) => `- ${l.label}: ${formatEUR(l.monthly)}/mo${l.setup ? ` + ${formatEUR(l.setup)} setup` : ''}`);
      location.href = mailto(`Quotation ${q.reference}`, `Hello HIPPO,\n\nPlease treat this as my quotation request (${q.reference}):\n\n${lines.join('\n')}\n\nTier: ${this.quoteTier}\nTerm: ${this.term} months\nMonthly retainer: ${formatEUR(q.monthly)}\nOne-off setup: ${formatEUR(q.setup)}\nFirst 12 months: ${formatEUR(q.totalYear)}\n\nName:\nCompany:\nEmail:\n`);
    });
    $('#quote-to-proposal')!.addEventListener('click', () => {
      this.prefillProposal();
      this.hooks.scrollTo('#proposal');
    });
    render();
    this.updateQuote();
  }

  currentQuote(): QuoteResult {
    return computeQuote(this.quoteLines, this.quoteTier, this.term);
  }

  private updateQuote() {
    const q = this.currentQuote();
    $('#quote-monthly')!.textContent = formatEUR(q.monthly);
    $('#quote-setup')!.textContent = formatEUR(q.setup);
    $('#quote-year')!.textContent = formatEUR(q.totalYear);
    $('#quote-ref')!.textContent = `Reference ${q.reference} · ${this.term}-month term (−${Math.round(q.termDiscount * 100)}%) · tier ×${q.tierMultiplier}`;
    $$('#quote-lines .quote-line').forEach((row, i) => row.classList.toggle('on', this.quoteLines[i].selected));
    const count = this.quoteLines.filter((l) => l.selected).length;
    this.hooks.onQuote(count, this.quoteTier, formatEUR(q.monthly));
    this.prefillProposal();
  }

  // ---------- proposal ----------
  private prefillProposal() {
    const sel = this.quoteLines.filter((l) => l.selected).map((l) => l.label);
    ($('#prop-services') as HTMLTextAreaElement).value = sel.length ? sel.join('\n') : 'No disciplines selected yet — add some in the quote builder.';
  }

  private initProposal() {
    $('#proposal-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.target as HTMLFormElement;
      if (!validate(form)) return;
      const q = this.currentQuote();
      const data: ProposalData = {
        client: ($('#prop-name') as HTMLInputElement).value.trim(),
        company: ($('#prop-company') as HTMLInputElement).value.trim(),
        email: ($('#prop-email') as HTMLInputElement).value.trim(),
        goal: ($('#prop-goal') as HTMLSelectElement).value,
        budget: `${formatEUR(q.monthly)} / month`,
        services: this.quoteLines.filter((l) => l.selected).map((l) => l.label),
        monthly: q.monthly,
        setup: q.setup,
        timeline: `${this.term}-month engagement`,
        notes: ($('#prop-notes') as HTMLTextAreaElement).value.trim(),
        reference: q.reference,
        date: new Date().toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: 'numeric' }),
      };
      this.renderProposal(data);
      getState().addLead(makeLead('proposal', { name: data.client, email: data.email, company: data.company, summary: `Proposal ${data.reference}: ${data.services.join(', ') || 'no services'} · ${data.budget}` }));
    });
    $('#doc-close')!.addEventListener('click', () => this.closeDoc());
    $('#doc-print')!.addEventListener('click', () => window.print());
    $('#doc-download')!.addEventListener('click', () => download(`HIPPO-proposal-${this.lastProposalRef}.txt`, this.lastProposalText));
    $('#doc-mail')!.addEventListener('click', () => (location.href = mailto(`Project proposal ${this.lastProposalRef}`, this.lastProposalText)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $('#doc-overlay')!.classList.contains('open')) this.closeDoc();
    });
  }

  private renderProposal(d: ProposalData) {
    this.lastProposalRef = d.reference;
    this.lastProposalText = proposalText(d);
    const page = el('article', { class: 'doc-page' }, [
      el('h1', {}, ['Project proposal']),
      el('p', { class: 'doc-meta' }, [`${d.reference} · Prepared for ${d.client}${d.company ? ` at ${d.company}` : ''} · ${d.date}`]),
      el('h2', {}, ['Executive summary']),
      el('p', {}, [`${d.client}, this proposal sets out how HIPPO would deploy ${d.services.length ? d.services.join(', ').toLowerCase() : 'a tailored marketing programme'} against your goal of ${d.goal.toLowerCase()}. It is generated from the selections you made in the quotation builder and is reviewed by a strategist before it is issued.`]),
      el('h2', {}, ['Objectives']),
      el('p', {}, [`Primary goal: ${d.goal}. Working budget: ${d.budget}.`]),
      el('h2', {}, ['Scope of work']),
      d.services.length ? el('ul', {}, d.services.map((s) => el('li', {}, [s]))) : el('p', {}, ['To be confirmed in discovery.']),
      el('h2', {}, ['90-day roadmap']),
      el('table', {}, [
        el('tr', {}, [el('td', {}, ['Phase 1 · Foundation (weeks 1–4)']), el('td', {}, ['Audit, measurement setup, account structure, creative platform'])]),
        el('tr', {}, [el('td', {}, ['Phase 2 · Build (weeks 5–12)']), el('td', {}, ['Launch across agreed channels, weekly optimisation, first experiments'])]),
        el('tr', {}, [el('td', {}, ['Phase 3 · Scale (week 13 onward)']), el('td', {}, ['Scale what works, expand channels, quarterly planning'])]),
      ]),
      el('h2', {}, ['Investment']),
      el('table', {}, [
        el('tr', {}, [el('td', {}, [`Monthly retainer (${d.timeline})`]), el('td', {}, [formatEUR(d.monthly)])]),
        el('tr', {}, [el('td', {}, ['One-off setup']), el('td', {}, [formatEUR(d.setup)])]),
        el('tr', {}, [el('td', {}, ['First 12 months (indicative)']), el('td', {}, [formatEUR(d.monthly * 12 + d.setup)])]),
      ]),
      el('h2', {}, ['Next steps']),
      el('ol', {}, ['Review this proposal and share it with your stakeholders.', 'Book a 45-minute working session with a HIPPO strategist.', 'We issue a final scope and a kickoff date within five working days.'].map((t) => el('li', {}, [t]))),
      d.notes ? el('div', {}, [el('h2', {}, ['Notes']), el('p', {}, [d.notes])]) : '',
      el('p', { class: 'doc-sign' }, ['HIPPO — Independent Creative & Performance Marketing Agency · ' + CONTACT_EMAIL]),
    ]);
    $('#doc')!.replaceChildren(page);
    $('#doc-title')!.textContent = `Proposal ${d.reference}`;
    const o = $('#doc-overlay')!;
    o.classList.add('open');
    o.setAttribute('aria-hidden', 'false');
    $('#doc-close')!.focus();
  }

  private closeDoc() {
    const o = $('#doc-overlay')!;
    o.classList.remove('open');
    o.setAttribute('aria-hidden', 'true');
  }

  // ---------- forms ----------
  private bindForm(id: string, type: 'audit' | 'contact', fields: { name: string; email: string; company?: string; url?: string; extra?: string }, summary: (d: typeof fields) => string, subject: string) {
    const form = $<HTMLFormElement>(id)!;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!validate(form)) return;
      const d = {
        name: ($(`#${fields.name}`) as HTMLInputElement).value.trim(),
        email: ($(`#${fields.email}`) as HTMLInputElement).value.trim(),
        company: fields.company ? ($(`#${fields.company}`) as HTMLInputElement).value.trim() : '',
        url: fields.url ? ($(`#${fields.url}`) as HTMLInputElement).value.trim() : '',
        extra: fields.extra ? ($(`#${fields.extra}`) as HTMLInputElement | HTMLTextAreaElement).value.trim() : '',
      };
      getState().addLead(makeLead(type, { name: d.name, email: d.email, company: d.company, summary: summary(d) }));
      const btn = form.querySelector('button[type=submit]') as HTMLButtonElement;
      btn.textContent = type === 'audit' ? 'Audit requested ✓' : 'Sent ✓';
      btn.disabled = true;
      toast(type === 'audit' ? 'Audit request saved in this browser. Use "Send by email" to deliver it.' : 'Message saved in this browser. A strategist replies within one working day.');
    });
    const mailBtn = $(type === 'audit' ? '#audit-mail' : '#contact-mail');
    mailBtn?.addEventListener('click', () => {
      if (!validate(form)) return;
      const d = {
        name: ($(`#${fields.name}`) as HTMLInputElement).value.trim(),
        email: ($(`#${fields.email}`) as HTMLInputElement).value.trim(),
        company: fields.company ? ($(`#${fields.company}`) as HTMLInputElement).value.trim() : '',
        url: fields.url ? ($(`#${fields.url}`) as HTMLInputElement).value.trim() : '',
        extra: fields.extra ? ($(`#${fields.extra}`) as HTMLInputElement | HTMLTextAreaElement).value.trim() : '',
      };
      location.href = mailto(subject, `${summary(d)}\n\nName: ${d.name}\nEmail: ${d.email}${d.company ? `\nCompany: ${d.company}` : ''}${d.url ? `\nURL: ${d.url}` : ''}\n`);
    });
  }

  private initAudit() {
    this.bindForm('#audit-form', 'audit', { name: 'audit-name', email: 'audit-email', url: 'audit-url', extra: 'audit-goal' }, (d) => `Website audit request for ${d.url} · goal: ${d.extra}`, 'Website audit request');
  }

  private initContact() {
    this.bindForm('#contact-form', 'contact', { name: 'c-name', email: 'c-email', company: 'c-company', extra: 'c-message' }, (d) => `Project enquiry: ${d.extra}`, 'New project enquiry');
  }
}
