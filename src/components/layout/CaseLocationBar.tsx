import { Link, useLocation } from 'react-router-dom';
import { stages } from '../../config/workflow';
import { useLocale } from '../../i18n';
import { useAppStore } from '../../stores/app';
import { ProfessionalChildName } from '../../features/cases/ProfessionalChildName';
import { useJourneyResource } from '../../features/child-journey/useJourneyResource';
import type { Stage } from '../../types';
import './case-location-bar.css';

/** Route context is rebuilt from authorized projections on every navigation. */
export function CaseLocationBar() {
  const { pathname, search } = useLocation();
  const { l, b } = useLocale();
  const data = useAppStore((state) => state.data);
  const list = /^\/child-journey\/stages\/([1-5])$/.exec(pathname);
  const caseRoute = /^\/cases\/([^/]+)(?:\/stages\/([1-5]))?$/.exec(pathname);
  const formRoute = /^\/documents\/([^/]+)\/(F\d+)$/.exec(pathname);
  const caseId = caseRoute?.[1] ?? formRoute?.[1];
  const { data: journey } = useJourneyResource<{ child_code: string }>(
    caseId && data.backend?.access[caseId] ? `/cases/${encodeURIComponent(caseId)}/journey` : null,
  );
  if (!list && !caseId) return null;

  const folder = data.cases.find((item) => item.id === caseId);
  const child = data.children.find((item) => item.id === folder?.childId);
  const code = journey?.child_code || child?.child_code || caseId || '';
  const from = new URLSearchParams(search).get('fromStage');
  const stageId = (from && /^[1-5]$/.test(from) ? Number(from) : folder?.stage) as Stage | undefined;
  const stage = list ? Number(list[1]) as Stage : stageId;
  const stagePage = caseRoute?.[2] ? Number(caseRoute[2]) as Stage : undefined;
  const stageLabel = (id: Stage) => `${l('المرحلة', 'Étape')} ${id} · ${b(stages[id - 1].short)}`;
  const listPath = stage ? `/child-journey/stages/${stage}` : '/child-journey';
  const casePath = `/cases/${encodeURIComponent(caseId ?? '')}${stage ? `?fromStage=${stage}` : ''}`;
  const displayName = Boolean(caseId && data.backend?.access[caseId]);

  return <div className="case-location-bar">
    <nav aria-label={l('مسار التنقل', 'Fil de navigation')}>
      <ol>
        <li><Link to="/child-journey">{l('المسار', 'Parcours')}</Link></li>
        {stage && <li>{list ? <span aria-current="page">{stageLabel(stage)}</span> :
          <Link to={listPath}>{stageLabel(stage)}</Link>}</li>}
        {caseId && <li>{!stagePage && !formRoute ? <span aria-current="page">{l('ملف الطفل', 'Dossier central')}</span> :
          <Link to={casePath}>{l('ملف الطفل', 'Dossier central')}</Link>}</li>}
        {stagePage && <li><span aria-current="page">{stageLabel(stagePage)}</span></li>}
        {formRoute && stage && <li><Link to={`/cases/${encodeURIComponent(caseId ?? '')}/stages/${stage}?fromStage=${stage}`}>{stageLabel(stage)}</Link></li>}
        {formRoute && <li><span aria-current="page">{l('استمارة', 'Formulaire')} {formRoute[2]}</span></li>}
      </ol>
    </nav>
    {displayName && <div className="case-location-child" aria-label={l('الطفل في هذا الملف', 'Enfant de ce dossier')}>
      <strong><ProfessionalChildName caseId={caseId!} fallback={code} /></strong>
      <bdi>{code}</bdi>
    </div>}
  </div>;
}
