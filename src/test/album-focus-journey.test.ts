import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { albumSceneDisplayTitle } from '@/lib/studio/album-presentation';
import { albumExportBlock, albumGenerationFailure, albumProgressLabel, resolveAlbumFocusStep } from '@/lib/studio/album-focus-journey';

const empty = { hasPhoto: false, photoNeedsReview: false, generating: false, resultCount: 0, target: 'gallery' as const };

describe('album-first guided workspace', () => {
  it('opens the gallery before upload and advances only with actual progress', () => {
    expect(resolveAlbumFocusStep(empty)).toBe(0);
    expect(resolveAlbumFocusStep({ ...empty, target: 'upload' })).toBe(1);
    expect(resolveAlbumFocusStep({ ...empty, hasPhoto: true })).toBe(2);
    expect(resolveAlbumFocusStep({ ...empty, hasPhoto: true, generating: true })).toBe(2);
    expect(resolveAlbumFocusStep({ ...empty, hasPhoto: true, resultCount: 1 })).toBe(3);
  });
  it('handles restored results, validation failure and continued generation', () => {
    expect(resolveAlbumFocusStep({ ...empty, resultCount: 15 })).toBe(3);
    expect(resolveAlbumFocusStep({ ...empty, hasPhoto: true, photoNeedsReview: true })).toBe(1);
    expect(resolveAlbumFocusStep({ ...empty, resultCount: 1, generating: true })).toBe(2);
  });
  it('keeps the chat available but collapsed in studio and avoids a duplicated composer selection', () => {
    const source = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    expect(source).toContain("hidden={view === 'studio' && !studioHistoryOpen}");
    expect(source).toContain("view !== 'studio' && sharedSelection.selectedScenes.length > 0");
    expect(source).toContain("collapseAgentsOnEntry={view === 'studio'}");
    expect(source).toContain("if (view === 'studio') return;");
  });
  it('normalizes imported filenames for display without changing named references', () => {
    expect(albumSceneDisplayTitle('082 christmas pet fcd67cb9b8e7061598f4cfa9b1377054', 0)).toBe('Cenário 082');
    expect(albumSceneDisplayTitle('Rena na Neve · Estúdio Teal', 4)).toBe('Rena na Neve · Estúdio Teal');
    expect(albumSceneDisplayTitle('', 2)).toBe('Cenário 03');
  });
  it('protects gallery space, payment access and actual album navigation', () => {
    const css = readFileSync('src/styles/album-focus.css', 'utf8');
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const panel = readFileSync('src/components/studio/seasonal-studio-panel.tsx', 'utf8');
    expect(page).toContain('hidden={studioComposerCollapsed}');
    expect(page).toContain('view === \'studio\' || albumRestricted');
    expect(page).toContain('cl-mobile-app-dock');
    expect(css).toContain('flex-basis: calc((100% - 10px) / 2)');
    expect(css).toContain('position: static; box-shadow: none');
    expect(panel).toContain('showTopPaymentCta && (focusStep === 2 || focusStep === 3)');
    expect(panel).toContain('Imagem indisponível');
  });
  it('scopes the larger uncropped photos and sticky guide to the embedded workspace', () => {
    const css = readFileSync('src/styles/album-focus.css', 'utf8');
    expect(css).toContain('position: sticky; top: 0');
    expect(css).toContain('.is-album-focus .seas-showcase-img-wrap img { object-fit:contain; }');
    expect(css).toContain('grid-template-columns: repeat(4,minmax(0,1fr))');
    expect(css).toContain('max-height:49dvh');
  });
});

describe('public album chat entry', () => {
  it('keeps the selected album and never autogenerates on direct entry', async () => {
    const { buildPublicAlbumStudioHref, canRestorePublicAlbumDraft } = await import('@/lib/studio/public-album-route');
    const url = new URL(buildPublicAlbumStudioHref('album-pets', 'pet'), 'https://clauthor.com');
    expect(url.pathname).toBe('/space');
    expect(url.searchParams.get('album')).toBe('album-pets');
    expect(url.searchParams.get('autogen')).toBe('0');
    expect(url.searchParams.get('entry')).toBe('public');
    expect(canRestorePublicAlbumDraft('album-pets', 'album-natal-produtos')).toBe(false);
    expect(canRestorePublicAlbumDraft('album-pets', 'album-pets')).toBe(true);
    expect(canRestorePublicAlbumDraft('album-pets', undefined)).toBe(false);
  });
});

