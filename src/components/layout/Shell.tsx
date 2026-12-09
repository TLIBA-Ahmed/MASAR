import { Fragment, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronDown,
  FolderHeart,
  LayoutDashboard,
  ListTodo,
  LogOut,
  MessageCircle,
  Search,
  ShieldCheck,
  Users,
  Waypoints,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useLocale } from '../../i18n';
import { useAppStore } from '../../stores/app';
import { Avatar, Button, IconButton, Modal } from '../ui';
import { brand } from '../../config/brand';
import { InstitutionalLogo } from './InstitutionalLogo';
import { GlobalSearch } from '../search/GlobalSearch';
import { AdministrativeSearch } from '../search/AdministrativeSearch';
import { accessPolicyService } from '../../services/accessPolicy';
import { features } from '../../config/features';
import { api } from '../../services/api';
import './journey-shell.css';
import './role-accents.css';
import { WorkspaceBack } from './WorkspaceBack';
import { CaseLocationBar } from './CaseLocationBar';

const destinations: [string, string, LucideIcon][] = [
  ['childJourney', '/child-journey', Waypoints],
  ['assignedChildren', '/assigned-children', Users],
  ['search', '/search', Search],
  ['library', '/library', BookOpen],
  ['cases', '/cases', FolderHeart],
  ['interventions', '/interventions', Activity],
  ['sessionsWorkspace', '/sessions', Users],
  ['supervision', '/supervision', ShieldCheck],
  ['reports', '/reports', Activity],
  ['professionals', '/professionals', Users],
];

export function LanguageSwitch() {
  const { lang, setLanguage } = useLocale();
  return (
    <div className="language-switch" aria-label="العربية | Français">
      <button className={lang === 'ar' ? 'selected' : ''} onClick={() => setLanguage('ar')}>
        العربية
      </button>
      <span />
      <button className={lang === 'fr' ? 'selected' : ''} onClick={() => setLanguage('fr')}>
        Français
      </button>
    </div>
  );
}

