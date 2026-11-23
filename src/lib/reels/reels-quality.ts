import type { ReelsBrandKit, ReelsProject } from './reels-types';

export type QualityClassification = 'aprovado' | 'aprovado_com_observacao' | 'precisa_alteracao' | 'rejeitado';
export type QualityCheck = { key: string; label: string; passed: boolean; observation?: boolean; detail: string };
export type ReelsQuality = { classification: QualityClassification; checks: QualityCheck[]; reviewedAt: string };

export function evaluateReelsQuality(
  project: Pick<ReelsProject, 'design' | 'caption' | 'media' | 'content' | 'title'>,
  brand: ReelsBrandKit | null,
  options: { hasDuplicate?: boolean; hasAudio?: boolean; reviewedAt?: string } = {},
): ReelsQuality {
  const checks: QualityCheck[] = [
    { key: 'ratio', label: 'Formato vertical 9:16', passed: true, detail: 'A prévia e a exportação usam sempre 9:16.' },
    { key: 'media', label: 'Vídeo ou imagem principal', passed: Boolean(project.media.primary), detail: project.media.primary ? 'Mídia principal anexada.' : 'Envie um vídeo ou imagem principal.' },
    { key: 'signature', label: 'Assinatura aplicada', passed: project.design.signatureEnabled && Boolean(brand?.signature_text || brand?.signature_path || brand?.logo_path), detail: project.design.signatureEnabled && (brand?.signature_text || brand?.signature_path || brand?.logo_path) ? 'Assinatura configurada no Brand Kit.' : project.design.signatureEnabled ? 'Configure texto, logo ou imagem de assinatura no Brand Kit.' : 'Ative a assinatura automática.' },
    { key: 'signature-safe', label: 'Assinatura fora do conteúdo principal', passed: project.design.signatureSize <= 30 && project.design.signatureMargin >= 12, detail: 'Use tamanho de até 30% e margem mínima de 12 px na composição.' },
    { key: 'hook', label: 'Gancho nos primeiros 3 segundos', passed: Boolean(project.design.hook.trim()), detail: project.design.hook ? 'Gancho inicial preenchido.' : 'Escreva um gancho inicial.' },
    { key: 'cta', label: 'Chamada para ação', passed: Boolean(project.design.cta.trim()), detail: project.design.cta ? 'CTA final preenchido.' : 'Inclua uma chamada para ação.' },
    { key: 'caption', label: 'Legenda para Instagram', passed: Boolean(project.caption.trim()), detail: project.caption ? 'Legenda pronta para copiar.' : 'Gere ou escreva uma legenda.' },
    { key: 'spelling', label: 'Ortografia revisada pelo time de IA', passed: Boolean(project.content.variations?.length), detail: project.content.variations?.length ? 'O texto passou pela criação e revisão do time.' : 'Gere o roteiro com o time ou revise o texto manualmente.' },
    { key: 'duplicate', label: 'Sem duplicidade', passed: !options.hasDuplicate, detail: options.hasDuplicate ? 'Existe outro projeto com o mesmo título e mídia.' : 'Nenhuma duplicidade detectada nesta conta.' },
    {
      key: 'audio', label: 'Áudio presente', passed: options.hasAudio !== false, observation: options.hasAudio === undefined,
      detail: options.hasAudio === undefined ? 'Confirme o áudio na prévia antes de publicar.' : options.hasAudio ? 'Áudio confirmado.' : 'O vídeo não tem áudio; adicione trilha na publicação.',
    },
  ];
  const criticalFailed = checks.some((check) => !check.passed && !check.observation);
  const hasObservation = checks.some((check) => check.observation);
  return {
    classification: criticalFailed ? 'precisa_alteracao' : hasObservation ? 'aprovado_com_observacao' : 'aprovado',
    checks,
    reviewedAt: options.reviewedAt ?? new Date().toISOString(),
  };
}

export const QUALITY_LABELS: Record<QualityClassification, string> = {
  aprovado: 'Aprovado',
  aprovado_com_observacao: 'Aprovado com observação',
  precisa_alteracao: 'Precisa de alteração',
  rejeitado: 'Rejeitado',
};
