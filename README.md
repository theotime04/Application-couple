# Entre nous

Une web app à deux : chacun répond de son côté à des propositions (quotidien et intimité, moitié-moitié) et le couple ne découvre que ce qui fait envie aux deux.

- 413 questions originales au nouveau format (vraie question, scénario ou choix entre deux options), chacune avec une ligne de détail ; objectif : 600
- Configurateur de situation (logement, ancienneté, âges des enfants) : les questions s'y adaptent, les deux partenaires voient et modifient la même situation
- 5 réponses : Non, Plutôt non, Curieux·se, Oui, J'adore
- Match dès que les deux sont au moins « Curieux·se » ; le niveau d'envie de chacun est affiché, avec une idée pour passer à l'action
- Propositions miroir (donner / recevoir) : le match se fait en croisé
- Un mot personnel peut accompagner une réponse : il n'est lu qu'en cas de match
- Une question personnelle par jour et par personne, anonyme pour l'autre
- Bulle « ? » qui explique chaque proposition
- Cartes coquines : 100 gages et défis sur quatre niveaux, à un ou deux téléphones, avec minuteur, gage en cas de refus et cartes secrètes écrites par chacun
- Histoires guidées : une voix (synthèse vocale du téléphone) lit chaque étape d'un jeu intime et laisse le temps de la vivre
- Matchs : épingler, marquer « C'est fait », discuter, tirage « Ce soir », envie du jour
- Déverrouillage par empreinte ou visage (en plus du code PIN), suppression de ses données
- Un « Non » ou « Plutôt non » n'est jamais révélé
- Page d'accueil qui explique la démarche à la personne invitée, avec un mot personnel modifiable
- Même ordre de questions pour les deux partenaires (les 10 premières ne sont jamais intimes, les miroirs donner / recevoir se suivent, trois questions du quotidien après un « Non » intime), bouton « Plus tard », réponses modifiables, questions personnalisées, progression, code PIN, installable sur téléphone

## Mise en route (10 minutes)

### 1. Base de données Supabase

1. Crée un projet gratuit sur [supabase.com](https://supabase.com).
2. Ouvre **SQL Editor**, colle tout le contenu de `supabase/schema.sql`, puis **Run**.
3. Dans **Project Settings → API**, copie l'URL du projet et la clé publique (`anon` / `publishable`).
4. Colle ces deux valeurs dans `config.js`.

La clé publique peut figurer dans ce dépôt : les tables sont fermées, le site ne peut appeler que les fonctions du schéma, et les matchs sont calculés côté serveur. Ne mets jamais la clé `service_role` ici.

### 2. Mise en ligne avec GitHub Pages

Dans le dépôt : **Settings → Pages → Deploy from a branch → `main` / `(root)`**.
L'appli sera disponible sur `https://theotime04.github.io/Application-couple/`.

### 3. Utilisation

1. Ouvre le site, choisis **Créer notre espace**, relis ton mot d'accueil.
2. Envoie le lien d'invitation à ta moitié : elle lit la page d'explication, puis rejoint l'espace.
3. Sur téléphone : menu du navigateur → **Ajouter à l'écran d'accueil**.

Sans Supabase, le bouton **Essayer sur cet appareil** permet de tester à deux sur un seul téléphone.

## Notifications

La fonction Edge `supabase/functions/notify` envoie les notifications au partenaire : une par message, et au plus une toutes les 6 heures pour les nouveaux matchs, sans détail. Le texte affiché est neutre et sans son (voir `sw.js`). Elle se déploie avec `supabase functions deploy notify --no-verify-jwt`. Sur iPhone, il faut installer l'appli sur l'écran d'accueil avant d'activer les notifications.

## Voix réaliste des histoires guidées

La fonction Edge `supabase/functions/voice` produit chaque étape avec ElevenLabs et garde le fichier audio dans le stockage `voices`. Il faut un compte ElevenLabs et sa clé, à enregistrer comme secret `ELEVENLABS_API_KEY` de la fonction (jamais dans ce dépôt). Sans clé, l'appli utilise la voix du téléphone. Déploiement : `supabase functions deploy voice --no-verify-jwt`.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `js/questions.js` | Les questions, une par ligne, avec leur ciblage (format expliqué en tête de fichier) |
| `js/app.js` | Écrans et logique |
| `js/api.js` | Accès Supabase et mode essai |
| `supabase/schema.sql` | Tables et fonctions sécurisées |
| `config.js` | URL et clé publique Supabase |
