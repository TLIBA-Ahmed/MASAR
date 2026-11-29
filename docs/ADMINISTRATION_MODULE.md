# Administration et migration du parcours

## Comparaison de la branche préparatoire

La PR préparatoire a été consultée sur sa tête `a4d80afef8df`. Les onze fichiers de la PR ont été comparés à la branche de départ et au contenu local. Le workspace intégrait déjà F16–F22, leurs définitions et le seed PostgreSQL. Il contenait aussi la migration 021 et des protections supplémentaires pour les formulaires cliniques. Le travail se poursuit sur `work/journey-admin-workflow`, avec ces modifications locales conservées. [PR préparatoire CDIS](https://github.com/TLIBA-Ahmed/MASAR/pull/1)

## Accès en démonstration

Après la sélection de Siliana et du CDIS de Siliana, ouvrir un profil administratif fictif avec le code commun local. L’accueil affiche la carte et le registre autorisé par code. Le menu du profil ouvre l’administration. Le niveau régional est lié aux gouvernorats des affiliations actives. Le niveau national agrège les centres actifs.

Les comptes professionnels se créent et se désactivent avec historique. La gestion des groupes permet de créer, renommer et archiver logiquement un groupe. La délégation de groupe utilise les scopes non cliniques configurés dans `administrative_group_scopes`, avec contrôle de la fonction, de l’affiliation, de la zone et de l’historique. Les affectations protégées qui contiennent des scopes hors de cette délégation restent sous leur procédure métier.

## Codes enfants

`RRSSNNNN` se compose du code de gouvernorat issu de la table `privacy.child_code_regions`, de `01` ou `02` selon le sexe renseigné, puis d’un compteur transactionnel sur quatre chiffres. La table fournit une correspondance fixe avec les 24 références `TN-…`. Le PoC utilise par exemple Siliana `11` et Gabès `19`.

L’enregistrement utilise le centre actif validé côté serveur. Une information manquante laisse un code provisoire et le dossier reste utilisable. Une attribution arrivée à saturation reste en attente et apparaît dans les indicateurs de l’administration. Une correction nationale exige un motif, conserve un alias privé et utilise les informations canoniques. Les liens `CDIS-…`, les versions et les relations restent stables.

## Formulaires et demandes

Le registre administratif des versions sert le modèle courant et les versions épinglées dans les documents. La provenance et une justification sont requises pour les modifications de champs. La publication et l’archivage sont nationaux. Le rétablissement crée un brouillon.

Le professionnel peut demander une consultation sur un formulaire non confidentiel existant dans un dossier autorisé. La boîte de réception affiche les demandes à examiner. Un autre professionnel habilité peut approuver, refuser ou révoquer. La durée va de 1 à 168 heures. Le droit temporisé est vérifié à chaque lecture et ne donne aucun accès aux actions de modification ou d’export.

## Rapport PDF

Le rapport reconstruit les agrégats PostgreSQL dans le périmètre courant avec une nouvelle vérification de session. Les périodes hebdomadaire, mensuelle, trimestrielle, annuelle et personnalisée partagent le même calcul que le tableau de bord. Les tendances utilisent le jour, la semaine ou le mois selon la période. Les totaux actifs et les étapes reflètent l’état courant des dossiers ouverts à la date de fin. L’export est audité.

La police IBM Plex Sans Arabic est embarquée sous licence SIL OFL 1.1 à partir de la révision `ba3013d72a8419a22c758cc51c44e04ac7ea565b`. Le rapport est construit avec fpdf2 et HarfBuzz. [Sources et licence IBM Plex](https://github.com/IBM/plex/tree/ba3013d72a8419a22c758cc51c44e04ac7ea565b/packages/plex-sans-arabic)

## Vérifier le démarrage local

```powershell
Set-Location 'D:\SOCIAL TECH CHALLENGE'
$env:POSTGRES_PORT = '55921'
docker info --format '{{.OSType}}'
docker compose up -d --wait db
if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL indisponible' }
uv pip install --python .\.venv\Scripts\python.exe -r backend/requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'Dépendances indisponibles' }
.\.venv\Scripts\python.exe -m backend.bootstrap
if ($LASTEXITCODE -ne 0) { throw 'Bootstrap interrompu' }
powershell.exe -ExecutionPolicy Bypass -File .\scripts\start-local.ps1 -AiMode demo
```

Ouvrir `http://127.0.0.1:5173/`. Le mode local CPU requiert les modèles installés. Les données et services restent sur la machine de démonstration.
