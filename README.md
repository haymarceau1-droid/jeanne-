# Le carnet de Jeanne

Un carnet pour noter chaque journée de 2027 selon plusieurs critères.

- **Journée** : 1 à 5 carreaux à colorier par critère, une note sur 20 calculée dans la marge, quelques lignes de texte.
- **Année** : les 365 jours sur une page, coloriés selon la note du jour ou un seul critère.
- **Bilan** : moyennes par critère et par mois, plus belles journées.
- **Critères** : à renommer, ajouter ou retirer, et sauvegarde du carnet dans un fichier.

C'est une PWA : sur iPhone, ouvrir le site dans Safari, puis Partager, « Sur l'écran d'accueil ». Elle fonctionne ensuite hors connexion. Le site doit être servi en HTTPS.

Site statique, sans dépendance ni étape de build. Pour le voir en local : `python3 -m http.server`, puis http://localhost:8000.

Les notes restent dans le navigateur de l'appareil (`localStorage`) : rien n'est envoyé sur un serveur.

Les critères de départ se changent en haut de `app.js` (`CRITERES_DEPART`).

Polices : Playwrite France Moderne et Andika (licence SIL Open Font).
