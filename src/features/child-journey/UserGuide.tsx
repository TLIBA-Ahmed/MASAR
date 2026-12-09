import { useState } from 'react';
import { ChevronDown, PlayCircle } from 'lucide-react';
import { useLocale } from '../../i18n';
import { version } from '../../../package.json';

type Lang = 'ar' | 'fr';
const bi = (ar: string, fr: string) => ({ ar, fr });

const steps = [
  {
    title: bi('الدخول', 'Se connecter'),
    body: bi(
      'أدخل اسمك الكامل وكلمة المرور. تظهر لك فقط الملفات والمجموعات المسندة إليك.',
      'Saisissez votre nom complet et votre mot de passe. Seuls les dossiers et groupes qui vous sont confiés s’affichent.',
    ),
  },
  {
    title: bi('البحث', 'Rechercher'),
    body: bi(
      'اكتب اسم طفل أو رمزه أو استمارة (F01 إلى F22) أو اسم صفحة. يمكنك الكتابة بالعربية أو بالفرنسية أو بالدارجة (مثلًا: rasm أو 7ikaya).',
      'Tapez le nom ou le code d’un enfant, un formulaire (F01 à F22) ou une page. Écrivez en arabe, en français ou en derja (par exemple : rasm ou 7ikaya).',
    ),
  },
  {
    title: bi('اختيار مرحلة', 'Choisir une étape'),
    body: bi(
      'يعرض المسار المراحل الخمس وعدد الأطفال في كل منها. افتح مرحلة لرؤية ملفاتها.',
      'Le parcours affiche les cinq étapes et le nombre d’enfants dans chacune. Ouvrez une étape pour voir ses dossiers.',
    ),
  },
  {
    title: bi('فتح ملف الطفل', 'Ouvrir le dossier'),
    body: bi(
      'يجمع الملف المركزي مسار الطفل. كل مرحلة تضم استماراتها وأهدافها والاقتراحات المرتبطة بها.',
      'Le dossier central réunit le parcours de l’enfant. Chaque étape regroupe ses formulaires, ses objectifs et ses suggestions.',
    ),
  },
  {
    title: bi('تعمير الاستمارات', 'Remplir les formulaires'),
    body: bi(
      'املأ التبويبات واحدًا تلو الآخر. تبقى التعديلات مسودة إلى أن تتم المصادقة عليها.',
      'Remplissez les onglets un par un. Les modifications restent un brouillon jusqu’à leur validation.',
    ),
  },
  {
    title: bi('قائمة الملف الشخصي', 'Menu du profil'),
    body: bi(
      'لوحة القيادة والرزنامة والمهام والمنتدى موجودة في القائمة أعلى الصفحة.',
      'Le tableau de bord, le calendrier, les tâches et le forum se trouvent dans le menu en haut de la page.',
    ),
  },
];

const videoPath = (lang: Lang) => `/guide/masar-guide-${lang}.webm`;
const posterPath = (lang: Lang) => `/guide/masar-guide-${lang}.jpg`;

// Kept outside the component: the home page can remount the guide after its
// first data load, which would otherwise close it while someone is reading.
let guideOpen = false;

export function UserGuide() {
  const { l, lang } = useLocale();
  const [open, setOpen] = useState(guideOpen);
  const current: Lang = lang === 'fr' ? 'fr' : 'ar';
  const other: Lang = current === 'ar' ? 'fr' : 'ar';
  const [videoLang, setVideoLang] = useState<Lang>(current);
  const [missing, setMissing] = useState<Lang | null>(null);
  const shown = videoLang;
  return (
    <details
      className="journey-guide"
      open={open}
      onToggle={(event) => {
        guideOpen = event.currentTarget.open;
        setOpen(guideOpen);
      }}
    >
      <summary>
        <ChevronDown className="journey-guide-chevron" size={20} aria-hidden="true" />
        <span className="journey-guide-title">{l('دليل الاستعمال', 'Guide d’utilisation')}</span>
        <span className="journey-guide-version">{l(`الإصدار ${version}`, `Version ${version}`)}</span>
      </summary>
      <p className="journey-guide-intro">
        {l('كيف تستعمل منصة مسار في عملك اليومي، في ست خطوات.', 'Utiliser MASAR au quotidien, en six étapes.')}
      </p>
      <div className="journey-guide-body">
        <figure className="journey-guide-video">
          {missing === shown ? (
            <div className="journey-guide-video-missing" role="status">
              <PlayCircle size={36} aria-hidden="true" />
              <p>{l('فيديو الدليل غير متوفر حاليًا.', 'La vidéo du guide n’est pas encore disponible.')}</p>
            </div>
          ) : (
            <video
              key={shown}
              controls
              preload="none"
              playsInline
              poster={posterPath(shown)}
              onError={() => setMissing(shown)}
              aria-label={l('فيديو دليل الاستعمال', 'Vidéo du guide d’utilisation')}
            >
              <source src={videoPath(shown)} type="video/webm" onError={() => setMissing(shown)} />
            </video>
          )}
          <figcaption>
            <span>
              {shown === 'ar'
                ? l('النسخة العربية', 'Version arabe')
                : l('النسخة الفرنسية', 'Version française')}
            </span>
            <button type="button" onClick={() => setVideoLang(shown === current ? other : current)}>
              {shown === current
                ? l('شاهد بالفرنسية', 'Voir en arabe')
                : l('العودة إلى العربية', 'Revenir au français')}
            </button>
          </figcaption>
        </figure>
        <ol className="journey-guide-steps">
          {steps.map((step) => (
            <li key={step.title.fr}>
              <h3>{l(step.title.ar, step.title.fr)}</h3>
              <p>{l(step.body.ar, step.body.fr)}</p>
            </li>
          ))}
        </ol>
      </div>
    </details>
  );
}
