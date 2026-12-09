# Moteur central de recommandations

## Audit V2 du 6 décembre 2026

| Existant | Réutilisation | Modification nécessaire | Composant ajouté |
| --- | --- | --- | --- |
| CentralRecommendationEngine, templates et routes d’étape | Contrôles d’accès, objectifs confirmés, génération explicite | Limiter le pilote éducatif de l’étape 3 et séparer son classement des suggestions documentaires | Sélection configurable |
| Catalogue PostgreSQL `interventions` | Éligibilité par statut, âge, compétences, durée, format, effectif et matériel | Revalider l’activité et les versions au moment de préparer ou de revoir une fiche | Empreinte de contexte |
| Laya, E5, Qwen 0.6B et llama.cpp déjà inscrits au registre | Laya et Qwen servent le moteur actuel. E5 sert la recherche. Le Model Gateway garde une seule inférence CPU active. | Ajouter les fournisseurs facultatifs et leurs preuves d’intégrité | KEV et Gemma |
| Exécutions, candidats et feedback | Garder le classement et les avis existants | Relier la fiche à un candidat autorisé | Historique de propositions |
| Planification explicite, distincte du feedback | Conserver les contrôles et les événements de planification | La revue d’une fiche reste une opération documentaire | Aucun nouveau service métier |
| Documents F01–F22 et historique des versions | Conserver la bibliothèque documentaire et ses modèles | Versionner les propositions avec leur provenance et leur revue | Tables additives reliées aux recommandations |
| Outbox PostgreSQL et worker d’indexation | Réutiliser les transactions, l’audit et la convention de reprise | Séparer les tâches d’inférence des événements d’indexation qui ont d’autres droits | File PostgreSQL bornée |
| RBAC, ABAC, RLS forcée et révocation immédiate | Reprendre les droits de la session et du dossier à chaque opération | Vérifier aussi les objectifs, l’activité et les références de versions avant usage | Politiques RLS pour les propositions |
| Windows, Intel Core i5-12500H, 12 cœurs, 16 threads, 15,6 Gio de RAM | Hôte de vérification CPU et registre des artefacts locaux | Mesurer chaque modèle réellement disponible | Évaluation hors ligne. Le Xeon cible reste à mesurer. |

Le texte collé définit la demande. Le document de passation Word éclaire les contrats modèles et l’évaluation. Le PoC reste local et CPU. Le flux V2 utilise des compétences et contraintes structurées et des références d’activité. Les documents, l’identité et les récits du dossier restent dans leurs services protégés.

## Recommandations et fiches à l’étape 3

Le pilote étend la génération centrale pour les activités de la réhabilitation active. Il filtre d’abord les activités du catalogue selon les critères existants. KEV reçoit les compétences confirmées, les contraintes structurées et les candidats admissibles. Le prompt exclut l’identité, le code enfant, les récits et les références techniques du dossier. Le moteur conserve la distribution complète de KEV, y compris l’option d’abstention. La vue montre au plus trois rangs. Les probabilités du pilote restent internes.

La génération explicite peut mettre en file une fiche par activité retenue. Le service calcule une empreinte à partir du dossier, de la langue, des objectifs, des contraintes, des références documentaires et des versions des sources et des modèles. Une empreinte identique réutilise la fiche. Le worker recontrôle la session et les droits avant l’inférence et avant l’écriture. À la lecture et à la revue, le service vérifie à nouveau le dossier, l’activité, les sources et les droits. Une fiche dont le contexte a changé s’affiche dans l’historique si ses sources restent autorisées.

Gemma sélectionne des passages du déroulement dans la langue demandée. Le serveur fournit les modalités, la durée, le matériel et la provenance à partir du catalogue. La grammaire et la validation applicative limitent la réponse du modèle à des indices valides pour l’activité et à la langue demandée. Un résultat invalide déclenche une seule demande de correction. Le professionnel peut ensuite réviser le déroulement et ajouter des notes. L’enregistrement, l’approbation et le rejet ajoutent une version. La commande de planification conserve son circuit métier.