describe('public solutions roadmap', () => {
  it('shows the read-only catalogue without granting access to upcoming tools', async () => {
    const { SOLUTIONS_ROADMAP } = await import('@/components/space/solutions-catalog');
    expect(SOLUTIONS_ROADMAP.length).toBeGreaterThanOrEqual(8);
    expect(SOLUTIONS_ROADMAP.filter(item => 'available' in item && item.available).map(item => item.id)).toEqual(['albums']);
    const catalog = readFileSync('src/components/space/solutions-catalog.tsx', 'utf8');
    expect(catalog).toContain('Em breve');
    expect(catalog).not.toContain('invokeFunction');
    expect(catalog).not.toContain('createTeamUpgradeCheckoutSession');
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    expect(page).toContain('className="ms-visual-studio-card ms-visual-studio-upcoming"');
    expect(page).toContain('<span>Explorar</span>');
    expect(page).toContain('constrainAlbumOnlyView(requestedView, albumRestricted)');
    expect(page).toContain('<strong>Estúdio de Álbuns</strong>');
  });
});

describe('creation-first workspace navigation', () => {
  it('opens real album selection and saved projects without changing the billing permissions', () => {
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const shell = readFileSync('src/components/app-shell.tsx', 'utf8');
    const panel = readFileSync('src/components/studio/seasonal-studio-panel.tsx', 'utf8');
    const catalog = readFileSync('src/components/space/solutions-catalog.tsx', 'utf8');
    expect(shell).toContain('Novo chat');
    expect(shell).toContain('<SquarePlus size={18} strokeWidth={1.5} /><span>Criar</span>');
    expect(shell).toContain('Agentes de IA');
    expect(shell).toContain('Meus projetos');
    expect(page).toContain('cl-workspace-dock');
    expect(page).toContain("action === 'create-album'");
    expect(page).toContain('setAlbumPickerOpen(true)');
    expect(page).toContain('openAlbumsRequest={albumsRequest}');
    expect(page).toContain("kind: 'albums'");
    expect(panel).toContain('setShowMyAlbums(true)');
    expect(panel).toContain('scrollIntoView');
    expect(panel).toContain('MyAlbumsHistory');
    expect(catalog).toContain("requestWorkspaceAction('create-album')");
    expect(page).toContain('constrainAlbumOnlyView(requestedView, albumRestricted)');
    expect(catalog).toContain('Em breve');
  });
});


describe('distinct Branding identity', () => {
  it('uses the original brand mark on all entry points and no generic sparkle in the Branding workspace', () => {
    for (const path of ['space/solutions-catalog.tsx', 'app-shell.tsx', 'pages/public-album-chat.tsx']) {
      const source = readFileSync('src/components/' + path, 'utf8');
      expect(source).toContain('icon: BrandMarkIcon');
    }
    const dir = 'src/components/brand-launch';
    for (const file of readdirSync(dir).filter(name => name.endsWith('.tsx'))) {
      expect(readFileSync(dir + '/' + file, 'utf8'), file).not.toMatch(/\bSparkles\b/);
    }
  });
});

describe('separate saved workspace navigation', () => {
  it('keeps albums, projects and conversations distinct on desktop and mobile', () => {
    const shell = readFileSync('src/components/app-shell.tsx', 'utf8');
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    expect(shell).toContain("requestWorkspaceAction('albums')");
    expect(shell).toContain("requestWorkspaceAction('projects')");
    expect(shell).toContain("requestWorkspaceAction('history')");
    expect(shell).toContain("'/space?view=studio&albums=1'");
    expect(page).toContain("searchParams.get('projects') === '1'");
    expect(page).toContain('onClick={openMyAlbums} aria-label="Meus álbuns"');
    expect(page).toContain("openSavedView('projects')");
    expect(page).toContain("view === 'projects' && auth.state === 'authenticated'");
    expect(page).toContain("view === 'history' && auth.state === 'authenticated'");
    expect(page).toContain('Outros projetos em breve');
    expect(page).toContain('openAlbumsRequest={albumsRequest}');
    expect(page).toContain('if (!canOpenSavedContent()) return;');
  });
});

