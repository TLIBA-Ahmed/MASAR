# Architecture MASAR — PoC du 16 novembre 2026, enrichi le 17 novembre

L’étape 3 peut préparer des fiches à partir des recommandations du même moteur central. La file et les versions sont dans PostgreSQL. Le worker traite une demande à la fois et reprend les droits de la session à l’origine de la demande. Le Model Gateway reçoit le catalogue et un contexte structuré limité, puis renvoie un classement expérimental KEV ou une sélection de passages Gemma selon la configuration. Les propositions s’ouvrent et se revoient dans la page d’étape.

## Parcours, administration et accès documentaire

`/child-journey` présente la recherche et la route horizontale. Les liens professionnels ouvrent `/cases/:caseId` et les repères ouvrent `/cases/:caseId/stages/:stageId`. Les repères collectifs ouvrent `/child-journey/stages/:stageId`. La création canonique part de l’étape collective 1. Un registre administratif par code s’ouvre sous `/administration/cases/:childCode`. Les anciennes URL individuelles passent par la garde de dossier et redirigent vers le dossier ou l’étape. [Navigation et routes](JOURNEY_CENTRIC_NAVIGATION.md).

La recherche du parcours réutilise la projection RLS des dossiers. Une requête POST reçoit la saisie éphémère et compare les noms seulement sur les lignes où `authz.identity_allowed` autorise la consultation. La réponse contient des codes et identifiants techniques autorisés. `GET /cases/{id}/identity?view=display` reste la lecture distincte pour l’affichage. La migration 028 ajoute les projections du parcours administratif par code et groupe autorisé.

La validation et la réouverture motivées relisent l’affectation et les droits d’écriture sous verrou du dossier. PostgreSQL enregistre un état documentaire par cycle et étape ainsi qu’un événement horodaté. Les états du dossier et des repères proviennent des lectures du serveur. Les étapes 4 et 5 restent futures pour les commandes métier.

Le parcours interactif est l’accueil après connexion. Le menu du profil donne accès aux espaces conservés. Les projections autorisées alimentent les affectations, les documents, les groupes et les événements. L’inscription rapide appelle la création canonique de dossier et affiche le code renvoyé. Les présences proviennent des participations aux séances.

Les profils régionaux et nationaux ouvrent une projection administrative par code et des agrégats PostgreSQL. Les mutations administratives passent par des fonctions SQL ciblées qui vérifient la session, le périmètre et le type de délégation. Les clients professionnels chargent une définition de formulaire publiée ou la version épinglée par le document. Les rapports PDF sont générés localement à partir des agrégats, avec mise en forme française ou arabe.

Le modèle de formulaire et l’identifiant documentaire restent communs à toutes les étapes. Le service de sauvegarde reprend uniquement le brouillon correspondant au dossier, à l’étape et au cycle courant. Il alloue le numéro de version sous verrou par document. Les projections d’étape reprennent ces liens et conservent les versions autorisées dans l’historique.

Les recommandations documentaires des cinq checkpoints réutilisent le moteur central, la politique d’accès et les tables de décision existantes. L’ouverture d’une étape produit un aperçu, puis une commande explicite enregistre une recommandation versionnée. Les ressources compatibles restent soumises aux objectifs confirmés, à l’éligibilité et au mode CPU réellement disponible.

Le blueprint de 15 pages a été analysé avant les changements. Les sources existantes ont été sauvegardées et aucun projet indépendant n'a été créé. Le frontend reste à la racine dans `src/` pour préserver Vite et les composants existants ; il n'a pas été déplacé arbitrairement vers un second dossier frontend.

MASAR est un monolithe modulaire : API FastAPI, identité, autorisation, groupes, dossiers, documents, retrieval, Browser, moteur central, événements et workers. PostgreSQL est la source de vérité. Les modèles s'exécutent dans une gateway privée séparée pour isoler mémoire et calcul CPU ; ce n'est pas une multiplication de moteurs métier.

```mermaid
flowchart TD
  UI[React MASAR RTL / LTR] --> Proxy[Proxy Vite ou Nginx]
  Proxy --> API[FastAPI]
  API --> Identity[IdentityProvider et registre employés]
  Identity --> Auth[AuthorizationService]
  Auth --> Services[Groupes, dossiers, formulaires, Browser, Recommandation]
  Auth --> Journey[Projections de parcours en lecture seule]
  Journey --> DB
  UI --> Map[Route du parcours WebGL ou SVG local]
  Services --> DB[(PostgreSQL, RLS et pgvector)]
  Services --> Files[Originaux privés]
  DB --> Outbox[Outbox transactionnelle]
  Outbox --> Worker[Worker d'indexation]
  Services --> Gateway[Gateway CPU privée]
  Worker --> Gateway
  Gateway --> Models[Laya multilingue / E5 / Qwen]
```

Les trois espaces principaux partagent l'autorisation. Assigned Children n'est pas un composant IA. Les suggestions textuelles et les questions explicites du Browser partagent le retrieval, mais seul un envoi explicite peut invoquer Qwen. Recommandation emploie un seul orchestrateur et des stratégies configurables par template.

