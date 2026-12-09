import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Field, Modal } from '../../components/ui';
import { materialLabels, skills } from '../../config/workflow';
import { useLocale } from '../../i18n';
import {
  activityProposalsPath,
  centralRecommendationEngine,
  type ActivityDraftDecision,
  type ActivityDraftMode,
  type ActivityDraftVersion,
  type ActivityProposalJob,
} from '../../services/recommendations';
import { useJourneyResource } from '../child-journey/useJourneyResource';

const stateLabels: Record<string, [string, string]> = {
  queued: ['في الانتظار', 'En attente'],
  running: ['قيد الإعداد', 'En préparation'],
  draft: ['مسودة للمراجعة', 'Brouillon à revoir'],
  approved: ['مصادق عليها', 'Approuvée'],
  rejected: ['مرفوضة', 'Rejetée'],
  stale: ['السياق تغيّر', 'Contexte modifié'],
  failed: ['تعذّر الإعداد', 'Échec de la préparation'],
  model_unavailable: ['النموذج غير متاح', 'Modèle indisponible'],
};
const modeLabels: Record<ActivityDraftMode, [string, string]> = {
  demo: ['عرض حتمي', 'Démo déterministe'],
  gemma4: ['ذكاء اصطناعي محلي', 'IA locale'],
  manual: ['يدوي', 'Manuel'],
};

export function useActivityProposalJobs(caseId: string | null, jobIds?: string[], refresh = 0) {
  const params = new URLSearchParams({ refresh: String(refresh) });
  jobIds?.forEach((id) => params.append('job_id', id));
  return useJourneyResource<{ jobs: ActivityProposalJob[] }>(
    caseId && jobIds?.length !== 0 ? `${activityProposalsPath(caseId)}?${params}` : null,
  );
}

