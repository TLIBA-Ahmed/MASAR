# État de la migration Full Stack

## Échange dans la messagerie du Forum — 29 novembre 2026

Dans « Équipe pluridisciplinaire », Khaled Jebali échange avec Nadia Ben Amor, psychologue, et Amina Ayari, travailleuse sociale, sur la préparation d’un atelier. L’en-tête affiche les participants et leurs rôles en français ou en arabe. Les quatre messages fictifs ont été insérés dans la conversation existante du centre de démonstration de Siliana, après les deux premiers messages. Les douze messages préexistants ont été conservés et une seconde exécution a laissé la conversation identique.

Le lint, les 76 tests frontend, le build et huit tests backend ciblés du Forum passent. Le scénario Playwright vérifie les réponses et les rôles sur ordinateur en français et sur mobile en arabe.

## Recherche d’enfants dans la barre supérieure — 29 novembre 2026

Le bouton « Enfants » permet aux professionnels de rechercher par prénom, nom de famille, nom complet ou code enfant depuis la barre supérieure, également sur mobile. Le serveur utilise le périmètre du parcours pour sélectionner les dossiers. Chaque suggestion affiche le code et charge le nom via la consultation d’identité dédiée, selon les droits du dossier. Les saisies nominatives restent dans la barre de recherche et transitent dans le corps de la requête dédiée.

Le lint, les 76 tests frontend et le build passent. Deux scénarios Playwright couvrent la recherche générale, la recherche nominative, l’ouverture au clavier et le rendu arabe sur mobile. Le test backend de recherche nominative vérifie le périmètre d’identité et les affectations de groupe.

La suite backend générale compte 152 tests réussis et cinq échecs sur les assertions de révocation du Forum, des téléchargements et de l’export. Ces tests révoquent l’affectation de groupe de l’éducateur alors que le jeu de démonstration lui attribue aussi un dossier historique directement.

## Résultats des recommandations dans le dossier — 28 novembre 2026

Le bouton « Recommander des activités » de la carte des objectifs lance une demande au moteur central et affiche les propositions sourcées directement sous le bouton. Le résultat indique le mode renvoyé par l’API et, le cas échéant, le motif de l’absence de proposition. Le formulaire détaillé reste accessible par « Ajuster les critères de recommandation ». Les actions de revue enregistrent un avis professionnel séparé de la planification.

Vérification dans Chrome sur l’aperçu `localhost:5178` avec le dossier synthétique `CDIS-014` et le profil éducateur. Le moteur CPU local a renvoyé quatre propositions, affichées dans la carte du dossier.

Le lint, les 76 tests frontend, le build et les 16 tests backend de recommandations et de sécurité IA passent. Playwright vérifie l’affichage dans le dossier, le lien vers la source, l’ouverture de la revue et l’état d’indisponibilité en arabe sur mobile. Le scénario CPU du moteur détaillé valide aussi l’enregistrement d’un avis professionnel.

## Connexion locale depuis Chrome — 28 novembre 2026

L’API de l’aperçu sur le port 5178 rejetait avec `ORIGIN_DENIED` la connexion ouverte depuis `localhost`. Le script de démarrage transmet maintenant le port Vite à l’API, qui autorise `localhost` et `127.0.0.1` sur ce port. Les essais dans Chrome ont vérifié la connexion et la déconnexion aux deux adresses en français, ainsi que la connexion après actualisation en arabe sur `localhost`. Les requêtes de connexion depuis un hôte ou un port hors configuration restent refusées et le jeton CSRF reste obligatoire.

Le lint, les 76 tests frontend, le build et les 33 tests backend d’entrée et de sécurité passent. Les tests de révocation à l’entrée prennent aussi en compte les affectations directes du dossier historique fictif.

## Couleurs d’accent par rôle — 28 novembre 2026

La couleur d’accent suit le rôle affiché dans la session professionnelle. Le rôle social utilise le vert sarcelle, la psychologie le violet, l’éducation le bleu, l’administration de centre l’ocre, l’administration régionale le turquoise foncé et l’administration nationale le bleu nuit. La couleur s’applique notamment aux titres, aux boutons, aux liens et aux dialogues. Les surfaces et les couleurs des statuts du parcours utilisent les tokens du produit.

Le contraste minimum mesuré des accents est de 4,77:1 sur le blanc, le fond de page et le fond de l’avatar. Le lint, les 76 tests frontend, le build et deux tests backend ciblés passent. Playwright a vérifié les six rôles et le dossier aux cinq étapes terminées. Une reprise ciblée a contrôlé le contraste du bandeau foncé, le passage en arabe et le retour à l’accueil après déconnexion.

## Sous-étapes en cartes — 28 novembre 2026

Les sous-étapes s’affichent en grille dans les pages du parcours. Chaque carte présente son titre, le statut documentaire et les dates disponibles. Les cartes qui ouvrent une vue autorisée sont cliquables. La grille se réorganise selon la largeur disponible en français et en arabe.

Le lint, les 76 tests frontend, le build, quatre tests backend ciblés et deux scénarios Playwright passent. La grille et les liens ont été vérifiés sur ordinateur en français et sur mobile en arabe.

## Titres du parcours horizontal — 28 novembre 2026

Les titres des étapes 1, 3 et 5 se placent au-dessus de leur repère. Ceux des étapes 2 et 4 se placent en dessous. Les infobulles s’ouvrent du côté opposé. La disposition fonctionne sur le parcours 3D et son repli SVG.

Le lint, les 76 tests frontend, le build et deux tests backend ciblés passent. Playwright a vérifié l’alternance sur ordinateur, tablette et mobile, ainsi que le repli interactif en arabe et le dossier aux cinq étapes terminées.

## Parcours de démonstration achevé — 28 novembre 2026

Le jeu statique contient un dossier fictif clôturé avec cinq validations historiques, les dates de passage, une version du plan et une décision de clôture distincte de l’orientation. L’initialisation l’ajoute une seule fois au centre de Siliana en mode démo. Les profils p1 et p3 peuvent le consulter avec une affectation de lecture. Sur l’aperçu local, il est accessible par le code `11020016` ou par la recherche professionnelle « Nour Démo ». Le dossier montre les cinq repères verts.

L’import local a ajouté un enfant et un dossier. Les empreintes des enfants, dossiers et versions de document préexistants sont identiques avant et après l’import. Une seconde exécution est sans effet.

Le lint, les 76 tests frontend, le build, 18 tests backend ciblés et deux scénarios Playwright passent. Le scénario du dossier achevé a aussi été rejoué avec le libellé « Historique » du dernier repère au clavier. L’API de l’aperçu 5178 renvoie les cinq étapes terminées.

