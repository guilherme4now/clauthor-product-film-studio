import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight } from 'lucide-react';
import { StudioHero, EXPRESS_UPLOAD_STORAGE_KEY } from '@/components/studio/studio-hero';
import { StudioGallery } from '@/components/studio/studio-gallery';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import { getPublicPricingCatalog } from '@/lib/billing/plans-store.functions';
import { loadOnboardingSession, patchOnboardingSession } from '@/lib/onboarding/unified-session';
import { loadSharedAlbumSelection, saveSharedAlbumSelection } from '@/lib/studio/album-selection-store';
import { readStudioSurfaceScope } from '@/lib/studio/studio-surface';
import { useSearchParams } from '@/lib/next-compat/navigation';
import { STUDIO_CAMPAIGNS, getStudioCampaign, resolveCampaignAlbum, type StudioCampaignSelection } from '@/lib/studio/studio-campaigns';

export function StudioCampaignPage({ slug }: { slug: string }) {
  const config = getStudioCampaign(slug);
  const scope = readStudioSurfaceScope(useSearchParams());
  const scopeKey = slug + ':' + scope;
  const fetchAlbums = useServerFn(getPublishedStudioAlbums);
  const fetchPricing = useServerFn(getPublicPricingCatalog);
  const [state, setState] = useState<{ status: 'loading' | 'unavailable' | 'error' | 'confirm' } | { status: 'ready'; value: StudioCampaignSelection }>({ status: 'loading' });
  const [retry, setRetry] = useState(0);
  const [confirmNew, setConfirmNew] = useState(false);
  useEffect(() => {
    if (!config) return;
    let active = true;
    setState({ status: 'loading' });
    void Promise.all([fetchAlbums({ data: { surface: 'estudio' } }), fetchPricing()])
      .then(([catalog, prices]) => {
        if (!active) return;
        const album = resolveCampaignAlbum(catalog.albums, config, scope);
        if (!catalog.ok || !album || !prices.ok) { setState({ status: 'unavailable' }); return; }
        // The URL selects an existing published album. Retain only references that belong to it.
        // Preserve a matching in-progress draft; do not carry a different subject's photo into it.
        const prior = loadOnboardingSession().albumDraft;
        if (!confirmNew && (prior?.stage === 'result' || prior?.stage === 'checkout')) { setState({ status: 'confirm' }); return; }
        let previousSlug: string | null = null;
        try { previousSlug = window.sessionStorage.getItem('clauthor_campaign_slug'); window.sessionStorage.setItem('clauthor_campaign_slug', scopeKey); } catch { /* storage unavailable */ }
        const match = prior?.albumId === album.id && prior.typeId === config.subject && prior.stage === 'config' && previousSlug === scopeKey;
        const selected = loadSharedAlbumSelection();
        const ids = new Set(album.scenes.map(scene => scene.id));
        const scenes = (match ? selected.selectedScenes : []).filter(scene => scene.albumId === album.id && scene.subjectType === config.subject && ids.has(scene.id));
        const next = saveSharedAlbumSelection({ albumId: album.id, selectedSceneIds: scenes.map(scene => scene.id), selectedScenes: scenes });
        if (!match) {
          try { window.sessionStorage.removeItem(EXPRESS_UPLOAD_STORAGE_KEY); } catch { /* storage disabled */ }
        }
        patchOnboardingSession(() => ({
          entrySource: 'album',
          albumDraft: {
            ...(match ? prior : {}),
            albumId: album.id, stage: 'config', typeId: config.subject, typeTitle: config.label,
            imageCount: next.selectedScenes.length || prices.singleAlbumOffer.postsCount,
            updatedAt: new Date().toISOString(),
          },
        }));
        setState({ status: 'ready', value: { config, album, offer: prices.singleAlbumOffer } });
      }).catch(() => { if (active) setState({ status: 'error' }); });
    return () => { active = false; };
  }, [config, fetchAlbums, fetchPricing, retry, confirmNew, slug, scope, scopeKey]);

  return <main className="public-site is-clay min-h-screen bg-[#FAF9F6] text-[#111111]">
    <header className="border-b border-[#E7E5DF] bg-[#FAF9F6] px-4 sm:px-8">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3">
        <a href="/" aria-label="Clauthor, início"><img src="/Logo_clauthor_em_preto_com_ponto_vermelho.png" alt="Clauthor" width={96} height={32} className="h-auto w-24" /></a>
        <a href="/estudio" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold focus-visible:outline-2">Outros álbuns <ArrowRight aria-hidden="true" size={15} /></a>
      </div>
    </header>
    {!config ? <div className="mx-auto max-w-xl px-5 py-16 text-center"><h1 className="text-3xl font-semibold">Álbum não encontrado</h1><a href="/estudio" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#111111] px-6 text-white">Ver outros álbuns</a></div>
      : state.status === 'ready' ? <>
        <div role="status" className="mx-auto mt-4 max-w-5xl px-4 text-center text-sm text-[#52525B]">{state.value.album.scenes.length} cenas disponíveis nesta coleção · O pacote libera {state.value.offer.postsCount} créditos de fotos.</div>
        <StudioHero key={scopeKey} scope={scope} campaign={state.value} />
        <StudioGallery key={scopeKey} scope={scope} campaignAlbum={state.value.album} />
      </> : <section className="mx-auto max-w-xl px-5 py-16 text-center">
        <h1 className="font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-tight sm:text-4xl">{scope === 'christmas' ? `Álbum de Natal · ${config.label}` : config.title}</h1>
        <p className="mt-4 text-[#52525B]">{config.description}</p>
        {state.status === 'loading' ? <p role="status" className="mt-8 text-sm">Carregando os cenários do álbum…</p> : <div role="status" className="mt-8">
          <p>{state.status === 'confirm' ? 'Você já tem um álbum em andamento. Deseja começar outro?' : state.status === 'error' ? 'Não conseguimos carregar o álbum agora.' : 'Este álbum ainda não está disponível.'}</p>
          <button type="button" onClick={() => state.status === 'confirm' ? setConfirmNew(true) : setRetry(n => n + 1)} className="mt-4 min-h-11 rounded-full bg-[#111111] px-6 text-sm font-semibold text-white">{state.status === 'confirm' ? 'Começar novo álbum' : 'Tentar novamente'}</button>
          {state.status === 'confirm' && <a href="/space?view=studio" className="mt-4 block min-h-11 text-sm font-semibold underline">Voltar ao meu álbum</a>}
          {state.status === 'unavailable' && scope === 'general' && <a href={`/album/${slug}?colecao=natal`} className="mt-3 block min-h-11 text-sm font-semibold underline">Ver coleção especial de Natal deste segmento</a>}
          <a href="/estudio" className="mt-3 block min-h-11 text-sm underline">Ver outros álbuns</a>
        </div>}
      </section>}
    <footer className="border-t border-[#E7E5DF] px-5 py-8">
      <div className="mx-auto max-w-6xl">
        <nav aria-label="Outros álbuns" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {Object.entries(STUDIO_CAMPAIGNS).filter(([key]) => key !== slug).map(([key, item]) => <a key={key} className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline" href={`/album/${key}`}>{item.label}</a>)}
        </nav>
        <div className="mt-4 flex flex-wrap gap-4 text-xs text-[#52525B]"><a href="/termos-uso">Termos de uso</a><a href="/politica-privacidade">Privacidade</a><span>© Clauthor</span></div>
      </div>
    </footer>
  </main>;
}
