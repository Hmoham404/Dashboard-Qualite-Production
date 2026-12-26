# Analyse du projet — Qualité & Production

Revue actualisée le **26 décembre 2026**, pour préparer la suite du développement.

## État actuel

Application de suivi qualité et production déjà étendue : React 19, Vite, Supabase, Recharts, exports Excel et PDF. Le dépôt inclut désormais une PWA installable et une application Android via Capacitor 8. Aucun serveur applicatif distinct : le navigateur accède directement à Supabase.

La compilation de contrôle réussit. Les tests donnent **69 tests : 52 réussites, 1 échec, 16 ignorés**. Le projet peut servir de base à la suite du travail, avec plusieurs corrections prioritaires avant une utilisation partagée en production.

La revue porte sur les fichiers locaux, les scripts SQL, les tests et une compilation isolée. Aucune modification du code applicatif, migration ou écriture distante. Le contenu de `.env` et des clés de signature Android n'a pas été ouvert. Le dépôt était propre au début de la revue.

## Fonctionnalités et architecture

- Cinq départements : injection, soudure, métallisation, assemblage et sérigraphie.
- Production, saisie qualité, défauts, rebuts, objectifs et analyse des taux.
- Contrôles LOT OK/NOK, actions Tri/Rebut/Dérogation, histogrammes et Pareto des quantités de défauts.
- Rapports d'anomalie, registre de rapports et génération PDF.
- Réclamations clients, opérations de tri, effectifs et heures de travail.
- Tournées matinales des ateliers et suivi de l'avancement des actions.
- Historique mensuel, export Excel et clôture avec instantané.
- Filtres client, article et période selon les vues.
- Mode réunion partagé entre les pages, plein écran et impression.
- Cinq langues déclarées : français, anglais, arabe, italien et chinois.
- Installation PWA, téléchargement APK et partage natif des exports.

Points d'entrée :

- `src/main.jsx` : tableau de bord et orchestration des données, environ 97 ko ; nombreuses responsabilités réunies.
- `src/LotWorkspacePage.jsx`, `src/lotInspections.js` : contrôles LOT et stockage.
- `src/LotDefectPareto.jsx`, `src/LotDailyHistograms.jsx` : analyses LOT.
- `src/AnomalyReportPage.jsx`, `src/LotReportIndex.jsx`, `src/anomalyReports.js`, `src/anomalyReportPdf.js` : rapports et PDF.
- `src/SortingWorkspace.jsx`, `src/sortingOperations.js` : opérations de tri.
- `src/MorningRoundPage.jsx`, `src/morningRounds.js` : tournées matinales et actions.
- `src/monthly.js`, `src/monthlyExport.js` : dates civiles, pagination, archives et exports.
- `src/SiteMeetingFrame.jsx`, `src/WorkspaceNavigation.jsx` : présentation réunion et navigation commune.
- `src/pwa.js`, `scripts/pwa-plugin.js`, `public/manifest.webmanifest` : installation et cache de l'interface.
- `src/nativeDownloads.js`, `capacitor.config.json`, `android/`, `scripts/build-android.mjs` : application Android.
- `src/i18n.js`, `src/styles.css` : traductions et styles partagés.
- `supabase-*.sql` : installation et migrations ; documentation métier dans `LOT.md`, `MONTHLY-ARCHIVES.md`, `CUSTOMER-COMPLAINTS.md` et `MEETING-MODE.md`.

Le fonctionnement local dépend du module ; il ne faut pas assimiler le cache PWA à une synchronisation métier hors connexion. Le service worker met l'interface en cache et exclut les requêtes vers les services externes et les téléchargements APK.

## Priorités constatées

### 1. Protéger les rapports contre les éditions concurrentes de lots

**Défaut reproduit dans cette revue, en stockage mémoire isolé.** Un rapport contenant une nouvelle cause racine retrouve son ancienne cause après modification de l'échantillon depuis une copie ancienne du lot.

Dans `src/lotInspections.js`, `lotInspectionPayload` reprend `anomaly_report` depuis la copie existante. `saveLotInspection` fait un upsert distant complet sans condition sur la version ; la sauvegarde locale remplace également la ligne entière. `transferLocalLots` utilise lui aussi un upsert complet.

Reproduction du 26 décembre : créer un lot NOK fictif, enregistrer « ancienne cause », conserver cette copie, enregistrer « nouvelle cause », puis modifier l'échantillon de 10 à 20 depuis la copie conservée. Après relecture, la cause est redevenue « ancienne cause ». Le stockage utilisé est une Map en mémoire ; aucune donnée réelle n'a été touchée.

La sauvegarde du rapport possède déjà un contrôle de version (`src/anomalyReports.js:34`), mais celui-ci ne protège pas contre une édition de lot ultérieure depuis une copie ancienne.

Travail proposé : limiter les champs écrits lors de l'édition d'un contrôle, vérifier la version attendue et définir le traitement des conflits au transfert. Ajouter une régression couvrant l'édition d'un lot après modification de son rapport. Le chemin distant est identifié à la lecture du code ; il n'a pas été exécuté contre Supabase.