## Présences et groupes dans le dossier — 28 novembre 2026

Le panneau de suivi regroupe les raccourcis Groupes et Registre de présence dans la carte des présences. Les séances récentes et l’état sans séance disposent d’un espacement commun. Les commandes se répartissent sur plusieurs lignes sur les écrans étroits, en français et en arabe.

Le lint, les 76 tests frontend, le build, deux tests backend ciblés et deux scénarios Playwright passent. Le rendu a été inspecté sur ordinateur en français et sur mobile en arabe.

## Affichage direct du parcours 3D — 28 novembre 2026

La carte s’ouvre directement, sans l’en-tête Étapes du parcours ni le sélecteur de modes. Les cinq repères restent interactifs et les commandes de caméra sont intégrées à la carte. Si WebGL échoue, un repli SVG s’affiche automatiquement et les étapes restent accessibles au clavier.

Le lint, les 76 tests frontend, le build et les trois tests backend ciblés passent. Quatre scénarios Playwright vérifient le rendu 3D, le repli automatique, la validation persistante, l’historique et la vue des synthèses en français et en arabe.

## Inscription au centre de travail — 28 novembre 2026

Le travailleur social, le psychologue, l’éducateur, l’administration de centre et l’administrateur régional peuvent ouvrir un dossier depuis l’étape Enregistrement. La migration `029_scoped_registrations` autorise une transaction d’inscription au centre vérifié et refuse tout compte disposant d’un rôle national actif. La procédure conserve l’identité privée et l’attribution du code. Elle affecte les professionnels selon leur rôle au dossier créé. L’administrateur régional arrive sur la vue par code. L’ouverture d’un dossier successif conserve les vérifications sociales et d’identité.

Le lint, les 76 tests frontend, le build et 12 tests backend ciblés passent. Playwright a vérifié l’inscription régionale, l’ouverture du dossier par code et l’absence de l’action pour le rôle national. Sur la base locale, l’application de la migration a conservé les empreintes des 43 enfants, 43 dossiers et 97 versions de documents. L’interface et l’API répondent sur l’aperçu 5178.

## Navigation centrée sur le parcours — 28 novembre 2026

Le dossier central s’ouvre directement depuis la recherche enfant et groupe. Le dossier contient la route 3D horizontale, la vue en perspective pour les synthèses, le repli SVG et l’historique des autres dossiers et cycles. Les repères ouvrent des pages dédiées. Les pages réunissent les synthèses sourcées, les formulaires, les objectifs, les suggestions, les échéances et le contexte de présence et de groupe. L’étape 1 ouvre le formulaire de création canonique. Le profil ouvre le Tableau de bord, le Calendrier, les Tâches et les modules autorisés.

`TunisiaMap3D`, `TunisiaScene`, les cartes de synthèse, le formulaire d’inscription, le Calendrier et le moteur central de recommandations sont réutilisés. Le panneau d’étape et la page intermédiaire disparaissent du flux principal. Les anciennes URL sont disponibles. Le thème clair utilise les tokens existants avec un contraste renforcé pour les textes secondaires. Aucun écran d’aide actif ni vidéo d’aide arabe n’a été identifié.

Les routes `/child-journey/stages/:stageId`, `/cases/:caseId/stages/:stageId` et `/administration/cases/:childCode` complètent les vues existantes. PostgreSQL conserve les validations et réouvertures motivées de l’étape courante du cycle. La migration additive `028_admin_journey_cases` a préservé 43 enfants, 43 dossiers et les 97 empreintes de versions documentaires sur la base de démonstration. Les transitions institutionnelles et les exigences de validation restent documentées dans [QUESTIONS_TO_VALIDATE.md](QUESTIONS_TO_VALIDATE.md).

Le lint, les 76 tests frontend et le build passent. Les 142 tests de la suite backend et les 20 tests ciblés de navigation, recommandations, synthèses et demandes d’accès passent sur des bases PostgreSQL isolées. La dernière vérification ciblée de la recherche et de la validation a également passé après ajout du contrôle transactionnel. En mode local, une génération de synthèse par l’API a renvoyé `generation_method=ai` avec 13 références sur un dossier de démonstration. Vite signale deux bundles au-dessus de son seuil indicatif de 500 kB.

Playwright a validé 24 scénarios dans l’exécution complète. Le scénario de sauvegarde du brouillon et de refus du formulaire clinique a réussi en reprise ciblée après un délai de chargement. Le scénario du Browser a réussi avec l’index disponible sur l’aperçu local. Les six scénarios de navigation du parcours ont passé ensemble, avec le repère vert après rechargement et le contrôle des anciennes routes. Le rendu 3D et 2D a été inspecté sur ordinateur, tablette et mobile. La page d’étape a également été inspectée sur l’aperçu local en français et en arabe.

Les documents de conception et d’audit sont récapitulés dans [JOURNEY_CENTRIC_NAVIGATION.md](JOURNEY_CENTRIC_NAVIGATION.md).

### Revue des formulaires et des retours

Un même formulaire peut maintenant conserver des brouillons distincts selon le dossier, l’étape et le cycle. Les fiches d’étape et les recommandations documentaires utilisent ce contexte. L’éditeur existant ouvre les versions historiques en lecture seule et le serveur refuse l’écriture aux étapes 4 et 5. Les formulaires restreints affichent les libellés du catalogue. Le bouton de demande dépend du droit recalculé côté serveur. Les dates documentées des entretiens apparaissent dans les sous-étapes.

Le choix de centre utilise le même libellé Retour et conserve la destination interne autorisée quand il est ouvert depuis le profil. Dans les formulaires et l’inscription, les commandes internes désignent la section ou l’étape précédente. La protection des saisies couvre aussi les notes du projet, les observations et les modifications de l’identité. Les observations restent dans l’éditeur en cas d’échec d’enregistrement.

Le lint, les 76 tests frontend et le build passent. La relance générale sur PostgreSQL a validé 147 tests. Les contrôles ciblés des derniers ajustements vérifient la séparation des brouillons, le refus de mutation aux étapes futures, les recommandations par étape, la révocation d’un accès temporaire et l’approbation des fichiers téléversés. Le serveur et le proxy de l’aperçu local répondent sur `127.0.0.1`.

