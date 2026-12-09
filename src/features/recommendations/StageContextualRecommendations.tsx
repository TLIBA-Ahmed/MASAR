import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Empty, Field, Modal, useToast } from '../../components/ui';
import { materialLabels } from '../../config/workflow';
import { useLocale } from '../../i18n';
import {
  centralRecommendationEngine,
  stageRecommendationsPath,
  type DocumentarySuggestion,
  type RecommendationReview,
  type StageRecommendations,
  type StageResourceSuggestion,
} from '../../services/recommendations';
import type { Stage } from '../../types';
import { useAppStore } from '../../stores/app';
import { AuthorizedJourneyDocumentLink } from '../child-journey/AuthorizedJourneyDocumentLink';
import { useJourneyResource } from '../child-journey/useJourneyResource';
import { ActivityProposals } from './ActivityProposals';
import './stage-recommendations.css';

const RecommendationStudio = lazy(() => import('./Recommendations').then((module) => ({ default: module.RecommendationStudio })));

interface Selection {
  suggestion: DocumentarySuggestion;
  fingerprint: string;
  status: RecommendationReview;
  reason: string;
}

const reviewLabels: Record<RecommendationReview, [string, string]> = {
  ACCEPTED: ['قبول', 'Accepter'],
  MODIFIED: ['تكييف', 'Adapter'],
  REJECTED: ['رفض', 'Refuser'],
  DEFERRED: ['تأجيل', 'Reporter'],
};
const recordedLabels: Record<RecommendationReview, [string, string]> = {
  ACCEPTED: ['تم القبول', 'Acceptée'],
  MODIFIED: ['تم التكييف', 'Adaptée'],
  REJECTED: ['تم الرفض', 'Refusée'],
  DEFERRED: ['تم التأجيل', 'Reportée'],
};
const categoryLabels: Record<
  DocumentarySuggestion['category'] | StageResourceSuggestion['category'],
  [string, string]
> = {
  documentary: ['استمارة', 'Formulaire'],
  schedule: ['موعد', 'Rendez-vous'],
  history: ['سجل سابق', 'Historique'],
  activity: ['نشاط', 'Activité'],
  resource: ['مورد', 'Ressource'],
};

export function useStageRecommendations(caseId: string, stage: Stage | null) {
  return useJourneyResource<StageRecommendations>(
    caseId && stage ? stageRecommendationsPath(caseId, stage) : null,
  );
}

export function StageContextualRecommendations({
  caseId,
  stage,
  focus = 'summary',
}: {
  caseId: string;
  stage: Stage;
  compact?: boolean;
  focus?: 'summary' | 'forms' | 'objectives' | 'follow-up';
}) {
  const state = useStageRecommendations(caseId, stage);
  const { l, t } = useLocale();
  const contexts = useAppStore((store) => store.data.backend?.templates[caseId]);
  const byStage: Record<Stage, Partial<Record<typeof focus, string>>> = {
    1: { summary: 'social-coordination', forms: 'administrative-followup', 'follow-up': 'deadlines' },
    2: { summary: 'social-coordination', forms: 'administrative-followup', 'follow-up': 'deadlines' },
    3: { forms: 'administrative-followup', objectives: 'educational-project', 'follow-up': 'deadlines' },
    4: {},
    5: {},
  };
  const contextId = byStage[stage][focus];
  const context = contexts?.find((item) => item.contextId === contextId
    && state.data?.contextIds.includes(item.contextId));
  if (!state.data || state.error || state.data.historyOnly || !context) return null;
  return <details className="panel stage-assistant">
    <summary>{l('مساعد هذه المرحلة', "Assistant de l'étape")} · {l(context.labelAr, context.labelFr)}</summary>
    <Suspense fallback={<p role="status">{t('loading')}</p>}>
      <RecommendationStudio key={`${caseId}:${stage}:${focus}:${context.contextId}`} context={context}
        caseId={caseId} stage={stage} inline activitySetup={state.data.activitySetup} />
    </Suspense>
  </details>;
}

