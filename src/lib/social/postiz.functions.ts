import { createServerFn } from '@tanstack/react-start';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { postizScheduleRequestSchema } from './postiz-types';
import { fetchPostizChannels, publishOrSchedulePostiz } from './postiz.server';

/** Signed-in users: fetches connected social channels from Postiz (or returns configured: false). */
export const getPostizChannels = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    return fetchPostizChannels();
  });

/** Signed-in users: uploads artwork and publishes/schedules on selected Postiz social channels. */
export const schedulePostizPost = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => postizScheduleRequestSchema.parse(input))
  .handler(async ({ data }) => {
    return publishOrSchedulePostiz(data);
  });
