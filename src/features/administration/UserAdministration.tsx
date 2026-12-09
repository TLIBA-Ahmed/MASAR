import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Panel, SectionHeading } from '../../components/ui';
import { useLocale } from '../../i18n';
import { api, ApiError } from '../../services/api';
import type { Bi } from '../../types';
import type { AdminCentre } from './Administration';
import { StaffGroupAssignments } from './GroupAdministration';

const roleNames = {
  social: ['مساعد اجتماعي', 'Assistant social'],
  psychologist: ['أخصائي نفسي', 'Psychologue'],
  educator: ['مربّ', 'Éducateur'],
  administration: ['إدارة المركز', 'Administration du centre'],
  regional_admin: ['مدير جهوي', 'Administrateur régional'],
  national_admin: ['مدير وطني', 'Administrateur national'],
} as const;
type Role = keyof typeof roleNames;
interface UserRow {
  id: string;
  name: Bi;
  specialty: Bi;
  roles: Role[];
  centre_ids: string[];
  active: boolean;
  version: number;
  is_demo_identity: boolean;
  editable: boolean;
}
interface UserDetails {
  user: UserRow;
  history: {
    id: string;
    actor_id: string;
    action: string;
    created_at: string;
    changes: string[];
  }[];
}
const emptyLabel = { ar: '', fr: '' };

export function UserAdministration({
  filters,
  centres,
  national,
}: {
  filters: string;
  centres: AdminCentre[];
  national: boolean;
}) {
  const { l, b } = useLocale();
  const [lookup, setLookup] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{ key: string; users?: UserRow[] }>();
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const query = new URLSearchParams(filters);
  if (lookup.trim()) query.set('q', lookup.trim());
  if (role) query.set('role_id', role);
  if (status) query.set('active', status);
  query.set('limit', '25');
  query.set('offset', String(offset));
  const queryString = query.toString();
  const resultKey = `${queryString}:${reload}`;

  useEffect(() => {
    const controller = new AbortController();
    api<{ users: UserRow[] }>('/admin/users?' + queryString, undefined, {
      signal: controller.signal,
    }).then(
      ({ users }) => setResult({ key: resultKey, users }),
      () => {
        if (!controller.signal.aborted) setResult({ key: resultKey });
      },
    );
    return () => controller.abort();
  }, [queryString, resultKey]);

  const users = result?.key === resultKey ? result.users : undefined;
  function saved() {
    setNotice(true);
    setSelected(null);
    setReload((value) => value + 1);
  }
  return (
    <Panel>
      <SectionHeading title={l('حسابات العاملين', 'Comptes professionnels')} />
      <div className="admin-filters">
        <label>
          {l('البحث', 'Recherche')}
          <input
            value={lookup}
            maxLength={150}
            onChange={(event) => {
              setLookup(event.target.value);
              setOffset(0);
            }}
          />
        </label>
        <label>
          {l('الوظيفة', 'Fonction')}
          <select
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">{l('كل الوظائف', 'Toutes les fonctions')}</option>
            {(Object.keys(roleNames) as Role[]).map((item) => (
              <option key={item} value={item}>
                {l(roleNames[item][0], roleNames[item][1])}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l('الحالة', 'Statut')}
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">{l('كل الحالات', 'Tous les statuts')}</option>
            <option value="true">{l('نشط', 'Actif')}</option>
            <option value="false">{l('معطّل', 'Désactivé')}</option>
          </select>
        </label>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            setSelected('');
            setNotice(false);
          }}
        >
          {l('إضافة حساب', 'Créer un compte')}
        </button>
      </div>
      {notice && <p role="status">{l('تم حفظ الحساب.', 'Compte enregistré.')}</p>}
      {selected !== null && (
        <UserEditor
          key={selected}
          userId={selected}
          centres={centres}
          national={national}
          close={() => setSelected(null)}
          saved={saved}
        />
      )}
      {users ? (
        <>
          <div className="admin-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">{l('الاسم', 'Nom')}</th>
                  <th scope="col">{l('الوظيفة', 'Fonction')}</th>
                  <th scope="col">{l('المراكز', 'Centres')}</th>
                  <th scope="col">{l('الحالة', 'Statut')}</th>
                  <th scope="col">{l('الحساب', 'Compte')}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">{b(item.name)}</th>
                    <td>
                      {item.roles
                        .map((value) =>
                          roleNames[value] ? l(roleNames[value][0], roleNames[value][1]) : value,
                        )
                        .join(', ')}
                    </td>
                    <td>
                      {centres
                        .filter((centre) => item.centre_ids.includes(centre.id))
                        .map((centre) => b(centre.name))
                        .join(', ')}
                    </td>
                    <td>{item.active ? l('نشط', 'Actif') : l('معطّل', 'Désactivé')}</td>
                    <td>
                      <button
                        type="button"
                        className="btn"
                        aria-label={`${l('فتح', 'Ouvrir')} — ${b(item.name)}`}
                        onClick={() => {
                          setSelected(item.id);
                          setNotice(false);
                        }}
                      >
                        {l('فتح', 'Ouvrir')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!users.length && <p>{l('لا توجد نتائج.', 'Aucun résultat.')}</p>}
          <div className="admin-filters">
            <button
              type="button"
              className="btn"
              disabled={offset === 0}
              onClick={() => setOffset(offset - 25)}
            >
              {l('السابق', 'Précédent')}
            </button>
            <button
              type="button"
              className="btn"
              disabled={users.length !== 25}
              onClick={() => setOffset(offset + 25)}
            >
              {l('التالي', 'Suivant')}
            </button>
          </div>
        </>
      ) : (
        <p role="status">
          {result?.key === resultKey
            ? l('تعذّر جلب الحسابات.', 'Impossible de charger les comptes.')
            : l('جار التحميل…', 'Chargement…')}
        </p>
      )}
    </Panel>
  );
}

