/** Thin frontend client for the single authoritative backend recommendation engine. */
import { api } from './api';
import type { AppData, Bi, Case, SessionContext, Recommendation, RecommendationContext, Stage } from '../types';
export interface GeneratedRecommendations {
  status: string;
  recommendations: Recommendation[];
  limitations: string[];
  mode?: string;
  language?: 'ar' | 'fr';
  ranker?: string;
  draftJobs?: string[];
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
  activityDraftMode?: ActivityDraftMode | null;
  activityRanker?: string;
  activitySetup?: { context: RecommendationContext; goals: Case['goals']; materials: string[] };
}
export type ActivityDraftMode = 'demo' | 'gemma4' | 'manual';
export type ActivityDraftState = 'queued' | 'running' | 'ready' | 'stale' | 'failed' | 'model_unavailable';
export type ActivityDraftDecision = 'draft' | 'approved' | 'rejected';
interface ActivityArchiveSource {
  label: string;
  version: number;
  path: string;
}
export interface ActivityDraftVersion {
  version: number;
  status: ActivityDraftDecision;
  payload: {
    title: string;
    language: 'ar' | 'fr';
    category: string;
    steps: string[];
    duration: number;
    participants: number;
    conditions: string;
    adaptations: string;
    professional_notes: string;
    goal_skills: string[];
    materials: string[];
    missing_information?: string[];
    source: ActivityArchiveSource;
    related_activity?: { title: string; source: ActivityArchiveSource; step: string };
    guidance?: {
      preparation?: string;
      facilitation: string;
      adaptation: string;
      observation: string;
      closing?: string;
    };
  };
}
export interface ActivityProposalJob {
  id: string;
  candidateId: string;
  activityId: string;
  activityTitle?: Bi | null;
  canReview: boolean;
  status: ActivityDraftState;
  mode: ActivityDraftMode;
  versions: ActivityDraftVersion[];
}
export const activityProposalsPath = (caseId: string) =>
  `/cases/${encodeURIComponent(caseId)}/recommendations/activity-proposals`;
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
  requestActivityDraft(caseId: string, candidateId: string, manual = false, retry = false) {
    return api<{ jobId: string }>(activityProposalsPath(caseId), { candidateId, manual, retry });
  }
  reviewActivityDraft(caseId: string, jobId: string, review: {
    version: number;
    status: ActivityDraftDecision;
    notes: string;
    reason: string;
    steps?: string[];
  }) {
    return api(`${activityProposalsPath(caseId)}/${encodeURIComponent(jobId)}/review`, review);
  }
}
export const centralRecommendationEngine = new CentralRecommendationClient();
