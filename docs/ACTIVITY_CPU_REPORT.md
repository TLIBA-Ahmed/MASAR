# MASAR — Qualification technique des fiches d’activité

## A. Version locale et migration

Exécution du 7 décembre 2026 sur `work/roadmap-voice-input`, à partir du commit `751d60f42e165bb3f16d0d7e347a78d261abf1df`. Les modifications sont dans le workspace et les migrations de recette sont additives. `030_activity_proposals` a été appliquée dans une base de test, puis vérifiée sur une restauration distincte. Le document d’ingénierie fourni a servi de référence technique. Aucun déploiement en production ni changement de la branche principale.

| Périmètre | Fichiers |
| --- | --- |
| Projections et droits serveur | `backend/api/app.py`, `backend/case_management/__init__.py`, `backend/authorization/__init__.py`, `backend/recommendations/activity_proposals.py`, `backend/db.py` |
| Inférence et file | `backend/model_gateway/activity_models.py`, `backend/model_gateway/app.py`, `backend/ai_client.py`, `backend/workers/activity_drafts.py`, `backend/workers/indexer.py`, `backend/config.py` |
| Interface | `src/features/recommendations/ActivityProposals.tsx` |
| Qualification | `scripts/install_kev_pilot.py`, `scripts/install_activity_model.py`, `scripts/download_model_ranges.py`, `scripts/activity_evaluation_data.py`, `scripts/evaluate_activity_models.py`, `scripts/train_kev_pilot.py`, `scripts/profile_activity_host.py` |
| Déploiement | `.env.example`, `docker-compose.yml`, `infrastructure/compose.offline.yml`, `infrastructure/kev-requirements-cp313.lock`, `scripts/offline_activity_bundle.py`, `docs/ACTIVITY_CPU_DEPLOYMENT.md`, `docs/IMPLEMENTATION_STATUS.md` |
| Tests | `backend/tests/test_activity_proposals.py`, `backend/tests/test_activity_benchmark.py`, `backend/tests/test_activity_models_live.py`, `backend/tests/test_privacy.py`, `backend/tests/test_business_and_retrieval.py`, `backend/tests/test_governorate_entry.py`, `backend/tests/test_forum.py`, `backend/tests/test_forum_attachments.py`, `backend/tests/test_journey.py`, `tests/stage-recommendations.test.tsx`, `tests/e2e/activity-proposals.spec.ts`, `tests/e2e/entry-helpers.ts`, `playwright.config.ts` |
| Mesures | `benchmarks/activity-host-local.json`, `benchmarks/activity-workflow-local.json`, `benchmarks/kev-pilot-results.json`, `benchmarks/kev-training-synthetic.json`, `benchmarks/kev-adaptation-results.json`, `benchmarks/gemma4-pilot-results.json` |

## B. KEV-0.8B

