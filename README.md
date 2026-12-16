# onyx-website

Static HTML for the ONYX US website redesign. Each file is named after the page's live URL on onyxshutters.com, so search rankings carry over.

## Pages

| Live URL | File | Notes |
| --- | --- | --- |
| / | index.html | Home |
| /shutters | shutters.html | |
| /shades | shades.html | Indoor shades |
| /outdoor-shades | outdoor-shades.html | |
| /blog | blog.html | Blog index ("Guides" in the nav). Article links point to the existing /blog/... posts, which keep their URLs. |
| /window-treatment-dealers | window-treatment-dealers.html | Dealer program, plus the sample kit, showroom visit and dealer application form |
| /blog/shutter-shade-blog-1/&lt;article&gt; | blog/shutter-shade-blog-1/&lt;article&gt;.html | 13 article pages. Same URLs as the live posts. Text matches the live posts, except How to Clean and Maintain Window Treatments, which was rewritten. Topic filters on /blog use `?topic=`. |
| /dealer-locator | dealer-locator.html | Dealer locator. Dealer data is in data/dealers.json. |
| /contact-us | contact-us.html | Contact form and contact details |
| (dealer portal) | dealer-login.html | New design for the sign-in page at admin.onyxshutters.com. The portal menu (Place Order, Track Order, ...) is left off until a dealer signs in. |
| /privacy-policy | privacy-policy.html | Privacy Policy, linked from the footer only. Have it reviewed before launch, and set the effective date to the launch day. |

Links between pages use the .html file names. When moving pages into Odoo, drop the .html (for example, shutters.html becomes /shutters).

## Redirects to add (301)

These live pages were merged into the pages above:

| Old URL | Redirect to |
| --- | --- |
| /become-a-dealer | /window-treatment-dealers#apply |
| /roller-shades | /shades#roller |
| /shutters-shades-faq-products-lead-times-dealer-support-onyx | /#faq |
| /blog/shutter-shade-blog-1/tag/* (old tag pages) | /blog |

## Still to build

- **Contact form.** contact-us.html has the same fields as the live form. Set the form's `data-endpoint` to the Odoo form URL and it posts there and shows the success screen.
- **Sample kits removed.** Sample books are $125 each and the site has no checkout, so the sample kit option was removed from the dealer form. Its hidden markup and code paths (`data-for="sample"`) are unused and can be deleted.
- **Dealer form submission.** Set `data-endpoint` on the form in window-treatment-dealers.html to the Odoo website form URL. It then posts every field, including the resale certificate file, and shows the success screen, or an error if the send fails.
- **Dealer locator data and search.** The locator reuses the logic from onyxdealers.netlify.app. Dealers are sorted by a `priority` rank (1 is first). California and Texas ZIP codes are looked up in `data/zips.js` (US Census ZIP code centers and counties, public domain), so those searches need no outside service. Onyx has no dealers in other states, so any other ZIP code shows no results. No outside geocoding service is used. If the Esri map tiles can't load, the locator draws a simple outline map from `data/basemap.js` (US Census boundaries) so dealers still show in context. To refresh the ZIP list, rebuild it from the latest Census ZCTA Gazetteer and ZCTA-to-county files.

## Launch checklist

- [ ] **Connect both forms before launch.** Until `data-endpoint` is set, the contact form and the dealer form show their success screens but send nothing (the browser console logs a warning). Set it on both, then send one test from each and confirm it arrives in Odoo.
- [ ] Restyle the portal sign-in at admin.onyxshutters.com to match dealer-login.html. Then point the header Sign In links back to https://admin.onyxshutters.com (they point to dealer-login.html for review).
- [ ] Set the Privacy Policy's effective date to the launch day.
- [ ] Add the 301 redirects listed above.

## Shade colors
The Colors section on `/shades` comes from Onyx's fabric code sheet. Color families (white, beige, grey and so on) were judged from each color's name, not from samples, so a few counts may be off by one or two.
