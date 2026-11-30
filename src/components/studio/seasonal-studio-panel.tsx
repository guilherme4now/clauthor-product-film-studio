import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Baby,
  Check,
  CheckCircle2,
  Copy,
  Dog,
  Download,
  Image as ImageIcon,
  Layers,
  LoaderCircle,
  Megaphone,
  Package,
  Quote,
  RefreshCw,
  SlidersHorizontal,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { GALLERY_ITEMS } from '@/lib/studio-content';
import { generateSceneSwap } from '@/lib/studio/scene-swap.functions';
import { CreativePostStudio, type CreativeMode } from './creative-post-studio';
import { saveCreativeItem } from '@/lib/brand-kit-store';

type SubjectCategory = 'produto' | 'familia' | 'bebe' | 'pet';

type SceneCard = {
  id: string;
  src: string;
  title: string;
  alt: string;
  seasonTag: string;
  subjectHint: SubjectCategory[];
};

const SUBJECT_OPTIONS: Array<{
  id: SubjectCategory;
  label: string;
  hint: string;
  icon: typeof Package;
}> = [
  { id: 'produto', label: 'Produto', hint: 'Cosméticos, bebidas, kits, e-commerce', icon: Package },
  { id: 'familia', label: 'Família', hint: 'Casais, pais e filhos, retratos', icon: Users },
  { id: 'bebe', label: 'Bebê', hint: 'Ensaio temático e campanhas infantis', icon: Baby },
  { id: 'pet', label: 'Pets & Cachorros', hint: 'Cães e gatos em cenários criativos', icon: Dog },
];

const SEASON_FILTERS = ['Todos', 'Natal', 'Produtos', 'Luxo', 'Editorial', 'Lifestyle', 'Família & Pets'] as const;

const TEAM_MEMBERS = [
  { name: 'Diretor de Cenário', role: 'Estrutura e enquadramento' },
  { name: 'Preservador de Sujeito', role: 'Fidelidade do produto ou rosto' },
  { name: 'Designer Sazonal', role: 'Natal, datas e campanhas' },
  { name: 'Iluminador de Estúdio', role: 'Luz, sombra e reflexo' },
  { name: 'Revisor Visual', role: 'Acabamento final' },
];

function buildReadyCaption(sceneTitle: string, category: SubjectCategory): string {
  const hookByCat: Record<SubjectCategory, string> = {
    produto: `✨ Novidade que chama atenção só de olhar: ${sceneTitle}.`,
    familia: `💛 Momentos que merecem ficar para sempre — ${sceneTitle}.`,
    bebe: `🤍 Um registro cheio de carinho e delicadeza: ${sceneTitle}.`,
    pet: `🐾 Quem resiste a essa fofura em ${sceneTitle}?`,
  };
  const tagsByCat: Record<SubjectCategory, string> = {
    produto: '#lancamento #campanha #qualidade #clauthor',
    familia: '#familia #memorias #ensaio #clauthor',
    bebe: '#bebe #maternidade #ensaioinfantil #clauthor',
    pet: '#petlover #cachorro #pets #clauthor',
  };
  return `${hookByCat[category]}\n\nChame no direct ou no WhatsApp para saber mais! 🚀\n\n${tagsByCat[category]}`;
}

