import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Search } from 'lucide-react';
import { Badge, Button, Empty, PageHeading, Panel, SectionHeading } from '../../components/ui';
import { stages } from '../../config/workflow';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useLocale } from '../../i18n';
import { useAppStore } from '../../stores/app';
import type { Bi, Stage } from '../../types';
import { StageRoadmap } from './StageRoadmap';
import { unloadedCheckpoints } from './labels';
import { useJourneyResource } from './useJourneyResource';

interface AdministrativeCase {
  child_code: string;
  centre_id: string;
  stage: Stage | null;
  status: string | null;
  opened_at: string;
}

const pageSize = 12;

export function AdministrationJourneyOverview({ stage }: { stage?: Stage }) {
  const { l, b, date, t } = useLocale();
  const [params, setParams] = useSearchParams();
  const initialCode = (params.get('code') ?? '').replace(/[^a-z\d-]/gi, '').slice(0, 40);
  const [typedCode, setCode] = useState<string | null>(null);
  const code = typedCode ?? initialCode;
  const query = useDebouncedValue(code.trim());
  const [offset, setOffset] = useState(0);
  const group = params.get('group') ?? '';
  const navigate = useNavigate();
  const destination = (id: Stage) => {
    const suffix = group ? '?' + new URLSearchParams({ group }) : '';
    return `/child-journey/stages/${id}${suffix}`;
  };
  const openStage = (id: Stage) => void navigate(destination(id));
  const filter = new URLSearchParams({ q: query, limit: String(pageSize), offset: String(offset) });
  if (stage) filter.set('stage', String(stage));
  if (group) filter.set('group_id', group);
  const countsFilter = new URLSearchParams(filter);
  countsFilter.delete('stage');
  countsFilter.delete('offset');
  countsFilter.set('limit', '1');
  const {
    data: result,
    error,
    retry,
  } = useJourneyResource<{
    cases: AdministrativeCase[];
    total: number;
    stages?: { stage: Stage; count: number }[];
  }>(`/admin/journeys/cases?${filter}`);
  const { data: overview } = useJourneyResource<{ stages: { stage: Stage; count: number }[] }>(
    stage ? `/admin/journeys/cases?${countsFilter}` : null,
  );
  const { data: scope } = useJourneyResource<{
    groups: { id: string; name: Bi; status: string }[];
  }>('/admin/groups');
  const counts = stage ? overview : result;
  const checkpoints = unloadedCheckpoints.map((item) => ({
    ...item,
    childCount: counts
      ? (counts.stages?.find((entry) => entry.stage === item.id)?.count ?? 0)
      : undefined,
  }));
  const roster = (
    <Panel className="journey-roster journey-admin-roster">
      <SectionHeading
        title={l('ملفات في النطاق الإداري', 'Dossiers du périmètre administratif')}
        subtitle={stage ? b(stages[stage - 1].title) : undefined}
        actions={result && <Badge>{result.total}</Badge>}
      />
      {error ? (
        <Empty
          title={l('تعذّر تحميل الملفات', 'Dossiers indisponibles')}
          action={<Button onClick={retry}>{l('إعادة المحاولة', 'Réessayer')}</Button>}
        />
      ) : !result ? (
        <p role="status">{t('loading')}</p>
      ) : result.cases.length ? (
        <div className="journey-child-list">
          {result.cases.map((item) => (
            <Link
              className="journey-child-card"
              key={item.child_code}
              to={`/administration/cases/${encodeURIComponent(item.child_code)}`}
            >
              <span className="journey-child-stage">{item.stage ?? '—'}</span>
              <div>
                <strong>
                  <bdi>{item.child_code}</bdi>
                </strong>
                <small>{date(item.opened_at)}</small>
              </div>
              <span className="journey-admin-open">
                {l('فتح الملف', 'Ouvrir le dossier')} <ArrowUpRight size={16} aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <Empty title={l('لا توجد ملفات مطابقة', 'Aucun dossier correspondant')} />
      )}
      {result && result.total > pageSize && (
        <div className="journey-context-actions">
          <Button
            variant="secondary"
            disabled={offset === 0}
            onClick={() => setOffset(offset - pageSize)}
          >
            {l('السابق', 'Précédent')}
          </Button>
          <Button
            variant="secondary"
            disabled={offset + pageSize >= result.total}
            onClick={() => setOffset(offset + pageSize)}
          >
            {l('التالي', 'Suivant')}
          </Button>
        </div>
      )}
    </Panel>
  );
  return (
    <>
      {stage && <div className="journey-work-search">
        <label className="search-input">
          <Search size={18} />
          <input
            type="search"
            aria-label={l('البحث برمز الطفل', 'Rechercher par code enfant')}
            placeholder={l('رمز الطفل', 'Code enfant')}
            value={code}
            maxLength={40}
            onChange={(event) => {
              setCode(event.target.value.replace(/[^a-z\d-]/gi, ''));
              setOffset(0);
            }}
          />
        </label>
        <select
          aria-label={l('المجموعة المصرح بها', 'Groupe autorisé')}
          value={group}
          onChange={(event) => {
            const next = new URLSearchParams(params);
            if (event.target.value) next.set('group', event.target.value);
            else next.delete('group');
            setParams(next, { replace: true });
            setOffset(0);
          }}
        >
          <option value="">{l('كل المجموعات المأذونة', 'Tous les groupes autorisés')}</option>
          {scope?.groups
            .filter((item) => item.status === 'ACTIVE')
            .map((item) => (
              <option key={item.id} value={item.id}>
                {b(item.name)}
              </option>
            ))}
        </select>
      </div>}
      {!stage ? <StageRoadmap
        checkpoints={checkpoints}
        onSelect={(id) => { setOffset(0); openStage(id); }}
        destination={destination}
      /> : roster}
    </>
  );
}

export function AdministrativeChildPage() {
  const { childCode = '' } = useParams();
  const { l, b, t, date } = useLocale();
  const admin = useAppStore((state) =>
    state.session?.capabilities?.includes('platform.admin.read'),
  );
  const valid = admin && /^[a-z\d-]{1,40}$/i.test(childCode);
  const { data, error, retry } = useJourneyResource<{ cases: AdministrativeCase[] }>(
    valid ? `/admin/cases/${encodeURIComponent(childCode)}` : null,
  );
  const { data: scope } = useJourneyResource<{ centres: { id: string; name: Bi }[] }>(
    valid ? '/admin/scope' : null,
  );
  return (
    <>
      <PageHeading title={l('الملف الإداري للطفل', 'Dossier administratif de l’enfant')} />
      {!valid || error ? (
        <Empty
          title={l(
            'ملف غير متاح في النطاق الإداري',
            'Dossier indisponible dans le périmètre administratif',
          )}
          action={error && <Button onClick={retry}>{l('إعادة المحاولة', 'Réessayer')}</Button>}
        />
      ) : !data ? (
        <p role="status">{t('loading')}</p>
      ) : (
        <Panel className="admin-journey-selection">
          <h2>
            <bdi>{childCode}</bdi>
          </h2>
          {data.cases.map((item, index) => {
            const centre = scope?.centres.find((value) => value.id === item.centre_id);
            return (
              <dl key={index}>
                <div>
                  <dt>{l('الحالة', 'Statut')}</dt>
                  <dd>{item.status ? t(item.status) : '—'}</dd>
                </div>
                <div>
                  <dt>{l('المركز', 'Centre')}</dt>
                  <dd>{centre ? b(centre.name) : item.centre_id}</dd>
                </div>
                <div>
                  <dt>{l('المرحلة', 'Étape')}</dt>
                  <dd>{item.stage ? b(stages[item.stage - 1].title) : '—'}</dd>
                </div>
                <div>
                  <dt>{l('تاريخ الفتح', 'Date d’ouverture')}</dt>
                  <dd>{date(item.opened_at)}</dd>
                </div>
              </dl>
            );
          })}
        </Panel>
      )}
    </>
  );
}
