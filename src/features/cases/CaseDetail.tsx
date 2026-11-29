import { PersonalInformation } from './PersonalInformation';
import { ProfessionalChildName } from './ProfessionalChildName';
import { CaseAttendancePanel } from './CaseAttendancePanel';
import { CaseGroupsPanel } from './CaseGroupsPanel';
import { useJourneyResource } from '../child-journey/useJourneyResource';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  FileText,
  History,
  MapPin,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
  User,
  Waypoints,
} from 'lucide-react';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useLocale } from '../../i18n';
import type { Case } from '../../types';
import { bi } from '../../types';
import { stages, skills } from '../../config/workflow';
import { forms } from '../../data/form-definitions';
import { decide, recordEvent } from '../../services/actions';
import { PlanPanel } from './PlanPanel';
import { RoadmapHistory } from './RoadmapHistory';
import { features } from '../../config/features';
import { requireCase } from '../../services/auth';
import { isoNow, uid } from '../../utils/date';
import {
  Avatar,
  Badge,
  Button,
  Empty,
  Field,
  Info,
  Modal,
  Panel,
  SectionHeading,
  useAction,
} from '../../components/ui';
import { CaseJourneyRoadmap } from '../child-journey/CaseJourneyRoadmap';
import { CaseContextActions } from './CaseContextActions';
import { DraftNavigationGuard } from '../../hooks/useUnsavedChanges';
import { IntegrationPanel } from '../integration/Integration';
import { RecommendationLink } from '../../components/recommendations/RecommendationLink';
import { RecommendationStudio } from '../recommendations/Recommendations';
import { accessPolicyService } from '../../services/accessPolicy';
import { centralRecommendationEngine } from '../../services/recommendations';

const goalRecommendationContexts = [
  'educational-project',
  'social-intervention',
  'professional-resources',
  'administrative-followup',
];

