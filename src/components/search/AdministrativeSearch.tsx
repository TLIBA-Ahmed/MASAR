import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useLocale } from '../../i18n';
import { api } from '../../services/api';

export function AdministrativeSearch() {
  const { l } = useLocale();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ code: string; matches: string[] }>();
  const matches = result?.code === code ? result.matches : undefined;
  const path = (value: string) => '/administration/cases/' + encodeURIComponent(value);
  useEffect(() => {
    if (!open || code.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({ q: code, limit: '5' });
      void api<{ cases: { child_code: string }[] }>('/admin/cases?' + query, undefined, {
        signal: controller.signal,
      }).then(
        ({ cases }) =>
          setResult({ code, matches: [...new Set(cases.map((item) => item.child_code))] }),
        () => {
          if (!controller.signal.aborted) setResult({ code, matches: [] });
        },
      );
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [code, open]);
  return (
    <div
      className="global-search-wrap"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node))
          setOpen(false);
      }}
    >
      <form
        className="global-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (code) {
            setOpen(false);
            const exact = matches?.find((value) => value === code.toUpperCase());
            void navigate(exact ? path(exact) : '/child-journey?' + new URLSearchParams({ code }));
          }
        }}
      >
        <Search size={17} aria-hidden />
        <input
          type="search"
          autoComplete="off"
          dir="ltr"
          value={code}
          maxLength={40}
          aria-label={l('البحث الإداري برمز الطفل', 'Recherche administrative par code enfant')}
          placeholder={l('رمز الطفل…', 'Code enfant…')}
          aria-expanded={open && code.length >= 2}
          aria-controls="admin-search-suggestions"
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
          }}
          onChange={(event) => {
            setCode(event.target.value.replace(/[^a-z0-9-]/gi, ''));
            setOpen(true);
          }}
        />
      </form>
      {open && code.length >= 2 && (
        <div className="instant-search-popover" id="admin-search-suggestions">
          {!matches && <p role="status">{l('جارٍ البحث…', 'Recherche…')}</p>}
          {matches?.length === 0 && (
            <p>{l('لا توجد نتائج ضمن نطاقك.', 'Aucun résultat dans votre périmètre.')}</p>
          )}
          {matches?.map((value) => (
            <Link
              key={value}
              className="instant-search-all"
              to={path(value)}
              onClick={() => setOpen(false)}
            >
              <bdi>{value}</bdi>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
