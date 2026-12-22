# RapidFit

Logiciel de bike fitting : capture vidéo, annotations, mesure des cotes et compte rendu PDF.
Application Electron (React, TypeScript, Vite).

## Développement

Node : version indiquée dans `.nvmrc`.

```bash
npm install
npm run dev
```

Les autres commandes (tests, build, icônes) sont dans `package.json`. L'historique du projet est dans `ROADMAP.md`.

Les données clients sont enregistrées dans `Documents/RapidFit/`, hors du dépôt. Une ancienne session peut
contenir des dessins (flèche, rectangle, ellipse, texte, tracé libre) dont l'outil n'existe plus : garder leur
affichage dans `src/utils/canvas.ts`.
