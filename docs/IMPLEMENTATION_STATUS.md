# État de la migration Full Stack

## Archivage des références et traces de vérification — 9 décembre 2026

À la demande de pousser tous les fichiers restants, les 22 guides et formulaires de `document de referrence/document et formulaire/` et les traces locales de vérification `.playwright-mcp/` sont ajoutés au dépôt. Les documents de référence sont conservés sans modification ; les pages scannées inspectées sont des modèles vierges. Les traces concernent l’application locale et les données de démonstration. Cet ajout ne modifie aucun code applicatif ; les résultats de tests du dernier incrément restent ceux indiqués ci-dessous.

## Recherche nominative dans les deux barres — 9 décembre 2026

Les professionnels peuvent saisir directement un prénom, un nom ou un code enfant dans la barre supérieure et dans celle de l’accueil. Le bouton de bascule « Enfants » n’est plus nécessaire : les enfants autorisés apparaissent dans une section dédiée à côté des suggestions de pages et de documents. La recherche utilise le POST `/journeys/assigned/search`, après 300 ms, avec les contrôles serveur existants des affectations, des groupes et du scope d’identité. Les rôles administratifs n’effectuent pas de recherche nominative.

Les noms affichés sont obtenus uniquement par le GET dédié `cases/{id}/identity?view=display` ; les suggestions conservent le code enfant. Aucun nom saisi n’est placé dans une URL ou un stockage du navigateur. Les résultats nominatifs restent éphémères, sont masqués immédiatement au changement de saisie ou de périmètre et leurs requêtes sont annulées à la fermeture. L’affichage est limité à cinq suggestions d’enfants.

Vérifications : lint, 103 tests frontend et build réussis. Le test backend `test_private_name_search_rechecks_identity_scope_and_groups` passe. Vérification navigateur sur les deux barres avec le prénom synthétique « Nour », puis ouverture directe du dossier sans nom dans l’URL. Les deux échecs du précédent passage complet backend, documentés ci-dessous, restent hors de cet incrément.

## Suggestions dans les deux barres de recherche — 9 décembre 2026

La barre supérieure et la recherche de l’accueil partagent désormais les mêmes destinations bilingues : pages et onglets de dossiers du périmètre courant. Les pages sont proposées dès la frappe, puis les documents et ressources proviennent de l’API autorisée après 300 ms. Entrée conserve la page actuelle et place le focus dans les suggestions ; choisir un lien ouvre directement sa destination. Le renvoi systématique vers Intelligent Browser est supprimé de la barre supérieure. La recherche d’accueil dispose d’un bouton d’effacement et limite ses suggestions pour garder une liste utilisable.

Vérifications : lint, 97 tests frontend et build réussis ; les six tests backend `test_search_bilingual_authorized` passent. Vérification navigateur sur les deux barres : suggestions Calendrier et F13, Entrée sans navigation, arabe sur mobile 390 px sans débordement horizontal. Le précédent passage complet backend s’est terminé avec 178 réussites, 5 tests ignorés et deux échecs préexistants dans `test_multiple_centres_are_selected_only_from_verified_assignments_after_identity` et `test_projection_and_permanent_codes` ; ces deux échecs restent à résoudre. Aucun déploiement externe.

## Logo du ministère sur la connexion — 8 décembre 2026

À la demande de l’utilisateur, la refonte visuelle précédente de la page de connexion est annulée. La carte centrale, ses deux champs, les couleurs et la logique de session retrouvent leur présentation initiale. Le seul ajout visible est le logo local du ministère des Affaires sociales au centre de l’en-tête. Son texte alternatif suit la langue. Sur petit écran, il occupe une ligne dédiée pour rester lisible sans débordement horizontal.

La version reconstruite est servie par Docker local sur `127.0.0.1:5180`. Le rendu arabe a été vérifié à 1536 px et 390 px ; le libellé français et le texte alternatif du logo ont aussi été vérifiés. La largeur de défilement mobile reste de 390 px pour une fenêtre de 390 px. Aucun déploiement externe.

Vérifications : `npm run lint`, `npm test` (94 tests), `npm run build` et un test backend ciblé sur la connexion locale réussis.

## Recommandations contextuelles et recherche d’accueil — 8 décembre 2026

