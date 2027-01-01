import { useState } from 'react';
import { Camera } from 'lucide-react';
import type { TeamTemplate } from '@/lib/product-squads-data';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  url: vi.fn(), upload: vi.fn(), remove: vi.fn(), loadCampaign: vi.fn(), requestPlan: vi.fn(),
  validate:vi.fn(), loadVideos: vi.fn(), getCredits: vi.fn(), getPricing: vi.fn(),
  loadDraft: vi.fn(), saveDraft: vi.fn(), brandMedia:vi.fn(), identity:vi.fn(),
}));
vi.mock('@/lib/supabase', () => ({supabase:{auth:{getSession:async () => ({data:{session:{user:{id:'user-a'}}}})}}}));
vi.mock('@tanstack/react-start', () => ({useServerFn:(fn:unknown) => fn===mocks.brandMedia || fn===mocks.identity ? fn : vi.fn()}));
vi.mock('@/lib/branding/brand-project-media.functions', () => ({loadBrandProjectMediaFn:mocks.brandMedia}));
vi.mock('@/lib/branding/brand-influencer-identity.functions', () => ({loadBrandInfluencerIdentityFn:mocks.identity,saveBrandInfluencerIdentityFn:vi.fn()}));
vi.mock('@/components/landing/time-auth-modal', () => ({TimeAuthModal:() => null}));
vi.mock('@/components/landing/influencer-profile-step', () => ({InfluencerProfileStep:() => null}));
vi.mock('@/components/landing/influencer-video-progress', () => ({VideoProgressPanel:() => null}));
vi.mock('@/components/shared/agent-workspace-layout', () => ({AgentWorkspaceLayout:() => null}));
vi.mock('@/lib/influencer-draft', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/influencer-draft')>(),
  getInfluencerImageUrl: mocks.url, uploadInfluencerImage: mocks.upload, removeInfluencerImage: mocks.remove,
  loadLatestDraft: mocks.loadDraft, saveDraft: mocks.saveDraft, listBrandInfluencerDrafts:async()=>[],
}));
vi.mock('@/lib/influencer-campaign', () => ({
  CREDIT_COSTS: {8: 3}, STYLE_SUGGESTIONS: [], VIDEO_DURATIONS: [8],
  VIDEO_FORMATS: [{value: 'vertical', label: 'Vertical', hint: 'Reels'}],
  loadLatestCampaign: mocks.loadCampaign, requestCampaignPlan: mocks.requestPlan,
  validateInfluencerVideoReference:mocks.validate, loadVideoGenerations: mocks.loadVideos, getUserCredits: mocks.getCredits, getCreditPricing: mocks.getPricing,
}));
vi.mock('@/components/landing/influencer-video-step', () => ({InfluencerVideoStep: () => <div>Vídeo</div>}));
vi.mock('@/components/landing/influencer-plan-result', () => ({InfluencerPlanResult: () => <div>Roteiro pronto</div>}));
import { InfluencerImageField } from '@/components/landing/influencer-image-field';
import { emptyDraft, type InfluencerDraft } from '@/lib/influencer-draft';
import { InfluencerWizard } from '@/components/landing/influencer-wizard';
import { InfluencerPlanStep } from '@/components/landing/influencer-plan-step';
import type { ImagePreviewStatus } from '@/components/landing/influencer-image-field';

const status = vi.fn<(state: ImagePreviewStatus) => void>();
function Photo({ initial = null }: {initial?: string | null}) {
  const [path, setPath] = useState(initial);
  return <InfluencerImageField kind="product" label="Foto real do produto" hint="JPG, PNG ou WebP" path={path} onChange={setPath} onStatusChange={status} required />;
}
const brief = {description:'Apresente o perfume com luz natural.', format:'vertical' as const, durationSeconds:8, style:'Natural'};
const team: TeamTemplate = {id:'test',name:'Influencer IA',icon:Camera,description:'',accent:'#f44',agents:[],briefingExample:'',howItWorks:'',examples:[],executionSteps:[]};
const planProps = {draftId:'draft-a', productName:'Perfume', accent:'#f44', onBack:vi.fn(), onFinish:vi.fn(), hasProductImage:true};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.url.mockResolvedValue('https://example.test/photo.jpg');
  mocks.upload.mockResolvedValue('new-path');
  mocks.remove.mockResolvedValue(undefined);
  mocks.getCredits.mockResolvedValue(25);
  mocks.validate.mockResolvedValue({ready:true});
  mocks.loadVideos.mockResolvedValue([]);
  mocks.getPricing.mockResolvedValue({8:9});
  mocks.loadCampaign.mockResolvedValue(null);
  mocks.loadDraft.mockResolvedValue(null);
  mocks.brandMedia.mockResolvedValue({});
  mocks.identity.mockResolvedValue(null);
  mocks.saveDraft.mockImplementation(async (draft: InfluencerDraft) => ({...draft,id:'draft-a'}));
  mocks.requestPlan.mockResolvedValue({campaign:{id:'c', plan:{},brief}, demoMode:false});
  HTMLElement.prototype.scrollIntoView = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:local-preview');
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);
function existingProductDraft() {
  const draft = emptyDraft();
  return {...draft,id:'draft-a',productImagePath:'photo',product:{...draft.product,name:'Perfume'}};
}


