# Contrôle des lots

Le bouton rose **LOT** ouvre une page dédiée (`#lot`). Le retour au tableau de bord conserve ses filtres. La page LOT suit la langue sélectionnée dans le tableau de bord.

## Saisie

Renseigner en haut le département, l’OF, la date de contrôle, la référence produit et le client. La ligne de saisie contient le numéro du lot, sa quantité, l’échantillonnage, la décision, le défaut, l’action et le nom du qualiticien.

- Tous les renseignements de contexte, le numéro de lot, les quantités, la décision et le qualiticien sont obligatoires.
- Les quantités sont des entiers positifs. L’échantillon ne peut pas dépasser la quantité du lot.
- **OK** apparaît en vert. Le lot entier est accepté ; un défaut peut être renseigné facultativement et reste conservé lors d’un changement de décision. L’action est vidée.
- **NOK** apparaît en rouge. Le lot entier est bloqué ; un défaut et une action **Tri**, **Rebut** ou **Dérogation** sont obligatoires.
- L’action enregistre la disposition choisie. Elle ne transforme pas automatiquement une décision NOK en OK, y compris pour une dérogation. Modifier explicitement la décision après une nouvelle validation.
- Un même numéro de lot peut être réutilisé à une autre date de contrôle. À une même date, il ne peut pas être enregistré deux fois pour le même département, OF, référence et client. Utiliser **Modifier** pour corriger le contrôle existant ; son identifiant est conservé.

La page affiche par défaut tout l’historique du département sélectionné, tous mois et toutes années réunis. Tous les contrôles sont visibles dans le tableau, du plus récent au plus ancien ; le bouton de réduction permet de revenir aux deux derniers. Les autres champs du haut renseignent le contrôle en cours ; les OF, références, clients et dates des contrôles enregistrés sont rappelés sous leur numéro de lot. La date de saisie peut appartenir à un mois antérieur sans changer de vue.

## Rapports d’anomalie

Pour un contrôle NOK, **Rapport d’anomalie** apparaît directement dans la colonne **Actions**, dès le choix NOK dans la ligne de saisie et sur les contrôles NOK enregistrés. Ce bouton ouvre une page dédiée. Dans la ligne en cours, il enregistre d’abord le contrôle, puis ouvre le rapport ; les mêmes validations de lot restent applicables.

La référence, l’OF, la date, le département, le client, le numéro de lot, le défaut et le qualiticien sont repris automatiquement. Compléter la cause racine, l’action immédiate, son efficacité, l’action corrective et son efficacité. **Enregistrer le rapport** permet de reprendre le document plus tard. **Enregistrer et télécharger le PDF** conserve d’abord le rapport, puis télécharge le fichier. Si le téléchargement échoue, le rapport enregistré reste disponible.

Les cinq descriptions sont des champs libres facultatifs, avec une indication du contenu attendu. Un rapport peut être enregistré avec certains champs vides, ou avec les cinq descriptions vides, puis complété ou corrigé plus tard. Les efficacités se décrivent séparément des actions. Les informations du lot restent préremplies en lecture seule. L’export PDF accepte également les descriptions vides ; le mode réunion les représente par un tiret.

Un rapport est conservé dans `lot_inspections.anomaly_report` (ou avec le lot dans le stockage local). Son identité et ses informations initiales sont préservées lors des modifications ; un passage ultérieur du lot à OK conserve le rapport et son accès. Une sauvegarde de rapport partagé ne réécrit pas les quantités du lot et vérifie que le contrôle n’a pas été modifié depuis son ouverture.

Pour une base existante, exécuter `supabase-lot-anomaly-reports.sql` après la migration LOT. Pour autoriser les champs vides sur une base déjà installée, exécuter `supabase-lot-optional-report-fields.sql` (ou réexécuter la version actuelle de `supabase-lot-anomaly-reports.sql`). Ces scripts conservent les lots et rapports existants, ainsi que les contrôles de liaison au lot et de création sur NOK. Les rapports font partie du transfert des contrôles locaux. Le PDF utilise la police libre Noto Sans (licence dans `src/assets/fonts/OFL.txt`) pour les textes français et leurs accents.

