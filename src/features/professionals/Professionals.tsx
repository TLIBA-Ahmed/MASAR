import { CalendarClock, Mail } from 'lucide-react';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useLocale } from '../../i18n';
import { Avatar, Badge, PageHeading, Panel, SectionHeading } from '../../components/ui';

export function Professionals() {
  const { l, b, t } = useLocale();
  const { data, session } = useWorkspace();
  const professional = data.professionals.find((profile) => profile.id === session?.professionalId);
  const colleagues = data.professionals.filter(
    (profile) => profile.centerId === session?.centerId && profile.id !== session?.professionalId,
  );
  return (
    <>
      <PageHeading
        title={t('professionals')}
        description={l(
          'تطّلع على دليل زملائك دون الوصول إلى حساباتهم.',
          'Retrouvez vos collègues sans accéder à leurs comptes.',
        )}
      />
      {professional && (
        <Panel className="professional-card">
          <SectionHeading title={l('حسابي', 'Mon compte')} />
          <div className="card-topline">
            <Avatar name={b(professional.name)} size="lg" color={1} />
            <Badge tone="green">{t(professional.role)}</Badge>
          </div>
          <h2>{b(professional.name)}</h2>
          {professional.specialty && <p>{b(professional.specialty)}</p>}
          {professional.email && (
            <span>
              <Mail size={14} />
              {professional.email}
            </span>
          )}
          {professional.availability && (
            <span>
              <CalendarClock size={14} />
              {professional.availability}
            </span>
          )}
          <div className="professional-contribution">
            <strong>
              {
                data.assignments.filter(
                  (assignment) => assignment.professionalId === professional.id,
                ).length
              }
            </strong>
            <small>
              {l('الملفات المسندة إليك (محاكاة)', 'Dossiers qui vous sont affectés (simulation)')}
            </small>
          </div>
        </Panel>
      )}
      <section
        className="colleague-directory"
        aria-label={l('دليل الزملاء', 'Annuaire des collègues')}
      >
        <SectionHeading
          title={l('زملاء المركز', 'Collègues du centre')}
          subtitle={l(
            'دليل للقراءة فقط: الاسم والصفة المهنية.',
            'Annuaire en lecture seule : nom et rôle professionnel.',
          )}
        />
        {colleagues.length ? (
          <ul className="colleague-grid">
            {colleagues.map((colleague, index) => (
              <li className="panel colleague-card" key={colleague.id}>
                <Avatar name={b(colleague.name)} color={index} />
                <div>
                  <strong>{b(colleague.name)}</strong>
                  <p>{t(colleague.role)}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p>{l('لا يوجد زملاء في هذا المركز.', 'Aucun collègue dans ce centre.')}</p>
        )}
      </section>
    </>
  );
}