describe('chat launch navigation and explicit agent routing', () => {
  it('places Chat first, retains the library for restricted users without enabling it, and retains upcoming solutions in existing conversations', () => {
    const shell = readFileSync('src/components/app-shell.tsx', 'utf8');
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const sidebar = shell.slice(shell.indexOf('<nav className="app-sidebar-nav">'));
    expect(sidebar.indexOf('aria-label="Chat"')).toBeLessThan(sidebar.indexOf('aria-label="Novo chat"'));
    expect(shell).toContain('aria-disabled="true" title="Biblioteca · Em breve"');
    expect(page).toContain('aria-label="Agentes de IA · Em breve"');
    expect(page).toContain('Influencer IA · Em breve');
    expect(page).toContain('ms-chat-roadmap');
  });
  it('routes explicit /agente commands ahead of album intent without a client role gate', () => {
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const route = page.slice(page.indexOf('const routeFreeText ='), page.indexOf('if (albumRestricted)', page.indexOf('const routeFreeText =')) + 30);
    expect(route).not.toContain('if (showMastraPilot &&');
    expect(route.indexOf('await askDemoAgent')).toBeGreaterThan(0);
    expect(route.indexOf('await askDemoAgent')).toBeLessThan(route.indexOf('if (albumRestricted)'));
    expect(route).toContain('result.error');
    expect(route).toContain('await supabase.auth.getSession()');
    expect(route).toContain("user.id === auth.userId");
    expect(route).toContain("user.email?.trim().toLowerCase() === 'demo@clauthor.com'");
    expect(route).toContain('resolveMastraPilotMessage(rawTrimmed, mastraMode, demoHome, homeAttachments.length > 0)');
  });
});

describe('one-click album start', () => {
  it('selects only distinct existing scenes, capped at fifteen', async () => {
    const { selectQuickAlbumSceneIds } = await import('@/lib/studio/public-album-chat');
    const scenes = Array.from({ length: 20 }, (_, i) => ({ id: String(i) }));
    expect(selectQuickAlbumSceneIds([scenes[0], ...scenes], 15)).toEqual(scenes.slice(0, 15).map(s => s.id));
    expect(selectQuickAlbumSceneIds(scenes.slice(0, 2), 15)).toEqual(['0', '1']);
    expect(selectQuickAlbumSceneIds([], 15)).toEqual([]);
  });
  it('advances only to photo upload without starting generation or checkout', () => {
    const flow = readFileSync('src/components/pages/public-chat-album-flow.tsx', 'utf8');
    expect(flow).toContain("setPicked(quickScenes); go('photo');");
    expect(flow).toContain('!picked.length && quickScenes.length > 0');
    expect(flow).toContain('disabled={!permitted || showAuth}');
    const page = readFileSync('src/components/pages/public-album-chat.tsx', 'utf8');
    expect(page).toContain('onClick={beginAlbum}');
    expect(page).toContain('{!activeAlbum && <footer');
  });
});

describe('minimal solutions catalogue', () => {
  it('has one real album action and a read-only upcoming list', () => {
    const catalog = readFileSync('src/components/space/solutions-catalog.tsx', 'utf8');
    expect(catalog).toContain('max-w-[640px]');
    expect(catalog).toContain('Bora! Criar álbum');
    expect(catalog.match(/requestWorkspaceAction\('create-album'\)/g)).toHaveLength(1);
    expect(catalog).toContain("SOLUTIONS_ROADMAP.filter(item => item.id !== 'albums')");
    expect(catalog).toContain('aria-disabled="true"');
    expect(catalog).toContain('Em breve</h2>');
  });
});

