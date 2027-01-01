import { z } from "zod";

export const VERIFICATION_STATUSES = ["verified", "estimated", "demonstration", "unverified"] as const;
export const VerificationStatusSchema = z.enum(VERIFICATION_STATUSES);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const CATEGORY_IDS = [
  "academic",
  "classroom",
  "laboratory",
  "library",
  "administration",
  "cafeteria",
  "student",
  "sports",
  "washroom",
  "gate",
  "landmark",
] as const;
export const CategoryIdSchema = z.enum(CATEGORY_IDS);
export type CategoryId = z.infer<typeof CategoryIdSchema>;

export const LngLatSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
export type LngLat = z.infer<typeof LngLatSchema>;

export const NodeTypeSchema = z.enum([
  "gate",
  "junction",
  "building_entrance",
  "landmark",
  "destination",
  "service",
]);
export type NodeType = z.infer<typeof NodeTypeSchema>;

export const PathTypeSchema = z.enum(["walkway", "steps", "ramp", "road", "indoor", "service"]);
export type PathType = z.infer<typeof PathTypeSchema>;

export const PhotoStatusSchema = z.enum(["verified", "estimated", "unassigned"]);
export type PhotoStatus = z.infer<typeof PhotoStatusSchema>;

export const SourceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  url: z.string().min(1),
  accessed: z.string().min(1),
  note: z.string().default(""),
});
export type Source = z.infer<typeof SourceSchema>;

export const CategorySchema = z.object({
  id: CategoryIdSchema,
  name: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour"),
  icon: z.string().min(1),
  description: z.string().default(""),
});
export type CampusCategory = z.infer<typeof CategorySchema>;

export const BuildingSchema = z.object({
  id: z.string().min(2).regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and hyphens"),
  name: z.string().min(2),
  shortName: z.string().min(1),
  category: CategoryIdSchema,
  description: z.string().default(""),
  status: VerificationStatusSchema,
  footprint: z.array(LngLatSchema).min(3, "A footprint needs at least 3 points"),
  center: LngLatSchema,
  heightMeters: z.number().min(3).max(60),
  floors: z.number().int().min(1).max(20),
  photoIds: z.array(z.string()).default([]),
  facilities: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  source: z.string().default(""),
  notes: z.string().default(""),
});
export type Building = z.infer<typeof BuildingSchema>;

export const DestinationSchema = z.object({
  id: z.string().min(2).regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and hyphens"),
  name: z.string().min(2),
  category: CategoryIdSchema,
  buildingId: z.string().nullable().default(null),
  nodeId: z.string().nullable().default(null),
  floor: z.string().nullable().default(null),
  roomNumber: z.string().nullable().default(null),
  coordinates: LngLatSchema.nullable().default(null),
  description: z.string().default(""),
  status: VerificationStatusSchema,
  photoIds: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  verifiedFacts: z.array(z.string()).default([]),
  source: z.string().default(""),
  notes: z.string().default(""),
});
export type Destination = z.infer<typeof DestinationSchema>;

export const GraphNodeSchema = z.object({
  id: z.string().min(2).regex(/^[a-z0-9_-]+$/, "Use lowercase letters, numbers, hyphens or underscores"),
  name: z.string().min(2),
  coordinates: LngLatSchema,
  type: NodeTypeSchema,
  accessible: z.boolean().default(true),
  status: VerificationStatusSchema,
  description: z.string().default(""),
});
export type GraphNode = z.infer<typeof GraphNodeSchema>;

export const GraphEdgeSchema = z.object({
  id: z.string().min(2).regex(/^[a-z0-9_-]+$/, "Use lowercase letters, numbers, hyphens or underscores"),
  from: z.string().min(1),
  to: z.string().min(1),
  name: z.string().default("Campus walkway"),
  pathType: PathTypeSchema.default("walkway"),
  accessible: z.boolean().default(true),
  restricted: z.boolean().default(false),
  bidirectional: z.boolean().default(true),
  status: VerificationStatusSchema,
  /** Optional surveyed path points in travel order from `from` to `to`. */
  pathCoordinates: z.array(LngLatSchema).min(2).max(1000).optional(),
  distanceMeters: z.number().positive().optional(),
  notes: z.string().default(""),
});
export type GraphEdge = z.infer<typeof GraphEdgeSchema>;

export const PhotoSchema = z.object({
  id: z.string().min(1),
  src: z.string().min(1),
  title: z.string().min(1),
  caption: z.string().default(""),
  buildingId: z.string().nullable().default(null),
  destinationId: z.string().nullable().default(null),
  landmarkNodeId: z.string().nullable().default(null),
  status: PhotoStatusSchema,
  tags: z.array(z.string()).default([]),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  originalFile: z.string().default(""),
});
export type CampusPhoto = z.infer<typeof PhotoSchema>;

