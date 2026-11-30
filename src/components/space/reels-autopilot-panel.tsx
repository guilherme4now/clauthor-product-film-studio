import { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCheck,
  Clapperboard,
  Flame,
  Image as ImageIcon,
  Layers3,
  LoaderCircle,
  Play,
  Radar,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type { ReelsLayout } from '@/lib/reels/reels-types';
import type { WebReferenceResult } from '@/lib/reels/reels-references.server';

export type AutopilotQueueItem = {
  id: string;
  dayLabel: string;
  scheduledAt: string;
  trendTag: string;
  title: string;
  bannerText: string;
  hook: string;
  caption: string;
  layout: ReelsLayout;
  channels: string[];
  bottomAssetName?: string;
  bottomAssetPreview?: string;
  status: 'pending_review' | 'approved' | 'rejected';
};

type GalleryAsset = {
  id: string;
  name: string;
  preview: string;
  kind: 'image' | 'video';
};

const NICHE_PRESETS = [
  'Contabilidade',
  'Estética & Beleza',
  'Moda & E-commerce',
  'Imobiliária',
  'Advocacia',
  'Saúde & Fitness',
] as const;

const COUNT_OPTIONS = [5, 10, 15, 30] as const;
const CHANNEL_OPTIONS = ['Instagram Reels', 'TikTok', 'Facebook Reels'] as const;
const AUTOPILOT_STORAGE_KEY = 'clauthor_reels_autopilot_v1';

const TREND_BLUEPRINTS: Array<{
  tag: string;
  layout: ReelsLayout;
  title: (niche: string) => string;
  banner: (niche: string) => string;
  hook: (niche: string) => string;
  caption: (niche: string) => string;
}> = [
  {
    tag: 'HYPADO · ERRO CARO',
    layout: 'split-horizontal',
    title: (n) => `3 erros que custam dinheiro em ${n}`,
    banner: (n) => `PARE DE PERDER DINHEIRO EM ${n.toUpperCase()}`,
    hook: (n) => `Se você atua ou contrata ${n}, precisa ver o erro #2 antes de fechar o mês.`,
    caption: (n) => `Os 3 erros mais comuns em ${n} que drenam seu caixa sem você perceber. Salve para revisar hoje!`,
  },
  {
    tag: 'DUALIDADE · ANTES/DEPOIS',
    layout: 'split-horizontal',
    title: (n) => `Amador vs Profissional em ${n}`,
    banner: () => 'AMADOR vs PROFISSIONAL',
    hook: (n) => `A diferença entre improvisar e ter método profissional em ${n} aparece em 3 segundos.`,
    caption: (n) => `Qual lado representa a sua operação hoje? Comente "QUERO" para estruturar seu processo de ${n}.`,
  },
  {
    tag: '3 TELAS · ALTA RETENÇÃO',
    layout: 'split-triple',
    title: (n) => `3 passos rápidos para destravar ${n}`,
    banner: () => '3 PASSOS EM 15 SEGUNDOS',
    hook: (n) => `3 ajustes simples em ${n} que geram resultado visível ainda esta semana.`,
    caption: (n) => `Passo 1, 2 e 3 na prática sobre ${n}. Salve este Reel para aplicar com sua equipe.`,
  },
  {
    tag: 'VIRAL · QUEBRA DE MITO',
    layout: 'single',
    title: (n) => `O mito que ninguém te conta sobre ${n}`,
    banner: () => 'NINGUÉM TE CONTA ISSO',
    hook: (n) => `Todo mundo repete esse conselho em ${n}, mas na prática ele faz você perder clientes.`,
    caption: (n) => `Verdade direta sobre ${n} sem enrolação. Envie para alguém que precisa ouvir isso.`,
  },
  {
    tag: 'PROVA · BASTIDORES',
    layout: 'split-vertical',
    title: (n) => `Como resolvemos um caso real de ${n}`,
    banner: () => 'CASO REAL NA PRÁTICA',
    hook: (n) => `Olha como transformamos um gargalo real em ${n} usando processo inteligente.`,
    caption: (n) => `Bastidores reais de ${n}: clareza, velocidade e resultado previsível.`,
  },
  {
    tag: 'OFERTA · CONVERSÃO',
    layout: 'split-horizontal',
    title: (n) => `Diagnóstico rápido para sua operação de ${n}`,
    banner: () => 'DIAGNÓSTICO EM 1 CLIQUE',
    hook: (n) => `Quer saber exatamente onde está o maior ganho oculto em ${n} hoje?`,
    caption: (n) => `Chame no Direct com a palavra "PLANO" para receber nossa análise focada em ${n}.`,
  },
];

function buildMonthlyQueue(params: {
  niche: string;
  count: number;
  layoutMode: 'mixed' | 'split-horizontal' | 'single' | 'split-triple';
  doubleCheck: boolean;
  channels: string[];
  gallery: GalleryAsset[];
}): AutopilotQueueItem[] {
  const cleanNiche = params.niche.trim() || 'seu segmento';
  const now = new Date();
  const items: AutopilotQueueItem[] = [];

  for (let i = 0; i < params.count; i++) {
    const bp = TREND_BLUEPRINTS[i % TREND_BLUEPRINTS.length];
    const date = new Date(now.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
    const dayLabel = `Dia ${i + 1}`;
    const scheduledAt = new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
    }).format(date) + ' · 18:00';
    const layout: ReelsLayout = params.layoutMode === 'mixed' ? bp.layout : params.layoutMode;
    const asset = params.gallery.length > 0 ? params.gallery[i % params.gallery.length] : undefined;

    items.push({
      id: `auto-${Date.now()}-${i}`,
      dayLabel,
      scheduledAt,
      trendTag: bp.tag,
      title: bp.title(cleanNiche),
      bannerText: bp.banner(cleanNiche),
      hook: bp.hook(cleanNiche),
      caption: bp.caption(cleanNiche),
      layout,
      channels: params.channels.length ? params.channels : ['Instagram Reels'],
      bottomAssetName: asset?.name,
      bottomAssetPreview: asset?.preview,
      status: params.doubleCheck ? 'pending_review' : 'approved',
    });
  }
  return items;
}

