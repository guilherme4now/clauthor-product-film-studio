
import { useEffect, useState } from 'react';
import { BookmarkCheck, Plus, Trash2, UserCheck } from 'lucide-react';
import type { InfluencerAnswers } from '@/lib/influencer-draft';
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
}

export function InfluencerProfileStep({ value, referencePath, onChange, onReferenceChange }: Props) {
  const [savedList, setSavedList] = useState<SavedInfluencer[]>([]);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_INFLUENCERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedInfluencer[];
        if (Array.isArray(parsed)) setSavedList(parsed);
      }
    } catch {
      // Ignore invalid localStorage payload
    }
  }, []);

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
      <div className="infl-saved-box">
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
      </div>

      <p className="infl-step-intro">
        Escolha apenas o direcionamento principal. Os agentes completam nome, idade, aparência e estilo com base no produto e no público.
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

      <details className="infl-advanced">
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
          if (!path) set('realPersonAuthorized', false);
        }}
      />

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
