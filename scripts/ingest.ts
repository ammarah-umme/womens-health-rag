import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { load as loadHtml } from "cheerio";
import { XMLParser } from "fast-xml-parser";
import { chunkDocument } from "../src/lib/chunk";
import { buildIdf, embedText, EMBED_DIMS, EMBEDDER_ID } from "../src/lib/embed";
import { tokenize } from "../src/lib/text";
import { htmlToText, normalizeWhitespace } from "../src/lib/text";
import type { KnowledgeIndex, SourceOrg } from "../src/lib/types";

const ROOT = path.resolve(__dirname, "..");
const USER_AGENT =
  "WillowHealthRAG/1.0 (educational open-source project; respectful crawler)";

const WOMEN_GROUPS = new Set([
  "Women",
  "Pregnancy and Reproduction",
  "Female Reproductive System",
]);

const EXTRA_MEDLINE_TITLES = new Set(
  [
    "Depression",
    "Anxiety",
    "Suicide",
    "Mental Health",
    "How to Improve Mental Health",
    "Eating Disorders",
    "Stress",
    "Post-Traumatic Stress Disorder",
    "Anemia",
    "Bone Density",
    "Calcium",
    "Iron",
    "Folic Acid",
    "Vitamin D",
    "Vitamin D Deficiency",
    "Nutrition",
    "Urinary Tract Infections",
    "Thyroid Diseases",
    "Hypothyroidism",
    "Hyperthyroidism",
    "Migraine",
    "Health Screening",
  ].map((title) => title.toLowerCase()),
);

const SKIP_MEDLINE_TITLES = new Set(
  ["Vasectomy", "Male Breast Cancer", "Male Infertility", "Anatomy"].map((title) =>
    title.toLowerCase(),
  ),
);

interface SourceDoc {
  id: string;
  title: string;
  url: string;
  source: SourceOrg;
  org: string;
  text: string;
}

interface PageSpec {
  url: string;
  source: SourceOrg;
  org: string;
  topic: string;
}

async function main() {
  const docs: SourceDoc[] = [];
  const failures: string[] = [];

  console.log("Fetching MedlinePlus health topic XML…");
  const medline = await loadMedlinePlus();
  docs.push(...medline);
  console.log(`MedlinePlus topics kept: ${medline.length}`);

  const catalog = JSON.parse(
    await readFile(path.join(ROOT, "data/sources.json"), "utf8"),
  ) as { pages: PageSpec[] };

  for (const page of catalog.pages) {
    try {
      const doc = await fetchPage(page);
      if (doc.text.length < 400) {
        failures.push(`${page.url} (too little text: ${doc.text.length})`);
        continue;
      }
      docs.push(doc);
      console.log(`OK  ${page.source}: ${doc.title}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${page.url} (${message})`);
      console.warn(`SKIP ${page.url}: ${message}`);
    }
    await sleep(250);
  }

  const chunks: {
    id: string;
    docId: string;
    title: string;
    heading: string;
    url: string;
    source: SourceOrg;
    org: string;
    text: string;
    embedding: number[];
  }[] = [];
  for (const doc of docs) {
    const pieces = chunkDocument(doc.text, doc.title);
    pieces.forEach((piece, index) => {
      chunks.push({
        id: `${doc.id}-${index}`,
        docId: doc.id,
        title: doc.title,
        heading: piece.heading,
        url: doc.url,
        source: doc.source,
        org: doc.org,
        text: piece.text,
        embedding: [] as number[],
      });
    });
  }

  if (chunks.length < 50) {
    throw new Error(`Index too small (${chunks.length} chunks). Refusing to write.`);
  }

  const idf = buildIdf(chunks.map((chunk) => `${chunk.title} ${chunk.heading} ${chunk.text}`));
  for (const chunk of chunks) {
    chunk.embedding = embedText(
      `${chunk.title}. ${chunk.heading}. ${chunk.text}`,
      idf,
    );
  }

  const avgdl =
    chunks.reduce((sum, chunk) => sum + tokenize(chunk.text).length, 0) /
    chunks.length;

  const index: KnowledgeIndex = {
    builtAt: new Date().toISOString(),
    embedder: EMBEDDER_ID,
    dims: EMBED_DIMS,
    chunkCount: chunks.length,
    documentCount: docs.length,
    avgdl: Number(avgdl.toFixed(3)),
    idf,
    documents: docs.map((doc) => ({
      id: doc.id,
      title: doc.title,
      url: doc.url,
      source: doc.source,
      org: doc.org,
    })),
    chunks,
  };

  const outDir = path.join(ROOT, "src/data");
  await mkdir(outDir, { recursive: true });
  const outFile = path.join(outDir, "index.json");
  await writeFile(outFile, JSON.stringify(index));
  await writeFile(
    path.join(outDir, "index-meta.json"),
    JSON.stringify(
      {
        builtAt: index.builtAt,
        embedder: index.embedder,
        chunkCount: index.chunkCount,
        documentCount: index.documentCount,
        sources: countBy(docs.map((doc) => doc.source)),
        failures,
      },
      null,
      2,
    ),
  );

  console.log(
    `Wrote ${index.chunkCount} chunks from ${index.documentCount} documents to src/data/index.json`,
  );
  if (failures.length) {
    console.log(`Skipped ${failures.length} pages:`);
    for (const failure of failures) console.log(`  - ${failure}`);
  }
}

