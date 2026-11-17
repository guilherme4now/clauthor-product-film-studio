
import type { InfluencerAnswers } from '@/lib/influencer-draft';
import { InfluencerImageField } from './influencer-image-field';
import { TextAreaField, TextField } from './influencer-fields';

interface Props {
  value: InfluencerAnswers;
  referencePath: string | null;
  onChange: (value: InfluencerAnswers) => void;
  onReferenceChange: (path: string | null) => void;
}

export function InfluencerProfileStep({ value, referencePath, onChange, onReferenceChange }: Props) {
  const set = <K extends keyof InfluencerAnswers>(key: K, fieldValue: InfluencerAnswers[K]) =>
    onChange({ ...value, [key]: fieldValue });

  return (
    <div className="infl-step">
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
