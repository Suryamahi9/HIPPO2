// Scroll direction: Lenis smooth scrolling (native scroll, no transform hijacking) feeding GSAP
// ScrollTrigger for DOM reveals, plus the continuous section coordinate used by the 3D choreography.
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { clamp } from '../core/math';

gsap.registerPlugin(ScrollTrigger);

export class ScrollDirector {
  lenis: Lenis | null = null;
  readonly sections: HTMLElement[];
  readonly progress: number[];
  section = 0; // continuous coordinate: integer when a section is centred
  current = 0; // index of the section nearest the viewport centre
  private centers: number[] = [];
  private reduced = false;

  constructor(sections: HTMLElement[], reduced: boolean) {
    this.sections = sections;
    this.progress = sections.map(() => 0);
    this.reduced = reduced;
    // Leave touch panning and momentum entirely to the browser.
    if (matchMedia('(pointer: coarse)').matches) {
      ScrollTrigger.config({ ignoreMobileResize: true });
    } else if (!reduced) {
      this.lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9, touchMultiplier: 1.2 });
      this.lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((time) => this.lenis?.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    }
    sections.forEach((el, i) => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => (this.progress[i] = self.progress),
      });
    });
    this.measure();
  }

  measure() {
    const sy = this.scrollY();
    this.centers = this.sections.map((el) => el.offsetTop + el.offsetHeight / 2 - sy + window.scrollY);
  }

  scrollY() {
    return this.lenis ? this.lenis.scroll : window.scrollY;
  }

  update() {
    const y = this.scrollY() + window.innerHeight / 2;
    const c = this.centers;
    if (y <= c[0]) this.section = 0;
    else if (y >= c[c.length - 1]) this.section = c.length - 1;
    else {
      let i = 0;
      while (i < c.length - 2 && y > c[i + 1]) i++;
      this.section = clamp(i + (y - c[i]) / Math.max(1, c[i + 1] - c[i]), 0, c.length - 1);
    }
    this.current = clamp(Math.round(this.section), 0, c.length - 1);
  }

  scrollTo(target: string | number | HTMLElement, offset = 0) {
    if (this.lenis) this.lenis.scrollTo(target, { offset, duration: 1.4 });
    else {
      const el = typeof target === 'string' ? document.querySelector(target) : target;
      const behavior = this.reduced ? 'auto' : 'smooth';
      if (typeof target === 'number') window.scrollTo({ top: target, behavior });
      else if (el instanceof HTMLElement) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset, behavior });
    }
  }

  /** Instant scroll (test harness, reduced motion, keyboard jumps): no smoothing. */
  jump(y: number) {
    if (this.lenis) this.lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
  }

  /** DOM reveal animations (skipped under reduced motion). */
  reveal(container: HTMLElement | Document) {
    const items = container.querySelectorAll<HTMLElement>('[data-reveal]');
    if (this.reduced) {
      items.forEach((el) => el.classList.add('is-in'));
      return;
    }
    items.forEach((el) => {
      gsap.fromTo(
        el,
        { y: 28, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          ease: 'power3.out',
          delay: Number(el.dataset.delay ?? 0),
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
          onComplete: () => el.classList.add('is-in'),
        },
      );
    });
  }
}
