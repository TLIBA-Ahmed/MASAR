import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n';
import { LandingSearch } from '../src/features/child-journey/LandingSearch';

vi.mock('../src/hooks/useWorkspace', () => ({
  useWorkspace: () => ({
    cases: [{ id: 'CDIS-024' }],
    session: { role: 'educator', authority: 'server', capabilities: ['knowledge.read'] },
  }),
}));
vi.mock('../src/hooks/useIntelligentSearch', () => ({
  useIntelligentSearch: (query: string) => ({
    pending: false,
    results: query.toLowerCase().includes('f13') ? [{
      id: 'F13', type: 'form', path: '/documents/CDIS-024/F13',
      title: { ar: 'المشروع الفردي F13', fr: 'Projet individualisé F13' },
      excerpt: { ar: 'استمارة مصرح بها', fr: 'Formulaire autorisé' },
    }] : [],
  }),
}));

vi.mock('../src/hooks/useDebouncedValue', () => ({ useDebouncedValue: (value: string) => value }));
vi.mock('../src/features/cases/ProfessionalChildName', () => ({
  ProfessionalChildName: ({ caseId, fallback }: { caseId: string; fallback: string }) =>
    <>{caseId === 'CDIS-024' ? 'Nour Démo' : fallback}</>,
}));
const journeyRequests: (string | null)[] = [];
vi.mock('../src/features/child-journey/useJourneyResource', () => ({
  useJourneyResource: (path: string | null, body?: string) => {
    journeyRequests.push(path);
    const q = body ? (JSON.parse(body) as { q: string }).q.toLowerCase() : '';
    return {
      data: path && q.includes('nour')
        ? { children: [{ id: 'CDIS-024', child_code: 'CDIS-024', stage: 3 }] }
        : path ? { children: [] } : null,
      error: false,
    };
  },
}));

function view() {
  return render(<MemoryRouter initialEntries={['/child-journey']}><Routes>
    <Route path="/child-journey" element={<LandingSearch />} />
    <Route path="/cases/CDIS-024" element={<p>Case tab opened</p>} />
    <Route path="/documents/CDIS-024/F13" element={<p>Document opened</p>} />
    <Route path="/network" element={<p>Forum opened</p>} />
    <Route path="/search" element={<p>Separate search page</p>} />
  </Routes></MemoryRouter>);
}

describe('landing suggestions', () => {
  beforeEach(async () => { await i18n.changeLanguage('fr'); });
  afterEach(() => cleanup());

  it('opens the matching case tab directly from the landing page', () => {
    view();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Projet' } });
    fireEvent.click(screen.getByRole('link', { name: /Projet individualisé · CDIS-024/ }));
    expect(screen.getByText('Case tab opened')).toBeTruthy();
    expect(screen.queryByText('Separate search page')).toBeNull();
  });

  it('suggests an authorized document while typing and opens it directly', () => {
    view();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'F13' } });
    fireEvent.click(screen.getByRole('link', { name: /Projet individualisé F13/ }));
    expect(screen.getByText('Document opened')).toBeTruthy();
  });

  it('suggests a matching workspace page without opening the search route', () => {
    view();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Forum' } });
    fireEvent.click(screen.getByRole('link', { name: 'Forum professionnel' }));
    expect(screen.getByText('Forum opened')).toBeTruthy();
    expect(screen.queryByText('Separate search page')).toBeNull();
  });

  it('keeps the landing page open when Enter is pressed in the search field', () => {
    view();
    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'Projet' } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByRole('link', { name: /Projet individualisé · CDIS-024/ })).toBeTruthy();
    expect(screen.queryByText('Case tab opened')).toBeNull();
  });

  it('finds an authorized child by name through the journey roster', () => {
    view();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Nour' } });
    expect(journeyRequests).toContain('/journeys/assigned/search');
    fireEvent.click(screen.getByRole('link', { name: /Nour Démo · CDIS-024 · Étape 3/ }));
    expect(screen.getByText('Case tab opened')).toBeTruthy();
  });

  it('does not query children for a single character', () => {
    journeyRequests.length = 0;
    view();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'N' } });
    expect(journeyRequests.every((path) => path === null)).toBe(true);
  });

  it('matches a journey stage by its name', () => {
    view();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Enregistrement' } });
    expect(screen.getByRole('link', { name: /Étape 1 · Enregistrement/ })).toBeTruthy();
  });

  it('suggests a dossier tab beyond the initial five', () => {
    view();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Psychologie' } });
    expect(screen.getByRole('link', { name: /Psychologie · CDIS-024/ })).toBeTruthy();
  });
});