export function Shell() {
  const { l, t, b } = useLocale();
  const { session, data, storage, retry } = useAppStore();
  const accessKey = accessPolicyService.contextKey(data, session);
  const [mobileSearch, setMobileSearch] = useState(false);
  const [command, setCommand] = useState(false);
  const [query, setQuery] = useState('');
  const [popover, setPopover] = useState<'profile' | 'notifications' | null>(null);
  const [reviewNotice, setReviewNotice] = useState<{ accessKey: string; count: number }>();
  const searchContainer = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const profile = useRef<HTMLButtonElement>(null);
  const profileMenu = useRef<HTMLElement>(null);
  const location = useLocation();
  const waitsForWorkspace = session?.authority === 'server' && !data.backend
    && !/^\/(?:child-journey|cases\/[^/]+)(?:\/stages\/[1-5])?\/?$/.test(location.pathname);
  const navigate = useNavigate();
  const professional = data.professionals.find((p) => p.id === session?.professionalId);
  const formEditor = /^\/documents\/[^/]+\/F\d+$/.test(location.pathname);
  const outletKey = formEditor ? `${session?.sessionId}:${session?.centerId}:${session?.role}` : accessKey;
  const centre = data.centers.find((c) => c.id === session?.centerId);
  const canAdminister = Boolean(session?.capabilities?.includes('platform.admin.read'));
  const canRequestAccess = Boolean(session?.capabilities?.includes('form.access.request'));
  const reviews = reviewNotice?.accessKey === accessKey ? reviewNotice.count : 0;
  const tasks = accessPolicyService
    .authorizedData(data, session)
    .tasks.filter((task) => !task.completed && task.professionalId === professional?.id)
    .slice(0, 4);
  const name = professional ? b(professional.name) : '';
  const search = query.trim().toLowerCase();
  const matchingDestinations = destinations.filter(([key]) => t(key).toLowerCase().includes(search));

  useEffect(() => {
    if (!canRequestAccess) return;
    const controller = new AbortController();
    const update = () => {
      void api<{ pending_review: number }>('/form-access-requests', undefined, { signal: controller.signal }).then(
        ({ pending_review }) => setReviewNotice({ accessKey, count: pending_review }),
        () => { if (!controller.signal.aborted) setReviewNotice({ accessKey, count: 0 }); },
      );
    };
    update();
    const interval = window.setInterval(update, 20_000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [accessKey, canRequestAccess, location.pathname]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (profileMenu.current?.contains(document.activeElement)) profile.current?.focus();
        setPopover(null);
      }
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      if (event.shiftKey) setCommand((value) => !value);
      else if (window.innerWidth < 840) {
        setMobileSearch(true);
      } else {
        searchContainer.current?.querySelector('input')?.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (!controls.current?.contains(event.target as Node)) setPopover(null);
    };
    window.addEventListener('keydown', handler);
    window.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', handler);
      window.removeEventListener('pointerdown', outside);
    };
  }, []);
  useEffect(() => {
    if (mobileSearch) searchContainer.current?.querySelector('input')?.focus();
  }, [mobileSearch]);
  useEffect(() => {
    setMobileSearch(false);
  }, [location.pathname]);

  const go = (path: string) => {
    setCommand(false);
    setQuery('');
    navigate(path);
  };
  return (
    <div className="journey-shell" data-professional-role={session?.role}>
      <header className="journey-shell-header">
        <div className="journey-header-start">
          <div className="journey-header-brand">
            <Link to="/child-journey" aria-label={l('مسار — الصفحة الرئيسية', 'MASAR — Accueil')}>
              <img src={brand.logo} alt="" />
              <span>
                <strong>{brand.arabicName}</strong> MASAR
              </span>
            </Link>
            <InstitutionalLogo className="journey-header-institution" />
          </div>
          {centre && (
            <div className="journey-work-context">
              <strong>{b(centre.name)}</strong>
              <span>{b(centre.region)}</span>
            </div>
          )}
        </div>
        <div
          className={`journey-header-search ${mobileSearch ? 'is-open' : ''}`}
          ref={searchContainer}
          id="journey-header-search"
        >
          {canAdminister ? <AdministrativeSearch key={accessKey} /> : <GlobalSearch key={accessKey} />}
        </div>
        <div className="journey-header-actions" ref={controls}>
          <IconButton
            className="icon-button journey-mobile-search"
            label={
              mobileSearch
                ? l('إغلاق البحث', 'Fermer la recherche')
                : l('فتح البحث', 'Ouvrir la recherche')
            }
            aria-expanded={mobileSearch}
            aria-controls="journey-header-search"
            onClick={() => setMobileSearch((value) => !value)}
          >
            {mobileSearch ? <X size={18} /> : <Search size={18} />}
          </IconButton>
          <LanguageSwitch />
          <div className="notification-wrap">
            <IconButton
              label={l('الإشعارات', 'Notifications')}
              aria-expanded={popover === 'notifications'}
              onClick={() =>
                setPopover((value) => (value === 'notifications' ? null : 'notifications'))
              }
            >
              <Bell size={19} />
              {tasks.length > 0 && <i className="notification-dot" />}
            </IconButton>
            {popover === 'notifications' && (
              <div className="notification-popover">
                <h3>{l('متابعة اليوم', 'À suivre aujourd’hui')}</h3>
                {tasks.length ? (
                  tasks.map((task) => (
                    <Link key={task.id} to="/tasks" onClick={() => setPopover(null)}>
                      {b(task.title)}
                      <small dir="ltr">{task.dueDate}</small>
                    </Link>
                  ))
                ) : (
                  <p>{l('لا مهام معلقة.', 'Aucune tâche en attente.')}</p>
                )}
                {reviews > 0 && <Link to="/access-requests" onClick={() => setPopover(null)}>
                  {l('طلبات نفاذ للمراجعة', 'Demandes d’accès à examiner')} <strong>{reviews}</strong>
                </Link>}
              </div>
            )}
          </div>
          {features.professionalNetwork && (
            <Link
              title={t('network')}
              aria-label={t('network')}
              className="icon-button journey-forum-shortcut"
              to="/network"
            >
              <MessageCircle size={19} />
            </Link>
          )}
          <div className="journey-profile">
            <button
              ref={profile}
              type="button"
              className="journey-profile-trigger"
              aria-label={l('القائمة المهنية', 'Menu professionnel')}
              aria-expanded={popover === 'profile'}
              aria-controls={popover === 'profile' ? 'workspace-profile-menu' : undefined}
              onClick={() => setPopover((value) => (value === 'profile' ? null : 'profile'))}
            >
              <Avatar name={name} size="sm" color={1} />
              <span>
                <strong>{name}</strong>
                {session && <small>{t(session.role)}</small>}
              </span>
              <ChevronDown size={14} />
            </button>
            {popover === 'profile' && (
              <nav className="journey-profile-popover" id="workspace-profile-menu" aria-label={l('القائمة المهنية', 'Menu professionnel')} ref={profileMenu}>
                <div>
                  <strong>{name}</strong>
                  {centre && (
                    <span>
                      {b(centre.name)} · {b(centre.region)}
                    </span>
                  )}
                </div>
                <NavLink to="/dashboard" onClick={() => setPopover(null)}><LayoutDashboard size={16} />{t('dashboard')}</NavLink>
                <NavLink to="/calendar" onClick={() => setPopover(null)}><CalendarDays size={16} />{l('الرزنامة', 'Calendrier')}</NavLink>
                <NavLink to="/tasks" onClick={() => setPopover(null)}><ListTodo size={16} />{t('tasks')}</NavLink>
                {canAdminister && (
                  <NavLink to="/administration" onClick={() => setPopover(null)}>
                    <ShieldCheck size={16} />
                    {l('الإدارة', 'Administration')}
                  </NavLink>
                )}
                {canRequestAccess && (
                  <Link to="/access-requests" onClick={() => setPopover(null)}>{l('طلبات ترخيص النفاذ', 'Demandes d’accès')}{reviews > 0 && <strong>{reviews}</strong>}</Link>
                )}
                {(session?.authorizedCentreIds?.length ?? 0) > 1 && (
                  <Link to="/select-centre" state={{ workspaceReturn: location.pathname + location.search }} onClick={() => setPopover(null)}>{l('تغيير المركز', 'Changer de centre')}</Link>
                )}
                {features.professionalNetwork && <NavLink to="/network" onClick={() => setPopover(null)}><MessageCircle size={16} />{t('network')}</NavLink>}
                <button
                  type="button"
                  onClick={() => {
                    setPopover(null);
                    setCommand(true);
                  }}
                >
                  {l('مساحات العمل', 'Espaces de travail')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigate('/logout', { replace: true, state: { intent: 'sign-out' } });
                  }}
                >
                  <LogOut size={16} />
                  {t('signout')}
                </button>
              </nav>
            )}
          </div>
        </div>
      </header>
      <div className="workspace">
        {storage === 'error' && (
          <div className="storage-error" role="alert">
            {l(
              'تعذر الاتصال بالخادم. قد تكون المعلومات المعروضة قديمة؛ أعد التحديث.',
              'Communication avec le serveur interrompue. Actualisez pour vérifier les informations.',
            )}
            <Button variant="secondary" onClick={() => void retry()}>
              {l('إعادة المحاولة', 'Réessayer')}
            </Button>
          </div>
        )}
        <CaseLocationBar />
        <main id="main-content" className="main-content">
          <WorkspaceBack />
          <Suspense fallback={<p role="status">{t('loading')}</p>}>
            {waitsForWorkspace && storage === 'loading'
              ? <p role="status">{t('loading')}</p>
              : <Fragment key={outletKey}><Outlet /></Fragment>}
          </Suspense>
        </main>
        <footer className="app-footer">
          <span>{t('demo')}</span>
          <span>
            <i className={`live-dot ${storage === 'saving' ? 'saving' : ''}`} />
            {storage === 'loading' ? t('loading') : storage === 'saving'
              ? l('جارٍ الحفظ…', 'Enregistrement…')
              : storage === 'error'
                ? l('خطأ في التخزين', 'Erreur de stockage')
                : l('محفوظ في قاعدة مسار المحلية', 'Enregistré dans la base MASAR locale')}
            <span>·</span>
            <span>{l('بيانات اصطناعية فقط', 'Données synthétiques uniquement')}</span>
          </span>
        </footer>
      </div>
      <Modal
        open={command}
        onClose={() => setCommand(false)}
        title={l('مساحات العمل', 'Espaces de travail')}
      >
        <div className="command-search">
          <Search size={20} />
          <input
            autoFocus
            value={query}
            aria-label={l('البحث عن مساحة عمل', 'Rechercher un espace de travail')}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={l('ابحث في مساحات العمل…', 'Rechercher un espace…')}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && search && matchingDestinations.length === 1) {
                go(matchingDestinations[0][1]);
              }
            }}
          />
        </div>
        <div className="command-results">
          {matchingDestinations.map(([key, path, Icon]) => (
            <button type="button" key={key} onClick={() => go(path)}>
              <Icon size={18} />
              <span>{t(key)}</span>
            </button>
          ))}
          {matchingDestinations.length === 0 && <p role="status">{t('noResults')}</p>}
        </div>
      </Modal>
    </div>
  );
}
