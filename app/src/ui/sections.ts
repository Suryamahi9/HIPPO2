// UI bindings for the narrative sections: hero, manifesto counters, anatomy controls, services list
// and the gallery index / case-study modal.
import { gsap } from 'gsap';
import { CASES, FINISHES, PARTS, SERVICES } from '../content';
import type { FinishId, PartId } from '../types';
import { $, $$, el, setRangeFill, toast } from './dom';

export interface SectionHooks {
  inspect: (part: PartId | null) => void;
  setAssembly: (v: number) => void;
  setFinish: (id: FinishId) => void;
  presentService: (id: string | null) => void;
  openCase: (i: number) => void;
  closeCase: () => void;
  addServiceToQuote: (id: string) => void;
}

export class SectionsUI {
  private assemblyInput = $<HTMLInputElement>('#assembly')!;
  private assemblyVal = $('#assembly-val')!;
  private manualAssembly = false;
  private lastInspected: PartId | null = null;
  private lastService: string | null = null;
  private lastCase = -1;
  private lastFinish: FinishId | null = null;
  private lastFocus: HTMLElement | null = null;

  constructor(private hooks: SectionHooks) {
    // anatomy
    this.assemblyInput.addEventListener('input', () => {
      this.manualAssembly = true;
      setRangeFill(this.assemblyInput);
      this.hooks.setAssembly(Number(this.assemblyInput.value) / 100);
    });
    this.assemblyInput.addEventListener('change', () => (this.manualAssembly = false));
    $$('.seg').forEach((b) =>
      b.addEventListener('click', () => {
        const v = Number((b as HTMLElement).dataset.assembly);
        this.assemblyInput.value = String(v);
        setRangeFill(this.assemblyInput);
        this.hooks.setAssembly(v / 100);
        this.syncSegments(v);
      }),
    );
    this.syncSegments(0);
    const fins = $('#finishes')!;
    for (const f of FINISHES) {
      const b = el('button', { type: 'button', class: 'swatch', role: 'radio', 'aria-checked': String(f.id === 'titanium'), title: f.description });
      b.style.setProperty('--sw', '#' + f.color.toString(16).padStart(6, '0'));
      b.append(el('i'), document.createTextNode(f.label));
      b.addEventListener('click', () => {
        this.hooks.setFinish(f.id);
        $('#finish-desc')!.textContent = f.description;
        toast(`Finish: ${f.label}`, true);
      });
      fins.append(b);
    }
    const pl = $('#part-list')!;
    for (const p of PARTS) {
      const b = el('button', { type: 'button', class: 'part-btn', role: 'listitem', 'aria-pressed': 'false' }, [p.name]);
      b.addEventListener('click', () => this.hooks.inspect(this.lastInspected === p.id ? null : p.id));
      pl.append(b);
    }
    // services
    const sl = $('#service-list')!;
    SERVICES.forEach((s, i) => {
      const partName = PARTS.find((p) => p.id === s.part)?.name ?? '';
      const b = el('button', { type: 'button', class: 'service-item', role: 'listitem', 'aria-pressed': 'false' }, [
        el('span', { class: 'service-num' }, [String(i + 1).padStart(2, '0')]),
        el('span', {}, [el('span', { class: 'service-name-sm' }, [s.name]), el('span', { class: 'service-part' }, [` · ${partName}`])]),
        el('span', { class: 'service-part' }, ['Inspect']),
      ]);
      b.addEventListener('click', () => this.hooks.presentService(this.lastService === s.id ? null : s.id));
      sl.append(b);
    });
    $('#service-quote')!.addEventListener('click', (e) => {
      e.preventDefault();
      if (this.lastService) this.hooks.addServiceToQuote(this.lastService);
      document.getElementById('quote')?.scrollIntoView({ behavior: 'smooth' });
    });
    // gallery index
    const ci = $('#case-index')!;
    CASES.forEach((c, i) => {
      const li = el('li');
      const b = el('button', { type: 'button', 'aria-pressed': 'false' }, [
        el('span', { class: 'case-no' }, [String(i + 1).padStart(2, '0')]),
        el('span', {}, [el('span', { class: 'case-client' }, [c.client]), el('span', { class: 'case-title' }, [c.title])]),
      ]);
      b.addEventListener('click', () => this.hooks.openCase(i));
      li.append(b);
      ci.append(li);
    });
    $('#modal-close')!.addEventListener('click', () => this.hooks.closeCase());
    $('#modal')!.addEventListener('click', (e) => {
      if (e.target === $('#modal')) this.hooks.closeCase();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $('#modal')!.classList.contains('open')) this.hooks.closeCase();
    });
    this.animateStats();
  }

  private syncSegments(v: number) {
    $$('.seg').forEach((b) => b.setAttribute('aria-pressed', String(Number((b as HTMLElement).dataset.assembly) === v)));
  }

  private animateStats() {
    const stats = $$('.stat-n');
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        io.unobserve(en.target);
        const t = en.target as HTMLElement;
        const target = Number(t.dataset.count || 0);
        const dec = Number(t.dataset.decimals || 0);
        const suffix = t.dataset.suffix || '';
        if (document.documentElement.classList.contains('reduced')) {
          t.textContent = target.toFixed(dec) + suffix;
          continue;
        }
        const o = { v: 0 };
        gsap.to(o, {
          v: target,
          duration: 1.8,
          ease: 'power2.out',
          onUpdate: () => {
            t.textContent = o.v.toFixed(dec) + suffix;
          },
        });
      }
    }, { threshold: 0.6 });
    stats.forEach((s) => io.observe(s));
  }

  /** Reflect 3D state into the controls (called each frame). The slider is "assembly": 100 = assembled. */
  sync(exploded: number, inspected: PartId | null, finish: FinishId, serviceId: string | null, caseIndex: number) {
    const pct = Math.round((1 - exploded) * 100);
    this.assemblyVal.textContent = `${pct}%`;
    if (!this.manualAssembly && document.activeElement !== this.assemblyInput) {
      if (Number(this.assemblyInput.value) !== pct) {
        this.assemblyInput.value = String(pct);
        setRangeFill(this.assemblyInput);
        this.syncSegments(pct);
      }
    }
    if (inspected !== this.lastInspected) {
      this.lastInspected = inspected;
      const card = $('#part-card')!;
      if (inspected) {
        const p = PARTS.find((x) => x.id === inspected)!;
        $('#part-name')!.textContent = p.name;
        $('#part-role')!.textContent = p.role;
        $('#part-service')!.textContent = p.service;
        $('#part-detail')!.textContent = p.detail;
        card.hidden = false;
      } else card.hidden = true;
      $$('.part-btn').forEach((b, i) => b.setAttribute('aria-pressed', String(PARTS[i].id === inspected)));
    }
    if (finish !== this.lastFinish) {
      this.lastFinish = finish;
      $$('.swatch').forEach((b, i) => b.setAttribute('aria-checked', String(FINISHES[i].id === finish)));
    }
    if (serviceId !== this.lastService) {
      this.lastService = serviceId;
      $$('.service-item').forEach((b, i) => b.setAttribute('aria-pressed', String(SERVICES[i].id === serviceId)));
      const s = SERVICES.find((x) => x.id === serviceId) ?? SERVICES[0];
      $('#service-tag')!.textContent = s.tag;
      $('#service-name')!.textContent = s.name;
      $('#service-text')!.textContent = s.text;
      $('#service-deliverables')!.replaceChildren(...s.deliverables.map((d) => el('li', {}, [d])));
    }
    if (caseIndex !== this.lastCase) {
      this.lastCase = caseIndex;
      $$('#case-index button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === caseIndex)));
    }
  }

  openCaseModal(i: number) {
    const c = CASES[i];
    if (!c) return;
    $('#modal-sector')!.textContent = c.sector;
    $('#modal-title')!.textContent = c.title;
    $('#modal-services')!.textContent = c.services.join(' · ');
    $('#modal-challenge')!.textContent = c.challenge;
    $('#modal-approach')!.textContent = c.approach;
    $('#modal-results')!.replaceChildren(...c.results.map((r) => el('div', {}, [el('strong', {}, [r.value]), el('span', {}, [r.label])])));
    const m = $('#modal')!;
    this.lastFocus = document.activeElement as HTMLElement;
    m.classList.add('open');
    m.setAttribute('aria-hidden', 'false');
    $('#modal-close')!.focus();
  }

  closeCaseModal() {
    const m = $('#modal')!;
    m.classList.remove('open');
    m.setAttribute('aria-hidden', 'true');
    this.lastFocus?.focus();
  }
}
