import type { Category, ReportType } from '../lib/types';

/** Placeholder illustration for reports without a photo. Minimal line art in the TRACE palette. */
const PATHS: Record<Category, string> = {
  phone: 'M84 40h32a8 8 0 0 1 8 8v64a8 8 0 0 1-8 8H84a8 8 0 0 1-8-8V48a8 8 0 0 1 8-8zm8 72h16',
  laptop: 'M64 52h72a4 4 0 0 1 4 4v44H60V56a4 4 0 0 1 4-4zM48 100h104l-8 12H56z',
  wallet: 'M56 56h80a8 8 0 0 1 8 8v48a8 8 0 0 1-8 8H56a8 8 0 0 1-8-8V64a8 8 0 0 1 8-8zm64 24h24v16h-24a8 8 0 0 1 0-16z',
  bag: 'M68 60h64a8 8 0 0 1 8 8v52a8 8 0 0 1-8 8H68a8 8 0 0 1-8-8V68a8 8 0 0 1 8-8zm16 0V52a16 16 0 0 1 32 0v8M76 92h48v20H76z',
  keys: 'M78 64a18 18 0 1 1 0 36 18 18 0 0 1 0-36zm14 26 46 26m-12-7 8-10m-20 3 6-8',
  id_card: 'M52 56h96a8 8 0 0 1 8 8v48a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8V64a8 8 0 0 1 8-8zm16 20a10 10 0 1 0 0 1zM96 76h40M96 92h28M100 40v16',
  book: 'M60 48h64a8 8 0 0 1 8 8v72H68a8 8 0 0 1-8-8zm0 72a8 8 0 0 1 8-8h64M80 68h32',
  electronics: 'M76 72a24 24 0 0 1 48 0v20M68 92h16v28H68a8 8 0 0 1-8-8v-12a8 8 0 0 1 8-8zm48 0h16a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8h-16z',
  accessory: 'M100 60a28 28 0 1 1 0 56 28 28 0 0 1 0-56zm-12-24h24l4 24m-32 0 4-24m-4 104h24l4-24m-32 0 4 24M100 76v12l8 6',
  other: 'M64 68l36-20 36 20v44l-36 20-36-20zm0 0 36 20 36-20M100 88v44',
};

export function ItemArt({ category, type, label }: { category: Category; type: ReportType; label?: string }) {
  const tint = type === 'lost' ? '#F2BE5C' : '#5FD0C0';
  return (
    <svg className="art" viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <rect width="200" height="150" fill="#1C1925" />
      <circle cx="160" cy="24" r="60" fill={tint} fillOpacity="0.05" />
      <path d="M0 132 C 40 120, 70 140, 110 126 S 170 118, 200 128" fill="none" stroke="#8B7CF6" strokeOpacity="0.25" strokeDasharray="1 6" strokeLinecap="round" strokeWidth="2" />
      <path d={PATHS[category]} fill="none" stroke="#B8B3C6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