Sept scénarios Playwright ont passé dans la série parcours et formulaires. Les deux autres ont passé en reprise ciblée. Ils couvrent les brouillons F17 distincts, la lecture seule d’une version, la prolongation historique et les anciennes routes. La reprise a corrigé le doublon du libellé Retour et ajusté l’attente du chargement sur la base de test locale.

## Parcours en perspective

Une route bleu nuit se rétrécit jusqu’à l’horizon et relie les cinq repères dans leur ordre de visite. Le tracé, sa largeur et les positions des étapes sont partagés entre la 3D et la 2D. Le fond neutre s’adapte aux thèmes clair et sombre.

Quatre vérifications Playwright couvrent les vues 3D et 2D, la navigation mobile et clavier, le sens de la progression et la boucle historique. Les 22 tests ciblés du parcours et de la confidentialité passent.

## Première version du parcours en lacets

La route alterne cinq virages à droite et à gauche, avec des voies horizontales superposées. Les versions 3D et 2D partagent le même tracé. Le numéro et le libellé de chaque étape apparaissent à l’intérieur de son virage, dans la palette MASAR. Une texture végétale locale adoucit le fond du parcours dans les thèmes clair et sombre.

Quatre scénarios Playwright vérifient le mode 3D, le repli 2D au clavier sur mobile, le passage français-arabe et la boucle de prolongation historique. Les 22 tests backend ciblés du parcours et de la confidentialité passent.

## Noms dans le parcours professionnel

Dans « Enfants dans votre périmètre », les éducateurs, psychologues et travailleurs sociaux voient le prénom et le nom des enfants dont ils peuvent consulter l’identité. Chaque ligne demande le nom via `GET /cases/{id}/identity?view=display`. Le code s’affiche lorsque le serveur ne fournit pas de nom. La liste et les compteurs continuent d’utiliser la projection pseudonymisée du parcours.

Validation de cet incrément avec le lint, la compilation, 76 tests frontend, 22 tests backend ciblés et cinq scénarios Playwright. Les scénarios contrôlent les trois profils professionnels, la bascule en arabe et l’affichage par code lorsque le profil ne dispose pas du droit sur l’identité.

## Première version de la route symbolique du parcours

Le parcours authentifié présente une route sinueuse sombre, une ligne centrale discontinue et cinq repères numérotés dont la couleur et le pictogramme indiquent l’état de l’étape. Le tracé est horizontal sur les surfaces larges et vertical sur les surfaces étroites. Le mode 3D et le repli SVG 2D partagent la géométrie et les points d’étape. La sélection au clavier ou à la souris ouvre le détail d’une étape ou filtre la liste des dossiers, selon la vue. Une boucle signale les prolongations historiques documentées du cycle 4 → 3.

Le lint, la compilation, 76 tests frontend et 142 tests backend passent. Sept scénarios Playwright en mode démo couvrent notamment la rotation 3D, le repli 2D, les cinq repères sur mobile, le passage français/arabe, les prolongations historiques et les accès aux sources et à l’identité.

## Parcours et administration — 28 novembre 2026

L’accueil authentifié est le parcours interactif. Les cinq étapes sont accessibles en 3D et en 2D. La recherche globale est centrée dans la barre de navigation supérieure et se déplie depuis l’icône sur mobile. Le menu du profil ouvre les espaces existants. Les professionnels habilités peuvent ouvrir l’affichage explicite du nom, inscrire un enfant, consulter les groupes et les présences et accéder au moteur central de recommandations par étape.

Les rôles administratifs régionaux et nationaux ont un registre par code, des comptes et groupes gérables, des modèles versionnés, des agrégats et des rapports PDF. Les codes RRSSNNNN sont attribués par séquences transactionnelles. Les demandes de consultation documentaire non confidentielle sont distinctes des droits d’écriture et d’export. Voir [ADMINISTRATION_MODULE.md](ADMINISTRATION_MODULE.md) et [AUTHORIZATION_POLICY.md](AUTHORIZATION_POLICY.md).

La migration isolée de 021 à 027 a préservé 40 enfants, 40 dossiers et 97 versions de documents. Quarante alias de codes ont été conservés. Le rendu des rapports français et arabes a été inspecté. Les étapes 4 et 5 restent futures pour l’exécution des décisions, avec lecture des éléments historiques autorisés.

Validation finale de l’incrément : lint, **75 tests frontend**, build, **142 tests backend** sur PostgreSQL isolé, puis **13 tests backend ciblés** après le resserrement de l’accès au détail d’identité. **18 scénarios Playwright ciblés** couvrent l’entrée, la 3D et la 2D, les parcours historiques, les profils, l’administration, les PDF dans les deux langues, la recherche et les formulaires F16–F22. L’inférence CPU réelle est à rejouer pour cet incrément. Les contrôles navigateur utilisent le mode démo.

Le placement de la recherche dans la barre supérieure est vérifié en français et en arabe à 1440 px, à 1024 et 840 px sur tablette et à 390 px sur mobile. Les scénarios de recherche professionnelle et administrative passent.

Le menu Espaces de travail regroupe activités, ateliers et présences. Le catalogue Formulaires et documents propose les filtres entretiens, évaluations et projets. Les accès historiques au parcours et les liens du Forum restent disponibles depuis leurs écrans de référence.

L’instance locale a été migrée jusqu’à `027_child_code_correction`. Les 43 enfants, les 43 dossiers existants et les empreintes JSON des 97 versions documentaires retenues ont été vérifiés après migration. La sauvegarde antérieure a été restaurée sur une seconde base isolée avec les mêmes effectifs. Les règles institutionnelles, le choix de contexte pour les comptes mixtes et le circuit des justificatifs de présence sont à valider.

## Incrément local — logo institutionnel transparent (27 novembre 2026)

Le PNG fourni est utilisé sur l’accueil, la sélection du centre, la connexion et la navigation latérale. Le composant cadre les marges transparentes et utilise un fond clair sur les surfaces sombres pour la lisibilité. Les textes alternatifs en arabe et en français accompagnent le logo.

Le lint, les 71 tests frontend, le build et les 18 tests backend de l’entrée géographique passent. Huit vérifications dans le navigateur couvrent l’accueil, la connexion et la navigation sur ordinateur et mobile. Le fichier servi et celui du build ont la même empreinte SHA256 que le PNG source.

## Incrément local — code de démonstration partagé (27 novembre 2026)

Les profils fictifs éligibles utilisent le code `1234` en mode `IDENTITY_MODE=demo`. Le serveur vérifie le compte actif, le centre, le gouvernorat et les affectations avant de créer la session du profil sélectionné. Le changement de profil passe par la déconnexion.

