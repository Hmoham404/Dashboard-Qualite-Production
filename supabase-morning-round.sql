-- Tournée Matinale : suivi des actions issues du PV MYCTN-FM-RH-0019.
-- A exécuter une fois dans Supabase > SQL Editor. Peut être relancé sans risque :
-- les actions du fichier Excel ne sont importées que si la table est vide.
begin;
create extension if not exists pgcrypto;

create table if not exists public.morning_round_actions (
  id uuid primary key default gen_random_uuid(),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),   -- ex. 2026-12
  action_no integer,
  open_date date,
  zone text,
  task text not null check (length(btrim(task)) > 0),
  owner text,
  due_date date,
  due_note text,                                                    -- ex. « BEFORE AUDIT »
  status text not null default 'planned' check (status in ('planned', 'on going', 'closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists morning_round_actions_month_idx on public.morning_round_actions(month, status);

alter table public.morning_round_actions enable row level security;
drop policy if exists "anon read morning round actions" on public.morning_round_actions;
drop policy if exists "anon insert morning round actions" on public.morning_round_actions;
drop policy if exists "anon update morning round actions" on public.morning_round_actions;
drop policy if exists "anon delete morning round actions" on public.morning_round_actions;
create policy "anon read morning round actions" on public.morning_round_actions for select using (true);
create policy "anon insert morning round actions" on public.morning_round_actions for insert with check (true);
create policy "anon update morning round actions" on public.morning_round_actions for update using (true) with check (true);
create policy "anon delete morning round actions" on public.morning_round_actions for delete using (true);

-- Import initial : octobre, novembre et décembre 2026 (88 actions).
insert into public.morning_round_actions (month, action_no, open_date, zone, task, owner, due_date, due_note, status, closed_at)
select month, action_no, open_date::date, zone, task, owner, due_date::date, due_note, status, closed_at::timestamptz from (values
  ('2026-10', 1, null, null, 'Identification des casiers des vestiaire', 'Ghassen', '2026-10-05', null, 'planned', null),
  ('2026-10', 2, null, null, 'SQCDM non rempli', 'Walid', '2026-10-01', null, 'planned', null),
  ('2026-10', 3, null, null, 'Application efficace des QRQC ligne', 'Walid', '2026-10-01', null, 'planned', null),
  ('2026-10', 4, null, null, 'Achat des boxes d''archivage des les dossiers complet de chaque référence de produit+ achat sachet zip pour protection panoplie', 'Hammadi', '2026-10-07', null, 'planned', null),
  ('2026-10', 5, null, null, 'Nettoyage de station base coat + tracabilité de nettoyage', 'Taoufik', '2026-10-02', null, 'planned', null),
  ('2026-10', 6, null, null, 'Créer layout zone métallisation+ identification des zones par rapport au layout', 'Hammadi Gargouch', '2026-10-05', null, 'planned', null),
  ('2026-10', 7, null, null, 'Commande de 500 intercalaire murale: 300 bleu,100 vert et 100 rouge', 'Hammadi Gargouch', '2026-10-06', null, 'planned', null),
  ('2026-10', 8, '2026-10-02', 'Assemblage', 'Élotage dans tous les parties condidéré dans la zone Assemblage / Sériegraphie', 'Hammadi Gargouch', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 9, '2026-10-02', 'Assemblage', 'Ranger la zone dediée pour les cartons de séparation', 'Walid Abess', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 10, '2026-10-02', 'Assemblage', 'Arret des lignes lundi : Profiter pour nettoyer la zone rebus', 'Walid Abess', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 11, '2026-10-02', 'Assemblage', 'Changer l''emplacement de la table FQC dans la zone sériegraphie', 'Naoures Zaag / Chaima Q', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 12, '2026-10-02', 'Assemblage', 'Mettre une identification " FERMER LA PORTE" au niveau du porte sortie anti panique des MOD zone Metalisation', 'Hammadi Gargouch', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 13, '2026-10-05', 'Zone EX Metalisation', 'Identification des poubelles dans la zone dechets + poser un', 'HSE', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 14, '2026-10-05', 'Zone EX Metalisation', 'Changement du plaque metalique posées au sol à l''entrée du porte principale 2', 'Hammadi Gargouch', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 15, '2026-10-05', 'Zone EX Metalisation', 'Achat d''une machine pour coupe gazon + Aménager le jardien', 'Hammadi Gargouch', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 16, '2026-10-05', 'Zone EX Injection', 'Amenager la zone fumuer 2 ( Injection )', 'Chaima', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 17, '2026-10-05', 'Injection', 'Organiser le tableau de communication dans la zone Injection', 'Ali', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 18, '2026-10-05', 'Injection', 'Identifier l''emplacement du box QRQC dans l''atelier injection', 'Ali', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 19, '2026-10-05', 'Injection', 'Mise en forme du tableau d''affichage : Affichage fiche polyvalance', 'Ali', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 20, '2026-10-05', 'Injection', 'Appliquer l''exemple FIFO pour le produit KIKO par l''instalation d''un rail', 'Ali', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 21, '2026-10-06', 'Magasin Injection', 'Identifier la MP destinée pour les échantillons dans une zone spésifique', 'Saif', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 22, '2026-10-06', 'Magasin Injection', 'Trier tous les : Plateaux, séparationx et dophlin situés dans le magasin', 'FATEN / ALI', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 23, '2026-10-06', 'Magasin Injection', 'Fermer le passage entre les raillon du magasin avec des chaines et mettre une identification : Interdiction d''entrée', 'MOHAMED', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 24, '2026-10-06', 'Magasin Injection', 'Identifier toute la matière avec des étiquettes mentionnant clairement leur nature, leur origine, leur date, etc.', 'FATEN / OUSSEMA', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 25, '2026-10-08', 'Partie EX Metalisation', 'Nettoyer la partie restante de la zone d’évacuation des déchets de peinture.', 'HAMMADI', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 26, '2026-10-08', 'Partie EX Metalisation', 'Se débarrasser des déchets de peinture restants.', 'HAMMADI + FATEN', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 27, '2026-10-08', 'Partie EX Injection', 'Organiser les palettes et les autres matériaux, avec une identification claire de la zone de stockage.', 'HAMMADI', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 28, '2026-10-08', 'Partie EX Injection', 'Nettoyer et débarrasser la zone de lavage des outillages avant l’audit.', 'HAMMADI', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 29, '2026-10-12', 'Partie EX Metalisation', 'Organiser la partie des déchets', 'Naoures', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 30, '2026-10-12', 'Injection', 'Organiser le tableau de communication dans la zone Injection', 'Naoures', '2026-10-13', null, 'planned', null),
  ('2026-10', 31, '2026-10-12', 'Injection', 'Vérifier et corriger les données relatifs au longeur du cycle de prod à l''injection', 'Saif', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 32, '2026-10-12', 'Injection', 'Organiser les fiches de production dans un dossier portofilio', 'Ali', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 33, '2026-10-12', 'Injection', 'Archivier l''historique des check-list remplis', 'Ali', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 34, '2026-10-13', 'Metalisation', 'Assurer la polyvalance entre les postes afin d''eviter les fautes lors du contrôle des piéces', 'TAOUFIK', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 35, '2026-10-13', 'Metalisation', 'Finaliser le contrôle des piéces bloquées par la Qualité', 'TAOUFIK + QUALITE', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 36, '2026-10-13', 'Metalisation', 'Acheter un luxmètre afin de mesurer l’éclairage et de garantir un niveau de luminosité confortable, favorisant de bonnes conditions de contrôle.', 'HAMMADI', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 37, '2026-10-13', 'Metalisation', 'Fournir une table avec plan en marbre à mettre dans l''atelier mélange peinture', 'HAMMADI', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 38, '2026-10-13', 'Metalisation', 'Mettre en place un QRQC afin d’identifier les causes ayant empêché le contrôle des pièces de se dérouler correctement', 'QUALITE + TAOUFIK', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 39, '2026-10-14', 'Assemblage', 'Respecter le code couleur lors du remplissage des tableaux d''indicateurs', 'Superviseur Assemblage', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 40, '2026-10-14', 'Assemblage', 'Mettre une action de récupération pour le CT', 'Saif + Watson', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 41, '2026-10-14', 'Assemblage', 'Ranger le magasin des matiéres ( assemblage), selon le principe FIFO', 'WALID', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 42, '2026-10-14', 'Assemblage', 'Elotage d''une zone pour le produit validés par la qualité dans la zone sériegraphie', 'QUALITE + HAMMADI', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 43, '2026-10-14', 'Assemblage', 'Acheter des bagues de retention pour l''armoire de la partie sériegraphie', 'HAMMADI', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 44, '2026-10-16', 'Magasin MP', 'Elotage de la zone dédiée pour les echantillons + identification par reference de produit', 'SAIF', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 45, '2026-10-16', 'Magasin MP', 'Remplir le fichier pour le mouvement de magasin', 'OUSSEMA + FATEN', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 46, '2026-10-16', 'Magasin MP', 'Mettre des étiquettes avec le tompon qualité pour chaque lot qui sort du magasin pour etre conforme au contrôle de la réception', 'QUALITE', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 47, '2026-10-16', 'Magasin MP', 'Ajouter une identification pour la partie "Equipements divers" + organiser l''espace', 'TECHNIQUE', null, 'BRFORE AUDIT', 'planned', null),
  ('2026-10', 48, '2026-10-23', 'Metalisation', 'Defenir le layout de la zone emballage / sortie produits finis', 'MOHAMED', null, 'TBD', 'planned', null),
  ('2026-10', 49, '2026-10-23', 'Metalisation', 'Mettre des éléments pour ranger les croccs', 'HAMMADI', null, 'TBD', 'planned', null),
  ('2026-10', 50, '2026-10-23', 'Metalisation', 'Mettre des actions d''améliorations chaque jour', 'MOHAMED', null, 'TBD', 'planned', null),
  ('2026-10', 51, '2026-10-23', 'Metalisation', 'Préparer le test ALPHBETA pour les opérateurs', 'CHAIMA Q', null, 'TBD', 'planned', null),
  ('2026-10', 52, '2026-10-26', 'Injection', 'Commander 500 bagues', 'ALI', null, 'TBD', 'planned', null),
  ('2026-10', 53, '2026-10-26', 'Injection', 'Appliquer les 5S dans toute la zone : Ramassage des filmes', 'ALI', null, 'TBD', 'planned', null),
  ('2026-10', 54, '2026-10-26', 'Injection', 'Identifications sur les bagues', 'ALI', null, 'TBD', 'planned', null),
  ('2026-10', 56, null, null, 'MYCTN-FM-RH-019', 'Validité: 5 ans', null, null, 'planned', null),
  ('2026-11', 1, '2026-11-05', 'Injection', 'Appliquer standard de Nbr de jour sans accidents dans tous les ateliers.', 'ALI', null, null, 'closed', now()),
  ('2026-11', 2, '2026-11-05', 'Injection', 'Changer la feuille de QRQC', 'ALI', null, null, 'closed', now()),
  ('2026-11', 3, '2026-11-05', 'Injection', 'Envoyer le ficher final pour l''identification', 'SAIF/SLEH', null, null, 'on going', null),
  ('2026-11', 4, '2026-11-05', 'Injection', 'Completer à mettre les chaines de passage dans le magasin d''injection', 'HAMMADI', null, null, 'closed', now()),
  ('2026-11', 5, '2026-11-05', 'Injection', 'Eleminer l''utilisation du chariot à l''extérieur', 'HAMMADI', null, null, 'on going', null),
  ('2026-11', 6, '2026-11-05', 'Injection', 'Faire le checklist pour le Mt du laboratoires + photo du pilote 5S', 'NAOURES', null, null, 'on going', null),
  ('2026-11', 7, '2026-11-06', 'Assemblage', 'Refaire le trassage dans la partie de PF', 'SLEH', null, null, 'planned', null),
  ('2026-11', 8, '2026-11-06', 'Assemblage', 'Mettre les instruction du travail devant chaque poste', 'NAOURS / MOHAMED', null, null, 'planned', null),
  ('2026-11', 9, '2026-11-06', 'Assemblage', 'Noter les heures de tri de facon quotidienne', 'MOHAMED', null, null, 'on going', null),
  ('2026-11', 10, '2026-11-24', 'Injection', 'Réparer la porte du Magasin Injection', 'Hammadi / Faten', null, null, 'on going', null),
  ('2026-11', 11, '2026-11-24', 'Injection', 'Changer l''emplacement du chargeur pour le Chariot', 'Hammadi', null, null, 'on going', null),
  ('2026-11', 12, '2026-11-24', 'Injection', 'Changer les roues du chariot elévateur par des roues blans', 'Hammadi', null, null, 'on going', null),
  ('2026-11', 13, '2026-11-24', 'Injection', 'Réparer le gerbeur electrique', 'Hammadi', null, null, 'on going', null),
  ('2026-11', 14, '2026-11-25', 'Magasin PSF / PF', 'Plastifier toutes les palettes qui seront mis au dernire rack', 'Taoufik', null, null, 'on going', null),
  ('2026-11', 15, '2026-11-25', 'Magasin PSF / PF', 'Identifier les palette de rebus , et dediée la premiere rack pour les produit rebuté', 'Taoufik', null, null, 'on going', null),
  ('2026-11', 16, '2026-11-25', 'Magasin PSF / PF', 'Fermer chaque lot après l''utilisation', 'ALL', null, null, 'on going', null),
  ('2026-11', 17, '2026-11-25', 'Zone emballage', 'Éliminer tous les produits entreposés devant l’extincteur.', 'Walid', null, null, 'closed', now()),
  ('2026-11', 18, '2026-11-25', 'Zone emballage', 'Ranger et identifier les palettes dans la zone', 'Walid', null, null, 'on going', null),
  ('2026-11', 19, '2026-11-25', 'Magasin PDR', 'Assurer la fermeture de la porte : 3 responsables identifiés : 1 clé pour Anouar , 1 clé pour Salem , le 3eme chez le HR', 'Hammadi', null, null, 'on going', null),
  ('2026-11', 20, '2026-11-25', 'Generale', 'Lancer une campagne de sensibilisation : cette semaine sera consacrée à la sensibilisation des MOD à l’importance de maintenir les portes fermées.', 'Ghassen', null, null, 'on going', null),
  ('2026-11', 21, '2026-11-27', 'Metalisation', 'Identifier les besoins en bacs de rétention pour l’ensemble des unités et lancer la commande aujourd’hui.', 'Saif / Hammadi', null, 'Deadline : 27/11/2026', 'on going', null),
  ('2026-11', 56, null, null, 'MYCTN-FM-RH-019', 'Validité: 5 ans', null, null, 'planned', null),
  ('2026-12', 1, '2026-12-01', 'Metalisation', 'Établir une checklist des tâches à effectuer quotidiennement : chaque responsable doit faire sa propre liste', 'ALL', null, null, 'planned', null),
  ('2026-12', 2, '2026-12-01', 'Metalisation', 'Éviter le travail assis sur des chaises au niveau de la chaîne de production et mettre en place une interdiction progressive.', 'WALID', null, null, 'planned', null),
  ('2026-12', 3, '2026-12-01', 'Metalisation', 'Installer des supports pour accrocher le matériel de nettoyage dans la zone dédiée.', 'HAMMADI', null, null, 'planned', null),
  ('2026-12', 4, '2026-12-01', 'Metalisation', 'Valider la commande des bacs de rétention.', 'HAMMADI', null, null, 'planned', null),
  ('2026-12', 5, '2026-12-01', 'Metalisation', 'Définir et valider le profil recherché pour le poste de coloriste.', 'HR / WALDI', null, null, 'planned', null),
  ('2026-12', 6, '2026-12-01', 'Metalisation', 'Installer des instructions visuelles dans la zone de vacuum afin de garantir que les pièces soient accrochées dans le bon sens.', 'METHODE', null, null, 'planned', null),
  ('2026-12', 7, '2026-12-16', 'Injection', 'Vérifier la passation de la commande pour le pelexi à mettre devant les machines Injection', null, null, null, 'planned', null),
  ('2026-12', 8, '2026-12-16', 'Injection', 'Commencer l''insertion des données sur la tablette', null, null, null, 'planned', null),
  ('2026-12', 9, '2026-12-16', 'Injection', 'Valider le programme de production pour la partie injection de Janvier au Mars 2027', null, null, null, 'planned', null),
  ('2026-12', 10, '2026-12-16', 'Injection', 'Assurer l''identification de tous les lots dans le magasin MP', null, null, null, 'planned', null),
  ('2026-12', 56, null, null, 'MYCTN-FM-RH-019', 'Validité: 5 ans', null, null, 'planned', null)
) as seed(month, action_no, open_date, zone, task, owner, due_date, due_note, status, closed_at)
where not exists (select 1 from public.morning_round_actions);

-- Taux d'avancement (actions clôturées / actions totales), par mois.
create or replace view public.morning_round_progress as
select month,
       count(*) as total,
       count(*) filter (where status = 'closed') as closed,
       count(*) filter (where status = 'on going') as on_going,
       count(*) filter (where status = 'planned') as planned,
       round(100.0 * count(*) filter (where status = 'closed') / nullif(count(*), 0), 1) as progress_percent
from public.morning_round_actions
group by month;
commit;