export function StageRecommendationCards({
  caseId,
  stage,
  compact,
  focus = 'summary',
  data,
  error,
  retry,
}: { caseId: string; stage: Stage; compact: boolean; focus?: 'summary' | 'forms' | 'objectives' | 'follow-up' } & ReturnType<
  typeof useStageRecommendations
>) {
  const { l, b, date, t } = useLocale();
  const toast = useToast();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [busy, setBusy] = useState(false);
  const visibleSelection = selection?.fingerprint === data?.fingerprint ? selection : null;
  const [reviewError, setReviewError] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activityStudio, setActivityStudio] = useState(false);
  const [draftRefresh, setDraftRefresh] = useState(0);
  const [resourceReview, setResourceReview] = useState<{ item: StageResourceSuggestion; fingerprint: string } | null>(null);
  const contexts = useAppStore((state) => state.data.backend?.templates[caseId]);
  const resourceContext = resourceReview?.fingerprint === data?.fingerprint
    ? contexts?.find((context) => context.contextId === resourceReview?.item.contextId && data?.contextIds.includes(context.contextId))
    : undefined;
  const resources = focus === 'forms' || focus === 'follow-up' ? [] : data?.resources ?? [];
  const documents = (data?.suggestions ?? []).filter((item) =>
    focus === 'summary' || (focus === 'forms' && item.category === 'documentary')
      || (focus === 'follow-up' && item.category !== 'documentary'));
  const suggestions = [...resources.slice(0, compact ? 2 : undefined), ...documents,
    ...(compact ? resources.slice(2) : [])];
  const visible = compact && !expanded ? suggestions.slice(0, 3) : suggestions;
  const activityContext = stage === 3 && (focus === 'objectives' || focus === 'summary') && (data?.activityDraftMode || data?.activityRanker === 'kev_pilot')
    ? data.activitySetup?.context ?? contexts?.find((item) => item.contextId === 'workshops' && data?.contextIds.includes(item.contextId))
    : undefined;

  async function generate() {
    if (!data || busy) return;
    setBusy(true);
    setReviewError(false);
    try {
      await centralRecommendationEngine.generateStage(caseId, stage, data.fingerprint);
      retry();
      toast(l('تم حفظ التوصيات للمراجعة', 'Recommandations enregistrées pour revue'));
    } catch {
      setReviewError(true);
    } finally {
      setBusy(false);
    }
  }

  async function saveReview() {
    if (!visibleSelection || !data || busy) return;
    setBusy(true);
    setReviewError(false);
    try {
      const recorded = data.runId
        ? data
        : await centralRecommendationEngine.generateStage(caseId, stage, data.fingerprint);
      const candidate = recorded.suggestions.find(
        (item) => item.key === visibleSelection.suggestion.key,
      );
      if (!recorded.runId || !candidate) throw new Error('Stage evidence changed');
      await centralRecommendationEngine.feedback(
        candidate.id,
        visibleSelection.status,
        visibleSelection.reason,
      );
      setSelection(null);
      retry();
      toast(l('تم حفظ الرأي المهني', 'Avis professionnel enregistré'));
    } catch {
      setReviewError(true);
      retry();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stage-recommendations">
      <div className="stage-recommendation-heading">
        <h3>{l('مقترحات لهذه المرحلة', 'Propositions pour cette étape')}</h3>
      </div>
      {data && !data.runId && data.suggestions.length > 0 && (
        <Button variant="secondary" onClick={() => void generate()} disabled={busy}>{l('حفظ التوصيات للمراجعة', 'Enregistrer les recommandations pour revue')}</Button>
      )}
      {reviewError && !visibleSelection && <p role="alert">{l('تعذّر حفظ التوصيات. أعد المحاولة.', 'Recommandations non enregistrées. Réessayez.')}</p>}
      {error ? (
        <Empty
          title={l(
            'التوصيات غير متاحة ضمن نطاق الوصول الحالي',
            'Recommandations indisponibles dans le périmètre actuel',
          )}
          action={
            <Button variant="secondary" onClick={retry}>
              {l('إعادة المحاولة', 'Réessayer')}
            </Button>
          }
        />
      ) : !data ? (
        <p role="status">{t('loading')}</p>
      ) : visible.length === 0 ? (
        <p className="muted">
          {l(
            'المعلومات غير كافية لتقديم توصية موثوقة.',
            'Informations insuffisantes pour proposer une recommandation fiable.',
          )}
        </p>
      ) : (
        <div className="stage-recommendation-cards">
          {visible.map((item) => (
            <article className="stage-recommendation-card" key={item.id}>
              <div className="stage-recommendation-heading">
                <strong>{b(item.title)}</strong>
                <Badge>{l(...categoryLabels[item.category])}</Badge>
                {item.action !== 'consult_resource' && item.review && (
                  <Badge>{l(...recordedLabels[item.review])}</Badge>
                )}
              </div>
              <p>{b(item.summary)}</p>
              {item.action === 'consult_resource' && item.goals.length > 0 && (
                <p className="muted small">
                  {l('الأهداف المؤكدة', 'Objectifs confirmés')} · {item.goals.map(b).join(' · ')}
                </p>
              )}
              {item.action === 'consult_resource' && item.duration && (
                <p className="muted small">
                  {item.duration} {l('دقيقة', 'min')}
                  {item.materials.length > 0 &&
                    ` · ${item.materials.map((material) => (materialLabels[material] ? b(materialLabels[material]) : material)).join(' · ')}`}
                </p>
              )}
              {item.action !== 'consult_resource' && item.date && (
                <time dateTime={item.date}>{date(item.date)}</time>
              )}
              <div className="ai-source-list">
                {item.sources.map((source) => {
                  const label = `${b(source.label)}${source.version ? ` · v${source.version}` : ''}`;
                  return item.action !== 'consult_resource' && item.versionId ? (
                    <AuthorizedJourneyDocumentLink
                      key={source.id}
                      caseId={caseId}
                      versionId={item.versionId}
                      path={source.path}
                      fromStage={stage}
                    >
                      {label}
                    </AuthorizedJourneyDocumentLink>
                  ) : (
                    <Link key={source.id} to={source.path}>
                      {label}
                    </Link>
                  );
                })}
              </div>
              <div className="stage-recommendation-actions">
                {item.action !== 'consult_resource' && item.versionId ? (
                  <AuthorizedJourneyDocumentLink
                    caseId={caseId}
                    versionId={item.versionId}
                    path={item.path}
                    fromStage={stage}
                  >
                    {l('اطّلاع', 'Consulter')}
                  </AuthorizedJourneyDocumentLink>
                ) : (
                  <Link className="button secondary" to={item.path}>
                    {l('اطّلاع', 'Consulter')}
                  </Link>
                )}
                {item.action === 'consult_resource' ? (
                  <Button variant="secondary" onClick={() => setResourceReview({ item, fingerprint: data.fingerprint })}>
                    {l('مراجعة التوصية', 'Examiner la recommandation')}
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setReviewError(false);
                      setSelection({
                        suggestion: item,
                        fingerprint: data.fingerprint,
                        status: item.review ?? 'ACCEPTED',
                        reason: '',
                      });
                    }}
                  >
                    {item.review
                      ? l('مراجعة الرأي المسجّل', 'Revoir l’avis enregistré')
                      : l('تسجيل رأي مهني', 'Donner un avis professionnel')}
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {compact && suggestions.length > 3 && (
        <Button variant="ghost" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
          {expanded ? l('عرض أقل', 'Afficher moins') : l('عرض جميع التوصيات', 'Voir toutes les recommandations')}
        </Button>
      )}
      {activityContext && (
        <section className="stage-recommendations">
          <h3>{l('أنشطة وبطاقات الحصص', 'Activités et fiches de séance')}</h3>
          <Button variant="secondary" onClick={() => setActivityStudio(true)}>
            {l('اختيار الأهداف والمعايير', 'Choisir les objectifs et critères')}
          </Button>
          {data?.activityDraftMode && !activityStudio && <ActivityProposals caseId={caseId} refresh={draftRefresh} />}
          {activityStudio && (
            <Modal open wide title={l('اقتراح أنشطة', 'Proposer des activités')} onClose={() => setActivityStudio(false)}>
              <Suspense fallback={<p role="status">{t('loading')}</p>}>
                <RecommendationStudio context={activityContext} caseId={caseId} stage={3} activitySetup={data?.activitySetup}
                  selectionParams={new URLSearchParams()} onDraftChange={() => setDraftRefresh((value) => value + 1)} />
              </Suspense>
            </Modal>
          )}
        </section>
      )}
      {resourceReview && resourceContext && (
        <Modal open wide title={b(resourceReview.item.title)} onClose={() => setResourceReview(null)}>
          <Suspense fallback={<p role="status">{t('loading')}</p>}>
            <RecommendationStudio context={resourceContext} caseId={caseId} stage={stage}
              selectionParams={new URLSearchParams({ [resourceReview.item.category]: resourceReview.item.id })} />
          </Suspense>
        </Modal>
      )}
      {visibleSelection && (
        <Modal
          open
          onClose={() => setSelection(null)}
          title={l('الرأي المهني', 'Avis professionnel')}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void saveReview();
            }}
          >
            <Field label={l('القرار', 'Décision')}>
              <select
                value={visibleSelection.status}
                onChange={(event) =>
                  setSelection({
                    ...visibleSelection,
                    status: event.target.value as RecommendationReview,
                  })
                }
              >
                {(Object.keys(reviewLabels) as RecommendationReview[]).map((status) => (
                  <option key={status} value={status}>
                    {l(...reviewLabels[status])}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={l('المبرر أو التكييف المقترح', 'Motif ou adaptation proposée')}>
              <textarea
                value={visibleSelection.reason}
                required
                minLength={3}
                maxLength={1000}
                onChange={(event) =>
                  setSelection({ ...visibleSelection, reason: event.target.value })
                }
              />
            </Field>
            {reviewError && (
              <p role="alert">
                {l(
                  'تعذّر حفظ الرأي. تحقّق من المعلومات المحدّثة.',
                  'Avis non enregistré. Vérifiez les informations actualisées.',
                )}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {l('حفظ الرأي', 'Enregistrer l’avis')}
            </Button>
          </form>
        </Modal>
      )}
    </section>
  );
}
