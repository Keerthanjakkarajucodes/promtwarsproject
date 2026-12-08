// Mirrors the API's public shapes (server/src/domain/types.ts).
export type Category = 'phone' | 'laptop' | 'wallet' | 'bag' | 'keys' | 'id_card' | 'book' | 'electronics' | 'accessory' | 'other';
export type ReportType = 'lost' | 'found';
export type ReportStatus = 'open' | 'possible_match' | 'verification_requested' | 'handoff_arranged' | 'recovered' | 'closed';
export type EvidenceLevel = 'match' | 'partial' | 'conflict' | 'unknown';
export type EvidenceSignal = 'photo' | 'description' | 'time' | 'place';
export type LeadBand = 'strong' | 'possible' | 'weak';
export type AgentName = 'intake' | 'matcher' | 'verifier' | 'coordinator';

/** account = signed in with Firebase; demo = shared, labelled demo person; guest = browsing only. */
export type UserKind = 'account' | 'demo' | 'guest';
export interface User { id: string; name: string; demo: boolean; kind?: UserKind; email?: string }
export interface Attributes { colour?: string; brand?: string; material?: string; marks?: string[]; summary?: string }
export interface Report {
  id: string; code: string; type: ReportType; category: Category; title: string; description: string; zoneId: string;
  timeFrom: string; timeTo: string; imageId?: string; attributes: Attributes; attributesSource: 'ai' | 'rules' | 'user';
  status: ReportStatus; ownerId: string; ownerName: string; demo: boolean; claimOnly?: boolean; placeId?: string; heldAt?: string; createdAt: string; updatedAt: string;
}
export interface Evidence { signal: EvidenceSignal; level: EvidenceLevel; reason: string }
export interface Handoff {
  zoneId: string; method?: 'desk' | 'meet'; time: string; note?: string; confirmedBy: string[]; agreedBy?: string[];
  tokenExpiresAt?: string; tokenUsedAt?: string; tokenAttempts?: number; tokenIssuable?: boolean; tokenIssuedAt?: string; reissueRequested?: boolean; verifiedBy?: 'finder' | 'desk';
}
export type PlaceType = 'campus' | 'public_venue' | 'event';
export interface HandoffPoint { id: string; name: string; kind: 'desk' | 'meeting_point'; staffed: boolean; hours?: string }
export interface Place { id: string; name: string; type: PlaceType; demo: boolean; city: string; dates?: string; areas: { id: string; name: string }[]; handoffPoints: HandoffPoint[] }
export interface Match {
  id: string; lostId: string; foundId: string; ownerId: string; finderId: string; score: number; band: LeadBand; evidence: Evidence[];
  uncertainty: string; source: 'ai' | 'rules'; status: 'suggested' | 'verifying' | 'approved' | 'declined' | 'handoff' | 'recovered' | 'dismissed';
  verificationId?: string; handoff?: Handoff; direct?: boolean; createdAt: string; updatedAt: string;
}
export type GradeLevel = 'consistent' | 'partly' | 'not_consistent' | 'unanswered';
export interface Verification {
  id: string; matchId: string; claimantId: string; finderId: string; questions: { id: string; prompt: string }[];
  answers?: Record<string, string>; grades?: { questionId: string; level: GradeLevel; reason: string }[];
  summary?: 'strong' | 'mixed' | 'low'; gradedBy?: 'ai' | 'rules'; attempts: number; finderNote?: string; moreInfoCount?: number;
  status: 'awaiting_answers' | 'awaiting_review' | 'approved' | 'declined'; createdAt: string; updatedAt: string;
}
export interface Notification { id: string; type: string; title: string; body: string; link: string; read: boolean; createdAt: string }
export interface AgentEvent { id: string; agent: AgentName; message: string; status: 'done' | 'fallback' | 'failed'; createdAt: string }
export interface Meta {
  categories: Category[]; zones: { id: string; name: string; placeId?: string }[]; handoverZones: string[]; places: Place[];
  questions: Record<Category, { id: string; prompt: string; hint: string }[]>; ai: boolean;
}
export interface InboxItem { match: Match; lost: Report; found: Report; role: 'owner' | 'finder'; verification?: Verification }