function UserEditor({
  userId,
  centres,
  national,
  close,
  saved,
}: {
  userId: string;
  centres: AdminCentre[];
  national: boolean;
  close: () => void;
  saved: () => void;
}) {
  const { l } = useLocale();
  const [details, setDetails] = useState<UserDetails>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    api<UserDetails>('/admin/users/' + encodeURIComponent(userId), undefined, {
      signal: controller.signal,
    }).then(setDetails, () => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [userId]);
  return (
    <section className="admin-editor" aria-label={l('بيانات الحساب', 'Fiche du compte')}>
      <button type="button" className="btn" onClick={close}>
        {l('إغلاق', 'Fermer')}
      </button>
      {failed && <p role="alert">{l('الحساب غير متاح.', 'Compte indisponible.')}</p>}
      {userId && !details && !failed && <p role="status">{l('جار التحميل…', 'Chargement…')}</p>}
      {(!userId || details) && (
        <UserForm details={details} centres={centres} national={national} saved={saved} />
      )}
      {details?.user.editable && details.user.active && (
        <StaffGroupAssignments staffId={details.user.id} />
      )}
    </section>
  );
}

function UserForm({
  details,
  centres,
  national,
  saved,
}: {
  details?: UserDetails;
  centres: AdminCentre[];
  national: boolean;
  saved: () => void;
}) {
  const { l, b, date } = useLocale();
  const user = details?.user;
  const [name, setName] = useState(user?.name ?? emptyLabel);
  const [specialty, setSpecialty] = useState(user?.specialty ?? emptyLabel);
  const [role, setRole] = useState<Role>(user?.roles[0] ?? 'educator');
  const [centreIds, setCentreIds] = useState(
    user?.centre_ids ?? (centres.length === 1 ? [centres[0].id] : []),
  );
  const [active, setActive] = useState(user?.active ?? true);
  const [demo, setDemo] = useState(user?.is_demo_identity ?? false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const editable = !user || user.editable;
  const roles: Role[] = national
    ? ['social', 'psychologist', 'educator', 'regional_admin']
    : ['social', 'psychologist', 'educator'];
  if (user && !roles.includes(role)) roles.push(role);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || centreIds.length === 0) return;
    setPending(true);
    setError('');
    try {
      const body = {
        name,
        specialty,
        role_id: role,
        centre_ids: centreIds,
        is_demo_identity: demo,
      };
      if (user) {
        await api(
          '/admin/users/' + encodeURIComponent(user.id),
          {
            ...body,
            role_id: role === user.roles[0] ? undefined : role,
            active,
            expected_version: user.version,
          },
          { method: 'PATCH' },
        );
      } else {
        await api('/admin/users', body);
      }
      saved();
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.status === 409
          ? l(
              'تغير الحساب منذ فتحه. أعد فتحه قبل الحفظ.',
              'Le compte a changé. Rouvrez-le avant d’enregistrer.',
            )
          : l('تعذّر حفظ الحساب.', 'Impossible d’enregistrer le compte.'),
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <h3>{user ? b(user.name) : l('حساب جديد', 'Nouveau compte')}</h3>
      <form onSubmit={(event) => void submit(event)}>
        <fieldset disabled={!editable || pending} className="admin-user-fields">
          <label>
            {l('الاسم بالعربية', 'Nom en arabe')}
            <input
              dir="rtl"
              required
              maxLength={150}
              value={name.ar}
              onChange={(event) => setName({ ...name, ar: event.target.value })}
            />
          </label>
          <label>
            {l('الاسم بالفرنسية', 'Nom en français')}
            <input
              dir="ltr"
              required
              maxLength={150}
              value={name.fr}
              onChange={(event) => setName({ ...name, fr: event.target.value })}
            />
          </label>
          <label>
            {l('الاختصاص بالعربية', 'Spécialité en arabe')}
            <input
              dir="rtl"
              required
              maxLength={150}
              value={specialty.ar}
              onChange={(event) => setSpecialty({ ...specialty, ar: event.target.value })}
            />
          </label>
          <label>
            {l('الاختصاص بالفرنسية', 'Spécialité en français')}
            <input
              dir="ltr"
              required
              maxLength={150}
              value={specialty.fr}
              onChange={(event) => setSpecialty({ ...specialty, fr: event.target.value })}
            />
          </label>
          <label>
            {l('الوظيفة', 'Fonction')}
            <select value={role} onChange={(event) => setRole(event.target.value as Role)}>
              {roles.map((value) => (
                <option key={value} value={value}>
                  {l(roleNames[value][0], roleNames[value][1])}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="admin-centre-options">
            <legend>{l('المراكز المسندة', 'Centres de rattachement')}</legend>
            {centres.map((centre) => (
              <label key={centre.id}>
                <input
                  type="checkbox"
                  checked={centreIds.includes(centre.id)}
                  onChange={(event) =>
                    setCentreIds(
                      event.target.checked
                        ? [...centreIds, centre.id]
                        : centreIds.filter((id) => id !== centre.id),
                    )
                  }
                />
                {b(centre.name)}
              </label>
            ))}
          </fieldset>
          {!!user && (
            <label className="admin-check">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
              />
              {l('حساب نشط', 'Compte actif')}
            </label>
          )}
          <label className="admin-check">
            <input
              type="checkbox"
              checked={demo}
              onChange={(event) => setDemo(event.target.checked)}
            />
            {l('هوية اصطناعية للعرض المحلي', 'Identité synthétique pour la démo locale')}
          </label>
          {editable && (
            <button type="submit" className="btn primary" disabled={centreIds.length === 0}>
              {l('حفظ الحساب', 'Enregistrer le compte')}
            </button>
          )}
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
      {!!details?.history.length && (
        <>
          <h4>{l('سجل التعديلات', 'Historique des modifications')}</h4>
          <ul>
            {details.history.map((entry) => (
              <li key={entry.id}>
                {date(entry.created_at)} ·{' '}
                {entry.action === 'create' ? l('إنشاء', 'Création') : l('تعديل', 'Modification')} ·{' '}
                <bdi>{entry.actor_id}</bdi>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
