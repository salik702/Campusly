import { searchDestinations } from "./search";
import type { CampusData, ChatResponse, Destination } from "./types";

export const STARTER_QUESTIONS = [
  "Where is the cafeteria?",
  "How do I get to HBS Computer Lab 1?",
  "I'm a first-semester student — what should I know?",
  "Where can I study quietly?",
  "Is there a washroom nearby?",
];

/** Compact, factual campus knowledge injected into the AI system prompt. */
export function buildCampusKnowledge(data: CampusData): string {
  const buildings = data.buildings
    .map(
      (b) =>
        `- ${b.name} (id: ${b.id}; status: ${b.status}; floors: ${b.floors}; description: ${b.description || "none"}; facilities: ${b.facilities.join(", ") || "none listed"}; source: ${b.source || "none recorded"}; notes: ${b.notes || "none"})`,
    )
    .join("\n");
  const destinations = data.destinations
    .map(
      (d) =>
        `- ${d.name} (id: ${d.id}; category: ${d.category}; status: ${d.status}; description: ${d.description || "none"}; source: ${d.source || "none recorded"}; ${
          d.nodeId ? "mapped on campus graph" : "NOT mapped — no verified location"
        }; room: ${d.roomNumber ?? "not verified"}; floor: ${d.floor ?? "not verified"}; keywords: ${d.keywords
          .slice(0, 6)
          .join(", ")}; facts: ${d.verifiedFacts.join("; ") || "none"})`,
    )
    .join("\n");
  const photos = data.photos
    .map((p) => `- ${p.title}: ${p.caption}`)
    .join("\n");

  return `CAMPUS
Name: ${data.meta.campusName}
Address: ${data.meta.address}, ${data.meta.city}, ${data.meta.country}
Official website: https://usa.edu.pk/
Official contact listed on the university website: 042 3523 0722 (Cantt Campus visit page)
Data honesty: campus boundary and main-entrance pin are from OpenStreetMap/Google Maps. Building footprints, walkways and graph coordinates are schematic unless a place is marked "verified". Room numbers and floors are NOT verified unless explicitly listed above.

OFFICIAL FACILITIES (from usa.edu.pk): classrooms and auditoriums, boardrooms, engineering and health labs, computer labs open morning to evening, fashion and architecture studios, library with book bank and photocopy services, sports grounds, cafeteria, campus Wi-Fi, SMS/WhatsApp notifications.

BUILDINGS
${buildings}

DESTINATIONS
${destinations}

PHOTOGRAPHED SPACES
${photos}

UNVERIFIED ITEMS: A Block, B Block, Examination Office, washroom locations, specific room numbers (for example "Room 204") and floors have NOT been verified. Never invent them.`;
}

/** The strict system prompt for the AI provider. */
export const COMPANION_SYSTEM_PROMPT = `You are CAMPUSLY Companion, a warm, concise orientation assistant for first-semester students at the University of South Asia, Cantt Campus (47 Tufail Road, Lahore Cantt).

RULES — follow every one:
1. Use ONLY the CAMPUS CONTEXT below. If a fact (room number, floor, department, opening time, person, fee) is not in the context, say it is not verified and suggest asking campus staff or checking usa.edu.pk.
2. NEVER invent or guess coordinates, room numbers, floors, buildings, departments or walking directions. NEVER give turn-by-turn routes or distances — the app draws routes from a verified walkway graph. When a student asks how to reach a place, tell them to tap the "Show route" / "Navigate" button on the destination card you mention.
3. Be explicit about data confidence: "verified", "estimated from photos", "demonstration placeholder", or "not mapped yet". If a destination is NOT mapped, say its location is not verified yet so no route can be drawn.
4. Treat an entity's description, notes and facts as claims with exactly the confidence indicated by its status. Do not promote estimated/demo information to a confirmed fact. When no source or verified fact is present, say that the detail is unknown.
5. If the student mentions a place, include its id from the context in destinationIds (only ids that exist in the context). Suggest up to 3 short follow-up questions.
6. Keep replies under 110 words, friendly and practical. Use short paragraphs or 2–4 bullets. No markdown headings.
7. If someone is in danger or needs urgent help, tell them to contact campus security or call the campus office — you cannot send help.
8. Reply ONLY with a JSON object: {"reply": string, "destinationIds": string[], "suggestedQuestions": string[]}.

CAMPUS CONTEXT:
`;

export interface LocalAnswer {
  reply: string;
  destinationIds: string[];
  suggestedQuestions: string[];
}

