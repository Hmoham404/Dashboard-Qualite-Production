# Espaces de contrôle qualité

Les quatre espaces réutilisent les mêmes composants et règles de validation, avec des données indépendantes.

- **LOT FQC** (`#lot`) : ancien espace LOT. Conserve les contrôles et rapports existants, les bilans OK/NOK, les courbes et les PDF. Registre de rapports : `#reports`.
- **LOT REBUT** (`#defect`) : ancien LOT DÉFAUT. Conserve ses données, la saisie par défaut et quantité et le graphique par défaut, jour et département.
- **IPQC** (`#ipqc`) : même fonctionnement que LOT REBUT, avec ses propres contrôles et graphiques.
- **QOC** (`#qoc`) : même fonctionnement que LOT FQC, avec ses propres contrôles, rapports et PDF. Registre de rapports : `#qoc-reports`.

## Installation Supabase

Sur une base existante, exécuter `supabase-ipqc-qoc.sql` une fois dans le SQL Editor Supabase, puis actualiser l'application. Le script crée `ipqc_inspections` et `qoc_inspections`, leurs contraintes et leurs politiques. Les rapports QOC sont validés sur leur propre table. Le script est réexécutable et ne copie ni ne supprime les anciens contrôles.

Pour une installation complète, `supabase-install-complete.sql` inclut désormais LOT REBUT, IPQC et QOC. Les rôles d'accès restent ceux de l'installation existante.

Les espaces anciens gardent leurs tables `lot_inspections` et `lot_defects`, et leurs clés locales `quality_lot_inspections_v1` et `quality_lot_defects_v1`. Aucun transfert de données n'est nécessaire pour le renommage.

Sans configuration Supabase, ou tant que leur table est absente, les nouveaux espaces fonctionnent sur cet appareil : `quality_ipqc_inspections_v1` et `quality_qoc_inspections_v1`. Après installation des tables, le bouton de transfert envoie uniquement les contrôles de l'espace courant. Un même numéro de lot peut exister indépendamment dans plusieurs espaces.

Le mode réunion s'applique aux quatre espaces. Les nouveaux espaces ne sont pas inclus dans les archives mensuelles de production, comme les espaces LOT existants.
