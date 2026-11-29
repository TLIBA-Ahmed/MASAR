# Catalogue des formulaires

Les vingt-deux formulaires partagent le même moteur : les définitions F01–F15 sont conservées, et F16–F22 sont définis dans `src/data/form-definitions/additional.ts`. La liste `reference` désigne les sources sans certifier une transcription exhaustive.

Le registre administratif permet de préparer un brouillon bilingue, prévisualiser les champs, publier nationalement, archiver et restaurer une définition comme nouvelle version. Les champs ajoutés ou modifiés portent une justification et une source documentaire. Une saisie existante suit sa version épinglée, y compris après archivage. Les brouillons administratifs ne figurent pas dans la projection professionnelle.

| ID  | Libellé arabe                           | Français                                              | Étapes proposées |
| --- | --------------------------------------- | ----------------------------------------------------- | ---------------- |
| F01 | دليل المحادثة الفردية                   | Guide de l’entretien individuel                       | 1, 2             |
| F02 | التدخل التربوي التأهيلي                 | Intervention éducative et réadaptation                | 2, 3, 4          |
| F03 | استدعاء                                 | Convocation                                           | 1                |
| F04 | بطاقة اتصال                             | Fiche de contact psychologique                        | 2                |
| F05 | بطاقة متابعة تربوية                     | Fiche de suivi éducatif                               | 3                |
| F06 | كراس النشاط اليومي الخاص بالمربي المختص | Registre quotidien de l’éducateur                     | 3                |
| F07 | بطاقة دخول                              | Entrée après absence ou retard                        | 3                |
| F08 | بطاقة التقييم الأولي                    | Évaluation initiale pluridisciplinaire                | 2                |
| F09 | جدول التقييم النهائي                    | Tableau d’évaluation finale                           | 4                |
| F10 | سجل الهدايا والجوائز                    | Registre des cadeaux et récompenses                   | 3                |
| F11 | بطاقة إحالة                             | Orientation interne                                   | 2                |
| F12 | جذاذة التقييم النفسي                    | Fiche d’évaluation psychologique                      | 2, 4             |
| F13 | المشروع التربوي الإفرادي                | Projet éducatif individualisé                         | 3, 4             |
| F14 | المشروع التكويني الإفرادي               | Projet individuel de formation                        | 3                |
| F15 | ملف حالة اجتماعية                       | Dossier de situation sociale                          | 1, 2, 5          |
| F16 | التفكير في مشروع حياة                   | Réflexion sur un projet de vie                        | 3, 5             |
| F17 | جدول ملاحظة                             | Grille d’observation longitudinale                    | 2, 3, 4          |
| F18 | الملف النفسي                            | Dossier psychologique détaillé                        | 2, 3, 4          |
| F19 | الوضع النفسي                            | État psychologique — observations                     | 2, 3, 4          |
| F20 | المشروع الإفرادي النفسي                 | Projet individuel psychologique                       | 3, 4             |
| F21 | البرنامج الإفرادي النفسي                | Programme individuel psychologique                    | 3, 4             |
| F22 | خطة التعهد النفسي وتعديل السلوك         | Plan d’accompagnement psychologique et comportemental | 2, 3, 4          |

F01 comporte identité, parents, parcours scolaire, formation conditionnelle, loisirs, environnement, attentes et observations. F02 propose observations et aptitudes, avec colonnes initiale/deuxième/finale distinctes, sans score global. F08 dispose d’une matrice de 11 critères × 3 dimensions (éducative, psychologique, sociale) avec oui/non/parfois. F12 contient dimensions émotionnelle, cognitive, sociale et synthèse professionnelle. F13 et F14 comprennent des programmes d’intervention répétables. F15 est organisé en quatorze sections A–N et utilise des champs conditionnels pour la classification professionnelle manuelle.

Les types disponibles sont texte, texte long, nombre, date, heure, radio, case à cocher, liste, choix multiples, tableau répétable et matrice. Les champs d’identité partagés affichent des projections protégées ; valider un formulaire ne modifie pas l’identité canonique. F16–F22 affichent le code enfant délivré par le backend, sans nom, date de naissance, photo ni champ de signature de l’enfant ou du tuteur.

F16 et F17 restent des supports de saisie professionnelle. Les souhaits de F16 n’ajoutent pas d’objectif confirmé et ne déclenchent pas de recommandation. F18–F22 requièrent un psychologue avec affectation et scopes actifs ; ces formulaires sont exclus du navigateur intelligent et des preuves de synthèse. Les étapes 4 et 5 restent futures pour le workflow du PoC ; les rattachements proposés ne les activent pas.

Seul le brouillon le plus récent est repris si son auteur est le professionnel connecté. Un brouillon d’un autre auteur n’est jamais écrasé. Un document complété ou validé devient une version conservée ; le bouton « Nouvelle version » repart des données actuelles. Les notes ne sont pas traduites automatiquement.

F05 et F06 sont aussi des projections des interventions et séances. Après une réalisation, ouvrir une nouvelle copie de F05/F06 pour constater les informations réutilisées. Une ancienne version validée ne doit jamais être réécrite par une séance ultérieure.

F03 récupère date et heure du premier rendez-vous ouvert associé au dossier. En cas de plusieurs rendez-vous, le professionnel doit vérifier la sélection ; un sélecteur explicite de rendez-vous constitue une amélioration prévue.

Les documents imprimables partagent un papier à en-tête MASAR, le centre, l’identifiant du dossier, la version et la mention de démonstration. Le rendu est un document HTML paginé par le navigateur ; l’export PDF passe par « Imprimer / Enregistrer en PDF ».

Voir `QUESTIONS_TO_VALIDATE.md` pour les libellés incertains et les adaptations du formulaire social aux enfants.
