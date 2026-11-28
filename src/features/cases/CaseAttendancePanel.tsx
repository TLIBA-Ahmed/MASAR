import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { RecommendationLink } from '../../components/recommendations/RecommendationLink';
import { Badge, Field, Panel, SectionHeading } from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useLocale } from '../../i18n';

export function CaseAttendancePanel({
  caseId,
  compact = false,
}: {
  caseId: string;
  compact?: boolean;
}) {
  const { data } = useWorkspace();
  const { l, t, b, date } = useLocale();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  if (!data.backend?.access[caseId]?.categories.educational?.read) return null;

  const entries = data.sessions
    .flatMap((session) => {
      const participant = session.participants.find((value) => value.caseId === caseId);
      return participant ? [{ session, participant }] : [];
    })
    .filter(({ session }) => (!start || session.date >= start) && (!end || session.date <= end))
    .toSorted((left, right) => right.session.date.localeCompare(left.session.date));
  const visible = compact ? entries.slice(0, 3) : entries;
  return (
    <Panel className="case-attendance">
      <SectionHeading
        title={l('الحضور والغياب', 'Présences et absences')}
        actions={
          !compact && (
            <>
              <Link
                className="button secondary"
                to={`/attendance?caseId=${encodeURIComponent(caseId)}`}
              >
                <CalendarDays size={16} /> {l('جدول الحصص', 'Calendrier des séances')}
              </Link>
              <RecommendationLink contexts={['workshops', 'support-activities']} caseId={caseId}>
                {l('برمجة نشاط', 'Programmer une activité')}
              </RecommendationLink>
            </>
          )
        }
      />
      {!compact && (
        <div className="case-attendance-period">
          <Field label={l('من تاريخ', 'Depuis le')}>
            <input
              type="date"
              value={start}
              max={end || undefined}
              onChange={(event) => setStart(event.target.value)}
            />
          </Field>
          <Field label={l('إلى تاريخ', 'Jusqu’au')}>
            <input
              type="date"
              value={end}
              min={start || undefined}
              onChange={(event) => setEnd(event.target.value)}
            />
          </Field>
        </div>
      )}
      {visible.length ? (
        <ul className="case-attendance-rows">
          {visible.map(({ session, participant }) => {
            const activity = data.activities.find((item) => item.id === session.activityId);
            const completed = session.status === 'completed';
            return (
              <li key={session.id}>
                <Link
                  to={`/attendance?caseId=${encodeURIComponent(caseId)}&session=${encodeURIComponent(session.id)}`}
                >
                  <span>
                    {activity ? b(activity.title) : t('sessions')}
                    <small>{date(session.date)}</small>
                  </span>
                  <Badge
                    tone={completed && participant.attendance === 'present' ? 'green' : 'neutral'}
                  >
                    {t(completed ? participant.attendance : session.status)}
                  </Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>{l('لا حصص مسجلة في هذه الفترة.', 'Aucune séance pour cette période.')}</p>
      )}
      {compact && (
        <Link className="text-link" to={`/cases/${encodeURIComponent(caseId)}?tab=activities`}>
          {l('عرض سجل الحضور', 'Voir le registre de présence')}
        </Link>
      )}
    </Panel>
  );
}
