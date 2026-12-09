import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLocale } from '../../i18n';
import { Badge, Button, Empty, Panel } from '../../components/ui';
import { ChildEvolutionDashboard } from './ChildEvolutionDashboard';
import { StageRoadmap } from './StageRoadmap';
import { JourneyTimeline } from './JourneyTimeline';
import { RehabilitationCycleHistory } from './RehabilitationCycleHistory';
import { useJourneyResource } from './useJourneyResource';
import type { ChildJourney } from './types';
import type { Stage } from '../../types';
import './journey.css';
import './summaries.css';
import './journey-workspace.css';

export function CaseJourneyRoadmap({
  caseId,
  history = false,
}: {
  caseId: string;
  history?: boolean;
}) {
  const { l, date, t } = useLocale();
  const navigate = useNavigate();
  const location = useLocation();
  const fromStage = new URLSearchParams(location.search).get('fromStage');
  const stageSuffix = fromStage && /^[1-5]$/.test(fromStage) ? `?fromStage=${fromStage}` : '';
  const base = `/cases/${encodeURIComponent(caseId)}`;
  const { data, error, retry } = useJourneyResource<ChildJourney>(`${base}/journey`);
  const openStage = (stage: Stage) => void navigate(`${base}/stages/${stage}${stageSuffix}`);
  if (error)
    return (
      <Empty
        title={l(
          'المسار غير متاح ضمن نطاق الوصول الحالي',
          'Parcours indisponible dans le périmètre actuel',
        )}
        action={<Button onClick={retry}>{l('إعادة التحقق', 'Vérifier à nouveau')}</Button>}
      />
    );
  if (!data)
    return (
      <Panel>
        <p role="status">{t('loading')}</p>
      </Panel>
    );
  if (history)
    return (
      <div className="case-journey-history">
        <RehabilitationCycleHistory journey={data} />
        {data.otherCases?.length > 0 && (
          <Panel>
            <h2>{l('الملفات السابقة المأذونة', 'Autres dossiers autorisés')}</h2>
            <ul className="journey-document-list">
              {data.otherCases.map((folder) => (
                <li key={folder.id}>
                  <Link className="text-link" to={`/cases/${folder.id}`}>
                    <bdi>{folder.id}</bdi>
                  </Link>
                  <span>
                    {date(folder.openedAt)} · {l('الدورة', 'Cycle')} {folder.cycle}
                  </span>
                  <Badge>{t(folder.status)}</Badge>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <JourneyTimeline
          caseId={caseId}
          events={data.events}
          onSelect={(event) => openStage(event.stage)}
        />
      </div>
    );
  return (
    <div className="case-journey-roadmap">
      <StageRoadmap
        individual
        checkpoints={data.checkpoints}
        destination={(stage) => `${base}/stages/${stage}${stageSuffix}`}
      />
      <details className="case-journey-metrics">
        <summary>
          {l(
            'المؤشرات الوثائقية وتتبع المرافقة',
            'Indicateurs documentaires et suivi de l’accompagnement',
          )}
        </summary>
        <ChildEvolutionDashboard journey={data} />
      </details>
    </div>
  );
}