Le lint, les 71 tests frontend, le build, le scénario Playwright de connexion depuis l’accueil et les 126 tests backend sur PostgreSQL isolé passent. Sur l’instance locale, les six profils fictifs ont ouvert une session avec `1234`, et un code incorrect a été refusé.

## Incrément local — confidentialité des comptes (27 novembre 2026)

Équipe professionnelle affiche le compte connecté et un annuaire du centre en lecture seule (noms et rôles). Aucun accès aux coordonnées, disponibilités ou données de compte des collègues par la projection générale. Le sélecteur de la barre supérieure et le bouton de reprise de l’identité d’un collègue sont supprimés. Cet incrément avait introduit un code individuel de démonstration. Le serveur refuse toute nouvelle connexion tant qu’une session est active. La déconnexion révoque cette session. Les anciennes sessions sans code sont écartées. Les limites de la démonstration sont décrites dans `AUTHENTICATION_FLOW.md`. e-Houwiya reste déconnecté.

Validation finale : lint, build, **71 tests frontend** et **126 tests backend** sur PostgreSQL isolé. En Playwright, quatre scénarios sont passés lors du premier passage. Les deux reprises de session sont à rejouer après la correction de la déconnexion : cette correction est couverte par un test d’intégration frontend, mais le moteur Docker/WSL ne répond plus pour relancer les scénarios de bout en bout. Aucun service utilisateur n’a été redémarré.

## Incrément local — retrait de Paramètres (26 novembre 2026)

La page Paramètres et ses entrées de navigation sont retirées. Un ancien lien `/settings` ne mène plus à cette page. Le choix de langue et le thème restent dans la barre supérieure ; le pied de page rappelle que les données sont synthétiques. Le diagnostic des services locaux reste disponible via `scripts/status-local.py`. Aucun réglage serveur, droit d’accès ou export API n’est modifié.

Validation : lint, build, 70 tests frontend, 27 tests backend ciblés et un scénario Playwright sur le retrait de la page et le maintien des commandes de langue et de thème.

## Incrément local — documents CDIS (26 novembre 2026)

Intégration sélective du brouillon PR #1, sans fusion ni déploiement. Les 23 pièces locales sont inventoriées dans `CDIS_NEW_DOCUMENTS_AUDIT.md`. Le catalogue bilingue et le registre PostgreSQL ajoutent F16–F22 sans remplacer F01–F15 ni leurs données. `backend.bootstrap` applique la migration 021 et ajoute les définitions manquantes sur une base de démonstration déjà peuplée.

Le moteur existant fournit la saisie, les tableaux répétables, les brouillons et l’historique. L’ouverture de l’éditeur et de ses versions est recontrôlée côté serveur. F18–F22 requièrent un psychologue avec affectation et scopes actifs et ne sont pas indexés ni transmis aux synthèses de parcours. Le projet de vie ne déclenche aucune action officielle ; les recommandations continuent à utiliser les objectifs confirmés. Les adaptations et validations terrain restantes sont listées dans `QUESTIONS_TO_VALIDATE.md`.

Validation : `npm run lint`, **70 tests frontend**, `npm run build`, **124 tests backend** sur PostgreSQL isolé et **5 tests Playwright ciblés** (deux CDIS, deux parcours historiques, un dossier et confidentialité). Le seed régénéré a été comparé structurellement à la version initiale : seules les sept définitions ont été ajoutées. Compose permet de choisir un autre port PostgreSQL local quand 55432 est indisponible sous Windows. Le build émet un avertissement non bloquant sur la taille de certains fichiers JavaScript.

## Incrément — dépôt GitHub privé (17 novembre 2026)

Le projet est initialisé sur la branche `main` et relié au dépôt privé `TLIBA-Ahmed/masar-social-care`, à la demande de l'utilisateur. Les sources frontend/backend, migrations, configurations d'exemple, tests, documentation et les 46 références originales sont versionnés. Les exclusions existantes conservent `.env`, les bases et documents privés locaux, caches, dépendances, sorties de build et artefacts de modèles hors du dépôt ; seul le registre des modèles est inclus. Le contrôle des fichiers préparés ne détecte ni valeur secrète de l'environnement local ni jeton ou clé correspondant aux motifs recherchés. Les références sont conservées octet pour octet, avec contrôle SHA256 local. Aucun déploiement externe.

Validation : `npm run lint`, **65 tests frontend**, **117 tests backend sur une base isolée** et `npm run build` réussis. Les **353 fichiers** du push initial ont été comparés au dépôt distant, avec les mêmes chemins et empreintes Git ; le dépôt est privé, sa branche par défaut est `main` et `.env` en est absent. Le contrôle SHA256 confirme que les **46 références** locales sont inchangées et identiques aux objets versionnés. L'avertissement existant de taille du chunk Three.js reste non bloquant.

## Incrément — accès à la génération de recommandations (17 novembre 2026)

La capture utilisateur montrait le contexte **Projet éducatif individualisé** de **CDIS-024**, avec les trois objectifs confirmés déjà cochés. Le bouton de génération était placé après tous les paramètres, sous la zone visible. La commande unique « Générer les recommandations / توليد التوصيات » est déplacée avant le formulaire, avec une instruction bilingue. L'état initial indique où apparaîtront les propositions ; pendant le calcul, un état accessible `status` annonce la préparation et le bouton est désactivé. Le changement de contexte, de langue ou de paramètres continue d'invalider les anciennes propositions. Aucune génération automatique, confirmation d'objectif, décision ni planification n'est ajoutée.

Validation : lint, **65 tests frontend** et build réussis, dont le test existant de génération obsolète complété par la vérification de l'état de préparation ; **deux tests backend ciblés** de recommandations, feedback sans planification et abstention sur objectifs/contraintes réussis sur une base isolée. Le navigateur sur `localhost:5173` confirme **quatre propositions en mode IA locale** pour **CDIS-024 / Projet éducatif individualisé**, avec état de préparation et bouton désactivé pendant le calcul, sans erreur JavaScript ni modification du plan. Quatre contrôles FR/AR à 1536 et 390 px vérifient une commande unique avant les paramètres, visible sans défilement sur ordinateur, trois objectifs conservés et aucun débordement horizontal. Captures inspectées dans `.tmp/recommendation-action-*.png` et résultats dans `.tmp/recommendation-action-validation.json`. Aucun déploiement externe.

## Intervention — rétablissement du service de recommandations (17 novembre 2026)