export const LandmarkSchema = z.object({
  nodeId: z.string().min(1),
  photoId: z.string().min(1),
  title: z.string().min(1),
  instruction: z.string().default(""),
  status: VerificationStatusSchema,
});
export type Landmark = z.infer<typeof LandmarkSchema>;

export const QrCheckpointStatusSchema = z.enum(["active", "inactive", "maintenance"]);
export type QrCheckpointStatus = z.infer<typeof QrCheckpointStatusSchema>;

export const QrCheckpointSchema = z.object({
  id: z.string().min(2).regex(/^[a-z0-9_-]+$/, "Use lowercase letters, numbers, hyphens or underscores"),
  name: z.string().min(2),
  code: z.string().min(1),
  buildingId: z.string().nullable().default(null),
  nodeId: z.string().nullable().default(null),
  floor: z.string().nullable().default(null),
  roomNumber: z.string().nullable().default(null),
  position: LngLatSchema.nullable().default(null),
  category: CategoryIdSchema,
  description: z.string().default(""),
  status: QrCheckpointStatusSchema.default("active"),
  instructions: z.string().default(""),
  floorPlanImageId: z.string().nullable().default(null),
});
export type QrCheckpoint = z.infer<typeof QrCheckpointSchema>;

export const CampusMetaSchema = z.object({
  name: z.string().min(1),
  campusName: z.string().min(1),
  shortName: z.string().min(1),
  tagline: z.string().min(1),
  address: z.string().min(1),
  city: z.string().min(1),
  country: z.string().min(1),
  coordinates: LngLatSchema,
  osmWayId: z.number().int(),
  boundary: z.array(LngLatSchema).min(3),
  mapCenter: LngLatSchema,
  mapZoom: z.number().min(1).max(22),
  lastUpdated: z.string().min(1),
  version: z.string().min(1),
  attribution: z.string().min(1),
  coordinateNotice: z.string().min(1),
  sources: z.array(SourceSchema).default([]),
});
export type CampusMeta = z.infer<typeof CampusMetaSchema>;

export const CampusDataSchema = z.object({
  meta: CampusMetaSchema,
  categories: z.array(CategorySchema).min(1),
  buildings: z.array(BuildingSchema),
  destinations: z.array(DestinationSchema),
  nodes: z.array(GraphNodeSchema),
  edges: z.array(GraphEdgeSchema),
  photos: z.array(PhotoSchema),
  landmarks: z.array(LandmarkSchema),
  qrCheckpoints: z.array(QrCheckpointSchema).default([]),
  unassignedPhotoIds: z.array(z.string()).default([]),
});
export type CampusData = z.infer<typeof CampusDataSchema>;

export const ChatRoleSchema = z.enum(["user", "assistant"]);
export type ChatRole = z.infer<typeof ChatRoleSchema>;

export const ChatMessageSchema = z.object({
  id: z.string(),
  role: ChatRoleSchema,
  content: z.string(),
  destinationIds: z.array(z.string()).optional(),
  suggestions: z.array(z.string()).optional(),
  source: z.enum(["groq", "grok", "fallback"]).optional(),
  createdAt: z.number().optional(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatRequestSchema = z.object({
  messages: z
    .array(z.object({ role: ChatRoleSchema, content: z.string().min(1).max(2000) }))
    .min(1)
    .max(16),
  contextDestinationId: z.string().nullable().optional(),
  userLocation: z
    .object({
      lng: z.number().min(-180).max(180),
      lat: z.number().min(-90).max(90),
      accuracy: z.number().nonnegative().optional(),
    })
    .nullable()
    .optional(),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ChatResponseSchema = z.object({
  reply: z.string().min(1),
  destinationIds: z.array(z.string()).default([]),
  suggestedQuestions: z.array(z.string()).max(4).default([]),
  source: z.enum(["groq", "grok", "fallback"]),
  fallbackReason: z.string().optional(),
});
export type ChatResponse = z.infer<typeof ChatResponseSchema>;

export const RoutePreferenceSchema = z.enum(["shortest", "accessible"]);
export type RoutePreference = z.infer<typeof RoutePreferenceSchema>;

export const MapModeSchema = z.enum(["3d", "2d"]);
export type MapMode = z.infer<typeof MapModeSchema>;

export const GeoTupleSchema = LngLatSchema;
