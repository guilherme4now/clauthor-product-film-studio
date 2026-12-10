export type RecommendationType =
  | 'optional_deployment'
  | 'strong_reference'
  | 'reference_only';

export type DeploymentType = 'cloud' | 'self_hosted' | 'both' | 'reference';

export type CompanySize = 'small' | 'medium' | 'large' | 'all';

export type RiskLevel = 'low' | 'medium' | 'high';

export type DeploymentReviewStatus =
  | 'pending_human_review'
  | 'in_review'
  | 'approved_for_plan'
  | 'rejected';

export interface RepositorySourceRecord {
  id: string;
  repository_id: string;
  source_url: string;
  source_type: 'github_repo' | 'official_docs' | 'license' | 'release' | 'architecture';
  source_title: string;
  source_excerpt: string;
  checked_at: string;
}

export interface RepositoryEvaluationRecord {
  id: string;
  repository_id: string;
  company_size: CompanySize;
  fit_score: number;
  recommendation: string;
  benefits: string[];
  risks: string[];
  operational_requirements: string[];
  license_notes: string;
  human_review_required: boolean;
  created_at: string;
  updated_at: string;
}

export interface RepositoryRecord {
  id: string;
  name: string;
  owner: string;
  github_url: string;
  category: string;
  description: string;
  recommended_for: string;
  company_size: CompanySize;
  deployment_type: DeploymentType;
  license: string;
  risk_level: RiskLevel;
  recommendation_type: RecommendationType;
  official_docs_url: string;
  stars: number;
  forks: number;
  latest_release: string;
  last_commit_at: string;
  last_synced_at: string;
  source_urls: string[];
  /** Optional metadata enriched during daily GitHub sync */
  archived?: boolean;
  stale_warning?: boolean;
  license_changed_warning?: boolean;
  human_review_required?: boolean;
  technical_requirements?: string[];
  integrations?: string[];
  has_api?: boolean;
  docs_quality_score?: number; // 1..10
  deployment_ease_score?: number; // 1..10
  operational_simplicity_score?: number; // 1..10
  created_at: string;
  updated_at: string;
}

export interface BriefingRepositoryRecord {
  id: string;
  repository_id: string;
  user_id: string;
  repository_name: string;
  category: string;
  github_url: string;
  justification: string;
  created_at: string;
}

export interface DeploymentReviewRecord {
  id: string;
  repository_id: string;
  user_id: string;
  company_size: CompanySize;
  business_case: string;
  data_sensitivity: 'low' | 'medium' | 'high';
  deployment_preference: DeploymentType;
  status: DeploymentReviewStatus;
  review_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SyncLogRecord {
  id: string;
  started_at: string;
  finished_at: string;
  status: 'success' | 'partial_error' | 'failed';
  synced_count: number;
  error_count: number;
  flagged_for_review: number;
  errors: Array<{ repository_id: string; message: string }>;
  notes: string;
}

export interface RankingBreakdownFactor {
  key: string;
  label: string;
  points: number;
  maxPoints: number;
  reason: string;
}

export interface ExplainableRankingResult {
  totalScore: number; // 0..100
  tier: 'Excelente aderência' | 'Alta aderência' | 'Boa referência' | 'Avaliar com cautela';
  factors: RankingBreakdownFactor[];
}

export interface RepositoryCatalogFilters {
  q?: string;
  category?: string;
  company_size?: CompanySize | 'any';
  deployment_type?: DeploymentType | 'any';
  risk_level?: RiskLevel | 'any';
  recommendation_type?: RecommendationType | 'any';
}
