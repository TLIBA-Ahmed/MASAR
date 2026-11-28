import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, Link, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NewCaseModal } from '../src/features/cases/CaseList';
import { ProfessionalChildName } from '../src/features/cases/ProfessionalChildName';
import { ToastProvider } from '../src/components/ui';
import { createSeed } from '../src/data/seed';
import i18n from '../src/i18n';
import { api } from '../src/services/api';
import { createDemoSession } from '../src/services/auth';
import { useAppStore } from '../src/stores/app';
import { DraftNavigationGuard } from '../src/hooks/useUnsavedChanges';

vi.mock('../src/services/api', () => ({
  api: vi.fn(),
  bindApiSession: vi.fn(),
  ApiError: class extends Error {},
}));
const request = vi.mocked(api);
const original = useAppStore.getState();

describe('parcours par rôle et inscription rapide', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('fr');
    request.mockReset();
  });
  afterEach(() => {
    cleanup();
    useAppStore.setState(original);
  });

  it('relit le nom par le GET dédié et le masque dès la perte du contexte professionnel', async () => {
    const data = createSeed();
    data.backend = {
      authority: 'server',
      fingerprint: 'scope-a',
      access: {
        'CDIS-024': { categories: {}, forms: {}, identity: { read: true, write: false } },
      },
      templates: {},
      documentMetadata: [],
    };
    const professional = {
      ...createDemoSession('p3', data),
      authority: 'server' as const,
      sessionId: 'professional-session',
    };
    request.mockResolvedValue({ name: { ar: 'اسم اصطناعي', fr: 'Identité fictive' } });
    useAppStore.setState({ data, session: professional, storage: 'saved' });
    render(<ProfessionalChildName caseId="CDIS-024" fallback="34010024" />);
    expect(screen.getByText('34010024')).toBeTruthy();
    expect(await screen.findByText('Identité fictive')).toBeTruthy();
    expect(request).toHaveBeenCalledWith(
      '/cases/CDIS-024/identity?view=display',
      undefined,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    act(() =>
      useAppStore.setState({
        session: { ...professional, role: 'regional_admin', professionalRole: 'regional_admin' },
      }),
    );
    expect(screen.getByText('34010024')).toBeTruthy();
    expect(screen.queryByText('Identité fictive')).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('attend le résultat serveur et montre le dossier créé quand le sexe est non renseigné', async () => {
    const data = createSeed();
    const session = createDemoSession('p1', data);
    const refresh = vi.fn().mockResolvedValue(undefined);
    useAppStore.setState({ data, session, refresh });
    const close = vi.fn();
    render(
      <MemoryRouter>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<NewCaseModal open onClose={close} />} />
            <Route path="/cases/CDIS-110" element={<h1>Dossier créé</h1>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() =>
      useAppStore.setState({
        session: { ...session, authority: 'server', capabilities: ['cases.create'] },
      }),
    );
    fireEvent.change(screen.getByLabelText(/Nom en arabe/), { target: { value: 'اسم اصطناعي' } });
    fireEvent.change(screen.getByLabelText(/Date de naissance/), {
      target: { value: '2012-04-12' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    request.mockResolvedValue({
      id: 'CDIS-110',
      child_code: 'CH-PENDING',
      child_code_pending: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Créer le dossier' }));
    expect(await screen.findByText('Attribution du code permanent en attente.')).toBeTruthy();
    expect(request).toHaveBeenCalledWith('/cases', expect.objectContaining({ gender: null }));
    expect(refresh).toHaveBeenCalledOnce();
    expect(await screen.findByRole('heading', { name: 'Dossier créé' })).toBeTruthy();
    expect(close).toHaveBeenCalledOnce();
  });

  it('garde les données saisies si le professionnel annule le retour', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const router = createMemoryRouter([
      { path: '/draft', element: <><DraftNavigationGuard dirty /><input aria-label="Brouillon" defaultValue="Saisie synthétique" /><Link to="/stage">Retour</Link></> },
      { path: '/stage', element: <h1>Étape</h1> },
    ], { initialEntries: ['/draft'] });
    render(<RouterProvider router={router} />);
    try {
      fireEvent.click(screen.getByRole('link', { name: 'Retour' }));
      expect(confirm).toHaveBeenCalledTimes(1);
      expect((screen.getByRole('textbox', { name: 'Brouillon' }) as HTMLInputElement).value).toBe('Saisie synthétique');
      fireEvent.click(screen.getByRole('link', { name: 'Retour' }));
      expect(await screen.findByRole('heading', { name: 'Étape' })).toBeTruthy();
    } finally {
      confirm.mockRestore();
      router.dispose();
    }
  });
});
