import type { Condition, ListingType, Product, PublicUser, PurchaseStatus, RentalStatus } from './types';
import { colors } from '../theme';

export const money = (n?: number) => (n === undefined || n === null ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`);

export const CONDITION_LABEL: Record<Condition, string> = {
  new: 'Brand new', like_new: 'Like new', good: 'Good', fair: 'Fair',
};

export const TYPE_LABEL: Record<ListingType, string> = { rent: 'For rent', buy: 'For sale', both: 'Rent or buy' };

export const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';

export const fmtRange = (a: string, b: string) => `${fmtDate(a)} – ${fmtDate(b)}`;

export const fmtAgo = (iso: string) => {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

/** YYYY-MM-DD for "today" in UTC (the API normalises dates to UTC days). */
export const todayISO = () => new Date().toISOString().slice(0, 10);

export const ownerOf = (p: Product): PublicUser | undefined => (typeof p.owner === 'string' ? undefined : p.owner);

/** Headline price for cards. */
export function priceLabel(p: Pick<Product, 'listingType' | 'rentPricePerDay' | 'salePrice'>) {
  if (p.listingType === 'buy') return money(p.salePrice);
  if (p.listingType === 'rent') return `${money(p.rentPricePerDay)}/day`;
  return `${money(p.rentPricePerDay)}/day`;
}

type Tone = { fg: string; bg: string; label: string };
const T = (fg: string, bg: string, label: string): Tone => ({ fg, bg, label });

export const RENTAL_STATUS: Record<RentalStatus, Tone> = {
  pending: T(colors.warning, colors.warningSoft, 'Pending'),
  accepted: T(colors.info, colors.infoSoft, 'Accepted'),
  active: T(colors.primary, colors.primarySoft, 'Active'),
  return_requested: T(colors.info, colors.infoSoft, 'Return requested'),
  completed: T(colors.primaryDark, colors.primarySoft, 'Completed'),
  rejected: T(colors.danger, colors.dangerSoft, 'Rejected'),
  cancelled: T(colors.textMuted, '#F1F5F9', 'Cancelled'),
  overdue: T(colors.danger, colors.dangerSoft, 'Overdue'),
  disputed: T(colors.danger, colors.dangerSoft, 'Disputed'),
  resolved: T(colors.primaryDark, colors.primarySoft, 'Resolved'),
};

export const PURCHASE_STATUS: Record<PurchaseStatus, Tone> = {
  pending: RENTAL_STATUS.pending,
  accepted: RENTAL_STATUS.accepted,
  completed: RENTAL_STATUS.completed,
  rejected: RENTAL_STATUS.rejected,
  cancelled: RENTAL_STATUS.cancelled,
};
