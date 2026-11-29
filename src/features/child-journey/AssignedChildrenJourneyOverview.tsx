import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Search, Users } from 'lucide-react';
import { useLocale } from '../../i18n';
import { Badge, Button, Empty, Panel, SectionHeading } from '../../components/ui';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { ProfessionalChildName } from '../cases/ProfessionalChildName';
import { TunisiaMap3D } from './TunisiaMap3D';
import { useJourneyResource } from './useJourneyResource';
import { unloadedCheckpoints } from './labels';
import type { JourneyOverview } from './types';
import type { Stage } from '../../types';

export function AssignedChildrenJourneyOverview({ stage }: { stage?: Stage }) {
  const { l, b, date, t } = useLocale();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim());
  const group = params.get('group') ?? '';
  const { data, error, retry } = useJourneyResource<JourneyOverview>(
    '/journeys/assigned/search',
    JSON.stringify({ q: search, group_id: group || null }),
  );
  const { data: scope } = useJourneyResource<{ groups: JourneyOverview['groups'] }>(
    '/me/assigned-groups',
  );
  const children = data?.children.filter((item) => !stage || item.stage === stage) ?? [];
  const resultsFirst = Boolean(!stage && (group || query.trim()));
  const roster = (
    <Panel className="journey-roster">
      <SectionHeading
        title={l('الأطفال في نطاق متابعتك', 'Enfants dans votre périmètre')}
        actions={data && <Badge>{children.length}</Badge>}
      />
      {error ? (
        <Empty
          title={l('المسارات غير متاحة ضمن هذا النطاق', 'Parcours indisponibles dans ce périmètre')}
          action={<Button onClick={retry}>{l('إعادة المحاولة', 'Réessayer')}</Button>}
        />
      ) : !data ? (
        <p role="status">{t('loading')}</p>
      ) : children.length ? (
        <div className="journey-child-list">
          {children.map((item) => (
            <Link key={item.id} to={`/cases/${item.id}`} className="journey-child-card">
              <span className="journey-child-stage">0{item.stage}</span>
              <div>
                <strong>
                  <bdi>
                    <ProfessionalChildName
                      caseId={item.id}
                      fallback={item.child_code ?? b(item.name)}
                    />
                  </bdi>
                </strong>
                <small>
                  <bdi className="mono">{item.child_code ?? b(item.name)}</bdi> ·{' '}
                  {item.nextDue ? date(item.nextDue) : t(item.status)}
                </small>
              </div>
              <ArrowUpRight size={18} />
            </Link>
          ))}
        </div>
      ) : (
        <Empty title={l('لا أطفال مطابقون', 'Aucun enfant correspondant')} />
      )}
    </Panel>
  );
  return (
    <>
      <div className="journey-work-search">
        <label className="search-input">
          <Search size={18} />
          <input
            type="search"
            value={query}
            maxLength={200}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={l('البحث عن طفل', 'Rechercher un enfant')}
            placeholder={l('الاسم أو رمز الطفل', 'Nom, prénom ou code enfant')}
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
          }}
        >
          <option value="">{l('كل المجموعات المأذونة', 'Tous les groupes autorisés')}</option>
          {scope?.groups.map((item) => (
            <option key={item.group_id} value={item.group_id}>
              {b(item.group_name)}
            </option>
          ))}
        </select>
      </div>
      {resultsFirst && roster}
      {!stage && (
        <TunisiaMap3D
          overview
          checkpoints={data?.checkpoints ?? unloadedCheckpoints}
          selected={null}
          onSelect={(id) =>
            void navigate(
              `/child-journey/stages/${id}${group ? '?' + new URLSearchParams({ group }) : ''}`,
            )
          }
        />
      )}
      {!resultsFirst && roster}
      {!stage && (
        <Link className="text-link journey-assigned-link" to="/assigned-children">
          <Users size={16} /> {t('assignedChildren')}
        </Link>
      )}
    </>
  );
}