L’assistant de recommandation apparaît dans la colonne latérale des onglets autorisés du dossier et dans les sections pertinentes des étapes 1 à 3. Les étapes 4 et 5 restent consultables sans nouvelle génération. Le serveur vérifie que l’étape demandée est l’étape active du dossier et que le modèle correspond à cette étape. Le projet individualisé de l’étape 3 produit un document unique à partir des objectifs confirmés et d’une ressource de catalogue éligible ; il n’entre plus dans la génération des fiches d’activité. Les recommandations administratives des étapes 1 et 2 restent utilisables sans objectifs éducatifs confirmés. Une abstention affiche son motif dans la colonne latérale sans ouvrir une fausse fenêtre de document.

Le document déterministe de démonstration comporte une demande, les éléments vérifiés, des actions proposées, les conditions et adaptations, le suivi, les points à vérifier et les sources. Les actions liées aux objectifs de projet sont proposées comme travail professionnel à revoir, sans déduire de faits sur l’enfant. Le mode de rédaction est indiqué. Le retour humain porte sur le document entier ; le serveur revérifie la phase, la ressource et sa version avant d’enregistrer cet avis. Les fiches d’activité détaillées continuent de passer par le pilote CPU local de l’étape 3.

La recherche de l’accueil présente pendant la saisie les pages de travail pertinentes selon les capacités de la session, tous les onglets des dossiers autorisés et les documents issus de la recherche serveur. Elle affiche tous les résultats renvoyés par l’API dans la liste défilante. Entrée dans le champ conserve l’accueil et ses suggestions ; seul le choix explicite d’un résultat ouvre sa destination. Le champ de recherche de la barre supérieure suit aussi cette règle sur l’accueil. La recherche nominative reste dans le corps de la requête, hors de l’URL et du stockage du navigateur.

Vérifications : `npm run lint`, `npm test` (94 tests dans 13 fichiers) et `npm run build` réussis. Les 10 tests backend des propositions d’activité et du document de projet, les 18 tests backend élargis du moteur métier et de la recherche, puis 7 tests ciblés de recherche et confidentialité ont réussi sur PostgreSQL local. La compilation signale uniquement un avertissement de taille pour certains blocs JavaScript.

## Rapport de recommandation unique et typographie accessible — 8 décembre 2026

Les boutons, champs, badges, encadrés, libellés de navigation et contrôles de recherche utilisent des caractères plus lisibles et des cibles de clic agrandies. Les tailles auparavant réduites par `refinements.css` ont été harmonisées avec la nouvelle typographie ; la recherche globale reste disponible dans la barre supérieure.

L'assistant demande désormais une intention explicite. Le contexte de l'onglet actif choisit le type de document : rapport d'activité, aide documentaire, suivi d'échéance, coordination ou orientation. Le résultat visible est un seul document structuré avec intention, contexte, objectifs confirmés, démarche, adaptations, suivi et sources. Les scores, rangs et cartes de candidats restent internes au moteur. Pour les activités, l'intention protégée peut départager les ressources déjà admissibles, sans contourner les objectifs confirmés ni les règles d'éligibilité. Un guide d'activité détaillé produit localement enrichit ce même document lorsqu'il est prêt. Accepter, adapter, refuser ou reporter donne un avis sur la proposition affichée ; la planification demeure une action métier séparée. Le mode IA local ou démo déterministe reste indiqué honnêtement. Dans une page étroite, le document s'ouvre dans une fenêtre large et peut être rouvert.

Vérifications : lint, 89 tests frontend et compilation de production réussis. Les 18 tests backend du moteur de recommandation et des frontières de recherche, puis deux tests ciblés d'activité, ont réussi sur PostgreSQL. La vérification visuelle automatisée supplémentaire a été refusée par le contrôle automatique à cause d'un quota atteint ; elle n'a pas été exécutée.

## Retour terrain CDIS : parcours et lisibilité — 8 décembre 2026

L'accueil professionnel présente les cinq étapes seules et une recherche intelligente, sans liste de dossiers sur cette page. L'ordre visuel suit la langue : 1 à droite en arabe, 1 à gauche en français. Chaque étape ouvre sa propre liste de dossiers avec des caractères et des zones de clic agrandis ; un dossier ouvre ensuite le dossier central. Le repère de l'étape courante du dossier est plus grand, encadré et indiqué par une flèche. Un fil de navigation et le nom de l'enfant, obtenu par lecture d'identité professionnelle contrôlée, restent visibles dans les pages du dossier et des formulaires. L'administration continue à voir le code seul.