## Graphique

En bas de la page, **Pareto des défauts** regroupe par défaut tout l’historique du département, **OK et NOK réunis**. Les barres indiquent les quantités de défauts, du plus fréquent au moins fréquent ; la courbe montre le pourcentage cumulé et un repère à 80 %. Par exemple, « 1 frottement / 7 rayures » apporte 1 frottement et 7 rayures ; sans quantité précisée, le défaut compte pour 1. Les contrôles sans défaut sont exclus. Les filtres article, client, jour et période restent disponibles ; **Cumul** rétablit tout l’historique pour l’article et le client sélectionnés.

Deux histogrammes **Bilan global**, placés au-dessus du formulaire, affichent le département sélectionné : le **nombre de lots** contrôlés, acceptés (OK) et rejetés (NOK), puis les **quantités des lots** correspondantes. Chaque contrôle enregistré compte pour un lot ; les quantités additionnent les lots entiers, sans utiliser l’échantillonnage. Une dérogation reste comptée en NOK tant que la décision n’est pas explicitement modifiée.

Le **Bilan global** affiche par défaut les nombres et quantités de tous les contrôles du département. **Jour à analyser** permet de consulter une date précise, indépendamment de la date du formulaire et sans filtrer le tableau ni les courbes. Les flèches autour de la date passent au jour précédent ou suivant, y compris lors d’un changement de mois ou d’année. Depuis le bilan global, la flèche précédente ouvre hier ; la flèche suivante est désactivée tant qu’aucun jour n’est sélectionné, puis à la date d’aujourd’hui. **Aujourd’hui** consulte le jour actuel ; **Tout l’historique**, ou l’effacement de la date, rétablit le bilan global. Les histogrammes se mettent à jour après enregistrement, modification ou transfert des contrôles. Un jour sans contrôle affiche zéro et un message explicite.

Les courbes additionnent les quantités des lots par date de contrôle : quantité contrôlée = lots OK + lots NOK ; quantité conforme = lots OK ; quantité bloquée = lots NOK. L’échantillonnage ne sert pas à extrapoler un taux de défaut. Les dates ayant des contrôles sont affichées dans l’ordre chronologique, tous mois et toutes années réunis.

Directement sous le tableau et son formulaire, **Évolution des blocages** affiche une courbe rouge dédiée à la quantité des lots NOK par date de contrôle, pour tout l’historique du département sélectionné. Une date ayant uniquement des contrôles OK apparaît à zéro. Le total global et les valeurs positives sont indiqués ; une modification NOK vers OK retire la quantité de la date concernée. Il s’agit des décisions actuellement enregistrées par date de contrôle, pas d’un historique des changements de statut ni d’un stock cumulé.

## Supabase et stockage local

### Saisie des défauts et de leurs quantités

La colonne **Défaut** contient une ligne par défaut, avec un nom et une quantité entière positive. **Ajouter un defaut** ajoute une ligne ; la croix retire la ligne correspondante. Un lot OK peut rester sans défaut ; un lot NOK exige toujours un défaut et une action.

Les descriptions existantes sont réparties automatiquement entre noms et quantités à l'affichage et à l'ouverture en modification, y compris `5bavures`, `6t.b`, `Particules 103` ou `tâche huile 2`. La quantité peut précéder ou suivre le nom. Les abréviations restent inchangées. Comme auparavant, un défaut ancien sans quantité explicite compte pour 1. La consultation ne réécrit aucune donnée ; **Enregistrer le contrôle** sauvegarde les corrections.

Le stockage conserve le champ texte `defect` existant, compatible avec les rapports et les graphiques. Aucune migration SQL n'est nécessaire. Les quantités de défauts ne modifient pas les quantités du lot ou de l'échantillon.

