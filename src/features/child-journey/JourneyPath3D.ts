import * as THREE from 'three';
import { roadOutline, journeyGeometry } from './mapGeometry';
import type { JourneyMapLayout } from './mapGeometry';
import type { RoadPoint, RoadSegment } from './mapGeometry';

const roadDepth = 0.17;
const bevel = 0.025;
export const roadSurfaceHeight = roadDepth + bevel;

function curveFor(segment: RoadSegment) {
  const [start, first, second, end] = segment.map(([x, z]) => new THREE.Vector3(x, 0, z));
  return new THREE.CubicBezierCurve3(start, first, second, end);
}

function footprint(outline: RoadPoint[]) {
  const footprint = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  footprint.closePath();
  return footprint;
}

function markings(
  curve: THREE.Curve<THREE.Vector3>,
  width: number,
  color: string,
  dash: number,
  gap: number,
) {
  const distance = curve.getLength();
  const shapes: THREE.Shape[] = [];
  for (let start = gap / 2; start + dash / 2 < distance; start += dash + gap) {
    const length = Math.min(dash, distance - start - gap / 4);
    const centres = Array.from({ length: 5 }, (_, i): RoadPoint => {
      const { x, z } = curve.getPointAt((start + (length * i) / 4) / distance);
      return [x, z];
    });
    shapes.push(footprint(roadOutline(centres, () => width / 2)));
  }
  const geometry = new THREE.ShapeGeometry(shapes);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
  mesh.position.y = roadSurfaceHeight + 0.012;
  return mesh;
}

export function createJourneyPath(layout: JourneyMapLayout) {
  const { segments, surface: outline } = journeyGeometry(layout);
  const curve = new THREE.CurvePath<THREE.Vector3>();
  segments.forEach((segment) => curve.add(curveFor(segment)));
  const geometry = new THREE.ExtrudeGeometry(footprint(outline), {
    depth: roadDepth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  const surface = new THREE.Mesh(geometry, [
    new THREE.MeshStandardMaterial({ color: '#154061', roughness: 0.87 }),
    new THREE.MeshStandardMaterial({ color: '#102d42', roughness: 0.91 }),
  ]);
  surface.castShadow = true;
  const path = new THREE.Group();
  path.add(surface, markings(curve, 0.045, '#e3f3f5', 0.34, 0.23));
  if (layout === 'horizontal') {
    const base = new THREE.CylinderGeometry(0.52, 0.6, 0.35, 40);
    const pedestal = new THREE.MeshStandardMaterial({ color: '#2e7d7c', roughness: 0.46 });
    for (const [x, z] of Object.values(journeyGeometry(layout).points)) {
      const marker = new THREE.Mesh(base, pedestal);
      marker.position.set(x, roadSurfaceHeight, z);
      marker.castShadow = true;
      path.add(marker);
    }
  }
  return path;
}

export function createJourneyExtension(layout: JourneyMapLayout) {
  const outcome = new THREE.Group();
  const branch = curveFor(journeyGeometry(layout).extension);
  const trail = markings(branch, 0.058, '#a85f16', 0.12, 0.09);
  trail.position.y += 0.012;
  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.065, 0.18, 8),
    new THREE.MeshBasicMaterial({ color: '#a85f16' }),
  );
  arrow.position.copy(branch.getPointAt(0.83));
  arrow.position.y = trail.position.y;
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), branch.getTangentAt(0.83));
  outcome.add(trail, arrow);
  return outcome;
}