export function ReelsAutopilotPanel({
  webReferences = [],
  webRefSearching = false,
  onSearchWebReferences,
  onOpenInEditor,
}: {
  webReferences?: WebReferenceResult[];
  webRefSearching?: boolean;
  onSearchWebReferences?: (query: string) => void;
  onOpenInEditor: (item: AutopilotQueueItem) => void;
}) {
  const [niche, setNiche] = useState(() => {
    try {
      return localStorage.getItem('clauthor_default_niche_v1') || 'Contabilidade';
    } catch {
      return 'Contabilidade';
    }
  });
  const [referenceProfiles, setReferenceProfiles] = useState('');
  const [videoLimit, setVideoLimit] = useState<number>(10);
  const [layoutMode, setLayoutMode] = useState<'mixed' | 'split-horizontal' | 'single' | 'split-triple'>('split-horizontal');
  const [doubleCheck, setDoubleCheck] = useState(true);
  const [channels, setChannels] = useState<string[]>(['Instagram Reels', 'TikTok']);
  const [gallery, setGallery] = useState<GalleryAsset[]>([]);
  const [queue, setQueue] = useState<AutopilotQueueItem[]>(() => {
    try {
      const raw = localStorage.getItem(AUTOPILOT_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as AutopilotQueueItem[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [building, setBuilding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const persistable = queue.map(({ bottomAssetPreview: _ignore, ...rest }) => rest);
      localStorage.setItem(AUTOPILOT_STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      /* ignore quota */
    }
  }, [queue]);

  const toggleChannel = (ch: string) => {
    setChannels((prev) =>
      prev.includes(ch) ? (prev.length > 1 ? prev.filter((c) => c !== ch) : prev) : [...prev, ch],
    );
  };

  const handleUploadGallery = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: GalleryAsset[] = [];
    Array.from(files).slice(0, 12).forEach((file) => {
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) return;
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        preview: URL.createObjectURL(file),
        kind: file.type.startsWith('video/') ? 'video' : 'image',
      });
    });
    if (next.length) setGallery((prev) => [...prev, ...next].slice(0, 16));
  };

  const handleGenerateAutopilot = () => {
    setBuilding(true);
    const searchTopic = `${niche.trim()} reels viral ${referenceProfiles.trim()}`.trim();
    onSearchWebReferences?.(searchTopic);
    window.setTimeout(() => {
      const generated = buildMonthlyQueue({
        niche,
        count: videoLimit,
        layoutMode,
        doubleCheck,
        channels,
        gallery,
      });
      setQueue(generated);
      setBuilding(false);
    }, 450);
  };

  const approvedCount = queue.filter((q) => q.status === 'approved').length;
  const pendingCount = queue.filter((q) => q.status === 'pending_review').length;

  return (
    <div className="rap-shell">
      {/* 1. Radar + Autopilot Config */}
      <section className="rap-card">
        <div className="rap-head">
          <div>
            <span className="cps-kicker"><Radar size={11} style={{ display: 'inline', marginRight: 4 }} /> PILOTO AUTOMÁTICO · RADAR DE TENDÊNCIAS</span>
            <h3>Gere até 30 Reels do seu segmento em 1 clique</h3>
            <p>
              Informe seu nicho e perfis de referência. Os agentes analisam o que está bombando hoje, montam a dualidade com sua galeria + texto no meio e preparam a fila do mês inteiro.
            </p>
          </div>
          <label className={`rap-doublecheck-pill${doubleCheck ? ' is-on' : ' is-auto'}`}>
            <input
              type="checkbox"
              checked={doubleCheck}
              onChange={(e) => setDoubleCheck(e.target.checked)}
            />
            <ShieldCheck size={14} />
            <span>{doubleCheck ? 'Double Check: ATIVO (eu aprovo)' : 'Piloto Automático: 100% AUTO'}</span>
          </label>
        </div>

        <div className="rap-niches">
          {NICHE_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={`cps-theme-pill${niche.toLowerCase() === preset.toLowerCase() ? ' is-active' : ''}`}
              onClick={() => setNiche(preset)}
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="rap-grid-2">
          <label className="time-exec-label">
            <span>Seu segmento / nicho</span>
            <input
              type="text"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Ex.: Contabilidade, Estética, Moda..."
            />
          </label>
          <label className="time-exec-label">
            <span>Perfis de referência para analisar <small style={{ opacity: 0.6 }}>(opcional)</small></span>
            <input
              type="text"
              value={referenceProfiles}
              onChange={(e) => setReferenceProfiles(e.target.value)}
              placeholder="Ex.: @perfil1, @perfil2"
            />
          </label>
        </div>

        <div className="rap-controls-row">
          <div className="rap-control-group">
            <span className="cps-kicker">LIMITE DE VÍDEOS</span>
            <div className="rap-pill-row">
              {COUNT_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`cps-theme-pill${videoLimit === n ? ' is-active' : ''}`}
                  onClick={() => setVideoLimit(n)}
                >
                  {n === 30 ? '30 (Mês inteiro)' : `${n} Reels`}
                </button>
              ))}
            </div>
          </div>

          <div className="rap-control-group">
            <span className="cps-kicker">FORMATO AUTOMÁTICO</span>
            <div className="rap-pill-row">
              {([
                { id: 'split-horizontal', label: 'Dualidade 50/50 + Texto' },
                { id: 'mixed', label: 'Misto (1, 2 e 3 Telas)' },
                { id: 'split-triple', label: '3 Telas (Triple)' },
                { id: 'single', label: 'Tela Cheia 9:16' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`cps-theme-pill${layoutMode === m.id ? ' is-active' : ''}`}
                  onClick={() => setLayoutMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rap-control-group">
          <span className="cps-kicker">CANAIS DE PUBLICAÇÃO (PRONTO PARA CONECTAR APIS)</span>
          <div className="rap-pill-row">
            {CHANNEL_OPTIONS.map((ch) => (
              <button
                key={ch}
                type="button"
                className={`cps-theme-pill${channels.includes(ch) ? ' is-active' : ''}`}
                onClick={() => toggleChannel(ch)}
              >
                {channels.includes(ch) && <Check size={11} />} {ch}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Brand Gallery for Bottom Duality Slot */}
        <div className="rap-gallery-box">
          <div className="rap-head">
            <div>
              <span className="cps-kicker"><ImageIcon size={11} style={{ display: 'inline', marginRight: 4 }} /> SUA GALERIA PARA DUALIDADE (PARTE DE BAIXO)</span>
              <p style={{ margin: '2px 0 0' }}>
                Suba fotos ou vídeos da sua marca — o Clauthor combina automaticamente embaixo na Dualidade 50/50 com o vídeo hypado em cima e o texto no meio.
              </p>
            </div>
            <input
              ref={fileRef}
              type="file"
              hidden
              multiple
              accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
              onChange={(e) => {
                handleUploadGallery(e.target.files);
                e.target.value = '';
              }}
            />
            <button type="button" className="btn-ghost" onClick={() => fileRef.current?.click()}>
              <Upload size={13} /> Subir galeria ({gallery.length})
            </button>
          </div>
          {gallery.length > 0 && (
            <div className="rap-gallery-strip">
              {gallery.map((asset) => (
                <div key={asset.id} className="rap-gallery-thumb">
                  {asset.kind === 'video' ? (
                    <video src={asset.preview} muted playsInline />
                  ) : (
                    <img src={asset.preview} alt={asset.name} />
                  )}
                  <button
                    type="button"
                    aria-label={`Remover ${asset.name}`}
                    onClick={() => setGallery((prev) => prev.filter((a) => a.id !== asset.id))}
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn-primary rap-launch-btn"
          onClick={handleGenerateAutopilot}
          disabled={building}
        >
          {building || webRefSearching ? (
            <><LoaderCircle size={15} className="ms-spinner" /> Analisando tendências de {niche} e montando fila…</>
          ) : (
            <><Zap size={15} /> Gerar {videoLimit} Reels no {doubleCheck ? 'Modo Double Check' : 'Piloto Automático 100%'}</>
          )}
        </button>
      </section>

      {/* 3. Live Trend Signals (if web refs returned) */}
      {webReferences.length > 0 && (
        <div className="rap-trends-strip">
          <span className="cps-kicker"><Flame size={11} style={{ display: 'inline', marginRight: 4 }} /> TENDÊNCIAS DETECTADAS NO SEGMENTO</span>
          <div className="rap-trends-row">
            {webReferences.slice(0, 4).map((ref) => (
              <a key={ref.id} href={ref.url} target="_blank" rel="noreferrer" className="rap-trend-chip">
                <Play size={10} /> {ref.title}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* 4. Generated Monthly Queue with Double Check Controls */}
      {queue.length > 0 && (
        <section className="rap-card">
          <div className="rap-head">
            <div>
              <span className="cps-kicker"><CalendarClock size={11} style={{ display: 'inline', marginRight: 4 }} /> FILA INTELIGENTE DE PUBLICAÇÃO</span>
              <h3>
                {approvedCount} aprovados · {pendingCount} aguardando double check
              </h3>
            </div>
            <div className="rap-queue-bulk">
              {pendingCount > 0 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setQueue((prev) => prev.map((it) => (it.status === 'pending_review' ? { ...it, status: 'approved' } : it)))}
                >
                  <CheckCheck size={14} /> Aprovar todos ({pendingCount})
                </button>
              )}
              <button type="button" className="btn-ghost" onClick={() => setQueue([])}>
                <Trash2 size={13} /> Limpar fila
              </button>
            </div>
          </div>

          <div className="rap-queue-grid">
            {queue.map((item) => (
              <article key={item.id} className={`rap-queue-card is-${item.status}`}>
                <div className="rap-queue-top">
                  <span className="rap-queue-day">{item.dayLabel} · {item.scheduledAt}</span>
                  <span className={`rap-status-badge is-${item.status}`}>
                    {item.status === 'approved'
                      ? 'Pronto p/ postar'
                      : item.status === 'rejected'
                        ? 'Recusado'
                        : 'Double Check'}
                  </span>
                </div>
                <em className="rap-queue-tag">{item.trendTag}</em>
                <strong>{item.title}</strong>
                <div className="rap-queue-banner-preview">
                  <span>Faixa central:</span> {item.bannerText}
                </div>
                <p>{item.hook}</p>
                <div className="rap-queue-meta">
                  <span><Layers3 size={11} /> {item.layout === 'split-horizontal' ? 'Dualidade 50/50' : item.layout === 'split-triple' ? '3 Telas' : item.layout === 'split-vertical' ? 'Lado a Lado' : 'Tela Cheia'}</span>
                  <span>{item.channels.join(' · ')}</span>
                  {item.bottomAssetName && <span>Galeria: {item.bottomAssetName}</span>}
                </div>
                <div className="rap-queue-actions">
                  <button
                    type="button"
                    className={`rap-act-btn${item.status === 'approved' ? ' is-approved' : ''}`}
                    onClick={() => setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'approved' } : q)))}
                  >
                    <Check size={12} /> Aprovar
                  </button>
                  <button
                    type="button"
                    className="rap-act-btn"
                    onClick={() => setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'rejected' } : q)))}
                  >
                    <X size={12} /> Recusar
                  </button>
                  <button
                    type="button"
                    className="rap-act-btn is-edit"
                    onClick={() => onOpenInEditor(item)}
                  >
                    <Clapperboard size={12} /> Abrir no Editor
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
