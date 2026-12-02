import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clapperboard,
  Copy,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Palette,
  Quote,
  Save,
  Search,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  BRAND_KIT_EVENT,
  CREATIVES_EVENT,
  loadCreativeLibrary,
  loadGlobalBrandKit,
  removeCreativeItem,
  saveGlobalBrandKit,
  type CreativeKind,
  type CreativeLibraryItem,
  type GlobalBrandKit,
} from '@/lib/brand-kit-store';

const BRAND_COLOR_SWATCHES = ['#ff1a3a', '#e11d48', '#f97316', '#eab308', '#10b981', '#3b82f6', '#8b5cf6', '#fafafa'];

const KIND_LABELS: Record<CreativeKind, string> = {
  reel: 'Reels 9:16',
  influencer: 'Influencer IA',
  carousel: 'Carrossel',
  quote: 'Frase',
  ad: 'Arte Ads',
  scene: 'Cenário',
};

function KindIcon({ kind }: { kind: CreativeKind }) {
  switch (kind) {
    case 'reel':
      return <Clapperboard size={13} />;
    case 'influencer':
      return <Video size={13} />;
    case 'carousel':
      return <Layers size={13} />;
    case 'quote':
      return <Quote size={13} />;
    case 'ad':
      return <Megaphone size={13} />;
    case 'scene':
      return <ImageIcon size={13} />;
  }
}

