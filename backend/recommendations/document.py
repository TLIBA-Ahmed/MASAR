"""Compose reviewable, source-bound recommendation documents for the demo workflow.

This composer does not infer facts about a child. It expands only the professional
request, confirmed objectives, an eligible catalogue source and explicit constraints.
"""
from ..case_management import bi


TITLES = {
    'project': bi('مسودة مشروع فردي مقترح', 'Projet individualisé proposé'),
    'activities': bi('تقرير نشاط مقترح', 'Rapport d’activité proposé'),
    'support': bi('خطة نشاط دعم مقترحة', 'Plan d’activité de soutien proposé'),
    'social': bi('مقترح تدخل اجتماعي', 'Proposition d’intervention sociale'),
    'family': bi('مقترح مواكبة أسرية', 'Proposition d’accompagnement familial'),
    'resources': bi('توصية بموارد مهنية', 'Recommandation de ressources professionnelles'),
    'coordination': bi('مذكرة تنسيق مهني مقترحة', 'Note de coordination professionnelle proposée'),
    'documents': bi('مذكرة تحضير وثائقي مقترحة', 'Note de préparation documentaire proposée'),
    'deadlines': bi('مذكرة متابعة المواعيد مقترحة', 'Note de suivi des échéances proposée'),
    'training': bi('برنامج تكوين مقترح', 'Programme de formation proposé'),
    'orientation': bi('مذكرة توجيه مقترحة', 'Note d’orientation proposée'),
}

STEPS = {
    'project': [
        bi('حدد هدفا عمليا لكل هدف مهني مؤكد، مع وصف ما سيلاحظه الفريق وكيف سيوثق التقدم دون إصدار حكم على الطفل.',
           'Décliner chaque objectif professionnel confirmé en action observable. Décrire ce que l’équipe observera et comment elle documentera l’avancement, sans porter de jugement sur l’enfant.'),
        bi('ناقش ترتيب الأولويات مع المهنيين المعنيين، ثم اختر من المورد المعتمد ما يخدم الأهداف المختارة فعلا.',
           'Discuter l’ordre des priorités avec les professionnels concernés, puis retenir dans la ressource approuvée les éléments qui servent réellement les objectifs choisis.'),
        bi('حدد المسؤول عن كل action، والظروف اللازمة، وفترة مراجعة مقترحة. اترك القرارات الرسمية للتخطيط المهني المنفصل.',
           'Préciser pour chaque action un responsable, les conditions nécessaires et une période de réexamen proposée. Réserver les décisions officielles à la planification professionnelle distincte.'),
        bi('اعرض المسودة على الفريق المعني، وسجل ما يجب توضيحه قبل اعتماد أي نسخة من المشروع الفردي.',
           'Présenter le brouillon à l’équipe concernée et consigner les points à préciser avant la validation de toute version du projet individualisé.'),
    ],
    'activities': [
        bi('اربط النشاط بهدف مؤكد وحدد ناتجا قابلا للملاحظة قبل بداية الحصة.', 'Relier l’activité à un objectif confirmé et définir un résultat observable avant la séance.'),
        bi('جهز المكان والمواد المتاحة، ثم قدم تعليمات قصيرة ومتدرجة مع فرصة واضحة للمشاركة.', 'Préparer l’espace et le matériel disponible, puis proposer des consignes courtes et progressives avec une possibilité claire de participation.'),
        bi('سجل ما تم تنفيذه فعلا والتعديلات التي اقترحها المهني أثناء الحصة.', 'Noter ce qui a été effectivement réalisé et les adaptations proposées par le professionnel pendant la séance.'),
        bi('اختتم بمراجعة ما لوحظ مع الفريق قبل اقتراح تكرار النشاط أو تغييره.', 'Clore par une revue des observations avec l’équipe avant de proposer une répétition ou une modification de l’activité.'),
    ],
    'documents': [
        bi('حدد الوثيقة المطلوبة ونسختها وحالة اعتمادها ضمن نطاق الصلاحيات الحالي.', 'Identifier le document concerné, sa version et son état de validation dans le périmètre d’accès actuel.'),
        bi('راجع الحقول أو الإثباتات اللازمة في المصادر المصرح بها، وسجل الثغرات دون نسخ بيانات خاصة إلى هذه المذكرة.', 'Examiner les champs ou justificatifs nécessaires dans les sources autorisées et noter les lacunes sans recopier de données privées dans cette note.'),
        bi('اطلب مراجعة المهني المخول لكل تصحيح أو استكمال، مع بيان المصدر الذي يدعم التعديل.', 'Demander au professionnel habilité de revoir chaque correction ou complément, en indiquant la source qui le justifie.'),
        bi('تحقق من النسخة النهائية عبر إجراء التوثيق المخصص قبل اعتبار الملف مكتملا.', 'Vérifier la version finale au moyen de la procédure documentaire dédiée avant de considérer le dossier comme complet.'),
    ],
    'deadlines': [
        bi('راجع المواعيد الموثقة وحدد ما إذا كان لكل موعد مسؤول ومصدر وتاريخ صالح.', 'Revoir les échéances documentées et vérifier que chacune possède un responsable, une source et une date valable.'),
        bi('اتفق مع الفريق على ما يحتاج إلى تذكير أو إعادة فحص، دون إنشاء موعد رسمي تلقائيا.', 'Convenir avec l’équipe des rappels et réexamens utiles, sans créer automatiquement une échéance officielle.'),
        bi('وثق المنجز والمتبقي وأسباب التأجيل في السجل المختص بعد التحقق المهني.', 'Documenter les éléments réalisés et restants ainsi que les motifs de report dans le registre approprié après vérification professionnelle.'),
    ],
    'coordination': [
        bi('حدد الأدوار المهنية المعنية وما يمكن لكل طرف الاطلاع عليه ضمن صلاحياته الحالية.', 'Identifier les rôles professionnels concernés et les éléments auxquels chacun peut accéder dans son périmètre actuel.'),
        bi('حضر نقاط النقاش انطلاقا من الأهداف أو الوثائق المصرح بها، مع إبقاء السرد الخاص في موضعه المحمي.', 'Préparer les points de discussion à partir des objectifs ou documents autorisés, en gardant les récits privés dans leur espace protégé.'),
        bi('سجل الاتفاقات والمسؤوليات والخطوات التالية بعد موافقة المهنيين، دون تحويل هذه المذكرة إلى قرار رسمي.', 'Consigner les accords, responsabilités et prochaines étapes après l’avis des professionnels, sans transformer cette note en décision officielle.'),
    ],
}

