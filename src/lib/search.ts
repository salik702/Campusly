import { haversineMeters } from "./geo";
import type { CampusData, CategoryId, Destination, LngLat } from "./types";

export interface SearchResult {
  destination: Destination;
  score: number;
  mapped: boolean;
  buildingName: string | null;
  matchedOn: string;
}

export interface SearchOutcome {
  query: string;
  cleaned: string;
  results: SearchResult[];
  /** True when the query asks for the closest option ("nearest washroom"). */
  wantsNearest: boolean;
  /** Category the sentence seems to be asking about, if any. */
  category: CategoryId | null;
  /** Helpful note when nothing matched or the place is not mapped. */
  note: string | null;
}

const FILLER_PHRASES = [
  "can you please",
  "could you please",
  "please help me",
  "i am trying to find",
  "i'm trying to find",
  "i am looking for",
  "i'm looking for",
  "i want to go to",
  "i wanna go to",
  "i need to go to",
  "i need to find",
  "i need to get to",
  "how do i get to",
  "how can i get to",
  "how do i go to",
  "how to get to",
  "where can i find",
  "where can i get",
  "where is the",
  "where is",
  "where are",
  "take me to",
  "navigate to",
  "directions to",
  "route to",
  "find me",
  "find the",
  "find",
  "show me",
  "i have a class in",
  "i have class in",
  "i have a class at",
  "i have class at",
  "my class is in",
  "my class is at",
  "my class is",
  "first day",
  "the",
  "please",
  "thanks",
  "thank you",
];

const STOP_WORDS = new Set([
  "the", "a", "an", "to", "at", "in", "on", "of", "for", "is", "are", "my", "me", "i", "im",
  "it", "its", "this", "that", "there", "here", "and", "or", "with", "from", "near", "nearest",
  "closest", "some", "any", "can", "you", "do", "go", "get", "need", "want", "have", "has",
  "where", "how", "which", "what", "room", "number",
]);

const SYNONYMS: Record<string, string[]> = {
  food: ["cafeteria", "cafe"],
  eat: ["cafeteria", "cafe"],
  lunch: ["cafeteria"],
  hungry: ["cafeteria"],
  cafeteria: ["cafeteria", "cafe"],
  canteen: ["cafeteria"],
  mess: ["cafeteria"],
  coffee: ["cafeteria", "cafe"],
  toilet: ["washroom"],
  toilets: ["washroom"],
  restroom: ["washroom"],
  bathroom: ["washroom"],
  washroom: ["washroom"],
  washrooms: ["washroom"],
  books: ["library"],
  book: ["library"],
  study: ["library"],
  quiet: ["library"],
  lab: ["laboratory", "computer lab", "lab"],
  labs: ["laboratory", "computer lab", "lab"],
  computer: ["computer lab", "hbs"],
  computers: ["computer lab", "hbs"],
  cs: ["computer lab", "hbs"],
  it: ["computer lab", "hbs"],
  programming: ["computer lab", "hbs"],
  hoop: ["basketball"],
  court: ["basketball"],
  football: ["playground", "sports"],
  cricket: ["playground", "sports"],
  ground: ["playground", "sports"],
  field: ["playground", "sports"],
  gym: ["sports"],
  lawn: ["love garden"],
  garden: ["love garden"],
  park: ["love garden"],
  relax: ["love garden"],
  sit: ["love garden"],
  exam: ["examination", "office"],
  exams: ["examination", "office"],
  examination: ["examination office"],
  result: ["examination office"],
  results: ["examination office"],
  registrar: ["administration", "office"],
  admin: ["administration", "office"],
  office: ["administration"],
  fee: ["administration"],
  fees: ["administration"],
  admission: ["administration"],
  admissions: ["administration"],
  class: ["classroom"],
  classes: ["classroom"],
  lecture: ["classroom"],
  classroom: ["classroom"],
  teach: ["classroom"],
  teacher: ["classroom"],
  rotunda: ["rc", "red brick"],
  red: ["rc", "red brick"],
  brick: ["rc", "red brick"],
  gate: ["entrance", "main entrance"],
  entrance: ["entrance", "main entrance"],
  enter: ["entrance", "main entrance"],
  block: ["block"],
  hbs: ["hbs"],
  rc: ["rc"],
  a: ["a block"],
  b: ["b block"],
};

