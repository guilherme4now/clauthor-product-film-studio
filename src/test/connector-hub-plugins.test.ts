import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIORITY_PLUGINS_CATALOG, evaluatePluginActionGuard, type ClauthorPlugin } from '@/lib/plugins/connector-hub';
import { configurePluginServer, disconnectAndPurgePluginServer, executePluginActionServer, listPluginsForUserServer, setConnectorHubStoreForTests, testPluginConnectionServer, togglePluginEnabledServer } from '@/lib/plugins/connector-hub.server';
const user = 'connector-test';
describe('legacy connector registry does not simulate provider success', () => {
  beforeEach(() => setConnectorHubStoreForTests({ states: [], logs: [], updatedAt: new Date().toISOString() }));
  afterEach(() => { setConnectorHubStoreForTests(null); vi.unstubAllGlobals(); });
  it('keeps all ten priority definitions but none claims an external connection', async () => {
    const result = await listPluginsForUserServer(user);
    expect(result.plugins).toHaveLength(10);
    expect(result.plugins.every(plugin => plugin.status === 'available')).toBe(true);
  });
  it('rejects raw credentials, does not mark fake success, and never logs a secret', async () => {
    const secret = 'fake-secret-1234';
    await expect(configurePluginServer(user, { pluginId: 'figma', credential: secret })).rejects.toThrow('Não envie tokens');
    const config = await configurePluginServer(user, { pluginId: 'figma', dailyLimit: 50 });
    expect(config.hasStoredCredentials).toBe(false);
    expect(config.status).toBe('available');
    const result = await testPluginConnectionServer(user, 'figma');
    expect(result.ok).toBe(false);
    expect(JSON.stringify(await listPluginsForUserServer(user))).not.toContain(secret);
    expect((await disconnectAndPurgePluginServer(user, 'figma')).hasStoredCredentials).toBe(false);
  });
  it('denies legacy actions even with a forged approval, and never bills usage', async () => {
    await configurePluginServer(user, { pluginId: 'meta-instagram', dailyLimit: 1 });
    const request = vi.fn(); vi.stubGlobal('fetch', request);
    const result = await executePluginActionServer(user, { pluginId: 'meta-instagram', actionId: 'publish_social_post', humanApproved: true });
    expect(result.ok).toBe(false); expect(result.log.approvedBy).toBeNull(); expect(result.status).toBe('denied');
    expect(request).not.toHaveBeenCalled();
    expect((await listPluginsForUserServer(user)).plugins.find(p => p.id === 'meta-instagram')?.usageToday).toBe(0);
    expect((await togglePluginEnabledServer(user, 'meta-instagram', false)).status).toBe('disabled');
    expect((await executePluginActionServer(user, { pluginId: 'meta-instagram', actionId: 'publish_social_post' })).message).toContain('desativado');
  });
  it('preserves action guards for future verified adapters', () => {
    const entry = PRIORITY_PLUGINS_CATALOG.find(p => p.id === 'meta-instagram')!;
    const plugin: ClauthorPlugin = { ...entry, status: 'configured', usageToday: 0, hasStoredCredentials: true, lastTestedAt: null, lastTestMessage: null };
    expect(evaluatePluginActionGuard({ plugin, actionId: 'publish_social_post' })).toMatchObject({ allowed: false, code: 'human_approval_required' });
    expect(evaluatePluginActionGuard({ plugin, actionId: 'publish_social_post', grantedPermissions: [], humanApproved: true })).toMatchObject({ allowed: false, code: 'missing_permission' });
    expect(evaluatePluginActionGuard({ plugin: { ...plugin, usageToday: plugin.dailyLimit }, actionId: 'publish_social_post', humanApproved: true })).toMatchObject({ allowed: false, code: 'rate_limit_exceeded' });
    expect(evaluatePluginActionGuard({ plugin, actionId: 'publish_social_post', humanApproved: true }).allowed).toBe(true);
  });
});
