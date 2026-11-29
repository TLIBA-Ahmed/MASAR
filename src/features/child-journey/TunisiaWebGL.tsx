import { useEffect, useRef } from 'react';
import { createTunisiaScene } from './TunisiaScene';
import type { MapScene, MapPositions } from './TunisiaScene';
import type { JourneyMapLayout } from './mapGeometry';

export default function TunisiaWebGL({
  loop,
  layout,
  onReady,
  onProject,
  onFailure,
}: {
  loop: boolean;
  layout: JourneyMapLayout;
  onReady: (scene: MapScene | null) => void;
  onProject: (p: MapPositions) => void;
  onFailure: () => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const scene = useRef<MapScene | null>(null);
  useEffect(() => {
    try {
      scene.current = createTunisiaScene(element.current!, onProject, onFailure, layout);
      onReady(scene.current);
    } catch {
      onFailure();
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
      onReady(null);
    };
  }, [layout, onReady, onProject, onFailure]);
  useEffect(() => {
    scene.current?.update(loop);
  }, [loop, layout, onReady, onProject, onFailure]);
  return <div ref={element} className="tunisia-webgl" data-testid="tunisia-webgl" />;
}