| Composant | État |
| --- | --- |
| Classement existant Laya et explications Qwen | IMPLEMENTED |
| KEV en tant que fournisseur configurable | PILOT. La validation professionnelle de l’adaptateur AR et FR reste BLOCKED. |
| Fiches préparées à partir du catalogue en mode démo | SIMULATED. La fiche indique le mode déterministe. |
| Revue, saisie manuelle, historique, file et reprise | IMPLEMENTED |
| Préparation à basse priorité de dossiers explicitement inclus | IMPLEMENTED. Activation locale et volontaire. |
| Service institutionnel planifié et qualification des modèles | PLANNED |

Consulter les [artefacts et la procédure d’évaluation](AI_MODEL_REGISTRY.md), puis le [démarrage local](DEPLOYMENT.md).

Un seul point d'entrée : `backend/recommendations/CentralRecommendationEngine`. Les anciens calculs frontend sont conservés comme références de régression, pas comme moteur actif de la plateforme. La page et les liens contextuels convergent vers l'API centrale.

Les treize exemples de templates sont importés dans `recommendation_templates`, avec rôles associés, scopes, statuts de dossier, schémas d'entrée/sortie, stratégie, versions de prompt et configuration System One. Le registre serveur retourne uniquement les options autorisées pour l'employé et le dossier. La génération vérifie de nouveau ces conditions. La présence d'une option dans le navigateur n'accorde aucun droit.

Le formulaire varie selon le template : dossier, projet/atelier pertinent, objectifs confirmés, durée, format, participants, matériel et précisions facultatives. Le changement de profil, dossier, contexte, version du plan ou périmètre efface les propositions obsolètes.

Pipeline : politique → template → objectifs autorisés confirmés par un professionnel → contexte minimal → catalogue autorisé → éligibilité déterministe → au plus huit candidats → pertinence System One → sélection d'un extrait explicatif Qwen → validation exacte extrait/source → recontrôle → revue humaine.

L'éligibilité précède toujours les modèles : activité active, approbation réelle ou de démonstration, tranche d'âge, compétences liées aux objectifs, format, effectif, durée et matériel disponible. Une ressource inactive, non autorisée ou non éligible ne peut pas être réintroduite par un score. Les ateliers sélectionnent des activités ; d'autres stratégies sélectionnent les ressources correspondant au domaine. Sans objectifs fiables ou candidats admissibles, le moteur s'abstient.

Le contexte des modèles ne contient ni nom, ni date de naissance, ni récit social ou psychologique : uniquement objectifs nécessaires et métadonnées des ressources déjà autorisées. Les scores concernent la pertinence d'une ressource. Le score ordinal attendu de Laya sur cinq niveaux est ramené de 0–4 à 0–100 ; il n'est pas une probabilité calibrée. La pondération expérimentale conserve la priorité des correspondances déterministes.

La petite variante Qwen 0.6B a produit un ajout factuel non sourcé pendant les essais. Sa sortie est donc limitée par une grammaire à un extrait exact d'une ressource candidate autorisée, dans la langue demandée. L'extrait n'est attaché qu'à la ressource effectivement citée ; les autres cartes conservent leur description et leurs justifications déterministes. Le prompt versionné et les révisions des modèles sont associés à l'exécution. Cette sélection vérifiable ne prétend pas fournir une synthèse générative libre validée.

`AI_MODE=demo` fournit une correspondance déterministe explicitement indiquée. `AI_MODE=local` exige les modèles ; une indisponibilité est affichée et ne déclenche aucun fallback cloud ou déterministe silencieux.

ACCEPTED, MODIFIED, REJECTED et DEFERRED créent seulement `recommendation_feedback` et une trace. Aucun objectif, document, plan ou séance n'est modifié par ce feedback. La commande indépendante de planification exige droits, objectifs confirmés compatibles, prérequis attestés, date, motif et clé d'idempotence ; elle crée une intervention et une nouvelle version du plan. Une proposition obsolète ou révoquée ne peut pas être validée.

Aucun diagnostic, risque social/judiciaire, classement d'enfant, décision de prestation, orientation ou clôture n'est produit par ce moteur. Les règles et poids sont expérimentaux et à valider avec les professionnels.
