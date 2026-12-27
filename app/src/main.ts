// Composition root: wires the 3D world, the systems, the store and every UI section together.
import * as THREE from 'three';
import { gsap } from 'gsap';
import { CASES } from './content';
import { getState, store } from './state/store';
import type { FinishId, PartId } from './types';
import { clamp, smoothstep } from './core/math';
import { SceneManager } from './systems/SceneManager';
import { QualityManager } from './systems/QualityManager';
import { PostFX } from './systems/PostFX';
import { CAM_KEYS, CUTS, CameraChoreographer } from './systems/CameraChoreographer';
import { ScrollDirector } from './systems/ScrollDirector';
import { InteractionManager } from './systems/InteractionManager';
import { Materials } from './world/materials';
import { Environment } from './world/Environment';
import { Kinetic } from './world/Kinetic';
import { Wordmark } from './world/Wordmark';
import { TypeTunnel } from './world/TypeTunnel';
import { TypeOrbits } from './world/TypeOrbits';
import { Gallery } from './world/Gallery';
import { QuoteScale, RoiBars, Stations } from './world/Props';
import { makePoster } from './world/textures';
import { SectionsUI } from './ui/sections';
import { ToolsUI } from './ui/tools-ui';
import { AssistantUI } from './ui/assistant-ui';
import { Hotspots } from './ui/hotspots';
import { $, toast } from './ui/dom';

const reduced = getState().reducedMotion;
if (reduced) document.documentElement.classList.add('reduced');

const canvas = $<HTMLCanvasElement>('#gl')!;

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

// ---------- UI that works with or without WebGL ----------
const scroll = new ScrollDirector(Array.from(document.querySelectorAll<HTMLElement>('.section')), reduced);
scroll.reveal(document);

let tools: ToolsUI;
let sections: SectionsUI;
let assistant: AssistantUI;
let hippo: Kinetic | null = null;
let heavyweight = false;

function runAssistantAction(a: { run: string }) {
  const target = a.run.split(':')[1];
  if (target) scroll.scrollTo('#' + target);
  if (target === 'quote') toast('Quotation builder ready below.', true);
}
assistant = new AssistantUI({
  runAction: runAssistantAction,
  onAnswer: () => {
    hippo?.spinAround();
  },
});

function toggleHeavyweight() {
  heavyweight = !heavyweight;
  store.setState({ heavyweight });
  getState().set({ finish: heavyweight ? 'copper' : 'titanium' });
  hippo?.spinAround();
  toast(heavyweight ? 'HEAVYWEIGHT MODE · burnt copper engaged' : 'Back to brushed titanium.', true, 2600);
}

if (!webglAvailable()) {
  document.documentElement.classList.add('no-gl');
  canvas.hidden = true;
  toast('3D is not available in this browser — every tool below still works.', true, 6000);
}

const hooks3d = {
  inspect: (part: PartId | null) => store.setState({ inspectedPart: part }),
  setAssembly: (v: number) => {
    // v is the slider value 0..1 where 1 = fully assembled; the store tracks the exploded amount.
    store.setState({ manualExplode: true, exploded: 1 - v });
  },
  setFinish: (id: FinishId) => store.setState({ finish: id }),
  presentService: (id: string | null) => store.setState({ selectedService: id }),
  openCase: (i: number) => {
    gallery?.select(i);
    sections.openCaseModal(i);
  },
  closeCase: () => {
    gallery?.select(-1);
    sections.closeCaseModal();
  },
  addServiceToQuote: (id: string) => {
    tools.selectService(id, true);
    toast('Added to the quotation builder.');
  },
};
sections = new SectionsUI(hooks3d);

let gallery: Gallery | null = null;

tools = new ToolsUI({
  onRoi: (ratios) => bars?.setRatios(ratios),
  onQuote: (count, tier, label) => scale?.setQuote(count, tier as 'essential' | 'advanced' | 'heavyweight', label),
  onPlan: (lit) => stations?.setLit(lit),
  scrollTo: (sel) => scroll.scrollTo(sel),
});

