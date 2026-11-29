import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Download, ShieldCheck } from 'lucide-react';
import { Button, Field, Modal, PageHeading, Panel, SectionHeading } from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useLocale } from '../../i18n';
import { api, ApiError, apiSessionHeader } from '../../services/api';
import type { Bi } from '../../types';
import { UserAdministration } from './UserAdministration';
import { TemplateAdministration } from './TemplateAdministration';
import { GroupAdministration } from './GroupAdministration';
import './administration.css';

export interface AdminCentre {
  id: string;
  name: Bi;
  governorate_id: string;
  governorate_name: Bi;
}

interface Scope {
  level: 'regional' | 'national';
  centres: AdminCentre[];
}

const periods = {
  weekly: ['أسبوعية', 'Hebdomadaire'],
  monthly: ['شهرية', 'Mensuelle'],
  quarterly: ['ثلاثية', 'Trimestrielle'],
  annual: ['سنوية', 'Annuelle'],
  custom: ['مخصصة', 'Personnalisée'],
} as const;

const metrics = {
  centres: ['المراكز النشطة', 'Centres actifs'],
  registered: ['الملفات المفتوحة', 'Dossiers ouverts'],
  active: ['الملفات النشطة', 'Dossiers actifs'],
  activities: ['الحصص المنجزة', 'Séances réalisées'],
  assessments: ['التقييمات الأولية', 'Évaluations initiales'],
  pending_actions: ['ملفات في انتظار إجراء', 'Dossiers en attente d’une action'],
  present: ['الحضور', 'Présences'],
  absent: ['الغياب', 'Absences'],
  excused: ['الغياب المبرر', 'Absences excusées'],
  complete_documents: ['الوثائق المكتملة أو المعتمدة', 'Documents complétés ou validés'],
  recorded_documents: ['الوثائق المسجلة', 'Documents enregistrés'],
} as const;

type Period = keyof typeof periods;
type Metric = keyof typeof metrics;
type Count = number | null;
type Section = 'statistics' | 'users' | 'cases' | 'forms' | 'groups';

interface Statistics {
  period: { start: string; end: string; kind: Period };
  totals: Record<Metric, Count>;
  stages: { stage: number; count: Count }[];
  centres: { centre_id: string; registered: Count; active: Count }[];
  regions: { governorate_id: string; registered: Count; active: Count }[];
  trend: { date: string; registered: Count; activities: Count }[];
  saturated_codes: { governorate_id: string; sex_code: number }[];
}

interface CodeRow {
  child_code: string;
  centre_id: string;
  stage: number;
  status: string;
  opened_at: string;
}

export default function Administration() {
  const { session } = useWorkspace();
  const [params] = useSearchParams();
  const requestedCode = params.get('code') ?? '';
  const code = /^[a-z0-9-]{1,40}$/i.test(requestedCode) ? requestedCode : '';
  if (!session?.capabilities?.includes('platform.admin.read')) {
    return <Navigate to="/child-journey" replace />;
  }
  return (
    <AdministrationWorkspace
      key={`${session.sessionId ?? session.professionalId}:${code}`}
      initialCode={code}
    />
  );
}