const tabs: [string, string, string][] = [
  ['overview', 'نظرة عامة', 'Vue générale'],
  ['identity', 'البيانات الشخصية', 'Informations personnelles'],
  ['family', 'الوضعية العائلية', 'Famille'],
  ['social', 'الوضعية الاجتماعية', 'Situation sociale'],
  ['interviews', 'المحادثات الفردية', 'Entretiens'],
  ['psychological', 'التقييم النفسي', 'Psychologie'],
  ['educational', 'التقييم التربوي', 'Éducation'],
  ['multidisciplinary', 'التقييم متعدد الاختصاصات', 'Évaluation pluridisciplinaire'],
  ['project', 'المشروع الفردي', 'Projet individualisé'],
  ['interventions', 'التدخلات والمتابعة', 'Interventions'],
  ['activities', 'الأنشطة والحضور', 'Activités et présences'],
  ['groups', 'المجموعات', 'Groupes'],
  ['recommendations', 'التوصيات', 'Recommandations'],
  ['documents', 'الوثائق', 'Documents'],
  ['integration', 'الإدماج', 'Intégration'],
  ['history', 'سجل المتابعة', 'Historique'],
];
export function Timeline({ caseId, limit }: { caseId: string; limit?: number }) {
  const { data } = useWorkspace();
  const { b, l, date } = useLocale();
  const [params] = useSearchParams();
  const events = data.events
    .filter((e) => e.caseId === caseId)
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
  return (
    <div className="timeline">
      {events.length ? (
        events.map((e) => (
          <div
            id={`event-${e.id}`}
            className={`timeline-event ${e.type} ${params.get('event') === e.id ? 'target-resource' : ''}`}
            key={e.id}
          >
            <span className="timeline-dot">
              {e.type === 'activity' || e.type === 'recommendation' ? (
                <Sparkles size={12} />
              ) : e.type === 'decision' ? (
                <ShieldCheck size={12} />
              ) : (
                <FileText size={12} />
              )}
            </span>
            <div className="timeline-heading">
              <strong>{b(e.title)}</strong>
              <time>{date(e.date)}</time>
            </div>
            {e.note && <p className="narrative">{e.note}</p>}
            <small>
              {data.professionals.find((p) => p.id === e.professionalId)
                ? b(data.professionals.find((p) => p.id === e.professionalId)!.name)
                : l('الفريق', 'Équipe')}{' '}
              · {l('المرحلة', 'Étape')} {e.stage}
            </small>
          </div>
        ))
      ) : (
        <Empty title={l('السجل فارغ', 'Historique vide')} />
      )}
    </div>
  );
}
export function GoalPanel({ c }: { c: Case }) {
  const { l, b, t } = useLocale();
  const { mutate, data, session } = useWorkspace();
  const canWrite = data.backend
    ? Boolean(data.backend.access[c.id]?.categories.roadmap?.write)
    : true;
  const contexts = centralRecommendationEngine.availableContexts(data, session, c.id);
  const recommendationContext = goalRecommendationContexts
    .map((id) => contexts.find((item) => item.contextId === id))
    .find((context) => context !== undefined);
  const run = useAction();
  const [skill, setSkill] = useState('communication');
  const [draftNotes, setDraftNotes] = useState<string | null>(null);
  const notes = draftNotes ?? c.projectNotes;
  return (
    <Panel className="goal-panel">
      <DraftNavigationGuard dirty={notes !== c.projectNotes} />
      <SectionHeading
        title={l('الأهداف التربوية الفردية', 'Objectifs éducatifs individualisés')}
        subtitle={l(
          'يؤكدها المهني قبل استعمالها في التوصيات',
          'Confirmés par un professionnel avant les recommandations',
        )}
      />
      <div className="goals-list">
        {c.goals.map((g) => (
          <label key={g.id} className={`goal-item ${g.confirmed ? 'confirmed' : ''}`}>
            <input
              type="checkbox"
              checked={g.confirmed}
              disabled={c.status !== 'active' || !canWrite}
              onChange={() =>
                run(() =>
                  mutate((d, s) => {
                    const target = requireCase(d, s, c.id);
                    const goal = target.goals.find((x) => x.id === g.id)!;
                    goal.confirmed = !goal.confirmed;
                    goal.confirmedBy = s.professionalId;
                    goal.confirmedAt = isoNow();
                    recordEvent(
                      d,
                      target,
                      s,
                      'goal',
                      bi('تحديث تأكيد هدف تربوي', 'Confirmation d’un objectif actualisée'),
                      goal.description.ar,
                    );
                  }),
                )
              }
            />
            <span>
              <strong>{b(g.description)}</strong>
              <small>
                {g.confirmed
                  ? l('هدف مؤكد مهنياً', 'Objectif confirmé')
                  : l('في انتظار التأكيد', 'À confirmer')}
              </small>
            </span>
            <Target size={15} />
          </label>
        ))}
      </div>
      {c.status === 'active' && canWrite && (
        <>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              run(() =>
                mutate((d, s) => {
                  const target = requireCase(d, s, c.id);
                  if (target.goals.some((g) => g.skill === skill)) throw Error('VALIDATION');
                  target.goals.push({
                    id: uid('goal'),
                    skill,
                    description: skills[skill as keyof typeof skills],
                    confirmed: false,
                    dueDate: target.nextDue,
                  });
                  recordEvent(
                    d,
                    target,
                    s,
                    'goal',
                    bi('إضافة هدف تربوي للمراجعة', 'Objectif ajouté pour confirmation'),
                    skills[skill as keyof typeof skills].ar,
                  );
                }),
              );
            }}
          >
            <select
              aria-label={l('هدف تربوي جديد', 'Nouvel objectif')}
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
            >
              {Object.entries(skills).map(([key, value]) => (
                <option key={key} value={key}>
                  {b(value)}
                </option>
              ))}
            </select>
            <Button variant="secondary" type="submit">
              <Plus size={15} />
              {l('إضافة', 'Ajouter')}
            </Button>
          </form>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await run(async () => {
                await mutate((d, s) => {
                  const target = requireCase(d, s, c.id);
                  target.projectNotes = notes;
                  recordEvent(
                    d,
                    target,
                    s,
                    'observation',
                    bi('تحديث المشروع الفردي', 'Projet individualisé actualisé'),
                    notes,
                  );
                });
                setDraftNotes((value) => value === draftNotes ? null : value);
              });
            }}
          >
            <Field label={l('مساهمة في المشروع المشترك', 'Contribution au projet commun')}>
              <textarea value={notes} onChange={(e) => setDraftNotes(e.target.value)} />
            </Field>
            <Button type="submit" variant="secondary">
              {t('save')}
            </Button>
          </form>
        </>
      )}
      {recommendationContext && (
        <RecommendationStudio
          key={`${session?.sessionId}:${data.backend?.fingerprint}:${c.id}:${c.stage}:${c.cycle}:${c.status}:${c.roadmapVersion}:${recommendationContext.contextId}`}
          caseId={c.id}
          context={recommendationContext}
          stage={c.stage === 3 ? 3 : null}
          inline
        />
      )}
    </Panel>
  );
}
export function DecisionModal({
  c,
  open,
  onClose,
}: {
  c: Case;
  open: boolean;
  onClose: () => void;
}) {
  const { l, t, b } = useLocale();
  const { mutate, session } = useWorkspace();
  const run = useAction();
  const [kind, setKind] = useState<'advance' | 'extend' | 'close' | 'supervise' | 'archive'>(
      c.stage === 5 ? 'close' : 'advance',
    ),
    [reason, setReason] = useState('');
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={l('قرار مهني بشأن المسار', 'Décision professionnelle sur le parcours')}
      description={l(
        'لا يحدث أي انتقال أو تمديد أو ختم تلقائياً. يُحفظ القرار مع سببه ومؤلفه.',
        'Toute transition, prolongation ou clôture est explicite et conservée avec son motif et son auteur.',
      )}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const result = run(() => {
            mutate((d, s) => decide(d, s, c.id, kind, reason));
            return true;
          });
          if (result) {
            setReason('');
            onClose();
          }
        }}
      >
        <div className="dialog-body">
          <Field label={l('القرار', 'Décision')}>
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              {c.stage < 5 && (
                <option value="advance">
                  {l('مواصلة نحو', 'Poursuivre vers')} {b(stages[Math.min(c.stage, 4)].title)}
                </option>
              )}
              {c.stage === 3 && (
                <option value="supervise">
                  {l('توثيق الإشراف الإداري', 'Confirmer la supervision administrative')}
                </option>
              )}
              {c.stage === 4 && (
                <option value="extend">
                  {l(
                    'تمديد — عودة للتأهيل مع دورة جديدة',
                    'Prolonger — nouveau cycle de réhabilitation',
                  )}
                </option>
              )}
              {c.stage === 5 && (
                <option value="close">
                  {l('ختم الملف بقرار مهني', 'Clôturer sur décision professionnelle')}
                </option>
              )}
              <option value="archive">{l('أرشفة تجريبية', 'Archivage simulé')}</option>
            </select>
          </Field>
          <Field
            required
            label={l('سبب القرار والمرجع المهني', 'Motif et référence de la décision')}
          >
            <textarea
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                kind === 'close'
                  ? l(
                      'نتائج الإدماج أو [N/A] مع التعليل',
                      'Résultats d’intégration ou [N/A] avec justification',
                    )
                  : ''
              }
            />
          </Field>
          {session?.role !== 'administration' &&
            ['extend', 'close', 'supervise'].includes(kind) && (
              <Info tone="orange">
                {l(
                  'هذا القرار مخصص لملف الإدارة التجريبي. يمكن تبديل الهوية من الفريق المهني.',
                  'Cette décision nécessite le profil Administration. Changez de profil depuis l’équipe professionnelle.',
                )}
              </Info>
            )}
          <Info>
            {l(
              'المراحل والمدد مقترحات تجريبية قابلة للتهيئة؛ ليست آجالاً قانونية عامة.',
              'Les étapes et durées sont configurables pour la démo ; elles ne constituent pas des délais légaux universels.',
            )}
          </Info>
        </div>
        <div className="dialog-footer">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit">{l('توثيق القرار', 'Enregistrer la décision')}</Button>
        </div>
      </form>
    </Modal>
  );
}
function ObservationsPanel({ c }: { c: Case }) {
  const { l, t } = useLocale();
  const { mutate } = useWorkspace();
  const run = useAction();
  const [observation, setObservation] = useState('');
  return (
    <Panel className="detail-info">
      <DraftNavigationGuard dirty={Boolean(observation.trim())} />
      <SectionHeading title={t('interventions')} />
      <form onSubmit={async (e) => {
        e.preventDefault();
        await run(async () => {
          await mutate((d, s) => {
            const target = requireCase(d, s, c.id);
            if (target.status !== 'active') throw Error('INACTIVE');
            recordEvent(
              d,
              target,
              s,
              'observation',
              bi('تدخل وملاحظة مهنية', 'Intervention et observation professionnelle'),
              observation,
            );
          });
          setObservation((value) => value === observation ? '' : value);
        });
      }}>
        <Field required label={l('تدخل أو ملاحظة جديدة', 'Nouvelle intervention ou observation')}>
          <textarea required value={observation} onChange={(e) => setObservation(e.target.value)} />
        </Field>
        <Button type="submit" disabled={c.status !== 'active'}>
          <Plus size={15} />
          {l('إضافة للسجل', 'Ajouter à l’historique')}
        </Button>
      </form>
      <Timeline caseId={c.id} />
    </Panel>
  );
}

