// Local, rule-based marketing assistant. Everything runs in the browser: intent matching scores
// keyword sets against the visitor's message and returns an answer from the agency knowledge base.
// It can also trigger real tools (open the quote builder, prefill the journey, jump to a section).
import { CASES, SERVICES } from '../content';
import { CONTACT_EMAIL, DEFAULT_ROI, computeRoi } from './tools';

export interface AssistantAction {
  label: string;
  run: 'scroll:quote' | 'scroll:roi' | 'scroll:journey' | 'scroll:audit' | 'scroll:contact' | 'scroll:services' | 'scroll:work';
}

export interface AssistantReply {
  text: string;
  actions?: AssistantAction[];
}

interface Intent {
  keywords: string[];
  weight: number;
  answer: (q: string) => AssistantReply;
}

const serviceAnswer = (name: string) => {
  const s = SERVICES.find((x) => x.name === name);
  if (!s) return fallback();
  return {
    text: `${s.name} — ${s.tag}. ${s.text}\n\nTypical deliverables: ${s.deliverables.join(', ')}.`,
    actions: [{ label: 'Build a quote', run: 'scroll:quote' as const }],
  };
};

const intents: Intent[] = [
  {
    keywords: ['price', 'pricing', 'cost', 'how much', 'fee', 'retainer', 'budget', 'rate', 'quote', 'quotation', 'invest'],
    weight: 2,
    answer: () => ({
      text: 'We work on monthly retainers. As an indicative guide, a focused engagement with two channels starts around €6,000 a month; a full heavyweight programme with strategy, creative, media and measurement typically runs €12,000–€25,000. Media spend is billed directly to you — we never take a percentage of it. The quotation builder gives you a live, editable estimate.',
      actions: [{ label: 'Open the quote builder', run: 'scroll:quote' }],
    }),
  },
  {
    keywords: ['brand', 'positioning', 'identity', 'logo', 'rebrand', 'strategy'],
    weight: 1,
    answer: () => serviceAnswer('Brand & Positioning'),
  },
  {
    keywords: ['paid', 'search', 'google ads', 'meta', 'facebook', 'social ads', 'programmatic', 'media buying', 'roas', 'performance media', 'ppc'],
    weight: 1,
    answer: () => serviceAnswer('Performance Media'),
  },
  {
    keywords: ['creative', 'content', 'video', 'production', 'design', 'copy', 'ads creative'],
    weight: 1,
    answer: () => serviceAnswer('Content & Creative'),
  },
  {
    keywords: ['analytics', 'tracking', 'attribution', 'ga4', 'dashboard', 'measurement', 'data', 'reporting', 'report'],
    weight: 1,
    answer: () => serviceAnswer('Data & Analytics'),
  },
  {
    keywords: ['influencer', 'creator', 'organic social', 'community', 'instagram', 'tiktok', 'listening'],
    weight: 1,
    answer: () => serviceAnswer('Social & Influencer'),
  },
  {
    keywords: ['cro', 'conversion', 'landing page', 'ab test', 'a/b', 'experiment', 'email', 'lifecycle', 'martech'],
    weight: 1,
    answer: () => serviceAnswer('Marketing Tech & CRO'),
  },
  {
    keywords: ['roi', 'return', 'calculator', 'revenue', 'forecast', 'simulate', 'projection'],
    weight: 2,
    answer: (q) => {
      const m = q.match(/(\d{3,6})/);
      const inputs = { ...DEFAULT_ROI, spend: m ? clampSpend(Number(m[1])) : DEFAULT_ROI.spend };
      const r = computeRoi(inputs);
      return {
        text: `With an illustrative monthly media investment of €${Math.round(inputs.spend).toLocaleString('en-IE')} and the calculator's editable defaults (CPM €${inputs.cpm}, CTR ${(inputs.ctr * 100).toFixed(1)}%, conversion ${(inputs.cvr * 100).toFixed(1)}%, order value €${inputs.aov}), that spend produces roughly ${Math.round(r.clicks).toLocaleString('en-IE')} clicks and ${Math.round(r.conversions).toLocaleString('en-IE')} conversions — a ROAS of about ${r.roas.toFixed(1)}x. Those assumptions are planning defaults, not benchmarks: adjust them to your own data in the calculator.`,
        actions: [{ label: 'Open the ROI calculator', run: 'scroll:roi' }],
      };
    },
  },
  {
    keywords: ['audit', 'review my site', 'website', 'check my', 'analyse', 'analyze', 'landing'],
    weight: 1.5,
    answer: () => ({
      text: 'A HIPPO site audit covers tracking, page speed, conversion paths and paid-media readiness. Request one with your URL and goals; a strategist replies with a prioritised list of fixes and opportunities. This demo does not crawl your site automatically.',
      actions: [{ label: 'Request an audit', run: 'scroll:audit' }],
    }),
  },
  {
    keywords: ['proposal', 'pitch', 'plan', 'document', 'brief', 'tender', 'rfp'],
    weight: 1.5,
    answer: () => ({
      text: 'The proposal generator turns your goal, services and budget into a structured draft — executive summary, scope, a 90-day roadmap and investment — that you can print or download and we then review with you.',
      actions: [{ label: 'Generate a proposal', run: 'scroll:quote' }],
    }),
  },
  {
    keywords: ['process', 'how do you work', 'kickoff', 'onboarding', 'timeline', 'how long', 'start', 'weeks', 'methodology', 'way of working'],
    weight: 1,
    answer: () => ({
      text: 'We start with a paid discovery sprint (2–3 weeks): measurement audit, channel review, positioning workshop and a quarterly roadmap. Then we move into 2-week sprints with a weekly optimisation rhythm and one senior strategist who owns your account. There is no handover to a junior team after the pitch.',
    }),
  },
  {
    keywords: ['team', 'who are you', 'about', 'agency', 'independent', 'hippo', 'herd', 'founders', 'people'],
    weight: 1,
    answer: () => ({
      text: 'HIPPO is an independent creative and performance marketing agency. Senior strategists, media buyers, creatives and analysts work as one herd — not separate departments — so brand decisions and media decisions are made together. Independence means we recommend only what we would run ourselves.',
      actions: [{ label: 'Meet the machine', run: 'scroll:services' }],
    }),
  },
  {
    keywords: ['case', 'work', 'portfolio', 'clients', 'results', 'examples', 'campaign'],
    weight: 1,
    answer: () => ({
      text: `Recent work includes ${CASES.slice(0, 3).map((c) => `${c.client} (${c.title.toLowerCase()})`).join('; ')}. Each case study lists the challenge, the approach and the numbers. Note: the case gallery in this demo carries illustrative projects.`,
      actions: [{ label: 'See the work', run: 'scroll:work' }],
    }),
  },
  {
    keywords: ['contact', 'email', 'call', 'talk', 'human', 'meeting', 'book', 'speak', 'hire'],
    weight: 1.5,
    answer: () => ({
      text: `Email ${CONTACT_EMAIL} with your goals and timeline. For audits, include the website URL. The contact form opens an email draft for you to send.`,
      actions: [{ label: 'Go to contact', run: 'scroll:contact' }],
    }),
  },
  {
    keywords: ['services', 'what do you do', 'offer', 'offering', 'capabilities', 'help'],
    weight: 1,
    answer: () => ({
      text: `Six disciplines, one machine: ${SERVICES.map((s) => s.name).join(', ')}. Select any of them on the machine to see what it delivers.`,
      actions: [{ label: 'Explore the services', run: 'scroll:services' }],
    }),
  },
  {
    keywords: ['journey', 'recommend', 'which service', 'where should i start', 'quiz', 'plan for me', 'suggest'],
    weight: 1.5,
    answer: () => ({
      text: 'Answer three questions about your goal, stage and budget and the journey builder maps a 90-day plan with the services that fit. It takes about 20 seconds.',
      actions: [{ label: 'Start the journey', run: 'scroll:journey' }],
    }),
  },
  {
    keywords: ['spin', 'wheel', 'sculpture', 'secret', 'easter egg', 'pet', 'hidden'],
    weight: 1,
    answer: () => ({
      text: 'Drag to spin the HIPPO wheel. Open The Machine to separate its segments and change their finish.',
    }),
  },
  {
    keywords: ['who are you', 'are you a bot', 'are you ai', 'chatbot', 'assistant', 'openai', 'gpt', 'llm', 'api'],
    weight: 2,
    answer: () => ({
      text: 'I am HIPPO\'s on-site assistant. In this build I run entirely in your browser using a local knowledge base — no external AI API is called and nothing you type leaves this page. For anything specific, a human strategist is one form away.',
      actions: [{ label: 'Contact a human', run: 'scroll:contact' }],
    }),
  },
];

