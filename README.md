# Visite-GUINEE

Plateforme bilingue d'annuaire d'hébergements et de plages en Guinée.
Le projet démarre par les migrations PostgreSQL et des données de démonstration.

## Prérequis pour la base

- PostgreSQL 13 ou supérieur
- `psql` disponible dans le terminal
- Une base PostgreSQL appelée `db_visguinee` (déjà créée dans cet environnement)
- Node.js 20 ou supérieur et npm

## Créer le schéma et charger les exemples

Si la base `db_visguinee` existe déjà, ne lancez pas `createdb`. Depuis la
racine du projet, appliquez le schéma et les exemples une seule fois dans
PowerShell :

```powershell
psql -v ON_ERROR_STOP=1 -d db_visguinee -f .\database\migrations\001_initial_schema.sql
psql -v ON_ERROR_STOP=1 -d db_visguinee -f .\database\seeds\001_sample_data.sql
```

Les scripts de migration et de données d'exemple sont séparés. Le seed est
réexécutable et ne crée aucun mot de passe de démonstration. La migration
initiale n'est pas à réappliquer sur une base déjà configurée.

## Installer et lancer l'API

Depuis la racine du projet, dans PowerShell :

```powershell
npm install
npm run dev:api
```

Le fichier `.env` local contient les paramètres de la base `db_visguinee`.
Ne le remplacez pas par `.env.example` : ce modèle utilise des valeurs
génériques. S'il n'existe pas encore, copiez le modèle, puis renseignez
`DATABASE_URL` et `JWT_SECRET`. En production,
`DATABASE_SSL=true` est obligatoire. Pour activer les photos, renseigner
l'ensemble des paramètres S3 avec un stockage compatible S3 et une URL publique
ou CDN. Sans ces paramètres, les routes photo répondent explicitement avec une
erreur de configuration.

Vérifications disponibles : `GET /health/live` et `GET /health/ready`.
Si `npm` n'est pas reconnu sous Windows, installez Node.js 20 ou plus récent
en activant l'ajout au `PATH`, puis fermez et rouvrez le terminal. Vérifiez
avec `node -v` et `npm -v` avant de lancer les commandes du projet.

Pour créer le premier administrateur, renseigner temporairement
`ADMIN_BOOTSTRAP_EMAIL` et `ADMIN_BOOTSTRAP_PASSWORD` dans l'environnement
sécurisé, puis exécuter :

```powershell
npm run create:admin --workspace @visite-guinee/api
```

Retirer ensuite ces deux variables. La création d'un rôle administrateur n'est
pas exposée à l'inscription publique.

## Lancer l'interface React

Dans un premier terminal, lancer l'API :

```powershell
npm run dev:api
```

Dans un second terminal, lancer l'interface :

```powershell
npm run dev:web
```

Vite sert l'interface et relaie `/api` vers `http://localhost:4000`. Ouvrez
l'interface sur `http://localhost:5173` et vérifiez l'API sur
`http://localhost:4000/health/ready` : une réponse `{"status":"ready"}`
confirme aussi la connexion à PostgreSQL. Vérifier la
compilation de production avec `npm run build:web`. Les pages publiques,
l'inscription/connexion, l'espace propriétaire et la modération
administrateur sont bilingues (français/anglais). Les polices système sont
utilisées pour éviter une requête externe et limiter le poids initial ; les
pages sont chargées à la demande.

Dans `Explorer`, le mode `Carte` affiche les fiches correspondant à la recherche
et aux filtres actifs. Les positions non exactes ne sont pas marquées, afin de
respecter la précision publiée pour chaque fiche. Le mode `Liste` reste
disponible et conserve les mêmes résultats.

La page `/field-map` est un outil de repérage réservé aux propriétaires et
administrateurs. Elle affiche les hôtels, plages et sites touristiques
cartographiés par OpenStreetMap via l'Overpass API. Ces données sont
indicatives, potentiellement incomplètes ou obsolètes, et ne remplacent pas la
vérification sur place avant de publier une fiche.

