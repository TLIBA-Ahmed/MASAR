import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { ArrowRight, BookOpen, Check, Circle, Clock3, FileText, LockKeyhole } from 'lucide-react';
import { Badge, Button, Empty, Field, Info, Modal, PageHeading, Panel } from '../../components/ui';
import { stages } from '../../config/workflow';
import { useLocale } from '../../i18n';
import { DraftNavigationGuard } from '../../hooks/useUnsavedChanges';
import { api } from '../../services/api';
import { useAppStore } from '../../stores/app';
import type { Stage } from '../../types';
import { CaseContextActions } from '../cases/CaseContextActions';
import { ProfessionalChildName } from '../cases/ProfessionalChildName';
import { StageContextualRecommendations } from '../recommendations/StageContextualRecommendations';
import { AuthorizedJourneyDocumentLink } from './AuthorizedJourneyDocumentLink';
import { StageSummary } from './StageSummary';
import { eventLabels, statusLabels } from './labels';
import type { JourneyStageDetails } from './types';
import { useJourneyResource } from './useJourneyResource';
import './journey.css';
import './summaries.css';
import './journey-workspace.css';

const sections = [
  ['summary', 'الملخص', 'Résumé'],
  ['forms', 'الاستمارات', 'Formulaires'],
  ['objectives', 'الأهداف', 'Objectifs'],
  ['follow-up', 'المتابعة', 'Suivi'],
] as const;

const badgeTones = {
  completed: 'green',
  current: 'blue',
  pending: 'orange',
  notStarted: 'neutral',
  future: 'neutral',
} as const;

const substepStyles = {
  completed: { tone: 'green', icon: Check },
  validated: { tone: 'green', icon: Check },
  current: { tone: 'blue', icon: Clock3 },
  inProgress: { tone: 'blue', icon: Clock3 },
  pending: { tone: 'orange', icon: Clock3 },
  notStarted: { tone: 'neutral', icon: Circle },
  future: { tone: 'neutral', icon: Clock3 },
  unavailable: { tone: 'neutral', icon: LockKeyhole },
  notApplicable: { tone: 'neutral', icon: FileText },
  draft: { tone: 'neutral', icon: FileText },
} as const;

