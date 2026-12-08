import { z } from 'zod';
import { generateJson, type ImagePart } from './gemini.js';
import { descriptionEvidenceRules, keywords } from '../domain/scoring.js';
import { gradeAnswerRules } from '../domain/verification.js';
import type { Attributes, Category, Evidence, Grade, Report } from '../domain/types.js';

const COLOURS = ['black', 'white', 'grey', 'gray', 'silver', 'gold', 'red', 'blue', 'navy', 'green', 'yellow', 'orange', 'pink', 'purple', 'brown', 'tan', 'beige', 'maroon', 'teal'];
const BRANDS = ['apple', 'samsung', 'oneplus', 'xiaomi', 'redmi', 'realme', 'dell', 'hp', 'lenovo', 'asus', 'acer', 'boat', 'sony', 'jbl', 'wildcraft', 'skybags', 'american tourister', 'fastrack', 'titan', 'casio', 'nike', 'adidas', 'puma', 'milton', 'hydro flask', 'airpods'];

/** Rule-based intake: pulls colour and brand words from text. */
export function intakeRules(text: string): Attributes {
  const lower = text.toLowerCase();
  const colour = COLOURS.find((c) => new RegExp(`\\b${c}\\b`).test(lower));
  const brand = BRANDS.find((b) => lower.includes(b));
  return {
    colour: colour === 'gray' ? 'grey' : colour,
    brand: brand ? brand.replace(/\b\w/g, (m) => m.toUpperCase()) : undefined,
    marks: [],
  };
}

const AttributesSchema = z.object({
  colour: z.string().max(40).optional().nullable(),
  brand: z.string().max(40).optional().nullable(),
  material: z.string().max(40).optional().nullable(),
  marks: z.array(z.string().max(80)).max(5).optional().nullable(),
  summary: z.string().max(160).optional().nullable(),
  sensitive: z.boolean().optional().nullable(),
});

const clean = (v: string | null | undefined) => (v && v.trim() && !/^(none|unknown|n\/a)$/i.test(v.trim()) ? v.trim() : undefined);

/** Intake agent: reads the photo and text and proposes structured attributes the user can correct. */
export async function intakeAgent(input: { category: Category; title: string; description: string; image?: ImagePart }): Promise<{ attributes: Attributes; source: 'ai' | 'rules'; sensitive: boolean }> {
  const prompt = `You are the Intake agent of TRACE, a campus lost-and-found service.
Extract identifying attributes of the item from the photo (if any) and the text. Be factual; do not guess brands you cannot see or read.
Never copy personal data such as names, ID numbers, phone numbers or card numbers into any field. Set "sensitive" true if the photo shows such data or a face.
Category: ${input.category}
Title: ${input.title}
Description: ${input.description}
Return JSON: {"colour": string|null, "brand": string|null, "material": string|null, "marks": string[] (distinctive marks, max 4, short), "summary": string (one neutral sentence, max 20 words), "sensitive": boolean}`;
  try {
    const raw = await generateJson<unknown>(prompt, input.image ? [input.image] : []);
    const parsed = AttributesSchema.parse(raw);
    return {
      attributes: {
        colour: clean(parsed.colour)?.toLowerCase(),
        brand: clean(parsed.brand),
        material: clean(parsed.material)?.toLowerCase(),
        marks: (parsed.marks ?? []).map((m) => m.trim()).filter(Boolean).slice(0, 4),
        summary: clean(parsed.summary),
      },
      source: 'ai',
      sensitive: Boolean(parsed.sensitive),
    };
  } catch {
    return { attributes: intakeRules(`${input.title} ${input.description}`), source: 'rules', sensitive: input.category === 'id_card' };
  }
}

const LevelSchema = z.enum(['match', 'partial', 'conflict', 'unknown']);
const CompareSchema = z.object({
  photo: z.object({ level: LevelSchema, reason: z.string().max(200) }),
  description: z.object({ level: LevelSchema, reason: z.string().max(200) }),
  uncertainty: z.string().max(200),
});

