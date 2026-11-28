import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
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
  const groupsLink = (
    <Link className="button secondary" to={`/cases/${encodeURIComponent(caseId)}?tab=groups`}>
      <Users size={16} aria-hidden="true" /> {l('المجموعات', 'Groupes')}
    </Link>
  );
  return (
    <aside className="case-profile-context" aria-label={l('متابعة الطفل', 'Suivi de l’enfant')}>
      {showAttendance && attendance ? (
        <CaseAttendancePanel key={caseId} caseId={caseId} compact groupAction={groupsLink} />
      ) : (
        <div className="case-context-links">{groupsLink}</div>
      )}
    </aside>
  );
}
