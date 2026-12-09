import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Search } from 'lucide-react';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useIntelligentSearch } from '../../hooks/useIntelligentSearch';
import { useLocale } from '../../i18n';
import { normalize } from '../../services/search';
import { SearchResults } from '../../components/search/SearchResults';
import { features } from '../../config/features';

interface Destination {
  path: string;
  ar: string;
  fr: string;
  terms?: string;
  scope?: 'case' | 'professional' | 'knowledge' | 'network' | 'admin' | 'access-request';
}

const pages: Destination[] = [
  { path: '/child-journey', ar: 'مسار الطفل', fr: 'Parcours de l’enfant', terms: 'accueil home' },
  { path: '/dashboard', ar: 'لوحة القيادة', fr: 'Tableau de bord', terms: 'profil', scope: 'professional' },
  { path: '/assigned-children', ar: 'الأطفال المسندون', fr: 'Enfants attribués', terms: 'dossiers enfants', scope: 'case' },
  { path: '/cases', ar: 'ملفات الأطفال', fr: 'Dossiers des enfants', terms: 'parcours', scope: 'case' },
  { path: '/documents', ar: 'الوثائق والاستمارات', fr: 'Documents et formulaires', terms: 'F01 F22', scope: 'case' },
  { path: '/interviews', ar: 'المقابلات', fr: 'Entretiens', terms: 'documents formulaires', scope: 'case' },
  { path: '/assessments', ar: 'التقييمات', fr: 'Évaluations', terms: 'documents formulaires', scope: 'case' },
  { path: '/projects', ar: 'المشاريع الفردية', fr: 'Projets individualisés', terms: 'documents formulaires', scope: 'case' },
  { path: '/interventions', ar: 'التدخلات', fr: 'Interventions', scope: 'case' },
  { path: '/sessions', ar: 'الجلسات', fr: 'Séances', terms: 'activités', scope: 'case' },
  { path: '/attendance', ar: 'الحضور', fr: 'Présences', terms: 'activités', scope: 'case' },
  { path: '/library', ar: 'مكتبة الأنشطة والموارد', fr: 'Bibliothèque des activités et ressources', scope: 'knowledge' },
  { path: '/network', ar: 'المنتدى المهني', fr: 'Forum professionnel', terms: 'échanges', scope: 'network' },
  { path: '/calendar', ar: 'الرزنامة', fr: 'Calendrier', terms: 'rendez-vous', scope: 'professional' },
  { path: '/tasks', ar: 'المهام', fr: 'Tâches', terms: 'suivi', scope: 'professional' },
  { path: '/supervision', ar: 'الإشراف', fr: 'Supervision', scope: 'admin' },
  { path: '/reports', ar: 'التقارير', fr: 'Rapports', scope: 'admin' },
  { path: '/professionals', ar: 'المهنيون', fr: 'Professionnels', scope: 'admin' },
  { path: '/administration', ar: 'الإدارة', fr: 'Administration', scope: 'admin' },
  { path: '/access-requests', ar: 'طلبات النفاذ', fr: 'Demandes d’accès', scope: 'access-request' },
  ...([1, 2, 3, 4, 5] as const).map((stage) => ({
    path: `/child-journey/stages/${stage}`,
    ar: `المرحلة ${stage} · ملفات الأطفال`,
    fr: `Étape ${stage} · Dossiers des enfants`,
    terms: `phase ${stage} parcours`,
  })),
];

const tabs = [
  { key: 'overview', ar: 'الملف المركزي', fr: 'Dossier central', terms: 'parcours vue générale' },
  { key: 'identity', ar: 'البيانات الشخصية', fr: 'Informations personnelles', terms: 'identité' },
  { key: 'family', ar: 'الوضعية العائلية', fr: 'Famille', terms: 'situation familiale' },
  { key: 'social', ar: 'الوضعية الاجتماعية', fr: 'Situation sociale', terms: 'suivi social' },
  { key: 'interviews', ar: 'المحادثات الفردية', fr: 'Entretiens', terms: 'entrevues' },
  { key: 'psychological', ar: 'التقييم النفسي', fr: 'Psychologie', terms: 'évaluation psychologique' },
  { key: 'educational', ar: 'التقييم التربوي', fr: 'Éducation', terms: 'évaluation éducative' },
  { key: 'multidisciplinary', ar: 'التقييم متعدد الاختصاصات', fr: 'Évaluation pluridisciplinaire', terms: 'équipe' },
  { key: 'project', ar: 'المشروع الفردي', fr: 'Projet individualisé', terms: 'objectifs' },
  { key: 'interventions', ar: 'التدخلات والمتابعة', fr: 'Interventions', terms: 'suivi' },
  { key: 'activities', ar: 'الأنشطة والحضور', fr: 'Activités et présences', terms: 'sessions' },
  { key: 'groups', ar: 'المجموعات', fr: 'Groupes', terms: 'ateliers' },
  { key: 'documents', ar: 'الوثائق', fr: 'Documents', terms: 'formulaires' },
  { key: 'integration', ar: 'الإدماج', fr: 'Intégration', terms: 'insertion' },
  { key: 'history', ar: 'تاريخ الملف', fr: 'Historique du dossier', terms: 'suivi' },
];

