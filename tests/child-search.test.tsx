import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n';
import { GlobalSearch } from '../src/components/search/GlobalSearch';
import { LandingSearch } from '../src/features/child-journey/LandingSearch';
import { createSeed } from '../src/data/seed';
import { createDemoSession } from '../src/services/auth';
import { useAppStore } from '../src/stores/app';
import { api } from '../src/services/api';

vi.mock('../src/services/api', () => ({ api: vi.fn() }));
const request = vi.mocked(api);
function Location() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}
const advance = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });

beforeEach(async () => {
  await i18n.changeLanguage('fr');
  vi.useFakeTimers();
  const data = createSeed();
  data.cases = data.cases.filter((item) => item.id === 'CDIS-024');
  data.backend = {
    authority: 'server',
    fingerprint: 'name-search-scope',
    access: { 'CDIS-024': { categories: {}, forms: {}, identity: { display: true, read: true } } },
    templates: {},
    documentMetadata: [],
  };
  useAppStore.setState({
    data,
    session: { ...createDemoSession('p3', data), authority: 'server', sessionId: 'names-test' },
    storage: 'saved',
    revision: 0,
  });
  request.mockReset();
  request.mockImplementation(async (path, body) => {
    if (path === '/journeys/assigned/search')
      return {
        children:
          (body as { q: string }).q === 'Adam' ? [{ id: 'CDIS-024', child_code: '24110024' }] : [],
      } as never;
    if (path.includes('/identity')) return { name: { ar: 'آدم تجريبي', fr: 'Adam Démo' } } as never;
    return { intent: null, results: [] } as never;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe.each([
  ['top bar', GlobalSearch],
  ['landing', LandingSearch],
] as const)('%s child name search', (_, Search) => {
  function view() {
    render(
      <MemoryRouter initialEntries={['/child-journey']}>
        <Location />
        <Routes>
          <Route path="/child-journey" element={<Search />} />
          <Route path="/cases/:id" element={<h1>Dossier choisi</h1>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('suggests the child by name after debounce and opens the dossier directly', async () => {
    const originalData = useAppStore.getState().data;
    view();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Adam' } });
    expect(request).not.toHaveBeenCalled();
    await advance();
    expect(
      request.mock.calls.some(
        ([path, body]) =>
          path === '/journeys/assigned/search' && (body as { q: string }).q === 'Adam',
      ),
    ).toBe(true);
    const suggestion = screen.getByRole('link', { name: /Adam Démo.*24110024/ });
    expect(
      request.mock.calls.some(([path]) => path === '/cases/CDIS-024/identity?view=display'),
    ).toBe(true);
    expect(screen.getByTestId('location').textContent).toBe('/child-journey');
    expect(request.mock.calls.every(([path]) => !path.includes('Adam'))).toBe(true);
    expect(useAppStore.getState().data).toBe(originalData);
    fireEvent.click(suggestion);
    expect(screen.getByRole('heading', { name: 'Dossier choisi' })).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/cases/CDIS-024');
  });

  it('hides the earlier name immediately on new input and on scope revocation', async () => {
    view();
    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'Adam' } });
    await advance();
    expect(screen.getByText('Adam Démo')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'Nour' } });
    expect(screen.queryByText('Adam Démo')).toBeNull();
    fireEvent.change(input, { target: { value: 'Adam' } });
    await advance();
    act(() => {
      const data = structuredClone(useAppStore.getState().data);
      data.backend!.fingerprint = 'revoked';
      data.backend!.access = {};
      useAppStore.setState({ data, session: null, revision: 1 });
    });
    expect(screen.queryByText('Adam Démo')).toBeNull();
  });

  it('keeps administrative sessions out of nominative search', async () => {
    useAppStore.setState({
      session: { ...useAppStore.getState().session!, role: 'national_admin' },
    });
    view();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Adam' } });
    await advance();
    expect(
      request.mock.calls.some(
        ([path]) => path === '/journeys/assigned/search' || path.includes('/identity'),
      ),
    ).toBe(false);
  });
});
