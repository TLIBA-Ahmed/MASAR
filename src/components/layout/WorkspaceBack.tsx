import { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useLocale } from '../../i18n';
import { Button } from '../ui';

export function WorkspaceBack() {
  const { l, lang } = useLocale();
  const location = useLocation();
  const navigate = useNavigate();
  const type = useNavigationType();
  const visited = useRef(new Map<number, string>());
  const index = Number(window.history.state?.idx ?? 0);
  useEffect(() => {
    if (type === 'PUSH') {
      for (const entry of visited.current.keys()) if (entry >= index) visited.current.delete(entry);
    }
    visited.current.set(index, location.pathname);
  }, [index, location.pathname, location.key, type]);
  useEffect(() => {
    if (window.scrollY) window.scrollTo(0, 0);
  }, [location.pathname]);
  if (location.pathname === '/child-journey') return null;
  const stageRoute = /^\/cases\/([^/]+)\/stages\/([1-5])$/.exec(location.pathname);
  const stageCase = stageRoute?.[1];
  const formCase = /^\/documents\/([^/]+)\/F\d+$/.exec(location.pathname)?.[1];
  const formStage = new URLSearchParams(location.search).get('fromStage');
  const fallback = stageCase
    ? `/cases/${encodeURIComponent(stageCase)}`
    : formCase
      ? `/cases/${encodeURIComponent(formCase)}${formStage && /^[1-5]$/.test(formStage) ? `/stages/${formStage}` : '?tab=documents'}`
      : '/child-journey';
  const goBack = () => {
    for (let previous = index - 1; visited.current.has(previous); previous--) {
      if (visited.current.get(previous) !== location.pathname) {
        void navigate(previous - index);
        return;
      }
    }
    void navigate(fallback, {
      replace: true,
      state: stageRoute ? { viewedStage: Number(stageRoute[2]) } : undefined,
    });
  };
  const Arrow = lang === 'ar' ? ArrowRight : ArrowLeft;
  return (
    <Button className="workspace-back" variant="ghost" onClick={goBack}>
      <Arrow size={17} />
      {l('رجوع', 'Retour')}
    </Button>
  );
}
