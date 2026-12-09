import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Check,
  FileText,
  History,
  Plus,
  Printer,
  Save,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { forms, getForm } from '../../data/form-definitions';
import type { FormDefinition, FormSubmission, FormValues, Stage } from '../../types';
import { useLocale } from '../../i18n';
import { useWorkspace } from '../../hooks/useWorkspace';
import {
  prefillForm,
  validateForm,
  formCompleteness,
  protectedIdentityFields,
} from '../../services/forms';
import { saveSubmission } from '../../services/actions';
import { DraftNavigationGuard } from '../../hooks/useUnsavedChanges';
import { stages } from '../../config/workflow';
import {
  Badge,
  Button,
  Empty,
  Field,
  Info,
  Modal,
  PageHeading,
  Panel,
  SectionHeading,
  useAction,
} from '../../components/ui';
import { DynamicField } from '../../components/forms/DynamicField';
import { normalize } from '../../services/search';
import { accessPolicyService } from '../../services/accessPolicy';
import { DocumentUpload } from './DocumentUpload';
import { RequestFormAccess } from '../access-requests/AccessRequests';
import { api } from '../../services/api';
const formGroups = {
  interviews: ['F01'],
  assessments: ['F02', 'F08', 'F09', 'F12', 'F17', 'F18', 'F19', 'F22'],
  projects: ['F13', 'F14', 'F16', 'F20', 'F21'],
};
type FormGroup = keyof typeof formGroups;

