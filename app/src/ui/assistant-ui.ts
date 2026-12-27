// HIPPO assistant chat UI: local rule-based answers with quick actions that drive the real tools.
import { answer, suggestions, type AssistantAction } from '../tools/assistant';
import { getState } from '../state/store';
import { $, el, fieldError } from './dom';

export interface AssistantHooks {
  runAction: (a: AssistantAction) => void;
  onAnswer: () => void; // lets the 3D hippo react
}

export class AssistantUI {
  private log = $('#assistant-log')!;
  private input = $<HTMLInputElement>('#assistant-input')!;
  private panel = $('#assistant')!;
  private fab = $('#assistant-fab')!;
  private greeting = 'Hello. I am the HIPPO assistant — I run entirely in this page, so nothing you type leaves your browser. Ask me about services, retainers, onboarding, or ask me to estimate an ROI.';

  constructor(private hooks: AssistantHooks) {
    this.fab.addEventListener('click', () => this.toggle());
    $('#assistant-close')!.addEventListener('click', () => this.close());
    $('#open-assistant-footer')!.addEventListener('click', () => this.open());
    $('#assistant-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = this.input.value.trim();
      if (!q) return;
      this.input.value = '';
      this.ask(q);
    });
    this.input.addEventListener('input', () => fieldError(this.input));
    const s = $('#assistant-suggest')!;
    for (const q of suggestions()) {
      const b = el('button', { type: 'button' }, [q]);
      b.addEventListener('click', () => this.ask(q));
      s.append(b);
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.panel.classList.contains('open')) this.close();
    });
    this.bot(this.greeting);
  }

  toggle() {
    if (this.panel.classList.contains('open')) this.close();
    else this.open();
  }

  open() {
    this.panel.classList.add('open');
    this.panel.setAttribute('aria-hidden', 'false');
    this.fab.setAttribute('aria-expanded', 'true');
    getState().set({ assistantOpen: true });
    this.input.focus();
  }

  close() {
    this.panel.classList.remove('open');
    this.panel.setAttribute('aria-hidden', 'true');
    this.fab.setAttribute('aria-expanded', 'false');
    getState().set({ assistantOpen: false });
  }

  private user(text: string) {
    const m = el('div', { class: 'msg user' }, [text]);
    this.log.append(m);
    this.scroll();
  }

  private bot(text: string, actions?: AssistantAction[]) {
    const m = el('div', { class: 'msg bot' });
    m.append(document.createTextNode(text));
    if (actions?.length) {
      const row = el('div', { class: 'msg-actions' }, actions.map((a) => {
        const b = el('button', { type: 'button' }, [a.label]);
        b.addEventListener('click', () => this.hooks.runAction(a));
        return b;
      }));
      m.append(row);
    }
    this.log.append(m);
    this.scroll();
  }

  private typing() {
    const t = el('div', { class: 'msg bot typing', 'aria-label': 'Typing' }, [el('i'), el('i'), el('i')]);
    this.log.append(t);
    this.scroll();
    return t;
  }

  private scroll() {
    this.log.scrollTop = this.log.scrollHeight;
  }

  ask(q: string) {
    if (!this.panel.classList.contains('open')) this.open();
    this.user(q);
    const t = this.typing();
    const reply = answer(q);
    const delay = document.documentElement.classList.contains('reduced') ? 50 : 550 + Math.min(900, reply.text.length * 4);
    window.setTimeout(() => {
      t.remove();
      this.bot(reply.text, reply.actions);
      this.hooks.onAnswer();
    }, delay);
  }
}
