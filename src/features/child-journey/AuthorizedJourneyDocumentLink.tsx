import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useAction } from '../../components/ui';
import { useLocale } from '../../i18n';
import type { Stage } from '../../types';

export function AuthorizedJourneyDocumentLink({
  caseId,
  versionId,
  path,
  fromStage,
  children,
}: {
  caseId: string;
  versionId: string;
  path: string;
  fromStage?: Stage;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const run = useAction();
  const { l } = useLocale();
  const documentPath = (target: string) => {
    if (!target.startsWith('/documents/')) return target;
    const [pathname, search] = target.split('?');
    const params = new URLSearchParams(search);
    params.set('view', '1');
    if (fromStage) params.set('fromStage', String(fromStage));
    return `${pathname}?${params}`;
  };
  return (
    <a
      href={documentPath(path)}
      className="text-link"
      onClick={(e) => {
        e.preventDefault();
        void run(
          async () => {
            const result = await api<{ path: string }>(
              `/cases/${encodeURIComponent(caseId)}/journey/documents/${encodeURIComponent(versionId)}/open`,
            );
            if (result.path.startsWith('/api/')) window.location.assign(result.path);
            else navigate(documentPath(result.path));
          },
          l('تم التحقق من الوصول إلى الوثيقة.', 'Accès au document vérifié.'),
        );
      }}
    >
      {children}
    </a>
  );
}