La photo locale du panneau de connexion représente une plage à Conakry. Elle a
été prise par Maarten van der Bent en 2013 et est publiée sous licence
[CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) sur
[Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Conakry_beach_(14625310383).jpg).
La version WebP compressée conserve ce crédit et est diffusée sous la même
licence.

Les arrière-plans en diaporama des espaces voyageur, propriétaire et
administrateur utilisent des images décoratives Unsplash, compressées en WebP
et incluses dans `apps/web/public/images/dashboard`. Elles illustrent des
hébergements et paysages sans représenter des établissements vérifiés en
Guinée. Les animations respectent le réglage de réduction des mouvements.

## Routes API principales

- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`
- `DELETE /api/v1/auth/me` (confirmation du mot de passe et suppression des données personnelles)
- `GET /api/v1/listings/metadata?locale=fr|en` (régions, villes et équipements)
- `GET /api/v1/listings` (recherche, filtres, tri et pagination)
- `GET /api/v1/listings/:slug` (fiche publiée)
- `GET /api/v1/owner/listings`, `POST /api/v1/owner/listings`,
  `GET` et `PUT /api/v1/owner/listings/:listingId`
- `POST /api/v1/owner/listings/:listingId/submit`
- `POST /api/v1/owner/listings/:listingId/photos/upload-intent` puis
  `POST /api/v1/owner/listings/:listingId/photos`
- Routes d'administration sous `/api/v1/admin` pour valider les propriétaires,
  noter et modérer les fiches.

Les dates de recherche servent à calculer la durée indicative du séjour :
aucune disponibilité n'est consultée en phase 1. Un filtre de prix doit préciser
l'unité `night` ou `month`.

Les images JPEG ou WebP sont téléversées directement vers le stockage S3 après
obtention d'une URL temporaire, puis décodées et converties en WebP par l'API.
La limite est de 5 Mio par image ; l'API crée les variantes miniature, carte et
détail. Le propriétaire fournit la date de prise et les textes alternatifs
français et anglais.

## Données de démonstration

Les fiches incluses sont fictives, en brouillon, sans coordonnées exactes, et ne
doivent pas être publiées. Les images sont des métadonnées de placeholders :
aucun fichier image réel n'est fourni. Les informations de sécurité des plages
ne sont pas vérifiées. Avant publication, l'équipe doit aussi contrôler que les
photos datées sont suffisamment récentes ; le cahier des charges ne fixe pas de
durée maximale. Remplacer ces exemples par des contenus autorisés et contrôlés
avant toute mise en ligne.

La plateforme ne confirme pas de réservations, ne gère pas les disponibilités
et ne traite aucun paiement. Sur les fiches d'hôtels et d'appartements, un
voyageur peut préparer une demande avec ses dates et l'ouvrir dans WhatsApp ou
son application e-mail. Le voyageur doit confirmer l'envoi depuis cette
application, puis le propriétaire confirme lui-même la disponibilité. Aucune
demande n'est enregistrée par la plateforme.

## État du projet

L'API Express/TypeScript et l'interface React de la phase 1 sont implémentées.
Vérifier avec `npm run build:api`, `npm run build:web` et `npm audit`. Les tests
automatisés peuvent être lancés avec `npm test`, ou séparément avec
`npm run test:api` et `npm run test:web`. les tests API qui touchent aux données
PostgreSQL nécessitent un serveur configuré ; les tests cibles actuels vérifient
surtout la santé HTTP, les erreurs CORS/404 et la validation des critères de
recherche. Les tests d'intégration qui touchent aux photos nécessitent également
un stockage compatible S3 ; il n'est pas configuré dans l'environnement local.
La notice
de confidentialité de l'interface est un brouillon à compléter et faire valider
avant tout lancement public.
