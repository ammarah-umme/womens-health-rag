import { getIndex } from "@/lib/index-store";
import { llmAvailable } from "@/lib/llm";

export const runtime = "nodejs";

export async function GET() {
  const index = getIndex();
  return Response.json({
    ok: true,
    documents: index.documentCount,
    chunks: index.chunkCount,
    builtAt: index.builtAt,
    embedder: index.embedder,
    generation: llmAvailable() ? "llm" : "extractive",
  });
}
