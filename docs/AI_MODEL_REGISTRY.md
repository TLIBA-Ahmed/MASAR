# Registre des modèles locaux

Les artefacts installés, empreintes, licences, révisions et statuts sont dans `infrastructure/model_artifacts/registry.json`, également enregistrés dans PostgreSQL par `python -m backend.register_models`. Les poids ne sont pas embarqués dans le frontend ni versionnés dans les sources.

| Fournisseur | Artefact épinglé | Runtime testé | Licence |
| --- | --- | --- | --- |
| SystemOneProvider | convaiinnovations/laya-multilingual @ 92d22143468d8af669dc1a5a0480a2b21b4fe56e | Laya 0.3.9 / PyTorch 2.10 CPU FP32, 322 M annoncés par l'auteur | Apache-2.0 |
| SLMProvider | unsloth/Qwen3-0.6B-GGUF @ 50968a4468ef4233ed78cd7c3de230dd1d61a56b, Q4_K_M | llama.cpp b12444 / llama-completion, CPU, 2048 tokens | Apache-2.0 |
| EmbeddingProvider | intfloat/multilingual-e5-small @ 614241f622f53c4eeff9890bdc4f31cfecc418b3 | ONNX Runtime 1.24.4, graphe INT8, CPUExecutionProvider, 384 dimensions | MIT |
| RerankerProvider | Non installé | Reporté selon mémoire disponible | À vérifier avant tout import |

Laya est discriminatif et non génératif ; ce n'est pas JEPA. Ses classifications portent seulement sur requêtes, preuves et ressources. Le checkpoint installé est multilingue. L'export ONNX anglophone cité dans certaines documentations n'a pas été substitué à ce checkpoint. Le runtime PyTorch CPU a été retenu et mesuré.

Le dépôt officiel Qwen3-0.6B-GGUF vérifié ne proposait que Q8_0 lors de l'inspection. L'artefact Q4_K_M provient donc du dépôt Unsloth, avec révision et SHA256 vérifiés, et non d'une prétendue quantification Q4 officielle. Le modèle de base est Qwen/Qwen3-0.6B. Le choix 0.6B tient à la mémoire réellement disponible.

Le prompt `grounded-extractive-v2` est partagé par la gateway et le registre PostgreSQL. Après un ajout factuel observé dans un essai, le SLM est limité à des extraits exacts et cités par une grammaire JSON ; la reformulation libre n'est pas déclarée validée. Le code, les prompts et les poids ne sont pas entraînés sur les dossiers. Les mesures Windows et les essais Linux Docker sont conservés séparément.

E5 utilise `query: ` et `passage: ` dans les deux langues, pooling moyen masqué et normalisation L2. La dimension est vérifiée avant écriture pgvector. Le nom d'export AVX512-VNNI n'est pas une affirmation que ce processeur possède AVX512 : ONNX Runtime exécute les kernels CPU compatibles, et les inférences ont été mesurées sur cet i5.

Le script d'installation ne lit aucune donnée métier. Il télécharge uniquement les révisions publiques épinglées, contrôle les SHA256 LFS quand disponibles et conserve les empreintes locales. Le correctif de compatibilité du tokenizer effectué par Laya est documenté comme configuration dérivée, avec empreinte distincte des poids. La gateway recontrôle les fichiers avant utilisation et ne télécharge rien pendant l'inférence.

`scripts/model-control.py` désactive un modèle ou restaure un manifeste local ; les poids doivent encore correspondre aux empreintes. Une réactivation exige vérification et benchmarks. Aucune mise à jour automatique de poids ni entraînement sur dossiers.