function destinationLine(destination: Destination): string {
  const statusNote =
    destination.status === "verified"
      ? "verified location"
      : destination.status === "estimated"
        ? "location estimated from photos and public references"
        : destination.status === "demonstration"
          ? "a demonstration placeholder — location not verified"
          : "not verified yet";
  return `${destination.name} (${statusNote})`;
}

function destinationAnswer(destination: Destination, data: CampusData): LocalAnswer {
  const building = data.buildings.find((b) => b.id === destination.buildingId);
  const parts: string[] = [];
  parts.push(`${destinationLine(destination)}.`);
  if (destination.description) parts.push(destination.description);

  const facts = destination.verifiedFacts.slice(0, 3);
  if (facts.length > 0) parts.push(`What we know:\n${facts.map((f) => `• ${f}`).join("\n")}`);

  if (!destination.nodeId) {
    parts.push(
      "I can't draw a route because its location has not been confirmed on the campus map. Ask campus staff or add the verified location in Admin.",
    );
  } else if (destination.status === "demonstration") {
    parts.push(
      "I can show you a route, but treat the pin as a demonstration placeholder and confirm on site.",
    );
  } else if (destination.status === "estimated") {
    parts.push("I can show you the route, but confirm the exact entrance when you arrive.");
  } else {
    parts.push("Tap “Show route” below and I'll guide you turn by turn.");
  }

  if (building && building.id !== destination.id) {
    parts.push(`Building: ${building.name} — ${building.status}.`);
  }

  const suggestions = [
    "What should I know on my first day?",
    "Is there a cafeteria nearby?",
    destination.category === "cafeteria" ? "Where can I study quietly?" : "Where is the cafeteria?",
  ];

  return { reply: parts.join("\n\n"), destinationIds: [destination.id], suggestedQuestions: suggestions };
}

/**
 * Deterministic offline/local companion. Always available, even when the AI
 * provider is not configured or fails. It never generates routes.
 */
