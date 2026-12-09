# Saisie vocale locale des formulaires

Dans une version éditable d’un formulaire, ouvrez **Saisie vocale** via le microphone. La langue proposée suit l’interface. Le sélecteur permet de choisir indépendamment العربية ou Français. Démarrez la capture, autorisez le microphone, puis arrêtez l’enregistrement. Relisez ou corrigez le résultat et confirmez son insertion. Le texte est ajouté au curseur ou à la fin du champ. Enregistrez ensuite le brouillon via le bouton du formulaire, ou validez le formulaire si la version est prête.

Le moteur de formulaires présente la dictée sur les champs texte et zones de texte autorisés. Les projections, identifiants, matrices, cellules de tableau et autres types conservent leurs commandes habituelles. La capture, la prévisualisation et l’annulation ne changent pas le formulaire. Après insertion, la sauvegarde automatique est suspendue jusqu’à l’enregistrement explicite du brouillon ou la validation. Les versions antérieures restent en lecture seule.

## Installation locale

Depuis la racine du dépôt, après l’installation habituelle de MASAR sous Windows x64 :

```powershell
.\.venv\Scripts\python.exe scripts/install_voice.py
powershell -ExecutionPolicy Bypass -File scripts/start-local.ps1 -AiMode local
```

L’installation télécharge uniquement le binaire public Windows de [whisper.cpp v1.8.3](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.8.3) et les poids multilingues [Whisper Small Q5_1](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small-q5_1.bin). Les SHA‑256 sont vérifiés. Le modèle de 190 Mo est installé dans `infrastructure/model_artifacts/voice`. Le Model Gateway Docker compile la même révision CPU et monte ce répertoire en lecture seule. Si les services tournent déjà avec un ancien code ou un autre mode, redémarrez l’API et la passerelle pour charger la version actuelle.

