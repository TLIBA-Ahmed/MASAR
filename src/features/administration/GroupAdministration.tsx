import { useEffect, useState } from 'react';
import { Button, Field, Panel, SectionHeading } from '../../components/ui';
import { useLocale } from '../../i18n';
import { api } from '../../services/api';
import type { Bi } from '../../types';
import type { AdminCentre } from './Administration';

interface Group {
  id: string;
  code: string;
  name: Bi;
  centre_id: string;
  status: 'ACTIVE' | 'INACTIVE';
}
interface Assignment {
  id: string;
  group_id: string;
  group_name: Bi;
  status: string;
  valid_from: string;
  valid_to: string | null;
  scopes: string[];
  can_edit: boolean;
}
interface AssignmentContext {
  groups: Group[];
  assignments: Assignment[];
  allowed_scopes: string[];
}
const scopeLabels: Record<string, Bi> = {
  'general.read': { ar: 'عرض الملف العام', fr: 'Lecture du dossier général' },
  'general.write': { ar: 'تعديل الملف العام', fr: 'Écriture du dossier général' },
  'administrative.read': { ar: 'عرض المعلومات الإدارية', fr: 'Lecture administrative' },
  'roadmap.read': { ar: 'عرض المسار', fr: 'Lecture du parcours' },
  'educational.read': { ar: 'عرض المتابعة التربوية', fr: 'Lecture éducative' },
  'educational.write': { ar: 'تعديل المتابعة التربوية', fr: 'Écriture éducative' },
  'social.read': { ar: 'عرض المتابعة الاجتماعية', fr: 'Lecture sociale' },
  'social.write': { ar: 'تعديل المتابعة الاجتماعية', fr: 'Écriture sociale' },
  'assessment.read': { ar: 'عرض التقييمات', fr: 'Lecture des évaluations' },
  'assessment.write': { ar: 'تعديل التقييمات', fr: 'Écriture des évaluations' },
};