La migration `032_structured_child_codes` rétablit le code canonique dans les champs structurés du parcours et de l'étape ; l'optimisation précédente le masquait comme un numéro libre. Les textes narratifs et l'identité privée conservent leurs protections. Le test backend compare désormais le code du parcours et de l'étape à la lecture d'identité autorisée.

La connexion locale de démonstration utilise par défaut le nom et le mot de passe, sans carte ni sélection publique de centre. Le centre de session reste choisi et recontrôlé par le backend ; les profils de démonstration restent synthétiques. Les formulaires d'une étape sont regroupés dans un onglet. La recommandation n'a plus d'entrée globale visible ; l'assistant de l'étape et les assistants contextuels s'ouvrent dans un panneau de la page. Le sujet et les critères restent explicites, les résultats sont des rapports structurés et le retour professionnel reste obligatoire pour enregistrer un avis. Les noms des composants IA ne sont plus présentés dans l'interface métier ; le mode local ou déterministe demeure indiqué.

Vérifications : `npm run lint`, `npm test` (89 tests) et `npm run build` réussis ; 19 tests backend d'entrée et d'affectation et deux tests ciblés de parcours/confidentialité réussis sur PostgreSQL. En navigateur, la connexion synthétique, la liste de l'étape 3, CDIS-024, sa page d'étape et F13 ont été ouverts. Le fil et le nom restent visibles après défilement ; l'accueil ne défile pas aux tailles vérifiées de 1200 × 647 et 390 × 844. Les positions des cinq repères sont de droite à gauche en arabe et de gauche à droite en français sur grand écran. Docker Desktop s'est arrêté une fois pendant les contrôles ; les services locaux ont été relancés et la base est saine. La migration corrective est appliquée à cette base locale.

## Guide dans la recommandation et document à l’enregistrement — 7 décembre 2026

Chaque recommandation affiche les paragraphes du guide Gemma dès que sa fiche est prête. Le guide suit la langue de la fiche. Le navigateur a affiché les cinq sections d’un guide réel de 209 mots en arabe directement dans la première recommandation.

L’enregistrement à l’étape 1 accepte une pièce facultative pour les professionnels habilités. Le fichier PDF ou texte UTF-8 de 8 Mo maximum reste sélectionné pendant la vérification du formulaire. Le serveur crée le dossier et sa pièce jointe dans la même transaction. La liste des documents de l’étape 1 affiche l’intitulé bilingue et le lien d’ouverture sous contrôle d’accès. La pièce est conservée comme brouillon privé. La réponse d’enregistrement restitue le code enfant généré par le serveur.

Vérification avec lint, build, 89 tests frontend et 10 tests backend d’enregistrement, dont deux cas avec pièce jointe. Les tests vérifient la conservation des octets, la visibilité à l’étape 1, les refus hors périmètre et l’absence de création de dossier lorsque le fichier est invalide.

## Connexion locale simplifiée et guides d’activité détaillés — 7 décembre 2026

Le lanceur local accepte `-SimpleDemoLogin`. Il affiche un seul formulaire avec le nom complet du profil fictif, en français ou en arabe, et le mot de passe `1234`. Le compte national fictif utilise `admin / admin`. L’API vérifie l’adresse locale, le mode de démonstration, le compte actif et son centre autorisé. Le changement de centre reste possible après ouverture de session. Les deux types de comptes ont ouvert leur espace depuis le même formulaire lors de l’essai navigateur.

Le bouton « Ajouter » affiche immédiatement l’objectif en attente et envoie une commande ciblée. Le serveur crée un objectif à confirmer et historise la feuille de route. Le navigateur a affiché le nouvel objectif en 50 ms pendant un délai réseau simulé de 1,5 s, puis a rétabli la liste après un refus du serveur.

Gemma 4 local utilise un budget de 1 152 jetons pour produire un guide de préparation, de déroulement, d’adaptation, d’observation et de bilan. La validation exige cinq paragraphes dans la langue attendue et au moins 140 mots. Les étapes provenant du catalogue et leurs références restent visibles dans la fiche. Un guide en français a produit 192 mots. Le navigateur a ouvert depuis les recommandations un guide arabe de 209 mots avec deux références au catalogue. Les inférences mesurées ont pris 63 à 71 s chacune sur ce poste. La génération s’effectue dans la file CPU en arrière-plan.

Lint, build et 89 tests frontend réussis. Quatre tests backend ciblés ont vérifié la connexion par nom, la création d’objectif, le filtrage de la langue et la validation des guides.