export function CaseDetail() {
  const { caseId } = useParams();
  const { data, cases, refresh, session } = useWorkspace();
  const { l, b, t, date } = useLocale();
  const c = cases.find((c) => c.id === caseId);
  const { data: folderAccess, error: folderError } = useJourneyResource<{ allowed: boolean }>(
    data.backend && caseId ? `/cases/${encodeURIComponent(caseId)}/access` : null,
  );
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'overview';
  const [decision, setDecision] = useState(false),
    [identityEpoch, setIdentityEpoch] = useState(0);
  if (folderError || (!c && !data.backend))
    return (
      <Empty
        title={l('الملف غير متاح في نطاقك', 'Dossier indisponible dans votre périmètre')}
        action={
          <Link className="button primary" to="/cases">
            {t('cases')}
          </Link>
        }
      />
    );
  if (!c || (data.backend && !folderAccess))
    return (
      <Panel>
        <p role="status">
          {l('التحقق من صلاحية فتح الملف…', 'Vérification de l’accès au dossier…')}
        </p>
      </Panel>
    );
  const ch = data.children.find((ch) => ch.id === c.childId)!;
  const professional = data.professionals.find((p) => p.id === c.referentId)!;
  const currentStage = stages[c.stage - 1];
  const hasConfirmedObjectives = c.stage === 3 && c.goals.some((goal) => goal.confirmed);
  const docs = data.submissions.filter((s) => s.caseId === c.id);
  const formCatalogue = data.backend?.formCatalogue;
  const publishedForms = formCatalogue
    ? formCatalogue.filter((item) => item.current).map((item) => item.definition)
    : forms;
  const knownForms = new Map(publishedForms.map((form) => [form.id, form]));
  for (const item of formCatalogue ?? []) {
    if (
      !knownForms.has(item.definition.id) &&
      docs.some((doc) => doc.formId === item.definition.id)
    ) {
      knownForms.set(item.definition.id, item.definition);
    }
  }
  const caseForms = Array.from(knownForms.values());
  const setTab = (tab: string) => setParams({ tab });
  const formMap: Record<string, string[]> = {
    interviews: ['F01'],
    psychological: ['F12', 'F18', 'F19', 'F20', 'F21', 'F22'],
    educational: ['F02', 'F17'],
    multidisciplinary: ['F08', 'F09'],
    social: ['F15'],
    documents: caseForms.map((f) => f.id),
    project: ['F13', 'F14', 'F16'],
  };
  const formCards = (ids: string[]) => (
    <div className="case-documents">
      {caseForms
        .filter(
          (f) =>
            ids.includes(f.id) &&
            accessPolicyService.canRead(
              data,
              session,
              accessPolicyService.formResource(f.id, c.id, 'form'),
            ),
        )
        .map((f) => {
          const versions = docs
            .filter((s) => s.formId === f.id)
            .toSorted((a, b) => b.version - a.version);
          return (
            <div key={f.id} className="case-document">
              <span className="document-code">{f.id}</span>
              <div>
                <strong>{b(f.title)}</strong>
                <small>
                  {versions.length} {l('نسخ محفوظة', 'versions conservées')}
                </small>
              </div>
              <Badge tone={versions[0]?.status === 'validated' ? 'green' : 'neutral'}>
                {t(versions[0]?.status ?? 'notStarted')}
              </Badge>
              <Link className="button secondary" to={`/documents/${c.id}/${f.id}`}>
                {l('فتح', 'Ouvrir')}
              </Link>
            </div>
          );
        })}
    </div>
  );
  return (
    <>
      <Panel className="case-identity">
        <div className="case-person">
          <Avatar name={b(ch.name)} size="lg" color={1} />
          <div>
            <div className="case-name-line">
              <h1>
                <ProfessionalChildName
                  key={`${c.id}:${identityEpoch}`}
                  caseId={c.id}
                  fallback={ch.child_code ?? b(ch.name)}
                />
              </h1>
              <Badge dot tone={c.status === 'active' ? 'green' : 'neutral'}>
                {t(c.status)}
              </Badge>
            </div>
            <p>
              <span>
                {l('رمز الطفل', 'Code enfant')} <bdi>{ch.child_code ?? b(ch.name)}</bdi>
              </span>
              {ch.child_code?.startsWith('CH-') && <Badge tone="orange">{l('الرمز الدائم قيد التخصيص', 'Code permanent en attente')}</Badge>}
              <i />
              {l('هوية محمية', 'Identité protégée')}
              <i />
              {l('فتح في', 'Ouvert le')} {date(c.openedAt)}
            </p>
          </div>
        </div>
        <div className="heading-actions">
          {c.status === 'active' && (!data.backend || data.backend.access[c.id]?.identity?.write) && (
            <Button variant="secondary" onClick={() => setTab('identity')}>
              <Pencil size={15} /> {l('تعديل البيانات', 'Modifier')}
            </Button>
          )}
          {c.status === 'active' && features.laterLifecycle && (
            <Button onClick={() => setDecision(true)}>
              <Waypoints size={16} /> {l('قرار المسار', 'Décision du parcours')}
            </Button>
          )}
        </div>
        <div className="case-meta">
          <span>
            <MapPin size={15} />
            {b(data.centers.find((center) => center.id === c.centerId)!.name)}
          </span>
          <span>
            <User size={15} />
            {b(professional.name)}
          </span>
          <span>
            <CalendarDays size={15} />
            {l('الإجراء القادم', 'Échéance')} : {date(c.nextDue)}
          </span>
          <span>
            <History size={15} />
            {l('دورة التأهيل', 'Cycle de réhabilitation')} {c.cycle}
          </span>
        </div>
      </Panel>
      {tab === 'overview' && <CaseJourneyRoadmap key={c.id} caseId={c.id} />}
      <CaseContextActions caseId={c.id} showAttendance={tab !== 'activities'} />
      <div className="case-tabs" role="tablist">
        {tabs.filter(([key]) => key === tab || ['overview', 'identity', 'family', 'project', 'history'].includes(key)).map(([key, a, f]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? 'active' : ''}
            onClick={() => setTab(key)}
          >
            {l(a, f)}
          </button>
        ))}
      </div>
      {tab === 'overview' && (
        <div className="case-overview-grid">
          <div>
            <Panel>
              <SectionHeading
                title={l('المرحلة الحالية', 'Étape actuelle')}
              />
              <div className="next-action">
                <span className="soft-icon">
                  <Sparkles size={23} />
                </span>
                <div>
                  <h3>{b(currentStage.title)}</h3>
                  <Link className="text-link" to={`/cases/${c.id}/stages/${c.stage}${hasConfirmedObjectives ? '#stage-suggestions' : ''}`}>
                    {hasConfirmedObjectives ? l('توصيات المرحلة', 'Recommandations de l’étape') : l('فتح المرحلة', 'Ouvrir l’étape')}
                    <ArrowLeft className="direction-arrow" size={15} />
                  </Link>
                </div>
              </div>
            </Panel>
            <Panel>
              <SectionHeading
                title={l('آخر مستجدات المسار', 'Dernières nouvelles du parcours')}
                actions={
                  <Button variant="ghost" onClick={() => setTab('history')}>
                    {t('history')}
                  </Button>
                }
              />
              <Timeline caseId={c.id} limit={5} />
            </Panel>
          </div>
          <div>
            {(!data.backend || data.backend.access[c.id]?.categories.roadmap?.read) && (
              <GoalPanel key={c.id} c={c} />
            )}
            <PlanPanel c={c} />
            <RoadmapHistory caseId={c.id} />
            <Panel className="team-card">
              <SectionHeading title={l('فريق المرافقة', 'Équipe d’accompagnement')} />
              {data.professionals
                .filter((p) =>
                  data.assignments.some((a) => a.caseId === c.id && a.professionalId === p.id),
                )
                .map((p, i) => (
                  <div className="team-person" key={p.id}>
                    <Avatar name={b(p.name)} color={i} />
                    <div>
                      <strong>{b(p.name)}</strong>
                      <small>{t(p.role)}</small>
                    </div>
                    <span className="live-dot" />
                  </div>
                ))}
              <Link to="/professionals" className="text-link">
                {l('فضاء التنسيق المهني', 'Espace de coordination')}
              </Link>
            </Panel>
          </div>
        </div>
      )}
      {tab === 'identity' && (
        <PersonalInformation
          key={c.id}
          caseId={c.id}
          onUpdated={() => {
            setIdentityEpoch((value) => value + 1);
            void refresh();
          }}
        />
      )}
      {tab === 'family' && (
        <Panel className="detail-info">
          <SectionHeading
            title={l('أسرة مرتبطة صراحة بالملف', 'Famille explicitement liée au dossier')}
          />
          <Info>
            {l(
              'لا يُستنتج أي رابط عائلي من الاسم أو العنوان. يؤكده المهني.',
              'Aucun lien familial n’est déduit du nom ou de l’adresse ; il est confirmé par un professionnel.',
            )}
          </Info>
          <dl className="details-grid">
            <div>
              <dt>{l('الأب', 'Père')}</dt>
              <dd>{ch.father || '—'}</dd>
            </div>
            <div>
              <dt>{l('الأم', 'Mère')}</dt>
              <dd>{ch.mother || '—'}</dd>
            </div>
          </dl>
          <h3>{l('ملفات مرتبطة بنفس الأسرة', 'Dossiers de la même famille')}</h3>
          {cases
            .filter(
              (target) =>
                target.id !== c.id &&
                data.children.find((child) => child.id === target.childId)?.familyId ===
                  ch.familyId,
            )
            .map((target) => (
              <Link key={target.id} className="family-case-link" to={`/cases/${target.id}`}>
                {target.id} — {b(data.children.find((child) => child.id === target.childId)!.name)}
              </Link>
            ))}
          {formCards(['F15'])}
        </Panel>
      )}
      {formMap[tab] && (
        <>
          <Panel className="detail-info">
            <SectionHeading
              title={l(tabs.find((x) => x[0] === tab)![1], tabs.find((x) => x[0] === tab)![2])}
              subtitle={l(
                'النسخ السابقة محفوظة ولا تُستبدل.',
                'Les versions précédentes sont conservées.',
              )}
            />
            {formCards(formMap[tab])}
          </Panel>
          {['psychological', 'multidisciplinary', 'educational'].includes(tab) && (
            <AssessmentComparison caseId={c.id} formIds={formMap[tab]} />
          )}
          {tab === 'project' && (
            <>
              <Info>
                {l(
                  'يمكن الاستناد إلى رغبات مشروع الحياة والملاحظات التربوية عند صياغة هدف فردي. لا تستخدم التوصيات إلا الأهداف التي يصادق عليها المهني صراحةً.',
                  'Le projet de vie et les observations éducatives peuvent éclairer la rédaction d’un objectif. Les recommandations n’utilisent que les objectifs explicitement confirmés par le professionnel.',
                )}
              </Info>
              <GoalPanel key={c.id} c={c} />
            </>
          )}
        </>
      )}
      {tab === 'history' && <CaseJourneyRoadmap key={c.id} caseId={c.id} history />}
      {tab === 'interventions' && <ObservationsPanel key={c.id} c={c} />}
      {tab === 'activities' && <CaseAttendancePanel key={c.id} caseId={c.id} />}
      {tab === 'groups' && <CaseGroupsPanel key={c.id} caseId={c.id} />}
      {tab === 'recommendations' && (
        <Panel className="detail-info">
          <SectionHeading title={t('recommendations')} />
          <Info>
            {l(
              'تُستخدم الأهداف التربوية التي يؤكدها المهني فقط، ولا تُستنتج احتياجات نفسية آلياً.',
              'Seuls les objectifs confirmés sont utilisés ; aucun besoin psychologique n’est déduit automatiquement.',
            )}
          </Info>
          <RecommendationLink contexts={goalRecommendationContexts} caseId={c.id}>
            <Sparkles size={16} />
            {l('فتح محرك التوصيات', 'Ouvrir le moteur de recommandations')}
          </RecommendationLink>
          {data.recommendations
            .filter((r) => r.caseId === c.id)
            .map((r) => (
              <div className="session-row" key={r.id}>
                <strong>
                  {b(
                    r.title ??
                      data.activities.find((a) => a.id === r.activityId)?.title ??
                      bi(r.id, r.id),
                  )}
                </strong>
                <Badge>{t(r.status)}</Badge>
              </div>
            ))}
        </Panel>
      )}
      {tab === 'integration' && <IntegrationPanel caseId={c.id} />}
      <DecisionModal
        key={`${c.stage}-${c.cycle}`}
        c={c}
        open={decision}
        onClose={() => setDecision(false)}
      />
    </>
  );
}
function AssessmentComparison({ caseId, formIds }: { caseId: string; formIds: string[] }) {
  const { data } = useWorkspace();
  const { l, b, date, t } = useLocale();
  const versions = data.submissions
    .filter((s) => s.caseId === caseId && formIds.includes(s.formId) && s.status !== 'draft')
    .toSorted((a, b) => a.date.localeCompare(b.date));
  return (
    <Panel className="detail-info">
      <SectionHeading
        title={l('قراءة التقييمات المتتالية', 'Comparer les évaluations successives')}
        subtitle={l(
          'مقارنة نوعية دون تحويل الملاحظات إلى علامات.',
          'Comparaison qualitative, sans conversion en scores.',
        )}
      />
      <div className="assessment-comparison">
        {versions.map((v) => (
          <article key={v.id}>
            <Badge>
              {v.formId} · v{v.version}
            </Badge>
            <h3>{date(v.date)}</h3>
            {[
              'summary',
              'initialSynthesis',
              'strengths',
              'difficulties',
              'recommendations',
              'notes',
            ]
              .filter((key) => v.values[key])
              .map((key) => (
                <p className="narrative" key={key}>
                  {String(v.values[key])}
                </p>
              ))}
            <small>{b(data.professionals.find((p) => p.id === v.authorId)!.name)}</small>
            <Link to={`/documents/${caseId}/${v.formId}?version=${v.id}`} className="text-link">
              {t('open')}
            </Link>
          </article>
        ))}
      </div>
      {!versions.length && (
        <Empty title={l('لا توجد تقييمات محفوظة بعد', 'Aucune évaluation conservée')} />
      )}
    </Panel>
  );
}