Le registre local vérifie 57 fichiers répartis entre le code officiel, le checkpoint `9a45d25eb2ab761841196625383fa1dff0e56c1e` et le backbone Qwen3.5-0.8B-Base `dc7cdfe2ee4154fa7e30f5b51ca41bfa40174e68`. Il inclut le LoRA d’origine, le pointer head et les fichiers de tokenisation. Le code de service et d’entraînement correspond à `0588f85f17efe63b02b759afce26e2a40e5fad52`. [Checkpoint et licence](https://huggingface.co/jaredpalmer/kev-0.8b/tree/9a45d25eb2ab761841196625383fa1dff0e56c1e) · [Code officiel](https://github.com/jaredpalmer/kev/tree/0588f85f17efe63b02b759afce26e2a40e5fad52)

Le lot d’évaluation comporte 72 entrées synthétiques structurées, réparties en 24 entraînement, 18 validation et 30 test. Les identifiants de groupe et les modèles de scénario sont isolés entre partitions. Les variantes sont le français, l’arabe standard et des formulations CDIS synthétiques. Les étiquettes proviennent de règles explicites et d’une option d’abstention. L’arabe tunisien validé, les jugements professionnels indépendants et les seuils institutionnels restent à fournir. Les seuils provisoires sont dans [la recette](ACTIVITY_CPU_DEPLOYMENT.md). La sélection automatique de KEV est conditionnée à un adaptateur dont les résultats professionnels sont rattachés à l’empreinte des poids et validés dans les deux langues.

Le checkpoint officiel a exécuté les 30 inférences sur CPU avec Python 3.13.7, PyTorch 2.8.0+cpu, Transformers 5.17.0 et PEFT 0.22.0. Le chargement a pris 133,091 s, avec un pic de 3 027,5 Mio dans l’arbre de processus. Les temps des inférences après chargement sont mesurés séparément. [Rapport d’inférence KEV](../benchmarks/kev-pilot-results.json) · [Versions du runtime](../infrastructure/kev-requirements-cp313.lock)

| Lot synthétique | Scénarios | Temps moyen | Précision@3 | NDCG@3 | Brier | Abstentions rappelées |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Français | 10 | 5,39 s | 0,333 | 1,00 | 0,123 | 2 sur 2 |
| Arabe standard | 10 | 4,79 s | 0,333 | 1,00 | 0,174 | 2 sur 2 |
| Formulations CDIS synthétiques | 10 | 4,86 s | 0,333 | 1,00 | 0,258 | 2 sur 2 |

Zéro identifiant invalide et zéro token inconnu dans ces entrées. L’accord des premiers choix est de 10 sur 10 dans chaque ensemble apparié. La précision@3 utilise le dénominateur 3 et le lot attribue une seule activité pertinente par scénario classable. Les faibles effectifs et la répétition des modèles de scénario limitent la portée des résultats. La calibration et le démarrage à froid sur Xeon restent à qualifier.

L’adaptation synthétique a repris les 372 tenseurs LoRA et le pointer head du checkpoint publié, avec 11,3 millions de paramètres entraînables et le backbone gelé. Elle a exécuté six étapes d’optimisation sur six enregistrements, zéro rejet ni troncature, en 97,15 s au total. Le pic de l’arbre de processus était de 3 639,6 Mio. Sur Windows, le lanceur remplace uniquement la mesure POSIX de mémoire et refuse l’usage du verrou POSIX de création de suites. La variante et ses empreintes sont enregistrées sous `06841c2d94ddf3ac6af8d570f4bfbc21d2690c6109f08f27e760e8162258b718`. [Mesures et empreintes de l’entraînement](../benchmarks/kev-training-synthetic.json)

Sur les mêmes 30 scénarios, l’adaptateur a conservé le classement et les six abstentions attendues. Le Brier était de 0,0030 en français, 0,0028 en arabe standard et 0,0091 pour les formulations CDIS synthétiques. Le chargement sur un poste déjà sollicité par les essais KEV a pris 29,69 s. Le pic de l’arbre de processus était de 3 513,2 Mio. La diminution du Brier sur ces petits scénarios ne démontre pas une calibration professionnelle. [Résultats de l’adaptateur](../benchmarks/kev-adaptation-results.json)

Le répertoire `.cache/masar-kev-linux-host-wheelhouse` contient séparément les 63 wheels Linux amd64 pour CPython 3.13, soit 354,5 Mo. Les dépendances déclarées dans leurs métadonnées sont satisfaites pour cette plateforme. Le SHA-256 de `wheelhouse.sha256` est `f61552b14e77b60eadf594b3332299293e41cb407e8f96b054b66a5d4480a901`. Le contrôle des wheels, le lot OCI et les essais KEV Windows constituent des vérifications distinctes.

## C. Gemma 4 E2B

La recette utilise `google/gemma-4-E2B-it-qat-q4_0-gguf`, révision `675cff42a74c774d6cb76f76d8eacb49b48c9b93`, avec llama.cpp `b12444` en CPU à quatre threads et un contexte de 4 096. Les essais utilisent trois activités distinctes du catalogue et deux langues. Le schéma exige l’identifiant exact de l’activité, la langue et des indices bornés. La fiche assemble les extraits retenus, les contraintes et la provenance. Une revue métier du résultat reste nécessaire avant expérimentation avec des professionnels. [Artefact et licence](https://huggingface.co/google/gemma-4-E2B-it-qat-q4_0-gguf/tree/675cff42a74c774d6cb76f76d8eacb49b48c9b93) · [llama.cpp épinglé](https://github.com/ggml-org/llama.cpp/tree/47fe1333180210d01b000f9da614ea272f2f04c3)

La commande vérifiée utilise la complétion avec les délimiteurs de tours Gemma, `--no-conversation`, une grammaire JSON et 96 jetons de sortie au maximum. Le service conserve la sélection validée et les extraits sources qui composent la fiche.

| Essai CPU | JSON valides et extraits dans l’ordre de la source | Durée par fiche | Pic RSS mesuré |
| --- | ---: | ---: | ---: |
| Français, ACT-001, ACT-006, ACT-012 | 3 sur 3 | 8,64 à 18,22 s | 2 606,8 Mio |
| Arabe, mêmes activités | 3 sur 3 | 8,23 à 9,36 s | 2 609,0 Mio |

llama.cpp a relevé 1,08 à 3,68 s pour le chargement et 4,22 à 6,02 s pour le décodage. Le test API avec le moteur de classement actuel a ensuite généré trois fiches par langue sur un dossier fictif, modifié des étapes, approuvé la fiche française, rejeté la fiche arabe, puis vérifié les trois versions et le contenu depuis une nouvelle session. Le même job est inaccessible au professionnel hors périmètre. [Échantillons et temps de Gemma](../benchmarks/gemma4-pilot-results.json)

## D. Machine et déploiement

Poste local Windows 11 AMD64, Intel Core i5-12500H, 12 cœurs et 16 threads, SSE4.2, AVX, AVX2, sans AVX-512F. La RAM totale est de 15,63 Gio. Le relevé pendant les tests indique 2,10 Gio disponibles et 483,72 Gio libres sur le volume du workspace. Docker Desktop expose un hôte Linux amd64 avec une limite de 7,573 Gio. Le relevé a mesuré FastAPI à 159,3 Mio RSS, le Gateway à 14,2 Mio RSS, le frontend Vite à 89,0 Mio RSS et le conteneur PostgreSQL à 791,1 Mio pendant les tests en cours. Ces mesures sont un instantané partagé de la machine locale. [Diagnostic reproductible](../benchmarks/activity-host-local.json) · [API de détection des instructions CPU](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-isprocessorfeaturepresent)

Une série PostgreSQL a ouvert 20 sessions distinctes d’un même professionnel fictif et exécuté des lectures mixtes. Les données détaillent l’ouverture du dossier, le parcours, l’espace de travail avec catalogue, les recommandations, les jobs et les fiches. Les ressources du processus de test incluent FastAPI exécuté dans le processus de test. Le démarrage offline, la sauvegarde, la restauration et le rollback par configuration sont décrits dans [la procédure](ACTIVITY_CPU_DEPLOYMENT.md). [Mesures de charge](../benchmarks/activity-workflow-local.json)

| Sessions actives | Erreurs HTTP | Médiane | P95 observé | Maximum | Pic RSS du processus de test |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 2,31 s | 39,84 s | 39,84 s | 176,9 Mio |
| 5 | 0 | 6,68 s | 87,97 s | 87,97 s | 181,3 Mio |
| 10 | 0 | 15,59 s | 87,95 s | 87,95 s | 195,7 Mio |
| 20 | 0 | 9,60 s | 54,79 s | 57,49 s | 209,6 Mio |

L’opération maximale de chaque série était l’ouverture de l’espace de travail qui contient le catalogue complet. Les mesures provenaient de lots courts sur un hôte partagé. Le scénario déterministe a classé et mis trois jobs en file en 4,55 s. Leur attente allait de 1,88 à 4,87 s et le traitement cumulé des jobs simulés était de 4,47 s. Dans les parcours navigateur Linux avec Gemma réel, Laya a classé une demande française et une demande arabe en 29,62 s et 26,35 s. Les premières fiches chronométrées ont pris 18,95 s en français et 16,16 s en arabe après vérification initiale des poids.

La recette Linux a démarré sans téléchargement d’image, avec des ensembles de volumes distincts. Sur une mesure sans appel lourd actif, les conteneurs utilisaient environ 124 Mio pour FastAPI, 33 Mio pour le Gateway, 54 Mio pour chacun des deux workers, 13 Mio pour le frontend et 266 Mio pour PostgreSQL. Les budgets du conteneur et les pics de l’inférence sont distincts de ces valeurs au repos. Le pool applicatif est borné à 12 connexions avec la configuration de départ. Le Gateway ne traite qu’une inférence à la fois et réserve le prochain créneau aux demandes interactives en attente.

Le lot local de 7,10 Go se trouve dans `.cache/masar-activity-cpu-release`. Il contient quatre images `linux/amd64`, les poids et le registre SHA-256, la configuration hors ligne et la liste des dépendances des deux images Python. Les images importées correspondent aux conteneurs de recette. Le SHA-256 du manifeste est `4318dcf46c9da724c7c7541e1c07e62a1cf0c76c00f0bbdd21216bf20b74e20e`.

Les essais Docker ont identifié un double appel de projection de confidentialité de l’espace de travail, une contention CPU pendant l’indexation et un délai de génération trop court pour un montage Windows. Le point de sortie HTTP applique la projection une fois à la réponse combinée. Le Gateway vérifie au démarrage les empreintes des artefacts utilisés par les fiches quand le mode Gemma est actif. Cette vérification a pris 15,29 s sur le volume Docker local de la recette. Elle conserve le chargement des modèles à la demande. Les brouillons anticipés sollicitent le créneau CPU seulement lorsqu’il est libre et aucune demande interactive n’attend.

Le retour au moteur historique a conservé les trois décisions approuvées ou rejetées dans PostgreSQL, contrôlées avant et après l’arrêt du worker de fiches. Lors du redémarrage après suspension du poste, le contrôle de santé de l’API a expiré. La relecture des poids avant la reprise de Gemma a duré environ 46 minutes dans ce démarrage dégradé. PostgreSQL et le Gateway ont ensuite répondu à des contrôles directs alors que les contrôles Docker de 3 s et 5 s expiraient toujours. Les durées des contrôles de santé et les délais de démarrage sont désormais configurables.

## E. Autorisation et confidentialité

Les tests ciblés exercent le refus avec un acteur hors périmètre, une fiche demandée depuis un autre dossier et un scope révoqué. Le worker recontrôle l’autorisation avant et après inférence. Les versions approuvées sont conservées après invalidation du contexte, et le scénario vérifie que les plans officiels restent indépendants. Les requêtes modèle excluent l’identité civile et les récits. Le Gateway transmet un contexte JSON borné à des processus locaux dont l’environnement est filtré et les journaux enregistrent les métadonnées d’inférence. La file a un seul bail actif et des reprises limitées.

Dans la pile Docker de recette, le réseau inference porte `Internal=true` et `masar_app` et `masar_indexer` ont tous les deux `rolsuper=false` et `rolbypassrls=false`. Pour les fiches V2, le score du moteur historique reste issu de Laya. Le contenu explicatif s’appuie sur la source du catalogue et la fiche Gemma. Le second appel synchrone à Qwen reste réservé au parcours historique afin de réduire la latence du nouveau flux.

## F. Commandes et résultats vérifiés

| Commande | Résultat local |
| --- | --- |
| `npm run lint` | Réussi |
| `npm test` | 87 tests dans 12 fichiers en 17,09 s à la relance. Un premier passage lancé en même temps que la compilation avait atteint le délai de 5 s sur le test de recherche. |
| `npm run build` | Réussi en 24,35 s pour Vite, avertissement de taille de chunk existant |
| `python -X utf8 -m pytest backend/tests/test_activity_proposals.py backend/tests/test_activity_models_live.py -q --tb=short` | 5 réussis, 2 essais réels opt-in non activés sur cette exécution, 78,24 s |
| `python -X utf8 -m pytest backend/tests/test_activity_benchmark.py backend/tests/test_activity_proposals.py -q --tb=short` avec sortie de mesure activée | 6 réussis en 448,21 s |
| Ajout de `backend/tests/test_ai_boundaries.py` au test précédent | 17 réussis, durée murale de 6 h 08 incluant la suspension du poste |
| `python -m scripts.install_kev_pilot` | Poids et sources vérifiés, registre pilote écrit |
| `uv pip check --python .cache/kev-venv/Scripts/python.exe` | 64 paquets compatibles dans l’environnement Windows isolé |
| `py -3.13 -m pip download --no-deps --only-binary=:all:` avec les tags Linux amd64 et le verrou de versions, puis contrôle du manifeste et des métadonnées | 63 wheels récupérées. SHA-256 du PyTorch CPU officiel, des 63 fichiers et des dépendances déclarées vérifiés. |
| `python -m scripts.evaluate_activity_models kev --output benchmarks/kev-pilot-results.json` dans l’environnement KEV | 30 inférences CPU valides, 283,63 s |
| `python -m scripts.train_kev_pilot --output .cache/kev-synthetic-20261207 --max-steps 6` dans l’environnement KEV | LoRA et pointer head enregistrés, 97,15 s et six étapes d’optimisation |
| `python -m scripts.evaluate_activity_models kev --adapter .cache/kev-synthetic-20261207 --output benchmarks/kev-adaptation-results.json` | 30 inférences CPU valides, 172,44 s |
| `python -m scripts.evaluate_activity_models gemma4 --output benchmarks/gemma4-pilot-results.json` | 6 inférences CPU, 6 JSON valides, environ 65 s cumulées |
| `python -X utf8 -m pytest backend/tests/test_activity_models_live.py -q --tb=short` avec `MASAR_REAL_ACTIVITY_GATEWAY` sur loopback | 2 scénarios API avec Gemma réel réussis, 346,69 s puis 396,66 s sur la version finale |
| `python -X utf8 -m pytest backend/tests/test_activity_proposals.py -q --tb=short` | 6 tests réussis, 122,80 s, dont la priorité du Gateway |
| `pytest backend/tests/test_privacy.py -q --tb=short` | 10 réussis, une assertion historique devenue inapplicable après l’ajout d’un deuxième groupe autorisé à Siliana |
| `pytest backend/tests/test_privacy.py::test_exports_print_and_cached_case_urls_recheck_current_rights backend/tests/test_activity_proposals.py -q --tb=short` après correction de cette assertion | 7 réussis, 236,19 s |
| `npm run test:e2e -- tests/e2e/activity-proposals.spec.ts` avec la pile de recette et `MASAR_ACTIVITY_EXPECT_REAL=1` | 2 parcours navigateur avec Gemma réel, 6,8 min au total |
| `python -m scripts.evaluate_activity_models export-kev --output .cache/masar-kev-labels.jsonl` | 24 requêtes supervisées, dont six abstentions |
| `prepare-kev`, puis `export-kev --annotations` sur le JSONL généré et contrôle de `metrics` | 72 exemples relus, 24 exports d’entraînement, calcul du NDCG avec pertinence graduée vérifié en 2,60 s |
| `docker compose --profile fullstack --profile activity-drafts --profile maintenance -f docker-compose.yml -f infrastructure/compose.offline.yml config --profiles` | 3 profils affichés, configuration résolue |
| `docker compose … --profile maintenance run --rm migrate` et `pg_restore --exit-on-error` sur une autre base de recette | Migration `030_activity_proposals` présente dans la base restaurée |
| `python -m scripts.offline_activity_bundle assemble .cache/masar-activity-cpu-release --source-tag recipe --include-kev-pilot` | Lot Linux CPU scellé avec les artefacts pilotes KEV |
| `offline_activity_bundle.py load … --approved-sha256 …` et contrôle des identifiants OCI des conteneurs | 134 fichiers vérifiés, quatre images chargées et quatre identifiants concordants |
| `pytest backend/tests -q --tb=short`, première série | 124 réussis, 22 échecs, 26 erreurs de préparation et 3 ignorés, en 8 h 22 incluant les suspensions. L’ancienne base locale est entrée en récupération. Plusieurs assertions utilisaient encore le périmètre d’avant l’ajout des 100 dossiers et du groupe de Siliana. |
| Relance des tests de périmètre et de révocation sur un PostgreSQL temporaire, puis essai KEV dans `docker run --network none --memory 5g` | Aucun résultat final au dernier contrôle. Docker répondait à `version`. La relance de l’API, `ps` et le démarrage du conteneur KEV restaient sans réponse. |
| Assertions RLS via `psql -v ON_ERROR_STOP=1` dans une transaction annulée sur la base de recette | 107 dossiers visibles dans le seul centre Siliana. Forum encore accessible avec une affectation valide après révocation du groupe A, puis aucun accès après révocation des autres affectations de groupe et de dossier. |
| `git -c core.whitespace=cr-at-eol diff --check` et `python -m compileall -q backend scripts database/migrations` | Réussis |

## G. Recette ministérielle

Les essais locaux sont effectués sur des dossiers fictifs. La cible doit encore confirmer le jeu d’instructions Xeon, la capacité RAM et CPU, les latences, le nombre d’utilisateurs simultanés et l’installation isolée avec le lot retenu. Les annotations bilingues professionnelles, les formulations tunisiennes validées, la revue humaine des fiches et les décisions institutionnelles restent nécessaires pour valider l’usage. Les 300 comptes enregistrés constituent une capacité administrative à distinguer de la concurrence effectivement mesurée.

La recette locale initiale a réussi le parcours de l’étape 3. La relance complète de la pile avec les nouvelles durées de santé, l’essai KEV Linux et la validation de la suite backend globale restent ouverts. Après la seconde récupération PostgreSQL, une mesure dans la VM Docker Desktop a relevé une charge instantanée de 111,45 à une minute, avec 126 tâches exécutables sur 16 processeurs logiques. Le serveur Docker a continué à répondre pour sa version alors que des commandes de conteneurs étaient bloquées.