## Fiches enrichies et confirmation des objectifs — 7 décembre 2026

Les cases se mettent à jour dès le clic. Chaque confirmation passe par une commande serveur ciblée qui conserve l’historique de la feuille de route. La génération attend la réponse du serveur. Lors d’un essai navigateur à Siliana, deux clics successifs ont affiché leurs états en 48 et 167 ms pendant que la première requête était retardée de 1,8 s. Les deux écritures ont abouti.

Le texte du champ « Contribution au projet commun » donne la langue de sortie à la recommandation intégrée, y compris avant l’enregistrement de la contribution. Seul le code de langue est transmis à cet effet. Dans une interface française, une contribution en arabe a donné trois recommandations arabes en 6,9 s. Le navigateur a ouvert une fiche Gemma locale en arabe avec trois étapes, une idée tirée d’un second document du catalogue et trois conseils pédagogiques distincts. Les mesures sur ce poste donnent 25 à 29 s par inférence enrichie. La file traite les nouvelles fiches d’une même demande dans l’ordre du classement.

Les suggestions de Gemma restent soumises à la revue professionnelle. Une deuxième activité apparaît si elle figure parmi les recommandations admissibles. Le choix du matériel disponible peut élargir cette sélection. La liste d’activités est fournie par le moteur du catalogue pendant la validation professionnelle de KEV.

Vérification locale avec lint, 89 tests frontend, build et 10 tests backend ciblés. Ces derniers comprennent deux parcours avec Gemma CPU réel, trois fiches par langue, modification, approbation en français, rejet en arabe et réouverture de l’historique.

## Connexion et recommandations d’activité — 7 décembre 2026

Le parcours s’ouvre dès que le serveur confirme la session. Le chargement de l’espace complet se poursuit en arrière-plan. La migration `031_privacy_projection_speed` garde les mêmes règles et le même ordre de masquage et évite les copies répétées des tableaux JSON. Sur le poste de test, l’ouverture du parcours après le clic de connexion a pris environ trois secondes. Le chargement des 112 dossiers autorisés est passé de 69 à 23 secondes dans deux mesures locales. Les lectures autorisées du dossier et de l’étape ont réduit le trajet du dossier aux critères d’activité de 37,84 à 15,82 s dans les essais navigateur sur une connexion neuve.

En réhabilitation, le catalogue fournit d’abord les activités éligibles et leur catégorie. Gemma 4 local prépare ensuite les fiches en file d’attente, avec au moins trois étapes si la source les fournit. La langue dominante du texte professionnel détermine la langue des résultats et des fiches. Un essai avec interface française et demande arabe a affiché trois propositions en 6,54 s. Une carte réelle en arabe avec quatre étapes sourcées a été disponible 14,93 s après la réponse. Le classement KEV demeure lié à la validation bilingue professionnelle.

## Reprise de l’entrée géographique après interruption — 7 décembre 2026

L’écran de sélection conserve le gouvernorat choisi lors d’une interruption. Il relance les requêtes en échec toutes les dix secondes pendant que la page est visible, ainsi qu’au retour dans l’onglet ou lorsque le navigateur retrouve une connexion. Le bouton « Réessayer » reste disponible si seuls les services d’identité ont échoué. La poursuite exige toujours le registre et le centre confirmés par le serveur, ainsi que le mode de connexion autorisé.

## Qualification CPU des fiches d’activité — 7 décembre 2026

La réouverture d’une fiche déclenche une lecture serveur dédiée qui revalide la session, le dossier et les sources. La file reporte les délais CPU et les limites de concurrence et reprend les jobs transitoires dans la limite des tentatives. La fenêtre anticipée est configurable en heure de Tunis. La consultation d’un dossier construit une projection limitée au dossier et les permissions de formulaires dans l’espace professionnel sont regroupées au niveau SQL.

Le registre local KEV identifie le checkpoint anglais, le LoRA, le pointer head, le backbone et le code officiel par leurs empreintes. Le pipeline expérimental exporte des cas fictifs groupés, sépare les partitions, conserve le backbone gelé et mesure les classements FR et AR standard et CDIS. Le moteur existant reste sélectionné tant que le checkpoint adapté n’a pas passé les critères professionnels. La recette prévoit une construction séparée, un lot scellé et une VM isolée. La migration `030_activity_proposals` a été rejouée sur PostgreSQL neuf et restaurée depuis une sauvegarde de recette.

