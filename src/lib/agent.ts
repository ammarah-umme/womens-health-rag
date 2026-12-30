import { rewriteQueries, expandQuery } from "./expand";
import { getIndex, searchMany } from "./index-store";
import { completeJson, llmAvailable } from "./llm";
import { assessSafety, looksLikeDiagnosisRequest } from "./safety";
import { excerpt, overlapRatio, splitSentences, tokenize } from "./text";
import { estimateCycle } from "./tools/cycle";
import { buildDoctorQuestions } from "./tools/questions";
import { lookupScreening } from "./tools/screening";
import {
  DISCLAIMER,
  type ChatResponse,
  type ChatTurn,
  type RetrievedChunk,
  type SourceCard,
} from "./types";

const MIN_RETRIEVAL = 0.012;

export async function runAgent(
  message: string,
  history: ChatTurn[] = [],
): Promise<ChatResponse> {
  const question = message.trim().slice(0, 1000);
  const safety = assessSafety(question);
  if (safety.emergency && safety.payload) {
    return {
      kind: "emergency",
      answer: `${safety.payload.title}. ${safety.payload.summary}`,
      citations: [],
      sources: [],
      disclaimer: DISCLAIMER,
      mode: "none",
      emergency: safety.payload,
      followUps: [],
      trace: {
        safety: safety.reason,
        intent: "emergency",
        queries: [],
        retrieved: [],
        rerank: "skipped",
        selfCheck: { supported: true, note: "Emergency path does not generate a clinical answer." },
        generator: "safety",
      },
    };
  }

  const tool = detectTool(question);
  if (tool) return tool;

  const historyText = history
    .filter((turn) => turn.role === "user")
    .map((turn) => turn.content)
    .slice(-3);

  let queries = rewriteQueries(question, historyText);
  if (llmAvailable()) {
    const rewritten = await rewriteWithLlm(question, history);
    if (rewritten?.length) queries = rewritten;
  }

  let retrieved = searchMany(queries, 10);
  if (llmAvailable() && retrieved.length > 0) {
    const reranked = await rerankWithLlm(question, retrieved);
    if (reranked) retrieved = reranked;
  } else {
    retrieved = heuristicRerank(question, retrieved).slice(0, 6);
  }
  retrieved = retrieved.slice(0, 6);

  const relevance = queryRelevance(question, retrieved);
  const weak =
    retrieved.length === 0 ||
    (retrieved[0].bm25 < 1.2 && retrieved[0].vector < 0.18) ||
    relevance.coverage < 0.45 ||
    relevance.unknownDistinctive >= 2 ||
    !relevance.topicAnchored;

  if (weak || retrieved[0].score < MIN_RETRIEVAL) {
    return abstain(
      question,
      queries,
      retrieved,
      "The knowledge base did not contain passages that clearly support an answer.",
    );
  }

  const sources = toSourceCards(retrieved);
  let answer: string;
  let mode: ChatResponse["mode"] = "extractive";
  let generator: ChatResponse["trace"]["generator"] = "extractive";

  if (llmAvailable()) {
    const generated = await generateWithLlm(question, history, sources, retrieved);
    if (generated) {
      answer = generated;
      mode = "generated";
      generator = "llm";
    } else {
      answer = extractiveAnswer(question, retrieved);
    }
  } else {
    answer = extractiveAnswer(question, retrieved);
  }

  if (looksLikeDiagnosisRequest(question)) {
    answer = `I can't diagnose or recommend a personal treatment. Here is what the public sources say.\n\n${answer}`;
  }

  let check = faithfulnessCheck(answer, retrieved);
  if (!check.supported && llmAvailable() && mode === "generated") {
    const retry = await generateWithLlm(question, history, sources, retrieved, true);
    if (retry) {
      const retryCheck = faithfulnessCheck(retry, retrieved);
      if (retryCheck.supported) {
        answer = retry;
        check = retryCheck;
      }
    }
  }

  if (!check.supported) {
    return abstain(
      question,
      queries,
      retrieved,
      check.note || "The draft answer was not clearly supported by the retrieved sources.",
    );
  }

  return {
    kind: "answer",
    answer,
    citations: sources.map((source) => ({ n: source.n, chunkId: source.chunkId })),
    sources,
    disclaimer: DISCLAIMER,
    mode,
    followUps: followUpsFor(retrieved),
    trace: {
      safety: safety.reason,
      intent: "health-question",
      queries,
      retrieved: retrieved.map((row) => ({
        id: row.chunk.id,
        title: row.chunk.title,
        source: row.chunk.source,
        score: Number(row.score.toFixed(4)),
      })),
      rerank: llmAvailable() ? "llm-or-heuristic" : "heuristic",
      selfCheck: check,
      generator,
    },
  };
}

