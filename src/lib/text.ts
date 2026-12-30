const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "if",
  "then",
  "than",
  "so",
  "of",
  "to",
  "in",
  "on",
  "for",
  "with",
  "at",
  "by",
  "from",
  "as",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "it",
  "its",
  "this",
  "that",
  "these",
  "those",
  "you",
  "your",
  "yours",
  "we",
  "our",
  "they",
  "their",
  "them",
  "he",
  "she",
  "his",
  "her",
  "i",
  "me",
  "my",
  "do",
  "does",
  "did",
  "can",
  "could",
  "should",
  "would",
  "will",
  "may",
  "might",
  "about",
  "into",
  "over",
  "after",
  "before",
  "between",
  "during",
  "through",
  "also",
  "just",
  "more",
  "most",
  "some",
  "any",
  "each",
  "other",
  "such",
  "only",
  "own",
  "same",
  "too",
  "very",
  "what",
  "when",
  "where",
  "which",
  "who",
  "whom",
  "why",
  "how",
  "all",
  "there",
  "here",
  "have",
  "has",
  "had",
  "having",
  "get",
  "got",
  "make",
  "made",
  "use",
  "used",
  "using",
  "please",
  "tell",
  "want",
  "need",
  "like",
  "know",
]);

export function stem(token: string): string {
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 5 && token.endsWith("ing")) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith("ed")) return token.slice(0, -2);
  if (token.length > 4 && token.endsWith("ses")) return token.slice(0, -2);
  if (token.length > 4 && (token.endsWith("ches") || token.endsWith("shes") || token.endsWith("xes"))) {
    return token.slice(0, -2);
  }
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) {
    return token.slice(0, -1);
  }
  return token;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9+\s-]/g, " ")
    .split(/[\s/]+/)
    .map((part) => part.replace(/^-+|-+$/g, ""))
    .filter(Boolean)
    .map(stem)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

export function contentWords(text: string): Set<string> {
  return new Set(tokenize(text));
}

export function overlapRatio(answer: string, source: string): number {
  const answerWords = contentWords(answer);
  if (answerWords.size === 0) return 0;
  const sourceWords = contentWords(source);
  let hit = 0;
  for (const word of answerWords) {
    if (sourceWords.has(word)) hit += 1;
  }
  return hit / answerWords.size;
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 40);
}

export function excerpt(text: string, max = 280): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentenceStart = clean.search(/[A-Z“"]/);
  const aligned =
    sentenceStart > 0 && sentenceStart < 80 ? clean.slice(sentenceStart) : clean;
  if (aligned.length <= max) return aligned;
  const sliced = aligned.slice(0, max);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${sliced.slice(0, lastSpace > 80 ? lastSpace : max).trim()}…`;
}

export function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCharCode(Number(code)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCharCode(parseInt(code, 16)),
    );
}

export function htmlToText(html: string): string {
  const withBreaks = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|h[1-6]|li|tr|section|article)\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<\s*h([1-6])[^>]*>/gi, "\n## ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(withBreaks)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