Le problème de recommandations vides a été reproduit sur le dossier synthétique **CDIS-024**, contexte **Ressources éducatives**, avec trois objectifs confirmés : l'API et le frontend étaient actifs, mais le service CPU privé sur `127.0.0.1:8001` était arrêté. L'API en `AI_MODE=local` répondait `model_unavailable` / `LOCAL_MODELS_UNAVAILABLE_NO_CLOUD_FALLBACK`. Le service IA a été redémarré localement ; les artefacts épinglés de Laya, Qwen, E5 et llama.cpp ont été vérifiés sans téléchargement ni modification du mode.

La même requête retourne ensuite **deux propositions**, avec `status=completed` et `mode=local`, après inférences CPU Laya et Qwen effectivement terminées. Les traces ne contiennent que les métadonnées d'inférence. Aucun feedback professionnel ni aucune planification n'a été effectué. Les conditions d'éligibilité, les objectifs confirmés, les droits et l'absence de fallback cloud sont conservés. Un dossier sans objectifs confirmés ou des contraintes sans ressource admissible reste un motif normal d'abstention.

Validation : lint, **65 tests frontend** et build réussis ; **sept tests backend ciblés** sur les modèles indisponibles, la limitation aux services locaux, les candidats falsifiés, la révocation et les avis sans planification réussis sur une base isolée. Le navigateur confirme **deux propositions affichées**, `mode=local`, sans erreur JavaScript ni changement de version du plan ; capture inspectée dans `.tmp/recommendations-restored-fr.png`, résultat dans `.tmp/recommendations-runtime-validation.json`. Diagnostic avant/après dans `.tmp/recommendations-before-restart.json` et `.tmp/recommendations-diagnostic-p3.json`. La procédure de démarrage complet et de diagnostic est précisée dans `DEPLOYMENT.md`. Aucun déploiement externe ni changement du moteur métier.

## Incrément — simplification du formulaire de connexion (17 novembre 2026)

Le champ « Rechercher votre nom ou votre fonction / ابحث عن اسمك أو وظيفتك » et son libellé sont supprimés du login à la demande de l'utilisateur, avec leur état de filtrage et leurs styles devenus inutiles. La liste propose directement les profils synthétiques autorisés renvoyés par le backend pour le centre et le gouvernorat choisis. Son état vide est traduit en arabe et en français. Le logo institutionnel, les deux panneaux, les cinq étapes et les contrôles serveur de connexion sont conservés.

Validation : lint, build et **65 tests frontend** réussis ; **16 tests backend ciblés sur l'entrée géographique, les profils et les autorisations** réussis sur une base isolée ; parcours Playwright existant accueil → login → espace professionnel réussi après adaptation à la sélection directe. **Huit vérifications visuelles FR/AR à 1440 et 390 px** et **deux connexions réelles de démonstration** à Gabès/Siliana passent, sans champ de recherche, débordement horizontal ni erreur JavaScript. Captures inspectées dans `.tmp/login-no-search-*.png` et résultats dans `.tmp/login-no-search-validation.json`. Aucun déploiement externe.

## Incrément — logo du ministère des Affaires sociales (17 novembre 2026)

Le logo fourni par l'utilisateur (`images.jpeg`) est intégré comme ressource locale dans `public/branding/ministere-affaires-sociales.jpeg`. Le composant partagé `InstitutionalLogo` l'affiche sur l'accueil géographique, la sélection du centre, la page de connexion et la navigation latérale, avec un texte alternatif en arabe et en français. Le fichier original et celui livré dans le build ont la même empreinte SHA256 ; le cadrage CSS réduit seulement les marges blanches, sans déformer ni inverser le logo en RTL.

L'accueil adapte son en-tête sur mobile ; la connexion conserve ses deux panneaux sur ordinateur et les cinq étapes. Le logo reste visible dans le menu mobile et se masque avec les détails de la navigation réduite. Le lint, les **65 tests frontend**, les **117 tests backend** sur une base isolée et le build passent. **20 contrôles navigateur** couvrent l'accueil et la connexion à 1440, 820, 768 et 390 px, ainsi que la navigation et le menu mobile dans les deux langues, sans débordement horizontal ni erreur JavaScript. Captures inspectées dans `.tmp/ministry-logo-*.png` et résultats dans `.tmp/ministry-logo-validation.json`. Aucun modèle IA n'est relancé et aucun déploiement externe n'est effectué.

## Incrément — accueil géographique et identification (17 novembre 2026)

Les migrations **018–020** sont appliquées. L'accueil `/` propose une vraie carte SVG locale des **24 gouvernorats**, une recherche et une liste synchronisées, le choix du centre, des états de chargement/erreur/vide et un parcours clavier/mobile. Le login `/login` conserve les deux panneaux, les slogans, les cinq étapes et l'identité visuelle ; il affiche le lieu choisi et une liste recherchable de professionnels synthétiques filtrée par le backend. Aucun GPS ni service cartographique externe à l'exécution.

Le bootstrap ne publie plus d'annuaire global. Le backend vérifie identité synthétique active, centre/gouvernorat, appartenance, rôle, affectation datée et scope ; la sélection ne crée aucun droit. Un professionnel multi-centres choisit après identification parmi les seuls centres vérifiés. Les retours de connexion sont internes et expirants, et les dossiers sont revérifiés avant ouverture. Les libellés publics canoniques et identifiants techniques vérifiés sont distingués des récits à pseudonymiser. La déconnexion efface la projection de l'annuaire du navigateur. L'adaptateur officiel e-Houwiya reste déconnecté.

Conservation vérifiée : **40 enfants, 40 dossiers, 15 formulaires, 97 versions documentaires, 6 professionnels et 3 centres**, tous les centres ayant un gouvernorat. Les centres demeurent explicitement fictifs ; aucun registre CDIS officiel n'est inventé. Le GeoJSON conserve ses coordonnées et sa provenance/licence. Le catalogue central est inclus dans les images Docker API et frontend.

Validation finale : **117 tests backend**, **65 tests frontend**, lint et build réussis. **18 scénarios navigateur distincts** validés avec reprises ciblées après correction : les cinq nouveaux parcours géographiques, les régressions 3D/2D, Assigned Children, Forum/pièces jointes, recherche, identité, recommandations et Qwen3 local. Les trois scénarios de changement de profil ont été revérifiés après adaptation de la garde ; l'identification en cours masque le contenu privé et conserve la route et son onglet. Les images Docker API/frontend sont construites, et leur catalogue/GeoJSON a été lu sans réseau. Le chunk Three.js reste un avertissement non bloquant ; aucune dépendance nouvelle ni connexion e-Houwiya officielle n'est ajoutée. Résultats : [governorate-entry-validation.json](../benchmarks/governorate-entry-validation.json). Détails du parcours et des limites : [AUTHENTICATION_FLOW.md](AUTHENTICATION_FLOW.md).