Ouvrez [MASAR en local](http://127.0.0.1:5173/). Le navigateur exige une origine sécurisée pour le microphone. Les adresses loopback utilisées par MASAR sont adaptées à l’essai local. `MASAR_VOICE_MAX_SECONDS` règle la limite de 1 à 60 secondes et doit être identique pour l’API et la passerelle. La dictée revient à la saisie manuelle en cas de modèle indisponible ou de mode IA démo.

## Circuit et autorisations

| Endpoint | Usage |
| --- | --- |
| `GET /api/v1/forms/voice/status` | Vérifie la session et annonce la disponibilité du moteur et la durée maximale. |
| `POST /api/v1/cases/{case_id}/forms/{form_id}/fields/{field_key}/transcription` | Reçoit le WAV brut. Vérifie CSRF, session et droit d’écriture du formulaire et du champ pour le cycle, l’étape et la version ciblés. Recontrôle l’autorisation avant le retour du résultat. |
| `GET /internal/models/voice/status` et `POST /internal/models/voice` | Utilisés par le backend avec la clé du service. Seuls l’audio et le choix de langue atteignent le moteur. |

Le navigateur produit un WAV PCM mono à 16 kHz et 16 bits grâce à AudioWorklet. Les deux services vérifient son format et bornent sa taille à environ 1,92 Mo pour 60 secondes. Le moteur lit le WAV sur son entrée standard et retourne le texte en mémoire. Il fonctionne sur CPU, sans accès à un fournisseur externe. L’audio n’est écrit ni sur disque, ni en base, ni dans les journaux. Un seul traitement CPU utilise la passerelle à la fois. Il est interrompu à la déconnexion ou après 100 secondes au maximum. Le brouillon dicté suit ensuite la politique de confidentialité des formulaires.

Le proxy Nginx transmet les flux de l’API sans fichiers temporaires. En développement, Vite refuse l’accès direct aux poids des modèles et aux répertoires de données privées.

Le moteur reçoit `ar` ou `fr` et transcrit sans demander de traduction. Ces langues ne sélectionnent pas un modèle propre à un dialecte. Le contrôle d’écriture peut signaler un résultat dont les lettres sont entièrement dans l’alphabet inattendu, mais ne mesure pas la fiabilité de la transcription. Les noms propres, chiffres, changements de langue et variantes tunisiennes nécessitent une relecture.

## Mesures sur la machine de développement

Whisper Small Q5_1 a traité des phrases synthétiques sous Windows sur un Intel Core i5‑12500H avec quatre fils CPU. Les temps comprennent un chargement du modèle par séquence. Les mesures ont été prises pendant les vérifications de développement.

| Échantillon synthétique | Audio | Temps mesuré | Mémoire maximale du processus | Résultat |
| --- | ---: | ---: | ---: | --- |
| Français, voix Hortense | 6,6 s | 10,8 s | 478 Mio | Phrase reproduite intégralement |
| Français, voix SIWIS | 3,0 s | 14,1 s | 476 Mio | « neuf heures » restitué sous la forme « 9h » |
| Arabe standard, voix Kareem | 6,4 s | 8,7 s | 478 Mio | Plusieurs mots reconnus, erreurs sur la fin |
| Formulation tunisienne, voix Kareem | 7,1 s | 10,9 s | 478 Mio | Contexte compris, plusieurs mots imprécis |

Whisper Base Q5_1 a aussi été essayé. Il utilise environ 212 Mio pour 60 Mo de poids et a introduit davantage d’erreurs sur ces deux phrases arabes. Ces échantillons comparent les deux variantes sur cette machine. Ils ne mesurent pas la qualité sur des voix humaines tunisiennes ou sur l’ensemble des accents francophones.

Sur un texte français synthétique de 60 secondes, Whisper Small a pris 31,5 secondes, dont environ 0,24 seconde pour le chargement du modèle. Le processus a atteint 522 Mio et cumulé environ 114 secondes CPU. Le texte de fin a été transcrit avec quelques substitutions, dont « l’horreur » pour « l’horaire ».

## Essais reproductibles

Pour exercer le vrai moteur dans les tests, renseignez `MASAR_TEST_VOICE_AR` et `MASAR_TEST_VOICE_FR` avec les chemins de deux WAV synthétiques canoniques de 16 kHz, mono, PCM 16 bits. Pour le test navigateur, choisissez une phrase française synthétique d’environ 5 à 7 secondes.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/test-backend.ps1
npm run test:e2e -- tests/e2e/voice-input.spec.ts
```

Les essais vérifient en particulier les permissions de modification, les formats, le silence, les limites de durée, la prévisualisation, la conservation du texte déjà saisi et l’absence de sauvegarde automatique après dictée. Les vérifications automatiques du vrai modèle sont ignorées lorsque les WAV d’essai ne sont pas fournis.

## Fichiers de l’incrément

| Partie | Fichiers |
| --- | --- |
| Roadmap et navigation | `src/features/child-journey/StageRoadmap.tsx`, `stage-roadmap.css`, `journey-workspace.css`, `ChildJourneyPage.tsx`, `AssignedChildrenJourneyOverview.tsx`, `AdministrationJourneyOverview.tsx`, `CaseJourneyRoadmap.tsx`, `JourneyStagePage.tsx`, `src/app/App.tsx` |
| Capture et éditeur | `public/voice-capture.js`, `src/services/voice.ts`, `src/components/forms/VoiceInputControl.tsx`, `voice-input.css`, `DynamicField.tsx`, `src/features/documents/Documents.tsx` |
| API et passerelle | `backend/documents/voice.py`, `backend/voice_audio.py`, `backend/case_management/__init__.py`, `backend/api/app.py`, `backend/ai_client.py`, `backend/config.py`, `backend/model_gateway/app.py`, `backend/model_gateway/voice.py` |
| Installation et configuration | `scripts/install_voice.py`, `backend/model_gateway/Dockerfile`, `docker-compose.yml`, `infrastructure/nginx.conf`, `.env.example`, `vite.config.ts` |
| Vérifications | `backend/tests/test_voice.py`, `tests/voice-input.test.tsx`, `tests/e2e/voice-input.spec.ts`, `tests/e2e/child-journey.spec.ts`, `tests/e2e/cdis-forms.spec.ts`, `tests/e2e/privacy-journey.spec.ts` |
| Documentation | `docs/VOICE_INPUT.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/DEPLOYMENT.md` |
