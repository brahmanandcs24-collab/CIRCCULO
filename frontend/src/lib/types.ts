export type Role = 'customer' | 'owner' | 'admin';
export type Condition = 'new' | 'like_new' | 'good' | 'fair';
export type ListingType = 'rent' | 'buy' | 'both';

export interface User {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  city?: string;
  avatar?: string;
  bio?: string;
  role?: Role;
  isVerified: boolean;
  ratingAvg: number;
  ratingCount: number;
  createdAt?: string;
}

export interface PublicUser {
  _id: string;
  name: string;
  avatar?: string;
  city?: string;
  phone?: string;
  isVerified?: boolean;
  ratingAvg?: number;
  ratingCount?: number;
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  icon: string;
  isActive: boolean;
}

export interface Product {
  _id: string;
  title: string;
  description?: string;
  images: string[];
  conditionPhotos?: string[];
  condition: Condition;
  location: { city: string; area?: string };
  listingType: ListingType;
  rentPricePerDay?: number;
  salePrice?: number;
  deposit?: number;
  minRentDays?: number;
  maxRentDays?: number;
  unavailableDates?: string[];
  isAvailable?: boolean;
  status?: 'active' | 'sold' | 'removed' | 'under_review';
  ratingAvg: number;
  ratingCount: number;
  owner: PublicUser | string;
  category: Category | string;
  createdAt?: string;
}

export interface Review {
  _id: string;
  rating: number;
  comment?: string;
  createdAt: string;
  reviewer: PublicUser;
  product?: { _id: string; title: string; images: string[] };
}

export type RentalStatus =
  | 'pending' | 'accepted' | 'active' | 'return_requested' | 'completed'
  | 'rejected' | 'cancelled' | 'overdue' | 'disputed' | 'resolved';
export type PurchaseStatus = 'pending' | 'accepted' | 'completed' | 'rejected' | 'cancelled';

export interface HistoryEntry { status: string; note?: string; at: string }

export interface Rental {
  _id: string;
  product: { _id: string; title: string; images: string[]; status: string; location?: { city: string } };
  productSnapshot: { title: string; image?: string };
  customer: PublicUser;
  owner: PublicUser;
  viewerRole: 'customer' | 'owner' | 'admin';
  startDate: string;
  endDate: string;
  days: number;
  pricePerDay: number;
  rentTotal: number;
  deposit: number;
  grandTotal: number;
  message?: string;
  status: RentalStatus;
  statusHistory: HistoryEntry[];
  returnDueDate?: string;
  payment: { status: string };
  createdAt: string;
}

export interface Purchase {
  _id: string;
  product: { _id: string; title: string; images: string[]; status: string };
  productSnapshot: { title: string; image?: string };
  buyer: PublicUser;
  owner: PublicUser;
  viewerRole: 'buyer' | 'owner' | 'admin';
  price: number;
  message?: string;
  status: PurchaseStatus;
  statusHistory: HistoryEntry[];
  payment: { status: string };
  createdAt: string;
}

export interface AppNotification {
  _id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  data?: { rentalId?: string; purchaseId?: string; productId?: string };
  createdAt: string;
}

export interface Quote {
  startDate: string;
  endDate: string;
  days: number;
  pricePerDay: number;
  rentTotal: number;
  deposit: number;
  grandTotal: number;
}

export interface OwnerStats {
  totalListings: number;
  activeListings: number;
  pendingRequests: number;
  pendingRentals: number;
  pendingPurchases: number;
  acceptedRequests: number;
  completedTransactions: number;
  earnings: { rent: number; sales: number; total: number };
}

export interface Paged<T> { items: T[]; page: number; pages?: number; total: number }
