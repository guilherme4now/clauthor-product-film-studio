import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { NATIVE_SITE_PRESETS, NATIVE_SITE_PHOTO_GRID, nativeSitePresetPhotoUrl } from '@/lib/brand-launch/website-presets';
import { buildNativeSitePreviewHtml, createNativeDemoSite } from '@/lib/templates/native-site-preview';
import { exportWebsiteHtml } from '@/lib/brand-launch/website';
import { updateWebsiteForRun } from '@/lib/brand-launch/pipeline.server';
import type { BrandRepository } from '@/lib/brand-launch/repository';
import { NativeSiteTemplateGallery } from '@/components/templates/native-site-template-gallery';

afterEach(cleanup);
describe('native professional website templates', () => {
  it('renders fourteen genuine distinct editable layouts from the production website exporter', () => {
    expect(NATIVE_SITE_PRESETS).toHaveLength(14);
    expect(existsSync('public'+NATIVE_SITE_PHOTO_GRID)).toBe(true);
    for(const preset of NATIVE_SITE_PRESETS){
      const html=buildNativeSitePreviewHtml(preset.id);
      expect(html).toContain(`data-native-template="${preset.id}"`);
      expect(html).toContain(preset.headline);
      expect(existsSync('public'+nativeSitePresetPhotoUrl(preset))).toBe(true);
      expect(html).toContain(nativeSitePresetPhotoUrl(preset));
      expect(html).toContain('class="preset-photo"');
      expect(html).toContain('data-clauthor-block="products"');
      expect(html).toContain('href="#oferta"');
      expect(html).toContain('Formulário de demonstração — nenhuma mensagem foi enviada.');
      expect(html).not.toContain('class="cl-agent-wrap"');
    }
  });
  it('exports the new single-image templates without atlas cropping and accepts a self-contained photo',()=>{
    const added=NATIVE_SITE_PRESETS.filter(preset=>preset.photoUrl);
    expect(added).toHaveLength(6);
    const inline='data:image/jpeg;base64,VEVTVA==';
    for(const preset of added){
      const html=buildNativeSitePreviewHtml(preset.id, 'Minha Marca', inline);
      expect(html).toContain(inline);
      expect(html).not.toContain(nativeSitePresetPhotoUrl(preset));
      expect(html).not.toContain('width:400%;height:200%');
      expect(html).toContain('cl-native-enter');
      expect(html).toContain('prefers-reduced-motion:no-preference');
      const site=createNativeDemoSite(preset.id);
      site.heroImageUrl='https://example.com/real-customer.jpg';
      site.accentColor='#3583F2';
      const applied=exportWebsiteHtml(site,null,[]);
      expect(applied).toContain('https://example.com/real-customer.jpg');
      expect(applied).not.toContain(nativeSitePresetPhotoUrl(preset));
      expect(applied).toContain('--accent: #3583F2');
    }
  });
  it('filters the expanded gallery by segment and restores all models',()=>{
    render(<NativeSiteTemplateGallery/>);
    fireEvent.change(screen.getByLabelText('Filtrar modelos editáveis'),{target:{value:'advocacia'}});
    expect(screen.getAllByTestId(/^native-site-/)).toHaveLength(1);
    expect(screen.getByTestId('native-site-veritas')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filtrar modelos editáveis'),{target:{value:''}});
    expect(screen.getAllByTestId(/^native-site-/)).toHaveLength(14);
  });
  it('downloads a new model as a standalone HTML file with its specific photo',async()=>{
    const fetchPhoto=vi.fn(async()=>({ok:true,blob:async()=>new Blob(['demo photo'],{type:'image/jpeg'})}));
    vi.stubGlobal('fetch',fetchPhoto);
    const createObjectURL=vi.fn(()=> 'blob:local-native-site');
    const revokeObjectURL=vi.fn();
    vi.stubGlobal('URL',{createObjectURL,revokeObjectURL});
    const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
    const read=(blob:Blob)=>new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result));
      reader.onerror=()=>reject(reader.error);
      reader.readAsText(blob);
    });
    try{
      render(<NativeSiteTemplateGallery/>);
      fireEvent.click(screen.getByRole('button',{name:'Ver site completo de Veritas'}));
      fireEvent.click(screen.getByRole('button',{name:'Baixar HTML'}));
      await waitFor(()=>expect(click).toHaveBeenCalledTimes(1));
      expect(fetchPhoto).toHaveBeenCalledWith('/brand-references/site-templates/advocacia.jpg');
      const args=createObjectURL.mock.calls as unknown as [Blob][];
      const downloaded=await read(args[0][0]);
      expect(downloaded).toContain('data:image/jpeg;base64,');
      expect(downloaded).toContain('data-native-template="veritas"');
      expect(downloaded).not.toContain('/brand-references/site-templates/advocacia.jpg');
      await waitFor(()=>expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-native-site'),{timeout:1600});
    }finally{
      click.mockRestore();
      vi.unstubAllGlobals();
    }
  });
  it('uses the same layout for the actual editor and keeps a customer-provided hero image',()=>{
    const site=createNativeDemoSite('brasa','Minha marca');
    site.heroImageUrl='https://example.com/customer.jpg';
    const html=exportWebsiteHtml(site,null,[],{interactiveEdit:true,selectedBlockId:'hero'});
    expect(html).toContain('data-native-template="brasa"');
    expect(html).toContain('https://example.com/customer.jpg');
    expect(html).not.toContain('class="preset-photo"');
    expect(html).toContain('cl-selected');
    expect(html).toContain('class="cl-agent-wrap"');
    expect(buildNativeSitePreviewHtml('brasa','<script>bad</script>')).not.toContain('<script>bad</script>');
  });
  it('persists the chosen native layout without replacing current website content or publication state', async () => {
    let saved = {...createNativeDemoSite('brasa','Minha marca'), published:true, version:4};
    const initial = saved.blocks;
    const repo = {
      getRun: vi.fn(async (user:string)=>user==='owner'?{projectId:'project'}:null),
      getWebsite: vi.fn(async ()=>saved),
      saveWebsite: vi.fn(async (_u:string,_p:string,site:typeof saved)=>{saved=site;return site;}),
    } as unknown as BrandRepository;
    const updated = await updateWebsiteForRun(repo,'owner','run',{layoutPreset:'aureva'});
    expect(updated.layoutPreset).toBe('aureva');
    expect(updated.theme).toBe('clinic_clean');
    expect(updated.blocks).toEqual(initial);
    expect(updated.published).toBe(true);
    expect(exportWebsiteHtml(updated,null)).not.toContain('class="preset-photo"'); // different segment
    await expect(updateWebsiteForRun(repo,'other','run',{layoutPreset:'nexori'})).rejects.toThrow();
    const cleared=await updateWebsiteForRun(repo,'owner','run',{theme:'editorial',layoutPreset:null});
    expect(cleared.layoutPreset).toBeUndefined();
  });
  it('opens a full site, changes to a mobile viewport and applies the selected concrete layout',async()=>{
    const onApply=vi.fn(async()=>{});
    render(<NativeSiteTemplateGallery brandName="Minha Marca" onApply={onApply}/>);
    expect(screen.getAllByTestId(/^native-site-/)).toHaveLength(14);
    fireEvent.click(screen.getByRole('button',{name:'Ver site completo de Aureva'}));
    const iframe=await screen.findByTitle('Site completo Aureva');
    expect(iframe.getAttribute('srcdoc')).toContain('data-native-template="aureva"');
    fireEvent.click(screen.getByRole('button',{name:'Celular'}));
    expect(iframe.style.width).toBe('390px');
    fireEvent.click(screen.getByRole('button',{name:'Usar este site'}));
    await waitFor(()=>expect(onApply).toHaveBeenCalledWith(expect.objectContaining({id:'aureva',theme:'clinic_clean'})));
    await waitFor(()=>expect(screen.queryByTitle('Site completo Aureva')).toBeNull());
  });
});
