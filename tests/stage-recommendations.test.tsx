import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StageRecommendationCards } from '../src/features/recommendations/StageContextualRecommendations';
import i18n from '../src/i18n';
import {
  centralRecommendationEngine,
  type StageRecommendations,
} from '../src/services/recommendations';

const context: StageRecommendations = {
  stage: 3,
  title: { ar: 'التأهيل', fr: 'Réhabilitation' },
  status: 'completed',
  mode: 'deterministic',
  fingerprint: 'a'.repeat(64),
  contextIds: ['educational-resources'],
  runId: null,
  historyOnly: false,
  resources: [],
  suggestions: Array.from({ length: 4 }, (_, index) => ({
    id: `form-${index}`,
    key: `form-${index}`,
    title: { ar: `استمارة ${index + 1}`, fr: `Formulaire ${index + 1}` },
    summary: { ar: 'راجع النموذج المرجعي', fr: 'Vérifier le modèle de référence' },
    category: 'documentary',
    path: '/documents/CDIS-024/F05',
    stage: 3,
    action: 'check_document',
    review: null,
    sources: [
      {
        id: 'F05',
        label: { ar: 'مرجع الاستمارة', fr: 'Référence du formulaire' },
        path: '/documents/CDIS-024/F05',
      },
    ],
  })),
};

beforeEach(() => i18n.changeLanguage('fr'));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Recommandations contextuelles', () => {
  it('limite le panneau à trois propositions et conserve le dossier et l’étape en arabe', async () => {
    render(
      <MemoryRouter>
        <StageRecommendationCards
          caseId="CDIS-024"
          stage={3}
          compact
          data={context}
          error={false}
          retry={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(
      screen.getByRole('heading', { name: 'Recommandations intelligentes de l’étape' }),
    ).toBeTruthy();
    const expand = screen.getByRole('button', { name: 'Voir toutes les recommandations' });
    expect(expand.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(expand);
    expect(screen.getAllByRole('article')).toHaveLength(4);
    expect(screen.queryByRole('link', { name: 'Voir toutes les recommandations' })).toBeNull();
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
    expect(screen.getByRole('heading', { name: 'التوصيات الذكية للمرحلة' })).toBeTruthy();
    expect(screen.getByText('استمارة 1')).toBeTruthy();
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('enregistre un avis sur la proposition courante avec son empreinte documentaire', async () => {
    const generate = vi.spyOn(centralRecommendationEngine, 'generateStage').mockResolvedValue({
      ...context,
      runId: 'stage-run',
      suggestions: [{ ...context.suggestions[0], id: 'stage-run-form-0' }],
    });
    const feedback = vi
      .spyOn(centralRecommendationEngine, 'feedback')
      .mockResolvedValue({ official_plan_changed: false });
    const retry = vi.fn();
    render(
      <MemoryRouter>
        <StageRecommendationCards
          caseId="CDIS-024"
          stage={3}
          compact={false}
          data={context}
          error={false}
          retry={retry}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Donner un avis professionnel' })[0]);
    const review = within(screen.getByRole('dialog'));
    fireEvent.change(review.getByRole('combobox', { name: 'Décision' }), {
      target: { value: 'DEFERRED' },
    });
    fireEvent.change(review.getByRole('textbox', { name: /Motif/ }), {
      target: { value: 'À revoir en réunion.' },
    });
    fireEvent.click(review.getByRole('button', { name: 'Enregistrer l’avis' }));
    await waitFor(() =>
      expect(feedback).toHaveBeenCalledWith('stage-run-form-0', 'DEFERRED', 'À revoir en réunion.'),
    );
    expect(generate).toHaveBeenCalledWith('CDIS-024', 3, context.fingerprint);
    expect(retry).toHaveBeenCalledOnce();
  });
});
