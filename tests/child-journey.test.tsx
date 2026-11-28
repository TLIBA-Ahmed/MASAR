import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from '../src/i18n';
import { TunisiaMap3D } from '../src/features/child-journey/TunisiaMap3D';
import { stages } from '../src/config/workflow';
import { journeyGeometry, points, roadHalfWidth, svgPoint } from '../src/features/child-journey/mapGeometry';
import type { Stage } from '../src/types';
import type { JourneyCheckpointData } from '../src/features/child-journey/types';

vi.mock('../src/features/child-journey/TunisiaWebGL', async () => {
  const { useEffect } = await import('react');
  return {
    default: function Unavailable({ onFailure }: { onFailure: () => void }) {
      useEffect(onFailure, [onFailure]);
      return null;
    },
  };
});

const checkpoints: JourneyCheckpointData[] = stages.map((s) => ({
  id: s.id,
  title: s.title,
  short: s.short,
  description: s.description,
  status: s.id < 3 ? 'completed' : s.id === 3 ? 'current' : 'future',
  current: s.id === 3,
  future: s.id >= 4,
  startedAt: s.id === 1 ? '2026-05-20' : null,
  endedAt: null,
  completedSubsteps: s.id < 3 ? 2 : 0,
  totalSubsteps: 4,
  documentCount: 1,
  pendingCount: 0,
}));

beforeEach(async () => {
  await i18n.changeLanguage('fr');
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(625);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: () => void) {}
      observe() {
        this.callback();
      }
      disconnect() {}
      unobserve() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Route du parcours de l’enfant', () => {
  it('bascule automatiquement sur la route 2D interactive si WebGL est indisponible', async () => {
    const select = vi.fn();
    const { container } = render(
      <TunisiaMap3D checkpoints={checkpoints} selected={3} onSelect={select} />,
    );
    await screen.findByText('Le parcours interactif est affiché en 2D.');
    expect(screen.getByRole('region', { name: 'Parcours interactif en cinq étapes' })).toBeTruthy();
    expect(
      screen.getByRole('img', { name: 'Route reliant les cinq étapes du parcours' }),
    ).toBeTruthy();
    expect(container.querySelector('.tunisia-map-viewport')?.getAttribute('data-mode')).toBe('2d');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Étape 4 — Évaluation du parcours' }),
    );
    expect(select).toHaveBeenCalledWith(4);
    expect(screen.getAllByRole('button', { name: /Étape [1-5] —/ })).toHaveLength(5);
  });

  it('conserve la sélection et la géométrie non inversée lors du passage en RTL', async () => {
    function Map() {
      const [selected, setSelected] = useState<Stage>(3);
      return <TunisiaMap3D checkpoints={checkpoints} selected={selected} onSelect={setSelected} />;
    }
    const { container } = render(<Map />);
    const road = await screen.findByTestId('journey-road-2d');
    fireEvent.click(
      screen.getByRole('button', { name: 'Étape 2 — Diagnostic et inscription au centre' }),
    );
    const path = road.getAttribute('d');
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
    expect(document.documentElement.dir).toBe('rtl');
    expect(container.querySelector('.tunisia-map-viewport')?.getAttribute('dir')).toBe('ltr');
    expect(road.getAttribute('d')).toBe(path);
    expect(screen.getByRole('region', { name: 'مسار تفاعلي من خمس مراحل' })).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'المرحلة 2 — التشخيص والترسيم بالمركز' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('rend dates inconnues, statuts et compteurs accessibles au clavier', async () => {
    render(<TunisiaMap3D checkpoints={checkpoints} selected={3} onSelect={() => undefined} />);
    await screen.findByTestId('journey-road-2d');
    fireEvent.focus(
      screen.getByRole('button', { name: 'Étape 3 — Réhabilitation et accompagnement' }),
    );
    await waitFor(() => expect(screen.getByRole('tooltip').textContent).toContain('Non documenté'));
    expect(screen.getByRole('tooltip').textContent).toContain('0/4');
    expect(screen.getByRole('tooltip').textContent).toContain('Étape actuelle');
  });

  it('affiche un retour 4 vers 3 uniquement pour une prolongation documentée', async () => {
    const { rerender } = render(
      <TunisiaMap3D checkpoints={checkpoints} selected={3} onSelect={() => undefined} />,
    );
    await screen.findByTestId('journey-road-2d');
    expect(screen.queryByTestId('rehabilitation-loop-2d')).toBeNull();
    rerender(
      <TunisiaMap3D
        checkpoints={checkpoints}
        selected={3}
        onSelect={() => undefined}
        hasExtension
      />,
    );
    expect(screen.getByTestId('rehabilitation-loop-2d')).toBeTruthy();
  });

  it('conserve les cinq repères horizontaux et la géométrie des synthèses en repli 2D', async () => {
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get');
    const paths: Array<string | null> = [];
    for (const width of [900, 360]) {
      clientWidth.mockReturnValue(width);
      const { container, rerender, unmount } = render(
        <TunisiaMap3D checkpoints={checkpoints} selected={3} onSelect={() => undefined} />,
      );
      const path = (await screen.findByTestId('journey-road-2d')).getAttribute('d');
      paths.push(path);
      const horizontal = journeyGeometry('horizontal');
      const stageX = checkpoints.map(({ id }) => {
        expect(path).toContain(horizontal.svgPoint(horizontal.points[id]).join(','));
        return Number.parseFloat(container.querySelector<HTMLElement>(`.checkpoint-${id}`)?.style.left ?? '');
      });
      expect(stageX).toEqual(stageX.toSorted((a, b) => a - b));
      rerender(
        <TunisiaMap3D checkpoints={checkpoints} selected={3} onSelect={() => undefined} summaryView />,
      );
      const perspective = screen.getByTestId('journey-road-2d').getAttribute('d');
      const segmentEnds = perspective
        ?.split(' C')
        .slice(1)
        .map((segment) => segment.split(' ').at(-1));
      const pinCoordinates = checkpoints.map(({ id }) => {
        expect(segmentEnds).toContain(svgPoint(points[id]).join(','));
        const style = container.querySelector<HTMLElement>(`.checkpoint-${id}`)?.style;
        return {
          x: Number.parseFloat(style?.left ?? ''),
          y: Number.parseFloat(style?.top ?? ''),
        };
      });
      expect(pinCoordinates.map(({ x }) => Math.sign(x - 50))).toEqual([1, -1, 1, -1, 1]);
      for (let i = 1; i < pinCoordinates.length; i++) {
        expect(pinCoordinates[i].y).toBeLessThan(pinCoordinates[i - 1].y);
        expect(roadHalfWidth(points[checkpoints[i].id])).toBeLessThan(
          roadHalfWidth(points[checkpoints[i - 1].id]),
        );
      }
      unmount();
    }
    expect(paths[0]).toBe(paths[1]);
  });
});
