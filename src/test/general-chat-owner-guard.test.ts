import { describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ acquire: vi.fn(), release: vi.fn(), settle: vi.fn(), memory: vi.fn(), assistant: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (handler: unknown) => handler };
  return builder;
}}));
vi.mock('@/integrations/supabase/auth-middleware', () => ({requireSupabaseAuth: 'auth'}));
vi.mock('@/lib/ai/usage-guard.server', () => ({acquireAiQuota: mocks.acquire, releaseAiQuota: mocks.release, settleAiQuota: mocks.settle}));
vi.mock('@/lib/chat/general-assistant.server', () => ({runGeneralChatAssistantServer: mocks.assistant}));
vi.mock('@/lib/chat/business-context.server', () => ({resolveBusinessChatMemory: mocks.memory}));
import { runGeneralChatAssistant } from '@/lib/chat/general-assistant.functions';
const run = runGeneralChatAssistant as unknown as (request: {data:{message:string;expectedOwnerId:string};context:{userId:string}}) => Promise<{ok:boolean;error?:string}>;
describe('general chat delayed account switch', () => {
  it('rejects stale requests before consuming credits or reading business memory', async () => {
    expect(await run({data:{message:'Private business request',expectedOwnerId:'alice'},context:{userId:'bob'}})).toMatchObject({ok:false,error:'A conta mudou. Abra a conversa novamente.'});
    expect(mocks.acquire).not.toHaveBeenCalled();
    expect(mocks.memory).not.toHaveBeenCalled();
    expect(mocks.assistant).not.toHaveBeenCalled();
  });
});