## Incrément — pièces jointes du Forum (17 novembre 2026)

La migration additive **017** est appliquée : `forum_attachments`, relations aux publications/commentaires/messages, empreintes SHA256, index et FORCE RLS. Le bouton bilingue « Joindre un document » permet de sélectionner, retirer avant envoi et publier jusqu'à **3 documents / 8 Mio cumulés** : PDF avec texte, Word DOCX et TXT UTF-8. Un envoi peut contenir uniquement des documents. Les pièces restent disponibles après rechargement et se téléchargent après vérification serveur des autorisations actuelles.

Les fichiers restent dans le stockage privé, avec noms techniques aléatoires ; seules les métadonnées minimales autorisées atteignent le frontend. Les formats sont réellement analysés, les contenus actifs usuels refusés, et les identifiants connus recherchés dans le texte, le nom et les métadonnées inspectées. Les pièces du Forum sont réservées aux ressources générales et ne sont pas indexées ou envoyées à l'IA. Le téléchargement recontrôle aussi le contenu contre les identités connues actuelles. La sauvegarde chiffrée inclut désormais ces fichiers et leurs empreintes.

Validation : suite complète **96 tests backend réussis**, puis **15 tests ciblés** couvrant aussi les derniers contrôles de métadonnées et de révocation ; **59 tests frontend**, lint, build et **un parcours Playwright** publications/commentaires/messages/téléchargement/RTL réussis. Les essais backend utilisent une base et un stockage temporaires. Le contenu de l'archive de sauvegarde est testé ; aucun nouvel exercice complet de restauration n'a été exécuté pour cet incrément. Aucun antivirus ou OCR n'est revendiqué ; le filtrage des identifiants connus ne garantit pas l'anonymisation universelle d'un document. Voir [FORUM_ATTACHMENTS.md](FORUM_ATTACHMENTS.md).

## État livré — 17 novembre 2026

Le blueprint CPU bilingue a été lu intégralement avant la migration. Le projet existant est enrichi ; les cinq étapes, quinze formulaires, composants et références sont conservés. Les résultats ci-dessous concernent uniquement un PoC local avec données et identités synthétiques.

| Élément                                                              | Statut                | Preuve / limite                                                                                                                                                                                                          |
| -------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Audit, sauvegarde et conservation des références                     | TESTED                | Archive avant migration ; SHA256 identiques pour les 46 références, `benchmarks/reference-preservation.json`                                                                                                             |
| PostgreSQL 18 / pgvector et migrations                               | TESTED                | Alembic 001–016 ; codes permanents, identités protégées et historiques de synthèse ; 40 dossiers et F01–F15 conservés                                                                                                  |
| Sessions et registre employés                                        | TESTED                | Cookies opaques HttpOnly, CSRF signé ; aucune autorité reçue du navigateur                                                                                                                                               |
| Identités et matrice métier de démonstration                         | SIMULATED             | Six profils fictifs ; rôles/scopes en base configurables, sans valeur de politique ministérielle                                                                                                                         |
| Autorisation centrale et RLS                                         | TESTED                | Refus par défaut, centres, affectations actives/expirées/révoquées, scopes et confidentialité ; rôle applicatif sans superuser/BYPASSRLS, isolation transactionnelle                                                     |
| Assigned Children et gestion des appartenances                       | TESTED                | Cartes, compteurs, tableau/roster autorisés ; affectation et retrait explicites motivés, révocation immédiate côté API                                                                                                   |
| Dossier central, observations, formulaires et roadmap                | TESTED                | Projections pseudonymisées, identité distincte autorisée, documents validés immuables ; ancien cache applicatif IndexedDB invalidé, originaux PostgreSQL conservés                                                                 |
| Suivi du parcours de l'enfant / متابعة مسار الطفل                    | TESTED                | Vues collective et individuelle, Tunisie réellement extrudée en WebGL, caméra interactive, alternative SVG 2D, données centrales filtrées, étapes, documents, indicateurs, comparaisons qualitatives, cycles et timeline |
| Documents privés, approbation et indexation                          | TESTED                | Originaux/SHA256, extraction PDF/texte, sources versionnées, outbox idempotente avec reprise ; RLS appliquée avant retrieval                                                                                             |
| Recherche Topbar et Browser                                          | TESTED                | Moteur partagé, debounce 300 ms, normalisation FR/AR, groupes/surlignage, exclusion des ressources interdites et de leurs compteurs                                                                                      |
| Calculs relationnels et RAG local en lecture seule                   | TESTED                | Opérations SQL prédéfinies ; full-text + pgvector exact, citations contrôlées et recontrôle après inférence                                                                                                              |
| Moteur central de recommandations                                    | TESTED                | Templates serveur, objectifs confirmés, éligibilité déterministe, candidats bornés, Laya puis Qwen ; résultats obsolètes effacés                                                                                         |
| Feedback et planification indépendante                               | TESTED                | Quatre avis possibles sans modifier le plan ; commande humaine distincte autorisée, motivée, idempotente et historisée                                                                                                   |
| Laya multilingue, E5 et Qwen CPU                                     | TESTED                | Six mesures Windows et six essais Linux bilingues ; poids/révisions/empreintes épinglés, aucun fallback cloud                                                                                                            |
| Explications extractives du SLM                                      | TESTED                | `grounded-extractive-v2` : grammaire et validations exactes extrait/source ; un fait inventé avec citation connue est rejeté                                                                                             |
| Synthèse générative libre                                            | PARTIALLY_IMPLEMENTED | Runtime fonctionnel, mais reformulation restreinte après un ajout non sourcé observé ; aucune qualité métier certifiée                                                                                                   |
| Interface RTL/LTR et intégration                                     | TESTED                | 54 tests frontend et sept parcours Playwright ciblés ; 3D, 2D automatique, clavier, mobile, FR/AR, navigation, cycles, orientation historique et régressions Assigned Children/Forum/recherche                           |
| Sécurité et services backend                                         | TESTED                | 70 tests Pytest en base/répertoire privés isolés ; autorisations, IDOR, révocation, filtrage des sources confidentielles avant timeline/compteurs, documents, IA et Forum                                                |
| Contrôles de livraison frontend                                      | TESTED                | `npm run lint`, `npm test`, `npm run build` exécutés avec succès                                                                                                                                                         |
| Compose complet Linux                                                | TESTED                | Quatre images construites, cinq services démarrés ; proxy/session/workspace/registre testés, gateway non exposée ; `benchmarks/docker-stack-smoke.json`                                                                  |
| Sauvegarde chiffrée et restauration                                  | TESTED                | AES-256-GCM, restauration PostgreSQL isolée, cinq tables et 97 originaux vérifiés ; `benchmarks/restore-drill.json`                                                                                                      |
| Forum / المنتدى, réseau professionnel et messagerie                  | TESTED                | Réactivé à la demande explicite ; publications, commentaires, réactions, favoris personnels et conversations synthétiques en PostgreSQL, commandes API autorisées et RLS forcée                                          |
| Workflow avancé de fin de parcours et national                       | DEFERRED              | Cinq étapes visibles ; pas de transfert, décision ou clôture institutionnelle présentés comme opérationnels                                                                                                              |
| Publication du catalogue et création générale de groupes             | DEFERRED              | Catalogue synthétique réutilisé ; circuit d'approbation et habilitations à confirmer                                                                                                                                     |
| e-Houwiya officiel                                                   | DEFERRED              | Interface d'adaptation présente, aucun identifiant national collecté, aucune connexion gouvernementale                                                                                                                   |
| Reranker facultatif                                                  | DEFERRED              | Fournisseur prévu, désactivé selon le budget mémoire constaté                                                                                                                                                            |
| Qualité métier, politique officielle et environnement institutionnel | PLANNED               | Revue professionnelle, partage, conservation, matériel cible, TLS/mTLS et audit externe à valider dans QUESTIONS_TO_VALIDATE.md                                                                                          |

