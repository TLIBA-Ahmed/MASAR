import { useState, type CSSProperties } from 'react';
import { Check, Clock3, Circle, CircleDot, LockKeyhole } from 'lucide-react';
import { useLocale } from '../../i18n';
import { statusLabels } from './labels';
import { JourneyCheckpointTooltip } from './JourneyCheckpointTooltip';
import type { JourneyCheckpointData } from './types';
import type { Stage } from '../../types';

export function JourneyCheckpoint({
  checkpoint: s,
  selected,
  onSelect,
  position,
}: {
  checkpoint: JourneyCheckpointData;
  selected: boolean;
  onSelect: (id: Stage) => void;
  position: { x: number; y: number; visible: boolean };
}) {
  const { l, b } = useLocale();
  const [hover, setHover] = useState(false);
  const detail =
    s.childCount === undefined
      ? b(statusLabels[s.status])
      : l(
          s.childCount === 1 ? 'طفل واحد' : `${s.childCount} أطفال`,
          `${s.childCount} ${s.childCount === 1 ? 'enfant' : 'enfants'}`,
        );
  const Icon =
    s.status === 'completed'
      ? Check
      : s.status === 'pending'
        ? Clock3
        : s.current || s.status === 'current'
          ? CircleDot
          : s.future
            ? LockKeyhole
            : Circle;
  return (
    <div
      className={`journey-map-checkpoint state-${s.status} ${s.current ? 'is-current' : ''} ${selected ? 'is-selected' : ''} checkpoint-${s.id}`}
      data-label-side={position.x >= 50 ? 'left' : 'right'}
      data-tooltip-placement={position.y < 43 ? 'below' : 'above'}
      data-future={s.future || undefined}
      style={
        {
          '--checkpoint-x': `${position.x}cqw`,
          left: `${position.x}%`,
          top: `${position.y}%`,
          visibility: position.visible ? 'visible' : 'hidden',
        } as CSSProperties
      }
    >
      <button
        type="button"
        onClick={() => onSelect(s.id)}
        aria-current={s.current ? 'step' : undefined}
        aria-pressed={selected}
        aria-label={`${l('المرحلة', 'Étape')} ${s.id} — ${b(s.title)}`}
        aria-describedby={hover ? `checkpoint-tip-${s.id}` : undefined}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
      >
        <span className="checkpoint-pin" aria-hidden="true">
          <span className="checkpoint-pin-icon">
            <Icon size={14} strokeWidth={2.5} />
          </span>
        </span>
        <span className="checkpoint-label">
          <small>
            0{s.id} · {detail}
          </small>
          <strong>{b(s.short)}</strong>
          {s.future && (s.childCount !== undefined || s.status !== 'future') && (
            <em>{l('مستقبلية', 'Future')}</em>
          )}
        </span>
      </button>
      {hover && <JourneyCheckpointTooltip checkpoint={s} />}
    </div>
  );
}
