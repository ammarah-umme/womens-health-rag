import { runAgent } from "@/lib/agent";
import { allowRequest, clientKey } from "@/lib/rate-limit";
import type { ChatTurn } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!allowRequest(clientKey(request))) {
    return Response.json(
      { error: "Too many questions in a short time. Please wait a minute and try again." },
      { status: 429 },
    );
  }

  let body: { message?: unknown; history?: unknown };
  try {
    body = (await request.json()) as { message?: unknown; history?: unknown };
  } catch {
    return Response.json({ error: "Send a JSON body with a message." }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (message.length < 2) {
    return Response.json({ error: "Ask a question in a short sentence." }, { status: 400 });
  }
  if (message.length > 1000) {
    return Response.json({ error: "Please keep the question under 1,000 characters." }, { status: 400 });
  }

  const history = sanitizeHistory(body.history);
  const result = await runAgent(message, history);
  return Response.json(result, {
    headers: { "cache-control": "no-store" },
  });
}

function sanitizeHistory(value: unknown): ChatTurn[] {
  if (!Array.isArray(value)) return [];
  const turns: ChatTurn[] = [];
  for (const item of value.slice(-6)) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role === "user" || role === "assistant") && typeof content === "string") {
      turns.push({ role, content: content.slice(0, 1000) });
    }
  }
  return turns;
}