describe('unboxed sidebar and explicit album navigation', () => {
  it('keeps the existing sidebar destinations and removes persistent item boxes', () => {
    const css = readFileSync('src/styles/app.css', 'utf8');
    const shell = readFileSync('src/components/app-shell.tsx', 'utf8');
    expect(css).toContain('.app-shell:not(.is-admin) .app-sidebar-item');
    expect(css).toContain('min-height: 44px;');
    expect(css).toContain('border: 0;');
    for (const item of ['Chat', 'Novo chat', 'Explorar', 'Criar', 'Agentes de IA', 'Biblioteca', 'Meus álbuns', 'Meus projetos', 'Histórico de conversas']) expect(shell).toContain(item);
    expect(shell).toContain('aria-expanded={!collapsed}');
  });
  it('never sends ordinary restricted-chat text to the studio', () => {
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const route = page.slice(page.indexOf('const routeFreeText ='), page.indexOf('const intent = resolveLookupFollowUp(submittedText'));
    const restricted = route.slice(route.indexOf('if (albumRestricted)'));
    expect(restricted).toContain('resolveAlbumLaunchChatIntent(submittedText');
    expect(restricted).toContain("albumIntent.kind === 'album'");
    expect(restricted).toContain('setAlbumPickerOpen(true)');
    expect(restricted).not.toContain("setView('studio'");
    expect(restricted).toContain("albumIntent.kind === 'studio-edit'");
    expect(route.indexOf('await askDemoAgent')).toBeLessThan(route.indexOf('if (albumRestricted)'));
  });
});

describe('honest visual specialist roadmap', () => {
  it('has five future specialist cards with local images and no execution controls', async () => {
    const { UPCOMING_SPECIALISTS } = await import('@/components/space/specialist-showcase');
    expect(UPCOMING_SPECIALISTS.map(item => item.title)).toEqual(['Marketing', 'Branding', 'Influencer IA', 'Sites', 'Comercial']);
    for (const item of UPCOMING_SPECIALISTS) expect(readFileSync('public' + item.image).length).toBeGreaterThan(0);
    const cards = readFileSync('src/components/space/specialist-showcase.tsx', 'utf8');
    expect(cards).toContain('Em breve');
    expect(cards).not.toMatch(/onClick=|<button\b|<Link\b|href=/);
    const route = readFileSync('src/routes/agentes.tsx', 'utf8');
    expect(route).toContain('orquestração dos agentes está em teste interno');
    expect(route).toContain('Ainda não executam tarefas para clientes');
    expect(route).toContain('/space?view=home&create=1');
    expect(route).not.toContain('listExecutions');
    expect(route).toContain('/space?view=history');
    const catalog = readFileSync('src/components/space/solutions-catalog.tsx', 'utf8');
    expect(catalog).toContain('<SpecialistShowcase compact />');
  });
});

describe('static welcome layout', () => {
  it('renders the entire welcome catalogue and quick actions before the composer', () => {
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const welcome = page.indexOf('className="ms-welcome-templates"');
    const composer = page.indexOf('className="ms-chat-hero" data-tour="composer"');
    const selection = page.indexOf('aria-label="Fotos selecionadas do álbum"');
    const input = page.indexOf('className="ms-chat-hero-input"');
    expect(welcome).toBeGreaterThan(0);
    expect(welcome).toBeLessThan(composer);
    expect(page.indexOf('aria-label="Soluções principais"')).toBeLessThan(composer);
    expect(composer).toBeLessThan(selection);
    expect(selection).toBeLessThan(input);
  });
  it('starts at the top without autofocus, preserves selection and scrolls naturally', () => {
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const css = readFileSync('src/styles/album-focus.css', 'utf8');
    expect(page).toContain("const isWelcomeHome = view === 'home' && conversationMessages.length === 0");
    expect(page).toContain('welcomeScrollRef.current.scrollTop = 0');
    expect(page).toContain('autoFocus={!isWelcomeHome');
    expect(page).toContain('(!isWelcomeHome || welcomeSelectionExpanded)');
    expect(page).toContain('Criar com estas fotos');
    const welcome = css.slice(css.indexOf('/* Welcome state is a single, static'));
    expect(welcome).toContain('justify-content: flex-start !important');
    expect(welcome).toContain('overflow-y: auto !important');
    expect(welcome).toContain('> .is-welcome-home > .ms-chat-hero {\n  position: static !important;');
    expect(welcome).toContain('order: 0 !important');
    expect(welcome).toContain('@media (max-width: 359px)');
  });
});


