# Al Wafra Food Cost Toolkit

A free, open-source recipe and bakery food cost calculator presented by [Al Wafra Al Raedah Trading Company](https://alwafrafoods.com/), a B2B wholesale food ingredient supplier in Jeddah and the Makkah Region, Saudi Arabia.

This project is an adaptation of [OvenLedger by thisbejim](https://github.com/thisbejim/recipe-cost-calculator), distributed under the original MIT license. The calculator retains the upstream calculation engine and browser-based workflow. The original live demo is available at [OvenLedger](https://thisbejim.github.io/recipe-cost-calculator/).

A free recipe cost calculator for bakeries and small food businesses. Work out the full cost of a batch, cost per item, and a rounded price for the gross margin you choose.

## What it does

The calculator turns package prices into recipe ingredient costs, then adds hands-on labor, packaging, overhead and percentage selling fees. It shows the complete batch breakdown, cost per sellable item, prices at several margin targets, and the price needed to meet your own goal.

## Why it exists

Home bakers and cottage food sellers search for recipe and cake pricing calculators, but repeated costing often ends up in spreadsheets or one-off calculators. The calculator keeps a reusable ingredient price book and recipe library in the browser, so package prices can be reused and recipes can be updated without re-entering every line. Public calculator results and community discussions show this is an established task; they do not provide reliable search-volume figures.

## Privacy

Calculations, draft data, saved recipes and the ingredient price book stay in browser storage on your device. After the site loads, it makes no external API or analytics calls and does not upload recipe data. Use **Download JSON backup** to keep a copy or move your library to another device. Clearing browser data also removes local recipes.

## Features

- Cost ingredients from the package price and amount actually used.
- Convert within weight (g, kg, oz, lb), volume (mL, L, US tsp, US tbsp, US cup, US fl oz), and count (each, dozen) units.
- Add ingredient waste, hands-on labor, packaging and other overhead.
- Calculate batch cost and cost per sellable item.
- Include percentage-based selling fees and choose a gross-margin goal.
- Round the suggested price up to a chosen step and compare several margin scenarios.
- Save recipes and ingredient package prices locally; load, update, remove, import or download a JSON backup.
- Copy a costing summary or print/save a recipe sheet as PDF.
- Works as static files with no account, paid service, API key or backend.

Weight cannot be converted to volume automatically: a cup of flour and a cup of sugar have different weights. No universal margin is assumed; the price is a calculation from your inputs, not a market recommendation.

## Development

The project uses plain HTML, CSS and JavaScript modules. There are no runtime or development dependencies.

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` in a browser.

## Testing

```sh
npm test
```

The unit tests cover mass, volume and count conversions; package-to-recipe costing; waste, labor, fee and margin calculations; price rounding; and invalid targets.

## Deployment

The site consists of static files and uses relative asset paths. GitHub Pages is configured to publish the `main` branch from the repository root (`/`). The intended public calculator URL is [Al Wafra Food Cost Toolkit](https://zmm44.github.io/recipe-cost-calculator/); availability depends on a successful Pages deployment.

## License

MIT. See [LICENSE](LICENSE). Original copyright (c) 2026 thisbejim is retained.

## About Al Wafra

Al Wafra supplies wholesale wheat flour, sugar, edible oils, shortening, milk powder and bakery ingredients to bakeries, restaurants and food manufacturers. The calculator uses prices you enter, not live supplier prices or a commercial quotation. Visit the [official company website](https://alwafrafoods.com/) for company information.