### 2. Rendre la vérification reproductible et corriger les traductions

La suite échoue sur le texte JSX « Target du département : » dans `src/main.jsx:1360`. Le même graphique contient aussi des libellés français directs. Les dictionnaires des cinq langues passent leur contrôle de complétude, mais cela ne garantit pas que tous les composants les utilisent.

Les **16 tests ignorés** concernent l'interface et SQL. Ils sont conditionnés par `JSDOM_MODULE` et `PGLITE_MODULE`, non configurés dans cette exécution. La compilation seule ne valide donc pas ces parcours.

`package.json` ne contient pas de commande `test` ni de lint. Des tests utilisent des dépendances transitives. Travail proposé : déclarer les outils nécessaires, fournir une commande de test standard, exécuter les suites interface et SQL puis traduire les textes restants. Aucun paquet n'a été installé pendant cette revue.

### 3. Définir les accès à Supabase avant une utilisation partagée

Le script d'installation prévoit des politiques ouvertes aux rôles `anon` et `authenticated`, avec `using (true)` et `with check (true)` (`supabase-install-complete.sql:135`, `:149`, `:344`). La clôture mensuelle est une fonction `security definer` exécutable par le rôle anonyme (`:246`, `:282`). Aucun parcours de connexion utilisateur n'a été trouvé dans le code consulté.

Ces constats décrivent les scripts du dépôt ; ils ne prouvent pas les droits actuellement installés sur la base distante.

Travail proposé : définir les rôles métier et les opérations autorisées, adapter les politiques et la clôture, puis tester les accès permis et refusés sur une base isolée.

### 4. Nettoyer le suivi Git

Le `.gitignore` existe maintenant et couvre notamment `node_modules/`, `.env`, `dist/`, les sorties Android et les clés de signature. Cependant, Git suit encore **18 038 fichiers de `node_modules`**, **1 fichier de `dist`** et **`.env`**. Ajouter une règle d'exclusion ne retire pas les fichiers déjà suivis.

Le contenu de `.env` n'a pas été examiné : ce constat ne permet pas de conclure à la présence d'une clé privilégiée.

Travail proposé : retirer du suivi les dépendances, sorties et configuration locale tout en conservant les fichiers sur disque ; vérifier la nature des clés avant publication. Aucun nettoyage Git effectué pendant cette revue.

### 5. Alléger progressivement le chargement et l'orchestration

Le fichier JavaScript principal compilé atteint **1 488,23 ko**, soit **430,96 ko gzip**. Vite émet un avertissement de taille. `src/main.jsx` importe directement SheetJS et concentre la logique des formulaires, des données, des filtres et des graphiques.

Travail proposé après les corrections de fiabilité : chargement différé des exports et des vues lourdes, extraction progressive des accès aux données et des règles métier. Mesurer le chargement dans le navigateur avant et après.

Une fonction `importExcel` est présente (`src/main.jsx:1112`) ; son nom n'apparaît qu'à sa déclaration dans ce fichier. Confirmer le besoin et le parcours utilisateur avant de raccorder un import avec aperçu et validation.

## Vérifications réalisées

- Environnement : Node **24.14.1**, npm **11.11.0**, Vite installé **7.3.6**.
- `node --test tests/*.test.mjs` : **52 réussites, 1 échec, 16 ignorés**, total 69.
- `node node_modules/vite/bin/vite.js build --configLoader native --outDir tmp/project-review-build-2026-12-26` : **réussite**, 2 589 modules transformés, avertissement de taille du bundle. Le répertoire `dist` existant est préservé.
- Conflit LOT/rapport : reproduit avec un stockage en mémoire, sans donnée réelle ni connexion distante.
- État Git initial : propre ; les changements de cette revue se limitent à ce rapport. Les sorties de compilation sont dans `tmp/`, ignoré par Git.

Limites : aucun contrôle visuel dans le navigateur, rendu PDF, compilation Android, test SQL exécuté, accès distant ou audit des classeurs. Le test de génération PDF passe, sans contrôle visuel de sa mise en page. La commande standard `npm run build` n'a pas été vérifiée séparément.

## Ordre conseillé pour commencer

1. Corriger l'écrasement des rapports LOT avec une régression couvrant les conflits, en local et sur le chemin distant ; une copie ancienne doit être refusée ou conserver le rapport le plus récent.
2. Établir une base de tests fiable : commande standard, dépendances déclarées, traduction en échec et activation des tests ignorés. Les suites interface et SQL doivent être exécutées et leurs résultats explicités.
3. Définir et vérifier les droits Supabase avant exposition partagée.
4. Nettoyer le suivi Git en préservant les fichiers locaux.
5. Vérifier les parcours dans le navigateur, les PDF et Android, puis développer la prochaine fonctionnalité métier.

Démarrage local : `npm run dev`. Tests actuels : `node --test tests/*.test.mjs`. Build Android : `npm run android:apk`, avec JDK 21 et Android SDK 36 selon le script ; ne pas régénérer les clés de signature existantes.