Dans **LOT DÉFAUT**, le graphique présente par défaut le jour courant. Il additionne les quantités par type de défaut pour le département et le jour sélectionnés, tous lots réunis : une barre par défaut, avec son nom sur l'axe horizontal. Le filtre de date passe en mode **Jour** ; **J-1**, **Cumul** et **Période** permettent de changer la période. Les mentions `OK`, `conforme` et `conformes` restent consultables dans le tableau mais sont exclues des quantités et des pourcentages de défauts. Un lot de décision OK peut toujours contribuer s'il contient un défaut effectivement renseigné.

Pour autoriser la réutilisation des numéros de lot à des dates différentes sur une base existante, exécuter **`supabase-lot-daily-identity.sql`**, puis actualiser l’application. Cette migration conserve tous les contrôles et rapports ; les doublons du même jour restent interdits. Les scripts d’installation LOT et complète incluent aussi cette règle.


Exécuter `supabase-lot-inspections.sql` dans le SQL Editor Supabase, puis actualiser la page LOT. Le script crée la table indépendante `public.lot_inspections`, ses contraintes et ses politiques de lecture, insertion et modification. Il peut être réappliqué sans supprimer les contrôles existants. Il reprend les rôles API actuels de l’application (`anon` et `authenticated`) et n’expose pas de suppression.

Pour une base déjà installée, exécuter **`supabase-lot-ok-defects.sql`** afin d’autoriser un défaut facultatif sur un lot OK, puis actualiser. Cette migration remplace l’ancienne contrainte de décision et conserve les lots et les rapports. Les scripts `supabase-lot-inspections.sql` et `supabase-install-complete.sql` incluent aussi cette mise à jour. Un défaut et une action restent obligatoires en NOK ; un lot OK reste accepté même si un défaut est renseigné. Aucun rapport d’anomalie nouveau n’est créé pour une décision OK.

Sans configuration Supabase, ou si la nouvelle table n’est pas encore installée, la page signale **Sauvegarde locale** : les contrôles sont conservés uniquement dans ce navigateur, sous la clé `quality_lot_inspections_v1`. Une erreur réseau ou d’accès à une table existante bloque l’enregistrement partagé ; elle n’active pas silencieusement le mode local.

Après installation de la table, **Transférer … contrôle(s) local(aux)** permet de copier les contrôles locaux dans Supabase. Les identifiants sont conservés ; le stockage local n’est nettoyé qu’après confirmation des identifiants enregistrés. Une éventuelle erreur doit être vérifiée avant une nouvelle tentative.

Les contrôles LOT sont indépendants des saisies de production : ils ne modifient pas leurs quantités. Les archives, clôtures et exports mensuels de production n’incluent pas cette nouvelle table.

## Vérification

`node --test tests/lotInspections.test.mjs` vérifie la validation, les calculs, le stockage local, le mode sans table, le transfert, les défauts facultatifs en OK et le classement du Pareto avec cumul.

Les tests optionnels utilisent `JSDOM_MODULE` (vers `jsdom/lib/api.js`) et `PGLITE_MODULE` (vers `@electric-sql/pglite/dist/index.js`) : `node --test tests/lotInspections-ui.test.mjs tests/lotInspections-sql.test.mjs`. Ils n’accèdent jamais à Supabase. La géométrie des graphiques est simulée dans le test d’interface.

`tests/lotOkDefects-sql.test.mjs` vérifie la migration d’une ancienne contrainte, la sauvegarde d’un défaut sur un lot OK, le maintien des validations NOK et de l’échantillonnage, ainsi que la conservation des rapports lors des réapplications des scripts d’installation. Le test d’interface vérifie aussi le Pareto après sauvegarde, changement de décision, rechargement et filtrage par département, ainsi que l’affichage de tout l’historique lors d’un changement de mois.
