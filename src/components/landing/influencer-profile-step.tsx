
import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { BookmarkCheck, Camera, Check, Download, LoaderCircle, Plus, Trash2, UserCheck } from 'lucide-react';
import type { InfluencerAnswers } from '@/lib/influencer-draft';
import { supabase } from '@/lib/supabase';
import { generateInfluencerPortrait } from '@/lib/studio/influencer-portrait.functions';
import { InfluencerImageField } from './influencer-image-field';
import { TextAreaField, TextField } from './influencer-fields';

type SavedInfluencer = {
  id: string;
  label: string;
  profile: InfluencerAnswers;
  referencePath: string | null;
};

const SAVED_INFLUENCERS_KEY = 'clauthor_saved_influencers_v1';

interface Props {
  value: InfluencerAnswers;
  referencePath: string | null;
  onChange: (value: InfluencerAnswers) => void;
  onReferenceChange: (path: string | null) => void;
  brandIdentity?: { name?: string; matches: boolean; busy: boolean; onSave: () => void; onRestore: () => void };
}

export function InfluencerProfileStep({ value, referencePath, onChange, onReferenceChange, brandIdentity }: Props) {
  const [savedList, setSavedList] = useState<SavedInfluencer[]>([]);
  const [savedNotice, setSavedNotice] = useState('');
  const runPortraitGen = useServerFn(generateInfluencerPortrait);
  const [portraitScene, setPortraitScene] = useState('');
  const [portraitLighting, setPortraitLighting] = useState('soft daylight');
  const [portraitFraming, setPortraitFraming] = useState('head-and-shoulders');
  const [portraitStyle, setPortraitStyle] = useState('editorial portrait');
  const [portraitDetail, setPortraitDetail] = useState('high');
  const [generatingPortrait, setGeneratingPortrait] = useState(false);
  const [portraitPreview, setPortraitPreview] = useState<string | null>(null);
  const [portraitError, setPortraitError] = useState('');
  const [applyingPortrait, setApplyingPortrait] = useState(false);

  useEffect(() => {
    if (brandIdentity) return;
    try {
      const raw = localStorage.getItem(SAVED_INFLUENCERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedInfluencer[];
        if (Array.isArray(parsed)) setSavedList(parsed);
      }
    } catch {
      // Ignore invalid localStorage payload
    }
  }, [Boolean(brandIdentity)]);

  const persistSaved = (next: SavedInfluencer[]) => {
    setSavedList(next);
    try {
      localStorage.setItem(SAVED_INFLUENCERS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleSaveCurrentInfluencer = () => {
    const label = value.name.trim() || `Influencer ${savedList.length + 1}`;
    const entry: SavedInfluencer = {
      id: `${Date.now()}`,
      label,
      profile: { ...value },
      referencePath,
    };
    const next = [entry, ...savedList.filter((item) => item.label.toLowerCase() !== label.toLowerCase())].slice(0, 10);
    persistSaved(next);
    setSavedNotice(`"${label}" salva! Você pode reutilizar o mesmo rosto e estilo em todos os próximos vídeos.`);
    setTimeout(() => setSavedNotice(''), 3500);
  };

  const handleApplySaved = (item: SavedInfluencer) => {
    onChange({ ...item.profile, aiNoticeAccepted: value.aiNoticeAccepted || item.profile.aiNoticeAccepted });
    onReferenceChange(item.referencePath);
    setSavedNotice(`Influencer "${item.label}" carregada com rosto e estilo fiéis.`);
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleRemoveSaved = (id: string) => {
    persistSaved(savedList.filter((item) => item.id !== id));
  };

  const set = <K extends keyof InfluencerAnswers>(key: K, fieldValue: InfluencerAnswers[K]) =>
    onChange({ ...value, [key]: fieldValue });

  return (
    <div className="infl-step">
      {brandIdentity ? (
        <div className="infl-saved-box">
          <div className="infl-saved-head">
            <div>
              <strong><UserCheck size={14} /> {brandIdentity.name ? `Influencer oficial · ${brandIdentity.name}` : 'Defina a influencer oficial da marca'}</strong>
              <p style={{fontSize:11,opacity:0.78}}>Salve nome, idade adulta, personalidade, idioma/sotaque, estilo de fala e uma foto autorizada. A referência e o perfil serão reutilizados nas novas campanhas; a voz sintetizada pode variar.</p>
              {brandIdentity.name && <p role="status">{brandIdentity.matches ? 'Identidade oficial aplicada' : 'Alterações ainda não aplicadas à identidade oficial'}</p>}
            </div>
          </div>
          <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
            {brandIdentity.name && !brandIdentity.matches && <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={brandIdentity.busy} onClick={brandIdentity.onRestore}>Restaurar identidade oficial</button>}
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={brandIdentity.busy || brandIdentity.matches} onClick={brandIdentity.onSave}>
              <BookmarkCheck size={13}/> {brandIdentity.matches ? 'Identidade oficial salva' : brandIdentity.name ? 'Salvar nova versão oficial' : 'Salvar identidade oficial'}
            </button>
          </div>
        </div>
      ) : <div className="infl-saved-box">
        <div className="infl-saved-head">
          <div>
            <strong style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <UserCheck size={14} /> Minha Influencer Fixa (Rosto Fiel)
            </strong>
            <p style={{ fontSize: 11, margin: '2px 0 0', opacity: 0.78 }}>
              Salve o perfil + foto de referência para manter sempre o mesmo rosto e estilo em novos vídeos.
            </p>
          </div>
          <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={handleSaveCurrentInfluencer}>
            <Plus size={13} /> Salvar influencer atual
          </button>
        </div>

        {savedList.length > 0 && (
          <div className="infl-saved-list">
            {savedList.map((item) => (
              <div key={item.id} className="infl-saved-chip">
                <button
                  type="button"
                  style={{ all: 'unset', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  onClick={() => handleApplySaved(item)}
                >
                  <BookmarkCheck size={12} />
                  <span>{item.label}</span>
                  {item.referencePath && <small style={{ opacity: 0.7 }}>· com rosto salvo</small>}
                </button>
                <button
                  type="button"
                  aria-label={`Remover ${item.label}`}
                  style={{ all: 'unset', cursor: 'pointer', display: 'inline-flex', opacity: 0.65 }}
                  onClick={() => handleRemoveSaved(item.id)}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        {savedNotice && <small style={{ color: '#6ee7b7', fontSize: 11.5 }}>{savedNotice}</small>}
      </div>}

      <p className="infl-step-intro">
        {brandIdentity ? 'Configure uma identidade única. Nome, idade, personalidade, idioma e estilo de fala são obrigatórios para salvar a embaixadora.' : 'Escolha apenas o direcionamento principal. Os agentes completam nome, idade, aparência e estilo com base no produto e no público.'}
      </p>

      <label className="time-exec-label" htmlFor="influencer-gender">
        <span>Perfil da influencer</span>
        <select id="influencer-gender" value={value.gender} onChange={(e) => set('gender', e.target.value as InfluencerAnswers['gender'])}>
          <option value="auto">Deixar os agentes escolherem</option>
          <option value="woman">Mulher</option>
          <option value="man">Homem</option>
        </select>
        <small className="infl-hint">A equipe escolhe a melhor identidade para combinar com o produto.</small>
      </label>

      <div className="infl-grid infl-quick-grid">
        <TextField label="Nome" value={value.name} onChange={(v) => set('name', v)} placeholder="Deixar os agentes criarem" maxLength={60} optional />
        <TextField label="Idade" value={value.age} onChange={(v) => set('age', v)} type="number" placeholder="Escolher automaticamente" maxLength={3} optional />
      </div>

      <details className="infl-advanced" open={brandIdentity ? true : undefined}>
        <summary>Personalizar aparência e jeito de falar <span>opcional</span></summary>
        <div className="infl-advanced-body">
          <div className="infl-grid">
            <TextField label="Olhos" value={value.eyes} onChange={(v) => set('eyes', v)} placeholder="Ex.: castanhos" optional />
            <TextField label="Cabelo" value={value.hair} onChange={(v) => set('hair', v)} placeholder="Ex.: cacheado, castanho" optional />
            <TextField label="Tom de pele" value={value.skinTone} onChange={(v) => set('skinTone', v)} placeholder="Ex.: morena clara" optional />
            <TextField label="Porte físico" value={value.bodyType} onChange={(v) => set('bodyType', v)} placeholder="Ex.: esportiva" optional />
          </div>
          <TextField label="Aparência" value={value.appearance} onChange={(v) => set('appearance', v)} placeholder="Ex.: estilo natural, sorriso largo" optional />
          <TextField label="Roupas" value={value.clothing} onChange={(v) => set('clothing', v)} placeholder="Ex.: looks casuais em tons neutros" optional />
          <TextField label="Personalidade" value={value.personality} onChange={(v) => set('personality', v)} placeholder="Ex.: animada, direta, acolhedora" optional />
          <TextField label="Idioma e sotaque" value={value.languageAccent} onChange={(v) => set('languageAccent', v)} placeholder="Português do Brasil" optional />
          <TextField label="Estilo de fala" value={value.speechStyle} onChange={(v) => set('speechStyle', v)} placeholder="Ex.: informal, frases curtas" optional />
          <TextAreaField label="Detalhes adicionais" value={value.extraDetails} onChange={(v) => set('extraDetails', v)} placeholder="Qualquer outro detalhe da personagem" optional />
        </div>
      </details>

      <InfluencerImageField
        kind="reference"
        label="Imagem de referência"
        hint="Enviar imagem de referência (PNG, JPG ou WebP)"
        path={referencePath}
        onChange={(path) => {
          onReferenceChange(path);
          if (path !== referencePath) set('realPersonAuthorized', false);
        }}
      />

      <div className="infl-saved-box" style={{ gap: 10 }}>
        <div className="infl-saved-head">
          <div>
            <strong style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Camera size={14} /> Foto hiper-realista da Influencer (85mm)
            </strong>
            <p style={{ fontSize: 11, margin: '2px 0 0', opacity: 0.78 }}>
              {referencePath
                ? 'Preserva rigorosamente o rosto, pele e identidade da imagem enviada.'
                : 'Modo automático: gera uma influencer realista com poros sutis, olhar natural e iluminação fotográfica.'}
            </p>
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            disabled={generatingPortrait}
            onClick={async () => {
              if (referencePath && !value.realPersonAuthorized) { setPortraitError('Confirme a autorização da foto de referência antes de gerar.'); return; }
              setGeneratingPortrait(true);
              setPortraitError('');
              try {
                let referenceImageDataUrl: string | undefined;
                if (referencePath) {
                  const { data: blob } = await supabase.storage.from('squad-attachments').download(referencePath);
                  if (!blob) throw new Error('Não foi possível carregar a foto de referência.');
                  if (blob) {
                    referenceImageDataUrl = await new Promise<string>((resolve, reject) => {
                      const reader = new FileReader();
                      reader.onload = () => resolve(String(reader.result || ''));
                      reader.onerror = () => reject(new Error('Falha ao ler imagem de referência.'));
                      reader.readAsDataURL(blob);
                    });
                  }
                }
                const personaParts = [
                  value.gender === 'woman' ? 'mulher adulta' : value.gender === 'man' ? 'homem adulto' : 'criador(a) adulto(a) natural',
                  value.age ? `${value.age} anos` : '',
                  value.skinTone ? `tom de pele ${value.skinTone}` : '',
                  value.hair ? `cabelo ${value.hair}` : '',
                  value.eyes ? `olhos ${value.eyes}` : '',
                  value.appearance || '',
                  value.clothing ? `vestindo ${value.clothing}` : '',
                  value.extraDetails || '',
                ].filter(Boolean);
                const res = await runPortraitGen({
                  data: {
                    referenceImageDataUrl,
                    personaDescription: personaParts.join(', ').slice(0,800) || undefined,
                    scene: portraitScene.trim() || undefined,
                    lighting: portraitLighting,
                    cameraFraming: portraitFraming,
                    imageStyle: portraitStyle,
                    detailLevel: portraitDetail,
                    aspectRatio: '4:5',
                  },
                });
                if (!res.ok) {
                  setPortraitError(res.error);
                  return;
                }
                setPortraitPreview(res.image);
              } catch (err) {
                setPortraitError(err instanceof Error ? err.message : 'Não foi possível gerar a foto agora.');
              } finally {
                setGeneratingPortrait(false);
              }
            }}
          >
            {generatingPortrait ? <><LoaderCircle size={13} className="ms-spinner" /> Gerando…</> : <><Camera size={13} /> Gerar foto realista</>}
          </button>
        </div>

        <details className="infl-advanced" style={{ marginTop: 2 }}>
          <summary>Ajustar cenário, luz e lente <span>opcional</span></summary>
          <div className="infl-advanced-body">
            <TextField
              label="Cenário / roupa / estilo"
              value={portraitScene}
              onChange={setPortraitScene}
              placeholder={referencePath ? 'Deixe vazio para preservar a foto enviada' : 'Ex.: quarto iluminado, café moderno ou estúdio clean'}
              optional
            />
            <div className="infl-grid">
              <label className="time-exec-label">
                <span>Iluminação</span>
                <select value={portraitLighting} onChange={(e) => setPortraitLighting(e.target.value)}>
                  <option value="soft daylight">Luz natural suave (soft daylight)</option>
                  <option value="golden hour">Golden hour</option>
                  <option value="studio softbox">Estúdio softbox</option>
                  <option value="window natural light">Luz natural de janela</option>
                  <option value="warm indoor ambient">Ambiente interno acolhedor</option>
                </select>
              </label>
              <label className="time-exec-label">
                <span>Enquadramento</span>
                <select value={portraitFraming} onChange={(e) => setPortraitFraming(e.target.value)}>
                  <option value="head-and-shoulders">Rosto e ombros</option>
                  <option value="close-up">Close-up</option>
                  <option value="medium portrait">Plano médio</option>
                  <option value="full body">Corpo inteiro</option>
                </select>
              </label>
              <label className="time-exec-label">
                <span>Estilo fotográfico</span>
                <select value={portraitStyle} onChange={(e) => setPortraitStyle(e.target.value)}>
                  <option value="editorial portrait">Retrato editorial</option>
                  <option value="lifestyle photo">Foto lifestyle</option>
                  <option value="beauty campaign">Campanha de beleza</option>
                  <option value="candid selfie">Selfie natural</option>
                </select>
              </label>
              <label className="time-exec-label">
                <span>Nível de detalhe</span>
                <select value={portraitDetail} onChange={(e) => setPortraitDetail(e.target.value)}>
                  <option value="high">Alto (recomendado)</option>
                  <option value="natural">Natural</option>
                  <option value="extreme but realistic">Extremo mas realista</option>
                </select>
              </label>
            </div>
          </div>
        </details>

        {portraitError && <small style={{ color: 'var(--signal)', fontSize: 11.5 }}>{portraitError}</small>}

        {portraitPreview && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
            <img
              src={portraitPreview}
              alt="Prévia hiper-realista da apresentadora virtual"
              style={{ width: '100%', maxWidth: 280, borderRadius: 14, border: '1px solid var(--border)', objectFit: 'cover' }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={applyingPortrait}
                onClick={async () => {
                  setApplyingPortrait(true);
                  setPortraitError('');
                  try {
                    const { data: sessionData } = await supabase.auth.getSession();
                    const userId = sessionData.session?.user?.id;
                    if (!userId) throw new Error('Faça login para salvar a foto da influencer.');
                    const blob = await (await fetch(portraitPreview)).blob();
                    const ext = blob.type === 'image/png' ? 'png' : 'jpg';
                    const storagePath = `${userId}/influencer-ref-${Date.now()}.${ext}`;
                    const { error: uploadErr } = await supabase.storage
                      .from('squad-attachments')
                      .upload(storagePath, blob, { contentType: blob.type || 'image/png', upsert: false });
                    if (uploadErr) throw new Error('Não foi possível salvar a foto gerada.');
                    onReferenceChange(storagePath);
                    set('realPersonAuthorized', true);
                    setSavedNotice('Foto hiper-realista definida como rosto oficial da Influencer!');
                    setTimeout(() => setSavedNotice(''), 3500);
                  } catch (err) {
                    setPortraitError(err instanceof Error ? err.message : 'Erro ao aplicar foto.');
                  } finally {
                    setApplyingPortrait(false);
                  }
                }}
              >
                {applyingPortrait ? <LoaderCircle size={12} className="ms-spinner" /> : <Check size={12} />} {brandIdentity ? 'Usar esta foto como referência' : 'Usar como rosto oficial'}
              </button>
              <a
                href={portraitPreview}
                download="influencer-ia-clauthor.png"
                className="ds-btn ds-btn-secondary ds-btn-sm"
              >
                <Download size={12} /> Baixar foto
              </a>
            </div>
          </div>
        )}
      </div>

      {referencePath && (
        <label className="infl-check">
          <input type="checkbox" checked={value.realPersonAuthorized} onChange={(e) => set('realPersonAuthorized', e.target.checked)} />
          <span>Confirmo que tenho autorização da pessoa da foto para usar a imagem. Não é permitido usar imagens de pessoas reais ou figuras públicas sem consentimento.</span>
        </label>
      )}

      <label className="infl-check">
        <input type="checkbox" checked={value.aiNoticeAccepted} onChange={(e) => set('aiNoticeAccepted', e.target.checked)} />
        <span>Entendo que a influencer e os vídeos são gerados por inteligência artificial.</span>
      </label>
    </div>
  );
}
