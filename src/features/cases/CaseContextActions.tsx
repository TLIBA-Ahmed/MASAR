import { Link } from 'react-router-dom';
import { CalendarDays, Users } from 'lucide-react';
import { Panel } from '../../components/ui';
import { useLocale } from '../../i18n';
import { useAppStore } from '../../stores/app';
import { CaseAttendancePanel } from './CaseAttendancePanel';
import './case-context.css';

export function CaseContextActions({
  caseId,
  showAttendance = true,
}: {
  caseId: string;
  showAttendance?: boolean;
}) {
  const { l } = useLocale();
  const attendance = useAppStore(
    (state) => state.data.backend?.access[caseId]?.categories.educational?.read,
  );
  return (
    <aside className="case-profile-context" aria-label={l('متابعة الطفل', 'Suivi de l’enfant')}>
      <Panel className="case-context-links">
        <Link className="button secondary" to={`/cases/${caseId}?tab=groups`}>
          <Users size={16} /> {l('المجموعات', 'Groupes')}
        </Link>
        {attendance && (
          <Link className="button secondary" to={`/cases/${caseId}?tab=activities`}>
            <CalendarDays size={16} /> {l('الحضور والغياب', 'Présences et absences')}
          </Link>
        )}
      </Panel>
      {showAttendance && attendance && <CaseAttendancePanel key={caseId} caseId={caseId} compact />}
    </aside>
  );
}
