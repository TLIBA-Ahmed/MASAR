# Recette locale CPU des fiches d’activité MASAR

Le périmètre initial est une VM Linux amd64 d’environ 16 Gio sur site, avec données fictives. Utiliser le catalogue existant, PostgreSQL avec pgvector et les rôles applicatifs restreints. Le Model Gateway et les travailleurs restent sur les réseaux Docker internes. L’accès de recette au frontend se fait depuis `127.0.0.1` sur le port configuré. La VM cible et les seuils métier font l’objet de la recette décrite ci-dessous.

## Préparation des artefacts sur un poste autorisé

Prérequis de recette. Docker Engine, Compose ≥ 2.24.4 pour `!override`, Python ≥ 3.12 pour la vérification et un espace de staging d’au moins 25 Gio. Prévoir l’architecture amd64 au moment de construire les images et vérifier le support AVX2 de la VM avant de retenir ce binaire llama.cpp. `scripts/profile_activity_host.py` relève les capacités et la mémoire réellement exposées. Le budget de départ attribue 6 Gio au Gateway avec un seul travail IA simultané, 1,5 Gio à PostgreSQL, 512 Mio chacun à FastAPI, à l’indexeur et au travailleur de fiches. Prévoir le frontend, l’OS et son cache disque dans la marge restante. Toutes ces limites restent à éprouver sur la cible.

| Composant | Version ou révision attendue | Licence |
| --- | --- | --- |
| Gemma texte E2B QAT Q4_0 | `675cff42a74c774d6cb76f76d8eacb49b48c9b93`, `gemma-4-E2B_q4_0-it.gguf`, 3 349 516 256 octets | Apache-2.0 |
| llama.cpp | `b12444`, `47fe1333180210d01b000f9da614ea272f2f04c3`, construction Linux sans CUDA | MIT |
| KEV checkpoint et pointer head | `jaredpalmer/kev-0.8b` à `9a45d25eb2ab761841196625383fa1dff0e56c1e` | Apache-2.0 |
| Code KEV de service et d’entraînement | `0588f85f17efe63b02b759afce26e2a40e5fad52` | Apache-2.0 |
| Qwen backbone KEV | `Qwen/Qwen3.5-0.8B-Base` à `dc7cdfe2ee4154fa7e30f5b51ca41bfa40174e68` | Apache-2.0 |
| PostgreSQL et moteurs historiques | Image PostgreSQL actuelle et fichier `infrastructure/model_artifacts/registry.json` | Voir licences de l’image et du registre |

