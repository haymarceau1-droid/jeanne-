# Le carnet de Jeanne

Une PWA iPhone pour noter chaque journée de 2027 selon plusieurs critères.

- **Journée** : 1 à 5 carreaux à colorier par critère, une note sur 20 dans la marge, quelques lignes de texte. On glisse pour changer de jour.
- **Année** : les 365 jours sur une page, coloriés selon la note du jour ou un critère.
- **Bilan** : courbe des 30 derniers jours, évolution depuis le mois précédent, moyennes par critère et par mois, plus belles journées.
- **Réglages** : critères, couleur de couverture, papier clair ou sombre, sauvegarde en ligne, export et import d'un fichier.

## Mise en ligne (Vercel)

1. Importer ce dépôt dans Vercel, sans réglage particulier.
2. Dans le projet, onglet **Storage** : créer une base **Upstash for Redis** (offre gratuite) et la connecter au projet.
3. Redéployer, pour que les variables `KV_REST_API_URL` et `KV_REST_API_TOKEN` soient prises en compte.

`/api/carnet` répond alors `{"pret":true}`. Sans base, l'app marche quand même, mais les notes restent uniquement sur le téléphone.

Garder la même adresse ensuite : les données locales sont liées au nom de domaine.

## Sauvegarde en ligne

Le téléphone crée un code de 16 caractères. Il en tire un identifiant et une clé (PBKDF2), puis chiffre le carnet (AES-GCM) avant l'envoi. Le serveur ne reçoit ni le code ni le contenu lisible : un code perdu ne peut pas être retrouvé.

Si deux appareils modifient la même journée, la modification la plus récente l'emporte.

## Fichiers

`app.js` (interface), `synchro.js` (chiffrement et envoi), `api/carnet.js` (fonction Vercel), `sw.js` (hors connexion). Pas de dépendance ni d'étape de build. Les critères proposés sont en haut de `app.js`.

Polices : Playwrite France Moderne et Andika (licence SIL Open Font).
