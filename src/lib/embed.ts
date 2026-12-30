import { tokenize } from "./text";

export const EMBED_DIMS = 256;
export const EMBEDDER_ID = "local-hash-v1";

function fnv1a(input: string, seed: number): number {
  let hash = 0x811c9dc5 ^ seed;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function features(tokens: string[]): string[] {
  const grams = [...tokens];
  for (let i = 0; i < tokens.length - 1; i += 1) {
    grams.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return grams;
}

export function embedText(
  text: string,
  idf: Record<string, number>,
  dims = EMBED_DIMS,
): number[] {
  const tokens = tokenize(text);
  const vector = new Float64Array(dims);
  for (const gram of features(tokens)) {
    const weight = gram.includes("_")
      ? 0.65
      : (idf[gram] ?? 1);
    const index = fnv1a(gram, 0) % dims;
    const sign = (fnv1a(gram, 1) & 1) === 0 ? 1 : -1;
    vector[index] += sign * weight;
  }
  let norm = 0;
  for (let i = 0; i < dims; i += 1) norm += vector[i] * vector[i];
  norm = Math.sqrt(norm) || 1;
  return Array.from(vector, (value) => Number((value / norm).toFixed(6)));
}

export function cosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i += 1) dot += a[i] * b[i];
  return dot;
}

export function buildIdf(documents: string[]): Record<string, number> {
  const df = new Map<string, number>();
  for (const document of documents) {
    const unique = new Set(tokenize(document));
    for (const token of unique) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }
  const n = Math.max(documents.length, 1);
  const idf: Record<string, number> = {};
  for (const [token, count] of df) {
    idf[token] = Number((Math.log(1 + (n - count + 0.5) / (count + 0.5)) + 1).toFixed(5));
  }
  return idf;
}
