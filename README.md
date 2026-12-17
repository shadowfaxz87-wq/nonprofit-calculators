# Nonprofit Calculators

Free, primary-sourced calculators and document drafts for nonprofit
fundraising teams. Donor retention, churn and donor lifetime value, each
measured against the FEP and M+R benchmarks and quoting every figure from the
report it came from; plus a board brief and donor-letter generator built from
the same numbers.

Everything runs in the browser: no account, no server, nothing typed into a
calculator or a draft leaves the page. Document drafts are free to write and
preview; copying, downloading or printing is free three times a day.

## Structure

```
index.html                       home + tool roadmap
donor-retention-calculator.html  Tool 01 (calculator)
monthly-giving-calculator.html   Tool 04 (monthly giving switch)
donor-ltv-calculator.html        Tool 12 (donor LTV & campaign payback)
campaign-roi-calculator.html    Tool 09 (email & year-end campaign ROI)
event-roi-calculator.html       Tool 10 (event ROI & cost per dollar)
gift-range-chart-calculator.html Tool 13 (gift range chart)
matching-gift-calculator.html   Tool 14 (matching gift potential)
grant-budget-calculator.html    Tool 07 (grant budget & indirect cost)
lapsed-donor-calculator.html    Tool 15 (lapsed donor recovery)
board-brief-generator.html       Document tool 01 (board brief + donor letters)
how-to-present-donor-retention-to-your-board.html  Guide: board retention report
donorbox-vs-givebutter-fees-2026.html             Guide: platform fee arithmetic
how-to-calculate-grant-indirect-costs.html         Guide: grant indirect cost (MTDC, 15% de minimis)
methodology.html                 review rules, sources, correction log
about.html  privacy.html  terms.html  affiliate-disclosure.html
404.html  robots.txt  sitemap.xml  ads.txt  .nojekyll  CNAME
assets/style.css  assets/site.js  assets/retention-calc.js  assets/calculator.js
assets/monthly-giving-calc.js  assets/monthly-giving.js
assets/donor-ltv-calc.js  assets/donor-ltv.js
assets/campaign-roi-calc.js  assets/campaign-roi.js
assets/event-roi-calc.js  assets/event-roi.js
assets/gift-range-calc.js  assets/gift-range.js
assets/matching-gift-calc.js  assets/matching-gift.js
assets/grant-budget-calc.js  assets/grant-budget.js
assets/lapsed-donor-calc.js  assets/lapsed-donor.js
assets/generator-doc.js  assets/generator.js  assets/exports-gate.js
assets/og.png  assets/favicon.svg  assets/favicon.png  assets/apple-touch-icon.png
assets/logo/                     Peter's LaB. logo SVG set (not used on pages;
                                 the footer carries the name as text)
<slug>/index.html                same page, served for the extensionless /<slug> URL
```

Plain static files, no build step. Serve the folder to preview it:

```
python3 -m http.server 8000
```

Contact: hello@nonprofitcalculators.com
