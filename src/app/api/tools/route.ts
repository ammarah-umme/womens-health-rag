import { allowRequest, clientKey } from "@/lib/rate-limit";
import { estimateCycle } from "@/lib/tools/cycle";
import { buildDoctorQuestions } from "@/lib/tools/questions";
import { lookupScreening } from "@/lib/tools/screening";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!allowRequest(`tools:${clientKey(request)}`)) {
    return Response.json({ error: "Too many requests. Please wait a minute." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Send a JSON body." }, { status: 400 });
  }

  const tool = body.tool;
  if (tool === "cycle") {
    const result = estimateCycle({
      lastPeriodStart: String(body.lastPeriodStart ?? ""),
      cycleLength: Number(body.cycleLength),
      periodLength: body.periodLength == null ? undefined : Number(body.periodLength),
    });
    return Response.json(result, { status: result.ok ? 200 : 400 });
  }

  if (tool === "screening") {
    const result = lookupScreening({
      age: Number(body.age),
      higherRisk: Boolean(body.higherRisk),
    });
    return Response.json(result, { status: result.ok ? 200 : 400 });
  }

  if (tool === "questions") {
    const topic = typeof body.topic === "string" ? body.topic : "";
    if (topic.trim().length < 2) {
      return Response.json({ error: "Name a topic for the visit." }, { status: 400 });
    }
    return Response.json(buildDoctorQuestions(topic));
  }

  return Response.json({ error: "Unknown tool." }, { status: 400 });
}
