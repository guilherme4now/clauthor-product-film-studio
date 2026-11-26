import { useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Baby,
  CheckCircle2,
  Dog,
  Download,
  LoaderCircle,
  Package,
  Sparkles,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { GALLERY_ITEMS } from '@/lib/studio-content';
import { generateSceneSwap } from '@/lib/studio/scene-swap.functions';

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
  { name: 'Preservador de Sujeito', role: 'Fidelidade do produto/rosto' },
  { name: 'Designer Sazonal', role: 'Natal, datas e campanhas' },
  { name: 'Iluminador de Estúdio', role: 'Luz, sombra e reflexo' },
  { name: 'Revisor Visual', role: 'Acabamento final' },
];

export function SeasonalStudioPanel() {
  const runSceneSwap = useServerFn(generateSceneSwap);
  const [subject, setSubject] = useState<SubjectCategory>('produto');
  const [seasonFilter, setSeasonFilter] = useState<(typeof SEASON_FILTERS)[number]>('Todos');
  const [uploadedPreview, setUploadedPreview] = useState<string>('');
  const [uploadedBase64, setUploadedBase64] = useState<string>('');
  const [uploadedMime, setUploadedMime] = useState<string>('image/jpeg');
  const [uploadedName, setUploadedName] = useState<string>('');
  const [customNote, setCustomNote] = useState<string>('');
  const [generatingSceneId, setGeneratingSceneId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [generatedResults, setGeneratedResults] = useState<Array<{ id: string; title: string; imageUrl: string }>>([]);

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

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Envie uma imagem PNG, JPG ou WebP.');
      return;
    }
    setErrorMsg('');
    setUploadedName(file.name);
    setUploadedMime(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      setUploadedPreview(dataUrl);
      const base64 = dataUrl.split(',')[1] ?? '';
      setUploadedBase64(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateOneClick = async (scene: SceneCard) => {
    if (!uploadedBase64) {
      setErrorMsg('Primeiro anexe a foto do seu produto, família, bebê ou pet acima.');
      return;
    }
    setGeneratingSceneId(scene.id);
    setErrorMsg('');
    try {
      const res = await runSceneSwap({
        data: {
          sceneImageUrl: scene.src,
          sceneTitle: scene.title,
          scenePrompt: scene.alt,
          subjectCategory: subject,
          subjectImageBase64: uploadedBase64,
          subjectMimeType: uploadedMime,
          customNote,
          originUrl: window.location.origin,
        },
      });
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      setGeneratedResults((prev) => [
        { id: `${scene.id}-${Date.now()}`, title: scene.title, imageUrl: res.imageDataUrl },
        ...prev,
      ]);
    } catch {
      setErrorMsg('Não foi possível gerar a cena agora. Tente novamente.');
    } finally {
      setGeneratingSceneId(null);
    }
  };

  return (
    <div className="seas-studio">
      {/* Header + Active Team Strip */}
      <div className="seas-header">
        <div>
          <span className="seas-eyebrow"><Sparkles size={12} /> TIME DE CRIAÇÃO SAZONAL & CENÁRIOS</span>
          <h2>Escolha o cenário pronto. Troque só a sua foto em 1 clique.</h2>
          <p>
            Mantemos a iluminação, composição e design do cenário original — substituindo apenas o produto, família, bebê ou pet pela foto que você anexar.
          </p>
        </div>
        <div className="seas-team-strip">
          {TEAM_MEMBERS.map((member) => (
            <div key={member.name} className={`seas-agent-pill ${generatingSceneId ? 'is-working' : ''}`}>
              <span className="seas-agent-dot" />
              <div>
                <strong>{member.name}</strong>
                <small>{member.role}</small>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Step 1 + Step 2: Subject Selector & 1-File Upload */}
      <div className="seas-setup-grid">
        <div className="seas-card">
          <span className="seas-step-label">1. O QUE VOCÊ VAI COLOCAR NA CENA?</span>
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
            <span>Detalhe opcional para o time</span>
            <input
              className="ds-input"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Ex.: manter o rótulo bem legível, clima quente de fim de ano..."
            />
          </label>
        </div>

        <div className="seas-card">
          <span className="seas-step-label">2. ANEXE SUA FOTO</span>
          {uploadedPreview ? (
            <div className="seas-upload-preview">
              <img src={uploadedPreview} alt={uploadedName} />
              <div className="seas-upload-meta">
                <strong><CheckCircle2 size={14} /> Foto pronta para os cenários</strong>
                <span>{uploadedName}</span>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => {
                    setUploadedPreview('');
                    setUploadedBase64('');
                    setUploadedName('');
                  }}
                >
                  <X size={13} /> Trocar foto
                </button>
              </div>
            </div>
          ) : (
            <label
              className="seas-upload-drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileChange(e.dataTransfer.files?.[0]);
              }}
            >
              <Upload size={22} />
              <strong>Clique ou arraste sua foto aqui</strong>
              <span>PNG, JPG ou WebP · Produto, família, bebê ou pet</span>
              <input
                type="file"
                hidden
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </label>
          )}
        </div>
      </div>

      {errorMsg && <div className="ms-chat-error">{errorMsg}</div>}

      {/* Generated Results Gallery */}
      {generatedResults.length > 0 && (
        <section className="seas-results">
          <div className="seas-results-head">
            <h3>Suas criações prontas ({generatedResults.length})</h3>
          </div>
          <div className="seas-results-grid">
            {generatedResults.map((res) => (
              <div key={res.id} className="seas-result-card">
                <img src={res.imageUrl} alt={res.title} />
                <div className="seas-result-foot">
                  <strong>{res.title}</strong>
                  <a
                    href={res.imageUrl}
                    download={`clauthor-${res.id}.png`}
                    className="ds-btn ds-btn-primary ds-btn-sm"
                  >
                    <Download size={13} /> Baixar PNG
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Step 3: One-Click Seasonal & Example Scenarios */}
      <section className="seas-scenes">
        <div className="seas-scenes-head">
          <div>
            <span className="seas-step-label">3. CLIQUE EM UM CENÁRIO PARA GERAR</span>
            <h3>Cenários prontos e campanhas sazonais</h3>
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
            const busy = generatingSceneId === scene.id;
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
                    disabled={generatingSceneId !== null}
                    onClick={() => void handleGenerateOneClick(scene)}
                  >
                    {busy ? (
                      <><LoaderCircle size={13} className="ms-spinner" /> Aplicando no cenário…</>
                    ) : (
                      <><Wand2 size={13} /> Gerar com minha foto</>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