const SUGGESTIONS = ['What does a retainer cost?', 'Estimate my ROI with €12,000 a month', 'What services fit a B2B startup?', 'How does onboarding work?', 'Request a site audit'];

function clampSpend(v: number) {
  return Math.min(200000, Math.max(1000, v));
}

function normalise(q: string) {
  return q.toLowerCase().replace(/[^a-z0-9€ ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function fallback(): AssistantReply {
  return {
    text: "I don't have a confident answer for that yet — I'm a local assistant with a focused knowledge base, not a general AI. I can help with services, pricing, process, ROI estimates, audits, proposals and the work itself.",
    actions: [{ label: 'See services', run: 'scroll:services' }, { label: 'Talk to a human', run: 'scroll:contact' }],
  };
}

export function answer(question: string): AssistantReply {
  const q = normalise(question);
  if (!q) return fallback();
  let best: { score: number; intent: Intent | null } = { score: 0, intent: null };
  for (const intent of intents) {
    let score = 0;
    for (const k of intent.keywords) {
      const kw = normalise(k);
      if (kw.includes(' ') ? q.includes(kw) : new RegExp(`\\b${kw}`).test(q)) score += intent.weight * (kw.includes(' ') ? 1.5 : 1);
    }
    if (score > best.score) best = { score, intent };
  }
  if (!best.intent || best.score < 1.5) return fallback();
  return best.intent.answer(q);
}

export function suggestions() {
  return SUGGESTIONS;
}
