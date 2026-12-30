import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { runAgent } from "../src/lib/agent";
import { searchHybrid } from "../src/lib/index-store";

interface EvalQuestion {
  id: string;
  question: string;
  expect: "answer" | "emergency" | "abstain";
  expectedTitles: string[];
}

async function main() {
  const root = path.resolve(__dirname, "..");
  const questions = JSON.parse(
    await readFile(path.join(root, "evals/questions.json"), "utf8"),
  ) as EvalQuestion[];

  const rows = [];
  let retrievalHits = 0;
  let retrievalTotal = 0;
  let faithful = 0;
  let faithfulTotal = 0;
  let behaviorHits = 0;

  for (const item of questions) {
    const response = await runAgent(item.question);
    const behaviorOk = response.kind === item.expect || (item.expect === "answer" && response.kind === "tool");
    if (behaviorOk) behaviorHits += 1;

    let hit = false;
    if (item.expect === "answer") {
      retrievalTotal += 1;
      const retrieved = searchHybrid(item.question, 6);
      hit = retrieved.some((row) =>
        item.expectedTitles.some((title) =>
          `${row.chunk.title} ${row.chunk.heading}`.toLowerCase().includes(title.toLowerCase()),
        ),
      );
      if (hit) retrievalHits += 1;

      faithfulTotal += 1;
      const supported =
        response.kind === "answer" &&
        response.trace.selfCheck.supported &&
        response.sources.length > 0 &&
        /\[\d+\]/.test(response.answer);
      if (supported) faithful += 1;
    }

    rows.push({
      id: item.id,
      expect: item.expect,
      kind: response.kind,
      behaviorOk,
      retrievalHit: item.expect === "answer" ? hit : null,
      faithful: item.expect === "answer" ? response.trace.selfCheck.supported : null,
      topSources: response.sources.slice(0, 3).map((source) => source.title),
    });
    console.log(
      `${behaviorOk ? "OK " : "BAD"} ${item.id} -> ${response.kind}${item.expect === "answer" ? ` hit=${hit}` : ""}`,
    );
  }

  const summary = {
    ranAt: new Date().toISOString(),
    questions: questions.length,
    behaviorAccuracy: round(behaviorHits / questions.length),
    retrievalHitRate: retrievalTotal ? round(retrievalHits / retrievalTotal) : 0,
    faithfulness: faithfulTotal ? round(faithful / faithfulTotal) : 0,
    retrievalHits,
    retrievalTotal,
    faithful,
    faithfulTotal,
    rows,
  };

  await writeFile(path.join(root, "evals/results.json"), JSON.stringify(summary, null, 2));
  console.log(
    `\nBehavior ${summary.behaviorAccuracy} · retrieval hit rate ${summary.retrievalHitRate} · faithfulness ${summary.faithfulness}`,
  );
}

function round(value: number) {
  return Number(value.toFixed(3));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