function StageReview({
  caseId,
  stage,
  validated,
  onReviewed,
}: {
  caseId: string;
  stage: Stage;
  validated: boolean;
  onReviewed: () => void;
}) {
  const { l } = useLocale();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const title = validated
    ? l('إعادة فتح المرحلة', 'Rouvrir l’étape')
    : l('المصادقة على المرحلة', 'Valider l’étape');
  async function save() {
    if (busy || reason.trim().length < 3) return;
    setFailed(false);
    setBusy(true);
    try {
      await api(`/cases/${encodeURIComponent(caseId)}/journey/stages/${stage}/review`, {
        action: validated ? 'reopen' : 'validate',
        reason,
      });
      onReviewed();
      setOpen(false);
      setReason('');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <DraftNavigationGuard dirty={open && Boolean(reason.trim())} />
      <Button variant={validated ? 'secondary' : 'primary'} onClick={() => setOpen(true)}>
        <Check size={16} /> {title}
      </Button>
      <Modal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={title}
        description={l(
          'يُسجّل القرار في تاريخ هذه الدورة.',
          'La décision est consignée dans l’historique de ce cycle.',
        )}
      >
        <form
          className="stage-review-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <Field label={l('مبرر القرار', 'Motif de la décision')} required>
            <textarea
              required
              minLength={3}
              maxLength={800}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {failed && (
            <p role="alert">
              {l(
                'تعذّر تسجيل القرار. تحقّق من الصلاحيات وأعد المحاولة.',
                'Décision non enregistrée. Vérifiez vos droits et réessayez.',
              )}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {title}
          </Button>
        </form>
      </Modal>
    </>
  );
}

function CaseStage({ caseId, stage }: { caseId: string; stage: Stage }) {
  const { l, b, date, t, lang } = useLocale();
  const { hash } = useLocation();
  const [activeSection, setActiveSection] = useState<(typeof sections)[number][0]>(() => {
    const requested = hash.replace('#stage-', '');
    return sections.some(([id]) => id === requested) ? requested as (typeof sections)[number][0] : 'summary';
  });
  const library = useAppStore((state) => state.session?.capabilities?.includes('knowledge.read'));
  const refresh = useAppStore((state) => state.refresh);
  const base = `/cases/${encodeURIComponent(caseId)}`;
  const { data, error, retry } = useJourneyResource<JourneyStageDetails>(
    `${base}/journey/stages/${stage}`,
  );
  const s = data?.checkpoint;
  const ready = Boolean(s);
  useEffect(() => {
    if (ready && sections.some(([id]) => hash === `#stage-${id}`))
      setActiveSection(hash.slice(7) as (typeof sections)[number][0]);
  }, [hash, ready]);
  return (
    <article className="child-journey-page case-stage-page">
      <PageHeading
        title={b(stages[stage - 1].title)}
        actions={
          data?.canReview &&
          s && (
            <StageReview
              caseId={caseId}
              stage={stage}
              validated={s.status === 'completed'}
              onReviewed={() => {
                retry();
                void refresh();
              }}
            />
          )
        }
      />
      {error ? (
        <Empty
          title={l(
            'المرحلة غير متاحة ضمن نطاق الوصول الحالي',
            'Étape indisponible dans le périmètre d’accès actuel',
          )}
          action={<Button onClick={retry}>{l('إعادة المحاولة', 'Réessayer')}</Button>}
        />
      ) : !s || !data ? (
        <p role="status">{t('loading')}</p>
      ) : (
        <>
          <div className="stage-case-meta">
            <strong>
              <bdi>
                <ProfessionalChildName caseId={caseId} fallback={data.child_code} />
              </bdi>
            </strong>
            <bdi className="mono">{data.child_code}</bdi>
            <Badge tone={badgeTones[s.status]}>{b(statusLabels[s.status])}</Badge>
            {s.future && s.status !== 'future' && (
              <Badge>{s.status === 'completed' ? l('سجل تاريخي', 'Historique') : b(statusLabels.future)}</Badge>
            )}
            <span>
              {l('الدورة', 'Cycle')} {data.cycle}
            </span>
            <span>
              {s.startedAt || s.endedAt
                ? [s.startedAt, s.endedAt]
                    .filter((value): value is string => Boolean(value))
                    .map((value) => date(value))
                    .join(' – ')
                : l('الفترة غير موثقة', 'Période non renseignée')}
            </span>
            {s.totalSubsteps > 0 && (
              <span>
                {s.completedSubsteps}/{s.totalSubsteps}{' '}
                {l('مراحل فرعية موثقة', 'sous-étapes documentées')}
              </span>
            )}
          </div>
          {stage === 3 && library && (
            <Link to="/library" className="button primary stage-library">
              <BookOpen size={17} />
              {l('المكتبة التربوية', 'Bibliothèque éducative')}
            </Link>
          )}
          {s.future && (
            <Info>
              {s.status === 'completed'
                ? l('هذه المرحلة مكتملة. السجل التاريخي المأذون متاح للقراءة فقط.',
                    'Cette étape est terminée. L’historique autorisé est consultable en lecture seule.')
                : l('هذه المرحلة مستقبلية في النموذج التجريبي. يمكن قراءة العناصر التاريخية المأذونة.',
                    'Cette étape est future dans le PoC. Les éléments historiques autorisés restent consultables.')}
            </Info>
          )}
          <nav className="stage-sections" role="tablist" aria-label={l('أقسام المرحلة', 'Sections de l’étape')}>
            {sections.map(([id, ar, fr]) => (
              <button key={id} type="button" role="tab" id={`stage-tab-${id}`}
                aria-controls={`stage-panel-${id}`} aria-selected={activeSection === id}
                tabIndex={activeSection === id ? 0 : -1}
                onKeyDown={(event) => {
                  const index = sections.findIndex(([key]) => key === id);
                  const direction = lang === 'ar' ? -1 : 1;
                  const next = event.key === 'Home' ? 0 : event.key === 'End' ? sections.length - 1
                    : event.key === 'ArrowRight' ? (index + direction + sections.length) % sections.length
                    : event.key === 'ArrowLeft' ? (index - direction + sections.length) % sections.length : -1;
                  if (next < 0) return;
                  event.preventDefault();
                  setActiveSection(sections[next][0]);
                  document.getElementById(`stage-tab-${sections[next][0]}`)?.focus();
                }}
                onClick={() => setActiveSection(id)}>
                {l(ar, fr)}
              </button>
            ))}
          </nav>
          <div className="stage-work-grid">
            <div className="stage-content">
              <div id="stage-panel-summary" role="tabpanel" aria-labelledby="stage-tab-summary" hidden={activeSection !== 'summary'}>
              <Panel id="stage-summary">
                <h2>{l('ملخص المرحلة', 'Résumé de l’étape')}</h2>
                <StageSummary caseId={caseId} checkpoint={s} />
              </Panel>
              </div>
              <div id="stage-panel-forms" role="tabpanel" aria-labelledby="stage-tab-forms" hidden={activeSection !== 'forms'}>
              <Panel id="stage-forms">
                <h2>{l('المراحل الفرعية', 'Sous-étapes')}</h2>
                <ul className="stage-substeps">
                  {s.substeps.map((step) => {
                    const status = Object.hasOwn(substepStyles, step.status)
                      ? (step.status as keyof typeof substepStyles)
                      : 'notStarted';
                    const { tone, icon: Icon } = substepStyles[status];
                    const title = b(step.title);
                    const statusLabel = b(statusLabels[status]);
                    const canOpen =
                      !s.future && status !== 'unavailable' && !step.path.startsWith('/documents/');
                    const content = (
                      <>
                        <div className="stage-substep-top">
                          <span className="stage-substep-icon" aria-hidden="true">
                            <Icon size={19} />
                          </span>
                          <Badge tone={tone}>{statusLabel}</Badge>
                        </div>
                        <h3>{title}</h3>
                        {(step.date || step.dueDate) && (
                          <div className="stage-substep-dates">
                            {step.date && <time dateTime={step.date}>{date(step.date)}</time>}
                            {step.dueDate && (
                              <span>
                                {l('الأجل', 'Échéance')}{' '}
                                <time dateTime={step.dueDate}>{date(step.dueDate)}</time>
                              </span>
                            )}
                          </div>
                        )}
                        {canOpen && (
                          <span className="text-link stage-substep-action">
                            {l('فتح', 'Ouvrir')} <ArrowRight size={14} aria-hidden="true" />
                          </span>
                        )}
                      </>
                    );
                    return (
                      <li key={step.key} className="panel stage-substep-card" data-tone={tone}>
                        {canOpen ? (
                          <Link
                            className="stage-substep-block"
                            to={step.path}
                            aria-label={`${l('فتح', 'Ouvrir')} ${title} · ${statusLabel}`}
                          >
                            {content}
                          </Link>
                        ) : (
                          <div className="stage-substep-block">{content}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <h2 id="stage-documents">{l('الاستمارات والوثائق', 'Formulaires et documents')}</h2>
                {!(data.forms.length || data.restrictedForms.length) && (
                  <p className="muted">
                    {l(
                      'لا استمارات متاحة لهذه المرحلة.',
                      'Aucun formulaire disponible pour cette étape.',
                    )}
                  </p>
                )}
                <ul className="stage-records">
                  {data.forms.map((form) => {
                    const author = data.professionals.find(
                      (item) => item.id === form.latest?.professionalId,
                    );
                    return (
                      <li key={form.id}>
                        <FileText size={17} />
                        <div>
                          <strong>
                            <bdi>{form.id}</bdi> · {b(form.title)}
                          </strong>
                          <small>
                            {b(
                              statusLabels[form.latest?.status as keyof typeof statusLabels] ??
                                statusLabels.notStarted,
                            )}
                            {form.latest && ` · ${date(form.latest.date)}`}
                            {author && ` · ${b(author.name)}`}
                          </small>
                        </div>
                        {form.latest && (s.future || !form.canWrite) ? (
                          <AuthorizedJourneyDocumentLink
                            caseId={caseId}
                            versionId={form.latest.id}
                            path={form.latest.path}
                            fromStage={stage}
                          >
                            {l('اطّلاع', 'Consulter')}
                          </AuthorizedJourneyDocumentLink>
                        ) : (
                          form.canWrite && (
                            <Link className="text-link" to={form.path}>
                              {l('فتح الاستمارة', 'Ouvrir le formulaire')}
                            </Link>
                          )
                        )}
                      </li>
                    );
                  })}
                  {data.restrictedForms.map((form) => (
                    <li key={form.id}>
                      <LockKeyhole size={17} />
                      <div>
                        <strong>
                          <bdi>{form.id}</bdi> · {b(form.title)}
                        </strong>
                        <small>{l('وصول مقيّد', 'Accès restreint')}</small>
                      </div>
                      {form.canRequest && (
                        <Link className="text-link" to={form.path}>
                          {l('طلب النفاذ', 'Demander l’accès')}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
                {s.documents.length > 0 && (
                  <details className="stage-document-history" open={s.documents.some((document) => !document.formId) || undefined}>
                    <summary>
                      {l('نسخ الوثائق المحفوظة', 'Versions des documents')} · {s.documents.length}
                    </summary>
                    <ul className="journey-document-list">
                      {s.documents.map((document) => (
                        <li key={document.id}>
                          <span>
                            <bdi>
                              {document.formId ?? b(document.title)} · v{document.version}
                            </bdi>{' '}
                            · {date(document.date)} · {t(document.status)} · {l('الدورة', 'Cycle')} {document.cycle}
                          </span>
                          <AuthorizedJourneyDocumentLink
                            caseId={caseId}
                            versionId={document.id}
                            path={document.path}
                            fromStage={stage}
                          >
                            {l('فتح النسخة', 'Ouvrir la version')}
                          </AuthorizedJourneyDocumentLink>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </Panel>
              </div>
              <div id="stage-panel-objectives" role="tabpanel" aria-labelledby="stage-tab-objectives" hidden={activeSection !== 'objectives'}>
              <Panel id="stage-objectives">
                <h2>{l('أهداف المرافقة', 'Objectifs d’accompagnement')}</h2>
                {data.goals.length ? (
                  <ul className="stage-records">
                    {data.goals.map((goal) => (
                      <li key={goal.id}>
                        <div>
                          <strong>{b(goal.description)}</strong>
                          <small>
                            {goal.confirmed
                              ? l('هدف مؤكّد', 'Objectif confirmé')
                              : l('في انتظار التأكيد', 'À confirmer')}
                            {goal.status && ` · ${t(goal.status)}`}
                            {goal.dueDate && ` · ${date(goal.dueDate)}`}
                          </small>
                          {goal.activities?.map((activity) => (
                            <small key={activity.id}>
                              {b(activity.title)} · {date(activity.date)}
                            </small>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">
                    {l(
                      'لا أهداف موثقة لهذه المرحلة ضمن صلاحياتك.',
                      'Aucun objectif documenté pour cette étape dans votre périmètre.',
                    )}
                  </p>
                )}
                {stage === 3 && data.goals.length > 0 && (
                  <Link className="text-link" to={`${base}?tab=project`}>
                    {l('فتح المشروع الفردي', 'Ouvrir le projet individualisé')}
                  </Link>
                )}
              </Panel>
              </div>
              <div id="stage-panel-follow-up" role="tabpanel" aria-labelledby="stage-tab-follow-up" hidden={activeSection !== 'follow-up'}>
              <Panel id="stage-follow-up">
                <h2>{l('المتابعة والآجال', 'Suivi et échéances')}</h2>
                {data.deadlines.length > 0 && (
                  <ul className="journey-deadlines">
                    {data.deadlines.map((deadline) => (
                      <li key={deadline.id}>
                        <Clock3 size={15} />
                        <time dateTime={deadline.date}>{date(deadline.date)}</time>
                        <Link to={deadline.path}>{b(deadline.title)}</Link>
                        {!deadline.stage && <Badge>{l('أجل الملف', 'Échéance du dossier')}</Badge>}
                      </li>
                    ))}
                  </ul>
                )}
                {s.events.map((event) => (
                  <article key={event.id} className="journey-drawer-event">
                    <strong>{b(event.title)}</strong>
                    <small>
                      {date(event.date)}
                      {eventLabels[event.type] && ` · ${b(eventLabels[event.type])}`}
                    </small>
                    {event.note && (
                      <p className="narrative" dir="auto">
                        {event.note}
                      </p>
                    )}
                    {event.path?.startsWith('/documents/') && event.sourceId ? (
                      <AuthorizedJourneyDocumentLink
                        caseId={caseId}
                        versionId={event.sourceId}
                        path={event.path}
                        fromStage={stage}
                      >
                        {l('المصدر', 'Source')}
                      </AuthorizedJourneyDocumentLink>
                    ) : (
                      event.path && (
                        <Link className="text-link" to={event.path}>
                          {l('المصدر', 'Source')}
                        </Link>
                      )
                    )}
                  </article>
                ))}
                {data.results.map((result) => (
                  <article key={result.id} className="journey-drawer-event">
                    <time>{date(result.date)}</time>
                    <p className="narrative" dir="auto">
                      {result.text}
                    </p>
                  </article>
                ))}
                <Link className="text-link" to={`${base}?tab=history`}>
                  {l('تاريخ الملف والدورات', 'Historique du dossier et des cycles')}
                </Link>
              </Panel>
              </div>
            </div>
            <div className="stage-context">
              <StageContextualRecommendations caseId={caseId} stage={stage} focus={activeSection} />
              <CaseContextActions caseId={caseId} />
              {data.professionals.length > 0 && (
                <Panel>
                  <h2>{l('المهنيون المساهمون', 'Professionnels contributeurs')}</h2>
                  <ul className="stage-records">
                    {data.professionals.map((person) => (
                      <li key={person.id}>
                        <div>
                          <strong>{b(person.name)}</strong>
                          <small>{t(person.role)}</small>
                        </div>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
            </div>
          </div>
          <nav
            className="stage-next"
            aria-label={l('التنقل بين المراحل', 'Navigation entre les étapes')}
          >
            {stage > 1 && (
              <Link className="button secondary" to={`${base}/stages/${stage - 1}`}>
                {l('المرحلة السابقة', 'Étape précédente')}
              </Link>
            )}
            {stage < 5 && (
              <Link className="button secondary" to={`${base}/stages/${stage + 1}`}>
                {l('المرحلة التالية', 'Étape suivante')}
              </Link>
            )}
          </nav>
        </>
      )}
    </article>
  );
}

export default function JourneyStagePage() {
  const { caseId, stageId } = useParams();
  const stage = stages.find((item) => String(item.id) === stageId)?.id;
  if (!caseId || !stage) return <Navigate to="/child-journey" replace />;
  return <CaseStage key={`${caseId}:${stage}`} caseId={caseId} stage={stage} />;
}
