import { useState } from 'react';
import { Button } from '../../components/ui';
import { useLocale } from '../../i18n';
import { JourneySummaryCard } from './JourneySummaryCard';
import { JourneySummaryHistory } from './JourneySummaryHistory';
import { JourneySummaryReviewPanel } from './JourneySummaryReviewPanel';
import { StageEvidenceViewer } from './StageEvidenceViewer';
import type { JourneySummaries } from './summaryTypes';
import type { JourneyCheckpointData } from './types';
import { useJourneyResource } from './useJourneyResource';

export function StageSummary({
  caseId,
  checkpoint,
}: {
  caseId: string;
  checkpoint: JourneyCheckpointData;
}) {
  const { l, t } = useLocale();
  const [dialog, setDialog] = useState<'sources' | 'history' | 'review' | null>(null);
  const close = () => setDialog(null);
  const { data, error, retry } = useJourneyResource<JourneySummaries>(
    `/cases/${encodeURIComponent(caseId)}/journey/summaries`,
  );
  const card = data?.stages.find((stage) => stage.stage_id === checkpoint.id);
  if (error)
    return (
      <Button variant="secondary" onClick={retry}>
        {l('إعادة التحقق من الملخص', 'Vérifier à nouveau la synthèse')}
      </Button>
    );
  if (!data) return <p role="status">{t('loading')}</p>;
  if (!card)
    return <p>{l('لا ملخص متاح لهذه المرحلة.', 'Aucune synthèse disponible pour cette étape.')}</p>;
  return (
    <>
      <JourneySummaryCard
        data={card}
        checkpoint={checkpoint}
        selected
        onSources={() => setDialog('sources')}
        onHistory={() => setDialog('history')}
        onReview={() => setDialog('review')}
      />
      {dialog === 'sources' && (
        <StageEvidenceViewer
          caseId={caseId}
          stage={checkpoint.id}
          summaryId={card.summary.id}
          onClose={close}
        />
      )}
      {dialog === 'history' && (
        <JourneySummaryHistory caseId={caseId} stage={checkpoint.id} onClose={close} />
      )}
      {dialog === 'review' && (
        <JourneySummaryReviewPanel
          caseId={caseId}
          stage={checkpoint.id}
          cycle={card.cycle_id}
          canGenerate={data.permissions.generate}
          canReview={data.permissions.review}
          onChanged={retry}
          onClose={close}
        />
      )}
    </>
  );
}
