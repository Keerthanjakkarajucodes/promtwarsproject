export const CATEGORIES = ['phone', 'laptop', 'wallet', 'bag', 'keys', 'id_card', 'book', 'electronics', 'accessory', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export const REPORT_TYPES = ['lost', 'found'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

/** Case lifecycle shown everywhere in the UI. */
export const STATUSES = ['open', 'possible_match', 'verification_requested', 'handoff_arranged', 'recovered', 'closed'] as const;
export type ReportStatus = (typeof STATUSES)[number];

export type EvidenceLevel = 'match' | 'partial' | 'conflict' | 'unknown';
export type EvidenceSignal = 'photo' | 'description' | 'time' | 'place';
export type LeadBand = 'strong' | 'possible' | 'weak';
export type AgentName = 'intake' | 'matcher' | 'verifier' | 'coordinator';

export interface Attributes {
  colour?: string;
  brand?: string;
  material?: string;
  marks?: string[];
  summary?: string;
}

/** account = signed in with Firebase Auth; demo = shared, labelled demo persona; guest = anonymous, read-only. */
export type UserKind = 'account' | 'demo' | 'guest';

export interface User {
  id: string;
  name: string;
  demo: boolean;
  kind?: UserKind;
  email?: string;
  /** Firebase auth_time (seconds): used to require a recent sign-in for sensitive steps. */
  authTime?: number;
}

/** Public report record. Private fields live in PrivateDetails and are never serialised to other users. */
export interface Report {
  id: string;
  code: string;
  type: ReportType;
  category: Category;
  title: string;
  description: string;
  /** The place or event this report belongs to (older reports default to the demo campus). */
  placeId?: string;
  zoneId: string;
  /** Found items only: id of a staffed desk where the finder dropped the item, if any. */
  heldAt?: string;
  timeFrom: string;
  timeTo: string;
  imageId?: string;
  attributes: Attributes;
  attributesSource: 'ai' | 'rules' | 'user';
  status: ReportStatus;
  ownerId: string;
  ownerName: string;
  demo: boolean;
  /** A private lost report created only to hold a direct claim; hidden from public lists and matching. */
  claimOnly?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PrivateDetails {
  id: string; // same as report id
  ownerId: string;
  exactLocation?: string;
  /** Finder's private answers to category verification questions, keyed by question id. */
  answers: Record<string, string>;
}

export interface Evidence {
  signal: EvidenceSignal;
  level: EvidenceLevel;
  reason: string;
}

export type MatchStatus = 'suggested' | 'verifying' | 'approved' | 'declined' | 'handoff' | 'recovered' | 'dismissed';

export interface Handoff {
  /** Handoff point id from the report's place configuration. */
  zoneId: string;
  /** desk = the item is handed over at (or held by) a staffed desk; meet = finder and owner meet at a public point. */
  method?: 'desk' | 'meet';
  time: string;
  note?: string;
  confirmedBy: string[];
  /** Users who agreed the proposed handover (both are needed). */
  agreedBy?: string[];
  /** One-time recovery code: only an HMAC hash is stored. Never returned to clients. */
  tokenHash?: string;
  tokenExpiresAt?: string;
  tokenUsedAt?: string;
  tokenAttempts?: number;
  /** The claimant may (re)generate a code: true when the handoff is agreed, and again after the finder approves a reissue. */
  tokenIssuable?: boolean;
  tokenIssuedAt?: string;
  reissueRequested?: boolean;
  verifiedBy?: 'finder' | 'desk';
}

export interface Match {
  id: string;
  lostId: string;
  foundId: string;
  ownerId: string; // owner of the lost report (claimant)
  finderId: string; // owner of the found report
  score: number;
  band: LeadBand;
  evidence: Evidence[];
  uncertainty: string;
  source: 'ai' | 'rules';
  status: MatchStatus;
  verificationId?: string;
  handoff?: Handoff;
  /** True when the owner claimed a found report directly ("This is mine") instead of via an AI lead. */
  direct?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type GradeLevel = 'consistent' | 'partly' | 'not_consistent' | 'unanswered';

export interface Grade {
  questionId: string;
  level: GradeLevel;
  reason: string;
}

export type VerificationStatus = 'awaiting_answers' | 'awaiting_review' | 'approved' | 'declined';

export interface Verification {
  id: string;
  matchId: string;
  claimantId: string;
  finderId: string;
  questions: { id: string; prompt: string }[];
  answers?: Record<string, string>;
  grades?: Grade[];
  summary?: 'strong' | 'mixed' | 'low';
  gradedBy?: 'ai' | 'rules';
  attempts: number;
  /** The finder's latest request for more information (shown to the claimant). */
  finderNote?: string;
  moreInfoCount?: number;
  status: VerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export type NotificationType = 'lead' | 'verification_requested' | 'verification_ready' | 'approved' | 'declined' | 'handoff' | 'recovered' | 'more_info';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export interface AgentEvent {
  id: string;
  reportIds: string[];
  agent: AgentName;
  message: string;
  status: 'done' | 'fallback' | 'failed';
  createdAt: string;
}

export interface StoredImage {
  id: string;
  ownerId: string;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  data: string; // base64
  createdAt: string;
}
