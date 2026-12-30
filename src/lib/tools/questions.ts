import { searchHybrid } from "../index-store";
import { excerpt, splitSentences } from "../text";

export interface DoctorQuestions {
  topic: string;
  questions: string[];
  sources: { title: string; url: string; excerpt: string }[];
}

const TEMPLATES = [
  "What could be causing these symptoms, and what else should we rule out?",
  "Which tests or screenings do you recommend, and why?",
  "What results would be normal, and when should I come back?",
  "What treatment options exist, including benefits and side effects?",
  "What symptoms mean I should seek care sooner?",
  "How might this affect fertility, pregnancy, bone health, or heart health?",
  "Are there lifestyle steps that are safe for me to try?",
  "Should I see a specialist, and what should I bring to that visit?",
];

export function buildDoctorQuestions(topic: string): DoctorQuestions {
  const clean = topic.trim().slice(0, 180) || "women's health visit";
  const hits = searchHybrid(clean, 4);
  const questions = [...TEMPLATES];

  const specifics: string[] = [];
  for (const hit of hits) {
    const sentence = splitSentences(hit.chunk.text)[0];
    if (!sentence) continue;
    specifics.push(
      `Your sources mention ${hit.chunk.title.toLowerCase()}. Can we talk about how that applies to me?`,
    );
  }

  const merged = [...specifics.slice(0, 2), ...questions].slice(0, 8);
  return {
    topic: clean,
    questions: merged,
    sources: hits.map((hit) => ({
      title: hit.chunk.title,
      url: hit.chunk.url,
      excerpt: excerpt(hit.chunk.text, 180),
    })),
  };
}
