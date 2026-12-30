export type SourceOrg =
  | "MedlinePlus"
  | "CDC"
  | "Office on Women's Health"
  | "NICHD"
  | "National Cancer Institute"
  | "NIMH";

export interface IndexedChunk {
  id: string;
  docId: string;
  title: string;
  heading: string;
  url: string;
  source: SourceOrg;
  org: string;
  text: string;
  embedding: number[];
}

export interface KnowledgeIndex {
  builtAt: string;
  embedder: string;
  dims: number;
  chunkCount: number;
  documentCount: number;
  avgdl: number;
  idf: Record<string, number>;
  documents: {
    id: string;
    title: string;
    url: string;
    source: SourceOrg;
    org: string;
  }[];
  chunks: IndexedChunk[];
}

export interface RetrievedChunk {
  chunk: IndexedChunk;
  score: number;
  bm25: number;
  vector: number;
}

export interface Citation {
  n: number;
  chunkId: string;
}

export interface SourceCard {
  n: number;
  chunkId: string;
  title: string;
  heading: string;
  url: string;
  source: SourceOrg;
  org: string;
  excerpt: string;
}

export interface AgentTrace {
  safety: string;
  intent: string;
  queries: string[];
  retrieved: { id: string; title: string; source: SourceOrg; score: number }[];
  rerank: string;
  selfCheck: { supported: boolean; note: string };
  generator: "llm" | "extractive" | "tool" | "safety";
}

export interface EmergencyPayload {
  title: string;
  summary: string;
  actions: string[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatResponse {
  kind: "answer" | "emergency" | "abstain" | "tool";
  answer: string;
  citations: Citation[];
  sources: SourceCard[];
  disclaimer: string;
  mode: "generated" | "extractive" | "none";
  trace: AgentTrace;
  emergency?: EmergencyPayload;
  followUps: string[];
}

export const DISCLAIMER =
  "Willow is an educational tool, not a clinician. It does not diagnose, prescribe, or replace care from a qualified health professional. If you think you may be having an emergency, call your local emergency number.";
