import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocale } from '../../i18n';
import { useAppStore } from '../../stores/app';
import type { Bi } from '../../types';
import { useEntryResource } from '../authentication/useEntryResource';

function ProtectedName({ caseId, fallback }: { caseId: string; fallback: ReactNode }) {
  const { b } = useLocale();
  const { data } = useEntryResource<{ name: Bi }>(
    `/cases/${encodeURIComponent(caseId)}/identity?view=display`,
  );
  return (data && b(data.name)) || fallback;
}

/** Reads a case's display name in the active professional context. */
export function ProfessionalChildName({
  caseId,
  fallback,
}: {
  caseId: string;
  fallback: ReactNode;
}) {
  const { data, session, storage } = useAppStore();
  const [visible, setVisible] = useState(!document.hidden);
  const isProfessional =
    session?.role === 'psychologist' || session?.role === 'social' || session?.role === 'educator';
  useEffect(() => {
    const change = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  return visible &&
    storage !== 'error' &&
    isProfessional &&
    session?.authority === 'server' &&
    (data.backend?.access[caseId]?.identity?.display ??
      data.backend?.access[caseId]?.identity?.read) ? (
    <ProtectedName
      key={`${session.sessionId}:${session.centerId}:${session.role}:${caseId}:${data.backend.fingerprint}`}
      caseId={caseId}
      fallback={fallback}
    />
  ) : (
    fallback
  );
}
