import { supabase } from '@/lib/supabase';
import type { Json } from '@/integrations/supabase/types';

export type GlobalBrandKit = {
  brandName: string;
  handle: string;
  niche?: string;
  primaryColor: string;
  defaultCta: string;
  logoDataUrl: string | null;
};

export type CreativeKind = 'reel' | 'influencer' | 'carousel' | 'quote' | 'ad' | 'scene';

export type CreativeLibraryItem = {
  id: string;
  kind: CreativeKind;
  title: string;
  subtitle?: string;
  previewUrl?: string;
  caption?: string;
  createdAt: string;
};

const BRAND_KIT_STORAGE_KEY = 'clauthor_global_brand_kit_v1';
const CREATIVES_STORAGE_KEY = 'clauthor_creatives_library_v1';
export const BRAND_KIT_EVENT = 'clauthor:brandkit-updated';
export const CREATIVES_EVENT = 'clauthor:creatives-updated';

export const DEFAULT_GLOBAL_BRAND_KIT: GlobalBrandKit = {
  brandName: '',
  handle: '@suamarca',
  niche: '',
  primaryColor: '#ff1a3a',
  defaultCta: 'Garantir agora',
  logoDataUrl: null,
};

export function loadGlobalBrandKit(): GlobalBrandKit {
  try {
    const raw = localStorage.getItem(BRAND_KIT_STORAGE_KEY);
    if (!raw) {
      const legacyHandle = localStorage.getItem('clauthor_brand_handle');
      return {
        ...DEFAULT_GLOBAL_BRAND_KIT,
        ...(legacyHandle ? { handle: legacyHandle } : {}),
      };
    }
    const parsed = JSON.parse(raw) as Partial<GlobalBrandKit>;
    return { ...DEFAULT_GLOBAL_BRAND_KIT, ...parsed };
  } catch {
    return DEFAULT_GLOBAL_BRAND_KIT;
  }
}

export async function saveGlobalBrandKit(kit: GlobalBrandKit, userId?: string): Promise<void> {
  try {
    localStorage.setItem(BRAND_KIT_STORAGE_KEY, JSON.stringify(kit));
    if (kit.handle) localStorage.setItem('clauthor_brand_handle', kit.handle);
    window.dispatchEvent(new CustomEvent(BRAND_KIT_EVENT, { detail: kit }));
  } catch {
    /* ignore quota errors */
  }

  if (userId) {
    try {
      await supabase.from('reels_brand_kits').upsert({
        user_id: userId,
        brand_name: kit.brandName || kit.handle.replace(/^@/, ''),
        instagram_handle: kit.handle,
        signature_text: kit.handle,
        default_cta: kit.defaultCta,
        colors: { primary: kit.primaryColor, secondary: '#111111', text: '#ffffff' } as NonNullable<Json>,
        auto_apply: true,
        signature_position: 'top-right',
      });
    } catch {
      /* non-fatal: localStorage already updated */
    }
  }
}

export function loadCreativeLibrary(): CreativeLibraryItem[] {
  try {
    const raw = localStorage.getItem(CREATIVES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CreativeLibraryItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCreativeItem(item: Omit<CreativeLibraryItem, 'id' | 'createdAt'>): CreativeLibraryItem {
  const entry: CreativeLibraryItem = {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  try {
    const current = loadCreativeLibrary();
    const next = [entry, ...current].slice(0, 48);
    localStorage.setItem(CREATIVES_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(CREATIVES_EVENT, { detail: next }));
  } catch {
    /* ignore quota errors */
  }
  return entry;
}

export function removeCreativeItem(id: string): CreativeLibraryItem[] {
  const next = loadCreativeLibrary().filter((item) => item.id !== id);
  try {
    localStorage.setItem(CREATIVES_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(CREATIVES_EVENT, { detail: next }));
  } catch {
    /* ignore */
  }
  return next;
}
