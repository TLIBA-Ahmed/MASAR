import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpLeft, Search, ShieldCheck, UserRound, X } from 'lucide-react';
import { useLocale } from '../../i18n';
import { searchDebounceMs, useIntelligentSearch } from '../../hooks/useIntelligentSearch';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useAppStore } from '../../stores/app';
import { ProfessionalChildName } from '../../features/cases/ProfessionalChildName';
import { useJourneyResource } from '../../features/child-journey/useJourneyResource';
import type { JourneyOverview } from '../../features/child-journey/types';
import { SearchResults } from './SearchResults';
import { setSearchDraft } from '../../services/searchDraft';
import { Badge } from '../ui';

export function GlobalSearch() {
  const { l } = useLocale();
  const session = useAppStore((state) => state.session);
  const canSearchChildren =
    session?.authority === 'server' &&
    (session.role === 'social' || session.role === 'psychologist' || session.role === 'educator');
  const [childMode, setChildMode] = useState(false);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const result = useIntelligentSearch(childMode ? '' : query);
  const childQuery = childMode && open ? query.trim() : '';
  const debounced = useDebouncedValue(childQuery, searchDebounceMs);
  const { data: childResults, error: childSearchError } = useJourneyResource<
    Pick<JourneyOverview, 'children'>
  >(
    childQuery && debounced === childQuery ? '/journeys/assigned/search' : null,
    JSON.stringify({ q: childQuery }),
  );
  const children = childResults?.children ?? [];
  const pending = childMode ? !childResults && !childSearchError : result.pending;
  const count = childMode ? children.length : result.results.length;
  const casePath = (id: string) => `/cases/${encodeURIComponent(id)}`;
  const focusFirstResult = () =>
    container.current?.querySelector<HTMLAnchorElement>('.search-result')?.focus();
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', shortcut);
    window.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', shortcut);
      window.removeEventListener('pointerdown', outside);
    };
  }, []);
  useEffect(() => {
    setOpen(false);
    if (childMode) setQuery('');
  }, [location.key, childMode]);
  const remember = () => {
    setOpen(false);
    if (childMode) setQuery('');
  };
  return (
    <div
      className="global-search-wrap"
      ref={container}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <form
        className="global-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (!query.trim()) return;
          if (childMode) {
            if (children.length === 1) {
              remember();
              navigate(casePath(children[0].id));
            } else {
              setOpen(true);
              focusFirstResult();
            }
            return;
          }
          if (location.pathname === '/child-journey') {
            setOpen(true);
            focusFirstResult();
            return;
          }
          remember();
          setSearchDraft(query);
          navigate('/search');
        }}
      >
        <Search size={17} />
        <input
          ref={input}
          type="search"
          autoComplete="off"
          autoCorrect={childMode ? 'off' : undefined}
          spellCheck={childMode ? false : undefined}
          value={query}
          maxLength={childMode ? 200 : 300}
          aria-label={
            childMode
              ? l('البحث عن طفل', 'Rechercher un enfant')
              : l('البحث الشامل في مسار', 'Recherche globale MASAR')
          }
          aria-expanded={open && Boolean(query.trim())}
          aria-controls="global-search-suggestions"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              focusFirstResult();
            }
          }}
          placeholder={
            childMode
              ? l('الاسم أو اللقب أو رمز الطفل…', 'Nom, prénom ou code enfant…')
              : l('ابحث في الملفات والموارد…', 'Dossiers, activités, ressources…')
          }
        />
        {query ? (
          <button
            type="button"
            aria-label={l('مسح البحث', 'Effacer la recherche')}
            onClick={() => {
              setQuery('');
              input.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        ) : (
          !childMode && <kbd>Ctrl K</kbd>
        )}
        {canSearchChildren && (
          <button
            className="global-search-mode"
            type="button"
            aria-pressed={childMode}
            onClick={() => {
              setQuery('');
              setChildMode(!childMode);
              input.current?.focus();
            }}
          >
            {l('الأطفال', 'Enfants')}
          </button>
        )}
      </form>
      {open && query.trim() && (
        <div
          className="instant-search-popover"
          id="global-search-suggestions"
          aria-label={l('اقتراحات البحث', 'Suggestions de recherche')}
        >
          <div className="instant-search-status" role="status">
            <ShieldCheck size={14} />
            {pending
              ? l('جارٍ البحث…', 'Recherche…')
              : childSearchError
                ? l('تعذر البحث عن الأطفال.', 'La recherche d’enfants est indisponible.')
                : `${count} ${l('نتيجة مصرح بها', count === 1 ? 'résultat autorisé' : 'résultats autorisés')}`}
          </div>
          {!pending &&
            !childSearchError &&
            (childMode && children.length ? (
              <div className="instant-result-groups">
                {children.map(({ id, child_code }) => (
                  <Link key={id} to={casePath(id)} className="search-result" onClick={remember}>
                    <span className="soft-icon">
                      <UserRound size={16} />
                    </span>
                    <div>
                      <div>
                        <h4>
                          <bdi>
                            <ProfessionalChildName
                              caseId={id}
                              fallback={l('ملف الطفل', 'Dossier de l’enfant')}
                            />
                          </bdi>
                        </h4>
                        <Badge>
                          <bdi>{child_code ?? id}</bdi>
                        </Badge>
                      </div>
                    </div>
                    <ArrowUpLeft className="direction-arrow" size={16} />
                  </Link>
                ))}
              </div>
            ) : result.results.length ? (
              <SearchResults results={result.results} query={query} compact onOpen={remember} />
            ) : (
              <p className="instant-search-empty">
                {l('لا توجد نتائج ضمن نطاقك.', 'Aucun résultat dans votre périmètre.')}
              </p>
            ))}
          {!childMode && (
            <Link
              className="instant-search-all"
              to="/search"
              onClick={() => {
                setSearchDraft(query);
                remember();
              }}
            >
              {l(
                'عرض كل النتائج في المتصفح الذكي',
                'Voir tous les résultats dans Intelligent Browser',
              )}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
