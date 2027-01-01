import { brandReuseHref } from '@/lib/brand-launch/entry-intent';
import { readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { chatCreationSurface, ChatRecentBrands, BrandLookupDialog, ChatCreationDock, ChatCreationSecondary, ChatCreationShowcase, WorkspaceCreditsMenu } from '@/components/space/chat-creation-controls';
afterEach(cleanup);

describe('Chat creation shortcuts', () => {
  it('offers two existing projects without creating anything, and opens the complete list explicitly', () => {
    const brands = ['Lume','Brasa','Verde'].map((name,i)=>({name,projectId:String(i),runId:'run-'+i}));
    const onResume=vi.fn(),onBrowse=vi.fn();
    const {rerender}=render(<ChatRecentBrands brands={brands} onResume={onResume} onBrowse={onBrowse}/>);
    expect(screen.queryByText('Verde')).not.toBeInTheDocument();
    expect(onResume).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Retomar projeto Lume'}));
    expect(onResume).toHaveBeenCalledExactlyOnceWith(brands[0]);
    fireEvent.click(screen.getByRole('button',{name:'Ver todos'}));
    expect(onBrowse).toHaveBeenCalledOnce();
    rerender(<ChatRecentBrands brands={[]} onResume={onResume} onBrowse={onBrowse}/>);
    expect(screen.queryByRole('region',{name:'Seus projetos salvos'})).not.toBeInTheDocument();
  });
  it('adds a sixth card and compact shortcut using the real commercial poster without replacing existing cards', () => {
    const onSelect = vi.fn();
    const props = {brand: true, influencer: true, commercial: true, albums: false, onSelect};
    const {rerender} = render(<ChatCreationShowcase {...props}/>);
    expect(screen.getAllByRole('button')).toHaveLength(6);
    const card = screen.getByRole('button', {name: 'Vídeo publicitário'});
    expect(card.querySelector('img')).toHaveAttribute('src', '/brand-references/comercial-clauthor.jpg');
    expect(screen.getByRole('button', {name: 'Crie seu vídeo UGC'})).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(card);
    expect(onSelect).toHaveBeenLastCalledWith('commercial');
    rerender(<ChatCreationDock {...props}/>);
    fireEvent.click(screen.getByRole('button', {name: 'Vídeo publicitário'}));
    expect(onSelect).toHaveBeenLastCalledWith('commercial');
    rerender(<ChatCreationShowcase {...props} commercial={false}/>);
    expect(screen.queryByRole('button', {name: 'Vídeo publicitário'})).not.toBeInTheDocument();
  });
  it('opens the video inside the existing creation window without generating a message or charging', () => {
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const open = page.slice(page.indexOf('const openCommercialInChat ='), page.indexOf('const selectCreationTool ='));
    expect(open).toContain("/space?view=ad-video&tool=commercial");
    expect(open).not.toContain('addConversationMessage');
    expect(page).toContain('creationWindowActive = commercialChat');
    expect(page).toContain('<BrandVideoExample kind="commercial"');
    expect(page).toContain('embedded quickCommercial');
  });
  it('shows five photo-led primary tools and routes only on explicit click', () => {
    const onSelect = vi.fn();
    render(<ChatCreationShowcase brand influencer albums={false} onSelect={onSelect} />);
    const group = within(screen.getByRole('region', { name: 'Principais ferramentas de criação' }));
    expect(group.getAllByRole('button').map(button => button.textContent)).toEqual([
      'Crie seu site', 'Crie seu vídeo UGC', 'Crie sua marca completa', 'Crie 15 postagens', 'Domínio e INPI',
    ]);
    expect(group.getAllByRole('button').every(button => button.querySelector('img')?.getAttribute('src')?.endsWith('.webp'))).toBe(true);
    const site = group.getByRole('button', { name: 'Crie seu site' }).querySelector('img');
    const posts = group.getByRole('button', { name: 'Crie 15 postagens' }).querySelector('img');
    expect(site).toHaveAttribute('src', '/images/chat-showcase/site-sora.webp');
    expect(site).toHaveAttribute('width', '760');
    expect(posts).toHaveAttribute('src', '/images/chat-showcase/posts-umami.webp');
    expect(posts).toHaveAttribute('width', '640');
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(group.getByRole('button', { name: 'Crie sua marca completa' }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('complete');
    fireEvent.click(group.getByRole('button', { name: 'Domínio e INPI' }));
    expect(onSelect).toHaveBeenLastCalledWith('lookup');
    fireEvent.click(group.getByRole('button', { name: 'Crie seu site' }));
    expect(onSelect).toHaveBeenLastCalledWith('website');
    fireEvent.click(group.getByRole('button', { name: 'Crie 15 postagens' }));
    expect(onSelect).toHaveBeenLastCalledWith('posts');
    fireEvent.click(group.getByRole('button', { name: 'Crie seu vídeo UGC' }));
    expect(onSelect).toHaveBeenLastCalledWith('influencer');
  });

  it('ships all five optimized static images and places the showcase and compact shortcuts above the composer', () => {
    const images = ['site-sora', 'influencer', 'brand', 'posts-umami', 'lookup'];
    const totalBytes = images.reduce((sum, name) => sum + statSync('public/images/chat-showcase/' + name + '.webp').size, 0);
    expect(totalBytes).toBeLessThan(215_000);
    const css = readFileSync('src/styles/chat-creation-v2.css', 'utf8');
    expect(css).toContain('.ms-v2-showcase-card:is([data-tool="website"],[data-tool="posts"]) .ms-v2-showcase-media img { object-fit: contain; }');
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    expect(page.indexOf('<ChatCreationShowcase {...creationActions}')).toBeGreaterThan(0);
    expect(page.indexOf('<ChatCreationShowcase {...creationActions}')).toBeLessThan(page.indexOf('data-tour="composer"'));
    expect(page.indexOf('<ChatCreationDock {...creationActions}')).toBeLessThan(page.indexOf("className={cn('ms-chat-hero-box'"));
    expect(page).not.toContain('className="ms-v2-feature"');
    expect(page).toContain("void executeLookupReport('both', target)");
  });

  it('keeps the illustrated welcome cards when opening, minimizing and closing any creation window without sending a message', () => {
    const onSelect = vi.fn();
    const actions = { brand: true, influencer: true, albums: false, onSelect };
    const getLauncher = (view: string, windowActive: boolean, count: number) => {
      const surface = chatCreationSurface(view, windowActive, count);
      return surface === 'welcome' ? <ChatCreationShowcase {...actions} disabled={windowActive} />
        : surface === 'compact' ? <ChatCreationDock {...actions} disabled={windowActive} /> : null;
    };
    const { rerender } = render(getLauncher('home', false, 0));
    const original = screen.getByRole('button', { name: 'Crie seu vídeo UGC' });
    fireEvent.click(original);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('influencer');
    for (const view of ['influencer', 'site-studio', 'brand-launch']) {
      rerender(getLauncher(view, true, 0));
      expect(screen.getByRole('button', { name: 'Crie seu vídeo UGC' })).toBe(original);
      expect(original).toBeDisabled();
      expect(screen.queryByRole('group', { name: 'Ferramentas de criação' })).not.toBeInTheDocument();
      rerender(getLauncher('home', false, 0));
      expect(screen.getByRole('button', { name: 'Crie seu vídeo UGC' })).toBe(original);
      expect(original).toBeEnabled();
    }
    rerender(getLauncher('home', false, 2));
    const compact = screen.getByRole('button', { name: 'UGC' });
    expect(compact.querySelector('img')?.getAttribute('src')).toBe('/images/chat-showcase/influencer.webp');
    rerender(getLauncher('influencer', true, 2));
    expect(screen.getByRole('button', { name: 'UGC' })).toBe(compact);
    rerender(getLauncher('home', false, 2));
    expect(compact).toBeEnabled();
    expect(chatCreationSurface('studio', false, 0)).toBe('none');
  });

  it('opens Influencer directly without manufacturing chat messages or changing the welcome layout', () => {
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const open = page.slice(page.indexOf('const openInfluencerInChat ='), page.indexOf('const executeLookupReport ='));
    expect(open).toContain("setView('influencer')");
    expect(open).not.toContain('addConversationMessage');
    expect(page).toContain('chatCreationSurface(view, creationWindowActive, conversationMessages.length)');
    expect(page).toContain("if (tool === 'influencer') { openInfluencerInChat(); return; }");
    expect(page).toContain("if (team.usesWizard) { openInfluencerInChat(); return; }");
    const window = page.slice(page.indexOf('{creationWindowActive && ('), page.indexOf("{view === 'site-studio' && (", page.indexOf('{creationWindowActive && (')));
    const influencer = window.slice(window.indexOf("{view === 'influencer' && influencerTeam && ("));
    expect(influencer).toContain('<BrandVideoExample kind="influencer" />');
    expect(influencer.indexOf('<BrandVideoExample')).toBeLessThan(influencer.indexOf('<InfluencerWizard'));
    expect(influencer).toContain('embedded');

    expect(page).toContain("{isWelcomeChat && (");
    expect(page).toContain("{creationSurface === 'compact' && <ChatCreationDock");
  });

  it('never shows an empty Vídeos tab and reuses the existing influencer studio', () => {
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    expect(page).toContain("isVisible('influencer') || isVisible('reels') || isVisible('ad-video')");
    const panel = page.slice(page.indexOf("{visibleArea === 'videos'"), page.indexOf("{visibleArea === 'criacao'"));
    expect(panel).toContain("isVisible('influencer')");
    expect(panel).toContain('onClick={openInfluencerInChat}');
    expect(page).toContain("areaTabs.some(tab => tab.id === templateArea) ? templateArea : 'all'");
    const reset = page.slice(page.indexOf('const resetChatHome ='), page.indexOf("window.addEventListener('clauthor:reset-chat-home'"));
    expect(reset).toContain('startNewUnifiedConversation(conversationMessages)');
  });

  it('restores the minimized workspace for new creative commands and discards only unprocessed commands on close/reset', () => {
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const siteRoute = page.slice(page.indexOf("if (view === 'site-studio' && homeAttachments.length === 0)"), page.indexOf("if (auth.state !== 'authenticated') {\n      setQuickAuthOpen(true);", page.indexOf("if (view === 'site-studio' && homeAttachments.length === 0)")));
    expect(siteRoute).toContain('setCreationWindowMinimized(false)');
    expect(page).toContain('if (brandActions.length > 0) setCreationWindowMinimized(false)');
    const close = page.slice(page.indexOf('const closeCreationWindow ='), page.indexOf('const windowReply ='));
    expect(close).toContain("setBrandLaunchPrompt(current => ({ id: current.id, text: '' }))");
    const reset = page.slice(page.indexOf('const resetChatHome ='), page.indexOf("window.addEventListener('clauthor:reset-chat-home'"));
    expect(reset).toContain('setPendingLookup(null)');
    expect(reset).toContain("setBrandLaunchPrompt(current => ({ id: current.id, text: '' }))");
  });

  it('keeps logo and mockups accessible without duplicating the primary cards', async () => {
    const onSelect = vi.fn();
    const { unmount } = render(<ChatCreationSecondary brand influencer albums={false} onSelect={onSelect} />);
    const secondary = within(screen.getByRole('group', { name: 'Outras ferramentas de criação' }));
    expect(secondary.getAllByRole('button').map(button => button.textContent)).toEqual(['Logo', 'Mockups']);
    fireEvent.click(secondary.getByRole('button', { name: 'Mockups' }));
    expect(onSelect).toHaveBeenLastCalledWith('mockups');
    unmount();
    render(<ChatCreationDock brand influencer albums={false} onSelect={onSelect} />);
    const dock = within(screen.getByRole('group', { name: 'Ferramentas de criação' }));
    expect(dock.getAllByRole('button').map(button => button.textContent)).toEqual(['Site', 'UGC', 'Marca completa', '15 postagens', 'Domínio e INPI', 'Mais']);
    expect(dock.getAllByRole('button').slice(0, 5).map(button => button.querySelector('img')?.getAttribute('src'))).toEqual(['site-sora', 'influencer', 'brand', 'posts-umami', 'lookup'].map(name => '/images/chat-showcase/' + name + '.webp'));
    fireEvent.click(dock.getByRole('button', { name: 'Mais ferramentas de criação' }));
    const menu = await screen.findByRole('dialog', { name: 'Mais ferramentas de criação' });
    fireEvent.click(within(menu).getByRole('button', { name: 'Logo' }));
    expect(onSelect).toHaveBeenLastCalledWith('logo');
  });

  it('does not show disabled modules or allow clicks on a disabled photo card', () => {
    const onSelect = vi.fn();
    const { rerender } = render(<ChatCreationShowcase brand={false} influencer albums={false} disabled onSelect={onSelect} />);
    expect(screen.getByRole('button', { name: 'Crie seu vídeo UGC' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Crie sua marca completa' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Crie seu vídeo UGC' }));
    expect(onSelect).not.toHaveBeenCalled();
    rerender(<ChatCreationShowcase brand influencer={false} albums={false} onSelect={onSelect} />);
    expect(screen.queryByRole('button', { name: 'Crie seu vídeo UGC' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(4);
  });

  it('requires a valid name and explicit confirmation before submitting a combined search', () => {
    const onLookup = vi.fn();
    const onOpenChange = vi.fn();
    const { rerender } = render(<BrandLookupDialog open onOpenChange={onOpenChange} onLookup={onLookup} />);
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: 'Nome da marca' });
    const submit = screen.getByRole('button', { name: 'Consultar domínio e INPI' });
    expect(submit).toBeDisabled();
    expect(onLookup).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: ' Casa Nativa ' } });
    expect(submit).toBeEnabled();
    expect(onLookup).not.toHaveBeenCalled();
    fireEvent.click(submit);
    expect(onLookup).toHaveBeenCalledExactlyOnceWith('Casa Nativa');
    rerender(<BrandLookupDialog open={false} onOpenChange={onOpenChange} onLookup={onLookup} />);
    rerender(<BrandLookupDialog open onOpenChange={onOpenChange} onLookup={onLookup} busy />);
    expect(screen.getByRole('textbox', { name: 'Nome da marca' })).toHaveValue(' Casa Nativa ');
    expect(screen.getByRole('button', { name: 'Consultando…' })).toBeDisabled();
  });

  it('respects module visibility and prevents navigation while routing', () => {
    const select = vi.fn();
    const { rerender } = render(<ChatCreationDock brand={false} influencer albums={false} disabled onSelect={select} />);
    expect(screen.queryByRole('button', { name: 'Logo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marca completa' })).not.toBeInTheDocument();
    const influencer = screen.getByRole('button', { name: 'UGC' });
    expect(influencer).toBeDisabled();
    fireEvent.click(influencer);
    expect(select).not.toHaveBeenCalled();
    rerender(<ChatCreationDock brand={false} influencer={false} albums={false} onSelect={select} />);
    expect(screen.queryByRole('group', { name: 'Ferramentas de criação' })).not.toBeInTheDocument();
  });

  it('consolidates all consumption in one control without navigating until explicitly requested', async () => {
    const openAccount = vi.fn();
    render(<WorkspaceCreditsMenu photos={1112} videos={1016} tokensUsed={16300000} tokensLimit={72000000} tokenPercent={23} isTest onOpenAccount={openAccount} />);
    const trigger = screen.getByRole('button', { name: 'Créditos e consumo' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    const content = await screen.findByRole('dialog', { name: 'Créditos e consumo' });
    expect(content).toHaveTextContent('1.112');
    expect(content).toHaveTextContent('1.016');
    expect(content).toHaveTextContent('Modo teste');
    expect(within(content).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '23');
    expect(openAccount).not.toHaveBeenCalled();
    fireEvent.click(within(content).getByRole('button', { name: 'Ver saldo e histórico' }));
    expect(openAccount).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('Chat brand shortcuts', () => {
  it('retains standalone tools and new brands when no reusable scoped brand applies', () => {
    for (const tool of ['complete', 'lookup', 'albums', 'invalid']) expect(brandReuseHref(tool, 'run-a')).toBeNull();
    for (const tool of ['website', 'posts', 'mockups', 'logo', 'influencer', 'commercial']) {
      expect(brandReuseHref(tool, undefined)).toBeNull();
      expect(brandReuseHref(tool, 'run-a')).toBe('/space?view=brand-launch&tool=' + tool + '&pick=brand&brandRun=run-a');
    }
    expect(new URL(brandReuseHref('posts', 'run&other=yes')!, 'https://example.test').searchParams.get('brandRun')).toBe('run&other=yes');
  });
});
