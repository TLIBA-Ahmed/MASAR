import { useEffect, useState } from 'react';
import { Eye, FilePlus, Pencil } from 'lucide-react';
import { Button, Field, Modal, Panel, SectionHeading } from '../../components/ui';
import { DynamicField } from '../../components/forms/DynamicField';
import { useLocale } from '../../i18n';
import { api, ApiError } from '../../services/api';
import { normalize } from '../../services/search';
import type {
  Bi,
  FieldDefinition,
  FieldType,
  FormDefinition,
  FormId,
  FormSection,
  Stage,
} from '../../types';
import './template-administration.css';

const categories = {
  administrative: ['إداري', 'Administratif'],
  assessment: ['تقييم', 'Évaluation'],
  educational: ['تربوي', 'Éducatif'],
  psychological: ['نفسي', 'Psychologique'],
  roadmap: ['مسار', 'Parcours'],
  social: ['اجتماعي', 'Social'],
} as const;
const roles = ['educator', 'psychologist', 'social', 'administration'] as const;
const fieldTypes: Record<FieldType, readonly [string, string]> = {
  text: ['نص', 'Texte'],
  textarea: ['نص مطوّل', 'Texte long'],
  number: ['عدد', 'Nombre'],
  date: ['تاريخ', 'Date'],
  time: ['توقيت', 'Heure'],
  select: ['قائمة', 'Liste'],
  radio: ['اختيار واحد', 'Choix unique'],
  checkbox: ['خانة تأشير', 'Case à cocher'],
  multi: ['اختيارات متعددة', 'Choix multiples'],
  table: ['جدول', 'Tableau'],
  matrix: ['مصفوفة', 'Matrice'],
};
const statuses = {
  draft: ['مسودة', 'Brouillon'],
  published: ['منشور', 'Publié'],
  archived: ['مؤرشف', 'Archivé'],
} as const;
const decisions = {
  publish: ['نشر الإصدار', 'Publier la version'],
  archive: ['أرشفة الإصدار', 'Archiver la version'],
  restore: ['استعادة كمسودة جديدة', 'Restaurer comme nouveau brouillon'],
} as const;

type Category = keyof typeof categories;
type Operation = keyof typeof decisions;
interface TemplateVersion {
  form_id: FormId;
  version: number;
  status: keyof typeof statuses;
  category: Category;
  definition: FormDefinition;
  editable: boolean;
  is_current: boolean;
  updated_at: string;
}
interface Draft {
  template: FormDefinition;
  category: Category;
  original?: TemplateVersion;
  locked: boolean;
}
const emptyLabel = (): Bi => ({ ar: '', fr: '' });
const stages: Stage[] = [1, 2, 3, 4, 5];