GOAL_ACTIONS = {
    'cooperation': bi('اقترح مهمة مشتركة بأدوار قابلة للتبديل، وسجل كيف جرى تبادل الأدوار والمساعدة المتبادلة.',
                      'Proposer une tâche commune avec des rôles échangeables et noter comment les rôles et l’entraide se sont effectivement partagés.'),
    'social': bi('اقترح مشاركة تدريجية في نشاط جماعي، وراقب فرص المبادرة والتفاعل دون فرض وتيرة موحدة.',
                 'Prévoir une participation progressive à une activité de groupe et observer les occasions d’initiative et d’échange sans imposer un rythme unique.'),
    'communication': bi('جهز وقتا قصيرا للتعبير والرد، وسجل وسائل التواصل التي اختارها الطفل أثناء النشاط.',
                        'Prévoir un temps court pour exprimer une idée et y répondre, puis noter les moyens de communication effectivement choisis pendant l’activité.'),
    'autonomy': bi('قدم اختيارا محدودا بين مهمتين واضحتين، وسجل ما أمكن إنجازه باستقلال وما احتاج إلى دعم.',
                   'Offrir un choix limité entre deux tâches claires et noter ce qui a été réalisé de manière autonome ou avec un appui.'),
    'emotions': bi('وفر وسيلة اختيارية للتعبير عن الشعور، وسجل ما قيل أو ظهر دون استنتاج حالة نفسية.',
                   'Prévoir un moyen facultatif d’exprimer un ressenti et noter uniquement ce qui a été dit ou observé, sans interprétation psychologique.'),
    'regulation': bi('اتفق على وقفة قصيرة وإشارة طلب مساعدة، ثم سجل استعمالهما الفعلي في ظروف النشاط.',
                     'Convenir d’une courte pause et d’un signal pour demander de l’aide, puis noter leur utilisation réelle pendant l’activité.'),
}


