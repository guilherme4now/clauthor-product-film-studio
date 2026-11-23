import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnyClient } from '@/lib/backend/clients.server';
import { sendWhatsAppWelcomeOnce } from '@/lib/backend/handlers/shared/whatsapp-welcome.server';

const mocks = vi.hoisted(() => ({ sendText: vi.fn() }));

vi.mock('@/lib/backend/handlers/shared/evolution.server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/backend/handlers/shared/evolution.server')>()),
  sendText: mocks.sendText,
}));

type StoredRow = {
  id: string;
  status: string;
  attempts: number;
  created_at: string;
  body?: string;
};

function fakeAdmin(state: { row: StoredRow | null }): AnyClient {
  return {
    from(table: string) {
      let operation: 'read' | 'insert' | 'update' = 'read';
      let values: Record<string, unknown> = {};
      const builder = {
        select() { return builder; },
        eq() { return builder; },
        insert(payload: Record<string, unknown>) { operation = 'insert'; values = payload; return builder; },
        update(payload: Record<string, unknown>) { operation = 'update'; values = payload; return builder; },
        async maybeSingle() {
          if (table === 'company_profiles') return { data: { plan: 'essential' }, error: null };
          if (table === 'whatsapp_messages') return { data: state.row, error: null };
          return { data: null, error: null };
        },
        async single() {
          if (table === 'whatsapp_messages' && operation === 'insert') {
            state.row = {
              id: 'welcome-row',
              status: String(values['status']),
              attempts: Number(values['attempts']),
              created_at: new Date().toISOString(),
              body: String(values['body']),
            };
          }
          return { data: state.row, error: null };
        },
        then(resolve: (value: unknown) => unknown) {
          if (table === 'user_squad_subscriptions') {
            return Promise.resolve(resolve({ data: [{ squad_name: 'Time de Influencer IA', status: 'trialing' }], error: null }));
          }
          if (table === 'whatsapp_messages' && operation === 'update' && state.row) {
            state.row = { ...state.row, ...values } as StoredRow;
          }
          return Promise.resolve(resolve({ data: null, error: null }));
        },
      };
      return builder;
    },
  } as unknown as AnyClient;
}

const connection = { user_id: 'user-1', instance_name: 'instance-1', phone_number: '5511987654321' };
const cfg = { apiUrl: 'https://evolution.invalid', apiKey: 'not-used-by-the-mock' };

describe('automatic WhatsApp greeting delivery', () => {
  beforeEach(() => {
    mocks.sendText.mockReset();
    mocks.sendText.mockResolvedValue({ ok: true, status: 200, data: { key: { id: 'provider-message-1' } } });
  });

  it('sends the service greeting once and skips subsequent connection checks', async () => {
    const state: { row: StoredRow | null } = { row: null };
    const admin = fakeAdmin(state);

    const first = await sendWhatsAppWelcomeOnce(admin, cfg, connection);
    const second = await sendWhatsAppWelcomeOnce(admin, cfg, connection);

    expect(first.status).toBe('sent');
    expect(second.status).toBe('already_sent');
    expect(mocks.sendText).toHaveBeenCalledTimes(1);
    expect(mocks.sendText.mock.calls[0]?.[3]).toContain('Olá, tudo bem? Sou o agente da Clautor');
    expect(mocks.sendText.mock.calls[0]?.[3]).toContain('Time de Influencer IA');
    expect(state.row?.status).toBe('sent');
  });

  it('does not call Evolution before the connected phone is known', async () => {
    const result = await sendWhatsAppWelcomeOnce(fakeAdmin({ row: null }), cfg, { ...connection, phone_number: null });
    expect(result.status).toBe('skipped');
    expect(mocks.sendText).not.toHaveBeenCalled();
  });
});
