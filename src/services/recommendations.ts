/** Thin frontend client for the single authoritative backend recommendation engine. */
import { api } from './api';
import type { AppData, Bi, SessionContext, Recommendation, Stage } from '../types';
export interface GeneratedRecommendations {
  status: string;
  recommendations: Recommendation[];
  limitations: string[];
  mode?: string;
}
export type RecommendationReview = 'ACCEPTED' | 'MODIFIED' | 'REJECTED' | 'DEFERRED';

interface StageSource {
  id: string;
  label: Bi;
  path: string;
  version?: number;
}
interface StageSuggestionBase {
  id: string;
  title: Bi;
  summary: Bi;
  path: string;
  stage: Stage;
  sources: StageSource[];
}
export interface DocumentarySuggestion extends StageSuggestionBase {
  key: string;
  category: 'documentary' | 'schedule' | 'history';
  action:
    | 'check_document'
    | 'review_document'
    | 'historical_form'
    | 'consult_schedule'
    | 'consult_history';
  review: RecommendationReview | null;
  date?: string;
  versionId?: string | null;
}
export interface StageResourceSuggestion extends StageSuggestionBase {
  category: 'activity' | 'resource';
  action: 'consult_resource';
  contextId: string;
  goals: Bi[];
  duration?: number | null;
  materials: string[];
}
export interface StageRecommendations {
  stage: Stage;
  title: Bi;
  status: 'completed' | 'abstained';
  mode: 'deterministic';
  fingerprint: string;
  contextIds: string[];
  suggestions: DocumentarySuggestion[];
  resources: StageResourceSuggestion[];
  runId: string | null;
  historyOnly: boolean;
}
export const stageRecommendationsPath = (caseId: string, stage: Stage) =>
  `/cases/${encodeURIComponent(caseId)}/recommendations/stages/${stage}`;

class CentralRecommendationClient {
  availableContexts(data: AppData, user: SessionContext | null, caseId?: string) {
    if (user?.authority !== 'server' || !data.backend) return [];
    return caseId
      ? (data.backend.templates[caseId] ?? [])
      : [
          ...new Map(
            Object.values(data.backend.templates)
              .flat()
              .map((c) => [c.contextId, c]),
          ).values(),
        ];
  }
  generate(input: unknown, signal?: AbortSignal) {
    return api<GeneratedRecommendations>('/recommendations/generate', input, { signal });
  }
  generateStage(caseId: string, stage: Stage, fingerprint: string) {
    return api<StageRecommendations>(stageRecommendationsPath(caseId, stage), { fingerprint });
  }
  feedback(id: string, status: RecommendationReview, reason: string) {
    return api(`/recommendations/${encodeURIComponent(id)}/feedback`, { status, reason });
  }
}
export const centralRecommendationEngine = new CentralRecommendationClient();
