import type { Stage } from '../../types';

export type RoadPoint = [number, number];
export type RoadSegment = [RoadPoint, RoadPoint, RoadPoint, RoadPoint];
export type JourneyMapLayout = 'horizontal' | 'perspective';

const entrance: RoadPoint = [4.45, 6.6];
const horizon: RoadPoint = [-0.78, -5.05];
const middleBend: RoadPoint = [0.25, 1.02];

export const points: Record<Stage, RoadPoint> = {
  1: [2.4, 5.24],
  2: [-2.96, 2.38],
  3: [2.25, -0.05],
  4: [-1.68, -2.09],
  5: [0.98, -3.86],
};

// Fixed symbolic anchors, ordered from the foreground to the horizon.
export const roadSegments: RoadSegment[] = [
  [entrance, [3.82, 6.11], [3, 5.64], points[1]],
  [points[1], [0.78, 4.16], [-2.96, 4.12], points[2]],
  [points[2], [-2.96, 1.28], [-1, 1.32], middleBend],
  [middleBend, [1.25, 0.78], [2.25, 0.96], points[3]],
  [points[3], [2.25, -1.13], [-1.68, -1.04], points[4]],
  [points[4], [-1.68, -2.88], [0.98, -2.99], points[5]],
  [points[5], [0.98, -4.28], [-0.2, -4.32], horizon],
];

export const roadExtension: RoadSegment = [points[4], [-1.85, -0.94], [0.48, 0.22], points[3]];

export function roadHalfWidth([, z]: RoadPoint) {
  const depth = (z - horizon[1]) / (entrance[1] - horizon[1]);
  return 0.065 + 1.27 * depth ** 2;
}

const samplesPerSegment = 24;
function sampleRoad(segments: RoadSegment[]) {
  return [
    segments[0][0],
    ...segments.flatMap(([start, first, second, end]) =>
      Array.from({ length: samplesPerSegment }, (_, index): RoadPoint => {
        const t = (index + 1) / samplesPerSegment;
        const inv = 1 - t;
        const coordinate = (axis: 0 | 1) =>
          inv ** 3 * start[axis] +
          3 * inv ** 2 * t * first[axis] +
          3 * inv * t ** 2 * second[axis] +
          t ** 3 * end[axis];
        return [coordinate(0), coordinate(1)];
      }),
    ),
  ];
}

export function roadOutline(centres: RoadPoint[], halfWidth: (point: RoadPoint) => number) {
  const last = centres.length - 1;
  const bearings = centres.map((_, i) => {
    const before = centres[Math.max(0, i - 1)];
    const after = centres[Math.min(last, i + 1)];
    return Math.atan2(after[1] - before[1], after[0] - before[0]);
  });
  const offset = (point: RoadPoint, angle: number): RoadPoint => {
    const width = halfWidth(point);
    return [point[0] + width * Math.cos(angle), point[1] + width * Math.sin(angle)];
  };
  const cap = (point: RoadPoint, angle: number) =>
    Array.from({ length: 5 }, (_, i) => offset(point, angle - (Math.PI * (i + 1)) / 6));
  return [
    ...centres.map((point, index) => offset(point, bearings[index] + Math.PI / 2)),
    ...cap(centres[last], bearings[last] + Math.PI / 2),
    ...centres.map((point, index) => offset(point, bearings[index] - Math.PI / 2)).reverse(),
    ...cap(centres[0], bearings[0] - Math.PI / 2),
  ];
}

export const roadSurface = roadOutline(sampleRoad(roadSegments), roadHalfWidth);

export const svgWidth = 670;
export const svgHeight = 830;
export const svgCentre = { x: svgWidth / 2, y: svgHeight / 2 };

export function svgPoint([x, z]: RoadPoint): RoadPoint {
  return [svgCentre.x + x * 51, svgCentre.y + z * 51];
}

export function svgRoad(segments: RoadSegment[], project = svgPoint): string {
  return [
    `M${project(segments[0][0]).join(',')}`,
    ...segments.map(
      ([, control1, control2, end]) =>
        `C${project(control1).join(',')} ${project(control2).join(',')} ${project(end).join(',')}`,
    ),
  ].join(' ');
}

export const svgRoadSurface = `M${roadSurface.map((point) => svgPoint(point).join(',')).join(' L')} Z`;

const horizontalPoints: Record<Stage, RoadPoint> = {
  1: [-8, 0.38],
  2: [-4, -0.75],
  3: [0, 0.2],
  4: [4, -0.75],
  5: [8, 0.38],
};
const anchors: RoadPoint[] = [[-10, 0.85], ...Object.values(horizontalPoints), [10, 0.85]];
const horizontalSegments: RoadSegment[] = anchors.slice(1).map((end, index) => {
  const start = anchors[index];
  const third = (end[0] - start[0]) / 3;
  return [start, [start[0] + third, start[1]], [end[0] - third, end[1]], end];
});
const horizontalSurface = roadOutline(sampleRoad(horizontalSegments), () => 0.42);
const horizontalExtension: RoadSegment = [
  horizontalPoints[4],
  [3.3, 2.35],
  [0.7, 2.55],
  horizontalPoints[3],
];

const layouts = {
  perspective: {
    points,
    segments: roadSegments,
    surface: roadSurface,
    extension: roadExtension,
    width: svgWidth,
    height: svgHeight,
    svgPoint,
  },
  horizontal: {
    points: horizontalPoints,
    segments: horizontalSegments,
    surface: horizontalSurface,
    extension: horizontalExtension,
    width: 1150,
    height: 365,
    svgPoint: ([x, z]: RoadPoint): RoadPoint => [575 + x * 51, 150 + z * 51],
  },
};

export function journeyGeometry(layout: JourneyMapLayout) {
  return layouts[layout];
}
