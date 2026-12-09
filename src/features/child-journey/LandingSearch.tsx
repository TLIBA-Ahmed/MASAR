import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Search, X } from 'lucide-react';
import { useSearchDestinations } from '../../hooks/useSearchDestinations';
import { useIntelligentSearch } from '../../hooks/useIntelligentSearch';
import { useLocale } from '../../i18n';
import { useChildSearch } from '../../hooks/useChildSearch';
import { ChildSearchResults } from '../../components/search/ChildSearchResults';
import { SearchResults } from '../../components/search/SearchResults';

export function LandingSearch() {
  const { l } = useLocale();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLFormElement>(null);
  const response = useIntelligentSearch(query);
  const destinations = useSearchDestinations(query);
  const childSearch = useChildSearch(open ? query : '');
  const hasResults =
    destinations.length + response.results.length + childSearch.children.length > 0;
  const close = () => setOpen(false);
  return (
    <form
      className="journey-home-search"
      role="search"
      ref={root}
      onBlur={(event) => {
        if (!event.relatedTarget || !event.currentTarget.contains(event.relatedTarget as Node))
          close();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        setOpen(true);
        root.current?.querySelector<HTMLAnchorElement>('.journey-home-suggestions a')?.focus();
      }}
    >
      <label htmlFor="journey-intelligent-search">
        {l('البحث الذكي', 'Recherche intelligente')}
      </label>
      <div className="journey-home-search-field">
        <Search size={22} aria-hidden="true" />
        <input
          id="journey-intelligent-search"
          type="search"
          value={query}
          maxLength={200}
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          aria-expanded={open && Boolean(query.trim())}
          aria-controls="journey-home-suggestions"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') close();
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              root.current
                ?.querySelector<HTMLAnchorElement>('.journey-home-suggestions a')
                ?.focus();
            }
          }}
          placeholder={l(
            'ابحث عن طفل أو صفحة أو وثيقة',
            'Rechercher un enfant, une page ou un document',
          )}
        />
        {query && (
          <button
            type="button"
            className="journey-search-clear"
            aria-label={l('مسح البحث', 'Effacer la recherche')}
            onClick={() => {
              setQuery('');
              root.current?.querySelector('input')?.focus();
            }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {open && query.trim() && (
        <div
          id="journey-home-suggestions"
          className="journey-home-suggestions"
          role="region"
          aria-label={l('اقتراحات البحث', 'Suggestions de recherche')}
        >
          {destinations.length > 0 && (
            <section>
              <h3>{l('صفحات وتبويبات', 'Pages et onglets')}</h3>
              {destinations.map((item) => (
                <Link key={item.path} to={item.path} onClick={close}>
                  <FileText size={18} aria-hidden="true" />
                  <span>{l(item.ar, item.fr)}</span>
                </Link>
              ))}
            </section>
          )}
          <ChildSearchResults children={childSearch.children} onOpen={close} />
          {response.results.length > 0 && (
            <section>
              <h3>{l('وثائق وموارد مصرح بها', 'Documents et ressources autorisés')}</h3>
              <SearchResults
                results={response.results}
                query={query}
                compact
                compactLimit={4}
                onOpen={close}
              />
            </section>
          )}
          <p role="status">
            {response.pending || childSearch.pending
              ? l('جارٍ البحث…', 'Recherche…')
              : childSearch.error
                ? l('تعذر البحث عن الأطفال.', 'La recherche d’enfants est indisponible.')
                : !hasResults
                  ? l('لا توجد نتائج ضمن نطاقك.', 'Aucun résultat dans votre périmètre.')
                  : null}
          </p>
        </div>
      )}
    </form>
  );
}