export function CreativesLibraryPanel({
  userId,
  section = 'all',
  onOpenStudio = () => {},
  onOpenReels = () => {},
  onOpenInfluencer = () => {},
}: {
  userId?: string;
  section?: 'all' | 'brand-kit' | 'creatives';
  onOpenStudio?: () => void;
  onOpenReels?: () => void;
  onOpenInfluencer?: () => void;
}) {
  const [kit, setKit] = useState<GlobalBrandKit>(() => loadGlobalBrandKit());
  const [savingKit, setSavingKit] = useState(false);
  const [kitSaved, setKitSaved] = useState(false);
  const [localItems, setLocalItems] = useState<CreativeLibraryItem[]>(() => loadCreativeLibrary());
  const [remoteItems, setRemoteItems] = useState<CreativeLibraryItem[]>([]);
  const [filter, setFilter] = useState<'all' | CreativeKind>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKit = () => setKit(loadGlobalBrandKit());
    const onCreatives = () => setLocalItems(loadCreativeLibrary());
    window.addEventListener(BRAND_KIT_EVENT, onKit);
    window.addEventListener(CREATIVES_EVENT, onCreatives);
    return () => {
      window.removeEventListener(BRAND_KIT_EVENT, onKit);
      window.removeEventListener(CREATIVES_EVENT, onCreatives);
    };
  }, []);

  useEffect(() => {
    if (!userId || section === 'brand-kit') return;
    let active = true;
    void Promise.all([
      supabase
        .from('reels_projects')
        .select('id, title, status, caption, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(20),
      supabase
        .from('influencer_drafts')
        .select('id, product, updated_at')
        .order('updated_at', { ascending: false })
        .limit(12),
    ]).then(([reelsRes, inflRes]) => {
      if (!active) return;
      const mapped: CreativeLibraryItem[] = [];
      for (const r of reelsRes.data ?? []) {
        mapped.push({
          id: `reel-${r.id}`,
          kind: 'reel',
          title: r.title || 'Projeto de Reels',
          subtitle: `Status: ${r.status}`,
          caption: r.caption || '',
          createdAt: r.updated_at || new Date().toISOString(),
        });
      }
      for (const d of inflRes.data ?? []) {
        const product = (d.product as { name?: string; description?: string } | null) ?? {};
        if (!product.name) continue;
        mapped.push({
          id: `infl-${d.id}`,
          kind: 'influencer',
          title: `Comercial: ${product.name}`,
          subtitle: product.description || 'Influencer IA 9:16',
          createdAt: d.updated_at || new Date().toISOString(),
        });
      }
      setRemoteItems(mapped);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const allItems = useMemo(() => {
    const combined = [...localItems, ...remoteItems].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return combined.filter((item) => {
      if (filter !== 'all' && item.kind !== filter) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return `${item.title} ${item.subtitle ?? ''} ${item.caption ?? ''}`.toLowerCase().includes(q);
    });
  }, [localItems, remoteItems, filter, query]);

  const handleSaveKit = async () => {
    setSavingKit(true);
    await saveGlobalBrandKit(kit, userId);
    setSavingKit(false);
    setKitSaved(true);
    setTimeout(() => setKitSaved(false), 2500);
  };

  const handleLogoFile = (file: File | undefined) => {
    if (!file || file.size > 2 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setKit((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopy = async (id: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="cl-library-wrap">
      {/* 1. Global Brand Kit (1-Time Setup — lives in Minha Conta) */}
      {section !== 'creatives' && (
      <section className="cl-brandkit-card" aria-label="Brand Kit Global">
        <div className="cl-brandkit-head">
          <div>
            <span className="cps-kicker"><Palette size={11} style={{ display: 'inline', marginRight: 4 }} /> BRAND KIT GLOBAL · CONFIGURE 1 VEZ SÓ</span>
            <h3>Identidade automática em todos os seus criativos</h3>
            <p>Defina sua marca, @assinatura, cor e CTA uma vez — Reels, Carrosséis, Frases e Artes já nascem prontos.</p>
          </div>
          <button type="button" className="btn-primary" onClick={handleSaveKit} disabled={savingKit}>
            {kitSaved ? <Check size={14} /> : <Save size={14} />}
            {kitSaved ? 'Brand Kit salvo!' : savingKit ? 'Salvando…' : 'Salvar Brand Kit'}
          </button>
        </div>

        <div className="cl-brandkit-grid">
          <label className="time-exec-label">
            <span>Nome da marca</span>
            <input
              type="text"
              value={kit.brandName}
              onChange={(e) => setKit((p) => ({ ...p, brandName: e.target.value }))}
              placeholder="Ex.: Clauthor Studio"
            />
          </label>
          <label className="time-exec-label">
            <span>Assinatura (@instagram)</span>
            <input
              type="text"
              value={kit.handle}
              onChange={(e) => setKit((p) => ({ ...p, handle: e.target.value }))}
              placeholder="@suamarca"
            />
          </label>
          <label className="time-exec-label">
            <span>CTA padrão dos anúncios</span>
            <input
              type="text"
              value={kit.defaultCta}
              onChange={(e) => setKit((p) => ({ ...p, defaultCta: e.target.value }))}
              placeholder="Ex.: Garantir agora"
            />
          </label>
          <div className="time-exec-label">
            <span>Cor da marca &amp; Logo</span>
            <div className="cl-brandkit-visual-row">
              <div className="cl-swatches">
                {BRAND_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Cor ${hex}`}
                    className={`cl-swatch${kit.primaryColor.toLowerCase() === hex.toLowerCase() ? ' is-active' : ''}`}
                    style={{ background: hex }}
                    onClick={() => setKit((p) => ({ ...p, primaryColor: hex }))}
                  />
                ))}
              </div>
              <input
                ref={logoInputRef}
                type="file"
                hidden
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  handleLogoFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button type="button" className="btn-ghost" onClick={() => logoInputRef.current?.click()}>
                {kit.logoDataUrl ? <img src={kit.logoDataUrl} alt="Logo" className="cl-logo-mini" /> : <Upload size={13} />}
                {kit.logoDataUrl ? 'Trocar logo' : 'Subir logo'}
              </button>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* 2. Unified "Meus Criativos" Gallery */}
      {section !== 'brand-kit' && (
      <section className="cl-creatives-section" aria-label="Biblioteca Meus Criativos">
        <div className="cl-creatives-top">
          <div>
            <span className="cps-kicker">BIBLIOTECA UNIFICADA</span>
            <h3>Meus Criativos ({allItems.length})</h3>
          </div>
          <div className="cl-creatives-search">
            <Search size={14} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar Reels, Carrosséis, Artes..."
            />
          </div>
        </div>

        <div className="cl-creatives-filters" role="tablist">
          {([
            { id: 'all', label: 'Todos' },
            { id: 'reel', label: 'Reels' },
            { id: 'influencer', label: 'Influencer IA' },
            { id: 'carousel', label: 'Carrosséis' },
            { id: 'ad', label: 'Artes Ads' },
            { id: 'quote', label: 'Frases' },
            { id: 'scene', label: 'Cenários' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              className={`cps-theme-pill${filter === tab.id ? ' is-active' : ''}`}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {allItems.length === 0 ? (
          <div className="cl-creatives-empty">
            <p>Seus Reels, Vídeos de Influencer, Carrosséis, Frases e Cenários salvos aparecerão todos reunidos aqui.</p>
            <div className="cl-creatives-empty-actions">
              <button type="button" className="btn-primary" onClick={onOpenStudio}>Criar Carrossel / Arte</button>
              <button type="button" className="btn-ghost" onClick={onOpenReels}>Abrir Reels Studio</button>
              <button type="button" className="btn-ghost" onClick={onOpenInfluencer}>Abrir Influencer IA</button>
            </div>
          </div>
        ) : (
          <div className="cl-creatives-grid">
            {allItems.map((item) => {
              const isLocal = !item.id.startsWith('reel-') && !item.id.startsWith('infl-');
              return (
                <article key={item.id} className="cl-creative-card">
                  {item.previewUrl ? (
                    <div className="cl-creative-thumb">
                      <img src={item.previewUrl} alt={item.title} loading="lazy" />
                    </div>
                  ) : null}
                  <div className="cl-creative-body">
                    <span className="cl-creative-badge">
                      <KindIcon kind={item.kind} /> {KIND_LABELS[item.kind]}
                    </span>
                    <strong>{item.title}</strong>
                    {item.subtitle && <p>{item.subtitle}</p>}
                  </div>
                  <div className="cl-creative-actions">
                    {item.caption && (
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleCopy(item.id, item.caption || '')}
                      >
                        {copiedId === item.id ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === item.id ? 'Copiada' : 'Legenda'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        if (item.kind === 'reel') onOpenReels();
                        else if (item.kind === 'influencer') onOpenInfluencer();
                        else onOpenStudio();
                      }}
                    >
                      Abrir
                    </button>
                    {isLocal && (
                      <button
                        type="button"
                        className="btn-ghost"
                        aria-label="Remover criativo"
                        onClick={() => setLocalItems(removeCreativeItem(item.id))}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