// ---------- navigation ----------
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null;
  if (!a) return;
  const id = a.getAttribute('href')!;
  if (id.length < 2) return;
  e.preventDefault();
  scroll.scrollTo(id);
  $('#nav-links')!.classList.remove('open');
  $('#menu-toggle')!.setAttribute('aria-expanded', 'false');
});
$('#menu-toggle')!.addEventListener('click', () => {
  const open = $('#nav-links')!.classList.toggle('open');
  $('#menu-toggle')!.setAttribute('aria-expanded', String(open));
});

// ---------- 3D ----------
let bars: RoiBars | null = null;
let scale: QuoteScale | null = null;
let stations: Stations | null = null;
let env: Environment | null = null;

/** Poster face material: the canvas poster is both colour map and (dim) emissive map so it reads in the dark hangar. */
function posterMat(tex: THREE.Texture) {
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.05, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 });
}

if (!document.documentElement.classList.contains('no-gl')) {
  const quality = new QualityManager();
  const sm = new SceneManager(canvas, quality.tier);
  env = new Environment(sm.scene, sm.renderer);
  const M = new Materials();
  M.setFinish(getState().finish);
  hippo = new Kinetic(M);
  const wordmark = new Wordmark(reduced);
  const tunnel = new TypeTunnel(reduced);
  const orbits = new TypeOrbits();
  sm.scene.add(sm.camera);
  sm.camera.add(wordmark, orbits);
  if (!reduced) {
    // Present the first frame before starting the entrance on slower GPUs.
    requestAnimationFrame(() => requestAnimationFrame(() => wordmark.play()));
    $('.brand')?.addEventListener('click', () => {
      if (scroll.scrollY() < 10) wordmark.play();
      else gsap.delayedCall(1.35, () => wordmark.play());
    });
  }
  sm.scene.add(hippo.root);
  const blob = (sx: number, sz: number, x: number, z: number, opacity: number) => {
    const b = env!.makeBlobShadow(sx, sz, opacity);
    b.position.set(x, 0.012, z);
    sm.scene.add(b);
    return b;
  };

  gallery = new Gallery(M, CASES, CASES.map((c, i) => makePoster(c.title, c.client, c.sector, i, '#ff5a1a')), posterMat);
  sm.scene.add(gallery.group);
  for (let i = 0; i < CASES.length; i++) {
    const a = (i / CASES.length) * Math.PI * 2;
    const b = env.makeBlobShadow(2.4, 1.4, 0.6);
    b.position.set(Math.cos(a) * 6.2, 0.012, Math.sin(a) * 6.2);
    gallery.group.add(b);
  }
  bars = new RoiBars(M);
  stations = new Stations(M);
  scale = new QuoteScale(M);
  sm.scene.add(bars.group, stations.group, scale.group);
  blob(3.4, 1.3, 4.5, 1.6, 0.6);
  blob(7.0, 1.6, -3.6, 0.4, 0.6);
  blob(4.6, 4.6, 3.9, -3.7, 0.7);
  tools.refresh();

  const postfx = new PostFX(sm.renderer, sm.scene, sm.camera);
  sm.renderFn = (dt) => tunnel.render(sm.renderer, () => postfx.render(dt));
  env.setTier(quality.tier);
  postfx.setTier(quality.tier);
  store.setState({ tier: quality.tier });
  sm.onResize.push(() => postfx.setSize(sm.width, sm.height));
  postfx.setSize(sm.width, sm.height);

  const choreographer = new CameraChoreographer(sm.camera, postfx, CAM_KEYS);
  const interaction = new InteractionManager(canvas, sm.camera, choreographer, env, () => {
    const list: THREE.Object3D[] = hippo!.root.visible ? [...hippo!.getRaycastTargets()] : [];
    if (Math.abs(scroll.section - 4) < 0.7) list.push(...gallery!.targets);
    return list;
  });
  const hotspots = new Hotspots(hippo, (id) => hooks3d.inspect(getState().inspectedPart === id ? null : id));

  interaction.onPick = (p) => {
    if (p.kind === 'gallery') {
      hooks3d.openCase(p.index);
      return;
    }
    if (scroll.section < 1.2) {
      hippo!.spinAround();
      return;
    }
    if (Math.abs(scroll.section - 2) < 0.8 || Math.abs(scroll.section - 3) < 0.8) hooks3d.inspect(p.part);
  };
  interaction.onDrag = (dx) => {
    orbits.drag(dx);
    if (Math.abs(scroll.section - 4) < 0.7) gallery!.drag(dx);
  };

  // intro assembly timeline (skipped under reduced motion)
  const intro = { e: reduced ? 0 : 1 };
  let introActive = !reduced;
  if (!reduced) {
    gsap.to(intro, {
      e: 0,
      duration: 2.8,
      delay: 0.4,
      ease: 'power3.inOut',
      onComplete: () => {
        introActive = false;
        store.setState({ introDone: true });
      },
    });
  } else {
    store.setState({ introDone: true });
  }

  const perfEl = $('#perf')!;
  const showPerf = location.search.includes('debug');
  perfEl.hidden = !showPerf;
  const fadeEl = $('#fade')!;
  const anatomyPanel = document.querySelector<HTMLElement>('#anatomy .panel');
  let perfT = 0;
  let lastInspected: PartId | null = null;
  let manualWasActive = false;
  const brainCursor = new THREE.Vector3(0, 1.6, 3);

  sm.add({
    update: (dt: number, t: number) => {
      scroll.update();
      const s = getState();
      const sec = scroll.section;
      const pA = scroll.progress[2]; // anatomy
      const pM = scroll.progress[1]; // manifesto
      const inAnatomy = pA > 0 && pA < 1;
      if (!inAnatomy && manualWasActive) {
        manualWasActive = false;
        store.setState({ manualExplode: false, inspectedPart: null });
      }
      if (inAnatomy && s.manualExplode) manualWasActive = true;
      // exploded amount: scroll-scrubbed unless the visitor took over with the slider
      let exploded = smoothstep(0.06, 0.48, pA) * (1 - smoothstep(0.82, 1.0, pA));
      if (inAnatomy && s.manualExplode) exploded = s.exploded;
      if (introActive) exploded = intro.e;
      store.setState({ exploded, scrollSection: sec });
      const walk = smoothstep(0.08, 0.3, pM) * (1 - smoothstep(0.72, 0.95, pM));
      const inServices = Math.abs(sec - 3) < 0.75;
      const presented = inServices ? servicePart(s.selectedService) : null;
      if (presented !== s.presentedPart) store.setState({ presentedPart: presented });

      canvas.classList.toggle('monochrome', sec < 1.3);
      brainCursor.copy(interaction.pointerWorld);
      hippo!.update(dt, { cursorWorld: brainCursor, cursorActive: interaction.cursorActive, walk, exploded, presented, reduced });
      if (s.inspectedPart !== lastInspected) {
        lastInspected = s.inspectedPart;
        hippo!.setInspected(s.inspectedPart);
        hotspots.setActive(s.inspectedPart);
      }
      gallery!.update(dt, t, Math.abs(sec - 4) < 0.8);
      // Section props only exist in their own section, so the hero stays clean.
      bars!.group.visible = Math.abs(sec - 5) < 1.0;
      stations!.group.visible = Math.abs(sec - 6) < .6;
      scale!.group.visible = Math.abs(sec - 8) < .6;
      bars!.update(dt);
      stations!.update(dt, t);
      scale!.update(dt);
      M.update(dt);
      quality.monitor.update(dt);

      // Dip to black across the hidden cuts between hangar zones (keyed to the camera's eased coordinate).
      const camSec = choreographer.smoothSection;
      let fade = 0;
      for (const [a, b] of CUTS) {
        if (camSec > a - 0.08 && camSec < b + 0.08) fade = Math.max(fade, smoothstep(a - 0.08, a, camSec) * (1 - smoothstep(b, b + 0.08, camSec)));
      }
      fadeEl.style.opacity = fade.toFixed(3);

      // environment mood per section
      env!.galleryLight.intensity += ((sec >= 3.6 && sec <= 4.7 ? 520 : 0) - env!.galleryLight.intensity) * (1 - Math.exp(-dt * 3));
      env!.key.position.x = 5.5 + Math.sin(t * 0.1) * 0.6;
      const pointer = interaction.pointerPresent ? interaction.pointerNdc : null;
      env!.update(reduced ? 0 : t, choreographer.azimuth(), scroll.scrollY() / innerHeight, pointer, dt, reduced);

      const narrow = clamp((1.35 - sm.camera.aspect) / 0.9, 0, 1);
      choreographer.update(dt, sec, narrow, interaction.dragging, reduced);
      const localScroll = scroll.scrollY() - scroll.sections[Math.round(sec)].offsetTop;
      document.body.classList.toggle('hero-visible', sec < .5);
      orbits.update(dt, sec, sm.camera, interaction.pointerNdc, reduced, localScroll);
      const sculptureScale = smoothstep(1.28, 1.64, sec) * (1 - smoothstep(3.5, 3.8, sec));
      hippo!.root.visible = sculptureScale > .01;
      hippo!.root.scale.setScalar(sculptureScale);
      wordmark.layout(sm.camera, sm.height, scroll.scrollY(), interaction.pointerNdc, dt);
      const iris = Math.abs(sec - 7) < .4;
      const opening = iris ? orbits.center : wordmark.opening;
      tunnel.update(dt, opening.x, opening.y, iris
        ? orbits.strength > .93 && opening.y > 84 && opening.y < sm.height - 56
        : wordmark.visible && wordmark.ready && wordmark.opening.y > 78, iris);
      interaction.setGalleryMode(Math.abs(sec - 4) < 0.7);
      interaction.update(dt, t);
      hotspots.setShow(exploded > 0.45 && Math.abs(sec - 2) < 0.75);
      const panelRight = anatomyPanel && window.innerWidth > 900 ? anatomyPanel.getBoundingClientRect().right : 0;
      hotspots.update(sm.camera, sm.width, sm.height, exploded, panelRight, 80);
      sections.sync(exploded, s.inspectedPart, s.finish, s.selectedService ?? null, gallery!.selected);
      if (showPerf) {
        perfT += dt;
        if (perfT > 0.5) {
          perfT = 0;
          perfEl.textContent = `${quality.monitor.fps} fps · ${quality.monitor.frameMs.toFixed(1)} ms · tier ${s.tier} · calls ${sm.renderer.info.render.calls} · tris ${(sm.renderer.info.render.triangles / 1000).toFixed(0)}k · dpr ${sm.renderer.getPixelRatio().toFixed(2)}`;
        }
      }
    },
  });
  sm.start();
  window.addEventListener('resize', () => scroll.measure());
  scroll.measure();

  // test / automation hook
  (window as unknown as { __hippo: unknown }).__hippo = {
    scene: sm.scene,
    store,
    scroll,
    quality,
    probe: () => sm.probe(),
    camera: sm.camera,
    gallery,
    hippo,
    choreographer,
    setSection: (i: number) => scroll.scrollTo(document.querySelector(`.section[data-sec="${i}"]`) as HTMLElement),
    jump: (y: number) => scroll.jump(y),
    settle: (n: number) => sm.step(n),
    pause: () => sm.stop(),
    resume: () => sm.start(),
  };

  // hidden interaction: typing "heavy" toggles heavyweight mode
  let typed = '';
  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    typed = (typed + e.key.toLowerCase()).slice(-5);
    if (typed === 'heavy') {
      typed = '';
      toggleHeavyweight();
    }
  });
} else {
  // no WebGL: still keep the tools fully usable
  (window as unknown as { __hippo: unknown }).__hippo = { store, scroll };
}

function servicePart(id: string | null | undefined): PartId | null {
  if (!id) return null;
  const map: Record<string, PartId> = { brand: 'plates', performance: 'legs', content: 'jaw', data: 'eye', social: 'ear', cro: 'core' };
  return map[id] ?? null;
}