Conserver la carte et la licence Gemma avec les artefacts approuvés. Le SHA-256 du GGUF est `fa401b55b07ee70a54c6dae3903c783a6e65064312529ea57175cb5f8dec6634`. Le checkpoint KEV LoRA est `9b908623acb162118575f4e7a94524f9c139c335be4bfb74d6cfceca01e1885a`. Le pointer head est `f400bd12802b2b105ae45d6b03774a158a3db4fccff42413734ddca2e5c920b6` et le shard Qwen est `c2b1e5a17d9c1e27685d92ed9b382911ebb99955ecd89052d1721241adfbab6c`. Le registre produit par l’installateur vérifie également les fichiers de configuration, de tokenisation et de code par fichier. [Gemma GGUF](https://huggingface.co/google/gemma-4-E2B-it-qat-q4_0-gguf/tree/675cff42a74c774d6cb76f76d8eacb49b48c9b93) · [llama.cpp](https://github.com/ggml-org/llama.cpp/tree/47fe1333180210d01b000f9da614ea272f2f04c3) · [KEV](https://huggingface.co/jaredpalmer/kev-0.8b/tree/9a45d25eb2ab761841196625383fa1dff0e56c1e) · [Qwen](https://huggingface.co/Qwen/Qwen3.5-0.8B-Base/tree/dc7cdfe2ee4154fa7e30f5b51ca41bfa40174e68)

```sh
python -m scripts.install_activity_model --resume-http
python -m scripts.install_kev_pilot
docker compose --profile fullstack build api model-gateway frontend
python -m scripts.evaluate_activity_models gemma4 --output benchmarks/gemma4-pilot-results.json
python -m scripts.offline_activity_bundle assemble /staging/masar-activity-cpu
```

L’assemblage inclut les images OCI, le manifeste de contrôle, la liste exacte des paquets Python par image, le Compose, le GGUF et les artefacts de l’ancien moteur. `--include-kev-pilot` ajoute les poids d’expérimentation et [les dépendances Python KEV épinglées](../infrastructure/kev-requirements-cp313.lock). La configuration d’exploitation conserve `RECOMMENDATION_RANKER=existing` jusqu’à la validation des deux langues.

Pour réserver un environnement KEV hors ligne au sein du Gateway, préparer les wheels sur un poste Linux amd64 comparable avec `python3.13 -m pip download --only-binary=:all: --dest wheelhouse -r infrastructure/kev-requirements-cp313.lock`. Empreinter la totalité des wheels avec `sha256sum wheelhouse/*.whl > wheelhouse.sha256`. Vérifier cet inventaire sur le poste de construction isolé. Étendre l’image Gateway approuvée en installant les wheels locales dans un environnement `/opt/masar-kev` avec `python3.13 -m venv /opt/masar-kev`, puis `/opt/masar-kev/bin/pip install --no-index --no-deps /wheelhouse/*.whl` et `/opt/masar-kev/bin/pip check`. Exécuter une inférence pilote dans l’image, puis pointer `MASAR_KEV_PYTHON` vers `/opt/masar-kev/bin/python`. Les empreintes PyTorch des wheels CPU Windows et Linux sont dans le fichier de dépendances. [Index des wheels CPU PyTorch](https://download.pytorch.org/whl/cpu/torch/)

Pour préparer une tentative d’adaptation sur données fictives, exécuter dans l’environnement KEV les commandes suivantes. Les échantillons locaux servent à contrôler les entrées, la séparation des scénarios, la validité de la sortie et le calcul des métriques. Le checkpoint expérimental et son manifeste sont écrits dans un répertoire distinct.

```sh
python -m scripts.evaluate_activity_models prepare-kev --output .cache/kev-pairs.jsonl
python -m scripts.evaluate_activity_models kev --output benchmarks/kev-pilot-results.json
python -m scripts.train_kev_pilot --output .cache/kev-synthetic-v1 --max-steps 6
python -m scripts.evaluate_activity_models kev --adapter .cache/kev-synthetic-v1 --output benchmarks/kev-adaptation-results.json
```

Un lot professionnel doit fournir la provenance de la revue, les groupes de partition stables, le classement de pertinence et les décisions d’abstention, avec séparation des dossiers. Le JSONL accepté par `--annotations` reprend les champs de `prepare-kev`. Ajouter `review_ref` comme référence opaque de la revue et `relevance` comme dictionnaire des identifiants candidats, chacun noté de 0 à 3. `label` désigne le premier choix ou `insufficient` si toutes les notes valent 0. KEV s’entraîne sur ce choix de référence. L’évaluation utilise toutes les notes pour Precision@3 et NDCG@3 lorsqu’elles sont renseignées. Elle compare les variantes appariées qui ont les mêmes identifiants candidats. Le rapport consigne l’empreinte SHA-256 du lot fourni et le nombre de références de revue.

Renseigner séparément `fr`, `ar-standard`, les formulations CDIS et, après revue, une variante telle que `ar-tn`. Piloter avec des seuils à faire confirmer, par exemple NDCG@3 ≥ 0,75 pour chaque langue, accord du premier choix ≥ 0,80 sur les paires, zéro identifiant hors liste et rappel d’abstention ≥ 0,90 sur les cas insuffisants avec effectifs documentés. Mesurer la calibration sur un lot assez grand et distinct. La publication de l’adaptateur exige des résultats professionnels contrôlés, attachés au hash exact des poids, avec manuel de revue. Les métriques du lot synthétique restent exploratoires.

## Démarrer sur la VM de recette isolée

Transférer le répertoire vérifié et communiquer le SHA-256 du manifeste par le canal d’approbation interne. Depuis le répertoire du lot, vérifier le script local via le manifeste avant son exécution. Installer Docker et Compose en amont via la chaîne logicielle du ministère. Stocker `/etc/masar/recipe.env` hors du lot et des sauvegardes partagées, avec permissions `0600`. Générer des valeurs uniques pour `POSTGRES_PASSWORD`, `POSTGRES_APP_PASSWORD`, `POSTGRES_WORKER_PASSWORD`, `SESSION_SECRET` et `MODEL_GATEWAY_TOKEN`. Conserver `IDENTITY_MODE=demo`, `ACTIVITY_PREGENERATION_ENABLED=false`, `AI_MODE=local`, `ACTIVITY_DRAFT_MODEL=gemma4`, `RECOMMENDATION_RANKER=existing` et `MODEL_GATEWAY_MEMORY=6g` pour la recette avec Gemma.

```sh
sha256sum bundle-manifest.json
# Comparer le manifeste et le script au lot approuvé avant l’import.
python3 scripts/offline_activity_bundle.py load . --approved-sha256 "$MASAR_APPROVED_BUNDLE_SHA256"
dc() { docker compose --env-file /etc/masar/recipe.env -p masar-recette \
    -f docker-compose.yml -f infrastructure/compose.offline.yml "$@"; }
dc --profile fullstack --profile activity-drafts --profile maintenance config --services
dc up -d --pull never --wait db
dc --profile maintenance run --rm migrate
dc --profile fullstack --profile activity-drafts up -d --no-build --pull never --wait --wait-timeout 1500
dc ps
curl --fail http://127.0.0.1:5180/api/v1/health
dc exec -T model-gateway python -c 'import os,urllib.request; request=urllib.request.Request("http://127.0.0.1:8001/internal/models/status",headers={"X-Model-Key":os.environ["MODEL_GATEWAY_TOKEN"]}); print(urllib.request.urlopen(request,timeout=120).read().decode())'
docker stats --no-stream
```

`Gemma 4` reçoit uniquement l’identifiant de l’activité, la langue, les compétences confirmées et jusqu’à huit extraits autorisés. Le runtime b12444 produit une sélection sous schéma JSON, avec un contexte de 4 096, CPU uniquement et quatre threads initiaux. Le serveur compose la fiche traçable depuis les extraits et autres champs du catalogue. L’écran permet une décision humaine motivée et conserve les versions PostgreSQL. Le mode `gemma4` est explicite. Le délai initial `GEMMA_CPU_TIMEOUT_SECONDS` est de 100 s et la tentative de correction JSON est limitée à 40 s pour préserver le bail. Les timeouts et les échecs peuvent être diagnostiqués via l’état des jobs sans exposer les prompts.

Au démarrage, le Gateway vérifie les empreintes de plusieurs gigaoctets avant d’ouvrir son port interne. La période de démarrage `MASAR_GATEWAY_START_PERIOD` vaut `1200s` et celle de l’API `MASAR_API_START_PERIOD` vaut `180s`. Les contrôles Docker de PostgreSQL, FastAPI et du Gateway disposent de `MASAR_HEALTHCHECK_TIMEOUT`, fixé à `20s`. Mesurer le délai à froid sur le stockage cible. Si le contrôle expire, vérifier la progression de la lecture des artefacts, les erreurs de vérification et les journaux PostgreSQL avant de relancer un conteneur. Ajuster ensemble la période de démarrage et `--wait-timeout` si le stockage nécessite davantage de temps.

La file accepte jusqu’à 24 jobs actifs, reprend un bail expiré de trois minutes et borne le nombre de tentatives. L’ouverture d’un job et chaque revue recontrôlent le dossier, la session, les affectations, les sources et l’actualité du contexte. Utiliser `ACTIVITY_PREGENERATION_CASES` comme liste de dossiers fictifs et `ACTIVITY_PREGENERATION_WINDOW` en heure de Tunis pour une recette explicite de pré-génération. Le planificateur accepte les jobs de faible priorité dans cette fenêtre et traite les demandes interactives en premier. Le Gateway privilégie les demandes interactives en attente et l’indexeur reporte les passages lorsque le créneau CPU est occupé. Les jobs anticipés exigent un KEV validé en mode local, un classement non abstentionniste et des droits de l’auteur toujours actifs. Les fiches approuvées et leurs historiques restent persistants après un changement de version du catalogue.

## Sauvegarde et retour au moteur courant

Sauvegarder la base, les rôles de la base et le volume privé sous contrôle d’accès. Répéter la restauration sur une autre VM ou un autre projet Compose avec ses propres volumes. Mettre l’application en maintenance pendant l’instantané cohérent et conserver les sauvegardes dans un emplacement interne approuvé.

```sh
dc stop frontend api worker activity-drafts
dc exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > masar.pgcustom
dc exec -T db sh -c 'pg_dumpall -U "$POSTGRES_USER" --roles-only --no-role-passwords' > masar-roles.sql
dc --profile fullstack --profile activity-drafts run --rm --no-deps --entrypoint tar api -C /app/.local-data/private -cf - . > masar-private.tar
dc --profile fullstack --profile activity-drafts up -d --no-build --pull never --wait --wait-timeout 1500
```

Restaurer les données dans une base de recette vide avec les rôles `masar_app` et `masar_indexer` provisionnés et les secrets du nouvel environnement. Vérifier le contenu du tar et le restaurer dans le volume privé de la nouvelle recette. La restauration PostgreSQL utilise `pg_restore --exit-on-error` avec le compte de migration. Tester les droits, l’ouverture d’une version approuvée et le redémarrage du worker avant de considérer la restauration vérifiée.

Pour revenir au moteur actuel, définir `RECOMMENDATION_RANKER=existing`, `ACTIVITY_DRAFT_MODEL=disabled` et `ACTIVITY_PREGENERATION_ENABLED=false`. Arrêter `activity-drafts`, recréer l’API et le Gateway si leurs variables ou images ont changé. Garder la migration `030_activity_proposals` et les volumes. Pour une restauration complète disposer du précédent lot OCI et de la sauvegarde cohérente, puis rejouer la procédure sur des volumes distincts.

## Recette préalablement à une décision institutionnelle

1. Relever CPU, AVX/AVX2, RAM, swap, stockage et profil mémoire de chaque conteneur avant et pendant une inférence. Examiner les événements système d’OOM. Relever le temps de chargement et le temps par fiche dans les résultats des modèles. Vérifier le budget avec un seul worker et les modèles chargés à la demande. Tester une fenêtre de 4K avant de l’étendre.
2. Importer le lot sans Internet et démarrer l’ensemble. Tester les modes local, manuel et démonstration avec leurs libellés, le rollback, un arrêt du worker en cours de job et la reprise après le bail. Couper la liaison sortante à la VM et rejouer un job réel.
3. Pour chaque langue, parcourir un dossier fictif de réhabilitation avec objectifs confirmés, demander jusqu’à trois fiches, modifier des étapes, approuver ou rejeter puis rouvrir le dossier. Rejouer avec un accès révoqué et avec l’identifiant de job d’un autre dossier. Contrôler l’origine des données dans la fiche et la séparation de la décision de planification.
4. Mesurer avec 1, 5, 10 et 20 utilisateurs actifs séparément. Relever p50/p95, erreurs HTTP, file, taux de cache, temps PostgreSQL et consommation de chaque service. Mélanger lecture du parcours, dossier, catalogue, recommandations et fiche avec un seul flux de génération. Les 300 comptes enregistrés constituent une hypothèse administrative. Définir le débit et la concurrence admissibles à partir de la mesure sur la VM cible.