export function TemplateAdministration({ national }: { national: boolean }) {
  const { b, date, l } = useLocale();
  const [versions, setVersions] = useState<TemplateVersion[]>();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft>();
  const [preview, setPreview] = useState<TemplateVersion>();
  const [decision, setDecision] = useState<{ version: TemplateVersion; operation: Operation }>();

  useEffect(() => {
    const controller = new AbortController();
    api<{ templates: TemplateVersion[] }>('/admin/templates', undefined, {
      signal: controller.signal,
    }).then(
      ({ templates }) => {
        setVersions(templates);
        setError('');
      },
      () => {
        if (!controller.signal.aborted) setError('unavailable');
      },
    );
    return () => controller.abort();
  }, [refresh]);

  const reload = () => setRefresh((value) => value + 1);
  const openDraft = (version: TemplateVersion) =>
    setDraft({
      template: structuredClone(version.definition),
      category: version.category,
      original: version.status === 'draft' ? version : undefined,
      locked: true,
    });
  const newTemplate = () => {
    const nextNumber = Array.from({ length: 77 }, (_, index) => index + 23).find(
      (number) => !versions?.some((version) => version.form_id === `F${number}`),
    );
    if (!nextNumber) return;
    setDraft({
      locked: false,
      category: 'educational',
      template: {
        id: `F${nextNumber}`,
        title: emptyLabel(),
        role: 'educator',
        version: 1,
        reference: [],
        stages: [1],
        sections: [],
      },
    });
  };
  const listed = versions?.filter((version) =>
    normalize(`${version.form_id} ${b(version.definition.title)}`).includes(normalize(query)),
  );

  return (
    <Panel>
      <SectionHeading title={l('نماذج الاستمارات', 'Modèles de formulaires')} />
      {error && (
        <p role="alert">{l('تعذّر تحميل النماذج.', 'Impossible de charger les modèles.')}</p>
      )}
      {!versions && !error && <p role="status">{l('جار التحميل…', 'Chargement…')}</p>}
      {versions && (
        <>
          <div className="admin-filters">
            <label>
              {l('اسم النموذج أو رمزه', 'Nom ou code du modèle')}
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <Button type="button" onClick={newTemplate}>
              <FilePlus size={16} />
              {l('تعريف جديد', 'Nouvelle définition')}
            </Button>
          </div>
          <div className="admin-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">{l('النموذج', 'Modèle')}</th>
                  <th scope="col">{l('الإصدار', 'Version')}</th>
                  <th scope="col">{l('الحالة', 'État')}</th>
                  <th scope="col">{l('آخر تعديل', 'Dernière modification')}</th>
                  <th scope="col">{l('الإجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {listed?.map((version) => (
                  <tr key={`${version.form_id}-${version.version}`}>
                    <th scope="row">
                      <bdi>{version.form_id}</bdi> · {b(version.definition.title)}
                    </th>
                    <td>{version.version}</td>
                    <td>
                      {l(statuses[version.status][0], statuses[version.status][1])}
                      {version.is_current && ` · ${l('معمول به', 'En vigueur')}`}
                    </td>
                    <td>{date(version.updated_at)}</td>
                    <td>
                      <div className="admin-template-actions">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setPreview(version)}
                        >
                          <Eye size={15} />
                          {l('معاينة', 'Aperçu')}
                        </Button>
                        {(version.editable || version.is_current) && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => openDraft(version)}
                          >
                            <Pencil size={15} />
                            {version.editable
                              ? l('تعديل المسودة', 'Modifier le brouillon')
                              : l('اقتراح مراجعة', 'Proposer une révision')}
                          </Button>
                        )}
                        {national && version.status === 'draft' && (
                          <Button
                            type="button"
                            onClick={() => setDecision({ version, operation: 'publish' })}
                          >
                            {l(...decisions.publish)}
                          </Button>
                        )}
                        {national && version.status === 'published' && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setDecision({ version, operation: 'archive' })}
                          >
                            {l(...decisions.archive)}
                          </Button>
                        )}
                        {version.status !== 'draft' && !version.is_current && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setDecision({ version, operation: 'restore' })}
                          >
                            {l(...decisions.restore)}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!listed?.length && <p>{l('لا توجد نتائج.', 'Aucun résultat.')}</p>}
        </>
      )}
      {draft && <DraftEditor draft={draft} close={() => setDraft(undefined)} saved={reload} />}
      {preview && <TemplatePreview version={preview} close={() => setPreview(undefined)} />}
      {decision && (
        <DecisionDialog {...decision} close={() => setDecision(undefined)} saved={reload} />
      )}
    </Panel>
  );
}

