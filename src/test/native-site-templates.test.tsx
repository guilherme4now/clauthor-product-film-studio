import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { NATIVE_SITE_PRESETS, NATIVE_SITE_PHOTO_GRID } from '@/lib/brand-launch/website-presets';
import { buildNativeSitePreviewHtml, createNativeDemoSite } from '@/lib/templates/native-site-preview';
import { exportWebsiteHtml } from '@/lib/brand-launch/website';
import { updateWebsiteForRun } from '@/lib/brand-launch/pipeline.server';
import type { BrandRepository } from '@/lib/brand-launch/repository';
import { NativeSiteTemplateGallery } from '@/components/templates/native-site-template-gallery';

afterEach(cleanup);
describe('native professional website templates', () => {
  it('renders eight genuine distinct editable layouts from the production website exporter', () => {
    expect(NATIVE_SITE_PRESETS).toHaveLength(8);
    expect(existsSync('public'+NATIVE_SITE_PHOTO_GRID)).toBe(true);
    for(const preset of NATIVE_SITE_PRESETS){
      const html=buildNativeSitePreviewHtml(preset.id);
      expect(html).toContain(`data-native-template="${preset.id}"`);
      expect(html).toContain(preset.headline);
      expect(html).toContain(NATIVE_SITE_PHOTO_GRID);
      expect(html).toContain('class="preset-photo"');
      expect(html).toContain('data-clauthor-block="products"');
      expect(html).toContain('href="#oferta"');
      expect(html).toContain('Formulário de demonstração — nenhuma mensagem foi enviada.');
      expect(html).not.toContain('class="cl-agent-wrap"');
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
    expect(screen.getAllByTestId(/^native-site-/)).toHaveLength(8);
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