function detectTool(question: string): ChatResponse | null {
  const cycleMatch = question.match(
    /\b(?:cycle|ovulat|fertile|period calculator)\b/i,
  );
  const dateMatch = question.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  const lengthMatch = question.match(/\b(\d{2})\s*-?\s*day cycle\b/i);
  if (cycleMatch && dateMatch) {
    const result = estimateCycle({
      lastPeriodStart: dateMatch[1],
      cycleLength: lengthMatch ? Number(lengthMatch[1]) : 28,
    });
    if (result.ok) {
      const answer = [
        `Calendar estimate only — not birth control and not a diagnosis.`,
        `Last period start: ${result.lastPeriodStart}.`,
        `Estimated next period: ${result.nextPeriodStart}.`,
        `Estimated ovulation: ${result.estimatedOvulation}.`,
        `Estimated fertile window: ${result.fertileWindowStart} to ${result.fertileWindowEnd}.`,
        result.notes[1],
        `Source: ${result.source.title} (${result.source.url}).`,
      ].join(" ");
      return toolResponse("cycle-calculator", answer, result.source);
    }
  }

  const ageMatch = question.match(/\b(?:age|aged|i am|i'm)\s*(\d{2})\b/i);
  if (/\bscreening\b/i.test(question) && ageMatch) {
    const result = lookupScreening({ age: Number(ageMatch[1]) });
    if (result.ok) {
      const lines = result.items.map(
        (item) => `${item.name}: ${item.recommendation} (${item.sourceUrl})`,
      );
      return toolResponse(
        "screening-schedule",
        [`Screening notes for age ${result.age}.`, ...lines, ...result.notes].join(" "),
        {
          title: result.items[0].sourceTitle,
          url: result.items[0].sourceUrl,
        },
      );
    }
  }

  if (/\b(questions? to ask|ask my doctor|ask (my|the) clinician)\b/i.test(question)) {
    const topic = question.replace(/\b(what|which|questions?|should|i|ask|my|the|doctor|clinician|about)\b/gi, " ").trim();
    const built = buildDoctorQuestions(topic || question);
    const answer = [
      `Questions you could bring to a visit about ${built.topic}:`,
      ...built.questions.map((item, index) => `${index + 1}. ${item}`),
      "These are conversation starters, not a diagnosis or a treatment plan.",
    ].join("\n");
    const source = built.sources[0];
    return toolResponse(
      "doctor-questions",
      answer,
      source ? { title: source.title, url: source.url } : undefined,
    );
  }

  return null;
}

function toolResponse(
  intent: string,
  answer: string,
  source?: { title: string; url: string },
): ChatResponse {
  return {
    kind: "tool",
    answer,
    citations: [],
    sources: source
      ? [
          {
            n: 1,
            chunkId: "tool",
            title: source.title,
            heading: "Tool reference",
            url: source.url,
            source: source.url.includes("cdc.gov")
              ? "CDC"
              : source.url.includes("medlineplus.gov")
                ? "MedlinePlus"
                : "Office on Women's Health",
            org: "Public source",
            excerpt: "This tool points back to the public page it is based on.",
          },
        ]
      : [],
    disclaimer: DISCLAIMER,
    mode: "none",
    followUps: [],
    trace: {
      safety: "clear",
      intent,
      queries: [],
      retrieved: [],
      rerank: "skipped",
      selfCheck: { supported: true, note: "Tool output is rule-based and cites its reference page." },
      generator: "tool",
    },
  };
}

async function rewriteWithLlm(question: string, history: ChatTurn[]): Promise<string[] | null> {
  const result = await completeJson<{ queries?: string[] }>(
    "You rewrite women's health search queries. Return JSON {\"queries\": string[]} with 2 to 4 short search queries. Expand abbreviations such as PCOS. Do not answer the question.",
    JSON.stringify({ question, history: history.slice(-4) }),
  );
  const queries = result?.queries?.map((query) => expandQuery(query.trim())).filter(Boolean);
  return queries && queries.length > 0 ? queries.slice(0, 4) : null;
}

async function rerankWithLlm(
  question: string,
  retrieved: RetrievedChunk[],
): Promise<RetrievedChunk[] | null> {
  const result = await completeJson<{ order?: string[] }>(
    "Rank passages by how well they help answer the question. Return JSON {\"order\": string[]} using the passage ids, best first. Include only ids you were given.",
    JSON.stringify({
      question,
      passages: retrieved.map((row) => ({
        id: row.chunk.id,
        title: row.chunk.title,
        text: excerpt(row.chunk.text, 420),
      })),
    }),
  );
  if (!result?.order?.length) return null;
  const byId = new Map(retrieved.map((row) => [row.chunk.id, row]));
  const ordered: RetrievedChunk[] = [];
  for (const id of result.order) {
    const row = byId.get(id);
    if (row && !ordered.includes(row)) ordered.push(row);
  }
  for (const row of retrieved) {
    if (!ordered.includes(row)) ordered.push(row);
  }
  return ordered;
}

function heuristicRerank(question: string, retrieved: RetrievedChunk[]): RetrievedChunk[] {
  const queryTokens = new Set(tokenize(expandQuery(question)));
  return [...retrieved]
    .map((row) => {
      const textTokens = tokenize(`${row.chunk.title} ${row.chunk.heading} ${row.chunk.text}`);
      const overlap = textTokens.filter((token) => queryTokens.has(token)).length;
      return { ...row, score: row.score + overlap * 0.002 + row.bm25 * 0.001 };
    })
    .sort((a, b) => b.score - a.score);
}

async function generateWithLlm(
  question: string,
  history: ChatTurn[],
  sources: SourceCard[],
  retrieved: RetrievedChunk[],
  strict = false,
): Promise<string | null> {
  const result = await completeJson<{ answer?: string; abstain?: boolean }>(
    [
      "You are Willow, an educational women's health assistant.",
      "Answer only from the numbered sources. Cite every factual sentence with markers like [1].",
      "Do not diagnose, prescribe, or invent numbers, doses, or guidelines.",
      "If the sources do not support an answer, return JSON {\"abstain\": true, \"answer\": \"\"}.",
      "Otherwise return JSON {\"abstain\": false, \"answer\": \"...\"}.",
      "Use plain language. Mention when a clinician should be consulted.",
      strict ? "Be stricter: omit any sentence you cannot tie to a source." : "",
    ].join(" "),
    JSON.stringify({
      question,
      history: history.slice(-4),
      sources: sources.map((source) => ({
        n: source.n,
        title: source.title,
        url: source.url,
        text: retrieved[source.n - 1]?.chunk.text ?? source.excerpt,
      })),
    }),
  );
  if (!result || result.abstain || !result.answer?.trim()) return null;
  return result.answer.trim();
}

function extractiveAnswer(question: string, retrieved: RetrievedChunk[]): string {
  const queryTokens = new Set(tokenize(expandQuery(question)));
  const picked: { sentence: string; n: number }[] = [];

  retrieved.forEach((row, index) => {
    const sentences = splitSentences(row.chunk.text);
    const ranked = sentences
      .map((sentence) => ({
        sentence,
        score: tokenize(sentence).filter((token) => queryTokens.has(token)).length,
      }))
      .filter((item) => item.score > 0 && /^[A-Z0-9“"]/.test(item.sentence))
      .sort((a, b) => b.score - a.score);
    for (const item of ranked.slice(0, 2)) {
      if (picked.length >= 6) break;
      if (picked.some((existing) => existing.sentence === item.sentence)) continue;
      picked.push({ sentence: item.sentence, n: index + 1 });
    }
  });

  if (picked.length === 0) {
    retrieved.slice(0, 3).forEach((row, index) => {
      picked.push({ sentence: excerpt(row.chunk.text, 240), n: index + 1 });
    });
  }

  const lines = [
    "Here is what the public sources in Willow's library say. This is general information, not a diagnosis.",
    ...picked.map((item) => `${formatSentence(item.sentence)} [${item.n}]`),
    "If symptoms are new, severe, or worrying, contact a clinician. Sources are listed beside this answer.",
  ];
  return lines.join("\n\n");
}

function formatSentence(sentence: string): string {
  return sentence.replace(/\s*•\s*/g, " ").replace(/\s+/g, " ").trim();
}

function faithfulnessCheck(
  answer: string,
  retrieved: RetrievedChunk[],
): { supported: boolean; note: string } {
  const corpus = retrieved.map((row) => `${row.chunk.title} ${row.chunk.text}`).join(" ");
  const overlap = overlapRatio(answer, corpus);
  const cited = [...answer.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1]));
  const citationsValid = cited.every((n) => n >= 1 && n <= retrieved.length);
  if (!citationsValid) {
    return { supported: false, note: "The answer cited a source that was not retrieved." };
  }
  if (overlap < 0.28) {
    return {
      supported: false,
      note: `Answer wording overlapped retrieved sources at ${(overlap * 100).toFixed(0)}%, below the support threshold.`,
    };
  }
  return {
    supported: true,
    note: `Answer wording overlapped retrieved sources at ${(overlap * 100).toFixed(0)}%.`,
  };
}

function queryRelevance(
  question: string,
  retrieved: RetrievedChunk[],
): { coverage: number; unknownDistinctive: number; topicAnchored: boolean } {
  const queryTokens = [...new Set(tokenize(question))];
  const expanded = new Set(tokenize(expandQuery(question)));
  if (queryTokens.length === 0) {
    return { coverage: 0, unknownDistinctive: 0, topicAnchored: false };
  }
  const index = getIndex();
  const idf = index.idf;
  const corpus = new Set(
    retrieved.flatMap((row) => tokenize(`${row.chunk.title} ${row.chunk.heading} ${row.chunk.text}`)),
  );
  const titleTokens = new Set(index.documents.flatMap((doc) => tokenize(doc.title)));
  let hit = 0;
  let total = 0;
  let unknownDistinctive = 0;
  for (const token of queryTokens) {
    const known = token in idf;
    if (!known) unknownDistinctive += 1;
    const weight = Math.min(known ? idf[token] : 2.4, 2.4);
    total += weight;
    if (corpus.has(token)) hit += weight;
  }
  const topicAnchored = [...expanded].some((token) => titleTokens.has(token));
  return {
    coverage: total === 0 ? 0 : hit / total,
    unknownDistinctive,
    topicAnchored,
  };
}

function toSourceCards(retrieved: RetrievedChunk[]): SourceCard[] {
  return retrieved.map((row, index) => ({
    n: index + 1,
    chunkId: row.chunk.id,
    title: row.chunk.title,
    heading: row.chunk.heading,
    url: row.chunk.url,
    source: row.chunk.source,
    org: row.chunk.org,
    excerpt: excerpt(row.chunk.text, 260),
  }));
}

function followUpsFor(retrieved: RetrievedChunk[]): string[] {
  const titles = [...new Set(retrieved.map((row) => row.chunk.title.replace(/\s*\(.*\)\s*/g, "").trim()))]
    .filter(Boolean)
    .slice(0, 2);
  return titles.map((title) => `What should I ask a clinician about ${title.toLowerCase()}?`);
}

function abstain(
  question: string,
  queries: string[],
  retrieved: RetrievedChunk[],
  note: string,
): ChatResponse {
  return {
    kind: "abstain",
    answer:
      "I don't know from the sources in this library. I could not find public passages that clearly support an answer, so I won't guess. Try rephrasing with a condition name, or ask a clinician. You can also search MedlinePlus at https://medlineplus.gov.",
    citations: [],
    sources: [],
    disclaimer: DISCLAIMER,
    mode: "none",
    followUps: [
      "What are common symptoms of PCOS?",
      "When should I start cervical cancer screening?",
    ],
    trace: {
      safety: "clear",
      intent: "abstain",
      queries,
      retrieved: retrieved.map((row) => ({
        id: row.chunk.id,
        title: row.chunk.title,
        source: row.chunk.source,
        score: Number(row.score.toFixed(4)),
      })),
      rerank: "heuristic",
      selfCheck: { supported: false, note },
      generator: "extractive",
    },
  };
}
