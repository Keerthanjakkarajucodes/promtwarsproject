import type { Category, Grade, GradeLevel } from './types.js';
import { keywords, overlap } from './scoring.js';

export interface QuestionTemplate {
  id: string;
  prompt: string;
  hint: string;
}

/**
 * Category-specific ownership questions. They ask about appearance, contents and wear only.
 * They never ask for passwords, OTPs, unlock codes, or full ID/card numbers.
 */
export const TEMPLATES: Record<Category, QuestionTemplate[]> = {
  phone: [
    { id: 'case', prompt: 'Describe the phone case or cover (colour, pattern, stickers).', hint: 'e.g. clear case with a pressed flower' },
    { id: 'wallpaper', prompt: 'What does the lock-screen wallpaper show?', hint: 'Describe the picture, not your passcode' },
    { id: 'damage', prompt: 'Any scratches, cracks or marks? Where?', hint: 'e.g. crack in the top-left corner' },
  ],
  laptop: [
    { id: 'stickers', prompt: 'Describe any stickers or marks on the lid.', hint: 'e.g. NASA sticker near the hinge' },
    { id: 'sleeve', prompt: 'Was it in a sleeve or bag? Describe it.', hint: 'Colour, material, brand' },
    { id: 'damage', prompt: 'Any dents, scratches or missing keys?', hint: 'Location and shape' },
  ],
  wallet: [
    { id: 'contents', prompt: 'Name two things inside apart from cash.', hint: 'e.g. a metro card and a movie ticket' },
    { id: 'colour', prompt: 'Describe the inside colour or lining.', hint: 'e.g. tan lining with a zip pocket' },
    { id: 'cash', prompt: 'Roughly how much cash was in it?', hint: 'A range is fine' },
  ],
  bag: [
    { id: 'contents', prompt: 'Name two items that were inside.', hint: 'e.g. a blue notebook and a water bottle' },
    { id: 'keychain', prompt: 'Describe any keychain, patch or tag attached.', hint: 'Shape, colour' },
    { id: 'damage', prompt: 'Any tear, stain or repaired part?', hint: 'Where on the bag' },
  ],
  keys: [
    { id: 'count', prompt: 'How many keys, and what else is on the ring?', hint: 'e.g. 3 keys and a bottle opener' },
    { id: 'keychain', prompt: 'Describe the keychain.', hint: 'Shape, colour, text' },
    { id: 'tag', prompt: 'Any coloured key caps or labels?', hint: 'Colours only' },
  ],
  id_card: [
    { id: 'lanyard', prompt: 'Describe the lanyard or holder.', hint: 'Colour, text on it' },
    { id: 'dept', prompt: 'Which department or programme is printed on it?', hint: 'No ID numbers please' },
    { id: 'extra', prompt: 'Was anything else attached or tucked behind it?', hint: 'e.g. a library card' },
  ],
  book: [
    { id: 'notes', prompt: 'Describe any notes, highlights or name written inside.', hint: 'Colour of highlighter, page area' },
    { id: 'cover', prompt: 'Describe the cover condition or any cover added.', hint: 'e.g. brown paper cover' },
    { id: 'bookmark', prompt: 'Was there a bookmark or paper inside?', hint: 'What it looks like' },
  ],
  electronics: [
    { id: 'case', prompt: 'Describe the case, cover or pouch.', hint: 'Colour, material' },
    { id: 'marks', prompt: 'Any engraving, sticker or mark?', hint: 'Describe, no serial numbers' },
    { id: 'accessory', prompt: 'What came with it (cable, ear tips, strap)?', hint: 'Colours and sizes' },
  ],
  accessory: [
    { id: 'look', prompt: 'Describe it in detail (colour, material, design).', hint: 'e.g. silver strap with a blue dial' },
    { id: 'marks', prompt: 'Any engraving, scratch or repair?', hint: 'Where' },
    { id: 'packaging', prompt: 'Was it in a pouch, box or case?', hint: 'Describe it' },
  ],
  other: [
    { id: 'look', prompt: 'Describe it in detail (colour, size, material).', hint: 'Be specific' },
    { id: 'marks', prompt: 'Any marks, labels or damage?', hint: 'Where' },
    { id: 'context', prompt: 'What was with it or inside it?', hint: 'Anything nearby or attached' },
  ],
};

const SECRET_PATTERNS = [/\bpass(word|code)\b/i, /\botp\b/i, /\bpin\b/i, /unlock code/i, /\bcvv\b/i, /\b\d{8,}\b/];

/** True if a free-text answer appears to contain a secret we must not store. */
export function looksLikeSecret(text: string): boolean {
  return SECRET_PATTERNS.some((p) => p.test(text));
}

/** Rule-based grading fallback when AI is unavailable. Never rejects; it only informs the finder. */
export function gradeAnswerRules(questionId: string, expected: string | undefined, given: string | undefined): Grade {
  if (!given || !given.trim() || /^i don'?t know$/i.test(given.trim())) {
    return { questionId, level: 'unanswered', reason: 'The claimant did not know.' };
  }
  if (!expected || !expected.trim()) {
    return { questionId, level: 'partly', reason: 'You did not give a private answer for this question; judge it yourself.' };
  }
  const ratio = overlap(keywords(expected), keywords(given));
  let level: GradeLevel = 'not_consistent';
  if (ratio >= 0.5) level = 'consistent';
  else if (ratio >= 0.2) level = 'partly';
  const reason = level === 'consistent' ? 'Key details agree with your private note.' : level === 'partly' ? 'Some details agree.' : 'Details do not clearly agree with your note.';
  return { questionId, level, reason };
}

export function summarise(grades: Grade[]): 'strong' | 'mixed' | 'low' {
  const consistent = grades.filter((g) => g.level === 'consistent').length;
  const bad = grades.filter((g) => g.level === 'not_consistent').length;
  if (consistent >= Math.round((grades.length * 2) / 3) && bad === 0) return 'strong';
  if (consistent === 0 && bad >= 1) return 'low';
  return 'mixed';
}
