import { z } from 'zod';
import { CATEGORIES, REPORT_TYPES } from './domain/types.js';
import { PLACES, placeById, ZONES, zoneById } from './domain/zones.js';

const zoneIds = ZONES.map((z) => z.id) as [string, ...string[]];
const placeIds = PLACES.map((p) => p.id) as [string, ...string[]];
const MAX_IMAGE_BASE64 = 700_000; // about 500 KB binary; the web app resizes photos before upload

const isoDate = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date');
const text = (min: number, max: number) => z.string().trim().min(min).max(max);

export const ImageSchema = z.object({
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  data: z.string().max(MAX_IMAGE_BASE64, 'Photo is too large').regex(/^[A-Za-z0-9+/=]+$/, 'Invalid photo data'),
});

export const NewReportSchema = z.object({
  type: z.enum(REPORT_TYPES),
  category: z.enum(CATEGORIES),
  title: text(3, 60),
  description: text(10, 500),
  placeId: z.enum(placeIds, { message: 'Choose the place or event first.' }),
  zoneId: z.enum(zoneIds, { message: 'Choose an area.' }),
  heldAt: z.string().max(40).optional(),
  exactLocation: z.string().trim().max(120).optional(),
  timeFrom: isoDate,
  timeTo: isoDate,
  image: ImageSchema.optional(),
  privateAnswers: z.record(z.string().max(40), z.string().trim().max(200)).optional(),
  attributes: z.object({
    colour: z.string().trim().max(40).optional(),
    brand: z.string().trim().max(40).optional(),
    material: z.string().trim().max(40).optional(),
    marks: z.array(z.string().trim().max(80)).max(5).optional(),
    summary: z.string().trim().max(160).optional(),
  }).optional(),
}).refine((v) => zoneById(v.zoneId)?.placeId === v.placeId, { message: 'Choose an area inside the selected place.', path: ['zoneId'] })
  .refine((v) => !v.heldAt || (v.type === 'found' && placeById(v.placeId)?.handoffPoints.some((h) => h.id === v.heldAt && h.kind === 'desk' && h.staffed)), { message: 'Choose a staffed desk at this place, or keep the item with you.', path: ['heldAt'] })
  .refine((v) => v.type === 'lost' || v.image, { message: 'A photo is required for found items.', path: ['image'] })
  .refine((v) => v.type === 'lost' || Object.values(v.privateAnswers ?? {}).filter((a) => a.length > 0).length >= 2, { message: 'Add at least two private details so the owner can be verified.', path: ['privateAnswers'] });

export const IntakeSchema = z.object({
  category: z.enum(CATEGORIES),
  title: text(0, 60).default(''),
  description: text(0, 500).default(''),
  image: ImageSchema.optional(),
});

export const SessionSchema = z.object({
  persona: z.enum(['aanya', 'ravi', 'meera', 'desk']).optional(),
  name: z.string().max(30).optional(),
});

export const AnswersSchema = z.object({ answers: z.record(z.string().max(40), z.string().trim().max(300)) });
export const DecisionSchema = z.object({
  decision: z.enum(['approve', 'decline', 'more_info']),
  note: z.string().trim().max(200).optional(),
}).refine((d) => d.decision !== 'more_info' || (d.note && d.note.length >= 5), { message: 'Tell the claimant what else you would like to know.', path: ['note'] });
export const HandoffSchema = z.object({ zoneId: z.string().min(1).max(40), method: z.enum(['desk', 'meet']).optional(), time: isoDate, note: z.string().trim().max(140).optional() });
export const TokenSchema = z.object({ code: z.string().trim().min(4).max(20) });

export const SearchSchema = z.object({
  q: z.string().trim().max(80).optional(),
  type: z.enum(REPORT_TYPES).optional(),
  category: z.enum(CATEGORIES).optional(),
  place: z.enum(placeIds).optional(),
  zone: z.enum(zoneIds).optional(),
  days: z.coerce.number().int().min(1).max(90).optional(),
});