export function Documents({ filter }: { filter?: FormGroup }) {
  const { l, b, t } = useLocale();
  const { data, cases, session } = useWorkspace();
  const [params] = useSearchParams();
  const [caseId, setCaseId] = useState(
      params.get('case') ??
        (cases.some((c) => c.id === 'CDIS-024') ? 'CDIS-024' : (cases[0]?.id ?? '')),
    ),
    [query, setQuery] = useState(''),
    [stage, setStage] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<FormGroup | ''>('');
  const group = filter ?? selectedGroup;
  const formCatalogue = data.backend?.formCatalogue;
  const publishedForms = formCatalogue
    ? formCatalogue.filter((item) => item.current).map((item) => item.definition)
    : forms;
  const availableForms = new Map(publishedForms.map((form) => [form.id, form]));
  for (const item of formCatalogue ?? []) {
    if (!availableForms.has(item.definition.id) && data.submissions.some(
      (submission) => submission.caseId === caseId && submission.formId === item.definition.id,
    )) availableForms.set(item.definition.id, item.definition);
  }
  const visible = Array.from(availableForms.values()).filter(
    (f) =>
      accessPolicyService.canRead(
        data,
        session,
        accessPolicyService.formResource(f.id, caseId, 'form'),
      ) &&
      (!stage || f.stages.includes(Number(stage) as 1)) &&
      (!group || formGroups[group].includes(f.id)) &&
      normalize(`${f.id} ${b(f.title)}`).includes(normalize(query)),
  );
  return (
    <>
      <PageHeading
        eyebrow={l('مصدر واحد للمعلومة', 'UNE SEULE SOURCE D’INFORMATION')}
        title={t(filter ?? 'documents')}
        description={l(
          `${publishedForms.length} نموذجاً مهنياً. بيانات تُكتب مرة واحدة، ووثائق تحفظ تاريخها.`,
          `${publishedForms.length} modèles métier. Une saisie unique et des documents qui conservent leur histoire.`,
        )}
      />
      <Panel className="document-controls">
        <Field label={l('الملف المعني', 'Dossier concerné')}>
          <select value={caseId} onChange={(e) => setCaseId(e.target.value)}>
            {cases.map((c) => (
              <option value={c.id} key={c.id}>
                {c.id} — {b(data.children.find((ch) => ch.id === c.childId)!.name)}
              </option>
            ))}
          </select>
        </Field>
        <div className="search-input">
          <Search size={17} />
          <input
            aria-label={l('البحث عن نموذج', 'Rechercher un modèle')}
            placeholder={l('اسم النموذج أو رمزه…', 'Nom ou code du formulaire…')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!filter && (
          <select
            aria-label={l('نوع الاستمارة', 'Type de formulaire')}
            value={selectedGroup}
            onChange={(event) => setSelectedGroup(event.target.value as FormGroup | '')}
          >
            <option value="">{l('جميع الأنواع', 'Tous les types')}</option>
            {(Object.keys(formGroups) as FormGroup[]).map((item) => (
              <option key={item} value={item}>{t(item)}</option>
            ))}
          </select>
        )}
        <select
          aria-label={l('المرحلة', 'Étape')}
          value={stage}
          onChange={(e) => setStage(e.target.value)}
        >
          <option value="">{l('جميع المراحل', 'Toutes les étapes')}</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {b(s.short)}
            </option>
          ))}
        </select>
      </Panel>
      <Info>
        <DocumentUpload key={caseId} caseId={caseId} />
        {l(
          'النماذج منسوخة من المراجع المتاحة. العبارات غير المؤكدة موثقة للمراجعة. المصادقة الإلكترونية محاكاة وليست توقيعاً رسمياً.',
          'Modèles transcrits depuis les références disponibles ; les libellés incertains restent à valider. Les validations sont simulées, sans signature officielle.',
        )}
      </Info>
      <div className="document-grid">
        {visible.map((f) => {
          const docs = data.submissions.filter((s) => s.caseId === caseId && s.formId === f.id);
          const last = docs.toSorted((a, b) => b.version - a.version)[0];
          return (
            <Link to={`/documents/${caseId}/${f.id}`} key={f.id} className="panel document-card">
              <div className="document-card-top">
                <span className="document-code">{f.id}</span>
                <Badge tone={last?.status === 'validated' ? 'green' : last ? 'orange' : 'neutral'}>
                  {t(last?.status ?? 'notStarted')}
                </Badge>
              </div>
              <FileText size={29} />
              <h2>{b(f.title)}</h2>
              <p>
                {f.sections.length} {l('أقسام', 'sections')} · {t(f.role)}
              </p>
              <div className="document-card-bottom">
                <span>{f.stages.map((id) => `${l('مرحلة', 'Étape')} ${id}`).join(' · ')}</span>
                <span>{last ? `v${last.version}` : l('فتح النموذج', 'Ouvrir')}</span>
              </div>
            </Link>
          );
        })}
      </div>
      {!visible.length && <Empty title={t('noResults')} />}
    </>
  );
}
export function FormPage() {
  const { caseId, formId } = useParams();
  const { cases, data, session } = useWorkspace();
  const { t, l } = useLocale();
  const [params] = useSearchParams();
  const navigationKey = useLocation().key;
  const scopeKey = `${session?.sessionId}:${session?.centerId}:${session?.role}`;
  const versionId = params.get('version');
  const fromStage = params.get('fromStage');
  const forcedRead = params.get('view') === '1';
  const c = cases.find((item) => item.id === caseId);
  const catalogue = data.backend?.formCatalogue?.filter((item) => item.definition.id === formId);
  const bundledForm = catalogue ? undefined : getForm(formId ?? '');
  const current = catalogue?.find((item) => item.current)?.definition ?? bundledForm;
  const template = current ?? catalogue?.[0]?.definition;
  const cycle = c?.cycle ?? 1;
  const formStage = fromStage && /^[1-5]$/.test(fromStage) ? Number(fromStage) as Stage
    : c && template?.stages.includes(c.stage) ? c.stage : template?.stages[0];
  const allVersions = data.submissions.filter((s) => s.caseId === caseId && s.formId === formId)
    .toSorted((a, b) => b.version - a.version);
  const versions = fromStage ? allVersions.filter((s) => (s.stage ?? template?.stages[0]) === formStage || (forcedRead && s.id === versionId)) : allVersions;
  const latest = versions.find((s) => (s.stage ?? template?.stages[0]) === formStage && (s.cycle ?? 1) === cycle);
  const openDraft = latest?.status === 'draft' && latest.authorId === session?.professionalId;
  const selected = versionId ? versions.find((version) => version.id === versionId)
    : params.get('new') === '1' && !openDraft ? undefined : latest ?? (!fromStage ? allVersions[0] : undefined);
  const form = selected
    ? catalogue?.find((item) => item.definition.version === (selected.definitionVersion ?? 1))?.definition ?? bundledForm
    : current;
  const canOpen = Boolean(
    form &&
    c &&
    accessPolicyService.canRead(data, session, accessPolicyService.formResource(form.id, caseId)),
  );
  const canWrite = Boolean(!forcedRead && formStage && formStage < 4 && form?.stages.includes(formStage) &&
    caseId && formId && c?.status === 'active' && (current || openDraft) &&
    (!data.backend || data.backend.access[caseId]?.formWrites?.[formId]));
  const accessPath =
    canOpen && data.backend
      ? `/cases/${caseId}/forms/${formId}/access?${new URLSearchParams({ intent: 'open', ...(versionId ? { version_id: versionId } : {}) })}`
      : null;
  const [access, setAccess] = useState<{
    key: string;
    scope: string;
    allowed: boolean;
  }>();
  useEffect(() => {
    if (!accessPath) return;
    let current = true;
    void api(accessPath).then(
      () => {
        if (current) setAccess({ key: navigationKey, scope: scopeKey, allowed: true });
      },
      () => {
        if (current) setAccess({ key: navigationKey, scope: scopeKey, allowed: false });
      },
    );
    return () => {
      current = false;
    };
  }, [accessPath, navigationKey, scopeKey, data.backend?.fingerprint]);
  if (accessPath && (access?.key !== navigationKey || access.scope !== scopeKey))
    return <p role="status">{l('جارٍ التحقق من الصلاحيات…', 'Vérification des autorisations…')}</p>;
  if ((!canOpen || (accessPath && !access?.allowed)) && caseId && formId && current && c &&
      !versionId && !forcedRead && formStage && formStage < 4 && session?.capabilities?.includes('form.access.request')) {
    return <RequestFormAccess key={`${session.sessionId}:${caseId}:${formId}`} caseId={caseId} formId={formId} />;
  }
  if (!form || !formStage || !canOpen || (versionId && !selected) || (accessPath && !access?.allowed))
    return (
      <Empty
        title={t('noResults')}
        description={l(
          'تحقق من رقم الملف ونطاق جلستك.',
          'Vérifiez le numéro de dossier et votre périmètre.',
        )}
      />
    );
  return (
    <FormEditor key={`${caseId}-${formId}-${form.version}-${params.toString()}`} caseId={caseId!} form={form}
      selected={selected} versions={versions} stage={formStage} cycle={cycle} latestId={latest?.id}
      canWrite={canWrite} canStartNew={canWrite && Boolean(current?.stages.includes(formStage)) && !openDraft} />
  );
}
function FormEditor({ caseId, form, selected, versions, stage, cycle, latestId, canWrite, canStartNew }: {
  caseId: string;
  form: FormDefinition;
  selected?: FormSubmission;
  versions: FormSubmission[];
  stage: Stage;
  cycle: number;
  latestId?: string;
  canWrite: boolean;
  canStartNew: boolean;
}) {
  const { l, b, t, lang, date } = useLocale();
  const { data, cases, mutate, session } = useWorkspace();
  const c = cases.find((c) => c.id === caseId)!;
  const navigate = useNavigate();
  const [routeParams] = useSearchParams();
  const [editingCycle] = useState(cycle);
  const formLocation = (target: string) => {
    const next = new URLSearchParams(target);
    for (const name of ['fromStage', 'view']) {
      const value = routeParams.get(name);
      if (value) next.set(name, value);
    }
    return `?${next}`;
  };
  const historical = Boolean(selected &&
    (selected.status !== 'draft' ||
      selected.authorId !== session?.professionalId ||
      selected.id !== latestId),
  );
  const readonly = historical || !canWrite || editingCycle !== cycle;
  const [values, setValues] = useState<FormValues>(() =>
      structuredClone(selected?.values ?? prefillForm(form, data, c, lang)),
    ),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [dirty, setDirty] = useState(false),
    [print, setPrint] = useState(false),
    [confirm, setConfirm] = useState(false),
    [activeSection, setActiveSection] = useState(form.sections[0].id);
  const run = useAction();
  const editRevision = useRef(0);
  const allowNavigation = useRef(false);
  const inFlight = useRef<Promise<unknown> | null>(null);
  const manualSave = useRef(false);
  const [saving, setSaving] = useState(false);
  const [autoSaveFailed, setAutoSaveFailed] = useState(false);
  const [voicePending, setVoicePending] = useState(false);
  useEffect(() => {
    if (!dirty || readonly || voicePending) return;
    const timer = window.setTimeout(() => {
      const revision = editRevision.current;
      const pending = inFlight.current;
      void (async () => {
        await pending?.catch(() => undefined);
        if (manualSave.current || revision !== editRevision.current) return;
        const request = mutate((d, s) => saveSubmission(d, s, caseId, form, values, 'draft', lang, { stage, cycle: editingCycle }));
        inFlight.current = request;
        try {
          await request;
          if (revision === editRevision.current) { setDirty(false); setAutoSaveFailed(false); }
        } catch {
          if (revision === editRevision.current) setAutoSaveFailed(true);
        } finally {
          if (inFlight.current === request) inFlight.current = null;
        }
      })();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [values, dirty, readonly, voicePending, mutate, caseId, form, lang, stage, editingCycle]);
  const save = async (status: FormSubmission['status']) => {
    if (manualSave.current) return;
    const errs = validateForm(form, values, data.demoDate);
    setErrors(errs);
    if (status !== 'draft' && Object.keys(errs).length) {
      const first = form.sections.find((s) => s.fields.some((f) => errs[f.key]));
      if (first) setActiveSection(first.id);
      return;
    }
    manualSave.current = true;
    setSaving(true);
    try {
      await inFlight.current?.catch(() => undefined);
      const id = await run(
      () => mutate((d, s) => saveSubmission(d, s, caseId, form, values, status, lang, { stage, cycle: editingCycle })),
      status === 'validated'
        ? l(
            'حُفظت نسخة مصادق عليها تجريبياً.',
            'La version validée de manière simulée est conservée.',
          )
        : t('saved'),
      );
      if (id) {
        setDirty(false);
        setVoicePending(false);
        setAutoSaveFailed(false);
        setConfirm(false);
        if (status !== 'draft') {
          allowNavigation.current = true;
          void navigate(formLocation(`version=${id}`), { replace: true });
        }
      }
    } finally {
      manualSave.current = false;
      setSaving(false);
    }
  };
  const section = form.sections.find((s) => s.id === activeSection)!;
  const completion = formCompleteness(form, values);
  return (
    <>
      <DraftNavigationGuard dirty={dirty} allowNavigation={allowNavigation} />
      <PageHeading
        eyebrow={`${caseId} / ${form.id}`}
        title={b(form.title)}
        description={l(
          'سجل مهني قابل للتتبع، مرتبط مباشرة بالملف المركزي.',
          'Un document traçable, directement relié au dossier central.',
        )}
        actions={
          <>
            <Button variant="secondary" onClick={() => setPrint(true)}>
              <Printer size={16} />
              {t('print')}
            </Button>
          </>
        }
      />
      <div className="form-meta-strip">
        <Badge tone={readonly ? 'green' : 'orange'}>
          {t(selected?.status ?? (readonly ? 'notStarted' : 'draft'))}
        </Badge>
        <span>
          {l('إصدار', 'Version')}{' '}
          {selected?.version ?? Math.max(0, ...versions.map((s) => s.version)) + 1}
        </span>
        <span>{b(stages[(selected?.stage ?? (selected ? form.stages[0] : stage)) - 1].title)} · {l('الدورة', 'Cycle')} {selected ? selected.cycle ?? 1 : editingCycle}</span>
        <span>{l('إصدار النموذج', 'Version du modèle')} {form.version}</span>
        <span>
          {l('المؤلف', 'Auteur')} :{' '}
          {selected
            ? b(data.professionals.find((p) => p.id === selected.authorId)?.name ?? { ar: '—', fr: '—' })
            : t(form.role)}
        </span>
        {selected && <span>{date(selected.date)}</span>}
        <label className="version-selector">
          <History size={15} />
          <select
            aria-label={l('نسخ الوثيقة', 'Versions du document')}
            value={selected?.id ?? 'new'}
            onChange={(e) =>
              navigate(formLocation(e.target.value === 'new' ? 'new=1' : `version=${e.target.value}`))
            }
          >
            <option value="new" disabled={!canStartNew}>
              {l('نسخة جديدة من البيانات الحالية', 'Nouvelle version depuis les données actuelles')}
            </option>
            {versions.map((v) => (
              <option value={v.id} key={v.id}>
                v{v.version} · {t(v.status)} · {date(v.date)} · {l('الدورة', 'Cycle')} {v.cycle ?? 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      {readonly ? (
        <Info tone="green">
          {historical ? l(
            'نسخة محفوظة للقراءة فقط.',
            'Version conservée en lecture seule.',
          ) : l('العرض فقط حسب نطاق صلاحياتك.', 'Consultation seule selon vos autorisations.')}
          {canStartNew && <Button variant="secondary" onClick={() => navigate(formLocation('new=1'))}>
            <Plus size={15} />
            {l('نسخة جديدة', 'Nouvelle version')}
          </Button>}
        </Info>
      ) : (
        <Info>
          {l(
            'الحقول المتاحة معبأة من الملف المركزي. بيانات الهوية المعروضة للقراءة فقط. تُحفظ التعديلات المكتوبة تلقائيًا إلى حين إدراج نص مُملى.',
            'Les champs disponibles sont préremplis depuis le dossier. Les projections d’identité sont en lecture seule. Les modifications saisies au clavier sont sauvegardées automatiquement jusqu’à l’insertion d’un texte dicté.',
          )}
        </Info>
      )}
      <div className="form-layout">
        <aside className="panel form-section-nav">
          <div className="form-progress">
            <strong>{l('اكتمال البيانات', 'Complétude')}</strong>
            <span>{completion}%</span>
            <div>
              <i style={{ width: `${completion}%` }} />
            </div>
            <small>
              {l('مؤشر تعبئة، وليس نتيجة تقييم', 'Indicateur de saisie, sans score d’évaluation')}
            </small>
          </div>
          {form.sections.map((s, i) => (
            <button
              key={s.id}
              className={activeSection === s.id ? 'active' : ''}
              onClick={() => setActiveSection(s.id)}
            >
              <span>{String(i + 1).padStart(2, '0')}</span>
              {b(s.title)}
              {s.fields.some((f) => errors[f.key]) && <i className="error-marker" />}
            </button>
          ))}
        </aside>
        <Panel className="form-content">
          <SectionHeading
            title={b(section.title)}
            subtitle={`${form.id} · ${form.sections.findIndex((s) => s.id === section.id) + 1} / ${form.sections.length}`}
          />
          {section.note && <Info tone="orange">{b(section.note)}</Info>}
          {voicePending && <Info>{l(
            'لحفظ النص المُملى، احفظ المسودة أو صادق على النموذج.',
            'Pour conserver le texte dicté, enregistrez le brouillon ou validez le formulaire.',
          )}</Info>}
          <div className="form-grid">
            {section.fields
              .filter((f) => !f.condition || values[f.condition.field] === f.condition.value)
              .map((field) => (
                <DynamicField
                  key={field.key}
                  field={field}
                  value={values[field.key]}
                  disabled={
                    readonly || saving ||
                    c.status !== 'active' ||
                    Boolean(
                      data.backend && field.shared && protectedIdentityFields.has(field.shared),
                    )
                  }
                  error={errors[field.key]}
                  voiceTarget={data.backend ? {
                    caseId, formId: form.id, stage, cycle: editingCycle,
                    definitionVersion: form.version, draftId: selected?.id,
                  } : undefined}
                  onVoiceInsert={(value) => {
                    editRevision.current++;
                    setValues((prev) => ({ ...prev, [field.key]: value }));
                    setVoicePending(true);
                    setDirty(true);
                  }}
                  onChange={(value) => {
                    editRevision.current++;
                    setValues((prev) => ({ ...prev, [field.key]: value }));
                    setDirty(true);
                  }}
                />
              ))}
          </div>
          <div className="form-page-navigation">
            <Button
              variant="secondary"
              disabled={activeSection === form.sections[0].id}
              onClick={() =>
                setActiveSection(
                  form.sections[form.sections.findIndex((s) => s.id === activeSection) - 1].id,
                )
              }
            >
              {l('القسم السابق', 'Section précédente')}
            </Button>
            <Button
              variant="secondary"
              disabled={activeSection === form.sections.at(-1)!.id}
              onClick={() =>
                setActiveSection(
                  form.sections[form.sections.findIndex((s) => s.id === activeSection) + 1].id,
                )
              }
            >
              {l('القسم التالي', 'Section suivante')}
            </Button>
          </div>
        </Panel>
      </div>
      {!readonly && c.status === 'active' && (
        <div className="sticky-form-actions">
          <span>
            <span className="live-dot" />
            {voicePending
              ? l('المسودة في انتظار الحفظ', 'Brouillon en attente d’enregistrement')
              : autoSaveFailed
              ? l('تعذّر حفظ المسودة تلقائياً', 'Échec de la sauvegarde automatique')
              : dirty
              ? l('حفظ تلقائي للمسودة', 'Sauvegarde automatique du brouillon')
              : l('الوثيقة جاهزة للتحرير', 'Document prêt à être modifié')}
          </span>
          <div>
            <Button variant="secondary" disabled={saving} onClick={() => save('draft')}>
              <Save size={16} />
              {l('حفظ المسودة', 'Enregistrer le brouillon')}
            </Button>
            <Button variant="secondary" disabled={saving} onClick={() => save('completed')}>
              <Check size={16} />
              {l('إتمام', 'Terminer')}
            </Button>
            <Button disabled={saving} onClick={() => setConfirm(true)}>
              <ShieldCheck size={16} />
              {l('مصادقة تجريبية', 'Valider (simulation)')}
            </Button>
          </div>
        </div>
      )}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={l('مصادقة مهنية تجريبية', 'Validation professionnelle simulée')}
        description={l(
          'ستُحفظ هذه النسخة وتُحدّث البيانات المشتركة. هذه ليست توقيعاً رسمياً.',
          'Cette version sera conservée et les données partagées actualisées. Il ne s’agit pas d’une signature officielle.',
        )}
      >
        <div className="dialog-body">
          <Info tone="orange">
            {l(
              'تأكد من مراجعة الملاحظات والمعطيات قبل حفظ النسخة.',
              'Vérifiez les observations et informations avant de conserver cette version.',
            )}
          </Info>
        </div>
        <div className="dialog-footer">
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            {t('cancel')}
          </Button>
          <Button onClick={() => save('validated')}>
            {l('تأكيد المصادقة التجريبية', 'Confirmer la validation simulée')}
          </Button>
        </div>
      </Modal>
      <Modal
        wide
        open={print}
        onClose={() => setPrint(false)}
        title={l('معاينة الوثيقة', 'Aperçu du document')}
        description={l(
          'اختر «حفظ بصيغة PDF» في نافذة الطباعة لتصدير الوثيقة.',
          'Choisissez « Enregistrer au format PDF » dans la boîte de dialogue d’impression pour exporter.',
        )}
      >
        <div className="print-preview-scroll">
          <article className="print-document">
            <div className="print-letterhead">
              <img src="/masar.svg" alt="MASAR" />
              <div>
                <strong>
                  {l(
                    'مسار — مركز الدفاع والإدماج الاجتماعي',
                    'MASAR — Centre de défense et d’intégration sociale',
                  )}
                </strong>
                <p>{b(data.centers.find((center) => center.id === c.centerId)!.name)}</p>
              </div>
              <span>
                {form.id}
                <br />
                {caseId}
              </span>
            </div>
            <div className="print-watermark">
              {t('demo')} · {t('synthetic')}
            </div>
            <h1>{b(form.title)}</h1>
            <div className="print-meta">
              {l('إصدار', 'Version')} {selected?.version ?? '—'} ·{' '}
              {selected ? date(selected.date) : date(data.demoDate)} ·{' '}
              {t(selected?.status ?? 'draft')}
            </div>
            {form.sections.map((s) => (
              <section className="print-section" key={s.id}>
                <h2>{b(s.title)}</h2>
                {s.note && <p>{b(s.note)}</p>}
                <div className="print-fields">
                  {s.fields
                    .filter((f) => !f.condition || values[f.condition.field] === f.condition.value)
                    .map((f) => (
                      <div
                        className={`print-field ${f.type === 'table' || f.type === 'matrix' || f.type === 'textarea' ? 'full-span' : ''}`}
                        key={f.key}
                      >
                        {f.type === 'table' || f.type === 'matrix' ? (
                          <DynamicField
                            field={f}
                            value={values[f.key]}
                            disabled
                            onChange={() => {}}
                          />
                        ) : (
                          <>
                            <strong>{b(f.label)}</strong>
                            <p>{formatPrintValue(f, values[f.key], b, l)}</p>
                          </>
                        )}
                      </div>
                    ))}
                </div>
              </section>
            ))}
            <footer>
              {l(
                'وثيقة تجريبية ببيانات اصطناعية — لا تُستعمل كوثيقة رسمية أو توقيع معتمد.',
                'Document de démonstration à données synthétiques — sans valeur officielle ni signature certifiée.',
              )}
            </footer>
          </article>
        </div>
        <div className="dialog-footer">
          <Button variant="secondary" onClick={() => setPrint(false)}>
            {t('close')}
          </Button>
          <Button
            onClick={() =>
              void run(async () => {
                await api(
                  `/cases/${caseId}/forms/${form.id}/access${selected ? `?version_id=${encodeURIComponent(selected.id)}` : ''}`,
                );
                window.print();
              })
            }
          >
            <Printer size={17} />
            {l('طباعة / حفظ PDF', 'Imprimer / Enregistrer en PDF')}
          </Button>
        </div>
      </Modal>
    </>
  );
}
function formatPrintValue(
  field: FormDefinition['sections'][number]['fields'][number],
  value: FormValues[string] | undefined,
  b: (v: { ar: string; fr: string }) => string,
  l: (a: string, f: string) => string,
): string {
  if (value === undefined || value === '') return '—';
  if (field.options) {
    if (Array.isArray(value))
      return value
        .map((v) =>
          b(field.options!.find((o) => o.value === v)?.label ?? { ar: String(v), fr: String(v) }),
        )
        .join('، ');
    return b(
      field.options.find((o) => o.value === value)?.label ?? {
        ar: String(value),
        fr: String(value),
      },
    );
  }
  if (typeof value === 'boolean') return value ? l('نعم', 'Oui') : l('لا', 'Non');
  return String(value);
}
