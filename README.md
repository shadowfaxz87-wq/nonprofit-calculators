# Nonprofit Calculators

Free, primary-sourced calculators for nonprofit fundraising teams.
Donor retention, churn and donor lifetime value, each measured against the
FEP and M+R benchmarks and quoting every figure from the report it came from.

Everything runs in the browser: no account, no server, nothing typed into a
calculator leaves the page.

## Structure

```
index.html                       home + tool roadmap
donor-retention-calculator.html  Tool 01
methodology.html                 review rules, sources, correction log
about.html  privacy.html  terms.html  affiliate-disclosure.html
404.html  robots.txt  sitemap.xml  .nojekyll  CNAME
assets/style.css  assets/site.js  assets/retention-calc.js  assets/calculator.js
<slug>/index.html                same page, served for the extensionless /<slug> URL
```

Plain static files, no build step. Serve the folder to preview it:

```
python3 -m http.server 8000
```

Contact: hello@nonprofitcalculators.com
