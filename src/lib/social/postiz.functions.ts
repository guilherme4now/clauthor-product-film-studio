import { createServerFn } from '@tanstack/react-start';

import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import {
  postizChannelsRequestSchema,
  postizScheduleRequestSchema,
} from './postiz-types';
import { fetchPostizChannels, publishOrSchedulePostiz } from './postiz.server';

/** Signed-in users: fetches connected social channels from their own Postiz key (or Admin key for Admins). */
export const getPostizChannels = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => postizChannelsRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    return fetchPostizChannels(context.userId, data);
  });

/** Signed-in users: uploads artwork and publishes/schedules on their selected Postiz social channels. */
export const schedulePostizPost = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => postizScheduleRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    return publishOrSchedulePostiz(context.userId, data);
  });

