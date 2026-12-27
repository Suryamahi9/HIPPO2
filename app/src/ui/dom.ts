// Minimal DOM helpers shared by the UI modules.
export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T | null;
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll(sel)) as T[];

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | undefined> = {}, children: (Node | string)[] = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v as string);
  }
  for (const c of children) if (typeof c === 'string') e.append(document.createTextNode(c));
  else e.append(c);
  return e;
}

let toastTimer = 0;
export function toast(message: string, dark = false, ms = 3200) {
  const t = $('#toast')!;
  t.textContent = message;
  t.classList.toggle('dark', dark);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('show'), ms);
}

export function setRangeFill(input: HTMLInputElement) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const pct = ((Number(input.value) - min) / (max - min)) * 100;
  input.style.setProperty('--fill', `${pct}%`);
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
export const isUrl = (v: string) => /^https?:\/\/[^\s.]+(\.[^\s@]+)+/i.test(v.trim());

/** Validate a form: marks invalid fields, shows their .err sibling, returns true when valid. */
export function validate(form: HTMLFormElement) {
  let ok = true;
  let first: HTMLElement | null = null;
  for (const input of Array.from(form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'))) {
    if (input.type === 'hidden' || input.readOnly) continue;
    const required = input.required;
    let valid = !required || input.value.trim().length > 0;
    if (valid && input.type === 'email' && input.value) valid = isEmail(input.value);
    if (valid && input.type === 'url' && input.value) valid = isUrl(input.value);
    input.classList.toggle('invalid', !valid);
    const err = input.parentElement?.querySelector<HTMLElement>('.err');
    if (err) err.hidden = valid;
    if (!valid) {
      ok = false;
      first ??= input;
    }
  }
  first?.focus();
  return ok;
}

export function download(filename: string, content: string, type = 'text/plain') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function fieldError(input: HTMLInputElement | HTMLTextAreaElement) {
  const err = input.parentElement?.querySelector<HTMLElement>('.err');
  if (err) err.hidden = true;
  input.classList.remove('invalid');
}
