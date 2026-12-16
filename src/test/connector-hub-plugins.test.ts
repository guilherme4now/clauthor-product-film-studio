import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  PLUGIN_CATEGORIES,
  PRIORITY_PLUGINS_CATALOG,
  evaluatePluginActionGuard,
} from '@/lib/plugins/connector-hub';
import {
  configurePluginServer,
  disconnectAndPurgePluginServer,
  executePluginActionServer,
  listPluginsForUserServer,
  setConnectorHubStoreForTests,
  testPluginConnectionServer,
  togglePluginEnabledServer,
} from '@/lib/plugins/connector-hub.server';

describe('Connector Hub — Registry, Permissions, Limits & Human Approval (Seção 14)', () => {
  const userId = 'user-connector-test-1';

  beforeEach(() => {
    setConnectorHubStoreForTests({
      states: [],
      logs: [],
      updatedAt: new Date().toISOString(),
    });
  });

  afterEach(() => {
    setConnectorHubStoreForTests(null);
  });

  it('registers all 10 priority plugins with valid categories, authTypes, and permissions', async () => {
    const { plugins } = await listPluginsForUserServer(userId);
    expect(plugins).toHaveLength(10);

    const ids = plugins.map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'nano-banana-gemini',
        'google-drive',
        'figma',
        'github',
        'clauthor-storage',
        'cloudinary-s3',
        'meta-instagram',
        'whatsapp',
        'google-fonts',
        'icons-assets-banks',
      ]),
    );

    for (const plugin of plugins) {
      expect(PLUGIN_CATEGORIES).toContain(plugin.category);
      expect(['oauth', 'api_key', 'none']).toContain(plugin.authType);
      expect(plugin.permissions.length).toBeGreaterThan(0);
      expect(plugin.actions.length).toBeGreaterThan(0);
    }

    // Open catalog plugin (Google Fonts) is immediately configured without secrets
    const googleFonts = plugins.find((p) => p.id === 'google-fonts');
    expect(googleFonts?.status).toBe('configured');
  });

  it('tests connections honestly, masks stored credentials, and purges credentials on disconnect', async () => {
    // Without FIGMA_ACCESS_TOKEN set in test env, Figma must report unconfigured honestly
    const unconfiguredTest = await testPluginConnectionServer(userId, 'figma');
    expect(unconfiguredTest.ok).toBe(false);
    expect(unconfiguredTest.message.toLowerCase()).toContain('não configurado');

    // Open catalog passes health test
    const fontsTest = await testPluginConnectionServer(userId, 'google-fonts');
    expect(fontsTest.ok).toBe(true);

    // Connect Figma with a secret credential — must NEVER expose raw secret in logs or state
    const rawSecret = 'figd_super_secret_token_987654321';
    const configured = await configurePluginServer(userId, {
      pluginId: 'figma',
      credential: rawSecret,
      dailyLimit: 50,
    });
    expect(configured.status).toBe('configured');
    expect(configured.hasStoredCredentials).toBe(true);
    expect(configured.dailyLimit).toBe(50);

    const okTest = await testPluginConnectionServer(userId, 'figma');
    expect(okTest.ok).toBe(true);

    // Verify raw secret never appears in logs
    const { logs } = await listPluginsForUserServer(userId);
    expect(JSON.stringify(logs)).not.toContain(rawSecret);

    // Disconnect & purge must remove stored credentials
    const purged = await disconnectAndPurgePluginServer(userId, 'figma');
    expect(purged.hasStoredCredentials).toBe(false);
    expect(purged.status).toBe('available');
  });

  it('enforces permissions, disable toggle, and daily usage limits', async () => {
    // Configure Meta/Instagram with only draft permission and dailyLimit = 1
    await configurePluginServer(userId, {
      pluginId: 'meta-instagram',
      credential: 'meta_live_token_123456',
      grantedPermissions: ['social.draft.create'],
      dailyLimit: 1,
    });

    // Missing permission for publish action -> denied
    const missingPerm = await executePluginActionServer(userId, {
      pluginId: 'meta-instagram',
      actionId: 'publish_social_post',
      humanApproved: true,
    });
    expect(missingPerm.ok).toBe(false);
    expect(missingPerm.status).toBe('denied');
    expect(missingPerm.message).toContain('social.post.publish');

    // Allowed action succeeds and increments daily usage (1/1)
    const draftOk = await executePluginActionServer(userId, {
      pluginId: 'meta-instagram',
      actionId: 'create_social_draft',
    });
    expect(draftOk.ok).toBe(true);
    expect(draftOk.status).toBe('ok');

    // Second call hits daily limit (1/1) -> denied
    const rateLimited = await executePluginActionServer(userId, {
      pluginId: 'meta-instagram',
      actionId: 'create_social_draft',
    });
    expect(rateLimited.ok).toBe(false);
    expect(rateLimited.status).toBe('denied');
    expect(rateLimited.message.toLowerCase()).toContain('limite diário');

    // Disabling plugin blocks execution cleanly
    const disabled = await togglePluginEnabledServer(userId, 'meta-instagram', false);
    expect(disabled.status).toBe('disabled');

    const blockedDisabled = await executePluginActionServer(userId, {
      pluginId: 'meta-instagram',
      actionId: 'create_social_draft',
    });
    expect(blockedDisabled.ok).toBe(false);
    expect(blockedDisabled.status).toBe('denied');
    expect(blockedDisabled.message.toLowerCase()).toContain('desativado');

    // Revoking all permissions must persist an empty permissions array (never fallback to defaults)
    const revokedAll = await configurePluginServer(userId, {
      pluginId: 'google-fonts',
      grantedPermissions: [],
    });
    expect(revokedAll.permissions).toEqual([]);
    const guardRevoked = evaluatePluginActionGuard({
      plugin: revokedAll,
      actionId: 'resolve_font_stylesheet',
    });
    expect(guardRevoked.allowed).toBe(false);
    if (!guardRevoked.allowed) {
      expect(guardRevoked.code).toBe('missing_permission');
    }
  });

  it('requires explicit human approval for sensitive actions (Instagram publish & WhatsApp send)', async () => {
    await configurePluginServer(userId, {
      pluginId: 'meta-instagram',
      credential: 'meta_token_publish_ok_123',
    });
    await configurePluginServer(userId, {
      pluginId: 'whatsapp',
      credential: 'evo_api_key_secret_123',
    });

    // Without humanApproved -> pending_approval
    const igPending = await executePluginActionServer(userId, {
      pluginId: 'meta-instagram',
      actionId: 'publish_social_post',
      summary: 'Post #1 da matriz editorial',
    });
    expect(igPending.ok).toBe(false);
    expect(igPending.status).toBe('pending_approval');
    expect(igPending.log.requiresHumanApproval).toBe(true);
    expect(igPending.log.approvedBy).toBeNull();

    const waPending = await executePluginActionServer(userId, {
      pluginId: 'whatsapp',
      actionId: 'send_material_to_client',
      humanApproved: false,
    });
    expect(waPending.ok).toBe(false);
    expect(waPending.status).toBe('pending_approval');

    // With explicit humanApproved: true -> executes and logs approvedBy
    const igApproved = await executePluginActionServer(userId, {
      pluginId: 'meta-instagram',
      actionId: 'publish_social_post',
      humanApproved: true,
      summary: 'Post #1 aprovado pelo usuário',
    });
    expect(igApproved.ok).toBe(true);
    expect(igApproved.status).toBe('ok');
    expect(igApproved.log.requiresHumanApproval).toBe(true);
    expect(igApproved.log.approvedBy).toBe(userId);

    const waApproved = await executePluginActionServer(userId, {
      pluginId: 'whatsapp',
      actionId: 'send_material_to_client',
      humanApproved: true,
    });
    expect(waApproved.ok).toBe(true);
    expect(waApproved.log.approvedBy).toBe(userId);

    // Confirm catalog enforces requiresHumanApproval on every sensitive action
    for (const def of PRIORITY_PLUGINS_CATALOG) {
      for (const action of def.actions) {
        if (action.sensitive) {
          expect(action.requiresHumanApproval).toBe(true);
        }
      }
    }
  });
});
