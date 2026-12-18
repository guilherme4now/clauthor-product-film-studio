import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import { getImageProvidersHealth } from '@/lib/ai/image-providers/registry.server';
import { ASSET_APPROVAL_STATUSES } from './reference-library';
import {
  getAdminCostSummaryServer,
  getProjectCostSummaryServer,
  listProjectGenerationTimelineServer,
  restoreGenerationVersionServer,
  reviewGenerationRecordServer,
  toggleGenerationConsentServer,
} from './generation-history.server';

export const getProjectGenerationTimelineFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => z.object({ projectId: z.string().min(1).max(80) }).parse(input))
  .handler(async ({ data, context }) => {
    const [records, telemetry] = await Promise.all([
      listProjectGenerationTimelineServer(context.userId, data.projectId),
      getProjectCostSummaryServer(context.userId, data.projectId),
    ]);
    return { records, telemetry };
  });

export const reviewGenerationRecordFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        recordId: z.string().min(1).max(80),
        approvalStatus: z.enum(ASSET_APPROVAL_STATUSES),
        feedback: z.string().max(600).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const record = await reviewGenerationRecordServer(context.userId, data.recordId, {
      approvalStatus: data.approvalStatus,
      feedback: data.feedback,
    });
    return { record };
  });

export const restoreGenerationVersionFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => z.object({ recordId: z.string().min(1).max(80) }).parse(input))
  .handler(async ({ data, context }) => {
    const record = await restoreGenerationVersionServer(context.userId, data.recordId);
    return { record };
  });

export const toggleGenerationConsentFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        recordId: z.string().min(1).max(80),
        consentForPlatformLibrary: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const record = await toggleGenerationConsentServer(
      context.userId,
      data.recordId,
      data.consentForPlatformLibrary,
    );
    return { record };
  });

export const getAdminCostAndProvidersSummaryFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .handler(async ({ context }) => {
    const [telemetry, providers] = await Promise.all([
      getAdminCostSummaryServer(context.userId),
      getImageProvidersHealth(),
    ]);
    return { telemetry, providers };
  });