describe('Influencer studio: safe photo preview and explicit generation', () => {
  it('automatically links a brand photo for a fresh UGC without generating or confirming the product', async () => {
    const context={projectId:'brand-a',brandName:'Aurora',audience:'Clientes',tone:'Natural',visualDirection:'Editorial',palette:['#fff']};
    const path='user-a/brand-media/brand-a/product/11111111-1111-4111-8111-111111111111.png';
    mocks.brandMedia.mockResolvedValue({product:{storagePath:path}});
    render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded brandContext={context}/>);
    await screen.findByText('Foto da marca vinculada');
    await waitFor(()=>expect(mocks.url).toHaveBeenCalledWith(path));
    expect(await screen.findByRole('img',{name:'Foto real do produto'})).toHaveAttribute('src','https://example.test/photo.jpg');
    expect(screen.getByRole('checkbox',{name:/Confirmo que estas informações/})).not.toBeChecked();
    expect(mocks.requestPlan).not.toHaveBeenCalled();
    expect(mocks.saveDraft).not.toHaveBeenCalled();
  });

  it('offers the existing-brand route only on a blank standalone draft, without starting generation', async () => {
    const select=vi.fn();
    const { unmount }=render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded onUseSavedBrand={select} />);
    const button=await screen.findByRole('button',{name:'Usar marca existente'});
    fireEvent.click(button);
    expect(select).toHaveBeenCalledTimes(1);
    expect(mocks.requestPlan).not.toHaveBeenCalled();
    unmount();
    mocks.loadDraft.mockResolvedValue(existingProductDraft());
    render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded onUseSavedBrand={select} />);
    await screen.findByDisplayValue('Perfume');
    expect(screen.queryByRole('button',{name:'Usar marca existente'})).not.toBeInTheDocument();
  });
  it('does not display ready for an unavailable saved photo, and offers retry', async () => {
    mocks.url.mockResolvedValueOnce(null);
    render(<Photo initial="saved-path" />);
    expect(await screen.findByText('Não foi possível abrir a foto')).toBeInTheDocument();
    await waitFor(()=>expect(status).toHaveBeenLastCalledWith('unavailable'));
    fireEvent.click(screen.getByRole('button', {name:'Tentar novamente'}));
    const img = await screen.findByRole('img', {name:'Foto real do produto'});
    expect(status).toHaveBeenLastCalledWith('loading');
    fireEvent.load(img);
    expect(status).toHaveBeenLastCalledWith('ready');
  });

  it('uses the replacement local preview immediately and does not falsely approve broken images', async () => {
    render(<Photo initial="saved-path" />);
    fireEvent.load(await screen.findByRole('img'));
    const file = new File(['image'], 'replacement.png', {type:'image/png'});
    fireEvent.change(screen.getByLabelText('Foto real do produto'), {target:{files:[file]}});
    await waitFor(() => expect(screen.getByRole('img')).toHaveAttribute('src', 'blob:local-preview'));
    fireEvent.load(screen.getByRole('img'));
    await waitFor(() => expect(status).toHaveBeenLastCalledWith('ready'));
    fireEvent.error(screen.getByRole('img'));
    const remote = await screen.findByRole('img');
    expect(remote).toHaveAttribute('src','https://example.test/photo.jpg');
    fireEvent.error(remote);
    expect(await screen.findByText('Não foi possível abrir a foto')).toBeInTheDocument();
    expect(status).toHaveBeenLastCalledWith('unavailable');
  });

  it('ignores a late response for a different stored image', async () => {
    let resolveOld!: (value:string) => void;
    mocks.url.mockImplementationOnce(() => new Promise<string>(resolve => { resolveOld = resolve; }));
    const common = {kind:'product' as const,label:'Foto do produto',hint:'JPG',onChange:vi.fn()};
    const {rerender} = render(<InfluencerImageField {...common} path="old" />);
    mocks.url.mockResolvedValueOnce('https://example.test/new.jpg');
    rerender(<InfluencerImageField {...common} path="new" />);
    await waitFor(() => expect(screen.getByRole('img')).toHaveAttribute('src','https://example.test/new.jpg'));
    await act(async () => resolveOld('https://example.test/old.jpg'));
    expect(screen.getByRole('img')).toHaveAttribute('src','https://example.test/new.jpg');
  });

  it('does not generate a script on opening the prefilled quick draft; shows configured video cost', async () => {
    render(<InfluencerPlanStep {...planProps} prefillBrief={brief} />);
    expect(await screen.findByDisplayValue(brief.description)).toBeInTheDocument();
    expect(await screen.findByText('9 créditos · saldo: 25')).toBeInTheDocument();
    expect(mocks.getPricing).toHaveBeenCalledWith(true);
    expect(mocks.requestPlan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Gerar roteiro com IA'}));
    expect(await screen.findByText('Roteiro pronto')).toBeInTheDocument();
    expect(mocks.requestPlan).toHaveBeenCalledTimes(1);
    expect(mocks.requestPlan).toHaveBeenCalledWith('draft-a', brief);
  });

  it('recovers the same saved product script from a server reference failure without generating a new script', async () => {
    mocks.loadCampaign.mockResolvedValue({id:'campaign-a',status:'completed',plan:{},brief});
    mocks.validate.mockResolvedValueOnce({ready:false,problem:{code:'PRODUCT_IMAGE',message:'Não foi possível acessar a foto do produto salva.'},message:'Foto indisponível'});
    const replace = vi.fn().mockResolvedValue(true);
    render(<InfluencerPlanStep {...planProps} onReplaceReference={replace}/>);
    expect(await screen.findByRole('region',{name:'Corrigir foto'})).toBeInTheDocument();
    const input = screen.getByLabelText('Nova foto do mesmo produto');
    fireEvent.change(input,{target:{files:[new File(['image'],'new.jpg',{type:'image/jpeg'})]}});
    const img = await screen.findByRole('img',{name:'Nova foto do mesmo produto'});
    fireEvent.load(img);
    await waitFor(()=>expect(replace).toHaveBeenCalledWith('product','new-path'));
    await waitFor(()=>expect(screen.queryByRole('region',{name:'Corrigir foto'})).not.toBeInTheDocument());
    expect(mocks.validate).toHaveBeenCalledTimes(2);
    expect(mocks.requestPlan).not.toHaveBeenCalled();
  });

  it('keeps a retry message and upload option when an old photo is still unavailable', async () => {
    mocks.loadCampaign.mockResolvedValue({id:'campaign-a',status:'completed',plan:{},brief});
    const unavailable={ready:false,problem:{code:'PRODUCT_IMAGE',reason:'unavailable',message:'Foto indisponível'},message:'Foto indisponível'};
    mocks.validate.mockResolvedValueOnce(unavailable).mockResolvedValueOnce({ready:false,message:'Falha temporária'});
    render(<InfluencerPlanStep {...planProps} onReplaceReference={vi.fn()}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Recuperar foto salva'}));
    expect(await screen.findByText(/A foto antiga continua indisponível/)).toBeVisible();
    expect(screen.getByLabelText('Nova foto do mesmo produto')).toBeEnabled();
    expect(mocks.requestPlan).not.toHaveBeenCalled();
  });

  it('keeps the newly uploaded photo visible and retries verification without uploading or recreating the script', async () => {
    mocks.loadCampaign.mockResolvedValue({id:'campaign-a',status:'completed',plan:{},brief});
    const unavailable={ready:false,problem:{code:'PRODUCT_IMAGE',reason:'unavailable',message:'Foto indisponível'},message:'Foto indisponível'};
    mocks.validate.mockResolvedValueOnce(unavailable).mockResolvedValueOnce(unavailable);
    const replace=vi.fn().mockResolvedValue(true);
    render(<InfluencerPlanStep {...planProps} onReplaceReference={replace}/>);
    fireEvent.change(await screen.findByLabelText('Nova foto do mesmo produto'),{target:{files:[new File(['image'],'new.jpg',{type:'image/jpeg'})]}});
    fireEvent.load(await screen.findByRole('img',{name:'Nova foto do mesmo produto'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('A foto ainda não foi confirmada');
    expect(screen.getByRole('img',{name:'Nova foto do mesmo produto'})).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Verificar novamente'}));
    await waitFor(()=>expect(screen.queryByRole('region',{name:'Corrigir foto'})).not.toBeInTheDocument());
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.validate).toHaveBeenCalledTimes(3);
    expect(mocks.requestPlan).not.toHaveBeenCalled();
  });

  it('automatically verifies a repaired brand photo against the existing campaign snapshot', async () => {
    mocks.loadCampaign.mockResolvedValue({id:'campaign-a',status:'completed',plan:{},brief});
    mocks.validate.mockResolvedValueOnce({ready:false,problem:{code:'PRODUCT_IMAGE',reason:'unavailable',message:'Foto indisponível'},message:'Foto indisponível'});
    const replace=vi.fn().mockResolvedValue(true);
    render(<InfluencerPlanStep {...planProps} onReplaceReference={replace} productRepairOnly/>);
    const input=await screen.findByLabelText('Nova foto do mesmo produto');
    fireEvent.change(input,{target:{files:[new File(['image'],'new.jpg',{type:'image/jpeg'})]}});
    fireEvent.load(await screen.findByRole('img',{name:'Nova foto do mesmo produto'}));
    await waitFor(()=>expect(mocks.validate).toHaveBeenCalledWith('campaign-a',8,true));
    expect(mocks.requestPlan).not.toHaveBeenCalled();
  });

  it('restores the saved brief without a generation request and does not advertise an unverified price', async () => {
    mocks.getPricing.mockRejectedValueOnce(new Error('Preço não configurado'));
    render(<InfluencerPlanStep {...planProps} savedBrief={brief} />);
    expect(await screen.findByDisplayValue(brief.description)).toBeInTheDocument();
    expect(await screen.findByText('Indisponível — verifique antes de gerar.')).toBeInTheDocument();
    expect(mocks.requestPlan).not.toHaveBeenCalled();
  });

  it('keeps the product step separate, safely validates it, and preserves data on back', async () => {
    render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded />);
    fireEvent.click(await screen.findByRole('button',{name:'Continuar'}));
    expect(screen.getByRole('alert')).toHaveTextContent('Envie uma foto real do produto');
    expect(screen.queryByRole('radio',{name:/Luna/})).not.toBeInTheDocument();
    expect(mocks.saveDraft).not.toHaveBeenCalled();
    cleanup();
    mocks.loadDraft.mockResolvedValue(existingProductDraft());
    render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded />);
    fireEvent.load(await screen.findByRole('img'));
    fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
    expect(screen.getByRole('radio',{name:/Luna/})).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Produto'}));
    expect(screen.getByDisplayValue('Perfume')).toBeVisible();
    expect(mocks.saveDraft).not.toHaveBeenCalled();
  });

  it('validates an edited adult age and requires the real-face photo before continuing', async () => {
    mocks.loadDraft.mockResolvedValue(existingProductDraft());
    render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded />);
    fireEvent.load(await screen.findByRole('img'));
    fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
    fireEvent.click(screen.getByRole('button',{name:'Editar avatar'}));
    fireEvent.change(screen.getByLabelText('Idade'),{target:{value:'16'}});
    fireEvent.click(screen.getByRole('checkbox',{name:/Confirmo as informações/}));
    fireEvent.click(screen.getByRole('button',{name:'Revisar roteiro e custo'}));
    expect(screen.getByText('A influencer precisa ter entre 18 e 99 anos.')).toBeInTheDocument();
    expect(mocks.saveDraft).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Idade'),{target:{value:'26'}});
    fireEvent.click(screen.getByRole('button',{name:'Usar meu rosto'}));
    fireEvent.click(screen.getByRole('button',{name:'Revisar roteiro e custo'}));
    expect(screen.getByText('Envie uma foto nítida do rosto e aguarde a prévia.')).toBeInTheDocument();
    expect(mocks.saveDraft).not.toHaveBeenCalled();
  });

  it('lets keyboard users choose the video style and keeps the three-step guide when reviewing the script', async () => {
    mocks.loadDraft.mockResolvedValue(existingProductDraft());
    render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded />);
    fireEvent.load(await screen.findByRole('img'));
    fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
    const natural=screen.getByRole('radio',{name:/Redes sociais/});
    fireEvent.keyDown(natural,{key:'ArrowRight'});
    expect(screen.getByRole('radio',{name:/Comercial premium/})).toHaveAttribute('aria-checked','true');
    fireEvent.click(screen.getByRole('checkbox',{name:/Confirmo as informações/}));
    fireEvent.click(screen.getByRole('button',{name:'Revisar roteiro e custo'}));
    await screen.findByLabelText('Direção do vídeo');
    expect(screen.getByRole('list',{name:'Etapas da criação UGC'}).querySelector('[aria-current="step"]')).toHaveTextContent('Roteiro e vídeo');
    expect(mocks.requestPlan).not.toHaveBeenCalled();
  });

  it('keeps the quick video direction in the persisted draft and does not start the plan until asked', async () => {
    mocks.loadDraft.mockResolvedValue(existingProductDraft());
    render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded />);
    fireEvent.load(await screen.findByRole('img'));
    fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
    fireEvent.click(screen.getByRole('radio',{name:/Comercial premium/}));
    fireEvent.click(screen.getByText('Direção personalizada'));
    fireEvent.change(screen.getByLabelText(/Como deve ser o vídeo/),{target:{value:'Mostre o perfume à luz do sol.'}});
    fireEvent.click(screen.getByRole('checkbox',{name:/Confirmo as informações/}));
    fireEvent.click(screen.getByRole('button',{name:'Revisar roteiro e custo'}));
    expect(await screen.findByDisplayValue('Apresente Perfume. Mostre o perfume à luz do sol.')).toBeInTheDocument();
    expect(mocks.saveDraft).toHaveBeenCalledWith(expect.objectContaining({currentStep:3,product:expect.objectContaining({expressBrief:expect.objectContaining({description:'Apresente Perfume. Mostre o perfume à luz do sol.'})})}),'user-a');
    expect(mocks.requestPlan).not.toHaveBeenCalled();
  });

  it('autosaves changed review choices to the same draft and restores them without generation', async () => {
    const existing={...existingProductDraft(),currentStep:3,product:{...existingProductDraft().product,expressBrief:brief}};
    mocks.loadDraft.mockResolvedValue(existing);
    const {unmount}=render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded/>);
    fireEvent.change(await screen.findByLabelText('Direção do vídeo'),{target:{value:'Apresente o produto com uma luz azul suave.'}});
    fireEvent.change(screen.getByLabelText(/Estilo da campanha/),{target:{value:'Editorial cinematográfico'}});
    await waitFor(()=>expect(mocks.saveDraft).toHaveBeenCalledWith(expect.objectContaining({
      id:'draft-a',product:expect.objectContaining({reviewBrief:expect.objectContaining({description:'Apresente o produto com uma luz azul suave.',style:'Editorial cinematográfico'})})
    }),'user-a'),{timeout:2000});
    const saved=mocks.saveDraft.mock.calls.at(-1)![0];
    unmount();
    mocks.loadDraft.mockResolvedValue(saved);
    render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded/>);
    expect(await screen.findByDisplayValue('Apresente o produto com uma luz azul suave.')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Editorial cinematográfico')).toBeInTheDocument();
    expect(mocks.requestPlan).not.toHaveBeenCalled();
  });

  it('automatically remembers the presenter and direction before the user advances', async () => {
    mocks.loadDraft.mockResolvedValue(existingProductDraft());
    const {unmount}=render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded/>);
    fireEvent.load(await screen.findByRole('img'));
    fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
    fireEvent.click(screen.getByRole('radio',{name:/Sofia/}));
    fireEvent.click(screen.getByRole('radio',{name:/Comercial premium/}));
    fireEvent.click(screen.getByText('Direção personalizada'));
    fireEvent.change(screen.getByLabelText(/Como deve ser o vídeo/),{target:{value:'Direção salva antes da revisão.'}});
    await waitFor(()=>expect(mocks.saveDraft).toHaveBeenCalledWith(expect.objectContaining({
      id:'draft-a',currentStep:1,product:expect.objectContaining({ugcSetup:expect.objectContaining({expressStep:2,avatarId:'sofia-luxury',videoDirection:'Direção salva antes da revisão.'})})
    }),'user-a'),{timeout:2000});
    const saved=mocks.saveDraft.mock.calls.at(-1)![0];
    unmount();
    mocks.loadDraft.mockResolvedValue(saved);
    render(<InfluencerWizard team={team} onClose={vi.fn()} variant="workspace" embedded/>);
    expect(await screen.findByRole('radio',{name:/Sofia/,checked:true})).toBeInTheDocument();
    expect(screen.getByRole('radio',{name:/Comercial premium/,checked:true})).toBeInTheDocument();
    expect(screen.getByDisplayValue('Direção salva antes da revisão.')).toBeInTheDocument();
    expect(mocks.requestPlan).not.toHaveBeenCalled();
  });

});
