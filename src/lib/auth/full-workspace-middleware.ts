import { readAlbumLaunchRestricted } from '@/lib/auth/tester-access.server';
import { ALBUM_LAUNCH_MESSAGE } from '@/lib/billing/album-only-access';
import { createMiddleware } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { readAlbumOnlyAccess } from '@/lib/billing/album-only-access.server';
import { ALBUM_ONLY_MESSAGE } from '@/lib/billing/album-only-access';

/** Modules outside the album were not purchased with an album-only receipt. */
export const requireFullWorkspaceAuth = createMiddleware({ type: 'function' })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    if (await readAlbumLaunchRestricted(context.userId)) throw new Error(ALBUM_LAUNCH_MESSAGE);
    if (await readAlbumOnlyAccess(context.userId)) throw new Error(ALBUM_ONLY_MESSAGE);
    return next();
  });