def _objective_plan(goal, source_title):
    label = goal['description']
    action = GOAL_ACTIONS.get(goal.get('skill'), bi(
        'اختر خطوة صغيرة من المورد المهني، ثم سجل ما تم تنفيذه فعلا وما يحتاج إلى تكييف.',
        'Choisir une petite étape issue de la ressource professionnelle, puis noter ce qui a été réalisé et ce qui doit être adapté.'))
    return bi('الهدف المؤكد: ' + label['ar'] + '. اعتمادا على «' + source_title['ar'] + '»، ' + action['ar'],
              'Objectif confirmé : ' + label['fr'] + '. En s’appuyant sur « ' + source_title['fr'] + ' », ' + action['fr'])


def _step_set(strategy):
    if strategy in STEPS:
        return STEPS[strategy]
    if strategy in ('support', 'training'):
        return STEPS['activities']
    if strategy in ('social', 'family', 'orientation'):
        return STEPS['coordination']
    return [
        bi('راجع مدى صلة المورد بالطلب والأهداف المؤكدة قبل اقتراح استعماله.', 'Vérifier la pertinence de la ressource pour la demande et les objectifs confirmés avant de proposer son utilisation.'),
        bi('حدد المعلومات الناقصة وشروط الاستعمال العملي مع المهني المعني.', 'Identifier les informations manquantes et les conditions d’utilisation pratique avec le professionnel concerné.'),
        bi('وثق الاستعمال والنتائج القابلة للملاحظة ثم راجع الحاجة إلى التعديل.', 'Documenter l’utilisation et les résultats observables, puis réexaminer les adaptations nécessaires.'),
    ]


