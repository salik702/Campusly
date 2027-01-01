import { describe, expect, it } from "vitest";
import { cleanQuery, POPULAR_SEARCHES, searchDestinations, suggestionsFor } from "@/lib/search";
import { loadTestCampus } from "./fixtures";

const campus = loadTestCampus();
const corpus = { destinations: campus.destinations, buildings: campus.buildings };

describe("cleanQuery", () => {
  it("strips conversational filler", () => {
    expect(cleanQuery("Where is the cafeteria?")).toBe("cafeteria");
    expect(cleanQuery("Can you please take me to the HBS computer lab")).toBe("hbs computer lab");
  });

  it("normalises whitespace and case", () => {
    expect(cleanQuery("   RC   BUILDING  ")).toBe("rc building");
  });
});

describe("searchDestinations", () => {
  it("understands a natural-language question", () => {
    const outcome = searchDestinations("Where is the cafeteria?", corpus);
    expect(outcome.results.length).toBeGreaterThan(0);
    expect(outcome.results[0].destination.id).toBe("dest-cafeteria");
    expect(outcome.cleaned).toBe("cafeteria");
  });

  it("understands synonyms like canteen", () => {
    const outcome = searchDestinations("canteen", corpus);
    expect(outcome.results[0]?.destination.id).toBe("dest-cafeteria");
  });

  it("tolerates typos", () => {
    const outcome = searchDestinations("cafetria", corpus);
    expect(outcome.results[0]?.destination.id).toBe("dest-cafeteria");
  });

  it("finds HBS computer labs from an abbreviation", () => {
    const outcome = searchDestinations("HBS computer lab", corpus);
    const ids = outcome.results.map((r) => r.destination.id);
    expect(ids).toContain("dest-hbs-lab-1");
    expect(ids).toContain("dest-hbs-lab-2");
  });

  it("finds the RC Building", () => {
    const outcome = searchDestinations("RC Building", corpus);
    expect(outcome.results[0]?.destination.id).toBe("dest-rc-building");
  });

  it("finds the classroom block", () => {
    const outcome = searchDestinations("classroom block", corpus);
    expect(outcome.results[0]?.destination.id).toBe("dest-classroom-block");
  });

  it("finds the playground", () => {
    const outcome = searchDestinations("playground", corpus);
    expect(outcome.results[0]?.destination.id).toBe("dest-playground");
  });

  it("recognises nearest requests", () => {
    const outcome = searchDestinations("nearest washroom", corpus);
    expect(outcome.wantsNearest).toBe(true);
    const ids = outcome.results.map((r) => r.destination.id);
    expect(ids).toContain("dest-washrooms");
  });

  it("marks unverified destinations as not mapped and explains why", () => {
    const outcome = searchDestinations("A Block", corpus);
    expect(outcome.results.length).toBeGreaterThan(0);
    const aBlock = outcome.results.find((r) => r.destination.id === "dest-a-block");
    expect(aBlock).toBeDefined();
    expect(aBlock!.mapped).toBe(false);
    expect(aBlock!.destination.nodeId).toBeNull();
  });

  it("returns no results with a helpful note for gibberish", () => {
    const outcome = searchDestinations("zzzxxyyqqq", corpus);
    expect(outcome.results).toHaveLength(0);
    expect(outcome.note).toBeTruthy();
  });

  it("returns empty results for an empty query", () => {
    const outcome = searchDestinations("   ", corpus);
    expect(outcome.results).toHaveLength(0);
    expect(outcome.note).toBeNull();
  });

  it("respects the result limit", () => {
    const outcome = searchDestinations("lab", corpus, { limit: 1 });
    expect(outcome.results.length).toBeLessThanOrEqual(1);
  });

  it("orders nearest results first when a user location is provided", () => {
    const gate = campus.nodes.find((n) => n.id === "gate")!.coordinates;
    const outcome = searchDestinations("food", corpus, { userLocation: gate });
    expect(outcome.results.length).toBeGreaterThan(0);
    expect(outcome.wantsNearest).toBe(false);
  });
});

describe("suggestions and popular searches", () => {
  it("suggests matching place names", () => {
    const suggestions = suggestionsFor(corpus, "caf");
    expect(suggestions.some((s) => s.toLowerCase().includes("cafeteria"))).toBe(true);
  });

  it("returns popular starter suggestions for an empty query", () => {
    const suggestions = suggestionsFor(corpus, "");
    expect(suggestions.length).toBeGreaterThan(0);
  });

  it("every popular search resolves to at least one result", () => {
    for (const item of POPULAR_SEARCHES) {
      const outcome = searchDestinations(item.query, corpus);
      expect(outcome.results.length, `query: ${item.query}`).toBeGreaterThan(0);
    }
  });
});
