import indexJson from "../data/index.json";
import { bm25Score, documentFrequency, prepareDoc, type Bm25Doc } from "./bm25";
import { cosine, embedText } from "./embed";
import { tokenize } from "./text";
import type { IndexedChunk, KnowledgeIndex, RetrievedChunk } from "./types";

const index = indexJson as KnowledgeIndex;

interface PreparedIndex {
  index: KnowledgeIndex;
  docs: Bm25Doc[];
  df: Map<string, number>;
  byId: Map<string, IndexedChunk>;
}

let prepared: PreparedIndex | null = null;

export function getIndex(): KnowledgeIndex {
  return index;
}

export function getPrepared(): PreparedIndex {
  if (prepared) return prepared;
  const docs = index.chunks.map((chunk) =>
    prepareDoc(chunk.id, `${chunk.title} ${chunk.heading} ${chunk.text}`),
  );
  prepared = {
    index,
    docs,
    df: documentFrequency(docs),
    byId: new Map(index.chunks.map((chunk) => [chunk.id, chunk])),
  };
  return prepared;
}

export function searchHybrid(query: string, limit = 8): RetrievedChunk[] {
  const store = getPrepared();
  const queryTokens = tokenize(query);
  const queryVec = embedText(query, store.index.idf, store.index.dims);

  const scored = store.index.chunks.map((chunk, i) => {
    const bm25 = bm25Score(
      queryTokens,
      store.docs[i],
      store.df,
      store.docs.length,
      store.index.avgdl,
    );
    const vector = cosine(queryVec, chunk.embedding);
    return { chunk, bm25, vector, score: 0 };
  });

  const bm25Rank = [...scored].sort((a, b) => b.bm25 - a.bm25).slice(0, 30);
  const vectorRank = [...scored].sort((a, b) => b.vector - a.vector).slice(0, 30);

  const fused = new Map<string, RetrievedChunk>();
  const addRank = (rows: typeof scored, weight: number) => {
    rows.forEach((row, rank) => {
      const rrf = weight / (60 + rank + 1);
      const existing = fused.get(row.chunk.id);
      if (existing) {
        existing.score += rrf;
      } else {
        fused.set(row.chunk.id, {
          chunk: row.chunk,
          bm25: row.bm25,
          vector: row.vector,
          score: rrf,
        });
      }
    });
  };
  addRank(bm25Rank, 1.15);
  addRank(vectorRank, 1);

  const titleTokens = new Set(queryTokens);
  const ranked = [...fused.values()].map((row) => {
    const titleHit = tokenize(row.chunk.title).filter((token) => titleTokens.has(token)).length;
    const headingHit = tokenize(row.chunk.heading).filter((token) => titleTokens.has(token)).length;
    return {
      ...row,
      score: row.score + titleHit * 0.012 + headingHit * 0.006,
    };
  });

  ranked.sort((a, b) => b.score - a.score);
  return diversify(ranked, limit);
}

export function searchMany(queries: string[], limit = 8): RetrievedChunk[] {
  const merged = new Map<string, RetrievedChunk>();
  for (const query of queries) {
    const hits = searchHybrid(query, Math.max(limit, 8));
    hits.forEach((hit, rank) => {
      const existing = merged.get(hit.chunk.id);
      const bonus = 1 / (rank + 1);
      if (existing) {
        existing.score += hit.score + bonus * 0.01;
        existing.bm25 = Math.max(existing.bm25, hit.bm25);
        existing.vector = Math.max(existing.vector, hit.vector);
      } else {
        merged.set(hit.chunk.id, { ...hit, score: hit.score + bonus * 0.01 });
      }
    });
  }
  return diversify(
    [...merged.values()].sort((a, b) => b.score - a.score),
    limit,
  );
}

function diversify(rows: RetrievedChunk[], limit: number): RetrievedChunk[] {
  const perDoc = new Map<string, number>();
  const kept: RetrievedChunk[] = [];
  for (const row of rows) {
    const count = perDoc.get(row.chunk.docId) ?? 0;
    if (count >= 2) continue;
    perDoc.set(row.chunk.docId, count + 1);
    kept.push(row);
    if (kept.length >= limit) break;
  }
  return kept;
}

export function getChunk(id: string): IndexedChunk | undefined {
  return getPrepared().byId.get(id);
}