function AdministrationWorkspace({ initialCode }: { initialCode: string }) {
  const { l, b } = useLocale();
  const [scope, setScope] = useState<Scope>();
  const [failed, setFailed] = useState(false);
  const [section, setSection] = useState<Section>(initialCode ? 'cases' : 'statistics');
  const [region, setRegion] = useState('');
  const [centre, setCentre] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api<Scope>('/admin/scope', undefined, { signal: controller.signal }).then(setScope, () => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, []);

  const centres = scope?.centres ?? [];
  const regions = new Map(centres.map((item) => [item.governorate_id, item.governorate_name]));
  const filters = new URLSearchParams();
  if (region) filters.set('governorate_id', region);
  if (centre) filters.set('centre_id', centre);
  const query = filters.toString();
  const sections = {
    statistics: l('المؤشرات', 'Indicateurs'),
    users: l('المستخدمون', 'Utilisateurs'),
    cases: l('رموز الملفات', 'Codes des dossiers'),
    forms: l('نماذج الاستمارات', 'Modèles de formulaires'),
    groups: l('المجموعات', 'Groupes'),
  };
  return (
    <div className="administration">
      <PageHeading
        eyebrow={l('الإدارة', 'Administration')}
        title={
          scope?.level === 'national'
            ? l('الإدارة الوطنية', 'Administration nationale')
            : l('الإدارة الجهوية', 'Administration régionale')
        }
        description={l(
          'إدارة الحسابات ومتابعة مؤشرات المراكز المصرح بها.',
          'Gérez les comptes et suivez les indicateurs des centres autorisés.',
        )}
      />
      {failed && (
        <p role="alert">{l('تعذّر فتح الإدارة.', 'Impossible d’ouvrir l’administration.')}</p>
      )}
      {!scope && !failed && <p role="status">{l('جار التحميل…', 'Chargement…')}</p>}
      {scope && (
        <>
          <nav className="admin-tabs" aria-label={l('أقسام الإدارة', 'Rubriques administratives')}>
            {(Object.keys(sections) as Section[]).map((item) => (
              <button
                key={item}
                type="button"
                className="btn"
                aria-pressed={section === item}
                onClick={() => setSection(item)}
              >
                {sections[item]}
              </button>
            ))}
          </nav>
          <div className="admin-filters">
            <label>
              {l('الولاية', 'Gouvernorat')}
              <select
                value={region}
                onChange={(event) => {
                  setRegion(event.target.value);
                  setCentre('');
                }}
              >
                <option value="">
                  {l('كل الولايات المصرح بها', 'Tous les gouvernorats autorisés')}
                </option>
                {[...regions].map(([id, name]) => (
                  <option key={id} value={id}>
                    {b(name)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l('المركز', 'Centre')}
              <select value={centre} onChange={(event) => setCentre(event.target.value)}>
                <option value="">{l('كل المراكز المصرح بها', 'Tous les centres autorisés')}</option>
                {centres
                  .filter((item) => !region || item.governorate_id === region)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {b(item.name)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div key={section + query}>
            {section === 'statistics' && <StatisticsPanel filters={query} centres={centres} />}
            {section === 'users' && (
              <UserAdministration
                filters={query}
                centres={centres}
                national={scope.level === 'national'}
              />
            )}
            {section === 'cases' && (
              <CodeRegister
                filters={query}
                centres={centres}
                national={scope.level === 'national'}
                initialCode={initialCode}
              />
            )}
            {section === 'forms' && (
              <TemplateAdministration national={scope.level === 'national'} />
            )}
            {section === 'groups' && (
              <GroupAdministration
                centres={centres.filter(
                  (entry) =>
                    (!region || entry.governorate_id === region) &&
                    (!centre || entry.id === centre),
                )}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StatisticsPanel({ filters, centres }: { filters: string; centres: AdminCentre[] }) {
  const { l, b, lang, date, number } = useLocale();
  const [period, setPeriod] = useState<Period>('monthly');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [stats, setStats] = useState<{ key: string; data?: Statistics }>();
  const [downloadError, setDownloadError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const query = new URLSearchParams(filters);
  query.set('period', period);
  const validPeriod = period !== 'custom' || Boolean(start && end && start <= end);
  if (period === 'custom' && validPeriod) {
    query.set('start', start);
    query.set('end', end);
  }
  const queryString = query.toString();
  const report = validPeriod && stats?.key === queryString ? stats.data : undefined;
  const format = (value: Count | undefined) => (value == null ? '—' : number(value));
  useEffect(() => {
    if (!validPeriod) return;
    const controller = new AbortController();
    api<Statistics>('/admin/stats?' + queryString, undefined, { signal: controller.signal }).then(
      (data) => setStats({ key: queryString, data }),
      () => {
        if (!controller.signal.aborted) setStats({ key: queryString });
      },
    );
    return () => controller.abort();
  }, [queryString, validPeriod]);

  async function download() {
    setDownloading(true);
    setDownloadError(false);
    try {
      const printQuery = new URLSearchParams(queryString);
      printQuery.set('language', lang);
      const response = await fetch('/api/v1/admin/reports/statistics.pdf?' + printQuery, {
        headers: apiSessionHeader(),
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `masar-statistiques-${lang}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Panel>
      <SectionHeading title={l('المؤشرات الإدارية', 'Indicateurs administratifs')} />
      <div className="admin-filters">
        <label>
          {l('الفترة', 'Période')}
          <select value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
            {(Object.keys(periods) as Period[]).map((item) => (
              <option key={item} value={item}>
                {l(periods[item][0], periods[item][1])}
              </option>
            ))}
          </select>
        </label>
        {period === 'custom' && (
          <>
            <label>
              {l('من', 'Du')}
              <input type="date" value={start} onChange={(event) => setStart(event.target.value)} />
            </label>
            <label>
              {l('إلى', 'Au')}
              <input type="date" value={end} onChange={(event) => setEnd(event.target.value)} />
            </label>
          </>
        )}
        <button
          type="button"
          className="btn primary"
          onClick={() => void download()}
          disabled={!report || downloading}
        >
          <Download size={16} aria-hidden /> {l('تنزيل التقرير PDF', 'Télécharger le rapport PDF')}
        </button>
      </div>
      {downloadError && (
        <p role="alert">{l('تعذّر إنشاء التقرير.', 'Impossible de générer le rapport.')}</p>
      )}
      {!validPeriod && (
        <p>
          {l(
            'حدد تاريخ بداية ونهاية صالحين.',
            'Sélectionnez des dates de début et de fin valides.',
          )}
        </p>
      )}
      {validPeriod && !report && (
        <p role="status">
          {stats?.key === queryString
            ? l('المؤشرات غير متاحة لهذه الفترة.', 'Indicateurs indisponibles pour cette période.')
            : l('جار التحميل…', 'Chargement…')}
        </p>
      )}
      {report && (
        <>
          <p>
            {date(report.period.start)} – {date(report.period.end)}
          </p>
          {!!report.saturated_codes?.length && (
            <p role="status">
              {l(
                'بلغت بعض سلاسل رموز الأطفال حدها الأقصى.',
                'Certaines séquences de codes enfants ont atteint leur limite.',
              )}{' '}
              {report.saturated_codes
                .map((item) => `${item.governorate_id}/0${item.sex_code}`)
                .join(' · ')}
            </p>
          )}
          <dl className="admin-metrics">
            {(Object.keys(metrics) as Metric[]).map((metric) => (
              <div key={metric}>
                <dt>{l(metrics[metric][0], metrics[metric][1])}</dt>
                <dd>{format(report.totals[metric])}</dd>
              </div>
            ))}
          </dl>
          <SectionHeading title={l('الملفات حسب المرحلة', 'Dossiers par étape')} />
          <ol className="admin-stage-bars">
            {report.stages.map((item) => (
              <li key={item.stage}>
                <span>
                  {l('المرحلة', 'Étape')} {item.stage}
                </span>
                <meter
                  value={item.count ?? 0}
                  max={Math.max(1, ...report.stages.map((stage) => stage.count ?? 0))}
                  aria-label={`${l('المرحلة', 'Étape')} ${item.stage}`}
                />
                <strong>{format(item.count)}</strong>
              </li>
            ))}
          </ol>
          <SectionHeading title={l('مقارنة المراكز', 'Comparaison des centres')} />
          <div className="admin-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">{l('المركز', 'Centre')}</th>
                  <th scope="col">{l(...metrics.registered)}</th>
                  <th scope="col">{l(...metrics.active)}</th>
                </tr>
              </thead>
              <tbody>
                {report.centres.map((item) => {
                  const centre = centres.find((entry) => entry.id === item.centre_id);
                  return (
                    <tr key={item.centre_id}>
                      <th scope="row">{centre ? b(centre.name) : item.centre_id}</th>
                      <td>{format(item.registered)}</td>
                      <td>{format(item.active)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {report.regions.length > 1 && (
            <div className="admin-table">
              <table>
                <caption>{l('مقارنة الولايات', 'Comparaison des gouvernorats')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{l('الولاية', 'Gouvernorat')}</th>
                    <th scope="col">{l(...metrics.registered)}</th>
                    <th scope="col">{l(...metrics.active)}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.regions.map((item) => {
                    const region = centres.find(
                      (entry) => entry.governorate_id === item.governorate_id,
                    );
                    return (
                      <tr key={item.governorate_id}>
                        <th scope="row">
                          {region ? b(region.governorate_name) : item.governorate_id}
                        </th>
                        <td>{format(item.registered)}</td>
                        <td>{format(item.active)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <SectionHeading title={l('التطور خلال الفترة', 'Évolution sur la période')} />
          <div className="admin-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">{l('التاريخ', 'Date')}</th>
                  <th scope="col">{l(...metrics.registered)}</th>
                  <th scope="col">{l(...metrics.activities)}</th>
                </tr>
              </thead>
              <tbody>
                {report.trend.map((item) => (
                  <tr key={item.date}>
                    <th scope="row">{date(item.date)}</th>
                    <td>{format(item.registered)}</td>
                    <td>{format(item.activities)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="admin-method">
            <ShieldCheck size={17} aria-hidden />
            {l(
              'تُحسب التسجيلات والحصص حسب التاريخ خلال الفترة. تعكس المراحل والملفات النشطة حالة الملفات المفتوحة إلى نهاية الفترة. تدل الشرطة على قيمة محجوبة لحماية السرية.',
              'Les ouvertures et les séances sont comptées à leur date. Les étapes et dossiers actifs reflètent l’état des dossiers ouverts à la fin de période. Un tiret signale une valeur masquée pour préserver la confidentialité.',
            )}
          </p>
        </>
      )}
    </Panel>
  );
}

function CodeRegister({
  filters,
  centres,
  national,
  initialCode,
}: {
  filters: string;
  centres: AdminCentre[];
  national: boolean;
  initialCode: string;
}) {
  const { l, b, date, t } = useLocale();
  const [search, setSearch] = useState(initialCode);
  const [offset, setOffset] = useState(0);
  const [correcting, setCorrecting] = useState<CodeRow>();
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{ key: string; cases?: CodeRow[] }>();
  const query = new URLSearchParams(filters);
  if (search) query.set('q', search);
  query.set('limit', '25');
  query.set('offset', String(offset));
  const queryKey = query.toString();
  const key = `${queryKey}:${reload}`;
  useEffect(() => {
    const controller = new AbortController();
    api<{ cases: CodeRow[] }>('/admin/cases?' + queryKey, undefined, {
      signal: controller.signal,
    }).then(
      ({ cases }) => setResult({ key, cases }),
      () => {
        if (!controller.signal.aborted) setResult({ key });
      },
    );
    return () => controller.abort();
  }, [key, queryKey]);
  const cases = result?.key === key ? result.cases : undefined;
  return (
    <Panel>
      <SectionHeading title={l('رموز الملفات', 'Codes des dossiers')} />
      {notice && (
        <p role="status">
          {l('تم تصحيح الرمز:', 'Code corrigé')} <bdi>{notice}</bdi>
        </p>
      )}
      {correcting && (
        <CodeCorrection
          record={correcting}
          centres={centres}
          close={() => setCorrecting(undefined)}
          saved={(code) => {
            setCorrecting(undefined);
            setNotice(code);
            setSearch(code);
            setOffset(0);
            setReload((value) => value + 1);
          }}
        />
      )}
      <div className="admin-filters">
        <label>
          {l('رمز الطفل', 'Code enfant')}
          <input
            dir="ltr"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value.replace(/[^a-z0-9-]/gi, '').slice(0, 40));
              setOffset(0);
            }}
          />
        </label>
      </div>
      {cases ? (
        <>
          <div className="admin-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">{l('رمز الطفل', 'Code enfant')}</th>
                  <th scope="col">{l('المركز', 'Centre')}</th>
                  <th scope="col">{l('المرحلة', 'Étape')}</th>
                  <th scope="col">{l('الحالة', 'Statut')}</th>
                  <th scope="col">{l('تاريخ الفتح', 'Ouverture')}</th>
                  {national && <th scope="col">{l('الإجراءات', 'Actions')}</th>}
                </tr>
              </thead>
              <tbody>
                {cases.map((item) => {
                  const centre = centres.find((entry) => entry.id === item.centre_id);
                  return (
                    <tr key={`${item.child_code}-${item.opened_at}`}>
                      <th scope="row">
                        <bdi>{item.child_code}</bdi>
                      </th>
                      <td>{centre ? b(centre.name) : item.centre_id}</td>
                      <td>{item.stage}</td>
                      <td>{t(item.status)}</td>
                      <td>{date(item.opened_at)}</td>
                      {national && (
                        <td>
                          {/^\d{8}$/.test(item.child_code) && (
                            <Button variant="secondary" onClick={() => setCorrecting(item)}>
                              {l('تصحيح الرمز', 'Corriger le code')}
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!cases.length && <p>{l('لا توجد نتائج.', 'Aucun résultat.')}</p>}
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
              disabled={cases.length !== 25}
              onClick={() => setOffset(offset + 25)}
            >
              {l('التالي', 'Suivant')}
            </button>
          </div>
        </>
      ) : (
        <p role="status">
          {result?.key === key
            ? l('السجل غير متاح.', 'Registre indisponible.')
            : l('جار التحميل…', 'Chargement…')}
        </p>
      )}
    </Panel>
  );
}

function CodeCorrection({
  record,
  centres,
  close,
  saved,
}: {
  record: CodeRow;
  centres: AdminCentre[];
  close: () => void;
  saved: (code: string) => void;
}) {
  const { l, b } = useLocale();
  const [centre, setCentre] = useState(record.centre_id);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    setBusy(true);
    setError('');
    try {
      const result = await api<{ child_code: string }>(
        '/admin/codes/' + encodeURIComponent(record.child_code) + '/correction',
        {
          reference_centre_id: centre,
          reason: reason.trim(),
        },
      );
      saved(result.child_code);
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.code === 'CHILD_CODE_ALREADY_CONSISTENT'
          ? l(
              'يتوافق الرمز الحالي مع المعلومات المسجلة.',
              'Le code actuel correspond aux informations enregistrées.',
            )
          : l('تعذّر تصحيح الرمز.', 'Impossible de corriger le code.'),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      title={l('تصحيح استثنائي للرمز', 'Correction exceptionnelle du code')}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="dialog-body">
          <p>
            <bdi>{record.child_code}</bdi>
          </p>
          <Field label={l('المركز المرجعي', 'Centre de référence')}>
            <select value={centre} onChange={(event) => setCentre(event.target.value)}>
              {centres.map((item) => (
                <option key={item.id} value={item.id}>
                  {b(item.name)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={l('سبب التصحيح', 'Motif de correction')}>
            <textarea
              required
              minLength={8}
              maxLength={800}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="dialog-footer">
          <Button type="button" variant="secondary" onClick={close} disabled={busy}>
            {l('إلغاء', 'Annuler')}
          </Button>
          <Button type="submit" disabled={busy || reason.trim().length < 8}>
            {l('تأكيد التصحيح', 'Confirmer la correction')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
