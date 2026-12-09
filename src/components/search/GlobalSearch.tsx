import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpLeft, FileText, Search, ShieldCheck, X } from 'lucide-react';
import { useLocale } from '../../i18n';
import { useIntelligentSearch } from '../../hooks/useIntelligentSearch';
import { useChildSearch } from '../../hooks/useChildSearch';
import { ChildSearchResults } from './ChildSearchResults';
import { SearchResults } from './SearchResults';
import { useSearchDestinations } from '../../hooks/useSearchDestinations';

export function GlobalSearch() {
  const { l } = useLocale();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const result = useIntelligentSearch(query);
  const destinations = useSearchDestinations(query);
  const childSearch = useChildSearch(open ? query : '');
  const pending = result.pending || childSearch.pending;
  const count = result.results.length + destinations.length + childSearch.children.length;
  const focusFirstResult = () =>
    container.current?.querySelector<HTMLAnchorElement>('.instant-search-popover a')?.focus();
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
    setQuery('');
  }, [location.key]);
  const remember = () => {
    setOpen(false);
    setQuery('');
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
          setOpen(true);
          focusFirstResult();
        }}
      >
        <Search size={17} />
        <input
          ref={input}
          type="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          maxLength={200}
          aria-label={l('البحث الشامل في مسار', 'Recherche globale MASAR')}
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
          placeholder={l(
            'ابحث عن طفل أو صفحة أو وثيقة…',
            'Rechercher un enfant, une page ou un document…',
          )}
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
          <kbd>Ctrl K</kbd>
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
              : childSearch.error
                ? l('تعذر البحث عن الأطفال.', 'La recherche d’enfants est indisponible.')
                : `${count} ${l('نتيجة مصرح بها', count === 1 ? 'résultat autorisé' : 'résultats autorisés')}`}
          </div>
          {destinations.length > 0 && (
            <section
              className="instant-search-pages"
              aria-label={l('صفحات وتبويبات', 'Pages et onglets')}
            >
              <h3 className="search-category-heading">{l('صفحات وتبويبات', 'Pages et onglets')}</h3>
              {destinations.map((item) => (
                <Link key={item.path} to={item.path} className="search-result" onClick={remember}>
                  <span className="soft-icon">
                    <FileText size={16} />
                  </span>
                  <div>
                    <h4>{l(item.ar, item.fr)}</h4>
                  </div>
                  <ArrowUpLeft className="direction-arrow" size={16} />
                </Link>
              ))}
            </section>
          )}
          <ChildSearchResults children={childSearch.children} onOpen={remember} />
          {result.results.length > 0 && (
            <SearchResults results={result.results} query={query} compact onOpen={remember} />
          )}
          {!pending && count === 0 && !childSearch.error && (
            <p className="instant-search-empty">
              {l('لا توجد نتائج ضمن نطاقك.', 'Aucun résultat dans votre périmètre.')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