const CATEGORY_HINTS: { category: CategoryId; words: string[] }[] = [
  { category: "cafeteria", words: ["food", "eat", "lunch", "cafeteria", "cafe", "canteen", "hungry", "snack"] },
  { category: "library", words: ["library", "books", "study", "book bank"] },
  { category: "washroom", words: ["washroom", "toilet", "restroom", "bathroom"] },
  { category: "sports", words: ["playground", "basketball", "sports", "football", "cricket", "ground", "court"] },
  { category: "laboratory", words: ["lab", "computer lab", "hbs"] },
  { category: "classroom", words: ["classroom", "class", "lecture"] },
  { category: "administration", words: ["admin", "administration", "office", "exam", "registrar"] },
];

function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Removes conversational filler so "where is the cafeteria?" becomes "cafeteria". */
export function cleanQuery(raw: string): string {
  let q = ` ${normalise(raw)} `;
  let changed = true;
  while (changed) {
    changed = false;
    for (const phrase of FILLER_PHRASES) {
      const needle = ` ${phrase} `;
      if (q.includes(needle)) {
        q = q.replace(needle, " ");
        changed = true;
      }
    }
  }
  return q.replace(/\s+/g, " ").trim();
}

function tokenise(query: string): string[] {
  const raw = query.split(" ").filter(Boolean);
  const tokens: string[] = [];
  for (const token of raw) {
    if (STOP_WORDS.has(token)) continue;
    tokens.push(token);
  }
  // Add synonym expansions (single-token expansions become extra tokens).
  const expanded = new Set(tokens);
  for (const token of raw) {
    for (const synonym of SYNONYMS[token] ?? []) {
      if (!synonym.includes(" ")) expanded.add(synonym);
    }
  }
  return [...expanded];
}

function bigrams(value: string): Set<string> {
  const result = new Set<string>();
  for (let i = 0; i < value.length - 1; i += 1) result.add(value.slice(i, i + 2));
  return result;
}

function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 3 || b.length < 3) return 0;
  const A = bigrams(a);
  const B = bigrams(b);
  let shared = 0;
  for (const gram of A) if (B.has(gram)) shared += 1;
  return (2 * shared) / (A.size + B.size);
}

function scoreDestination(destination: Destination, buildingName: string | null, cleaned: string, tokens: string[]): { score: number; matchedOn: string } {
  const name = normalise(destination.name);
  const building = normalise(buildingName ?? "");
  const keywords = destination.keywords.map(normalise);
  const description = normalise(destination.description);
  const category = normalise(destination.category);
  const room = normalise(destination.roomNumber ?? "");
  const haystack = [name, building, ...keywords, description, category, room].join(" ");

  let score = 0;
  let matchedOn = "";

  if (cleaned && name === cleaned) {
    score += 120;
    matchedOn = "exact name";
  } else if (cleaned && cleaned.length >= 3 && name.includes(cleaned)) {
    score += 80;
    matchedOn = "name";
  } else if (cleaned && cleaned.length >= 3 && cleaned.includes(name)) {
    score += 70;
    matchedOn = "name";
  }

  if (building && cleaned && (building === cleaned || cleaned.includes(building))) {
    score += 45;
    if (!matchedOn) matchedOn = "building";
  }

  for (const keyword of keywords) {
    if (keyword === cleaned && cleaned) {
      score += 70;
      matchedOn ||= "keyword";
    } else if (cleaned && cleaned.length >= 3 && (keyword.includes(cleaned) || cleaned.includes(keyword))) {
      score += 40;
      matchedOn ||= "keyword";
    }
  }

  // Token-level matches.
  let tokenHits = 0;
  for (const token of tokens) {
    if (token.length < 2 && token !== "a" && token !== "b") continue;
    if (name.split(" ").includes(token)) {
      score += 26;
      tokenHits += 1;
      matchedOn ||= "name";
    } else if (keywords.some((k) => k.split(" ").includes(token))) {
      score += 22;
      tokenHits += 1;
      matchedOn ||= "keyword";
    } else if (building.split(" ").includes(token)) {
      score += 14;
      tokenHits += 1;
      matchedOn ||= "building";
    } else if (haystack.includes(token)) {
      score += 8;
      tokenHits += 1;
    } else if (token.length >= 4) {
      const fuzzy = Math.max(...keywords.map((k) => similarity(token, k)), similarity(token, name));
      if (fuzzy >= 0.6) {
        score += Math.round(24 * fuzzy);
        tokenHits += 1;
        matchedOn ||= "similar spelling";
      }
    }
  }

  // Reward covering more of the meaningful query.
  const meaningful = tokens.filter((t) => t.length >= 3 || t === "rc" || t === "hbs");
  if (meaningful.length > 0 && tokenHits > 0) {
    score += Math.round((tokenHits / meaningful.length) * 20);
  }

  // Whole-phrase presence in description/keywords gives a small boost.
  if (cleaned.length >= 4 && haystack.includes(cleaned)) score += 10;

  // Unmapped destinations are still shown, but ranked below mapped ones.
  if (!destination.nodeId) score = Math.max(0, score - 4);

  return { score, matchedOn };
}

