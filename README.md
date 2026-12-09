# Terminal de marché (V1)

Site statique hébergé sur GitHub Pages. Rien ne tourne sur ta machine : GitHub collecte les données toutes les 15 min environ.

## Mise en ligne
1. Sur github.com, crée un dépôt **public** (ex. `terminal`). Pages et les minutes Actions illimitées sont gratuits pour un dépôt public.
2. `Settings > Pages > Build and deployment > Source` : choisis **GitHub Actions**.
3. Dépose **le contenu** de ce dossier à la racine (`Add file > Upload files`), puis `Commit changes` sur `main`.
4. Vérifie que `.github/workflows/deploy.yml` est présent. Sinon : `Add file > Create new file`, tape ce chemin comme nom et colle le contenu du fichier.
5. Onglet `Actions` : attends la coche verte (ou lance « Collecte et publication » avec `Run workflow`).
6. Adresse : `https://TON-PSEUDO.github.io/terminal/`

## Bon à savoir
- Dépôt public = code et données visibles par tous. N'y mets jamais de clé, de position ni de compte. Notes et dispositions restent dans ton navigateur.
- GitHub coupe les tâches planifiées d'un dépôt public après 60 jours sans activité : réactive depuis l'onglet `Actions`.
- La planification GitHub peut prendre du retard. Ce n'est pas un flux temps réel pour exécuter des ordres.
- Les tableaux de cotations viennent de Yahoo Finance (non officiel, peut casser). Les graphiques viennent de TradingView.
- Le clic sur « x/7 sources » en haut montre ce qui a échoué.
- Les titres d'actualité renvoient vers leur éditeur. Les flux et données restent soumis aux conditions de leurs fournisseurs (usage personnel).

## Sources
TradingView (widgets), Yahoo Finance, BRI, Trésor américain, BCE, FRED, ForexFactory, CFTC, flux RSS, Banque mondiale, Binance, alternative.me, USGS, NASA EONET.

## Modifier
- Actifs suivis : `SYMBOLS` dans `scripts/collect.py` (et `TV_MAP` dans `js/modules.js`).
- Flux d'actualité : `FEEDS` dans `scripts/collect.py`.
- Disposition par défaut des pages : `PAGES` dans `js/app.js`.
