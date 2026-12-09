import { ArrowDown, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { stages } from '../../config/workflow';
import { useLocale } from '../../i18n';
import type { Stage } from '../../types';
import { statusLabels } from './labels';
import type { JourneyCheckpointData } from './types';
import './stage-roadmap.css';

export function StageRoadmap({
  checkpoints,
  selected,
  individual = false,
  destination,
  onSelect,
}: {
  checkpoints: JourneyCheckpointData[];
  selected?: Stage;
  individual?: boolean;
  destination: (stage: Stage) => string;
  onSelect?: (stage: Stage) => void;
}) {
  const { b, l, lang } = useLocale();
  return (
    <nav className="stage-roadmap" aria-label={l('مراحل المسار', 'Étapes du parcours')}>
      <p className="stage-roadmap-hint">
        {l('مرّر أفقياً لرؤية كل المراحل', 'Faites défiler pour voir toutes les étapes')}
      </p>
      <div className="stage-roadmap-scroll" dir={individual ? 'ltr' : lang}>
        <ol className="stage-roadmap-rail">
          {stages.map(({ id, short, title }) => {
            const checkpoint = checkpoints.find((item) => item.id === id);
            const status = individual ? checkpoint?.status : undefined;
            const count = checkpoint?.childCount;
            const countLabel =
              count === undefined
                ? '—'
                : l(`${count} طفل`, `${count} enfant${count === 1 ? '' : 's'}`);
            return (
              <li key={id} data-stage={id} data-status={status} data-current={individual && checkpoint?.current || undefined} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                <Link
                  className="stage-roadmap-link"
                  to={destination(id)}
                  aria-current={
                    individual
                      ? checkpoint?.current
                        ? 'step'
                        : undefined
                      : selected === id
                        ? 'page'
                        : undefined
                  }
                  onClick={(event) => {
                    if (
                      !onSelect ||
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    )
                      return;
                    event.preventDefault();
                    onSelect(id);
                  }}
                >
                  <span className="stage-roadmap-marker" aria-hidden="true">
                    {id}
                  </span>
                  {individual && checkpoint?.current && (
                    <span className="stage-roadmap-current" aria-hidden="true"><ArrowDown size={24} /></span>
                  )}
                  <span className="stage-roadmap-card">
                    <span className="stage-roadmap-copy">
                      <span className="stage-roadmap-index">
                        {l(`المرحلة ${id}`, `Étape ${id}`)}
                      </span>
                      <strong>{l(title.ar, short.fr)}</strong>
                      <span className="stage-roadmap-detail">
                        {status ? b(statusLabels[status]) : countLabel}
                      </span>
                    </span>
                    <span className="stage-roadmap-action">
                      {individual
                        ? l('فتح المرحلة', 'Ouvrir l’étape')
                        : selected === id
                          ? l('عرض كل الأطفال', 'Voir tous les enfants')
                          : l('عرض الأطفال', 'Voir les enfants')}
                    <ArrowRight size={15} aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
