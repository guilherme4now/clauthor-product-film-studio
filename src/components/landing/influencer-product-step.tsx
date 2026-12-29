import { useState } from 'react';

import { ArrowDown, CheckCircle2 } from 'lucide-react';
import type { ProductAnswers } from '@/lib/influencer-draft';
import { InfluencerImageField, type ImagePreviewStatus } from './influencer-image-field';
import { TextAreaField, TextField } from './influencer-fields';

interface Props {
  value: ProductAnswers;
  imagePath: string | null;
  onChange: (value: ProductAnswers) => void;
  onImageChange: (path: string | null) => void;
  emphasizeUpload?: boolean;
}

export function InfluencerProductStep({ value, imagePath, onChange, onImageChange, emphasizeUpload = false }: Props) {
  const [previewStatus, setPreviewStatus] = useState<ImagePreviewStatus>('empty');
  const set = <K extends keyof ProductAnswers>(key: K, fieldValue: ProductAnswers[K]) =>
    onChange({ ...value, [key]: fieldValue });

  const imageField = (
    <InfluencerImageField
      kind="product"
      label="Foto real do produto"
      hint="Clique para enviar a foto do seu produto · PNG, JPG ou WebP"
      path={imagePath}
      onChange={onImageChange}
      onStatusChange={setPreviewStatus}
      required
    />
  );

  const requiredFields = (
    <>
      <TextField label="Nome do produto" value={value.name} onChange={(v) => set('name', v)} placeholder="Ex.: Sérum facial hidratante" />
      <TextAreaField label="Descrição" value={value.description} onChange={(v) => set('description', v)} placeholder="O que é, para que serve e como é usado" />
    </>
  );

  const optionalFields = (
    <>
      <TextField label="Preço" value={value.price} onChange={(v) => set('price', v)} placeholder="Ex.: R$ 89,90" optional maxLength={40} />
      <TextField label="Público-alvo" value={value.targetAudience} onChange={(v) => set('targetAudience', v)} placeholder="Quem compra este produto" optional />
      <TextAreaField label="Diferenciais" value={value.differentiators} onChange={(v) => set('differentiators', v)} placeholder="O que o torna diferente" optional />
      <TextAreaField label="Benefícios comprováveis" value={value.provableBenefits} onChange={(v) => set('provableBenefits', v)} placeholder="Somente o que você consegue comprovar" optional />
      <TextField label="Link de venda" value={value.salesLink} onChange={(v) => set('salesLink', v)} placeholder="https://" type="url" optional />
      <TextField label="Chamada para ação" value={value.callToAction} onChange={(v) => set('callToAction', v)} placeholder="Ex.: Compre pelo link da bio" optional />
    </>
  );

  const confirmation = (
    <label className="infl-check">
      <input type="checkbox" checked={value.confirmed} onChange={(e) => set('confirmed', e.target.checked)} />
      <span>Confirmo que estas informações estão corretas e que posso usá-las no roteiro.</span>
    </label>
  );

  if (emphasizeUpload) {
    return (
      <div className="infl-step infl-product-step is-upload-first">
        <div className="infl-product-upload-heading">
          <span>PRIMEIRO PASSO</span>
          <h3>Mostre o produto para o time</h3>
          <p>Envie uma foto nítida da embalagem. Ela será a referência visual para preservar seu produto no vídeo.</p>
        </div>
        {!imagePath ? (
          <div className="infl-upload-coachmark" role="note">
            <span>Suba a imagem do produto aqui</span>
            <ArrowDown size={14} className="infl-upload-coachmark-arrow" />
          </div>
        ) : previewStatus === 'ready' ? (
          <div className="infl-upload-ready-pill">
            <CheckCircle2 size={13} />
            <span>Foto carregada! Agora preencha nome, descrição e marque Confirmo abaixo.</span>
          </div>
        ) : null}
        <div className="infl-product-upload-primary">{imageField}</div>
        <div className="infl-product-required-fields">{requiredFields}</div>
        <details className="infl-advanced infl-product-details">
          <summary>Adicionar preço, público, diferenciais e link de venda <span>opcional</span></summary>
          <div className="infl-advanced-body">{optionalFields}</div>
        </details>
        {confirmation}
      </div>
    );
  }

  return (
    <div className="infl-step">
      <p className="infl-step-intro">
        Conte o que a influencer vai apresentar. Use apenas informações reais: a IA organiza o que você preencher e
        não cria preços, benefícios, garantias ou resultados.
      </p>
      {requiredFields}
      {optionalFields}
      {imageField}
      {confirmation}
    </div>
  );
}
