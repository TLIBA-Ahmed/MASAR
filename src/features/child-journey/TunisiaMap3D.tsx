import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Focus, Minus, Plus, RotateCcw, RotateCw, Route } from 'lucide-react';
import { useLocale } from '../../i18n';
import { IconButton } from '../../components/ui';
import { JourneyCheckpoint } from './JourneyCheckpoint';
import { journeyGeometry, type JourneyMapLayout, svgRoad } from './mapGeometry';
import type { MapPositions, MapScene } from './TunisiaScene';
import type { JourneyCheckpointData } from './types';
import type { Stage } from '../../types';

const WebGL = lazy(() => import('./TunisiaWebGL'));
export function TunisiaMap3D({
  checkpoints,
  selected,
  onSelect,
  hasExtension = false,
  overview = false,
  onPositions,
  summaryView = false,
}: {
  checkpoints: JourneyCheckpointData[];
  selected: Stage | null;
  onSelect: (id: Stage) => void;
  hasExtension?: boolean;
  overview?: boolean;
  onPositions?: (positions: MapPositions) => void;
  summaryView?: boolean;
}) {
  const { l, b } = useLocale();
  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const [layoutPreference, setLayout] = useState<JourneyMapLayout>('horizontal');
  const layout = summaryView ? 'perspective' : layoutPreference;
  const [unavailable, setUnavailable] = useState(false);
  const [positions, setPositions] = useState<MapPositions>({});
  const [zoom2d, setZoom2d] = useState(1);
  const [viewport, setViewport] = useState({ width: 1000, height: 365 });
  const geometry = journeyGeometry(layout);
  const { width: graphicWidth, height: graphicHeight } = geometry;
  const svgCentre = { x: graphicWidth / 2, y: graphicHeight / 2 };
  const gradientId = useId();
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<MapScene | null>(null);
  const onReady = useCallback((value: MapScene | null) => {
    scene.current = value;
  }, []);
  const onProject = useCallback(
    (value: MapPositions) => {
      setPositions(value);
      onPositions?.(value);
    },
    [onPositions],
  );
  const onFailure = useCallback(() => {
    setUnavailable(true);
    setMode('2d');
  }, []);
  useEffect(() => {
    if (selected && mode === '3d') scene.current?.focus(selected);
  }, [selected, mode]);
  useEffect(() => {
    if (!host.current) return;
    const element = host.current;
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width && height) setViewport({ width, height });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, []);
  const { width, height } = viewport;
  useEffect(() => {
    if (mode !== '2d') return;
    const scale = Math.min(width / geometry.width, height / geometry.height) * zoom2d;
    const projected: MapPositions = {};
    for (let id = 1; id <= 5; id++) {
      const [x, y] = geometry.svgPoint(geometry.points[id as Stage]);
      projected[id] = {
        x: 50 + (((x - geometry.width / 2) * scale) / width) * 100,
        y: 50 + (((y - geometry.height / 2) * scale) / height) * 100,
        visible: true,
      };
    }
    onProject(projected);
  }, [mode, geometry, zoom2d, width, height, onProject]);
  const roadPath = mode === '2d' ? svgRoad(geometry.segments, geometry.svgPoint) : '';
  const roadSurface =
    mode === '2d'
      ? `M${geometry.surface.map((point) => geometry.svgPoint(point).join(',')).join(' L')} Z`
      : '';
  return (
    <section
      className={`tunisia-map-card ${overview ? 'is-overview' : ''}`}
      aria-label={l('مسار تفاعلي من خمس مراحل', 'Parcours interactif en cinq étapes')}
    >
      <div className="journey-map-topline">
        <span>
          <Route size={18} aria-hidden="true" />
          {l('مراحل المسار', 'Étapes du parcours')}
        </span>
        <div
          className="journey-view-toggle"
          aria-label={l('طريقة عرض المسار', 'Mode d’affichage du parcours')}
        >
          <button
            type="button"
            aria-pressed={mode === '3d'}
            disabled={unavailable}
            onClick={() => setMode('3d')}
          >
            3D
          </button>
          <button type="button" aria-pressed={mode === '2d'} onClick={() => setMode('2d')}>
            2D
          </button>
          {!summaryView && (
            <button
              type="button"
              aria-pressed={layout === 'perspective'}
              onClick={() => {
                setLayout((value) => (value === 'horizontal' ? 'perspective' : 'horizontal'));
                setZoom2d(1);
              }}
            >
              {l('منظور', 'Perspective')}
            </button>
          )}
        </div>
      </div>
      {unavailable && (
        <p className="journey-fallback-notice" role="status">
          {l('تم تفعيل العرض التفاعلي ثنائي الأبعاد.', 'Le parcours interactif est affiché en 2D.')}
        </p>
      )}
      <div className="journey-map-scroll" dir="ltr" data-layout={layout}>
        <div
          className="tunisia-map-viewport"
          ref={host}
          dir="ltr"
          data-mode={mode}
          data-layout={layout}
        >
          {mode === '3d' ? (
            <Suspense
              fallback={
                <div className="map-loading" role="status">
                  {l('تحميل المسار ثلاثي الأبعاد…', 'Chargement du parcours 3D…')}
                </div>
              }
            >
              <WebGL
                loop={hasExtension}
                layout={layout}
                onReady={onReady}
                onProject={onProject}
                onFailure={onFailure}
              />
            </Suspense>
          ) : (
            <svg
              className="tunisia-svg"
              viewBox={`0 0 ${graphicWidth} ${graphicHeight}`}
              role="img"
              aria-label={l(
                'طريق بمنظور متدرّج يربط المحطات الخمس للمسار',
                'Route en perspective reliant les cinq étapes du parcours',
              )}
            >
              <defs>
                <linearGradient id={gradientId} x1="0%" x2="100%" y1="0%" y2="100%">
                  <stop stopColor="#17516b" />
                  <stop offset="1" stopColor="#14273a" />
                </linearGradient>
              </defs>
              <g
                transform={`translate(${svgCentre.x} ${svgCentre.y}) scale(${zoom2d}) translate(${-svgCentre.x} ${-svgCentre.y})`}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={roadSurface} fill="#143b4b" opacity=".16" transform="translate(0 5)" />
                <path
                  d={roadSurface}
                  fill={`url(#${gradientId})`}
                  stroke="#d5e5e9"
                  strokeWidth="2"
                />
                <path
                  data-testid="journey-road-2d"
                  d={roadPath}
                  stroke="#deedf0"
                  strokeWidth="2.4"
                  strokeDasharray="16 11"
                />
                {hasExtension && (
                  <path
                    data-testid="rehabilitation-loop-2d"
                    d={svgRoad([geometry.extension], geometry.svgPoint)}
                    stroke="#d49137"
                    strokeWidth="3"
                    strokeDasharray="6 5"
                  />
                )}
              </g>
            </svg>
          )}
          {checkpoints.map(
            (s) =>
              positions[s.id] && (
                <JourneyCheckpoint
                  key={s.id}
                  checkpoint={s}
                  selected={selected === s.id}
                  position={positions[s.id]}
                  onSelect={onSelect}
                />
              ),
          )}
          <div className="journey-map-controls" dir="ltr">
            <IconButton
              label={l('تكبير', 'Zoom avant')}
              onClick={() =>
                mode === '3d'
                  ? scene.current?.zoom(0.86)
                  : setZoom2d((z) => Math.min(1.45, z + 0.12))
              }
            >
              <Plus size={17} />
            </IconButton>
            <IconButton
              label={l('تصغير', 'Zoom arrière')}
              onClick={() =>
                mode === '3d'
                  ? scene.current?.zoom(1.16)
                  : setZoom2d((z) => Math.max(0.65, z - 0.12))
              }
            >
              <Minus size={17} />
            </IconButton>
            {mode === '3d' && (
              <>
                <IconButton
                  label={l('دوران لليسار', 'Tourner à gauche')}
                  onClick={() => scene.current?.rotate(-0.25)}
                >
                  <RotateCcw size={16} />
                </IconButton>
                <IconButton
                  label={l('دوران لليمين', 'Tourner à droite')}
                  onClick={() => scene.current?.rotate(0.25)}
                >
                  <RotateCw size={16} />
                </IconButton>
              </>
            )}
            <IconButton
              label={l('إعادة ضبط العرض', 'Réinitialiser la vue')}
              onClick={() => {
                scene.current?.reset();
                setZoom2d(1);
              }}
            >
              <Focus size={17} />
            </IconButton>
          </div>
        </div>
      </div>
      {layout === 'horizontal' && (
        <p className="journey-swipe-hint">
          {l(
            'مرّر أفقيًا لعرض المراحل الخمس',
            'Faites défiler horizontalement pour voir les cinq étapes',
          )}
        </p>
      )}
      {!overview && (
        <div className="journey-map-legend">
          {(['completed', 'current', 'pending', 'notStarted', 'future'] as const).map((status) => (
            <span key={status}>
              <i className={`legend-${status}`} />
              {b(
                {
                  completed: { ar: 'مكتملة', fr: 'Terminée' },
                  current: { ar: 'حالية', fr: 'Actuelle' },
                  pending: { ar: 'في الانتظار', fr: 'En attente' },
                  notStarted: { ar: 'لم تبدأ', fr: 'À venir' },
                  future: { ar: 'مستقبلية', fr: 'Future' },
                }[status],
              )}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