Sources primaires vérifiées : [Laya, code et licence](https://github.com/LeonaDavinci/laya-system-one), [checkpoint multilingue](https://huggingface.co/convaiinnovations/laya-multilingual), [E5](https://huggingface.co/intfloat/multilingual-e5-small), [Qwen officiel](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF), [quantification Unsloth](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF), [llama.cpp b12444](https://github.com/ggml-org/llama.cpp/releases/tag/b12444).

## Qualification des fournisseurs d?activit?

| Modèle | Révision et artefacts | État local |
| --- | --- | --- |
| Laya multilingue | `92d22143468d8af669dc1a5a0480a2b21b4fe56e` | Inscrit au registre CPU existant |
| Qwen3 0.6B Q4_K_M | `50968a4468ef4233ed78cd7c3de230dd1d61a56b` | Inscrit au registre CPU existant |
| E5 multilingue | `614241f622f53c4eeff9890bdc4f31cfecc418b3` | Inscrit au registre CPU existant |
| KEV-0.8B | `9a45d25eb2ab761841196625383fa1dff0e56c1e`, code `0588f85f17efe63b02b759afce26e2a40e5fad52`, base Qwen3.5 `dc7cdfe2ee4154fa7e30f5b51ca41bfa40174e68` | PILOT et indisponible pour les recommandations bilingues |
| Gemma 4 E2B QAT Q4_0 | `675cff42a74c774d6cb76f76d8eacb49b48c9b93`, GGUF texte `gemma-4-E2B_q4_0-it.gguf` | Fournisseur pilote. Le téléchargement et l’essai sont séparés. |
| llama.cpp | `b12444`, commit `47fe1333180210d01b000f9da614ea272f2f04c3` | Runtime CPU épinglé |

KEV et sa base sont sous Apache 2.0. L’adaptateur publié couvre l’anglais. Le code upstream expose une exécution CPU et une reprise LoRA et pointer head à partir d’un checkpoint avec `--init_from`. Le modèle bilingue de MASAR doit être obtenu et mesuré séparément. La version de Transformers du gateway actuel est 5.5.0, tandis que le dépôt KEV épinglé demande au moins 5.17. Sa dépendance Torch est bornée sous 2.9 et le gateway actuel utilise 2.10. La qualification KEV demande donc un environnement d’évaluation CPU séparé et compatible. [Fiche KEV](https://huggingface.co/jaredpalmer/kev-0.8b) · [Code KEV épinglé](https://github.com/jaredpalmer/kev/tree/0588f85f17efe63b02b759afce26e2a40e5fad52)

Gemma est sous Apache 2.0 pour la révision retenue. Le fichier texte de 3 349 516 256 octets est vérifié avec SHA-256 `fa401b55b07ee70a54c6dae3903c783a6e65064312529ea57175cb5f8dec6634`. La génération JSON contrainte utilise le format officiel des tours E2B, un contexte de 4 096 tokens et `-ngl 0`. Le mode de raisonnement est désactivé pour la sélection d’extraits. [Artefact officiel épinglé](https://huggingface.co/google/gemma-4-E2B-it-qat-q4_0-gguf/tree/675cff42a74c774d6cb76f76d8eacb49b48c9b93) · [Format Gemma 4 E2B](https://gemma.ai/get-started/capabilities/thinking/)

## Évaluation et adaptation

L’installateur explicite télécharge le GGUF public et compare son empreinte. Le service vérifie de nouveau les empreintes avant d’ouvrir les poids. Le script d’évaluation utilise uniquement les exemples synthétiques fournis ou des annotations locales dépourvues de données personnelles. La partition est contrôlée par identifiant synthétique, y compris entre les langues. Les labels représentent un jugement de pertinence ou une abstention, indépendamment des activités déjà réalisées.

Le téléchargement est resté incomplet sur l’hôte de développement. L’option `--resume-http` reprend le fichier partiel avec curl. Le gateway signale le modèle indisponible jusqu’à présence du fichier intégral et vérification de son empreinte.

```powershell
.\.venv\Scripts\python.exe -m scripts.install_activity_model
.\.venv\Scripts\python.exe -m scripts.evaluate_activity_models gemma4 --output benchmarks/gemma4-pilot-results.json
.\.venv\Scripts\python.exe -m scripts.evaluate_activity_models export-kev --output .tmp/kev-training.synthetic.jsonl
.\.venv\Scripts\python.exe -m scripts.evaluate_activity_models kev --output benchmarks/kev-pilot-results.json
```

Pour adapter KEV, conserver la base gelée et préparer la reprise LoRA et pointer head suivant `kev.train --init_from` du dépôt épinglé. Utiliser le format JSONL exporté, avec un corpus professionnel séparé et une partition de test tenue à l’écart. Conserver la provenance et les SHA-256 des fichiers du code, de la base, du tokenizer et de l’adaptateur. L’évaluateur expose P@3, NDCG@3, score de Brier, abstention, temps total et pic RSS par langue. Les quelques exemples livrés permettent de vérifier le circuit de mesure. Les seuils et la validation par langue relèvent d’une évaluation professionnelle.

Le fournisseur KEV lit l’entrée locale `kev` de `infrastructure/model_artifacts/registry.json`. L’entrée doit référencer le code et l’adaptateur vérifiés sous `code/kev` et `adapter`, ainsi que la base épinglée dans le cache hors ligne `hf`. Les champs `revision`, `code_revision`, `base_revision`, `adapter_revision`, `files` et `bilingual_validation` identifient le lot. La validation de service est liée à la révision de l’adaptateur et aux résultats approuvés en AR et FR. Le checkpoint anglais peut être utilisé uniquement par l’évaluateur hors ligne.

Configurer `MASAR_KEV_PYTHON` avec le chemin absolu de l’interpréteur CPU compatible si les dépendances de KEV demandent un environnement distinct. Lui fournir les dépendances KEV de la révision épinglée. Le gateway utilise cet interpréteur uniquement pour son sous-processus KEV hors ligne.

La [mesure du workflow en mode démo](../benchmarks/activity-workflow-demo.json) inclut la mise en file, l’attente, la préparation des trois fiches et leur lecture concurrente. Une session synthétique est utilisée pour toutes les requêtes. La mémoire mesurée couvre le processus de test et ses descendants. PostgreSQL et le navigateur ne sont pas inclus dans ce chiffre.

```powershell
$env:MASAR_ACTIVITY_BENCHMARK_OUTPUT = 'benchmarks/activity-workflow-demo.json'
.\.venv\Scripts\python.exe -m pytest -q backend/tests/test_activity_benchmark.py
```
