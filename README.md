# PM in a Box website

The static product site for [pm-in-a-box.org](https://pm-in-a-box.org).

PM in a Box is an AI teammate for property management companies. It works
inside the team chat the company already uses (Google Chat in alpha), and the
whole team works with it together. The site's copy follows the product
direction kept by the product owner; check it there before changing claims.

## Structure

- index.html: home
- use-cases/: what PM in a Box does, grouped by team
- compare/: PM in a Box vs. Claude and ChatGPT, the owners' approved
  comparison (wording is theirs; change it only on their word)
- security/: the confirmed security points only
- early-access/: alpha, beta and launch phases, pricing and requirements
- packs/: Packs, labelled coming soon
- features/ and marketplace/: retired pages kept as noindex redirect stubs so
  old links still land on the right new page
- privacy/ and eula/: legal pages
- styles.css and script.js: shared presentation and navigation
- robots.txt and sitemap.xml: crawl directives and canonical URL inventory
- scripts/check-site.mjs: dependency-free site validation

## Local preview

Run the checks, then serve the repository root:

    npm test
    python3 -m http.server 8080

Open <http://localhost:8080>.

## Validation

`npm test` verifies:

- Every indexable page has one title, description, canonical URL, robots rule,
  Open Graph title, Open Graph description, and H1.
- Titles and descriptions stay within useful search-result lengths.
- Canonical and Open Graph URLs match the page path.
- JSON-LD parses.
- Local links, assets, and anchors resolve.
- Image elements include alt text.
- IDs are unique within each page.
- The sitemap contains every indexable page and no retired page.
- robots.txt points to the canonical sitemap.
- Retired product positioning and em dashes do not reappear.
- Every page with the menu links to Compare, and the Compare page has its
  headline, all 14 feature rows and a text label on every mark.
- The home page carries the core product statements, marketing pages (all but
  the legal pages) avoid retired wording, and the Packs page says coming soon.
- Invitations go by referral: no page says "Apply for early access" or "Get
  started", and the request form (home #request, early access #apply) asks
  who referred the person, with an empty referral meaning the waiting list.

`scripts/test-invite-form.mjs` (also run by `npm test`) checks what the
request form sends to HubSpot. The form sends only from pm-in-a-box.org; on
a preview copy or a local server it shows the confirmation and sends nothing.

## Deploy

GitHub Pages publishes the repository root from main. The Pages workflow runs
the same validation before uploading the site artifact. CNAME pins the custom
domain to pm-in-a-box.org.

## License

The source code in this website repository is licensed under AGPL-3.0. See
[LICENSE](./LICENSE). This repository license does not grant a license to use
the PM in a Box product. Product use is noncommercial only unless APM Help
grants separate written permission, and is governed by the published
[Terms of Use and License Agreement](https://pm-in-a-box.org/eula/).
