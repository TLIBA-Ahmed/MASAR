import { create } from 'zustand';
import type { AppData, Bi, Case, SessionContext, Professional, Center, Permission } from '../types';
import { emptyData } from '../data/empty';
import { api, ApiError, bindApiSession } from '../services/api';
import { apiRepository } from '../db/apiRepository';
import { clearSearchDraft } from '../services/searchDraft';
import { clearReturnPath } from '../features/authentication/entryContext';
import type { EntryCentre, WorkplaceSelection } from '../features/authentication/entryContext';
interface EmployeeView {
  employeeId: string;
  sessionId: string;
  centreIds: string[];
  centres: EntryCentre[];
  selectedCentreId: string | null;
  professional: Professional;
  capabilities: string[];
}
interface AppStore {
  data: AppData;
  session: SessionContext | null;
  ready: boolean;
  storage: 'loading' | 'saving' | 'saved' | 'error';
  error: string | null;
  revision: number;
  identityMode: string;
  simpleDemoLogin: boolean;
  authenticating: boolean;
  centreChoices: EntryCentre[];
  initialize: () => Promise<void>;
  signIn: (name: string, workplace: WorkplaceSelection | null, accessCode: string) => Promise<void>;
  selectCentre: (workplace: WorkplaceSelection) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  confirmGoal: (caseId: string, goalId: string, confirmed: boolean) => Promise<void>;
  addGoal: (caseId: string, skill: string, description: Bi) => Promise<void>;
  mutate: <T>(fn: (data: AppData, session: SessionContext) => T) => Promise<T>;
  reset: () => Promise<void>;
  retry: () => Promise<void>;
}
function sessionView(me: EmployeeView, data: AppData): SessionContext {
  const kinds = [
    'case',
    'form',
    'document',
    'observation',
    'evaluation',
    'project',
    'activity',
    'workshop',
    'intervention',
    'resource',
    'appointment',
    'task',
    'partner',
  ];
  const permissions = [
    ...kinds.map((k) => `${k}.read`),
    'search.use',
    'recommendation.use',
    'recommendation.validate',
    ...(me.capabilities.includes('interventions.plan') ? ['workshop.plan'] : []),
  ];
  return {
    authority: 'server',
    sessionId: me.sessionId,
    capabilities: me.capabilities,
    authorizedCentreIds: me.centreIds,
    userId: me.employeeId,
    professionalId: me.employeeId,
    professionalRole: me.professional.role,
    role: me.professional.role,
    cdisId: me.professional.centerId,
    centerId: me.professional.centerId,
    assignedCaseIds: data.cases.map((c) => c.id),
    permissions: permissions as Permission[],
    attributes: {
      active: true,
      caseScope: 'assigned',
      canRecommend: me.capabilities.includes('recommendation.use'),
    },
    simulation: true,
  };
}
let initializing: Promise<void> | undefined;
let queue: Promise<unknown> = Promise.resolve();
let generation = 0;
let refreshing: { generation: number; promise: Promise<void> } | undefined;
let endingSession: Promise<unknown> | undefined;
type RoadmapProjection = Pick<Case, 'goals' | 'projectNotes' | 'roadmapVersion'>;
function updateRoadmapProjection(caseId: string, path: string, method: 'POST' | 'PATCH', body: unknown) {
  if (!useAppStore.getState().session) return Promise.reject(Error('SESSION'));
  const version = generation;
  const operation = queue.catch(() => undefined).then(async () => {
    if (version !== generation) throw Error('SESSION_CHANGED');
    const projection = await api<RoadmapProjection>(
      `/cases/${encodeURIComponent(caseId)}/roadmap/objectives${path}`, body, { method },
    );
    if (version !== generation) return;
    useAppStore.setState(({ data }) => ({
      data: {
        ...data,
        cases: data.cases.map((item) => item.id === caseId
            && data.backend?.access[caseId]?.categories.roadmap?.write
            && (item.roadmapVersion ?? 0) <= (projection.roadmapVersion ?? 0)
          ? { ...item, ...projection }
          : item),
      },
    }));
  });
  queue = operation;
  return operation;
}
const signedOut = () => ({ session: null, centreChoices: [], data: emptyData() });
export const useAppStore = create<AppStore>((set, get) => ({
  data: emptyData(),
  session: null,
  ready: false,
  storage: 'loading',
  error: null,
  revision: 0,
  identityMode: 'unavailable',
  simpleDemoLogin: false,
  authenticating: false,
  centreChoices: [],
  initialize: () => {
    initializing ??= (async () => {
      const version = generation;
      try {
        // Remove the obsolete app-owned offline projection; PostgreSQL remains authoritative.
        // No dossier is persisted to browser storage in the full-stack application.
        if (typeof indexedDB !== 'undefined') indexedDB.deleteDatabase('masar-demo-v1');
        const bootstrap = await api<{
          professionals: Professional[];
          centers: Center[];
          identity_mode: string;
          simple_demo_login?: boolean;
        }>('/bootstrap');
        if (version !== generation) return;
        set({
          identityMode: bootstrap.identity_mode,
          simpleDemoLogin: bootstrap.simple_demo_login === true,
          data: {
            ...emptyData(),
            professionals: bootstrap.professionals,
            centers: bootstrap.centers,
          },
        });
        try {
          const me = await api<EmployeeView>('/me');
          if (version !== generation) return;
          bindApiSession(me.sessionId);
          const data = { ...get().data, professionals: [me.professional] };
          set({ data, session: sessionView(me, data), centreChoices: me.centres, ready: true, storage: 'loading' });
          void get().refresh();
          return;
        } catch (error) {
          if (version !== generation) return;
          bindApiSession(null);
          if (!(error instanceof ApiError && error.status === 401)) throw error;
        }
        set({ ready: true, storage: 'saved', error: null });
      } catch (error) {
        if (version === generation) set({ ready: true, storage: 'error', error: String(error) });
      }
    })();
    return initializing;
  },
  signIn: async (id, workplace, accessCode) => {
    await endingSession;
    if (get().session || get().authenticating) throw new ApiError(409, 'ACTIVE_SESSION');
    clearSearchDraft();
    const version = ++generation;
    set({
      authenticating: true,
      session: null,
      data: {
        ...emptyData(),
        professionals: get().data.professionals,
        centers: get().data.centers,
      },
      storage: 'loading',
      revision: get().revision + 1,
    });
    try {
      const login = workplace
        ? await api<{ sessionId: string }>('/auth/demo/login', {
            employee_id: id,
            access_code: accessCode,
            governorate_id: workplace.governorateId,
            centre_id: workplace.centreId,
          })
        : await api<{ sessionId: string }>('/auth/demo/name-login', { name: id, password: accessCode });
      if (version !== generation) return;
      bindApiSession(login.sessionId);
      const me = await api<EmployeeView>('/me');
      if (version === generation) {
        const data = { ...get().data, professionals: [me.professional] };
        set({
          data,
          session: sessionView(me, data),
          authenticating: false,
          centreChoices: me.centres,
          error: null,
        });
        void get().refresh();
      }
    } catch (error) {
      if (version === generation) {
        bindApiSession(null);
        set({ authenticating: false, storage: 'error', error: String(error) });
      }
      throw error;
    }
  },
  selectCentre: async (workplace) => {
    const version = ++generation;
    clearSearchDraft();
    await api('/auth/centre', {
      governorate_id: workplace.governorateId,
      centre_id: workplace.centreId,
    });
    const me = await api<EmployeeView>('/me');
    const data = await apiRepository.load();
    if (version === generation)
      set({
        data,
        session: sessionView(me, data),
        centreChoices: me.centres,
        revision: get().revision + 1,
        storage: 'saved',
        error: null,
      });
  },
  signOut: async () => {
    if (endingSession) return void (await endingSession);
    clearSearchDraft();
    clearReturnPath();
    ++generation;
    set({
      ...signedOut(),
      authenticating: true,
      revision: get().revision + 1,
    });
    endingSession = api('/auth/logout', {}).catch(() => undefined);
    bindApiSession(null);
    try {
      await endingSession;
    } finally {
      endingSession = undefined;
      set({ authenticating: false });
    }
  },
  refresh: () => {
    if (refreshing?.generation === generation) return refreshing.promise;
    if (!get().session) return Promise.resolve();
    const version = generation;
    const promise = (async () => {
      try {
        const data = await apiRepository.load();
        if (version !== generation) return;
        const latest = get().data;
        if (data.backend?.fingerprint === latest.backend?.fingerprint) {
          const latestCases = new Map(latest.cases.map((item) => [item.id, item]));
          data.cases = data.cases.map((item) => {
            const newer = latestCases.get(item.id);
            if (newer && (newer.roadmapVersion ?? 0) > (item.roadmapVersion ?? 0)
                && data.backend?.access[item.id]?.categories.roadmap?.read) {
              const { goals, projectNotes, roadmapVersion } = newer;
              return { ...item, goals, projectNotes, roadmapVersion };
            }
            return item;
          });
        }
        if (get().storage !== 'saved' || JSON.stringify(data) !== JSON.stringify(get().data))
          set({
            data,
            session: { ...get().session!, assignedCaseIds: data.cases.map((c) => c.id) },
            revision: get().revision + 1,
            storage: 'saved',
            error: null,
          });
      } catch (error) {
        if (version !== generation) return;
        if (error instanceof ApiError && error.status === 401) {
          clearSearchDraft();
          ++generation;
          bindApiSession(null);
          set({ ...signedOut(), revision: get().revision + 1 });
        } else set({ error: String(error), storage: 'error' });
      }
    })().finally(() => {
      if (refreshing?.generation === version) refreshing = undefined;
    });
    refreshing = { generation: version, promise };
    return promise;
  },
  confirmGoal: (caseId, goalId, confirmed) =>
    updateRoadmapProjection(caseId, `/${encodeURIComponent(goalId)}`, 'PATCH', { confirmed }),
  addGoal: (caseId, skill, description) =>
    updateRoadmapProjection(caseId, '', 'POST', { skill, description }),
  mutate: <T>(fn: (data: AppData, session: SessionContext) => T) => {
    const session = get().session;
    if (!session) return Promise.reject(Error('SESSION'));
    const version = generation;
    const operation = queue
      .catch(() => undefined)
      .then(async () => {
        if (version !== generation) throw Error('SESSION_CHANGED');
        const before = get().data;
        const after = structuredClone(before);
        const result = fn(after, session);
        set({ storage: 'saving', error: null });
        try {
          await apiRepository.commit(before, after, session);
          if (version === generation) {
            const data = await apiRepository.load();
            set({ data, storage: 'saved', revision: get().revision + 1 });
          }
          return result;
        } catch (error) {
          if (version === generation) {
            set({ storage: 'error', error: String(error) });
            await get().refresh();
          }
          throw error;
        }
      });
    queue = operation;
    return operation;
  },
  reset: async () => {
    throw Error('SERVER_RESET_DISABLED');
  },
  retry: async () => {
    initializing = undefined;
    if (get().session) await get().refresh();
    else await get().initialize();
  },
}));