Sur cette machine, le mode Windows local reste lancé sur `http://127.0.0.1:5173/`, avec PostgreSQL dans Docker et `AI_MODE=local`. L'API actualisée utilise 8003, via `MASAR_API_PORT` partagé par le proxy Vite et le lanceur natif ; les anciennes instances n'ont pas été interrompues. La gateway CPU et le worker existants sont réutilisés, sans autre stack d'inférence. Le profil Docker complet utilise 5180 ; ses services applicatifs sont arrêtés après vérification. Aucun déploiement externe.

Les mesures détaillées sont dans `benchmarks/cpu-results.json` et `benchmarks/pipeline-results.json`. Elles sont reproductibles sur des exemples synthétiques et ne constituent ni des garanties de latence ni une homologation pour des dossiers réels. Les rapports initiaux ayant révélé la limite de reformulation sont conservés.

## Incrément — roadmap interactive Tunisie, 17 novembre 2026

Le module **Suivi du parcours de l'enfant / متابعة مسار الطفل** est implémenté dans l'application existante, avec entrée principale de sidebar et liens depuis Assigned Children, groupes affectés, dossier central, dashboard et résultats autorisés du Browser. Le kanban historique, le Forum, les trois espaces métier, les cinq étapes, les quinze formulaires et les références sont conservés.

La géométrie tunisienne locale Natural Earth comporte trois polygones et 186 sommets, avec provenance et licence du domaine public. Three.js 0.187.0 produit une vraie extrusion symbolique, éclairage, ombres, chemin, balises, rotation, zoom et transitions de caméra. L'alternative SVG interactive est sélectionnable et automatique en cas d'échec/perte de contexte WebGL. Le repère ne s'inverse pas en RTL ; dossier, étape et filtres persistent pendant la bascule linguistique. La préférence de réduction des animations est respectée et le rendu WebGL est déclenché à la demande.

Les quatre endpoints GET de `backend/journey` réutilisent les tables et politiques centrales, sans nouvelle base métier ni moteur IA. Les résumés transmis au rendu cartographique ne contiennent aucune position ou adresse d'enfant. Les versions confidentielles et événements dont la source est interdite sont exclus avant listes, compteurs et comparaisons. Chaque ouverture d'étape et de document recontrôle l'accès actif sous le rôle PostgreSQL restreint. Les audits ne contiennent pas de narration. La synchronisation relit les projections après mutation et toutes les cinq secondes lorsque l'onglet est visible.

Les indicateurs proviennent des enregistrements autorisés. Activités programmées et réalisées sont distinctes ; confirmer un objectif ne le déclare pas atteint. Les états d'objectifs et dates non renseignés restent explicitement inconnus. Le pourcentage est une complétude des sous-étapes visibles, aucun score de l'enfant. Les comparaisons qualitatives conservent les textes et versions ; aucune phase non structurée ni échelle commune n'est inventée.

Le scénario principal reste **CDIS-024**. Le bootstrap prépare un deuxième cycle historique synthétique pour **CDIS-014**, avec décision fictive motivée 4 → 3 et deux versions de plan conservées, sans écraser un plan déjà modifié. Les orientations synthétiques d'origine sont reprises comme événements historiques autorisés, en préservant identifiants, dates, auteurs, notes et résultats. **CDIS-006** reste actif après orientation. Les étapes avancées 4 et 5 restent futures pour le workflow, avec leurs éléments historiques accessibles en lecture seule. Les six exemples et profils sont dans `CHILD_JOURNEY.md`.

Validation : `npm run lint`, `npm test` (**54 tests**), `npm run build`, `scripts/test-backend.ps1` (**70 tests**) et **sept parcours Playwright ciblés** passent. La caméra a été vérifiée par changement de projection des checkpoints ; le fallback WebGL, le clavier, le mobile 390 px sans débordement, la conservation de sélection en RTL, les régressions et tous les points d'entrée sont testés. Captures inspectées : `.tmp/tunisia-3d-detail.png`, `.tmp/journey-3d-fr.png`, `.tmp/journey-3d-ar.png`, `.tmp/journey-2d-fr.png`, `.tmp/journey-mobile-2d.png`, `.tmp/journey-extension.png`.

Limite de build : Vite émet un avertissement non bloquant sur le chunk 3D d'environ 588 Ko minifiés / 149 Ko gzip, chargé uniquement à la demande. Le build se termine avec succès ; les performances ne constituent pas une garantie sur tout matériel institutionnel. Les modèles CPU et la stack Docker n'ont pas été relancés pour cet incrément de visualisation. La gouvernance métier reste à valider dans `QUESTIONS_TO_VALIDATE.md`.

## Incrément — retour du Forum, 17 novembre 2026

À la demande explicite de l'utilisateur, le réseau professionnel est réaffiché dans la section principale de navigation sous **Forum / المنتدى**. La route historique `/network` est préservée ; les trois espaces métier, les cinq étapes, les quinze formulaires et les références restent en place. Les flags frontend et backend sont activés pour cette démonstration locale.

