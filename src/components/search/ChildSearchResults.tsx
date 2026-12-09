import { Link } from 'react-router-dom';
import { ArrowUpLeft, UserRound } from 'lucide-react';
import { useLocale } from '../../i18n';
import { ProfessionalChildName } from '../../features/cases/ProfessionalChildName';
import type { JourneyOverview } from '../../features/child-journey/types';
import { Badge } from '../ui';

export function ChildSearchResults({
  children,
  onOpen,
}: {
  children: JourneyOverview['children'];
  onOpen: () => void;
}) {
  const { l } = useLocale();
  if (!children.length) return null;
  return (
    <section className="instant-search-pages" aria-label={l('الأطفال', 'Enfants')}>
      <h3 className="search-category-heading">{l('الأطفال', 'Enfants')}</h3>
      {children.slice(0, 5).map(({ id, child_code }) => (
        <Link
          key={id}
          to={`/cases/${encodeURIComponent(id)}`}
          className="search-result"
          onClick={onOpen}
        >
          <span className="soft-icon">
            <UserRound size={16} />
          </span>
          <div>
            <h4>
              <bdi>
                <ProfessionalChildName
                  caseId={id}
                  fallback={l('ملف الطفل', 'Dossier de l’enfant')}
                />
              </bdi>
            </h4>
            <Badge>
              <bdi>{child_code ?? id}</bdi>
            </Badge>
          </div>
          <ArrowUpLeft className="direction-arrow" size={16} />
        </Link>
      ))}
    </section>
  );
}
