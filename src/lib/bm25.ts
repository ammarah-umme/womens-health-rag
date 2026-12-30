import { tokenize } from "./text";

export interface Bm25Doc {
  id: string;
  tokens: string[];
  tf: Map<string, number>;
}

export function prepareDoc(id: string, text: string): Bm25Doc {
  const tokens = tokenize(text);
  const tf = new Map<string, number>();
  for (const token of tokens) tf.set(token, (tf.get(token) ?? 0) + 1);
  return { id, tokens, tf };
}

export function documentFrequency(docs: Bm25Doc[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const doc of docs) {
    for (const token of doc.tf.keys()) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }
  return df;
}

export function bm25Score(
  queryTokens: string[],
  doc: Bm25Doc,
  df: Map<string, number>,
  docCount: number,
  avgdl: number,
  k1 = 1.4,
  b = 0.75,
): number {
  if (queryTokens.length === 0 || doc.tokens.length === 0) return 0;
  const uniqueQuery = [...new Set(queryTokens)];
  let score = 0;
  const dl = doc.tokens.length;
  for (const token of uniqueQuery) {
    const freq = doc.tf.get(token) ?? 0;
    if (freq === 0) continue;
    const docsWithTerm = df.get(token) ?? 0;
    const idf = Math.log(1 + (docCount - docsWithTerm + 0.5) / (docsWithTerm + 0.5));
    const denom = freq + k1 * (1 - b + b * (dl / (avgdl || 1)));
    score += idf * ((freq * (k1 + 1)) / denom);
  }
  return score;
}
