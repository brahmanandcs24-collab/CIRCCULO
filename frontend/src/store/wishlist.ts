import { create } from 'zustand';
import { api } from '../lib/api';
import type { Product } from '../lib/types';

interface WishlistState {
  ids: Set<string>;
  load: () => Promise<void>;
  clear: () => void;
  toggle: (p: Pick<Product, '_id'>) => Promise<void>;
}

export const useWishlist = create<WishlistState>((set, get) => ({
  ids: new Set(),
  load: async () => {
    const { data } = await api.get<{ items: Product[] }>('/wishlist');
    set({ ids: new Set(data.items.map((p) => p._id)) });
  },
  clear: () => set({ ids: new Set() }),
  // Optimistic toggle; reverts if the server rejects it.
  toggle: async (p) => {
    const had = get().ids.has(p._id);
    const next = new Set(get().ids);
    if (had) next.delete(p._id); else next.add(p._id);
    set({ ids: next });
    try {
      if (had) await api.delete(`/wishlist/${p._id}`); else await api.post(`/wishlist/${p._id}`);
    } catch {
      const back = new Set(get().ids);
      if (had) back.add(p._id); else back.delete(p._id);
      set({ ids: back });
    }
  },
}));
