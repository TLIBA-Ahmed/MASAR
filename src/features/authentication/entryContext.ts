import catalogue from '../../../config/governorates.json';
import type { Bi, Center, Role } from '../../types';

export const governorates = catalogue;
export interface Governorate {
  id: string;
  name: Bi;
}
export interface EntryCentre extends Center {
  governorateId: string;
  isDemo: boolean;
}
export interface DemoProfessional {
  id: string;
  name: Bi;
  role: Role;
  specialty: Bi;
  centerId: string;
}
export interface WorkplaceSelection {
  governorateId: string;
  centreId: string;
}
const selectionKey = 'masar.entry.workplace';
const returnKey = 'masar.entry.return';
const maxAge = 30 * 60 * 1000;
const journeyHome = '/child-journey';

export function saveWorkplace(value: WorkplaceSelection) {
  try {
    sessionStorage.setItem(
      selectionKey,
      JSON.stringify({ ...value, expires: Date.now() + maxAge }),
    );
  } catch {
    /* In-memory selection remains usable. */
  }
}
export function readWorkplace(): WorkplaceSelection | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(selectionKey) ?? 'null') as
      (WorkplaceSelection & { expires: number }) | null;
    return v &&
      v.expires > Date.now() &&
      governorates.some((g) => g.id === v.governorateId) &&
      typeof v.centreId === 'string' &&
      /^[\w-]{0,64}$/.test(v.centreId)
      ? { governorateId: v.governorateId, centreId: v.centreId }
      : null;
  } catch {
    return null;
  }
}

/** Explicit internal routes only; discard arbitrary queries, fragments and encoded paths. */
export function safeReturnPath(value: unknown): string | null {
  if (
    typeof value !== 'string' ||
    value.length > 220 ||
    /[\\%#\s]/.test(value) ||
    !value.startsWith('/') ||
    value.startsWith('//')
  )
    return null;
  const [path, query = '', extra] = value.split('?');
  if (extra !== undefined) return null;
  if (
    !/^\/(?:dashboard|assigned-children|child-journey(?:\/CDIS-\d{3,8}|\/stages\/[1-5])?|cases(?:\/CDIS-\d{3,8}(?:\/stages\/[1-5])?)?|documents(?:\/CDIS-\d{3,8}\/F(?:0[1-9]|[1-9]\d))?|interviews|assessments|projects|integration|library|recommendations|sessions|attendance|search|network|calendar|tasks|journey|supervision|national|reports|professionals|administration(?:\/cases\/[A-Za-z0-9-]{1,40})?|access-requests|interventions)$/.test(
      path,
    )
  )
    return null;
  const validStage = path.startsWith('/child-journey/') && /^stage=[1-5]$/.test(query);
  const validTab =
    /^\/cases\/CDIS-\d{3,8}$/.test(path) &&
    /^tab=(overview|identity|family|social|interviews|psychological|educational|multidisciplinary|project|interventions|activities|groups|recommendations|documents|integration|history)$/.test(
      query,
    );
  const validForumTab = path === '/network' && /^tab=(feed|messages)$/.test(query);
  const formQuery = new URLSearchParams(query);
  const validForm = /^\/documents\/CDIS-\d{3,8}\/F\d{2}$/.test(path) && query &&
    query.split('&').length === formQuery.size &&
    [...formQuery].every(([key, value]) => formQuery.getAll(key).length === 1 && (
      (key === 'fromStage' && /^[1-5]$/.test(value)) ||
      (key === 'version' && /^[A-Za-z0-9_-]{1,100}$/.test(value)) ||
      ((key === 'new' || key === 'view') && value === '1')
    ));
  return validStage || validTab || validForumTab || validForm ? `${path}?${query}` : path;
}
export function saveReturnPath(value: unknown) {
  const path = safeReturnPath(value);
  if (path)
    try {
      sessionStorage.setItem(returnKey, JSON.stringify({ path, expires: Date.now() + maxAge }));
    } catch {
      /* No external redirect is ever accepted. */
    }
}
export function returnPath() {
  try {
    const value = JSON.parse(sessionStorage.getItem(returnKey) ?? 'null') as {
      path?: string;
      expires?: number;
    } | null;
    return value && (value.expires ?? 0) > Date.now()
      ? (safeReturnPath(value.path) ?? journeyHome)
      : journeyHome;
  } catch {
    return journeyHome;
  }
}
export function clearReturnPath() {
  try {
    sessionStorage.removeItem(returnKey);
  } catch {
    /* Optional browser storage. */
  }
}
export function normalizeEntrySearch(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}