/** Natural-language search over destinations. Pure and synchronous. */
export function searchDestinations(
  rawQuery: string,
  data: Pick<CampusData, "destinations" | "buildings">,
  options: { userLocation?: LngLat | null; limit?: number } = {},
): SearchOutcome {
  const cleaned = cleanQuery(rawQuery);
  const tokens = tokenise(cleaned);
  const lowerRaw = normalise(rawQuery);
  const wantsNearest = /\b(nearest|closest|near me|nearby)\b/.test(lowerRaw);
  const category =
    CATEGORY_HINTS.find((hint) => hint.words.some((w) => lowerRaw.includes(w)))?.category ?? null;

  if (tokens.length === 0) {
    return {
      query: rawQuery,
      cleaned,
      results: [],
      wantsNearest,
      category,
      note: rawQuery.trim() ? "Type a place name, like “cafeteria”, “HBS lab” or “RC Building”." : null,
    };
  }

  const buildingsById = new Map(data.buildings.map((b) => [b.id, b]));
  const results: SearchResult[] = [];
  for (const destination of data.destinations) {
    const building = destination.buildingId ? buildingsById.get(destination.buildingId) ?? null : null;
    const { score, matchedOn } = scoreDestination(destination, building?.name ?? null, cleaned, tokens);
    if (score >= 14) {
      results.push({
        destination,
        score,
        mapped: Boolean(destination.nodeId),
        buildingName: building?.name ?? null,
        matchedOn,
      });
    }
  }

  // Category-wide fallback, e.g. "where can I eat?" when no direct token matched.
  if (category && results.length === 0) {
    for (const destination of data.destinations) {
      if (destination.category === category) {
        const building = destination.buildingId ? buildingsById.get(destination.buildingId) ?? null : null;
        results.push({
          destination,
          score: 18,
          mapped: Boolean(destination.nodeId),
          buildingName: building?.name ?? null,
          matchedOn: "category",
        });
      }
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.mapped !== b.mapped) return a.mapped ? -1 : 1;
    if (wantsNearest && options.userLocation && a.destination.coordinates && b.destination.coordinates) {
      return (
        haversineMeters(options.userLocation, a.destination.coordinates) -
        haversineMeters(options.userLocation, b.destination.coordinates)
      );
    }
    return a.destination.name.localeCompare(b.destination.name);
  });

  let note: string | null = null;
  if (results.length === 0) {
    note = `No campus place matches “${rawQuery.trim()}”. Try “HBS lab”, “cafeteria”, “library” or browse the directory.`;
  } else if (results[0].score < 40 && !results.some((r) => r.mapped)) {
    note = "These places exist in the directory but their locations are not verified yet.";
  }

  return {
    query: rawQuery,
    cleaned,
    results: results.slice(0, options.limit ?? 8),
    wantsNearest,
    category,
    note,
  };
}

export interface SearchSuggestion {
  label: string;
  query: string;
  category: CategoryId | "all";
}

export const POPULAR_SEARCHES: SearchSuggestion[] = [
  { label: "Computer Lab", query: "HBS computer lab", category: "laboratory" },
  { label: "Cafeteria", query: "cafeteria", category: "cafeteria" },
  { label: "Classroom", query: "classroom block", category: "classroom" },
  { label: "Library", query: "library", category: "library" },
  { label: "RC Building", query: "RC Building", category: "academic" },
  { label: "Love Garden", query: "Love Garden", category: "student" },
  { label: "Playground", query: "playground", category: "sports" },
  { label: "Basketball Court", query: "basketball court", category: "sports" },
];

/** Rotating suggestions for the empty search state. */
export function suggestionsFor(data: Pick<CampusData, "destinations">, query: string, limit = 5): string[] {
  const q = normalise(query);
  const pool = [
    ...new Set([
      ...data.destinations.filter((d) => d.nodeId).map((d) => d.name),
      "Nearest washroom",
      "Where can I eat?",
      "Main entrance",
      "Examination office",
    ]),
  ];
  if (!q) return pool.slice(0, limit);
  const scored = pool
    .map((label) => ({ label, score: similarity(q, normalise(label)) }))
    .filter((item) => item.score > 0.15)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.label);
}