L'ancienne interface était conservée, mais ses mutations n'étaient plus raccordées au backend et le workspace renvoyait des publications/conversations vides. La migration 009 ajoute les tables du Forum, les finalités contrôlées et la RLS forcée. Le bootstrap insère les exemples synthétiques conservés sans écraser les échanges existants. Les commandes API imposent auteur, centre, identifiant et date ; le store est rechargé uniquement depuis la projection serveur. Les commentaires et messages sont ajoutés sous verrou pour préserver les contributions concurrentes ; les favoris sont personnels. Les textes narratifs sont préservés tels que saisis.

L'accès exige une capacité configurée en base, un centre actif et une affectation active avec `general.read` ; les conversations exigent en plus l'appartenance. Les tests vérifient le refus inter-centres, les conversations interdites, les scopes/affectations/rôles révoqués, les finalités invalides, le CSRF et les colonnes d'identité non modifiables par le rôle applicatif. Les audits ne contiennent que l'action et les identifiants, aucun contenu d'échange. La gouvernance du Forum général reste à confirmer dans `QUESTIONS_TO_VALIDATE.md` ; aucune donnée réelle, IA ou messagerie externe n'est introduite.

Validation : `npm run lint`, `npm test` (**49 tests**), `npm run build`, `scripts/test-backend.ps1` (**56 tests**) et trois parcours Playwright ciblés (**Assigned Children**, **Forum**, **recherche RTL/LTR**) passent. La publication, le commentaire, la réaction, le favori et le message ont été vérifiés dans le navigateur, y compris après rechargement ; captures françaises et arabes dans `.tmp/forum-fr.png` et `.tmp/forum-ar.png`.

## Historique — incrément 1

| Élément                     | Statut      | Preuve / limite                                                                            |
| --------------------------- | ----------- | ------------------------------------------------------------------------------------------ |
| Lecture du blueprint        | TESTED      | 15 pages extraites et rendues ; PDF retrouvé dans Téléchargements                          |
| Audit de l'existant         | IMPLEMENTED | MIGRATION_PLAN.md ; interface, routes, modèles, stores, services et documentation examinés |
| Sauvegarde avant migration  | IMPLEMENTED | Archive locale des sources et manifeste SHA256 des références                              |
| Application historique      | SIMULATED   | Authentification et persistance navigateur, données synthétiques uniquement                |
| Réseau professionnel        | DEFERRED    | Code conservé ; désactivation par feature flag prévue dans le nouveau PoC                  |
| PostgreSQL et migrations    | PLANNED     | Docker Engine disponible ; pas encore de schéma migré                                      |
| Autorisation serveur et RLS | PLANNED     | Priorité avant IA                                                                          |
| Assigned Children           | PLANNED     | Les anciens groupes sont de simples libellés de séance                                     |
| Gateway et modèles CPU      | PLANNED     | Aucun poids téléchargé avant validation des affectations et de RLS                         |

Aucune fonctionnalité future n'est déclarée opérationnelle à ce stade. Le stockage, les sessions et les règles frontend historiques ne protègent pas des dossiers réels.

## Historique — incrément 2, socle sécurisé et services métier

| Élément                                    | Statut                | Preuve / limite                                                                                  |
| ------------------------------------------ | --------------------- | ------------------------------------------------------------------------------------------------ |
| PostgreSQL 18 + pgvector                   | TESTED                | Migrations Alembic 001–003, dataset synthétique historique préservé                              |
| Sessions locales et registre employés      | TESTED                | Cookies HttpOnly, CSRF signé ; e-Houwiya reste un adaptateur déconnecté                          |
| RBAC + ABAC + affectations + scopes        | TESTED                | 31 tests backend : refus par défaut, centres, groupes, révocation, confidentialité, pooling      |
| RLS et compte applicatif restreint         | TESTED                | Ni superutilisateur, ni BYPASSRLS ; FORCE RLS et SET LOCAL transactionnel                        |
| Dossiers, formulaires et roadmaps          | IMPLEMENTED           | Projections minimales, versions immuables, commandes explicites ; vérification UI en cours       |
| Indexation / outbox                        | TESTED                | Consommation idempotente, originaux privés et empreintes, RLS au retrieval                       |
| Browser et moteur central                  | TESTED                | Recherche commune, calculs prédéfinis, citations contrôlées, feedback séparé de la planification |
| Assigned Children                          | IMPLEMENTED           | Cartes, tableau, recherche, roster et rechargement des affectations ; vérification UI en cours   |
| Modèles CPU bilingues                      | TESTED                | Six inférences mesurées dans benchmarks/cpu-results.json ; qualité métier non certifiée          |
| Interface complète / parcours E2E          | PARTIALLY_IMPLEMENTED | Raccordement API et régressions encore en cours à cet incrément                                  |
| Réseau professionnel et fonctions avancées | DEFERRED              | Code conservé, feature flags désactivés                                                          |

Les mesures CPU sont des essais synthétiques sur cette machine, pas une garantie de performance ni une validation clinique ou institutionnelle. Aucune donnée réelle n'est autorisée.
# Incrément livré — confidentialité globale et synthèses du parcours (17 novembre 2026)

Les migrations **010–016** sont appliquées. Codes permanents, identités protégées, DTO séparés, recherche/IA/index/exports pseudonymisés, synthèses versionnées avec sources et revue explicite, cartes HTML reliées à la vraie carte 3D, plein écran et alternative 2D sont implémentés. Les 40 dossiers, quinze formulaires et originaux privés sont conservés, avec vérification des SHA256.

Validation : **86 tests backend**, **56 tests frontend**, lint et build réussis ; **8 tests de confidentialité rejoués sur la migration 016**, **9 parcours Playwright historiques et 3 nouveaux parcours validés**. Qwen3 CPU a réellement produit les deux champs linguistiques d'un brouillon CDIS-024 à partir de 13 preuves ; les brouillons restent en attente de revue professionnelle. Les récits/citations restent dans leur langue de saisie et aucun OCR, workflow avancé ou relais cloud n'est ajouté. L'avertissement de taille du chunk Three.js reste non bloquant. Les limites de filtrage, de traduction et de politique institutionnelle sont documentées dans [PRIVACY_JOURNEY_IMPLEMENTATION.md](PRIVACY_JOURNEY_IMPLEMENTATION.md) et le [rapport de livraison](PRIVACY_JOURNEY_DELIVERY.md).

