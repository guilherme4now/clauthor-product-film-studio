import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {ImportedSitePublishPanel} from '@/components/templates/imported-site-publish-panel';
import {IMPORTED_SITE_TEMPLATES} from '@/lib/templates/imported-site-templates';
import {initialSiteDraft} from '@/lib/templates/imported-site-editor';

const mocked=vi.hoisted(()=>({
  addonActive:true,session:vi.fn(),access:vi.fn(),publish:vi.fn(),load:vi.fn(),prepare:vi.fn(),verify:vi.fn(),unpublish:vi.fn(),start:vi.fn(),check:vi.fn(),
}));
vi.mock('@/lib/supabase',()=>({supabase:{auth:{getSession:mocked.session,onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>undefined}}})}}}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(fn:unknown)=>fn}));
vi.mock('@/lib/templates/imported-site-publication.functions',()=>({
  getImportedPublishAccessFn:mocked.access,publishImportedSiteFn:mocked.publish,loadImportedSiteFn:mocked.load,prepareImportedDomainFn:mocked.prepare,verifyImportedDomainFn:mocked.verify,unpublishImportedSiteFn:mocked.unpublish,
}));
vi.mock('@/lib/billing/mp-store.functions',()=>({startMercadoPagoPurchase:mocked.start,checkMercadoPagoPurchase:mocked.check}));
vi.mock('@/lib/billing/use-live-addons',()=>({useLiveAddons:()=>({
  getAddon:()=>({active:mocked.addonActive,priceBrl:10,billingCycle:'monthly',allowedMethods:['pix','card']}),
  paymentConfig:{pixEnabled:true,cardEnabled:true},
})}));
const template=IMPORTED_SITE_TEMPLATES.find(t=>t.id==='tavola')!;
const props={template,draft:{...initialSiteDraft(),name:'Restaurante A'},onDraftChange:vi.fn(),onSaveDraft:vi.fn(()=>true)};
beforeEach(()=>{vi.clearAllMocks();mocked.addonActive=true;mocked.session.mockResolvedValue({data:{session:{user:{id:'cliente'}}}});mocked.access.mockResolvedValue({access:'purchase_required',sites:[]});});
afterEach(()=>{cleanup();sessionStorage.clear();});
describe('jornada de publicação do usuário',()=>{
  it('explains separate domain registration and prevents charging during payment review',async()=>{
    mocked.access.mockResolvedValue({access:'review',sites:[]});
    render(<ImportedSitePublishPanel {...props}/>);
    expect(screen.getByRole('link',{name:'Consultar ou registrar .com.br'}).getAttribute('href')).toBe('https://registro.br/');
    await screen.findByText(/Seu pagamento precisa de conferência/);
    expect(screen.queryByRole('button',{name:'Pagar com Pix'})).toBeNull();
    expect(screen.queryByRole('button',{name:'Pagar com cartão'})).toBeNull();
    expect(mocked.start).not.toHaveBeenCalled();
  });
  it('allows external HTML ZIP export even for a guest without starting a payment',async()=>{
    mocked.session.mockResolvedValue({data:{session:null}});
    const onExport=vi.fn();
    render(<ImportedSitePublishPanel {...props} onExport={onExport}/>);
    fireEvent.click(screen.getByRole('button',{name:'Baixar ZIP do site'}));
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(mocked.start).not.toHaveBeenCalled();
    expect(mocked.publish).not.toHaveBeenCalled();
  });
  it('continues the selected model after login without charging a guest',async()=>{
    mocked.session.mockResolvedValue({data:{session:null}});
    render(<ImportedSitePublishPanel {...props}/>);
    expect((await screen.findByRole('link',{name:'Entrar para publicar'})).getAttribute('href')).toBe('/login?modelo=tavola');
    expect(mocked.start).not.toHaveBeenCalled();
  });
  it('keeps the basic offer visible but never creates a payment during homologation',async()=>{
    mocked.addonActive=false;
    render(<ImportedSitePublishPanel {...props}/>);
    await screen.findByText(/Hospedagem de R\$ 10 em homologação/);
    expect(screen.queryByRole('button',{name:'Pagar com Pix'})).toBeNull();
    expect(screen.queryByRole('button',{name:'Pagar com cartão'})).toBeNull();
    expect(mocked.start).not.toHaveBeenCalled();
  });
  it('preserves the actual Admin add-on and prevents a pending Pix from opening a second payment',async()=>{
    mocked.start.mockResolvedValue({ok:true,mode:'pix',paymentId:'123',pixCopyPaste:'PIX-EXEMPLO',amountBrl:10});
    mocked.check.mockResolvedValue({status:'pending'});
    render(<ImportedSitePublishPanel {...props}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Pagar com Pix'}));
    await screen.findByRole('button',{name:'Verificar pagamento Pix'});
    expect(mocked.start).toHaveBeenCalledWith({data:expect.objectContaining({item:{kind:'ecosystem_addon',packId:'site-hosting-10'},method:'pix'})});
    expect(screen.queryByRole('button',{name:'Pagar com Pix'})).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Verificar pagamento Pix'}));
    await screen.findByText(/Ainda não recebemos a confirmação/);
    expect(mocked.start).toHaveBeenCalledTimes(1);
    expect(mocked.publish).not.toHaveBeenCalled();
  });
  it('lets an already entitled account publish directly and shows the real link, not an unverified DNS URL',async()=>{
    mocked.access.mockResolvedValue({access:'active',sites:[]});
    mocked.publish.mockResolvedValue({runId:'r1',brandName:'Restaurante A',subdomain:'restaurante-a',published:true});
    render(<ImportedSitePublishPanel {...props}/>);
    const button=await screen.findByRole('button',{name:'Publicar agora'});
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(button);
    await waitFor(()=>expect(screen.getByRole('link',{name:'Abrir meu site'}).getAttribute('href')).toBe('/site/restaurante-a'));
    expect(mocked.start).not.toHaveBeenCalled();
    expect(screen.getByRole('button',{name:'Preparar DNS'})).toBeDisabled();
  });
});
