# AccessLens — Auditeur d'accessibilité WCAG 2.1

Extension Chrome freemium qui audite n'importe quelle page web pour les problèmes d'accessibilité WCAG 2.1 en un clic.

## Fonctionnalités

### Gratuit
- **Images** : alt manquant ou vide
- **Formulaires** : champs sans label associé
- **Liens & boutons** : éléments interactifs sans texte accessible
- **Structure** : lang manquant, titre absent, hiérarchie des titres cassée
- **Landmarks** : absence de `<main>`, `<nav>`
- **Sécurité** : liens `target="_blank"` sans `rel="noopener"`
- **Navigation** : tabindex positif, médias en autoplay

### Premium (5 €/mois)
- **Contraste** : analyse des ratios AA/AAA
- **Cibles tactiles** : éléments < 24×24px
- **ARIA** : rôles invalides, focusable+aria-hidden
- **Export** : résultats en JSON

## Installation

1. `chrome://extensions/` → activer **Mode développeur**
2. **Charger l'extension non empaquetée** → sélectionner `accesslens-extension/`
3. Cliquer l'icône AccessLens dans la barre d'outils
4. **Scanner la page** sur n'importe quel site

## Paiement (ExtensionPay)

1. Créer un compte sur [extensionpay.com](https://extensionpay.com)
2. Télécharger `ExtPay.js` dans ce dossier
3. Dans `payment.js` : `USE_EXTENSIONPAY = true` et votre ID
4. Dans `popup.html` ajouter `<script src="ExtPay.js"></script>` avant payment.js

## Publier sur le Chrome Web Store

1. [Developer Dashboard](https://chrome.google.com/webstore/devconsole) (5 $ unique)
2. Zipper ce dossier, uploader, soumettre

## Structure

```
manifest.json        → Config Manifest V3
popup.html/css/js    → Interface
content.js           → Moteur d'audit (13 checks WCAG)
service-worker.js    → Badge & lifecycle
payment.js           → Module premium
generate-icons.js    → Génération d'icônes
```

## Licence

MIT
