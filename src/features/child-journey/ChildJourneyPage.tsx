import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useLocale } from '../../i18n';
import { PageHeading } from '../../components/ui';
import { useAppStore } from '../../stores/app';
import { AssignedChildrenJourneyOverview } from './AssignedChildrenJourneyOverview';
import { AdministrationJourneyOverview } from './AdministrationJourneyOverview';
import './journey.css';
import './summaries.css';
import './journey-workspace.css';

export function ChildJourneyPage() {
  const { l } = useLocale();
  const canAdminister = useAppStore((state) =>
    state.session?.capabilities?.includes('platform.admin.read'),
  );
  return (
    <div className="child-journey-page journey-home">
      <PageHeading
        title={l('متابعة مسار الطفل', "Suivi du parcours de l'enfant")}
        description={l(
          'اختر طفلاً لفتح ملفه، أو افتح إحدى مراحل المسار.',
          'Choisissez un enfant pour ouvrir son dossier ou consultez une étape du parcours.',
        )}
      />
      {canAdminister ? <AdministrationJourneyOverview /> : <AssignedChildrenJourneyOverview />}
    </div>
  );
}

export function LegacyChildJourney() {
  const { caseId } = useParams();
  const [params] = useSearchParams();
  const stage = params.get('stage');
  const base = `/cases/${encodeURIComponent(caseId ?? '')}`;
  return (
    <Navigate to={stage && /^[1-5]$/.test(stage) ? `${base}/stages/${stage}` : base} replace />
  );
}
