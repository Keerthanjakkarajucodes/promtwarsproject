import type { Category, EvidenceLevel, EvidenceSignal, LeadBand, ReportStatus } from './types';

export const CATEGORY_LABEL: Record<Category, string> = {
  phone: 'Phone', laptop: 'Laptop', wallet: 'Wallet', bag: 'Bag', keys: 'Keys', id_card: 'ID card', book: 'Book', electronics: 'Electronics', accessory: 'Accessory', other: 'Other',
};
export const STATUS_LABEL: Record<ReportStatus, string> = {
  open: 'Open', possible_match: 'Possible match', verification_requested: 'Verification requested', handoff_arranged: 'Handoff arranged', recovered: 'Recovered', closed: 'Closed',
};
export const BAND_LABEL: Record<LeadBand, string> = { strong: 'Strong lead', possible: 'Possible lead', weak: 'Weak lead' };
export const SIGNAL_LABEL: Record<EvidenceSignal, string> = { photo: 'Photo', description: 'Description', time: 'Time', place: 'Place' };
export const LEVEL_LABEL: Record<EvidenceLevel, string> = { match: 'Agrees', partial: 'Partly agrees', conflict: 'Conflicts', unknown: 'Unknown' };

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
export function timeAgo(iso: string): string {
  const diff = (Date.parse(iso) - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function windowLabel(from: string, to: string): string {
  const a = new Date(from);
  const b = new Date(to);
  const sameDay = a.toDateString() === b.toDateString();
  const t = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return sameDay ? `${a.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${t(a)} to ${t(b)}` : `${dateTime(from)} to ${dateTime(to)}`;
}

export const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();

/** Value for <input type="datetime-local"> in local time. */
export function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