Le **Forum / المنتدى** est un service d'échanges généraux synthétiques autorisés, conservés en PostgreSQL et limité aux centres, affectations et membres des conversations. Il n'emploie pas de modèle IA.

Le **Suivi du parcours de l'enfant / متابعة مسار الطفل** projette le dossier central. `backend/journey` expose les GET autorisés de vue collective, dossier, étapes et documents, ainsi que les commandes explicites de génération et revue des synthèses dérivées. Les compteurs et listes sont issus des mêmes lignes filtrées par RLS ; les droits du dossier et des preuves sont repris à chaque lecture. `journey_stage_summaries` est un historique dérivé sourcé et immuable, sans nouveau dossier métier ni décision automatisée. Les évaluations, plans et décisions de prolongation restent dans leurs tables existantes.

`src/features/child-journey` rassemble la vue collective, la route symbolique, les repères, les pages d’étape, les indicateurs, les comparaisons, les cycles et la timeline. Le rendu reçoit les cinq états autorisés. Three.js est chargé à la demande et réutilise la scène pour le tracé horizontal et le tracé en perspective. Un SVG interactif remplace automatiquement WebGL si nécessaire. La géométrie est identique en RTL et LTR. Les synthèses restent disponibles sur chaque étape et depuis la carte du dossier. Voir [CHILD_JOURNEY.md](CHILD_JOURNEY.md).

La session est un cookie opaque HttpOnly dont le hash est stocké en base. DemoIdentityProvider résout une identité fictive ; EHouwiyaIdentityProvider est un adaptateur déconnecté, sans collecte d'identifiant national. Le backend relit rôles, centres, affectations et scopes, sans croire les attributs du navigateur.

L'entrée publique utilise désormais `/` (choix du gouvernorat), puis `/login` (composant existant conservé). Le catalogue bilingue central `config/governorates.json` alimente PostgreSQL et le frontend ; les frontières administratives SVG proviennent d'un GeoJSON local distinct de la roadmap 3D. Les migrations **018–020** relient les centres aux gouvernorats, classifient explicitement les données de démonstration et préservent les identifiants de référence vérifiés pendant la pseudonymisation. Le backend publie uniquement des centres et profils synthétiques en mode demo ; le bootstrap ne fournit plus d'annuaire global. `authz.entry_centre_allowed` vérifie compte, centre, appartenance, rôle, affectation datée et scope avant de créer une session ou choisir un centre. Le centre courant est un contexte de session, sans ajout de permission. Les professionnels multi-centres choisissent parmi leurs affectations vérifiées après identification. Les routes métier restent sous garde de session et les ouvertures de dossiers sont revérifiées côté serveur ; le retour interne est limité aux routes connues. Voir [AUTHENTICATION_FLOW.md](AUTHENTICATION_FLOW.md).

Le store Zustand est une projection API pseudonymisée. ApiRepository convertit les interactions historiques en commandes explicites ; aucun endpoint ne reçoit le snapshot complet. Les rafraîchissements concurrents sont regroupés et le filtrage de sortie s'exécute hors de la boucle asynchrone HTTP. L'ancien cache applicatif IndexedDB est invalidé au démarrage ; il n'est plus une source de données. Les originaux PostgreSQL et documents privés sont conservés. La rubrique d'identité utilise un état local temporaire distinct du store et une autorisation spécifique.

`backend/privacy` sépare `ChildSummaryDTO`, `ChildIdentityDTO` et `ChildJourneyDTO`. PostgreSQL attribue le `child_code` permanent ; des dossiers successifs réutilisent la même identité. Le pipeline de synthèse est : dossier central → autorisation → collecte de l'étape/cycle → pseudonymisation → contexte borné → passerelle CPU Qwen3 existante → validation de l'extrait et de ses références → brouillon → revue professionnelle → carte approuvée. Une indisponibilité locale produit un mode déterministe explicite, sans cloud. Les cartes HTML et connecteurs SVG suivent la projection Three.js, avec plein écran, historique et source viewer ; la 2D utilise les mêmes services. Voir [PRIVACY_JOURNEY_IMPLEMENTATION.md](PRIVACY_JOURNEY_IMPLEMENTATION.md).

Les sources de vérité sont les dossiers, documents et versions. Chunks, full-text et embeddings sont dérivés. La politique source est contrôlée en temps réel, avant matching, transmission au modèle et retour de citations. Les recommandations consultatives n'ont pas d'accès d'écriture au plan.

Quatre zones sont préparées : application (proxy/API), données (DB/originaux/indexer), IA (gateway/workers) et opérations (audit, registre, benchmarks, sauvegardes). Les modes Windows natif et Docker Linux complet ont été construits et exécutés localement. Compose définit des réseaux privés et un seul port d'interface sur 5180 ; le mode natif utilise 5173. Voir DEPLOYMENT.md et IMPLEMENTATION_STATUS.md.