async function loadMedlinePlus(): Promise<SourceDoc[]> {
  const xml = await downloadMedlineXml();
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    textNodeName: "text",
    isArray: (name) =>
      ["health-topic", "group", "also-called", "see-reference"].includes(name),
  });
  const parsed = parser.parse(xml) as {
    "health-topics": { "health-topic": MedlineTopic[] };
  };
  const topics = parsed["health-topics"]["health-topic"] ?? [];
  const docs: SourceDoc[] = [];

  for (const topic of topics) {
    if ((topic.language ?? "") !== "English") continue;
    const title = String(topic.title ?? "").trim();
    if (!title || SKIP_MEDLINE_TITLES.has(title.toLowerCase())) continue;
    const groups = asArray(topic.group).map((group) =>
      typeof group === "string" ? group : String((group as { text?: string })?.text ?? group ?? ""),
    );
    const inWomenGroup = groups.some((group) => WOMEN_GROUPS.has(group));
    const extra = EXTRA_MEDLINE_TITLES.has(title.toLowerCase());
    if (!inWomenGroup && !extra) continue;

    const summaryHtml = summaryToHtml(topic["full-summary"]);
    const text = htmlToText(summaryHtml);
    if (text.length < 280) continue;

    const also = asArray(topic["also-called"])
      .map((item) => (typeof item === "string" ? item : String((item as { text?: string })?.text ?? "")))
      .filter(Boolean);
    const aliasLine = also.length ? `Also called: ${also.join(", ")}.\n\n` : "";

    docs.push({
      id: `medlineplus-${topic.id}`,
      title,
      url: String(topic.url),
      source: "MedlinePlus",
      org: "National Library of Medicine",
      text: `${aliasLine}${text}`,
    });
  }
  return docs;
}

interface MedlineTopic {
  id?: string;
  title?: string;
  url?: string;
  language?: string;
  group?: unknown;
  "also-called"?: unknown;
  "full-summary"?: unknown;
}

async function downloadMedlineXml(): Promise<string> {
  const dates = recentDates(12);
  for (const date of dates) {
    const url = `https://medlineplus.gov/xml/mplus_topics_compressed_${date}.zip`;
    const response = await fetch(url, { headers: { "user-agent": USER_AGENT } });
    if (!response.ok) continue;
    const buffer = Buffer.from(await response.arrayBuffer());
    const xml = await unzipFirstXml(buffer);
    if (xml) {
      console.log(`Downloaded ${url}`);
      return xml;
    }
  }
  throw new Error("Could not download a recent MedlinePlus health topic XML file.");
}

async function unzipFirstXml(buffer: Buffer): Promise<string | null> {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const { mkdtemp, readdir, readFile: read } = await import("node:fs/promises");
  const os = await import("node:os");
  const execFileAsync = promisify(execFile);
  const dir = await mkdtemp(path.join(os.tmpdir(), "willow-mplus-"));
  const zipPath = path.join(dir, "topics.zip");
  await writeFile(zipPath, buffer);
  await execFileAsync("unzip", ["-o", "-q", zipPath, "-d", dir]);
  const files = await readdir(dir);
  const xmlName = files.find((file) => file.endsWith(".xml"));
  if (!xmlName) return null;
  return read(path.join(dir, xmlName), "utf8");
}

async function fetchPage(page: PageSpec): Promise<SourceDoc> {
  const response = await fetch(page.url, {
    headers: {
      "user-agent": USER_AGENT,
      accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const html = await response.text();
  const extracted = extractMainText(html);
  const title = extracted.title || page.topic;
  return {
    id: slugId(page.source, page.url),
    title,
    url: page.url,
    source: page.source,
    org: page.org,
    text: extracted.text,
  };
}

function extractMainText(html: string): { title: string; text: string } {
  const $ = loadHtml(html);
  $("script, style, noscript, svg, iframe, form, nav, footer, header").remove();
  $("[role='navigation'], .breadcrumb, .usa-breadcrumb, aside").remove();
  const title =
    normalizeWhitespace($("h1").first().text()) ||
    normalizeWhitespace($("title").first().text());

  const main = $("main").first();
  const root = main.length ? main : $("article").first().length ? $("article").first() : $("body");
  root
    .find(
      "aside, nav, .share, .social, .breadcrumb, .usa-breadcrumb, .social-share, [class*='social'], [class*='share']",
    )
    .remove();

  const blocks: string[] = [];
  root.find("h1, h2, h3, h4, p, li").each((_, element) => {
    const tag = element.tagName?.toLowerCase?.() ?? "";
    const text = normalizeWhitespace($(element).text());
    if (!text || text.length < 2) return;
    if (isChromeText(text)) return;
    if (tag.startsWith("h") && tag !== "h1") {
      if (/^(breadcrumb|related links|on this page|page contents)$/i.test(text)) return;
      blocks.push(`## ${text}`);
    } else if (tag === "li") {
      blocks.push(`• ${text}`);
    } else if (tag !== "h1") {
      blocks.push(text);
    }
  });

  const text = blocks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
  return { title, text };
}

function isChromeText(text: string): boolean {
  return /^(skip to|share|print|subscribe|sign up|download pdf|en español|instagram|facebook|twitter|youtube|linkedin|email this page)\b/i.test(
    text,
  ) || /^credit:\s/i.test(text);
}

function summaryToHtml(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && value && "text" in value) {
    return String((value as { text: unknown }).text ?? "");
  }
  return String(value);
}

function asArray(value: unknown): unknown[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function slugId(source: string, url: string): string {
  const slug = url
    .replace(/^https?:\/\//, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return `${source.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${slug}`.slice(0, 120);
}

function recentDates(days: number): string[] {
  const dates: string[] = [];
  const now = new Date();
  for (let i = 0; i < days; i += 1) {
    const date = new Date(now);
    date.setUTCDate(now.getUTCDate() - i);
    const yyyy = date.getUTCFullYear();
    const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(date.getUTCDate()).padStart(2, "0");
    dates.push(`${yyyy}-${mm}-${dd}`);
  }
  return dates;
}

function countBy(values: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
  return counts;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
