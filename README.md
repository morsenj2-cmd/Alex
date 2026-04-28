# Alex Thomas

> Exported from [Morse](https://morse.co.in) — deterministic design for generative AI.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) to view your site.

## Build for Production

```bash
npm run build
npm run preview
```

## Project Structure

```
├── pages/
│   └── index.jsx         # Main page with genome + layout constants
├── components/
│   ├── GenomeNavbar.jsx  # Navigation bar (dynamic links)
│   ├── GenomeHero.jsx    # Hero section
│   ├── GenomeFeatureGrid.jsx
│   ├── GenomeCardList.jsx
│   ├── GenomeStats.jsx
│   ├── GenomeTestimonial.jsx
│   ├── GenomeCTA.jsx
│   ├── GenomeFooter.jsx  # Footer (dynamic section links)
│   └── icons.jsx         # Genome-styled SVG icons
├── lib/
│   └── navigation.js     # Universal navigation handler
├── styles/
│   └── globals.css       # Tailwind + CSS variables from genome
├── src/
│   └── main.jsx          # React entry point
├── tailwind.config.js
├── vite.config.js
└── index.html
```

## Design Genome

This project was generated with a deterministic design genome:
- **Seed**: `4651bbc7b9a957e6612bc5f4aaba7748…`
- **Primary color**: `4651bbc7b9a957e6612bc5f4aaba7748713104cb1d278c300b14c9658edf81bc`

Edit the `genome` constant in `pages/index.jsx` to experiment with different values,
or use Morse to regenerate a new variation.
