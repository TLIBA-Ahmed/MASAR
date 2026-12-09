import { Link } from 'react-router-dom';
import { materialLabels } from '../../config/workflow';
import type { Bi, Recommendation, RecommendationConstraints, RecommendationContext } from '../../types';
import type { ActivityDraftVersion } from '../../services/recommendations';
import { ActivityGuide } from './ActivityProposals';
import './recommendation-document.css';

type Language = 'ar' | 'fr';

export function RecommendationDocument({
  recommendation,
  context,
  language,
  intent,
  goals,
  constraints,
  draft,
  draftPending,
  draftUnavailable,
}: {
  recommendation: Recommendation;
  context: RecommendationContext;
  language: Language;
  intent: string;
  goals: Bi[];
  constraints: RecommendationConstraints;
  draft?: ActivityDraftVersion['payload'];
  draftPending: boolean;
  draftUnavailable: boolean;
}) {
  if (recommendation.document) {
    const document = recommendation.document;
    return <article className="recommendation-document" lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <header>
        <p className="recommendation-document-kicker">
          {language === 'ar' ? 'مسودة توصية مهنية' : 'Brouillon de recommandation professionnelle'}
          {' · '}{document.mode === 'deterministic'
            ? (language === 'ar' ? 'إعداد حتمي' : 'Rédaction déterministe')
            : (language === 'ar' ? 'ذكاء اصطناعي محلي' : 'IA locale')}
        </p>
        <h2>{document.title[language]}</h2>
        <p><bdi className="mono">{document.childCode}</bdi> · {language === 'ar' ? 'المرحلة' : 'Étape'} {document.stage}</p>
      </header>
      {document.sections.map((section) => <section key={section.key}>
        <h3>{section.heading[language]}</h3>
        {section.paragraphs.map((paragraph, index) => <p key={index} className="narrative" dir="auto">{paragraph[language]}</p>)}
        {section.bullets.length > 0 && <ul>{section.bullets.map((bullet, index) =>
          <li key={index} className="narrative" dir="auto">{bullet[language]}</li>)}</ul>}
      </section>)}
      <footer>
        <h3>{language === 'ar' ? 'المصادر' : 'Sources'}</h3>
        <ul>{recommendation.sources?.map((source) => <li key={source.id}>
          <Link to={source.path}>{source.label[language]}</Link>
        </li>)}</ul>
      </footer>
    </article>;
  }
  const label = (ar: string, fr: string) => language === 'ar' ? ar : fr;
  const title = recommendation.title?.[language] || label('مقترح مهني', 'Proposition professionnelle');
  const isActivity = recommendation.kind === 'activity';
  const materials = draft?.materials ?? constraints.materials;
  const documentary = !isActivity;
  const approach = context.recommendationStrategy === 'documents' ? [
    label('تحقق من النموذج المعني ونسخته وحالة اعتماده قبل استعماله.', 'Vérifier le formulaire concerné, sa version et son état de validation avant de l’utiliser.'),
    label('قارن المعلومات المطلوبة بالوثائق التي يحق لك قراءتها، وحدد العناصر الناقصة دون نقل بيانات خاصة إلى التقرير.', 'Comparer les informations nécessaires aux documents que vous êtes autorisé à lire et relever les éléments manquants sans recopier de données privées dans ce rapport.'),
    label('اطلب من المهني المخول مراجعة أي استكمال أو تصحيح، ثم سجل القرار في الملف وفق الإجراء المخصص.', 'Faire revoir tout complément ou correction par le professionnel habilité, puis consigner sa décision dans le dossier par la commande dédiée.'),
  ] : context.recommendationStrategy === 'deadlines' ? [
    label('راجع المواعيد المثبتة في الملف وحدد الجهة المسؤولة عن المتابعة.', 'Relire les échéances documentées dans le dossier et identifier le professionnel chargé du suivi.'),
    label('اتفق مع الفريق على تاريخ مراجعة واقعي دون تحويل المقترح إلى موعد رسمي تلقائيًا.', 'Convenir avec l’équipe d’une date de réexamen réaliste sans transformer automatiquement la proposition en échéance officielle.'),
    label('وثق ما أُنجز وما بقي مع سبب أي تأجيل.', 'Documenter ce qui a été réalisé, ce qui reste à faire et le motif d’un éventuel report.'),
  ] : context.recommendationStrategy === 'orientation' ? [
    label('تحقق من الأهداف والموارد المتاحة قبل مناقشة خيار التوجيه.', 'Vérifier les objectifs et les ressources disponibles avant de discuter d’une orientation.'),
    label('اعرض الخيارات على الفريق المعني وسجل مبررات القرار البشري.', 'Présenter les options à l’équipe concernée et consigner la motivation de la décision humaine.'),
    label('خطط للمتابعة بصورة مستقلة؛ لا يؤدي التوجيه إلى إغلاق الملف تلقائيًا.', 'Prévoir le suivi par une action distincte ; une orientation ne clôt jamais automatiquement le dossier.'),
  ] : context.recommendationStrategy === 'coordination' ? [
    label('حدد المهنيين المعنيين ومجال مساهمة كل واحد وفق صلاحياته الحالية.', 'Identifier les professionnels concernés et la contribution de chacun selon ses droits actuels.'),
    label('شارك فقط المراجع المسموح بها واطلب مراجعة أي وثيقة مقيّدة.', 'Partager uniquement les références autorisées et demander une revue pour tout document restreint.'),
    label('سجل الاتفاقات والخطوات التالية داخل الملف بعد تأكيدها من الفريق.', 'Consigner les accords et les prochaines étapes dans le dossier après confirmation par l’équipe.'),
  ] : [
    label('راجع المصدر المذكور أدناه وتحقق من ملاءمته للهدف المؤكد والسياق الحالي.', 'Consulter la source indiquée ci-dessous et vérifier sa pertinence pour l’objectif confirmé et le contexte actuel.'),
    label('حدد مع المهني المعني الوقت والمواد والمشاركين قبل بدء النشاط أو الإجراء.', 'Définir avec le professionnel concerné la durée, le matériel et les participants avant l’activité ou la démarche.'),
    label('نفذ الخطوات الموجودة في المصدر بعد تكييفها مع الملاحظات المهنية المتاحة، دون افتراض معلومات غير موثقة.', 'Suivre les étapes de la source en les adaptant aux observations professionnelles disponibles, sans supposer de faits non documentés.'),
    label('سجل ما تم فعله وما لوحظ، ثم راجع الحاجة إلى تعديل المقترح مع الفريق.', 'Consigner ce qui a été réalisé et observé, puis revoir avec l’équipe les adaptations nécessaires.'),
  ];
  return <article className="recommendation-document" lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}>
    <header>
      <p className="recommendation-document-kicker">
        {isActivity ? label('تقرير نشاط مقترح', 'Rapport d’activité proposé')
          : label('وثيقة توصية مهنية', 'Document de recommandation professionnelle')}
      </p>
      <h2>{title}</h2>
      <p>{label('مسودة للمراجعة المهنية', 'Brouillon soumis à la revue professionnelle')}</p>
    </header>

    <section>
      <h3>{label('الطلب والسياق', 'Intention et contexte')}</h3>
      <p className="narrative" dir="auto">{intent.trim() || label('إعداد مقترح ملائم لهذا السياق المهني.', 'Préparer une proposition adaptée à ce contexte professionnel.')}</p>
      <p>{context.description[language]}</p>
      {recommendation.summary?.[language] && <p>{recommendation.summary[language]}</p>}
    </section>

    <section>
      <h3>{label('الأهداف المؤكدة', 'Objectifs confirmés')}</h3>
      {goals.length ? <ul>{goals.map((goal, index) => <li key={index}>{goal[language]}</li>)}</ul>
        : <p>{label('لا توجد أهداف مؤكدة ضمن هذا الطلب؛ يجب التحقق منها قبل أي تخطيط.',
          'Aucun objectif confirmé dans cette demande ; les vérifier avant toute planification.')}</p>}
      {recommendation.reasons.length > 0 && <p>{recommendation.reasons.map((reason) => reason[language]).join(' ')}</p>}
    </section>

    {draft?.guidance ? <ActivityGuide draft={draft} /> : <section>
      <h3>{label('خطوات التنفيذ المقترحة', 'Démarche proposée')}</h3>
      <ol>{approach.map((step, index) => <li key={index}>{step}</li>)}</ol>
      {recommendation.modelExplanation && <p>{recommendation.modelExplanation}</p>}
    </section>}

    {draft?.steps?.length ? <section>
      <h3>{label('خطوات موثقة في المصدر', 'Étapes documentées dans la source')}</h3>
      <ol>{draft.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
    </section> : null}

    <section>
      <h3>{documentary ? label('شروط الاستعمال والتكييف', 'Conditions d’utilisation et adaptations')
        : label('المدة والمواد والتكييف', 'Durée, matériel et adaptations')}</h3>
      {!documentary && <>
        <p>{label('المدة القصوى المختارة', 'Durée maximale retenue')} : {draft?.duration ?? constraints.maxDuration} {label('دقيقة', 'minutes')}.
          {' '}{label('عدد المشاركين', 'Participants')} : {draft?.participants ?? constraints.participants}.</p>
        <p>{label('المواد', 'Matériel')} : {materials.length
          ? materials.map((item) => materialLabels[item]?.[language] ?? item).join(' · ')
          : label('لا توجد مواد محددة في الطلب.', 'Aucun matériel précisé dans la demande.')}</p>
      </>}
      {documentary && <p>{label('استخدم هذه الوثيقة داخل نطاق الصلاحيات الحالية فقط. تحقق من صلاحية المصدر عند فتحه، وحدد مع المهني المعني ما يجب تكييفه قبل أي إجراء رسمي.',
        'Utiliser ce document dans le périmètre des droits actuels. Revérifier l’accès à la source lors de son ouverture et définir avec le professionnel concerné les adaptations nécessaires avant tout acte officiel.')}</p>}
      {draft?.adaptations ? <p>{draft.adaptations}</p>
        : <p>{label('يمكن تعديل الإيقاع وطريقة المشاركة بعد ملاحظة الاستجابة الفعلية، ثم توثيق سبب التعديل. لا تُستنتج قدرة الطفل أو حاجته من هذا المقترح وحده.',
          'Le rythme et la forme de participation peuvent être ajustés à partir des observations réelles, puis le motif de l’adaptation doit être documenté. Cette proposition seule ne permet pas de déduire les capacités ou les besoins de l’enfant.')}</p>}
      {draft?.conditions && <p>{draft.conditions}</p>}
    </section>

    <section>
      <h3>{label('المتابعة والقرار المهني', 'Suivi et décision professionnelle')}</h3>
      <p>{label('دوّن الملاحظات القابلة للتحقق، وما ساعد على المشاركة، وما يحتاج إلى تعديل. ناقش النتائج مع الفريق قبل أي قرار بشأن الخطة أو موعد جديد.',
        'Noter les observations vérifiables, les conditions qui ont facilité la participation et les points à adapter. Discuter des résultats avec l’équipe avant toute décision sur le plan ou une nouvelle échéance.')}</p>
      <p>{label('قبول هذه الوثيقة أو تكييفها يسجل رأيًا مهنيًا فقط. يتطلب التخطيط إجراءً منفصلًا في الملف.',
        'Accepter ou adapter ce document enregistre uniquement un avis professionnel. La planification exige une action distincte dans le dossier.')}</p>
    </section>

    <footer>
      <h3>{label('المصادر', 'Sources')}</h3>
      <ul>{recommendation.sources?.map((source) => <li key={source.id}>
        <Link to={source.path}>{source.label[language]}</Link>
      </li>)}</ul>
      {draftPending && <p role="status">{label('يجري إعداد الدليل التفصيلي محليًا؛ ستُحدَّث هذه الوثيقة عند اكتماله.',
        'Le guide détaillé est préparé localement ; ce document sera enrichi dès qu’il sera prêt.')}</p>}
      {draftUnavailable && <p role="status">{label('تعذر إعداد الدليل المحلي. تبقى الأجزاء المستندة إلى المصدر متاحة للمراجعة المهنية.',
        'Le guide local est indisponible. Les parties fondées sur la source restent consultables pour la revue professionnelle.')}</p>}
    </footer>
  </article>;
}