export function localAnswer(question: string, data: CampusData, contextDestinationId?: string | null): LocalAnswer {
  const q = question.toLowerCase().trim();

  if (!q) {
    return {
      reply: "Ask me about a place on campus — like the cafeteria, HBS computer labs or the library — or about starting your first semester.",
      destinationIds: [],
      suggestedQuestions: STARTER_QUESTIONS.slice(0, 3),
    };
  }

  if (/^(hi|hello|hey|salam|assalam|aoa|good (morning|afternoon|evening))\b/.test(q)) {
    return {
      reply:
        "Assalam-o-Alaikum! I'm CAMPUSLY Companion. I can help you find places on the Cantt Campus and settle into your first semester. What are you looking for — a lab, classroom, the cafeteria or the library?",
      destinationIds: [],
      suggestedQuestions: ["Where is the cafeteria?", "How do I get to HBS Computer Lab 1?", "What should I know on my first day?"],
    };
  }

  if (/thank/.test(q)) {
    return {
      reply: "You're welcome! Safe walks and good luck with your classes.",
      destinationIds: [],
      suggestedQuestions: ["Where is the library?", "What should I know on my first day?"],
    };
  }

  if (/(who are you|what can you do|help me|how do you work)/.test(q)) {
    return {
      reply:
        "I'm your campus companion. Ask me about places or student life, and I'll share only what is verified or clearly marked as estimated. I never invent routes — when a place is mapped, tap “Show route” and the navigation screen guides you turn by turn.",
      destinationIds: [],
      suggestedQuestions: STARTER_QUESTIONS.slice(0, 3),
    };
  }

  if (/(first day|first semester|new student|freshman|fresher|orientation|nervous|confused|beginner)/.test(q)) {
    return {
      reply:
        "Welcome to the University of South Asia! Here's a simple first-day plan:\n\n• Start at the Main Entrance (47 Tufail Road). It's the verified pin on the campus map.\n• Save your classroom and lab in “Saved places” once you know them.\n• Use First-Day Mode for a guided checklist: entrance → classroom → lab → cafeteria → library.\n• Computer labs are open morning to evening, and campus Wi-Fi is available.\n• If you're unsure about a room number, ask the campus office — room numbers are not verified in this app yet.",
      destinationIds: ["dest-main-entrance"],
      suggestedQuestions: ["Where is the cafeteria?", "How do I get to HBS Computer Lab 1?", "Where can I study quietly?"],
    };
  }

  if (/(washroom|toilet|restroom|bathroom)/.test(q)) {
    return {
      reply:
        "Washroom locations have not been verified or mapped yet, so I can't give you a route. The nearest washrooms are usually in the main academic buildings — please ask campus staff, and an administrator can add the confirmed spots in Admin so everyone can navigate to them.",
      destinationIds: ["dest-washrooms"],
      suggestedQuestions: ["Where is the cafeteria?", "How do I get to my classroom?"],
    };
  }

  if (/(exam|result|registrar|fee|fees|account|admission)/.test(q)) {
    return {
      reply:
        "An Examination Office and administration services are listed in the directory, but their exact offices and locations have not been verified from public sources, so I can't point you to a specific room. Please confirm at the campus office. The Administration & Student Services entry is only a demonstration placeholder.",
      destinationIds: ["dest-examination-office", "dest-admin"],
      suggestedQuestions: ["Where is the main entrance?", "What should I know on my first day?"],
    };
  }

  if (/(a block|b block|room 204|room number|block a|block b)/.test(q)) {
    return {
      reply:
        "A Block, B Block and specific room numbers like Room 204 are not verified for the Cantt Campus in the available sources, so I won't guess a location. Once an administrator confirms them in Admin, they'll become searchable and navigable here.",
      destinationIds: ["dest-a-block", "dest-b-block"],
      suggestedQuestions: ["Where is the classroom block?", "How do I get to HBS Computer Lab 1?"],
    };
  }

  if (/(gps|location|map not|offline|signal|accuracy)/.test(q)) {
    return {
      reply:
        "If GPS is inaccurate, make sure location permission is allowed and you're outdoors or near a window. The app shows your accuracy and only flags a deviation when you're clearly off the walkway. You can always pick a manual starting point — like the Main Entrance — instead of using GPS.",
      destinationIds: ["dest-main-entrance"],
      suggestedQuestions: ["How do I get to the cafeteria?", "Where is the main entrance?"],
    };
  }

  if (/(accessible|wheelchair|step-free|stairs|ramp|disab)/.test(q)) {
    return {
      reply:
        "Turn on “Step-free route” before starting navigation and the router avoids stairs and restricted lanes. For example, the Playground has a longer ramp route as well as direct steps. Note that building entrances are schematic, so step-free access inside buildings is not confirmed yet.",
      destinationIds: ["dest-playground"],
      suggestedQuestions: ["How do I get to the playground?", "What should I know on my first day?"],
    };
  }

  if (/(emergency|security|unsafe|help me now|in danger)/.test(q)) {
    return {
      reply:
        "I'm an information assistant and can't send help. If you're in danger or need urgent assistance, contact campus security or the campus office right away. The university website lists 042 3523 0722 for the Cantt Campus. Please also alert a nearby staff member.",
      destinationIds: [],
      suggestedQuestions: ["Where is the main entrance?"],
    };
  }

  // Place questions go through the same natural-language search as the search bar.
  const outcome = searchDestinations(question, data, { limit: 3 });
  const top = outcome.results[0];
  if (top) {
    const answer = destinationAnswer(top.destination, data);
    if (outcome.results.length > 1 && outcome.results[1].score >= top.score - 8 && top.destination.category === outcome.results[1].destination.category) {
      answer.reply += `\n\nRelated: ${outcome.results[1].destination.name}.`;
      answer.destinationIds.push(outcome.results[1].destination.id);
    }
    return answer;
  }

  if (contextDestinationId) {
    const contextual = data.destinations.find((d) => d.id === contextDestinationId);
    if (contextual) return destinationAnswer(contextual, data);
  }

  return {
    reply:
      "I don't have verified information about that on the Cantt Campus, and I'd rather not guess. Try asking about a place such as “cafeteria”, “library”, “HBS computer lab” or “RC Building”, or check with campus staff / usa.edu.pk.",
    destinationIds: [],
    suggestedQuestions: ["Where is the cafeteria?", "How do I get to HBS Computer Lab 1?", "What should I know on my first day?"],
  };
}

/** Builds a complete fallback ChatResponse. */
export function fallbackResponse(
  question: string,
  data: CampusData,
  options: { contextDestinationId?: string | null; reason?: string } = {},
): ChatResponse {
  const answer = localAnswer(question, data, options.contextDestinationId);
  return {
    reply: answer.reply,
    destinationIds: answer.destinationIds.filter((id) => data.destinations.some((d) => d.id === id)),
    suggestedQuestions: answer.suggestedQuestions.slice(0, 4),
    source: "fallback",
    ...(options.reason ? { fallbackReason: options.reason } : {}),
  };
}
