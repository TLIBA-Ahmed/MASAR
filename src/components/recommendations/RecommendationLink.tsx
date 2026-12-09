import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useLocale } from '../../i18n';
import { centralRecommendationEngine } from '../../services/recommendations';

const RecommendationStudio = lazy(() => import('../../features/recommendations/Recommendations')
  .then((module) => ({ default: module.RecommendationStudio })));

/** Contextual assistance stays beside the active case instead of opening a separate workspace. */
export function RecommendationLink({
  contexts,
  caseId,
  activityId,
  workshopId,
}: {
  contexts: string[];
  caseId?: string;
  activityId?: string;
  workshopId?: string;
  children: ReactNode;
  className?: string;
}) {
  const { data, session } = useWorkspace();
  const { l, t } = useLocale();
  const [open, setOpen] = useState(false);
  if (!caseId) return null;
  const available = centralRecommendationEngine.availableContexts(data, session, caseId);
  const context = contexts.map((id) => available.find((item) => item.contextId === id)).find(Boolean);
  if (!context) return null;
  const folder = data.cases.find((item) => item.id === caseId);
  const params = new URLSearchParams();
  if (activityId) params.set('activity', activityId);
  if (workshopId && context.contextId === 'workshops') params.set('workshop', workshopId);
  return <details className="panel contextual-assistant" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{l('مساعد هذه الصفحة', 'Assistant de cette page')}</summary>
    {open && <Suspense fallback={<p role="status">{t('loading')}</p>}>
      <RecommendationStudio context={context} caseId={caseId} stage={folder?.stage ?? null} selectionParams={params} />
    </Suspense>}
  </details>;
}