describe('album continuity and exports during generation', () => {
  const ready = { generating:false, saving:false, saveFailed:false };
  it('blocks all exports during generation and final persistence, even with 14 photos ready', () => {
    expect(albumExportBlock({...ready,generating:true})).toBe('processing');
    expect(albumExportBlock({...ready,saving:true})).toBe('processing');
    expect(albumExportBlock({...ready,saveFailed:true})).toBe('save_failed');
    expect(albumExportBlock({...ready,persistedStatus:'processing'})).toBe('saved_processing');
    expect(albumExportBlock({...ready,persistedStatus:'completed'})).toBeNull();
    expect(albumExportBlock({...ready,persistedStatus:'partial'})).toBeNull();
  });
  it('retains the same owner-scoped mounted studio during internal navigation', () => {
    const page = readFileSync('src/components/pages/space-page.tsx','utf8');
    expect(page).toContain('studioMountedOwner === auth.userId');
    expect(page).toContain("(view === 'studio' || keepStudioMounted)");
    expect(page).toContain("workspaceVisible={view === 'studio'}");
    expect(page).toContain('resume-current-album');
  });
  it('serializes each checkpoint and awaits the last save before clearing processing', () => {
    const panel = readFileSync('src/components/studio/seasonal-studio-panel.tsx','utf8');
    expect(panel).toContain('saveQueueRef.current.then(() => persistAlbumSnapshot(params))');
    expect(panel).toContain('sessionId: batchSessionId, artworks: [...batchArtworks]');
    expect(panel).toContain('await persistAlbumToHistory({\n          sessionId: batchSessionId');
    expect(panel).toContain('if (!allowAlbumExport()) return;');
    expect(panel).toContain('beforeunload');
    expect(panel).toContain('[...basePrev, created]');
  });
  it('downloads a local blob rather than navigating the studio to a remote URL', () => {
    const source = readFileSync('src/lib/studio/format-export.ts','utf8');
    expect(source).toContain('URL.createObjectURL(blob)');
    expect(source).toContain("anchor.target = '_blank'");
    expect(source).not.toContain('anchor.href = dataUrl');
  });
});


describe('mobile processing and safe continuation', () => {
  it('shows actual successful photos and never an estimated percentage', () => {
    expect(albumProgressLabel(0, 15, false).percent).toBe(0);
    expect(albumProgressLabel(6, 15, false)).toMatchObject({count:6,percent:40});
    expect(albumProgressLabel(15, 15, true)).toMatchObject({percent:100,title:'Salvando seu álbum…'});
  });
  it('pauses rate limits and provider billing failures without asking the customer to buy', () => {
    for (const code of ['rate_limited','provider_unavailable']) {
      const result = albumGenerationFailure({code,retrySafe:true});
      expect(result).toMatchObject({canRetry:true,pause:true});
      expect(result.message).toContain('preservado');
      expect(result.message).not.toContain(code);
    }
  });
  it('never promises refunds or retries after an uncertain response', () => {
    expect(albumGenerationFailure({code:'rate_limited'})).toMatchObject({canRetry:false,pause:true});
    expect(albumGenerationFailure({code:'provider_unavailable',refundConfirmed:false}).canRetry).toBe(false);
    expect(albumGenerationFailure({code:'quota_unavailable',retrySafe:true}).canRetry).toBe(true);
    expect(albumGenerationFailure({}).canRetry).toBe(false);
    expect(albumGenerationFailure({code:'quota_unavailable'}).message).toContain('Não faça outro pagamento');
  });
  it('matches the single reservation and continues the same album, not a fresh paid batch', () => {
    const panel = readFileSync('src/components/studio/seasonal-studio-panel.tsx','utf8');
    const server = readFileSync('src/lib/studio/scene-swap.functions.ts','utf8');
    const guard = readFileSync('src/lib/ai/usage-guard.server.ts','utf8');
    expect(panel).toContain('const BATCH_CONCURRENCY = 1;');
    expect(panel).not.toContain('MAX_CLIENT_RETRIES');
    expect(panel).toContain('Mantenha esta aba aberta até terminar');
    expect(panel).toContain('Continuar fotos pendentes');
    expect(panel).toContain('sessionId: currentAlbumSessionId');
    expect(panel).toContain('failedScenes.some(item => !item.canRetry)');
    expect(panel).toContain('for (const scene of finalQueue) if (!attempted.has(scene.id))');
    expect(server).toContain("result.code === 'payment_required' ? ('provider_unavailable' as const)");
    expect(guard).toContain("status === 'busy'");
    expect(guard).toContain("retrySafe:true");
  });
});
