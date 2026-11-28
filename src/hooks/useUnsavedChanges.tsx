import { useContext, useEffect, type RefObject } from 'react';
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router-dom';
import { useLocale } from '../i18n';

export function useUnsavedChanges(dirty: boolean) {
  const { l } = useLocale();
  const message = l(
    'هل تريد مغادرة الصفحة والتخلي عن التعديلات غير المحفوظة؟',
    'Quitter cette page et abandonner les modifications non enregistrées ?',
  );
  const confirm = () => !dirty || window.confirm(message);
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', unload);
    return () => window.removeEventListener('beforeunload', unload);
  }, [dirty]);
  return confirm;
}

/** Used by editors in the workspace data router. */
export function DraftNavigationGuard({
  dirty,
  allowNavigation,
}: {
  dirty: boolean;
  allowNavigation?: RefObject<boolean>;
}) {
  const confirm = useUnsavedChanges(dirty);
  const router = useContext(UNSAFE_DataRouterContext);
  return router ? (
    <RouterDraftGuard dirty={dirty} confirm={confirm} allowNavigation={allowNavigation} />
  ) : null;
}

function RouterDraftGuard({
  dirty,
  confirm,
  allowNavigation,
}: {
  dirty: boolean;
  confirm: () => boolean;
  allowNavigation?: RefObject<boolean>;
}) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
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