**KEV `INFERENCE_TESTED` et adaptation synthétique**. Le checkpoint officiel et le LoRA expérimental ont exécuté chacun 30 scénarios CPU, sans identifiant hors liste. Le LoRA et le pointer head ont été entraînés au cours de six étapes avec le backbone gelé. L’activation professionnelle demeure bloquée jusqu’aux annotations et à la validation métier FR/AR.

**Gemma `INFERENCE_TESTED`**. Six sorties JSON réelles avec extraits autorisés, puis deux parcours API réels de trois fiches, avec modification, approbation en français, rejet en arabe et contrôle de l’historique après reconnexion. Les deux parcours navigateur passent aussi sur Docker Linux avec Gemma réel, rechargement et vérification du contenu sauvegardé inclus. Le lot scellé a passé la vérification de 134 fichiers et l’import de quatre images. La cible ministérielle fait toujours l’objet d’une recette distincte.

Les contrôles de démarrage sont configurables pour les vérifications d’empreintes à froid et la reprise du serveur. La recette de charge a exercé 1, 5, 10 et 20 sessions fictives sans erreur HTTP. L’espace de travail complet a concentré les latences maximales. La série backend générale a rencontré une récupération PostgreSQL. La relance isolée de la suite, le redémarrage complet de la recette après l’incident Docker et l’essai d’inférence KEV Linux restent à confirmer. Les 63 wheels Linux préparées pour cet essai ont passé les contrôles d’empreinte et de dépendances déclarées.

Voir [le rapport d’exécution](ACTIVITY_CPU_REPORT.md), [la recette CPU et le lot hors ligne](ACTIVITY_CPU_DEPLOYMENT.md), [le diagnostic matériel local](../benchmarks/activity-host-local.json) et [les mesures du parcours et de la file](../benchmarks/activity-workflow-local.json).

## Affichage sans marqueur de masquage — 7 décembre 2026

Les réponses affichées dans MASAR omettent le marqueur `[•••]` après la projection de confidentialité. Les valeurs protégées restent absentes des vues générales. Les titres et sous-étapes fixes reprennent les libellés publics du référentiel bilingue. Les libellés officiels du catalogue synthétique sont repris uniquement si leur valeur correspond exactement à la référence. Les originaux, les données saisies en base et les contrôles d’accès à l’identité sont conservés.

Vérification avec lint, 87 tests frontend, build et deux tests backend ciblés. Après redémarrage de l’API locale, le proxy du frontend renvoie les cinq titres bilingues du parcours sans marqueur d’affichage.

## Pilote de recommandations d’activité et de fiches à l’étape 3 — 6 décembre 2026

Le moteur central conserve le catalogue, l’éligibilité, les recommandations documentaires des cinq étapes et la planification indépendante. En réhabilitation active, le pilote peut présenter jusqu’à trois activités et préparer leurs fiches. Le professionnel revoit et modifie le déroulement et les notes dans la page d’étape en arabe ou en français. Le brouillon, les modifications et le résultat motivé de la revue sont conservés par version. Les demandes longues sont traitées par une file PostgreSQL bornée, avec priorité aux demandes interactives et reprise des travaux interrompus. Les droits du dossier et des sources sont vérifiés par le service et par RLS.

Les changements touchent `backend/recommendations`, le Model Gateway, les commandes et types API, `backend/workers/activity_drafts.py` et les composants existants de recommandations. La migration additive `030_activity_proposals` est appliquée à la base locale. Les réglages par défaut conservent Laya et Qwen. Les poids de Laya, E5, Qwen et les binaires llama.cpp existants passent le contrôle d’empreinte.

- **IMPLEMENTED et testé avec données synthétiques**. Classement borné, file et déduplication, récupération après expiration d’un bail, validation documentaire, absence d’effet sur le plan, révocation et affichage arabe.
- **PILOT / BLOCKED pour KEV**. Le fournisseur, le contrat et l’évaluateur sont livrés. Le checkpoint publié est anglophone. La validation professionnelle de l’adaptateur AR et FR et son exécution CPU restent à faire avec les artefacts et dépendances compatibles.
- **PILOT / BLOCKED pour Gemma**. L’adaptateur CPU, le schéma JSON et la préparation à partir d’extraits ont été exercés avec un modèle simulé. Le téléchargement du GGUF officiel est resté incomplet. Le gateway rapporte l’absence de l’artefact. Les temps d’inférence et la qualité de rédaction réelle restent à mesurer.

