# Autorisation centrale

`backend/authorization/AuthorizationService` et les fonctions `authz` constituent la politique commune aux trois espaces. Refus par défaut. Le navigateur fournit une demande, jamais une preuve de rôle, d'attribut ou de finalité.

Une lecture métier nécessite une session valide, un employé actif, un rôle autorisant l'action, un centre actif, une affectation individuelle ou de groupe active aux dates courantes, le scope de catégorie et une sensibilité compatible. Les appartenances de groupe ont aussi des dates/statuts. Les grants exceptionnels sont limités à un enregistrement et peuvent expirer ou être révoqués.

Les finalités proviennent des routes métier : `case.read`, `forms.write`, `group.manage`, `browser.read`, `recommendation.generate`, etc. Aucun champ `purpose` libre ni en-tête `X-Role` n'élargit les permissions. Les schémas Pydantic refusent les champs supplémentaires des commandes.

| Profil fictif | Exemple d'accès effectif |
| --- | --- |
| p3, éducateur | Groupe A ; informations générales, éducatives, évaluations et objectifs selon scopes ; pas de notes psychologiques |
| p2, psychologue | Groupes A et B ; données psychologiques avec scope confidentiel ; pas de suivi social détaillé sans grant |
| p1, travailleur social | Groupe C et dossiers individuels 024/025 ; données sociales autorisées |
| p4, administration | Affectations administratives explicites ; métadonnées documentaires ; pas de notes psychologiques/sociales détaillées |
| p5, autre centre | Groupe D à Gabès ; aucun dossier de Siliana |
| p6, éducateur limité | Même groupe A, scopes réduits ; pas de templates éducatifs nécessitant `educational.read` |

Cette matrice est un exemple configurable dans les tables de permissions et de scopes. Un rôle seul n'accorde jamais un dossier.

Les pièces jointes du Forum héritent du périmètre de leur publication ou conversation. Lecture : session active, capacité `forum.read`, centre et affectation actifs avec `general.read` ; conversation réservée à ses membres. Écriture : capacité `forum.write` supplémentaire, auteur imposé et entrée créée dans la même transaction. FORCE RLS vérifie parent, centre, entrée et appartenance. Les téléchargements recontrôlent ces conditions après analyse du fichier ; une révocation ne dépend pas du cache de l'interface. Aucun accès au dossier d'un enfant n'est transféré au Forum.

## Identité et synthèses du parcours

L’accès au dossier et l’accès à l’identité sont contrôlés séparément. La route dédiée exige une session active, un rôle professionnel, le centre et l’affectation actifs, `general.read`, une capacité et un scope d’identité. Social, éducation et psychologie peuvent recevoir le scope de lecture. Le profil éducateur limité conserve ses scopes restreints. Les administrateurs utilisent les projections par code. Une combinaison de rôles professionnels et administratifs reste sans accès nominatif tant qu’un sélecteur de contexte professionnel distinct n’est pas validé.

Le mode `view=display` renvoie le nom bilingue et le code au composant professionnel courant. Les informations personnelles détaillées exigent le rôle social actif ou, pour un éducateur ou psychologue, une affectation individuelle active au dossier qu’il a lui-même enregistré comme référent, avec le scope `child.identity.read` non révoqué. Le centre, la session, le rôle, la finalité et la capacité restent contrôlés par `authz.identity_permitted`. Une affectation de groupe seule ne donne pas cette lecture détaillée. Les exports généraux, la carte, la recherche et le contexte de recommandation utilisent des projections pseudonymisées.

## Administration et formulaires

| Acteur | Lecture | Écriture et décisions |
| --- | --- | --- |
| Administrateur régional | Centres de son périmètre, agrégats, codes, comptes délégables et versions de modèles | Comptes professionnels et centres autorisés, groupes, délégations bornées et brouillons. |
| Administrateur national | Agrégats et codes nationaux, comparaison des centres et historique des comptes et modèles | Gestion des administrateurs régionaux, publication ou archivage des modèles et correction exceptionnelle d’un code. |
| Psychologue affecté | Consultation des types de formulaires autorisés, partage non confidentiel avec `form.cross.read`. Les documents psychologiques exigent un scope clinique. | Les accès d’écriture, de validation et d’export dépendent toujours du document et de la portée métier. |
| Assistant social / éducateur affectés | Partage en lecture des formulaires éducatifs ou sociaux non confidentiels avec `form.cross.read`. | Une lecture croisée ne donne ni écriture ni export. |
| Demandeur et approbateur | Demande sur un formulaire existant non confidentiel, avec affectation et scope de demande. | L’approbateur distinct doit disposer du scope de partage et des droits d’écriture et de lecture sur la catégorie du dossier. La décision, la durée et l’expiration sont contrôlées en base. |

La délégation administrative de groupe utilise la liste `administrative_group_scopes`. Les scopes d’identité, cliniques et de partage ne figurent pas dans cette liste. Le droit temporaire vise la consultation du formulaire sur les routes de lecture métier. La recherche, l’IA et l’export appliquent leurs propres finalités. Les demandes en attente, refusées, révoquées ou expirées n’ouvrent pas la ressource.

La lecture des synthèses exige le dossier et **toutes** les preuves autorisées, avec la confidentialité et les sources amont. Aucune lecture ou génération ne récupère de catégorie privée non permise. `journey.summary.generate` et `journey.summary.review` exigent chacun finalité, capacité et scope explicites. Les affectations ayant `roadmap.write` reçoivent ces scopes dans la migration initiale ; le profil limité conserve sa consultation sans génération/revue. Le bootstrap ne recrée pas les scopes révoqués.

Une synthèse approuvée n'est pas une décision institutionnelle. Une revue peut être faite par l'auteur dans la démo ; une règle de double validation doit être confirmée avant un usage institutionnel. La table interdit toute réécriture d'une version, tout changement d'auteur/source et toute seconde validation. Les références sont réévaluées à la lecture, dans l'historique, à l'ouverture d'une preuve, et avant validation. Les comptes et versions inaccessibles ne sont pas transmis à l'interface.

Les exports généraux utilisent la même portée que la lecture ; une liste explicitement demandée contenant un dossier interdit est refusée. Les originaux identifiants ne sont jamais exportés par ce circuit. Les consultations d'identité et les exports sont audités sans valeurs personnelles.

Le compte `masar_app` n'est ni propriétaire des tables, ni superutilisateur, ni BYPASSRLS. `FORCE ROW LEVEL SECURITY` complète les contrôles applicatifs. Chaque transaction fixe son identité et sa finalité avec `set_config(..., true)` ; le commit/rollback efface le contexte même avec pooling. Le compte de migration ne sert pas l'API. `masar_indexer` est un principal machine limité à la file et aux sources/index dérivés.

La révocation s'applique aux tables sources immédiatement, sans attendre l'indexation. Les résultats, métadonnées, compteurs, citations et originaux sont contrôlés. Il n'existe aucun cache métier de recherche partagé ; HTTP utilise `no-store`. L'interface recharge le périmètre toutes les cinq secondes et au retour au premier plan. Toute requête d'accès direct vérifie à nouveau la politique ; l'intervalle UI n'est pas une permission résiduelle.

Les tests PostgreSQL sont exécutés sous le véritable compte restreint et dans une base temporaire distincte. Cela ne constitue pas un audit de production.
