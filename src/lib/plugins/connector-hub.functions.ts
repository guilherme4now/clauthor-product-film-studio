import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import {
  configurePluginServer,
  disconnectAndPurgePluginServer,
  executePluginActionServer,
  listPluginsForUserServer,
  testPluginConnectionServer,
  togglePluginEnabledServer,
} from './connector-hub.server';

export const listConnectorPluginsFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .handler(async ({ context }) => {
    return listPluginsForUserServer(context.userId);
  });

export const configureConnectorPluginFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pluginId: z.string().min(1).max(60),
        credential: z.string().max(400).optional(),
        grantedPermissions: z.array(z.string().max(80)).max(16).optional(),
        dailyLimit: z.number().int().min(1).max(10000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const plugin = await configurePluginServer(context.userId, data);
    return { plugin };
  });

export const toggleConnectorPluginFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pluginId: z.string().min(1).max(60),
        enabled: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const plugin = await togglePluginEnabledServer(context.userId, data.pluginId, data.enabled);
    return { plugin };
  });

export const disconnectConnectorPluginFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => z.object({ pluginId: z.string().min(1).max(60) }).parse(input))
  .handler(async ({ data, context }) => {
    const plugin = await disconnectAndPurgePluginServer(context.userId, data.pluginId);
    return { plugin };
  });

export const testConnectorPluginFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => z.object({ pluginId: z.string().min(1).max(60) }).parse(input))
  .handler(async ({ data, context }) => {
    return testPluginConnectionServer(context.userId, data.pluginId);
  });

export const executeConnectorPluginActionFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pluginId: z.string().min(1).max(60),
        actionId: z.string().min(1).max(80),
        humanApproved: z.boolean().optional(),
        summary: z.string().max(240).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return executePluginActionServer(context.userId, data);
  });