function matches(destination: Destination, query: string) {
  const words = normalize(query).split(' ').filter(Boolean);
  const haystack = normalize(`${destination.ar} ${destination.fr} ${destination.terms ?? ''}`);
  return words.length > 0 && words.every((word) => haystack.includes(word));
}

export function LandingSearch() {
  const { l } = useLocale();
  const { cases, session } = useWorkspace();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLFormElement>(null);
  const response = useIntelligentSearch(query);
  const availablePages = pages.filter((page) => {
    if (page.scope === 'case') return session?.role !== 'national_admin';
    if (page.scope === 'knowledge') return session?.capabilities?.includes('knowledge.read');
    if (page.scope === 'network') return features.professionalNetwork;
    if (page.scope === 'admin') return session?.capabilities?.includes('platform.admin.read');
    if (page.scope === 'access-request') return session?.capabilities?.includes('form.access.request');
    if (page.scope === 'professional') return session?.role !== 'national_admin';
    return true;
  }).filter((page) => matches(page, query));
  const availableTabs = cases.flatMap((folder) => tabs.map((tab) => ({
    path: `/cases/${encodeURIComponent(folder.id)}?tab=${tab.key}`,
    ar: `${tab.ar} · ${folder.id}`,
    fr: `${tab.fr} · ${folder.id}`,
    terms: `${tab.terms} ${folder.id}`,
  }))).filter((tab) => matches(tab, query));
  const hasResults = availablePages.length + availableTabs.length + response.results.length > 0;
  const close = () => setOpen(false);
  return <form className="journey-home-search" role="search" ref={root}
    onBlur={(event) => { if (!event.relatedTarget || !event.currentTarget.contains(event.relatedTarget as Node)) close(); }}
    onSubmit={(event) => event.preventDefault()}>
    <label htmlFor="journey-intelligent-search">{l('البحث الذكي', 'Recherche intelligente')}</label>
    <div className="journey-home-search-field">
      <Search size={22} aria-hidden="true" />
      <input id="journey-intelligent-search" type="search" value={query} maxLength={300}
        autoComplete="off" aria-expanded={open && Boolean(query.trim())}
        aria-controls="journey-home-suggestions"
        onFocus={() => setOpen(true)}
        onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') close();
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            root.current?.querySelector<HTMLAnchorElement>('.journey-home-suggestions a')?.focus();
          }
        }}
        placeholder={l('ابحث عن صفحة أو تبويب أو وثيقة', 'Rechercher une page, un onglet ou un document')} />
    </div>
    {open && query.trim() && <div id="journey-home-suggestions" className="journey-home-suggestions"
      role="region" aria-label={l('اقتراحات البحث', 'Suggestions de recherche')}>
      {(availablePages.length > 0 || availableTabs.length > 0) && <section>
        <h3>{l('صفحات وتبويبات', 'Pages et onglets')}</h3>
        {[...availablePages, ...availableTabs].map((item) => <Link key={item.path} to={item.path} onClick={close}>
          <FileText size={18} aria-hidden="true" /><span>{l(item.ar, item.fr)}</span>
        </Link>)}
      </section>}
      {response.results.length > 0 && <section>
        <h3>{l('وثائق وموارد مصرح بها', 'Documents et ressources autorisés')}</h3>
        <SearchResults results={response.results} query={query} compact compactLimit={response.results.length} onOpen={close} />
      </section>}
      <p role="status">{response.pending ? l('جارٍ البحث…', 'Recherche…')
        : !hasResults ? l('لا توجد نتائج ضمن نطاقك.', 'Aucun résultat dans votre périmètre.') : null}</p>
    </div>}
  </form>;
}
