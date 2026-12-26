import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { IMPORTED_SITE_TEMPLATES, importedSiteUrl } from '@/lib/templates/imported-site-templates';
import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';

afterEach(cleanup);
describe('locally hosted original site templates', () => {
  it('ships all thirteen original websites, pages, offline assets and license notice', () => {
    expect(IMPORTED_SITE_TEMPLATES).toHaveLength(13);
    expect(readFileSync('public/site-models/LICENSE.txt','utf8')).toContain('MIT License');
    expect(existsSync('public/site-models/_vendor/bootstrap.min.css')).toBe(true);
    for (const template of IMPORTED_SITE_TEMPLATES) {
      const directory = 'public/site-models/' + template.id;
      const pages = readdirSync(directory).filter((p) => p.endsWith('.html'));
      expect(pages).toHaveLength(template.pages);
      for (const page of pages) {
        const html = readFileSync(directory + '/' + page,'utf8');
        expect(html).toContain("form-action 'none'");
        expect(html).toContain("connect-src 'none'");
        expect(html).toContain('assets/js/preview.bundle.js');
        expect(html).toContain('Demonstração');
        expect(html).not.toContain('type="importmap"');
      }
      expect(existsSync(directory+'/assets/js/preview.bundle.js')).toBe(true);
      expect(importedSiteUrl(template.id)).toBe('/site-models/'+template.id+'/index.html');
    }
  });

  it('shows local real miniatures, filters, opens a sandboxed full original site and supports mobile', () => {
    render(<ImportedSiteGallery/>);
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(13);
    fireEvent.change(screen.getByLabelText('Filtrar segmento'), {target:{value:'tavola'}});
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', {name:'Abrir site Tavola'}));
    const iframe = screen.getByTitle('Site original Tavola');
    expect(iframe.getAttribute('src')).toBe('/site-models/tavola/index.html');
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts');
    expect(screen.getByRole('link',{name:'Código HTML'}).getAttribute('href')).toMatch(/ColorlibHQ\/bootstrap-templates\/tree\/[^/]+\/tavola$/);
    fireEvent.click(screen.getByRole('button',{name:'Celular'}));
    expect(iframe.style.width).toBe('390px');
    fireEvent.click(screen.getByRole('button',{name:'Desktop'}));
    expect(iframe.style.width).toBe('100%');
    fireEvent.click(screen.getByRole('button',{name:'Fechar prévia'}));
    expect(screen.queryByTitle('Site original Tavola')).toBeNull();
  });
});