def build_document(template, source, goals, intent, additional, constraints, child_code, stage, mode):
    strategy = template['payload']['recommendationStrategy']
    title = TITLES.get(strategy, TITLES['resources'])
    source_title = source['title']
    source_description = source['description']
    objective_labels = [_objective_plan(goal, source_title) if strategy=='project' else goal['description']
                        for goal in goals]
    duration = constraints.get('maxDuration', 60)
    participants = constraints.get('participants', 1)
    materials = constraints.get('materials') or []
    return {
        'title': title,
        'kind': template['payload']['outputSchema'],
        'mode': mode,
        'childCode': child_code,
        'stage': stage,
        'sections': [
            {'key': 'request', 'heading': bi('الطلب والإطار', 'Demande et périmètre'), 'paragraphs': [
                bi('هذه مسودة مهنية مرتبطة بالرمز ' + child_code + ' والمرحلة ' + str(stage) + '. الطلب الذي أدخله المهني: ' + intent,
                   'Ce brouillon professionnel concerne le code ' + child_code + ' et l’étape ' + str(stage) + '. Intention formulée par le professionnel : ' + intent),
                *([bi('توضيحات مهنية إضافية: ' + additional, 'Précisions professionnelles supplémentaires : ' + additional)] if additional else []),
                bi('يستعمل المقترح فقط الأهداف المؤكدة والمورد المؤهل المذكور أدناه. لا يفترض وقائع إضافية عن الطفل ولا يعد قرارا رسميا.',
                   'La proposition utilise les objectifs confirmés et la ressource éligible citée ci-dessous. Elle ne suppose aucun fait supplémentaire sur l’enfant et ne constitue pas une décision officielle.'),
            ], 'bullets': []},
            {'key': 'evidence', 'heading': bi('الأساس الموثق', 'Éléments vérifiés'), 'paragraphs': [
                bi('المورد المختار: ' + source_title['ar'] + '. ' + source_description['ar'],
                   'Ressource retenue : ' + source_title['fr'] + '. ' + source_description['fr']),
                bi('جرى فحص أهلية المورد ضمن الفئة المهنية والسياق الحالي قبل إعداد هذا المقترح. يجب التحقق من صلاحية الوصول مجددا عند فتح المصدر أو مراجعته.',
                   'L’éligibilité de cette ressource a été vérifiée pour le contexte professionnel actuel avant la rédaction. L’accès à la source doit être revérifié lors de son ouverture ou de sa revue.'),
            ], 'bullets': objective_labels},
            {'key': 'action', 'heading': bi('الخطوات العملية المقترحة', 'Démarche proposée'), 'paragraphs': [
                bi('الخطوات التالية مسودة عمل تخضع لتقدير المهني وتكييفه. يبدأ التنفيذ فقط بعد التثبت من الصلاحيات والظروف الواقعية.',
                   'Les étapes suivantes constituent une base de travail à examiner et adapter par le professionnel. Leur mise en œuvre suppose une vérification des droits et des conditions réelles.'),
            ], 'bullets': _step_set(strategy)},
            {'key': 'conditions', 'heading': bi('الشروط والتكييف', 'Conditions et adaptations'), 'paragraphs': [
                bi('المدة القصوى التي حددها المهني: ' + str(duration) + ' دقيقة؛ عدد المشاركين المقترح: ' + str(participants) + '. المواد المختارة: ' + (', '.join(materials) if materials else 'لم تحدد مواد') + '.',
                   'Durée maximale indiquée : ' + str(duration) + ' minutes ; effectif envisagé : ' + str(participants) + '. Matériel sélectionné : ' + (', '.join(materials) if materials else 'aucun matériel précisé') + '.'),
                bi('قبل التطبيق، راجع مدى ملاءمة الإيقاع وطريقة المشاركة والتواصل مع الفريق. سجل سبب كل تكييف انطلاقا من ملاحظات فعلية لا من افتراضات.',
                   'Avant toute application, vérifier avec l’équipe le rythme, la forme de participation et la manière de communiquer. Motiver chaque adaptation par des observations réelles plutôt que par des suppositions.'),
            ], 'bullets': []},
            {'key': 'follow_up', 'heading': bi('المتابعة والمراجعة', 'Suivi et revue'), 'paragraphs': [
                bi('حدد مع الفريق مؤشرَين قابلَين للملاحظة مرتبطَين بالهدف المختار، ثم سجل ما تم فعلا وما بقي غير مؤكد بعد كل مراجعة.',
                   'Définir avec l’équipe deux indicateurs observables liés à l’objectif retenu, puis consigner ce qui a été fait et ce qui demeure incertain après chaque revue.'),
                bi('اعرض النتائج على المهنيين المعنيين وحدد ما إذا كان المقترح يحتاج إلى تعديل أو تأجيل. قبول هذه المسودة يسجل رأيا مهنيا فقط؛ التخطيط إجراء منفصل.',
                   'Présenter les observations aux professionnels concernés et décider si la proposition doit être adaptée ou reportée. Accepter ce brouillon enregistre un avis professionnel ; la planification reste une action distincte.'),
            ], 'bullets': []},
            {'key': 'limits', 'heading': bi('نقاط تحتاج إلى تحقق', 'Points à vérifier'), 'paragraphs': [
                bi('تحقق من اكتمال الأهداف والمصادر والمواعيد والأشخاص المسؤولين قبل أي اعتماد. أي معلومة غير واردة في هذه المسودة تبقى قيد التحقق.',
                   'Vérifier la complétude des objectifs, sources, échéances et responsables avant toute validation. Toute information absente de ce brouillon reste à confirmer.'),
                bi('لا ينتج هذا المقترح تشخيصا أو تصنيفا أو قرار توجيه أو إغلاقا تلقائيا. يحتفظ المهني بالقرار المعلل وبنسخة الوثيقة التي راجعها.',
                   'Cette proposition ne produit ni diagnostic, ni classement, ni décision d’orientation ou clôture automatique. Le professionnel conserve la décision motivée et la version du document examinée.'),
            ], 'bullets': []},
        ],
    }