export function GroupAdministration({ centres }: { centres: AdminCentre[] }) {
  const { l, b } = useLocale();
  const [groups, setGroups] = useState<Group[]>();
  const [refresh, setRefresh] = useState(0);
  const [editing, setEditing] = useState<Group | 'new'>();
  const [failed, setFailed] = useState(false);
  const [archiving, setArchiving] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api<{ groups: Group[] }>('/admin/groups', undefined, { signal: controller.signal }).then(
      (result) => {
        setGroups(result.groups);
        setFailed(false);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [refresh]);
  async function archive(id: string) {
    setFailed(false);
    try {
      await api('/admin/groups/' + encodeURIComponent(id) + '/archive', {});
      setRefresh((value) => value + 1);
      setArchiving('');
    } catch {
      setFailed(true);
    }
  }
  return (
    <Panel>
      <SectionHeading
        title={l('مجموعات المراكز', 'Groupes des centres')}
        actions={
          <Button onClick={() => setEditing('new')} disabled={!centres.length}>
            {l('إضافة مجموعة', 'Créer un groupe')}
          </Button>
        }
      />
      {failed && <p role="alert">{l('تعذّرت العملية.', 'Opération indisponible.')}</p>}
      {!groups && !failed && <p role="status">{l('جار التحميل…', 'Chargement…')}</p>}
      {editing && (
        <GroupEditor
          key={typeof editing === 'string' ? editing : editing.id}
          group={editing === 'new' ? undefined : editing}
          centres={centres}
          cancel={() => setEditing(undefined)}
          saved={() => {
            setEditing(undefined);
            setRefresh((value) => value + 1);
          }}
        />
      )}
      {groups && (
        <div className="admin-table">
          <table>
            <thead>
              <tr>
                <th scope="col">{l('المجموعة', 'Groupe')}</th>
                <th scope="col">{l('المركز', 'Centre')}</th>
                <th scope="col">{l('الحالة', 'Statut')}</th>
                <th scope="col">{l('الإجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {groups
                .filter((group) => centres.some((centre) => centre.id === group.centre_id))
                .map((group) => (
                  <tr key={group.id}>
                    <th scope="row">
                      {b(group.name)} · <bdi>{group.code}</bdi>
                    </th>
                    <td>{b(centres.find((centre) => centre.id === group.centre_id)!.name)}</td>
                    <td>
                      {group.status === 'ACTIVE' ? l('نشطة', 'Actif') : l('مؤرشفة', 'Archivé')}
                    </td>
                    <td>
                      {group.status === 'ACTIVE' &&
                        (archiving === group.id ? (
                          <div className="button-row">
                            <Button onClick={() => void archive(group.id)}>
                              {l('تأكيد الأرشفة', 'Confirmer l’archivage')}
                            </Button>
                            <Button variant="secondary" onClick={() => setArchiving('')}>
                              {l('إلغاء', 'Annuler')}
                            </Button>
                          </div>
                        ) : (
                          <div className="button-row">
                            <Button variant="secondary" onClick={() => setEditing(group)}>
                              {l('تعديل', 'Modifier')}
                            </Button>
                            <Button variant="secondary" onClick={() => setArchiving(group.id)}>
                              {l('أرشفة', 'Archiver')}
                            </Button>
                          </div>
                        ))}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function GroupEditor({
  group,
  centres,
  cancel,
  saved,
}: {
  group?: Group;
  centres: AdminCentre[];
  cancel: () => void;
  saved: () => void;
}) {
  const { l, b } = useLocale();
  const [name, setName] = useState(group?.name ?? { ar: '', fr: '' });
  const [centre, setCentre] = useState(group?.centre_id ?? centres[0]?.id ?? '');
  const [code, setCode] = useState(group?.code ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function save() {
    setBusy(true);
    setFailed(false);
    try {
      if (group)
        await api('/admin/groups/' + encodeURIComponent(group.id), { name }, { method: 'PATCH' });
      else await api('/admin/groups', { centre_id: centre, code, name });
      saved();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="admin-editor"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <fieldset className="admin-user-fields" disabled={busy}>
        <Field label={l('الاسم بالعربية', 'Nom en arabe')}>
          <input
            dir="rtl"
            required
            value={name.ar}
            maxLength={150}
            onChange={(event) => setName({ ...name, ar: event.target.value })}
          />
        </Field>
        <Field label={l('الاسم بالفرنسية', 'Nom en français')}>
          <input
            dir="ltr"
            required
            value={name.fr}
            maxLength={150}
            onChange={(event) => setName({ ...name, fr: event.target.value })}
          />
        </Field>
        {!group && (
          <>
            <Field label={l('رمز المجموعة', 'Code du groupe')}>
              <input
                dir="ltr"
                required
                pattern="[A-Za-z0-9][A-Za-z0-9\-]{1,39}"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </Field>
            <Field label={l('المركز', 'Centre')}>
              <select required value={centre} onChange={(event) => setCentre(event.target.value)}>
                {centres.map((item) => (
                  <option key={item.id} value={item.id}>
                    {b(item.name)}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        <Button type="submit">{l('حفظ المجموعة', 'Enregistrer le groupe')}</Button>
        <Button variant="secondary" type="button" onClick={cancel}>
          {l('إلغاء', 'Annuler')}
        </Button>
      </fieldset>
      {failed && (
        <p role="alert">
          {l(
            'تعذّر حفظ المجموعة. تحقق من الرمز والمركز.',
            'Impossible d’enregistrer le groupe. Vérifiez le code et le centre.',
          )}
        </p>
      )}
    </form>
  );
}

export function StaffGroupAssignments({ staffId }: { staffId: string }) {
  const { l, date, b } = useLocale();
  const [data, setData] = useState<AssignmentContext>();
  const [group, setGroup] = useState('');
  const [scopes, setScopes] = useState(['general.read']);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const path = '/admin/users/' + encodeURIComponent(staffId) + '/group-assignments';
  useEffect(() => {
    const controller = new AbortController();
    api<AssignmentContext>(path, undefined, { signal: controller.signal }).then(setData, () => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [path]);
  async function change(groupId: string, operation: 'assign' | 'revoke') {
    if (!groupId) return;
    setBusy(true);
    setFailed(false);
    try {
      setData(
        await api<AssignmentContext>(path, {
          group_id: groupId,
          operation,
          scopes: operation === 'assign' ? scopes : [],
        }),
      );
      setGroup('');
      setScopes(['general.read']);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const active =
    data?.assignments.filter((item) => item.status === 'ACTIVE' && !item.valid_to) ?? [];
  return (
    <section className="admin-editor">
      <h3>{l('الإسناد إلى المجموعات', 'Affectations aux groupes')}</h3>
      {failed && (
        <p role="alert">{l('تعذّر تنفيذ الإسناد.', 'Impossible de modifier l’affectation.')}</p>
      )}
      {data && data.allowed_scopes.length === 0 && (
        <p>
          {l(
            'لا توجد صلاحيات إسناد لهذه الوظيفة.',
            'Cette fonction ne dispose pas de scopes d’affectation délégables.',
          )}
        </p>
      )}
      {data && data.allowed_scopes.length > 0 && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void change(group, 'assign');
          }}
        >
          <fieldset className="admin-user-fields" disabled={busy}>
            <Field label={l('المجموعة', 'Groupe')}>
              <select
                value={group}
                required
                onChange={(event) => {
                  const id = event.target.value;
                  setGroup(id);
                  const previous = active.find((item) => item.group_id === id && item.can_edit);
                  setScopes(
                    previous
                      ? previous.scopes.filter((scope) => data.allowed_scopes.includes(scope))
                      : ['general.read'],
                  );
                }}
              >
                <option value="">{l('اختر مجموعة', 'Choisir un groupe')}</option>
                {data.groups
                  .filter(
                    (entry) => !active.some((item) => item.group_id === entry.id && !item.can_edit),
                  )
                  .map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {b(entry.name)}
                    </option>
                  ))}
              </select>
            </Field>
            <fieldset className="admin-centre-options">
              <legend>{l('الصلاحيات', 'Scopes délégués')}</legend>
              {data.allowed_scopes.map((scope) => (
                <label key={scope}>
                  <input
                    type="checkbox"
                    checked={scopes.includes(scope)}
                    disabled={scope === 'general.read'}
                    onChange={(event) =>
                      setScopes(
                        event.target.checked
                          ? [...scopes, scope]
                          : scopes.filter((item) => item !== scope),
                      )
                    }
                  />
                  {scopeLabels[scope] ? b(scopeLabels[scope]) : scope}
                </label>
              ))}
            </fieldset>
            <Button type="submit" disabled={!group}>
              {l('حفظ الإسناد', 'Enregistrer l’affectation')}
            </Button>
          </fieldset>
        </form>
      )}
      <ul>
        {data?.assignments.map((item) => (
          <li key={item.id}>
            {b(item.group_name)} · {date(item.valid_from)} ·{' '}
            {item.status === 'ACTIVE' && !item.valid_to
              ? l('نشط', 'Active')
              : l('محفوظ في السجل', 'Historique')}
            {item.can_edit && (
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void change(item.group_id, 'revoke')}
              >
                {l('إلغاء الإسناد', 'Révoquer')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