function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  alt,
  beforeLabel,
}: {
  beforeSrc: string;
  afterSrc: string;
  alt: string;
  beforeLabel: string;
}) {
  const [pos, setPos] = useState(50);
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-white/10 bg-black select-none">
      {/* After image (full width) */}
      <img src={afterSrc} alt={alt} className="h-full w-full object-cover" />
      {/* Before image clipped by slider position */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      >
        <img src={beforeSrc} alt={`Antes — ${alt}`} className="h-full w-full object-cover" />
      </div>
      {/* Vertical Signal Crimson Divider */}
      <div
        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#ff1a3a] shadow-[0_0_12px_rgba(255,26,58,0.8)]"
        style={{ left: `${pos}%` }}
      >
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-[#ff1a3a] text-white shadow-lg">
          <SlidersHorizontal size={13} />
        </span>
      </div>
      {/* Labels */}
      <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-[#ff1a3a]/90 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
        Depois · Clauthor IA
      </span>
      {/* Accessible native range overlay */}
      <input
        type="range"
        min={5}
        max={95}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label="Arrastar comparador Antes e Depois"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}

export function SeasonalStudioPanel({ onOpenReels }: { onOpenReels?: () => void }) {
  const runSceneSwap = useServerFn(generateSceneSwap);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSceneRef = useRef<SceneCard | null>(null);

  const [subject, setSubject] = useState<SubjectCategory>('produto');
  const [studioTab, setStudioTab] = useState<'scenes' | CreativeMode>('scenes');
  const [seasonFilter, setSeasonFilter] = useState<(typeof SEASON_FILTERS)[number]>('Todos');
  const [uploadedPreview, setUploadedPreview] = useState<string>('');
  const [uploadedBase64, setUploadedBase64] = useState<string>('');
  const [uploadedMime, setUploadedMime] = useState<string>('image/jpeg');
  const [uploadedName, setUploadedName] = useState<string>('');
  const [customNote, setCustomNote] = useState<string>('');
  const [generatingScene, setGeneratingScene] = useState<SceneCard | null>(null);
  const [activeAgentIdx, setActiveAgentIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [generatedResults, setGeneratedResults] = useState<
    Array<{ id: string; scene: SceneCard; imageUrl: string; beforePreview: string; category: SubjectCategory }>
  >([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!generatingScene) {
      setActiveAgentIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setActiveAgentIdx((i) => Math.min(TEAM_MEMBERS.length - 1, i + 1));
    }, 1800);
    return () => clearInterval(timer);
  }, [generatingScene]);

  const scenes: SceneCard[] = useMemo(() => {
    return GALLERY_ITEMS.map((item) => {
      const isFamilyOrEditorial = item.categories.includes('Lifestyle') || item.categories.includes('Editorial');
      return {
        id: item.id,
        src: item.src,
        title: item.title,
        alt: item.alt,
        seasonTag: item.categories[0] ?? 'Campanha',
        subjectHint: item.categories.includes('Produtos')
          ? ['produto']
          : isFamilyOrEditorial
            ? ['familia', 'bebe', 'pet', 'produto']
            : ['produto', 'familia'],
      };
    });
  }, []);

  const filteredScenes = useMemo(() => {
    return scenes.filter((scene) => {
      if (seasonFilter === 'Todos') return true;
      if (seasonFilter === 'Família & Pets') {
        return scene.subjectHint.includes('familia') || scene.subjectHint.includes('pet');
      }
      const orig = GALLERY_ITEMS.find((g) => g.id === scene.id);
      return orig?.categories.includes(seasonFilter as never);
    });
  }, [scenes, seasonFilter]);

  const executeSceneSwap = async (scene: SceneCard, base64: string, mime: string) => {
    setGeneratingScene(scene);
    setActiveAgentIdx(0);
    setErrorMsg('');
    try {
      const res = await runSceneSwap({
        data: {
          sceneImageUrl: scene.src,
          sceneTitle: scene.title,
          scenePrompt: scene.alt,
          subjectCategory: subject,
          subjectImageBase64: base64,
          subjectMimeType: mime,
          customNote,
          originUrl: window.location.origin,
        },
      });
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      setGeneratedResults((prev) => [
        {
          id: `${scene.id}-${Date.now()}`,
          scene,
          imageUrl: res.imageDataUrl,
          beforePreview: uploadedPreview || scene.src,
          category: subject,
        },
        ...prev,
      ]);
      saveCreativeItem({
        kind: 'scene',
        title: scene.title,
        subtitle: `Cenário 1-Clique · ${scene.seasonTag}`,
        caption: buildReadyCaption(scene.title, subject),
      });
    } catch {
      setErrorMsg('Não foi possível gerar a cena agora. Tente novamente.');
    } finally {
      setGeneratingScene(null);
    }
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Envie uma imagem PNG, JPG ou WebP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('A imagem excede 8 MB. Envie uma foto menor para gerar mais rápido.');
      return;
    }
    setErrorMsg('');
    setUploadedName(file.name);
    setUploadedMime(file.type);
    const reader = new FileReader();
    reader.onerror = () => {
      setErrorMsg('Não foi possível ler o arquivo selecionado. Tente outra foto.');
    };
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const base64 = dataUrl.split(',')[1] ?? '';
      setUploadedPreview(dataUrl);
      setUploadedBase64(base64);
      const pending = pendingSceneRef.current;
      if (pending && base64) {
        pendingSceneRef.current = null;
        void executeSceneSwap(pending, base64, file.type);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateOneClick = (scene: SceneCard) => {
    if (!uploadedBase64) {
      pendingSceneRef.current = scene;
      fileInputRef.current?.click();
      return;
    }
    void executeSceneSwap(scene, uploadedBase64, uploadedMime);
  };

  return (
    <div className="seas-studio">
      <input
        ref={fileInputRef}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          handleFileChange(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Header + All-in-One 1-Click Studio Tabs */}
      <div className="seas-header">
        <div>
          <span className="seas-eyebrow"><Layers size={12} /> ESTÚDIO DE CRIAÇÃO ALL-IN-ONE · 1 CLIQUE</span>
          <h2>Cenários, Carrosséis, Frases e Artes Publicitárias em 1 clique.</h2>
          <p>
            Tudo em um só lugar: troque cenários de fotos reais ou gere carrosséis 5 slides, frases de impacto e criativos publicitários prontos em PNG 1080×1350.
          </p>
        </div>
        <div className="cps-studio-tabs" role="tablist" aria-label="Modos do Estúdio de Criação">
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'scenes'}
            className={`cps-studio-tab${studioTab === 'scenes' ? ' is-active' : ''}`}
            onClick={() => setStudioTab('scenes')}
          >
            <ImageIcon size={14} /> Cenários 1-Clique
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'carousel'}
            className={`cps-studio-tab${studioTab === 'carousel' ? ' is-active' : ''}`}
            onClick={() => setStudioTab('carousel')}
          >
            <Layers size={14} /> Carrossel 5 Slides
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'quote'}
            className={`cps-studio-tab${studioTab === 'quote' ? ' is-active' : ''}`}
            onClick={() => setStudioTab('quote')}
          >
            <Quote size={14} /> Frases &amp; Autoridade
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'ad'}
            className={`cps-studio-tab${studioTab === 'ad' ? ' is-active' : ''}`}
            onClick={() => setStudioTab('ad')}
          >
            <Megaphone size={14} /> Arte Publicitária
          </button>
        </div>
      </div>

      {studioTab !== 'scenes' ? (
        <CreativePostStudio mode={studioTab} />
      ) : (
        <>
          <div className="seas-team-strip" style={{ marginBottom: 14 }}>
            {TEAM_MEMBERS.map((member, index) => {
              const isWorking = Boolean(generatingScene) && index === activeAgentIdx;
              const isDone = Boolean(generatingScene) && index < activeAgentIdx;
              return (
                <div
                  key={member.name}
                  className={`seas-agent-pill ${isWorking ? 'is-working' : isDone ? 'is-done' : ''}`}
                >
                  <span className="seas-agent-dot">
                    {isDone ? <Check size={10} /> : null}
                  </span>
                  <div>
                    <strong>{member.name}</strong>
                    <small>{isWorking ? 'Executando agora…' : member.role}</small>
                  </div>
                </div>
              );
            })}
          </div>

      {/* Step 1 + Step 2: Subject Selector & 1-File Upload */}
      <div className="seas-setup-grid">
        <div className="seas-card">
          <span className="seas-step-label">1. O QUE VOCÊ QUER COLOCAR NA CENA?</span>
          <div className="seas-subject-grid">
            {SUBJECT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = subject === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`seas-subject-btn ${active ? 'is-active' : ''}`}
                  onClick={() => setSubject(opt.id)}
                >
                  <Icon size={16} />
                  <div>
                    <strong>{opt.label}</strong>
                    <span>{opt.hint}</span>
                  </div>
                </button>
              );
            })}
          </div>
          <label className="seas-note-field">
            <span>Ajuste opcional</span>
            <input
              className="ds-input"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Ex.: manter o rótulo nítido, clima quente de fim de ano..."
            />
          </label>
        </div>

        <div className="seas-card">
          <span className="seas-step-label">2. SUA FOTO (OU CLIQUE DIRETO NO CENÁRIO ABAIXO)</span>
          {uploadedPreview ? (
            <div className="seas-upload-preview">
              <img src={uploadedPreview} alt={uploadedName} />
              <div className="seas-upload-meta">
                <strong><CheckCircle2 size={14} /> Foto carregada</strong>
                <span>{uploadedName}</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Trocar foto
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    onClick={() => {
                      setUploadedPreview('');
                      setUploadedBase64('');
                      setUploadedName('');
                    }}
                  >
                    <X size={13} /> Remover
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              className="seas-upload-drop"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileChange(e.dataTransfer.files?.[0]);
              }}
            >
              <Upload size={22} />
              <strong>Arraste ou clique para enviar sua foto</strong>
              <span>PNG, JPG ou WebP · Produto, família, bebê ou pet</span>
            </div>
          )}
        </div>
      </div>

      {errorMsg && <div className="ms-chat-error">{errorMsg}</div>}

      {/* Interactive Before/After Slider Generated Results */}
      {generatedResults.length > 0 && (
        <section className="seas-results">
          <div className="seas-results-head">
            <h3>Suas criações prontas ({generatedResults.length}) · Arraste para comparar Antes vs Depois</h3>
          </div>
          <div className="seas-results-grid">
            {generatedResults.map((res) => (
              <div key={res.id} className="seas-result-card">
                <BeforeAfterSlider
                  beforeSrc={res.beforePreview || res.scene.src}
                  afterSrc={res.imageUrl}
                  alt={res.scene.title}
                  beforeLabel={res.beforePreview && res.beforePreview !== res.scene.src ? 'Antes · Sua foto' : 'Cenário base'}
                />
                <div className="seas-result-foot">
                  <strong>{res.scene.title}</strong>
                  <div className="seas-result-actions">
                    <a
                      href={res.imageUrl}
                      download={`clauthor-${res.id}.png`}
                      className="ds-btn ds-btn-primary ds-btn-sm"
                    >
                      <Download size={13} /> Baixar PNG
                    </a>
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary ds-btn-sm"
                      onClick={() => {
                        const caption = buildReadyCaption(res.scene.title, res.category);
                        navigator.clipboard?.writeText(caption).catch(() => {});
                        setCopiedId(res.id);
                        setTimeout(() => setCopiedId((cur) => (cur === res.id ? null : cur)), 2500);
                      }}
                    >
                      {copiedId === res.id ? <><Check size={12} /> Legenda copiada!</> : <><Copy size={12} /> Copiar legenda</>}
                    </button>
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary ds-btn-sm"
                      disabled={generatingScene !== null}
                      onClick={() => handleGenerateOneClick(res.scene)}
                    >
                      <RefreshCw size={12} /> Nova variação
                    </button>
                    {onOpenReels && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        onClick={onOpenReels}
                      >
                        Criar Reel
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Step 3: 1-Click Scenario Grid */}
      <section className="seas-scenes">
        <div className="seas-scenes-head">
          <div>
            <span className="seas-step-label">3. CENÁRIOS PRONTOS (1 CLIQUE PARA GERAR)</span>
            <h3>Escolha o cenário e os subagentes montam para você</h3>
          </div>
          <div className="seas-filter-row" role="tablist">
            {SEASON_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={seasonFilter === cat}
                className={`seas-filter-chip ${seasonFilter === cat ? 'is-active' : ''}`}
                onClick={() => setSeasonFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="seas-scenes-grid">
          {filteredScenes.map((scene) => {
            const busy = generatingScene?.id === scene.id;
            return (
              <article key={scene.id} className="seas-scene-card">
                <div className="seas-scene-thumb">
                  <img src={scene.src} alt={scene.alt} loading="lazy" />
                  <span className="seas-scene-tag">{scene.seasonTag}</span>
                </div>
                <div className="seas-scene-body">
                  <strong>{scene.title}</strong>
                  <p>{scene.alt}</p>
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    disabled={generatingScene !== null}
                    onClick={() => handleGenerateOneClick(scene)}
                  >
                    {busy ? (
                      <><LoaderCircle size={13} className="ms-spinner" /> Subagentes criando…</>
                    ) : uploadedBase64 ? (
                      <><Wand2 size={13} /> Gerar com minha foto</>
                    ) : (
                      <><Wand2 size={13} /> Escolher foto e gerar</>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
        </>
      )}
    </div>
  );
}
