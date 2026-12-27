// Shared type definitions for the HIPPO Heavyweight Digital Experience.

export type QualityTier = 'high' | 'medium' | 'low';

export type FinishId = 'titanium' | 'blackoxide' | 'ivory' | 'copper';

/** Mechanical parts of the hippo that can be inspected / presented as services. */
export type PartId = 'plates' | 'legs' | 'jaw' | 'eye' | 'ear' | 'core' | 'frame' | 'tail';

export interface FinishDef {
  id: FinishId;
  label: string;
  color: number;
  metalness: number;
  roughness: number;
  anisotropy: number;
  emissive: number;
  emissiveIntensity: number;
  clearcoat: number;
  description: string;
}

export interface SectionDef {
  id: string;
  index: number;
}

export interface Lead {
  type: 'audit' | 'contact' | 'quote' | 'proposal';
  name: string;
  email: string;
  company: string;
  summary: string;
  createdAt: string;
}

export interface RoiInputs {
  spend: number; // monthly media investment, EUR
  cpm: number; // cost per 1000 impressions, EUR
  ctr: number; // click-through rate, fraction
  cvr: number; // site conversion rate, fraction
  aov: number; // average order value, EUR
}

export interface RoiResult {
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
  roas: number;
  cpa: number;
  cpc: number;
}

export interface QuoteLine {
  id: string;
  label: string;
  monthly: number;
  setup: number;
  selected: boolean;
  kind: 'service' | 'addon';
}

export interface QuoteResult {
  monthly: number;
  setup: number;
  termMonths: number;
  termDiscount: number;
  tierMultiplier: number;
  totalYear: number;
  reference: string;
}

export interface JourneyAnswer {
  goal: 'leads' | 'ecommerce' | 'awareness' | 'growth';
  stage: 'startup' | 'scaleup' | 'enterprise';
  budget: number; // monthly marketing budget, EUR
}

export interface JourneyPlan {
  title: string;
  summary: string;
  phases: { name: string; weeks: string; focus: string[] }[];
  services: string[];
  investment: string;
}

export interface ProposalData {
  client: string;
  company: string;
  email: string;
  goal: string;
  budget: string;
  services: string[];
  monthly: number;
  setup: number;
  timeline: string;
  notes: string;
  reference: string;
  date: string;
}