La mesure de la file et des lectures en mode déterministe a utilisé PostgreSQL isolé sur l’i5 local, avec une session synthétique et 1, 5, 10 puis 20 lectures simultanées. La dernière série a obtenu une médiane de 0,93 s pour une lecture et 3,68 s pour vingt lectures, avec zéro erreur HTTP. Le lot de trois fiches a été traité en 3,02 s après sa mise en file. Les résultats ne dimensionnent pas le Xeon du ministère. Voir [mesures du workflow](../benchmarks/activity-workflow-demo.json), [résultat KEV](../benchmarks/kev-pilot-results.json) et [résultat Gemma](../benchmarks/gemma4-pilot-results.json).

Contrôles réussis pour cet incrément avec lint, 87 tests frontend, build, les cinq tests ciblés des fiches, les cinq tests de recommandations d’étape, quatre tests de la passerelle et du moteur historique, ainsi que la mesure de charge synthétique. La série backend élargie a été interrompue pendant la réindexation du corpus par un test du Browser, avec 441 événements en attente dans la base de test. Consulter [l’audit et le circuit documentaire](RECOMMENDATION_ENGINE.md), [le registre et la qualification](AI_MODEL_REGISTRY.md) et [le démarrage et le retour au moteur précédent](DEPLOYMENT.md#fiches-dactivité-de-létape-3).

## Retrait du suffixe « Démo » des 100 nouveaux enfants de Siliana — 6 décembre 2026

Les noms français et arabes des 100 enfants ajoutés au CDIS de Siliana ne portent plus le suffixe numéroté de démonstration. Le jeu source exporté est mis à jour et les 100 identités privées de la base locale ont été corrigées par l'API d'identité autorisée, avec audit et événement de mise à jour pour chaque dossier. Les codes enfants sont restés identiques. Les versions documentaires validées restent immuables ; leurs champs d'identité sont masqués dans les projections générales.

Vérification : 100 identités corrigées, aucun nom personnalisé écrasé, codes inchangés, lint, 86 tests frontend, build et 2 tests backend ciblés réussis.

## Formulaires enrichis pour les 100 enfants synthétiques de Siliana — 6 décembre 2026

Les nouveaux dossiers reçoivent des informations fictives adaptées aux formulaires F01 (accueil), F08 (observation), F12 (synthèse professionnelle) et F13 (projet). Les 100 dossiers ont F01, les 80 dossiers à partir de l'étape 2 ont F08, et les 60 dossiers à partir de l'étape 3 ont F12 et F13. Les textes décrivent des préférences d'activité, des observations documentaires et des objectifs à revoir par un professionnel, sans diagnostic ni cotation de risque. Aucune identité réelle n'est utilisée.

La base locale a reçu 300 nouvelles versions documentaires : 60 nouvelles fiches pour les étapes 1 et 2 et 240 versions 2 en brouillon pour les étapes suivantes. Les versions 1 validées restent intactes. Le rechargement est idempotent et n'écrase aucun récit existant. Vérification : lint, 86 tests frontend, build, 2 tests backend ciblés et lecture des comptes et versions en PostgreSQL réussis.

## Cent enfants synthétiques supplémentaires à Siliana — 6 décembre 2026

Le générateur ajoute 100 enfants et dossiers synthétiques au CDIS de Siliana, avec 20 dossiers à chacune des cinq étapes. Les dossiers historiques existants restent identiques. Les nouvelles positions des étapes 4 et 5 sont explicitement marquées comme exemples historiques ; aucune transition officielle ou clôture automatique n'est créée. Le groupe dédié donne accès aux profils fictifs p1, p2, p3 et p4 selon leurs scopes backend, sans élargir le profil limité p6. Le chargement PostgreSQL est additif et idempotent sur une base déjà peuplée. Le lot exporté est dans `database/seed_data/demo.json` ; les identités restent dans la table privée et les codes enfants sont attribués côté serveur.

Sur la base locale existante, le nombre de dossiers est passé de 50 à 150, dont 142 à Siliana ; les 100 nouveaux dossiers sont répartis 20/20/20/20/20 et le groupe dédié contient 100 membres. Vérification : lint, 86 tests frontend, build et 2 tests backend ciblés réussis, couvrant le chargement répété et l'accès API par groupe. La suite backend de navigation élargie a été interrompue après plusieurs tests réussis en raison de sa durée sur cet hôte ; elle n'est pas déclarée validée pour cet incrément.

## Logo « passage ouvert » intégré à MASAR — 5 décembre 2026

Le pictogramme vectoriel validé dans Figma (deux portiques décalés bleu et vert, accent doré) remplace l’ancien `public/masar.svg`. L’asset commun est utilisé par le favicon, l’entrée publique, le login, la barre de navigation, les écrans de chargement et l’aperçu des documents. Les noms « MASAR » et « مسار » restent affichés dans les composants existants. Le logo institutionnel du ministère et son attribution sont conservés.

Vérification : SVG valide, entrée publique inspectée sur ordinateur et mobile, lint, 86 tests frontend, build et un test backend ciblé réussis. L’application locale sert le nouvel asset sur `http://127.0.0.1:5173/masar.svg`.

## Propositions de logo Figma et Canva — 5 décembre 2026

Un troisième concept est créé dans Figma : deux portiques décalés forment un passage ouvert, avec les textes éditables « MASAR » et « مسار ». La capture du cadre final est conservée dans `design/masar/figma-concept-03.png`. Un concept distinct est créé dans Canva : quatre formes géométriques autour d’un centre ouvert, avec le nom bilingue dans le design. Son symbole est sauvegardé localement sous `design/masar/canva-proposal-symbol.png`. Le lecteur de miniatures Canva renvoie une page blanche alors que la structure du design contient un média visible séparément et le texte bilingue ; la page doit être contrôlée dans l’éditeur avant usage final. Aucun logo n’a été appliqué à l’application.

Vérification : capture Figma et ressource Canva inspectées ; lint, 86 tests frontend, build et un test backend ciblé réussis.

## Proposition alternative du logo — 5 décembre 2026

À la suite du retour sur la silhouette organique de la première proposition, une seconde version figure dans `design/masar/logo-v2-*.svg`. Le pictogramme est un « M » architectural angulaire avec une ouverture centrale dorée ; il n’utilise ni courbe ni repères alignés. Les signatures française et arabe, l’icône et une planche PNG ont été rendues et inspectées, y compris à 32 px. Le logo de l’application n’est pas remplacé à ce stade. Les connecteurs Figma et Canva demandent tous deux une réauthentification ; aucun fichier cloud n’a été créé.

Vérification : trois SVG valides, lint, 86 tests frontend, build et un test backend ciblé réussis.

## Proposition de logo MASAR — 5 décembre 2026

Nouveau concept vectoriel bilingue dans `design/masar/` : cinq repères reliés par un chemin, palette bleu profond, vert et doré. Les signatures française et arabe, l’icône et une planche de prévisualisation sont disponibles en SVG/PNG. Le logo actuel de l’application reste en place en attente du choix de la nouvelle identité visuelle. La connexion Figma demande une réauthentification ; aucun fichier Figma n’a été créé.

Vérification : les trois SVG sont valides et les rendus PNG ont été inspectés. Lint, 86 tests frontend, build et un test backend ciblé réussis.

## Titres des formulaires et collisions de pseudonymisation — 5 décembre 2026

Un nom synthétique contenant « Parcours » provoquait son remplacement par « […] » dans les titres fixes de F15, notamment « Parcours scolaire » et « Parcours professionnel ». Les définitions des formulaires F01–F22 strictement identiques aux modèles publics versionnés du dépôt sont maintenant conservées après la projection de confidentialité du workspace. Les modèles modifiés et tous les contenus de dossier restent soumis à la projection. Un test backend crée une identité fictive provoquant la collision et vérifie à la fois les titres et le masquage du texte individuel.

Vérification : lint, 86 tests frontend, build et 5 tests backend ciblés réussis. L’API locale a été redémarrée et répond avec `AI_MODE=local` et `IDENTITY_MODE=demo`.

## Retrait de la carte interactive pour tous les profils — 5 décembre 2026

Le panneau « Afficher la carte interactive » est retiré de la vue collective professionnelle, de la vue administrative et du dossier individuel. Les cinq cartes horizontales continuent d’ouvrir les étapes, y compris au clavier. Les synthèses sourcées, leurs sources et leur revue restent accessibles depuis les pages d’étape. La carte géographique de l’entrée publique reste indépendante de ce parcours.

Vérification : lint, 86 tests frontend, build, 13 tests backend de navigation et 7 scénarios navigateur ciblés réussis. Ces scénarios couvrent les vues collective et administrative, le dossier individuel, les cinq étapes, les synthèses sourcées, l’historique et l’identité protégée. Le frontend local répond sur `http://127.0.0.1:5173/`.

## Lecture du dossier enregistré par son référent — 5 décembre 2026

Le dossier récemment enregistré par Khaled reste accessible sous son affectation directe ; le refus reproduit concernait la fiche « Informations personnelles ». La lecture détaillée par un éducateur ou psychologue est maintenant limitée au dossier qu’il a lui-même enregistré comme référent, avec rôle, centre, affectation directe, capacité et scope d’identité actifs. Les autres dossiers, les profils administratifs et les autres centres ne reçoivent pas cette lecture. La réponse générale et les exports restent pseudonymisés. La matrice définitive reste à valider dans `QUESTIONS_TO_VALIDATE.md`.

Vérification : lint, 86 tests frontend, build, 2 tests backend ciblés et un parcours navigateur local réussis. La suite de confidentialité compte 9 réussites sur 10 ; l’échec restant est l’assertion préexistante d’export après révocation de groupe, car le profil de test conserve une autre affectation directe. Le navigateur confirme que la fiche détaillée du dossier enregistré par Khaled s’ouvre après correction, tandis que celle d’un dossier accessible seulement par affectation de groupe reste refusée.

## Retrait de la carte secondaire dans la vue collective — 5 décembre 2026

Le panneau « Afficher la carte interactive » est retiré de la vue collective des enfants suivis. Les cinq cartes d’étape, la recherche et la liste des dossiers autorisés restent accessibles. La carte interactive du dossier individuel et celle de la vue administrative restent disponibles.

Vérification : lint, 86 tests frontend, build, test navigateur ciblé et 13 tests backend de navigation réussis. La suite backend complète, lente sur cet hôte, a été interrompue après plusieurs tests sans échec observé ; elle n’est pas déclarée validée pour cet incrément.

## Roadmap horizontale et saisie vocale locale — 4 décembre 2026

La vue collective et le dossier individuel partagent les cinq cartes du parcours. En vue collective, la sélection filtre les dossiers autorisés et conserve le groupe et la recherche en mémoire. Dans un dossier, chaque carte ouvre l’étape existante et reflète son statut officiel. La carte interactive, son repli 2D et les synthèses sourcées restent disponibles dans le panneau dédié.

Les champs textuels éditables prennent en charge la dictée arabe et française via la passerelle CPU et Whisper Small Q5_1. Le professionnel relit le texte avant de l’insérer et enregistre explicitement le brouillon. La transcription n’ajoute aucun droit et le fichier audio reste en mémoire pendant le traitement. Voir [l’installation, les endpoints et les limites](VOICE_INPUT.md).

Validation locale avec données synthétiques. Le lint, le build et les 86 tests frontend passent. Cinq scénarios Chromium couvrent les cartes, la navigation et le statut validé, le repli 2D, la recherche administrative et la dictée avec microphone simulé. Le test de dictée utilise le vrai modèle et confirme l’absence de sauvegarde automatique après insertion. La suite backend compte 158 réussites, dont les cinq nouveaux tests de dictée, et retrouve les cinq échecs de révocation déjà documentés pour le Forum, ses pièces jointes et l’export.

## Conversations privées du Forum — 29 novembre 2026

La messagerie locale propose à Khaled trois conversations individuelles de démonstration avec Nadia, Amina et Sana. Chaque participant voit le nom de son interlocuteur et la mention « Conversation privée » en français ou en arabe. Chaque fil contient un échange fictif sur l’organisation d’un atelier. Les brouillons de texte et les pièces sélectionnées restent associés à leur conversation.

Les conversations sont créées dans le centre de démonstration de Siliana pour les membres synthétiques actifs de l’équipe. Les droits du Forum et l’appartenance au fil restent vérifiés côté serveur, y compris pour l’envoi et le téléchargement de pièces jointes. L’initialisation des trois fils a conservé les deux conversations existantes et une seconde exécution a donné le même résultat.

Le lint, les 76 tests frontend, le build et quatre tests backend ciblés passent. Deux scénarios Chrome vérifient la conversation d’équipe, les trois fils privés, l’isolation des brouillons et l’interface mobile en arabe.

La suite backend générale compte 153 tests réussis et retrouve les cinq échecs de révocation documentés dans l’incrément de recherche.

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

