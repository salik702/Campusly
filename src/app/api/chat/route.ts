import { NextResponse } from "next/server";
import { z } from "zod";
import { loadCampusSafeAsync } from "@/lib/campus-store";
import {
  buildCampusKnowledge,
  COMPANION_SYSTEM_PROMPT,
  fallbackResponse,
} from "@/lib/companion";
import { searchDestinations } from "@/lib/search";
import { ChatRequestSchema, ChatResponseSchema, type ChatResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AI_TIMEOUT_MS = 18_000;
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
// Some Groq organisations block individual models; try these in order if the
// preferred model is not permitted or no longer exists.
const GROQ_FALLBACK_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"];
const DEFAULT_GROK_MODEL = "grok-4-fast-non-reasoning";

const AiReplySchema = z.object({
  reply: z.string().min(1).max(2000),
  destinationIds: z.array(z.string()).default([]),
  suggestedQuestions: z.array(z.string()).max(6).default([]),
});

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

interface ProviderConfig {
  name: "groq" | "grok";
  url: string;
  apiKey: string;
  /** Models to try in order; the first permitted one wins. */
  models: string[];
}

function resolveProvider(): ProviderConfig | null {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const configured = process.env.GROQ_MODEL?.trim();
    const models = configured
      ? [configured, ...GROQ_FALLBACK_MODELS.filter((m) => m !== configured)]
      : [DEFAULT_GROQ_MODEL, ...GROQ_FALLBACK_MODELS];
    return {
      name: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      models: [...new Set(models)],
    };
  }
  const grokKey = process.env.GROK_API_KEY?.trim();
  if (grokKey) {
    return {
      name: "grok",
      url: "https://api.x.ai/v1/chat/completions",
      apiKey: grokKey,
      models: [process.env.GROK_MODEL?.trim() || DEFAULT_GROK_MODEL],
    };
  }
  return null;
}

/** Tries each configured model in order; permission/not-found errors fall through to the next. */
async function requestCompletion(
  provider: ProviderConfig,
  history: { role: "system" | "user" | "assistant"; content: string }[],
): Promise<{ ok: true; payload: unknown } | { ok: false; status: number }> {
  let lastStatus = 502;
  for (const model of provider.models) {
    const response = await fetch(provider.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_completion_tokens: 900,
        response_format: { type: "json_object" },
        messages: history,
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      cache: "no-store",
    });
    if (response.ok) {
      return { ok: true, payload: await response.json() };
    }
    lastStatus = response.status;
    // Only model availability errors are worth retrying with another model.
    if (![400, 403, 404, 422].includes(response.status)) break;
  }
  return { ok: false, status: lastStatus };
}

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = ChatRequestSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid chat request.", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const body = parsed.data;
  const lastUserMessage = [...body.messages].reverse().find((m) => m.role === "user");
  if (!lastUserMessage) {
    return NextResponse.json({ error: "At least one user message is required." }, { status: 400 });
  }

  const { data: campus, error: campusError } = await loadCampusSafeAsync();
  if (!campus) {
    return NextResponse.json(
      {
        reply:
          "The campus dataset could not be loaded, so I can't answer reliably right now. Please try again or ask campus staff.",
        destinationIds: [],
        suggestedQuestions: [],
        source: "fallback",
        fallbackReason: campusError ?? "campus data unavailable",
      } satisfies ChatResponse,
      { status: 200 },
    );
  }

  const contextDestination = body.contextDestinationId
    ? campus.destinations.find((d) => d.id === body.contextDestinationId)
    : null;

  // Location and routing answers come from structured records, not free-form model claims.
  const placeIntent = /\b(where|find|nearest|closest|location|directions?|route|navigate|take me|how do i get|how can i get|show me)\b/i.test(lastUserMessage.content);
  if (placeIntent) {
    const matches = searchDestinations(lastUserMessage.content, campus, { limit: 1 }).results;
    if (matches[0] && matches[0].score >= 26) {
      return NextResponse.json({
        ...fallbackResponse(lastUserMessage.content, campus, { contextDestinationId: contextDestination?.id, reason: "Place and route answers are generated from the structured campus directory." }),
        source: "fallback",
      } satisfies ChatResponse);
    }
  }

  const provider = resolveProvider();
  if (!provider) {
    return NextResponse.json(
      fallbackResponse(lastUserMessage.content, campus, {
        contextDestinationId: body.contextDestinationId,
        reason: "No AI key configured — using the built-in campus guide.",
      }),
    );
  }

  const history = body.messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
  const contextNote = contextDestination
    ? `\nThe student is currently viewing: ${contextDestination.name} (id: ${contextDestination.id}; status: ${contextDestination.status}).`
    : "";
  const locationNote = body.userLocation
    ? `\nThe student shared a location (lat ${body.userLocation.lat.toFixed(5)}, lng ${body.userLocation.lng.toFixed(5)}). Do not mention coordinates or infer nearby places from them.`
    : "";

  try {
    const completion = await requestCompletion(provider, [
      { role: "system", content: `${COMPANION_SYSTEM_PROMPT}${buildCampusKnowledge(campus)}${contextNote}${locationNote}` },
      ...history,
    ]);
    if (!completion.ok) {
      return NextResponse.json(
        fallbackResponse(lastUserMessage.content, campus, {
          contextDestinationId: body.contextDestinationId,
          reason: `AI provider returned HTTP ${completion.status}; answered with the built-in guide.`,
        }),
      );
    }

    const payload = completion.payload as { choices?: { message?: { content?: string | null } }[] };
    const content = payload.choices?.[0]?.message?.content ?? "";
    const raw = extractJson(content);
    const parsedReply = AiReplySchema.safeParse(raw);
    if (!parsedReply.success) {
      // Some models ignore JSON mode; a plain-text reply is still useful if it is not empty.
      const plain = content.trim();
      if (plain && plain.length < 1500 && !plain.startsWith("{")) {
        const safeIds = contextDestination ? [contextDestination.id] : [];
        return NextResponse.json({
          reply: plain,
          destinationIds: safeIds,
          suggestedQuestions: [],
          source: provider.name,
        } satisfies ChatResponse);
      }
      return NextResponse.json(
        fallbackResponse(lastUserMessage.content, campus, {
          contextDestinationId: body.contextDestinationId,
          reason: "AI reply was not in the expected format; answered with the built-in guide.",
        }),
      );
    }

    // Never trust model-provided ids blindly: keep only destinations that exist.
    const destinationIds = [...new Set(parsedReply.data.destinationIds)].filter((id) =>
      campus.destinations.some((d) => d.id === id),
    );
    const result = ChatResponseSchema.safeParse({
      reply: parsedReply.data.reply,
      destinationIds,
      suggestedQuestions: parsedReply.data.suggestedQuestions.slice(0, 4),
      source: provider.name,
    });
    if (!result.success) {
      return NextResponse.json(
        fallbackResponse(lastUserMessage.content, campus, {
          contextDestinationId: body.contextDestinationId,
          reason: "AI reply failed validation; answered with the built-in guide.",
        }),
      );
    }
    return NextResponse.json(result.data);
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      fallbackResponse(lastUserMessage.content, campus, {
        contextDestinationId: body.contextDestinationId,
        reason: timedOut
          ? "AI provider timed out; answered with the built-in guide."
          : "AI provider is unreachable; answered with the built-in guide.",
      }),
    );
  }
}
