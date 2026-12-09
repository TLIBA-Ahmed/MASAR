import { useState } from 'react';
import { Navigate, useMatch, useParams, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useLocale } from '../../i18n';
import { Button, PageHeading } from '../../components/ui';
import { NewCaseModal } from '../cases/CaseList';
import { stages } from '../../config/workflow';
import { useAppStore } from '../../stores/app';
import { LandingSearch } from './LandingSearch';
import { AssignedChildrenJourneyOverview } from './AssignedChildrenJourneyOverview';
import { AdministrationJourneyOverview } from './AdministrationJourneyOverview';
import './journey.css';
import './summaries.css';
import './journey-workspace.css';

export function ChildJourneyPage() {
  const { l } = useLocale();
  const match = useMatch('/child-journey/stages/:stageId');
  const stage = stages.find((item) => String(item.id) === match?.params.stageId)?.id;
  const [register, setRegister] = useState(false);
  const canCreate = useAppStore((state) => state.session?.capabilities?.includes('cases.create'));
  const canAdminister = useAppStore((state) =>
    state.session?.capabilities?.includes('platform.admin.read'),
  );
  if (match && !stage) return <Navigate to="/child-journey" replace />;
  return (
    <div className={`child-journey-page ${stage ? 'journey-stage-list' : 'journey-home'}`}>
      <PageHeading
        title={stage ? l('ملفات المرحلة', "Dossiers de l'étape") : l('مسار الطفل', "Parcours de l'enfant")}
        description={stage ? l('اختر ملف طفل لفتح مساره.', "Choisissez un dossier pour ouvrir le parcours de l'enfant.") : undefined}
      />
      {!stage && <LandingSearch />}
      {canAdminister ? <AdministrationJourneyOverview stage={stage} /> : (
        <AssignedChildrenJourneyOverview
          stage={stage}
          registerAction={stage === 1 && canCreate && (
            <Button onClick={() => setRegister(true)}>
              <Plus size={18} /> {l('إضافة طفل', 'Ajouter un enfant')}
            </Button>
          )}
        />
      )}
      {stage === 1 && canCreate && register && <NewCaseModal open onClose={() => setRegister(false)} />}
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