function TemplatePreview({ version, close }: { version: TemplateVersion; close: () => void }) {
  const { l, b } = useLocale();
  return (
    <Modal open wide title={`${version.form_id} · ${b(version.definition.title)}`} onClose={close}>
      <div className="dialog-body">
        <p>
          {l('المراجع', 'Références')} · {version.definition.reference.join(' · ')}
        </p>
        {version.definition.sections.map((section) => (
          <fieldset className="admin-template-group" key={section.id}>
            <legend>{b(section.title)}</legend>
            {section.note && <p>{b(section.note)}</p>}
            <div className="form-grid">
              {section.fields.map((field) => (
                <div key={field.key}>
                  <DynamicField
                    field={field}
                    value={undefined}
                    disabled
                    onChange={() => undefined}
                  />
                  {field.condition && (
                    <small>
                      {l('شرط العرض', 'Condition d’affichage')} · {field.condition.field} ={' '}
                      {field.condition.value}
                    </small>
                  )}
                  {field.sourceReference && <small>{field.sourceReference}</small>}
                </div>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </Modal>
  );
}

function changeError(error: unknown, l: (ar: string, fr: string) => string) {
  const code = error instanceof ApiError ? error.code : '';
  if (code === 'FORM_FIELD_SOURCE_REQUIRED')
    return l(
      'أضف مرجعًا وتبريرًا لكل حقل جديد أو معدّل.',
      'Renseignez la source et la justification pour chaque champ ajouté ou modifié.',
    );
  if (code === 'FORM_TEMPLATE_SOURCE_UNAVAILABLE')
    return l(
      'تحقّق من إدراج مراجع معتمدة فقط.',
      'Utilisez uniquement les références documentaires approuvées.',
    );
  if (code === 'FORM_TEMPLATE_VERSION_CONFLICT')
    return l(
      'هذا الإصدار تغيّر أو لم يعد قابلاً للعملية.',
      'Cette version a changé ou son état ne permet plus cette action.',
    );
  if (code === 'FORM_TEMPLATE_UNAVAILABLE')
    return l(
      'هذه العملية غير متاحة في نطاقك.',
      'Cette action est indisponible dans votre périmètre.',
    );
  return l(
    'تعذّر الحفظ. تحقّق من حقول النموذج.',
    'Enregistrement impossible. Vérifiez les champs du modèle.',
  );
}

function DecisionDialog({
  version,
  operation,
  close,
  saved,
}: {
  version: TemplateVersion;
  operation: Operation;
  close: () => void;
  saved: () => void;
}) {
  const { l } = useLocale();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal open title={l(decisions[operation][0], decisions[operation][1])} onClose={close}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError('');
          try {
            await api(`/admin/templates/${version.form_id}/${version.version}/${operation}`, {
              reason,
            });
            saved();
            close();
          } catch (error) {
            setError(changeError(error, l));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="dialog-body">
          <p>
            <bdi>
              {version.form_id} v{version.version}
            </bdi>
          </p>
          <Field label={l('مبرّر القرار', 'Motif de la décision')}>
            <textarea
              value={reason}
              minLength={3}
              maxLength={1000}
              required
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="dialog-footer">
          <Button type="button" variant="secondary" onClick={close}>
            {l('إلغاء', 'Annuler')}
          </Button>
          <Button type="submit" disabled={busy}>
            {l(decisions[operation][0], decisions[operation][1])}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DraftEditor({
  draft,
  close,
  saved,
}: {
  draft: Draft;
  close: () => void;
  saved: () => void;
}) {
  const { l, t } = useLocale();
  const [template, setTemplate] = useState(draft.template);
  const [references, setReferences] = useState(draft.template.reference.join('\n'));
  const [category, setCategory] = useState(draft.category);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (patch: Partial<FormDefinition>) =>
    setTemplate((current) => ({ ...current, ...patch }));
  const updateSection = (index: number, section: FormSection) =>
    update({
      sections: template.sections.map((item, position) => (position === index ? section : item)),
    });
  const sourceList = references
    .split('\n')
    .map((reference) => reference.trim())
    .filter(Boolean);
  return (
    <Modal
      open
      wide
      title={
        draft.original
          ? l('تعديل المسودة', 'Modifier le brouillon')
          : l('اقتراح نموذج', 'Proposer un modèle')
      }
      onClose={close}
    >
      <form
        className="admin-template-editor"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError('');
          const definition = { ...template, reference: sourceList };
          try {
            if (draft.original)
              await api(
                `/admin/templates/${draft.original.form_id}/${draft.original.version}`,
                {
                  reason,
                  definition,
                  expected_updated_at: draft.original.updated_at,
                },
                { method: 'PATCH' },
              );
            else
              await api('/admin/templates', { form_id: template.id, category, definition, reason });
            saved();
            close();
          } catch (error) {
            setError(changeError(error, l));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="dialog-body admin-template-layout">
          <div className="admin-template-grid">
            <Field label={l('رمز النموذج', 'Code du modèle')}>
              <input
                value={template.id}
                dir="ltr"
                pattern="F(0[1-9]|[1-9][0-9])"
                disabled={draft.locked}
                required
                onChange={(event) => update({ id: event.target.value as FormId })}
              />
            </Field>
            <Field label={l('الفئة', 'Catégorie')}>
              <select
                value={category}
                disabled={draft.locked}
                onChange={(event) => setCategory(event.target.value as Category)}
              >
                {(Object.keys(categories) as Category[]).map((key) => (
                  <option key={key} value={key}>
                    {l(categories[key][0], categories[key][1])}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={l('المهنة', 'Fonction métier')}>
              <select
                value={template.role}
                disabled={draft.locked}
                onChange={(event) => update({ role: event.target.value as FormDefinition['role'] })}
              >
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {t(role)}
                  </option>
                ))}
              </select>
            </Field>
            <LabelPair
              label={l('عنوان النموذج', 'Titre du modèle')}
              value={template.title}
              change={(title) => update({ title })}
            />
          </div>
          <fieldset className="admin-template-group">
            <legend>{l('المراحل', 'Étapes')}</legend>
            <div className="admin-template-actions">
              {stages.map((stage) => (
                <label key={stage}>
                  <input
                    type="checkbox"
                    checked={template.stages.includes(stage)}
                    onChange={(event) =>
                      update({
                        stages: event.target.checked
                          ? [...template.stages, stage].sort()
                          : template.stages.filter((item) => item !== stage),
                      })
                    }
                  />{' '}
                  {stage}
                </label>
              ))}
            </div>
          </fieldset>
          <Field
            label={l(
              'مرجع وثائقي معتمد في كل سطر',
              'Une référence documentaire approuvée par ligne',
            )}
          >
            <textarea
              rows={3}
              value={references}
              required
              onChange={(event) => setReferences(event.target.value)}
            />
          </Field>
          {template.sections.map((section, index) => (
            <SectionEditor
              key={index}
              section={section}
              index={index}
              references={sourceList}
              change={(replacement) => updateSection(index, replacement)}
              remove={() =>
                update({ sections: template.sections.filter((_, position) => position !== index) })
              }
            />
          ))}
          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                update({
                  sections: [...template.sections, { id: '', title: emptyLabel(), fields: [] }],
                })
              }
            >
              {l('إضافة قسم', 'Ajouter une section')}
            </Button>
          </div>
          <Field label={l('مبرّر التعديل', 'Motif de la modification')}>
            <textarea
              required
              minLength={3}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="dialog-footer">
          <Button type="button" variant="secondary" onClick={close}>
            {l('إلغاء', 'Annuler')}
          </Button>
          <Button type="submit" disabled={busy}>
            {l('حفظ المسودة', 'Enregistrer le brouillon')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function LabelPair({
  label,
  value,
  change,
}: {
  label: string;
  value: Bi;
  change: (value: Bi) => void;
}) {
  return (
    <>
      <Field label={`${label} · العربية`}>
        <input
          lang="ar"
          dir="rtl"
          required
          value={value.ar}
          onChange={(event) => change({ ...value, ar: event.target.value })}
        />
      </Field>
      <Field label={`${label} · Français`}>
        <input
          lang="fr"
          dir="ltr"
          required
          value={value.fr}
          onChange={(event) => change({ ...value, fr: event.target.value })}
        />
      </Field>
    </>
  );
}

function SectionEditor({
  section,
  index,
  references,
  change,
  remove,
}: {
  section: FormSection;
  index: number;
  references: string[];
  change: (value: FormSection) => void;
  remove: () => void;
}) {
  const { l, b } = useLocale();
  return (
    <details
      className="admin-template-group"
      open={section.id === '' || !section.title.ar || !section.title.fr ? true : undefined}
    >
      <summary>{b(section.title) || `${l('قسم', 'Section')} ${index + 1}`}</summary>
      <div className="admin-template-layout">
        <div className="admin-template-grid">
          <Field label={l('رمز القسم', 'Identifiant de la section')}>
            <input
              dir="ltr"
              required
              value={section.id}
              onChange={(event) => change({ ...section, id: event.target.value })}
            />
          </Field>
          <LabelPair
            label={l('عنوان القسم', 'Titre de section')}
            value={section.title}
            change={(title) => change({ ...section, title })}
          />
        </div>
        {section.fields.map((field, position) => (
          <FieldEditor
            key={position}
            field={field}
            references={references}
            change={(replacement) =>
              change({
                ...section,
                fields: section.fields.map((item, index) =>
                  index === position ? replacement : item,
                ),
              })
            }
            remove={() =>
              change({
                ...section,
                fields: section.fields.filter((_, index) => index !== position),
              })
            }
          />
        ))}
        <div className="admin-template-actions">
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              change({
                ...section,
                fields: [...section.fields, { key: '', label: emptyLabel(), type: 'text' }],
              })
            }
          >
            {l('إضافة حقل', 'Ajouter un champ')}
          </Button>
          <Button type="button" variant="secondary" onClick={remove}>
            {l('حذف القسم من المسودة', 'Retirer la section du brouillon')}
          </Button>
        </div>
      </div>
    </details>
  );
}

function FieldEditor({
  field,
  references,
  change,
  remove,
}: {
  field: FieldDefinition;
  references: string[];
  change: (value: FieldDefinition) => void;
  remove: () => void;
}) {
  const { b, l } = useLocale();
  const patch = (changes: Partial<FieldDefinition>) => change({ ...field, ...changes });
  const hasOptions = ['select', 'radio', 'multi', 'matrix'].includes(field.type);
  return (
    <details
      className="admin-template-group"
      open={!field.key || !field.label.ar || !field.label.fr ? true : undefined}
    >
      <summary>{b(field.label) || l('حقل جديد', 'Nouveau champ')}</summary>
      <div className="admin-template-layout">
        <div className="admin-template-grid">
          <Field label={l('رمز الحقل', 'Identifiant du champ')}>
            <input
              dir="ltr"
              required
              value={field.key}
              onChange={(event) => patch({ key: event.target.value })}
            />
          </Field>
          <Field label={l('نوع الإجابة', 'Type de réponse')}>
            <select
              value={field.type}
              onChange={(event) => patch({ type: event.target.value as FieldType })}
            >
              {(Object.keys(fieldTypes) as FieldType[]).map((type) => (
                <option key={type} value={type}>
                  {l(...fieldTypes[type])}
                </option>
              ))}
            </select>
          </Field>
          <LabelPair
            label={l('التسمية', 'Libellé')}
            value={field.label}
            change={(label) => patch({ label })}
          />
          <Field label={l('المرجع الوثائقي', 'Source documentaire')}>
            <select
              value={field.sourceReference ?? ''}
              onChange={(event) => patch({ sourceReference: event.target.value || undefined })}
            >
              <option value="">—</option>
              {[...new Set(references)].map((reference) => (
                <option value={reference} key={reference}>
                  {reference}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={l('مبرّر الحقل الجديد أو المعدّل', 'Justification du champ ajouté ou modifié')}
          >
            <input
              value={field.justification ?? ''}
              maxLength={500}
              onChange={(event) => patch({ justification: event.target.value || undefined })}
            />
          </Field>
          <Field label={l('حقل شرط العرض', 'Champ de condition d’affichage')}>
            <input
              dir="ltr"
              value={field.condition?.field ?? ''}
              onChange={(event) =>
                patch({
                  condition: event.target.value
                    ? { field: event.target.value, value: field.condition?.value ?? '' }
                    : undefined,
                })
              }
            />
          </Field>
          {field.condition && (
            <Field label={l('قيمة شرط العرض', 'Valeur de la condition')}>
              <input
                value={field.condition.value}
                onChange={(event) =>
                  patch({ condition: { field: field.condition!.field, value: event.target.value } })
                }
              />
            </Field>
          )}
          <label>
            <input
              type="checkbox"
              checked={field.required ?? false}
              onChange={(event) => patch({ required: event.target.checked })}
            />{' '}
            {l('إلزامي', 'Obligatoire')}
          </label>
          {field.shared && (
            <span>
              {l('حقل مرتبط بالملف', 'Champ projeté du dossier')} · <bdi>{field.shared}</bdi>
            </span>
          )}
        </div>
        {hasOptions && (
          <CollectionEditor
            title={l('الخيارات المعتمدة', 'Options officielles')}
            items={field.options ?? []}
            identifier={(option) => option.value}
            update={(value, label) => ({ value, label })}
            newItem={() => ({ value: '', label: emptyLabel() })}
            change={(options) => patch({ options })}
          />
        )}
        {field.type === 'table' && (
          <CollectionEditor
            title={l('أعمدة الجدول', 'Colonnes du tableau')}
            items={field.columns ?? []}
            identifier={(column) => column.key}
            update={(key, label, previous) => ({ ...previous, key, label })}
            newItem={() => ({ key: '', label: emptyLabel() })}
            change={(columns) => patch({ columns })}
          />
        )}
        {field.type === 'matrix' && (
          <fieldset className="admin-template-group">
            <legend>{l('أسطر المصفوفة', 'Lignes de la matrice')}</legend>
            {(field.rows ?? []).map((row, index) => (
              <div className="admin-template-grid" key={index}>
                <LabelPair
                  label={l('سطر', 'Ligne')}
                  value={row}
                  change={(value) =>
                    patch({
                      rows: field.rows?.map((item, position) =>
                        position === index ? value : item,
                      ),
                    })
                  }
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    patch({ rows: field.rows?.filter((_, position) => index !== position) })
                  }
                >
                  {l('إزالة', 'Retirer')}
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() => patch({ rows: [...(field.rows ?? []), emptyLabel()] })}
            >
              {l('إضافة سطر', 'Ajouter une ligne')}
            </Button>
          </fieldset>
        )}
        <div>
          <Button type="button" variant="secondary" onClick={remove}>
            {l('حذف الحقل من المسودة', 'Retirer le champ du brouillon')}
          </Button>
        </div>
      </div>
    </details>
  );
}

function CollectionEditor<Item extends { label: Bi }>({
  title,
  items,
  identifier,
  update,
  newItem,
  change,
}: {
  title: string;
  items: Item[];
  identifier: (item: Item) => string;
  update: (id: string, label: Bi, previous: Item) => Item;
  newItem: () => Item;
  change: (items: Item[]) => void;
}) {
  const { l } = useLocale();
  return (
    <fieldset className="admin-template-group">
      <legend>{title}</legend>
      {items.map((item, index) => {
        const replace = (value: Item) =>
          change(items.map((entry, position) => (position === index ? value : entry)));
        return (
          <div className="admin-template-grid" key={index}>
            <Field label={l('الرمز', 'Valeur technique')}>
              <input
                required
                dir="ltr"
                value={identifier(item)}
                onChange={(event) => replace(update(event.target.value, item.label, item))}
              />
            </Field>
            <LabelPair
              label={l('التسمية', 'Libellé')}
              value={item.label}
              change={(label) => replace(update(identifier(item), label, item))}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => change(items.filter((_, position) => index !== position))}
            >
              {l('إزالة', 'Retirer')}
            </Button>
          </div>
        );
      })}
      <Button type="button" variant="secondary" onClick={() => change([...items, newItem()])}>
        {l('إضافة', 'Ajouter')}
      </Button>
    </fieldset>
  );
}
