import type {
  CompanySize,
  ExplainableRankingResult,
  RankingBreakdownFactor,
  RepositoryRecord,
} from './catalog-types';

export interface RankingContext {
  targetCompanySize?: CompanySize | 'any';
  useCaseQuery?: string;
  now?: Date;
}

const PERMISSIVE_LICENSES = ['MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC'];

/**
 * Pure, explainable ranking function for recommended repositories.
 * Evaluates 10 operational, governance, and architectural criteria — NEVER stars/forks alone.
 */
export function computeExplainableRepositoryRanking(
  repo: RepositoryRecord,
  ctx: RankingContext = {},
): ExplainableRankingResult {
  const now = ctx.now ?? new Date();
  const factors: RankingBreakdownFactor[] = [];

  // 1. Adequação ao caso de uso (0..14)
  const query = (ctx.useCaseQuery ?? '').trim().toLowerCase();
  let useCasePoints = 11;
  let useCaseReason = 'Caso de uso corporativo bem definido e validado.';
  if (query) {
    const haystack = `${repo.name} ${repo.category} ${repo.description} ${repo.recommended_for}`.toLowerCase();
    const tokens = query.split(/\s+/).filter((t) => t.length >= 2);
    const hits = tokens.filter((t) => haystack.includes(t)).length;
    if (hits > 0) {
      useCasePoints = Math.min(14, 10 + hits * 2);
      useCaseReason = `Alinhamento direto com os termos buscados (${hits}/${tokens.length}).`;
    } else {
      useCasePoints = 6;
      useCaseReason = 'Aderência indireta ao termo buscado.';
    }
  }
  factors.push({
    key: 'use_case_fit',
    label: 'Adequação ao caso de uso',
    points: useCasePoints,
    maxPoints: 14,
    reason: useCaseReason,
  });

  // 2. Porte da empresa (0..12)
  const targetSize = ctx.targetCompanySize && ctx.targetCompanySize !== 'any' ? ctx.targetCompanySize : 'all';
  let sizePoints = 10;
  let sizeReason = 'Atende múltiplos portes de empresa.';
  if (targetSize === 'all' || repo.company_size === 'all') {
    sizePoints = 12;
    sizeReason = 'Escalável para pequenas, médias e grandes empresas.';
  } else if (repo.company_size === targetSize) {
    sizePoints = 12;
    sizeReason = `Indicação direta para empresas de porte ${targetSize}.`;
  } else {
    sizePoints = 6;
    sizeReason = `Indicado primariamente para porte ${repo.company_size}; requer validação para ${targetSize}.`;
  }
  factors.push({
    key: 'company_size_fit',
    label: 'Porte da empresa',
    points: sizePoints,
    maxPoints: 12,
    reason: sizeReason,
  });

  // 3. Facilidade de implantação (0..10)
  const easeRaw = Math.max(1, Math.min(10, repo.deployment_ease_score ?? 7));
  factors.push({
    key: 'deployment_ease',
    label: 'Facilidade de implantação',
    points: easeRaw,
    maxPoints: 10,
    reason:
      easeRaw >= 8
        ? 'Setup enxuto e bem padronizado.'
        : easeRaw >= 6
          ? 'Implantação moderada com pré-requisitos claros.'
          : 'Exige planejamento de infraestrutura dedicada.',
  });

  // 4. Qualidade da documentação (0..10)
  const docsRaw = Math.max(1, Math.min(10, repo.docs_quality_score ?? 8));
  factors.push({
    key: 'docs_quality',
    label: 'Qualidade da documentação',
    points: docsRaw,
    maxPoints: 10,
    reason: repo.official_docs_url
      ? 'Documentação oficial estruturada com guias e referências.'
      : 'Documentação básica; validar antes de adotar.',
  });

  // 5. Atividade recente (0..10)
  const lastCommitMs = new Date(repo.last_commit_at).getTime();
  const daysSinceCommit = Number.isFinite(lastCommitMs)
    ? Math.max(0, Math.floor((now.getTime() - lastCommitMs) / 86_400_000))
    : 365;
  let activityPoints = 10;
  let activityReason = `Manutenção ativa (último commit há ${daysSinceCommit} dias).`;
  if (repo.archived) {
    activityPoints = 0;
    activityReason = 'Repositório arquivado no GitHub — requer revisão humana.';
  } else if (daysSinceCommit > 180) {
    activityPoints = 3;
    activityReason = `Sem atualização recente (${daysSinceCommit} dias) — sinalizado para revisão.`;
  } else if (daysSinceCommit > 90) {
    activityPoints = 7;
    activityReason = `Atividade moderada (${daysSinceCommit} dias desde o último commit).`;
  }
  factors.push({
    key: 'recent_activity',
    label: 'Atividade recente',
    points: activityPoints,
    maxPoints: 10,
    reason: activityReason,
  });

  // 6. Disponibilidade de API (0..10)
  const hasApi = repo.has_api !== false;
  factors.push({
    key: 'api_availability',
    label: 'Disponibilidade de API',
    points: hasApi ? 10 : 4,
    maxPoints: 10,
    reason: hasApi
      ? 'API REST/GraphQL oficial disponível para integração segura.'
      : 'Integrações limitadas via API.',
  });

  // 7. Disponibilidade de Cloud (0..8)
  const cloudPoints =
    repo.deployment_type === 'both' || repo.deployment_type === 'cloud'
      ? 8
      : repo.deployment_type === 'self_hosted'
        ? 5
        : 4;
  factors.push({
    key: 'cloud_availability',
    label: 'Disponibilidade de Cloud',
    points: cloudPoints,
    maxPoints: 8,
    reason:
      repo.deployment_type === 'both'
        ? 'Oferece Cloud gerenciado e opção self-hosted.'
        : repo.deployment_type === 'cloud'
          ? 'Disponível em Cloud gerenciado.'
          : 'Operação primariamente self-hosted ou referência.',
  });

  // 8. Nível de risco (0..10)
  const riskPoints = repo.risk_level === 'low' ? 10 : repo.risk_level === 'medium' ? 6 : 2;
  factors.push({
    key: 'risk_level',
    label: 'Nível de risco',
    points: riskPoints,
    maxPoints: 10,
    reason:
      repo.risk_level === 'low'
        ? 'Baixo risco operacional e maturidade comprovada.'
        : repo.risk_level === 'medium'
          ? 'Risco moderado: validar governança, backup e segurança.'
          : 'Risco elevado: exige aprovação técnica rigorosa antes de qualquer adoção.',
  });

  // 9. Complexidade operacional (0..8)
  const simplicityPoints = Math.max(1, Math.min(8, repo.operational_simplicity_score ?? 6));
  factors.push({
    key: 'operational_complexity',
    label: 'Simplicidade operacional',
    points: simplicityPoints,
    maxPoints: 8,
    reason:
      simplicityPoints >= 7
        ? 'Baixa sobrecarga de manutenção contínua.'
        : simplicityPoints >= 5
          ? 'Complexidade operacional moderada (monitoramento e atualizações).'
          : 'Alta complexidade operacional — recomendado com equipe dedicada.',
  });

  // 10. Restrições da licença (0..8)
  const cleanLicense = (repo.license || '').trim();
  const isPermissive = PERMISSIVE_LICENSES.some((l) =>
    cleanLicense.toUpperCase().includes(l.toUpperCase()),
  );
  const licensePoints = repo.license_changed_warning ? 2 : isPermissive ? 8 : 5;
  factors.push({
    key: 'license_restrictions',
    label: 'Clareza e restrições da licença',
    points: licensePoints,
    maxPoints: 8,
    reason: repo.license_changed_warning
      ? `Alteração de licença detectada (${cleanLicense}) — revisão jurídica/humana obrigatória.`
      : isPermissive
        ? `Licença permissiva (${cleanLicense}) com baixo atrito comercial.`
        : `Licença ${cleanLicense}: verificar cláusulas de uso comercial e redistribuição.`,
  });

  const totalScore = Math.max(
    0,
    Math.min(100, factors.reduce((sum, f) => sum + f.points, 0)),
  );

  const tier: ExplainableRankingResult['tier'] =
    totalScore >= 85
      ? 'Excelente aderência'
      : totalScore >= 72
        ? 'Alta aderência'
        : totalScore >= 58
          ? 'Boa referência'
          : 'Avaliar com cautela';

  return { totalScore, tier, factors };
}
