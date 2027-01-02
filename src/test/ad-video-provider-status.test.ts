import {beforeEach,describe,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({get:vi.fn(),direct:vi.fn(),download:vi.fn()}));
vi.mock('@lovable.dev/ai-gateway',async()=>({...await vi.importActual<typeof import('@lovable.dev/ai-gateway')>('@lovable.dev/ai-gateway'),getVideo:mocks.get}));
vi.mock('@/lib/ai/ai-failover.server',()=>({downloadDirectGoogleVeoVideo:mocks.download,generateChatWithFailover:vi.fn(),pollDirectGoogleVeoJob:mocks.direct,shouldPreferGoogleAIStudio:vi.fn(),startDirectGoogleVeoJob:vi.fn()}));
import {videoGenerationProvider} from '@/lib/ai/providers.server';
beforeEach(()=>{vi.resetAllMocks();});
describe('Commercial provider status',()=>{
  it('does not classify a Lovable transport failure as a failed video',async()=>{
    mocks.get.mockRejectedValue(new Error('timeout'));
    expect(await videoGenerationProvider.pollVideo('job')).toEqual({status:'processing',jobId:'job'});
  });
  it('does not classify a temporary Google download failure as a failed video',async()=>{
    mocks.direct.mockResolvedValue({status:'completed',downloadUri:'https://example.test/video'});
    mocks.download.mockRejectedValue(new Error('temporary download failure'));
    expect(await videoGenerationProvider.pollVideo('gveo:job')).toEqual({status:'processing',jobId:'gveo:job'});
  });
  it('keeps a confirmed provider failure distinct from a transport error',async()=>{
    mocks.get.mockResolvedValue({status:'failed',error:{message:'Provider failed'}});
    expect(await videoGenerationProvider.pollVideo('job')).toEqual({status:'failed',jobId:'job',error:'Provider failed'});
  });
});
