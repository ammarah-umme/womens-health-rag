import { describe, expect, it } from "vitest";
import { searchHybrid } from "../src/lib/index-store";
import { chunkDocument } from "../src/lib/chunk";
import { bm25Score, documentFrequency, prepareDoc } from "../src/lib/bm25";

describe("chunking", () => {
  it("keeps headings with passage text", () => {
    const chunks = chunkDocument(
      "## Symptoms\n\nIrregular periods and acne can be signs that deserve a clinical visit. ".repeat(8),
      "PCOS",
    );
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0].heading).toBe("Symptoms");
  });
});

describe("bm25", () => {
  it("ranks the matching passage above an unrelated one", () => {
    const docs = [
      prepareDoc("a", "Polycystic ovary syndrome can cause irregular periods and infertility."),
      prepareDoc("b", "A mammogram is an x-ray used in breast cancer screening."),
    ];
    const df = documentFrequency(docs);
    const query = ["polycystic", "ovary", "period"];
    const a = bm25Score(query, docs[0], df, docs.length, 8);
    const b = bm25Score(query, docs[1], df, docs.length, 8);
    expect(a).toBeGreaterThan(b);
  });
});

describe("hybrid retrieval", () => {
  it("finds PCOS passages for a PCOS question", () => {
    const hits = searchHybrid("What are common symptoms of PCOS?", 6);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((hit) => /polycystic|pcos/i.test(hit.chunk.title))).toBe(true);
    expect(hits[0].chunk.url.startsWith("https://")).toBe(true);
  });

  it("finds cervical screening guidance", () => {
    const hits = searchHybrid("When should cervical cancer screening start?", 6);
    expect(hits.some((hit) => /cervical/i.test(`${hit.chunk.title} ${hit.chunk.text}`))).toBe(true);
  });
});