function describe(r: Report): string {
  const a = r.attributes;
  return `${r.type.toUpperCase()} ${r.category}: "${r.title}". ${r.description} | colour: ${a.colour ?? '-'}; brand: ${a.brand ?? '-'}; material: ${a.material ?? '-'}; marks: ${(a.marks ?? []).join(', ') || '-'}`;
}

/** Matcher agent, stage 2: compares photo and description of one candidate pair. Time and place are scored in code. */
export async function compareAgent(lost: Report, found: Report, images: { lost?: ImagePart; found?: ImagePart }): Promise<{ photo: Evidence; description: Evidence; uncertainty: string; source: 'ai' | 'rules' }> {
  const imgs: ImagePart[] = [];
  const order: string[] = [];
  if (images.lost) { imgs.push(images.lost); order.push('LOST item photo'); }
  if (images.found) { imgs.push(images.found); order.push('FOUND item photo'); }
  const prompt = `You are the Matcher agent of TRACE. Decide how well a LOST report and a FOUND report describe the same physical item.
${order.length ? `Images attached in order: ${order.join(', ')}.` : 'No photos are attached.'}
${describe(lost)}
${describe(found)}
Rules: judge only visible or stated evidence. If only one or no photo exists, photo.level must be "unknown". Use "conflict" when details clearly contradict (different colour, brand, shape).
Reasons must be short, plain, specific, and must not reveal personal data. "uncertainty" names the single biggest thing that is not certain.
Return JSON: {"photo": {"level": "match|partial|conflict|unknown", "reason": string}, "description": {"level": "match|partial|conflict|unknown", "reason": string}, "uncertainty": string}`;
  try {
    const parsed = CompareSchema.parse(await generateJson<unknown>(prompt, imgs));
    const photoLevel = imgs.length < 2 ? 'unknown' : parsed.photo.level;
    return {
      photo: { signal: 'photo', level: photoLevel, reason: imgs.length < 2 ? 'Only one report has a photo.' : parsed.photo.reason },
      description: { signal: 'description', level: parsed.description.level, reason: parsed.description.reason },
      uncertainty: parsed.uncertainty,
      source: 'ai',
    };
  } catch {
    const description = descriptionEvidenceRules(lost, found);
    return {
      photo: { signal: 'photo', level: 'unknown', reason: 'Photos were not compared (AI offline).' },
      description,
      uncertainty: 'Photos were not compared, so this lead relies on text, time and place only.',
      source: 'rules',
    };
  }
}

const GradeSchema = z.object({
  grades: z.array(z.object({ questionId: z.string(), level: z.enum(['consistent', 'partly', 'not_consistent', 'unanswered']), reason: z.string().max(200) })),
});

/** Verifier agent: compares claimant answers to the finder's private answers. Reasons never quote the private answer. */
export async function gradeAgent(questions: { id: string; prompt: string }[], expected: Record<string, string>, given: Record<string, string>): Promise<{ grades: Grade[]; source: 'ai' | 'rules' }> {
  const rows = questions.map((q) => ({ questionId: q.id, question: q.prompt, finderNote: expected[q.id] ?? '', claimantAnswer: given[q.id] ?? '' }));
  const prompt = `You are the Verifier agent of TRACE. A finder wrote private notes about an item. A claimant answered questions about it.
For each row, judge whether the claimant's answer is consistent with the finder's note. Allow different wording and minor omissions.
Levels: "consistent", "partly", "not_consistent", or "unanswered" (empty or "I don't know"). If the finder note is empty, use "partly" and say the finder should judge.
Write a short reason (max 18 words) for the finder. Do not quote the finder note verbatim. You do not decide ownership; a person does.
Rows: ${JSON.stringify(rows)}
Return JSON: {"grades": [{"questionId": string, "level": string, "reason": string}]}`;
  try {
    const parsed = GradeSchema.parse(await generateJson<unknown>(prompt));
    const byId = new Map(parsed.grades.map((g) => [g.questionId, g]));
    const grades = questions.map((q) => byId.get(q.id) ?? gradeAnswerRules(q.id, expected[q.id], given[q.id]));
    return { grades, source: 'ai' };
  } catch {
    return { grades: questions.map((q) => gradeAnswerRules(q.id, expected[q.id], given[q.id])), source: 'rules' };
  }
}

export { keywords };
