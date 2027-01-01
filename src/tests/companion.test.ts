import { describe, expect, it } from "vitest";
import { buildCampusKnowledge, COMPANION_SYSTEM_PROMPT, fallbackResponse, localAnswer, STARTER_QUESTIONS } from "@/lib/companion";
import { loadTestCampus } from "./fixtures";

const campus = loadTestCampus();

describe("buildCampusKnowledge", () => {
  const knowledge = buildCampusKnowledge(campus);

  it("includes campus identity and honesty instructions", () => {
    const lower = knowledge.toLowerCase();
    expect(knowledge).toContain("Cantt Campus");
    expect(lower).toContain("verified");
    expect(lower).toContain("not mapped");
  });

  it("lists every destination with its id and status", () => {
    for (const destination of campus.destinations) {
      expect(knowledge).toContain(destination.id);
    }
  });

  it("mentions the verified main entrance and estimated buildings", () => {
    expect(knowledge).toContain("dest-main-entrance");
    expect(knowledge).toContain("estimated");
  });

  it("includes evidence labels and requires the assistant to preserve confidence", () => {
    expect(knowledge).toContain("source:");
    expect(COMPANION_SYSTEM_PROMPT).toContain("Do not promote estimated/demo information to a confirmed fact");
  });
});

describe("localAnswer", () => {
  it("answers where the cafeteria is", () => {
    const answer = localAnswer("Where is the cafeteria?", campus);
    expect(answer.reply.toLowerCase()).toContain("cafeteria");
    expect(answer.destinationIds).toContain("dest-cafeteria");
    expect(answer.suggestedQuestions.length).toBeGreaterThan(0);
  });

  it("answers about the library", () => {
    const answer = localAnswer("Tell me about the library", campus);
    expect(answer.reply.toLowerCase()).toContain("library");
    expect(answer.destinationIds).toContain("dest-library");
  });

  it("is honest that A Block is not mapped and draws no route", () => {
    const answer = localAnswer("Where is A Block?", campus);
    expect(answer.reply.toLowerCase()).toContain("a block");
    expect(answer.destinationIds).toContain("dest-a-block");
    expect(answer.reply.toLowerCase()).toMatch(/not verified|won't guess|no verified location/);
  });

  it("greets the student", () => {
    const answer = localAnswer("hello", campus);
    expect(answer.reply).toContain("Assalam-o-Alaikum");
    expect(answer.destinationIds).toEqual([]);
  });

  it("answers first-day questions with orientation tips", () => {
    const answer = localAnswer("What should I know on my first day?", campus);
    expect(answer.reply.length).toBeGreaterThan(40);
    expect(answer.suggestedQuestions.length).toBeGreaterThan(0);
  });

  it("answers an empty question with guidance", () => {
    const answer = localAnswer("   ", campus);
    expect(answer.reply.length).toBeGreaterThan(20);
  });

  it("handles an unknown place honestly without inventing a location", () => {
    const answer = localAnswer("Where is the quantum teleportation lab?", campus);
    expect(answer.reply.toLowerCase()).not.toMatch(/coordinates|74\.\d/);
    expect(answer.reply.length).toBeGreaterThan(20);
  });

  it("uses the context destination when provided", () => {
    const answer = localAnswer("Is it open?", campus, "dest-hbs-lab-1");
    expect(answer.reply.length).toBeGreaterThan(20);
  });
});

describe("fallbackResponse", () => {
  it("returns a ChatResponse marked as fallback with only valid destination ids", () => {
    const response = fallbackResponse("Where is the cafeteria?", campus, { reason: "AI unavailable" });
    expect(response.source).toBe("fallback");
    expect(response.fallbackReason).toBe("AI unavailable");
    expect(response.reply).toContain("Cafeteria");
    for (const id of response.destinationIds ?? []) {
      expect(campus.destinations.some((d) => d.id === id)).toBe(true);
    }
    expect((response.suggestedQuestions ?? []).length).toBeLessThanOrEqual(4);
  });

  it("never includes a made-up destination id", () => {
    const response = fallbackResponse("Where is the moon base?", campus);
    expect(response.destinationIds).toEqual([]);
  });
});

describe("starter questions", () => {
  it("has starter prompts that the local guide can answer", () => {
    expect(STARTER_QUESTIONS.length).toBeGreaterThanOrEqual(3);
    for (const question of STARTER_QUESTIONS) {
      const answer = localAnswer(question, campus);
      expect(answer.reply.length, question).toBeGreaterThan(30);
    }
  });
});