export function ActivityProposals({ caseId, refresh = 0, jobIds, language, jobsState }: {
  caseId: string; refresh?: number; jobIds?: string[]; language?: 'ar' | 'fr';
  jobsState?: ReturnType<typeof useActivityProposalJobs>;
}) {
  const { l, b } = useLocale();
  const localJobs = useActivityProposalJobs(jobsState ? null : caseId, jobIds, refresh);
  const { data, error, retry } = jobsState ?? localJobs;
  const [selected, setSelected] = useState<{ id: string; version?: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const { data: job, error: openError } = useJourneyResource<ActivityProposalJob>(
    selected ? `${activityProposalsPath(caseId)}/${encodeURIComponent(selected.id)}` : null,
  );
  const version = selected?.version === undefined
    ? job?.versions[0]
    : job?.versions.find((item) => item.version === selected.version);
  const latestByActivity = new Map<string, ActivityProposalJob>();
  const allJobs = data?.jobs ?? [];
  const jobs = jobIds ? jobIds.flatMap((id) => {
    const candidateId = allJobs.find((item) => item.id === id)?.candidateId;
    return candidateId ? allJobs.filter((item) => item.candidateId === candidateId) : [];
  }) : allJobs;
  for (const item of jobs) {
    if (!latestByActivity.has(item.activityId)) latestByActivity.set(item.activityId, item);
  }
  if (error) return <p role="status">{l('البطاقات غير متاحة ضمن صلاحياتك.', 'Fiches indisponibles dans votre périmètre.')}</p>;
  async function request(item: ActivityProposalJob, manual: boolean) {
    setFailed(false);
    setPending(item.id);
    try {
      await centralRecommendationEngine.requestActivityDraft(caseId, item.candidateId, manual, !manual);
      retry();
    } catch {
      setFailed(true);
    } finally {
      setPending(null);
    }
  }
  return (
    <>
      <h4>{l('بطاقات الأنشطة', 'Fiches d’activité')}</h4>
      {!data ? <p role="status">{l('جارٍ تحميل البطاقات…', 'Chargement des fiches…')}</p>
        : !jobs.length && <p className="muted">{l('لا توجد بطاقات بعد.', 'Aucune fiche pour le moment.')}</p>}
      {failed && <p role="alert">{l('تعذّر حفظ البطاقة. حدّث السياق.', 'La fiche n’a pas été enregistrée. Actualisez le contexte.')}</p>}
      {openError && <p role="status">{l('تعذّر فتح هذه البطاقة ضمن صلاحياتك.', 'Cette fiche est indisponible dans votre périmètre.')}</p>}
      <div className="stage-recommendation-cards">
        {[...latestByActivity.values()].slice(0, 3).map((item) => {
          const latest = item.versions[0];
          return (
            <article key={item.id} className="stage-recommendation-card" data-job-id={item.id}>
              <strong lang={latest?.payload.language ?? language} dir="auto">
                {latest?.payload.title ?? (item.activityTitle ? (language ? item.activityTitle[language] : b(item.activityTitle)) : item.activityId)}
              </strong>
              <div className="stage-recommendation-heading">
                <Badge>{l(...stateLabels[item.status === 'ready' && latest ? latest.status : item.status])}</Badge>
                <Badge>{l(...modeLabels[item.mode])}</Badge>
              </div>
              {item.status === 'ready' && latest?.payload.guidance && (
                <p lang={latest.payload.language} dir={latest.payload.language === 'ar' ? 'rtl' : 'ltr'}>
                  {latest.payload.guidance.preparation ?? latest.payload.guidance.facilitation}
                </p>
              )}
              {latest ? (
                <Button variant="secondary" onClick={() => setSelected({ id: item.id })}>
                  {l('فتح البطاقة', 'Ouvrir la fiche')}
                </Button>
              ) : (item.status === 'failed' || item.status === 'model_unavailable') && (
                <div className="stage-recommendation-actions">
                  <Button variant="secondary" disabled={pending !== null} onClick={() => void request(item, true)}>
                    {l('إعداد بطاقة يدوية', 'Préparer une fiche manuelle')}
                  </Button>
                  <Button variant="ghost" disabled={pending !== null} onClick={() => void request(item, false)}>
                    {l('إعادة المحاولة', 'Réessayer')}
                  </Button>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {jobs.some((item) => item.versions.length) && (
        <details>
          <summary>{l('سجل البطاقات', 'Historique des fiches')}</summary>
          {jobs.filter((item) => item.versions.length).map((item) => (
            <div key={item.id}>
              <strong>{item.versions[0].payload.title}</strong>
              {item.versions.map((record) => (
                <Button key={record.version} variant="ghost" onClick={() => setSelected({ id: item.id, version: record.version })}>
                  v{record.version} · {l(...stateLabels[record.status])}
                </Button>
              ))}
            </div>
          ))}
        </details>
      )}
      {selected && !openError && !job && <p role="status">{l('جارٍ فتح البطاقة…', 'Ouverture de la fiche…')}</p>}
      {job && version && (
        <Modal open wide title={version.payload.title} onClose={() => setSelected(null)}>
          <ActivityProposalReview key={`${job.id}:${version.version}`} caseId={caseId} job={job} version={version}
            onSave={() => { setSelected(null); retry(); }} />
        </Modal>
      )}
    </>
  );
}

export function ActivityGuide({ draft }: { draft: ActivityDraftVersion['payload'] }) {
  if (!draft.guidance) return null;
  const label = (ar: string, fr: string) => draft.language === 'ar' ? ar : fr;
  const sections = [
    ['preparation', label('الهدف والتحضير', 'Objectif et préparation')],
    ['facilitation', label('تنفيذ الجلسة', 'Déroulement de la séance')],
    ['adaptation', label('تكييف النشاط', 'Variantes et adaptations')],
    ['observation', label('الملاحظة والمتابعة', 'Observation et suivi')],
    ['closing', label('الخاتمة وإعادة تطبيق المهارة', 'Bilan et réutilisation')],
  ] as const;
  return (
    <section className="activity-guide" lang={draft.language} dir={draft.language === 'ar' ? 'rtl' : 'ltr'}>
      <h4>{label('دليل تنفيذ النشاط', 'Guide détaillé de l’activité')}</h4>
      <dl>
        {sections.map(([key, title]) => {
          const text = draft.guidance?.[key];
          return text && (
            <div key={key}>
              <dt>{title}</dt>
              <dd>{text}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function ActivityProposalReview({ caseId, job, version, onSave }: {
  caseId: string; job: ActivityProposalJob; version: ActivityProposalJob['versions'][number]; onSave: () => void;
}) {
  const { l } = useLocale();
  const draft = version.payload;
  const label = (ar: string, fr: string) => draft.language === 'ar' ? ar : fr;
  const [notes, setNotes] = useState(draft.professional_notes);
  const [steps, setSteps] = useState(draft.steps.join('\n'));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const editable = job.canReview && job.status === 'ready' && version.status === 'draft'
    && job.versions[0]?.version === version.version;
  const save = async (status: ActivityDraftDecision) => {
    setBusy(true);
    setError(false);
    try {
      await centralRecommendationEngine.reviewActivityDraft(caseId, job.id, {
        version: version.version,
        status,
        notes,
        reason,
        ...(steps !== draft.steps.join('\n') ? { steps: steps.split('\n').filter((line) => line.trim()) } : {}),
      });
      onSave();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div lang={draft.language} dir={draft.language === 'ar' ? 'rtl' : 'ltr'}>
      <p>{l(...modeLabels[job.mode])} · v{version.version} · {l(...stateLabels[job.status === 'stale' ? 'stale' : version.status])}</p>
      <p>{draft.duration} {label('دقيقة', 'min')} · {draft.participants} {label('مشارك', 'participant(s)')}</p>
      <p>{label('المهارات', 'Compétences')} · {draft.goal_skills.map((key) => skills[key as keyof typeof skills]?.[draft.language] ?? key).join(' · ')}</p>
      <p>{label('المواد', 'Matériel')} · {draft.materials.map((key) => materialLabels[key]?.[draft.language] ?? key).join(' · ')}</p>
      {draft.conditions && <p><strong>{label('الشروط', 'Conditions')}</strong> · {draft.conditions}</p>}
      {draft.adaptations && <p><strong>{label('التكييفات', 'Adaptations')}</strong> · {draft.adaptations}</p>}
      {!!draft.missing_information?.length && <p>{label('بعض المعلومات غير موجودة في المصدر.', 'Certaines informations manquent dans la source.')}</p>}
      <ActivityGuide draft={draft} />
      <Link to={draft.source.path}>{draft.source.label} · v{draft.source.version}</Link>
      <Field label={label('خطوات النشاط من الأرشيف', 'Étapes de l’activité dans les archives')}>
        <textarea rows={5} value={steps} readOnly={!editable} maxLength={4800} onChange={(event) => setSteps(event.target.value)} />
      </Field>
      {draft.related_activity && (
        <section>
          <h4>{label('فكرة مكمّلة من الأرشيف', 'Idée complémentaire tirée des archives')}</h4>
          <p>{draft.related_activity.step}</p>
          <Link to={draft.related_activity.source.path}>
            {draft.related_activity.title} · {draft.related_activity.source.label} · v{draft.related_activity.source.version}
          </Link>
        </section>
      )}
      <Field label={l('ملاحظات مهنية', 'Notes professionnelles')}>
        <textarea value={notes} readOnly={!editable} maxLength={2000} onChange={(event) => setNotes(event.target.value)} />
      </Field>
      {editable && <>
        <Field label={l('سبب قرار المراجعة', 'Motif de la décision')}>
          <textarea value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {error && <p role="alert">{l('تعذّر الحفظ. تحقّق من الصلاحيات والسياق.', 'Enregistrement refusé. Vérifiez les droits et le contexte.')}</p>}
        <div className="stage-recommendation-actions">
          <Button variant="secondary" disabled={busy} onClick={() => void save('draft')}>{l('حفظ التعديلات', 'Enregistrer les modifications')}</Button>
          <Button disabled={busy || reason.trim().length < 3} onClick={() => void save('approved')}>{l('اعتماد البطاقة', 'Approuver la fiche')}</Button>
          <Button variant="secondary" disabled={busy || reason.trim().length < 3} onClick={() => void save('rejected')}>{l('رفض البطاقة', 'Rejeter la fiche')}</Button>
        </div>
      </>}
    </div>
  );
}
