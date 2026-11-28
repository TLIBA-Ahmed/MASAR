import { useContext, useEffect, type RefObject } from 'react';
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router-dom';
import { useLocale } from '../i18n';

export function useConfirmDiscard() {
  const { l } = useLocale();
  const message = l(
    'هل تريد مغادرة الصفحة والتخلي عن التعديلات غير المحفوظة؟',
    'Quitter cette page et abandonner les modifications non enregistrées ?',
  );
  return () => window.confirm(message);
}

function useBeforeUnload(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', unload);
    return () => window.removeEventListener('beforeunload', unload);
  }, [dirty]);
}

/** Used by editors in the workspace data router. */
export function DraftNavigationGuard({
  dirty,
  allowNavigation,
}: {
  dirty: boolean;
  allowNavigation?: RefObject<boolean>;
}) {
  const confirm = useConfirmDiscard();
  useBeforeUnload(dirty);
  const router = useContext(UNSAFE_DataRouterContext);
  return router && dirty ? (
    <RouterDraftGuard confirm={confirm} allowNavigation={allowNavigation} />
  ) : null;
}

function RouterDraftGuard({
  confirm,
  allowNavigation,
}: {
  confirm: () => boolean;
  allowNavigation?: RefObject<boolean>;
}) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !allowNavigation?.current &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (confirm()) blocker.proceed();
    else blocker.reset();
  }, [blocker, confirm]);
  return null;
}
