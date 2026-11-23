
import type { ProductAnswers } from '@/lib/influencer-draft';
import { InfluencerImageField } from './influencer-image-field';
import { TextAreaField, TextField } from './influencer-fields';

interface Props {
  value: ProductAnswers;
  imagePath: string | null;
  onChange: (value: ProductAnswers) => void;
  onImageChange: (path: string | null) => void;
}

export function InfluencerProductStep({ value, imagePath, onChange, onImageChange }: Props) {
  const set = <K extends keyof ProductAnswers>(key: K, fieldValue: ProductAnswers[K]) =>
    onChange({ ...value, [key]: fieldValue });

  return (
    <div className="infl-step">
      <p className="infl-step-intro">
        Conte o que a influencer vai apresentar. Use apenas informações reais: a IA organiza o que você preencher e
        não cria preços, benefícios, garantias ou resultados.
      </p>

      <TextField label="Nome do produto" value={value.name} onChange={(v) => set('name', v)} placeholder="Ex.: Sérum facial hidratante" />
      <TextAreaField label="Descrição" value={value.description} onChange={(v) => set('description', v)} placeholder="O que é, para que serve e como é usado" />
      <TextField label="Preço" value={value.price} onChange={(v) => set('price', v)} placeholder="Ex.: R$ 89,90" optional maxLength={40} />
      <TextField label="Público-alvo" value={value.targetAudience} onChange={(v) => set('targetAudience', v)} placeholder="Quem compra este produto" optional />
      <TextAreaField label="Diferenciais" value={value.differentiators} onChange={(v) => set('differentiators', v)} placeholder="O que o torna diferente" optional />
      <TextAreaField label="Benefícios comprováveis" value={value.provableBenefits} onChange={(v) => set('provableBenefits', v)} placeholder="Somente o que você consegue comprovar" optional />
      <TextField label="Link de venda" value={value.salesLink} onChange={(v) => set('salesLink', v)} placeholder="https://" type="url" optional />
      <TextField label="Chamada para ação" value={value.callToAction} onChange={(v) => set('callToAction', v)} placeholder="Ex.: Compre pelo link da bio" optional />

      <InfluencerImageField
        kind="product"
        label="Foto real do produto"
        hint="Enviar foto nítida da embalagem (PNG, JPG ou WebP)"
        path={imagePath}
        onChange={onImageChange}
        required
      />

      <label className="infl-check">
        <input type="checkbox" checked={value.confirmed} onChange={(e) => set('confirmed', e.target.checked)} />
        <span>Confirmo que estas informações estão corretas e que posso usá-las no roteiro.</span>
      </label>
    </div>
  );
}
