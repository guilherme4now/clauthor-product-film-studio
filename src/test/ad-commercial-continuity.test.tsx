import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AdProject, AdVideoJob, AdBriefing } from '@/lib/ad-studio/types';
const mocks = vi.hoisted(() => ({workspace:vi.fn(),save:vi.fn(),approve:vi.fn(),poll:vi.fn(),generate:vi.fn(),unused:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(fn:unknown)=>fn}));
vi.mock('@/lib/ad-studio/ad-studio.functions',()=>({getAdStudioWorkspace:mocks.workspace,saveAdBriefingDraft:mocks.save,approveAndStartAdVideo:mocks.approve,pollAdVideoStatus:mocks.poll,generateAdBriefing:mocks.generate,createCustomAdPreset:mocks.unused}));
vi.mock('@/lib/influencer-draft',()=>({toJpegOrPng:vi.fn()}));
vi.mock('@/components/shared/video-quality-review',()=>({VideoQualityReview:()=>null}));
import { AdVideoStudio } from '@/components/space/ad-video-studio';
const project=(id:string,brandProjectId:string,status:AdVideoJob['status']='idle',updatedAt='2026-12-29'):AdProject=>({
  id,brandProjectId,updatedAt,createdAt:updatedAt,userId:'user',status:'aguardando_aprovacao',userPrompt:'',autoDecide:true,presetIds:[],referenceNotes:[],knowledgeGaps:[],knowledgeConflicts:[],knowledgeRecommendations:[],version:1,versions:[],productImagePath:`user/${id}.png`,sourcesUsed:[],videoJob:{status},briefing:{adName:id,productName:id,concept:'Conceito',formatId:'reels',durationSeconds:8,visualStyle:'Editorial',hook:'Gancho',cta:'CTA',voiceover:'Voz',videoPrompts:['Câmera'],storyboard:[],quality:{score:95,status:'aprovado',checks:[]}} as unknown as AdBriefing
});
const a=project('Comercial A','brand-a'); const b=project('Comercial B','brand-a','idle','2026-12-28'); const other=project('Marca errada','brand-b','idle','2026-12-30');
const context={projectId:'brand-a',productPreviewUrl:'https://example.test/current.png',onManageMedia:vi.fn()};
beforeEach(()=>{vi.resetAllMocks();mocks.workspace.mockResolvedValue({presets:[],projects:[other,b,a],products:[],brands:[],signedMediaUrls:{[a.productImagePath!]: 'https://example.test/old-a.png'}});});
afterEach(cleanup);
describe('Commercial continuation',()=>{
  it('applies the selected visual direction to the real briefing, without starting rendering',async()=>{
    mocks.generate.mockResolvedValue({ok:true,project:a});
    render(<AdVideoStudio brandContext={context}/>);
    const impact=await screen.findByRole('radio',{name:/Impactante/});
    fireEvent.click(impact);
    expect(impact).toHaveAttribute('aria-checked','true');
    fireEvent.click(screen.getByText('Personalizar direção'));
    fireEvent.change(screen.getByLabelText('Direção opcional do comercial'),{target:{value:'Luz dourada'}});
    fireEvent.click(screen.getByRole('button',{name:'Criar roteiro publicitário'}));
    await waitFor(()=>expect(mocks.generate).toHaveBeenCalledTimes(1));
    expect(mocks.generate.mock.calls[0][0].data.prompt).toContain('Direção impactante');
    expect(mocks.generate.mock.calls[0][0].data.prompt).toContain('Luz dourada');
    expect(mocks.approve).not.toHaveBeenCalled();
  });
  it('shows review and narration before generation and a vertical player after completion',async()=>{
    render(<AdVideoStudio brandContext={context}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Retomar'}));
    expect(screen.getByRole('list',{name:'Etapas de criação'}).querySelector('[aria-current="step"]')).toHaveTextContent('Roteiro');
    expect(screen.getByRole('region',{name:'Locução prevista'})).toHaveTextContent('Voz');
    expect(mocks.approve).not.toHaveBeenCalled();
    cleanup();
    const completed={...a,videoJob:{status:'completed' as const,videoSignedUrl:'https://example.test/video.mp4'}};
    mocks.workspace.mockResolvedValue({presets:[],projects:[completed],products:[],brands:[],signedMediaUrls:{}});
    const {container}=render(<AdVideoStudio brandContext={context}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Ver vídeo'}));
    expect(screen.getByRole('list',{name:'Etapas de criação'})).toHaveTextContent('Vídeo pronto');
    expect(container.querySelector('.commercial-result video')).toHaveAttribute('preload','metadata');
    expect(screen.getByRole('link',{name:'Baixar MP4'})).toBeVisible();
    expect(mocks.approve).not.toHaveBeenCalled();
  });
  it('does not expose the discarded three-second audio or raw gateway error on a failed commercial',async()=>{
    const failed={...a,videoJob:{status:'failed' as const,voiceoverAudioDataUrl:'data:audio/wav;base64,QA',errorMessage:'Unable to submit request because This model does not support system instructions. https://docs.example.test'}};
    mocks.workspace.mockResolvedValue({presets:[],projects:[failed],products:[],brands:[],signedMediaUrls:{}});
    const {container}=render(<AdVideoStudio brandContext={context}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Retomar'}));
    expect(screen.getByRole('alert')).toHaveTextContent('Nenhum vídeo foi gerado');
    expect(screen.queryByText(/system instructions/)).not.toBeInTheDocument();
    expect(container.querySelector('audio')).toBeNull();
    expect(screen.getByRole('button',{name:/Tentar gerar novamente/})).toBeInTheDocument();
    expect(mocks.approve).not.toHaveBeenCalled();
  });
  it('offers the latest saved commercial of the selected brand, without invoking generation',async()=>{
    render(<AdVideoStudio brandContext={context}/>);
    const section=await screen.findByRole('region',{name:'Retomar último vídeo publicitário'});
    expect(within(section).getByText('Comercial A')).toBeInTheDocument();
    expect(screen.queryByText('Marca errada')).not.toBeInTheDocument();
    fireEvent.click(within(section).getByRole('button',{name:'Retomar'}));
    expect(screen.getByRole('heading',{name:'Comercial A'})).toBeInTheDocument();
    expect(screen.getByRole('img',{name:'Comercial A'})).toHaveAttribute('src','https://example.test/old-a.png');
    expect(mocks.generate).not.toHaveBeenCalled();expect(mocks.approve).not.toHaveBeenCalled();
  });
  it('does not generate against an old script after saving edits fails',async()=>{
    mocks.save.mockResolvedValue({ok:false,project:null});
    render(<AdVideoStudio brandContext={context}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Retomar'}));
    fireEvent.click(screen.getByRole('button',{name:'Editar'}));
    fireEvent.change(screen.getByLabelText('Título'),{target:{value:'Roteiro modificado'}});
    fireEvent.click(screen.getByRole('button',{name:/Aprovar e gerar vídeo/}));
    expect(await screen.findByRole('alert')).toHaveTextContent('O vídeo não foi iniciado');
    expect(mocks.approve).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Título')).toHaveValue('Roteiro modificado');
    fireEvent.click(screen.getByRole('button',{name:'Cancelar'}));
    expect(screen.getByRole('heading',{name:'Comercial A'})).toBeInTheDocument();
  });
  it('recovers a completed video without starting a new generation when its signed link is missing',async()=>{
    const completed=project('Comercial A','brand-a','completed');
    mocks.workspace.mockResolvedValue({presets:[],projects:[completed],products:[],brands:[],signedMediaUrls:{}});
    mocks.poll.mockResolvedValue({ok:true,project:{...completed,videoJob:{status:'completed',videoSignedUrl:'https://example.test/video.mp4'}}});
    render(<AdVideoStudio brandContext={context}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Ver vídeo'}));
    expect(screen.queryByRole('button',{name:/Aprovar e gerar vídeo/})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Recuperar vídeo salvo'}));
    await screen.findByRole('link',{name:'Baixar MP4'});
    expect(mocks.poll).toHaveBeenCalledWith({data:{projectId:completed.id}});
    expect(mocks.approve).not.toHaveBeenCalled();
  });
  it('preserves the selected commercial if a prior polling request completes late',async()=>{
    const rendering=project('Comercial A','brand-a','processing');
    mocks.workspace.mockResolvedValue({presets:[],projects:[rendering,b],products:[],brands:[],signedMediaUrls:{}});
    let resolvePoll:(value:unknown)=>void=()=>{};
    mocks.poll.mockImplementation(()=>new Promise(resolve=>{resolvePoll=resolve;}));
    render(<AdVideoStudio brandContext={context}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Retomar'}));
    fireEvent.click(screen.getByRole('button',{name:'Verificar agora'}));
    fireEvent.click(screen.getByRole('button',{name:/Recentes/}));
    fireEvent.click(screen.getByRole('button',{name:/Comercial B/}));
    await act(async()=>resolvePoll({ok:true,project:{...rendering,videoJob:{status:'completed',videoSignedUrl:'https://example.test/a.mp4'}}}));
    expect(screen.getByRole('heading',{name:'Comercial B'})).toBeInTheDocument();
    expect(screen.queryByRole('link',{name:'Baixar MP4'})).not.toBeInTheDocument();
  });
});
