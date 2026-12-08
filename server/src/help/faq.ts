/**
 * The maintained help source for the TRACE assistant. The chatbot may only explain the platform
 * using these entries; anything not covered here must be answered with "not documented".
 * Keep entries short, factual, and in sync with the product.
 */
export interface FaqEntry { id: string; question: string; keywords: string[]; answer: string; link?: { label: string; to: string } }

export const FAQ: FaqEntry[] = [
  {
    id: 'report-lost',
    question: 'How do I report a lost item?',
    keywords: ['report', 'lost', 'lose', 'missing', 'file', 'post', 'misplaced'],
    answer: 'Choose "Report" and then "I lost something". Pick a category, describe the item (colour, brand, marks), choose the approximate area and the time window when you last had it, and add a photo if you have one. TRACE then checks open found reports and shows any leads in your Match Inbox.',
    link: { label: 'Report a lost item', to: '/report/lost' },
  },
  {
    id: 'report-found',
    question: 'How do I report a found item?',
    keywords: ['found', 'find', 'picked', 'hand', 'in', 'report', 'turn'],
    answer: 'Choose "Report" and then "I found something", or open a lost report that looks like the item and choose "I found this" to start with its details filled in. A photo is required for found items. Describe what is visible, choose the approximate area and time, and add at least two private details only the owner would know (for example what is inside, or a sticker). Those private details are never shown publicly and are used to check claims.',
    link: { label: 'Report a found item', to: '/report/found' },
  },
  {
    id: 'how-matching-works',
    question: 'How does AI matching work?',
    keywords: ['match', 'matching', 'ai', 'gemini', 'how', 'work', 'score', 'lead', 'algorithm'],
    answer: 'Matching has two stages. First, TRACE filters reports by compatible category, overlapping time window and nearby area. Then Gemini compares the photo and description of each remaining pair. Each lead shows its evidence for photo, description, time and place, plus what is uncertain. A lead is a suggestion, not proof of ownership: the owner still has to answer private questions and the finder decides.',
  },
  {
    id: 'prove-ownership',
    question: 'How do I prove that an item is mine?',
    keywords: ['prove', 'ownership', 'verify', 'verification', 'claim', 'mine', 'questions', 'owner'],
    answer: 'Open the found report and choose "This is mine", or open a lead in your Match Inbox and choose "This might be mine". TRACE asks a few category-specific questions, such as what is inside a bag or what is on the lock screen wallpaper. Your answers are compared with the private details the finder recorded and then shown to the finder, who can approve, ask you one more question, or decline. A good AI comparison never approves a claim on its own. TRACE never asks for passwords, PINs, OTPs, unlock codes or full ID numbers. If the answers are unclear, the finder reviews them manually; nothing is rejected automatically.',
  },
  {
    id: 'contact-recovery',
    question: 'How do I contact the finder and arrange recovery?',
    keywords: ['contact', 'finder', 'meet', 'handover', 'handoff', 'recover', 'recovery', 'pick', 'collect', 'return', 'arrange', 'code', 'qr', 'token', 'desk'],
    answer: 'TRACE never shares phone numbers or emails. After the finder approves your claim, one of you proposes a handover point configured for that place (a staffed lost-and-found or help desk where the venue has one, otherwise a busy public meeting point) and the other agrees. You then get a one-time recovery code with a QR code. Show it at the handover; the finder or the desk verifies it, and you confirm you got the item back. The code works once, expires, and only confirms the agreed handover. If you lose it, sign in again and request a new one; the finder must approve it.',
  },
  {
    id: 'places',
    question: 'Does TRACE only work on campus?',
    keywords: ['campus', 'place', 'places', 'venue', 'event', 'festival', 'mall', 'park', 'airport', 'stadium', 'conference', 'where', 'location'],
    answer: 'No. Each report belongs to a place or event, such as a campus, a public space or a festival. Every place has its own areas and trusted handover points, and items are only matched within the same place. Choose the place when you report; TRACE never guesses your location. The places in this demo are fictional.',
  },
  {
    id: 'privacy',
    question: 'Are exact locations and verification answers public?',
    keywords: ['public', 'private', 'privacy', 'exact', 'location', 'answers', 'visible', 'see', 'share', 'data', 'safe'],
    answer: 'No. Public reports show only the category, a general description, the approximate area and the date. Exact locations, the finder\'s private details and your verification answers are visible only to the people involved, and only where needed. The help assistant cannot see them either.',
  },
  {
    id: 'possible-match',
    question: 'What should I do when I see a possible match?',
    keywords: ['possible', 'match', 'lead', 'notification', 'next', 'what', 'do', 'strong', 'weak'],
    answer: 'Open your Match Inbox and read the evidence for the lead, including what is uncertain. If it looks like yours, choose "This might be mine" and answer the private questions. If it is clearly not yours, you can leave it. Your report stays open either way, and TRACE keeps checking new found reports.',
    link: { label: 'Open Match Inbox', to: '/inbox' },
  },
  {
    id: 'account',
    question: 'How do I create an account or sign in?',
    keywords: ['account', 'sign', 'signin', 'signup', 'login', 'log', 'register', 'password', 'create', 'email', 'out'],
    answer: 'Choose "Sign in" at the top right. To create an account, switch to "Create account", enter your name, email and a password of at least 8 characters. You stay signed in on this device until you sign out from the account menu. Reports you create while signed in are linked to your account and only you can manage them.',
    link: { label: 'Sign in or create an account', to: '/signin' },
  },
  {
    id: 'demo',
    question: 'What is the demo?',
    keywords: ['demo', 'sample', 'try', 'aanya', 'ravi', 'meera', 'persona', 'test'],
    answer: 'The demo lets you explore TRACE as one of three fictional people (Aanya, Ravi or Meera) with sample reports that are labelled "Sample". Demo people are shared and are not real accounts, and their items never match real reports. Sign in with your own account to report real items.',
  },
  {
    id: 'search',
    question: 'Can I search reported items?',
    keywords: ['search', 'browse', 'discover', 'look', 'any', 'reported', 'list'],
    answer: 'Yes. The Discover page lists open lost and found reports with filters for type, category, area and date. Only public details are shown there. To be matched automatically, file your own report.',
    link: { label: 'Browse Discover', to: '/discover' },
  },
  {
    id: 'close-report',
    question: 'How do I close a report?',
    keywords: ['close', 'delete', 'remove', 'cancel', 'got', 'back', 'resolved'],
    answer: 'Open the report from My Reports and choose "Close report". Only the person who filed it can close it.',
    link: { label: 'Open My Reports', to: '/my-reports' },
  },
];

export const SUPPORT_HINT = 'If you need help with something the guide does not cover, ask at the campus lost-and-found desk.';

const STOP = new Set(['how', 'what', 'do', 'does', 'in', 'any', 'see', 'work', 'next', 'back', 'got', 'data', 'look', 'out', 'log', 'the', 'is', 'a', 'i', 'my']);
const tokens = (s: string): string[] => (s.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => !STOP.has(w));

/** Ranks FAQ entries by keyword overlap with the question (deterministic retrieval, no AI). */
export function rankFaq(message: string, limit = 3): FaqEntry[] {
  const words = new Set(tokens(message));
  return FAQ.map((f) => ({ f, score: f.keywords.reduce((n, k) => n + (words.has(k) ? 1 : 0), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.f);
}
