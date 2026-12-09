import { lazy, Suspense } from 'react';
import { useLocale } from '../../i18n';
import { useAppStore } from '../../stores/app';
import type { Case, Stage } from '../../types';
import { useStageRecommendations } from './StageContextualRecommendations';

const RecommendationStudio = lazy(() => import('./Recommendations')
  .then((module) => ({ default: module.RecommendationStudio })));

const contextsByTab: Record<string, string[]> = {
  social: ['social-coordination'],
  educational: ['educational-resources'],
  project: ['educational-project'],
  interventions: ['social-intervention'],
  activities: ['workshops'],
  groups: ['workshops'],
  documents: ['administrative-followup'],
};

export function hasCaseRecommendationTab(tab: string, stage: Stage) {
  if (stage >= 4 || (!contextsByTab[tab] && tab !== 'multidisciplinary')) return false;
  if (['project', 'interventions', 'activities', 'groups', 'educational'].includes(tab)) return stage === 3;
  if (tab === 'multidisciplinary') return stage >= 2;
  return true;
}

export function CaseRecommendationAside({ folder, tab }: { folder: Case; tab: string }) {
  const { l, t } = useLocale();
  const templates = useAppStore((state) => state.data.backend?.templates[folder.id]);
  const permitted = folder.status === 'active' && hasCaseRecommendationTab(tab, folder.stage);
  const stageState = useStageRecommendations(folder.id, permitted ? folder.stage : null);
  const preferred = tab === 'multidisciplinary'
    ? folder.stage === 3 ? ['professional-resources'] : ['social-coordination']
    : tab === 'social' && folder.stage === 3 ? ['social-intervention'] : contextsByTab[tab];
  const context = permitted && !stageState.data?.historyOnly
    ? preferred?.map((id) => templates?.find((item) => item.contextId === id
      && stageState.data?.contextIds.includes(id))).find(Boolean)
    : undefined;
  if (!context) return null;
  return <aside className="case-recommendation-aside">
    <details className="panel contextual-assistant" open>
      <summary>{l('مساعد هذه الصفحة', 'Assistant de cette page')} · {l(context.labelAr, context.labelFr)}</summary>
      <Suspense fallback={<p role="status">{t('loading')}</p>}>
        <RecommendationStudio key={`${folder.id}:${folder.stage}:${tab}:${context.contextId}:${folder.roadmapVersion}`}
          caseId={folder.id} context={context} stage={folder.stage} inline
          activitySetup={stageState.data?.activitySetup} />
      </Suspense>
    </details>
  </aside>;
}
