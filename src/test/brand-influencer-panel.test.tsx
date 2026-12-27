import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';

const mocks = vi.hoisted(() => ({
  eq: vi.fn(), is: vi.fn(), select: vi.fn(), order: vi.fn(), limit: vi.fn(),
  maybeSingle: vi.fn(), single: vi.fn(), insert: vi.fn(), update: vi.fn(), from: vi.fn(),
  wizard: vi.fn(),
}));
vi.mock('@/lib/supabase', () => ({supabase:{from:mocks.from}}));
vi.mock('@/components/landing/influencer-wizard', () => ({
  InfluencerWizard: (props: {brandContext: {projectId:string;brandName:string;audience:string};onClose:()=>void}) => {
    mocks.wizard(props);
    return <div>Wizard do projeto {props.brandContext.projectId}</div>;
  },
}));
import { emptyDraft, loadLatestDraft, saveDraft } from '@/lib/influencer-draft';
import { BrandInfluencerPanel } from '@/components/brand-launch/brand-influencer-panel';

const context = {projectId:'project-a',brandName:'Marca A',audience:'Pessoas adultas',tone:'Próximo e elegante',visualDirection:'Editorial contemporânea',palette:['#121212','#ffffff']};

beforeEach(() => {
  vi.clearAllMocks();
  const query = {eq:mocks.eq,is:mocks.is,select:mocks.select,order:mocks.order,limit:mocks.limit,maybeSingle:mocks.maybeSingle,single:mocks.single,insert:mocks.insert,update:mocks.update};
  for (const method of [mocks.from,mocks.eq,mocks.is,mocks.select,mocks.order,mocks.limit,mocks.insert,mocks.update]) method.mockReturnValue(query);
  mocks.maybeSingle.mockResolvedValue({data:null,error:null});
  mocks.single.mockResolvedValue({data:{id:'draft-a'},error:null});
});

describe('Influencer IA inside Brand', () => {
  it('uses DNA for editable positioning without inventing a product, price or authorization', () => {
    const draft = emptyDraft(context);
    expect(draft.brandProjectId).toBe('project-a');
    expect(draft.product.targetAudience).toBe(context.audience);
    expect(draft.influencer.speechStyle).toBe(context.tone);
    expect(draft.influencer.extraDetails).toContain('#121212');
    expect(draft.product.name).toBe('');
    expect(draft.product.price).toBe('');
    expect(draft.product.confirmed).toBe(false);
    expect(draft.influencer.aiNoticeAccepted).toBe(false);
    expect(draft.influencer.realPersonAuthorized).toBe(false);
    expect(emptyDraft().brandProjectId).toBeUndefined();
  });
  it('loads only the draft associated with the active Brand, and isolates standalone drafts', async () => {
    const draft = emptyDraft(context);
    mocks.maybeSingle.mockResolvedValueOnce({data:{id:'draft-a',current_step:2,product:{...draft.product,brandProjectId:'project-a'},influencer:draft.influencer,product_image_path:null,reference_image_path:null},error:null});
    const saved = await loadLatestDraft('project-a');
    expect(mocks.eq).toHaveBeenCalledWith('product->>brandProjectId','project-a');
    expect(saved?.brandProjectId).toBe('project-a');
    expect(saved?.currentStep).toBe(2);
    expect(saved?.product).not.toHaveProperty('brandProjectId');
    await loadLatestDraft();
    expect(mocks.is).toHaveBeenCalledWith('product->>brandProjectId',null);
    await loadLatestDraft('project-b');
    expect(mocks.eq).toHaveBeenCalledWith('product->>brandProjectId','project-b');
    expect(await saveDraft(draft)).toMatchObject({id:'draft-a',brandProjectId:'project-a'});
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({product:expect.objectContaining({brandProjectId:'project-a'})}));
    mocks.maybeSingle.mockResolvedValueOnce({data:null,error:null});
    await expect(saveDraft({...draft,id:'another-draft'})).rejects.toThrow(/salvar/);
    expect(mocks.eq).toHaveBeenCalledWith('product->>brandProjectId','project-a');
  });
  it('embeds the real wizard entry with the active brand context, with no generation call on opening', async () => {
    const dna = normalizeBrandDNA({brandName:'Marca A',segment:'Imobiliária',audience:context.audience,toneOfVoice:context.tone}, {name:'Marca A',brief:'Identidade',segment:'Imobiliária'})!;
    render(<BrandInfluencerPanel dna={dna} projectId="project-a" onClose={()=>{}}/>);
    expect(await screen.findByText('Wizard do projeto project-a')).toBeTruthy();
    expect(mocks.wizard).toHaveBeenCalledWith(expect.objectContaining({embedded:true,variant:'workspace',brandContext:expect.objectContaining({projectId:'project-a',brandName:'Marca A',audience:context.audience})}));
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
