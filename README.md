# onyx-website

The Onyx US website. [Eleventy](https://www.11ty.dev/) builds the pages, and [TinaCMS](https://tina.io/) lets the team edit text, images, blog posts, FAQs and the dealer list without touching code. Every edit made in TinaCMS is saved to the `staging` branch of this repo for review, then published by merging into `main`.

Page file names match the live URLs on onyxshutters.com (for example `shutters.html` is served at `/shutters`), so search rankings carry over.

## Editing the site

Go to `/admin` on the live site (for example `https://www.onyxshutters.com/admin`) and sign in with your Tina Cloud account. Edits go to the staging preview first (see **Staging and publishing** below). You'll see:

| In TinaCMS | What it controls |
| --- | --- |
| **Blog articles** | Each article's text, images, cover, topics, date and search details. Add or delete articles here. |
| **FAQs** | Every question and answer on the site. **Show on the FAQ page** and **Also show on** decide where each one appears, and **Who it's for** sets the Homeowners and Dealers filter on `/faq`. |
| **Dealers (Find a Dealer)** | The dealer list on `/dealer-locator`, including service areas and sort order. |
| **Header, footer and blog labels** | Menu, footer and labels shared by every page. |
| **Blog topics** | The topic filters on `/blog`. |
| **Page: ...** | All the copy and photos on each page, grouped by section. Field names start with a preview of the current text so it's easy to find. |

Text fields marked "Supports **bold**, _italic_ and [links](page.html)" use Markdown. A few fields contain HTML tags; edit the words and leave the tags in place. Upload or replace photos from any image field. They're stored in `public/images`.

### What needs a developer

- Adding a new section, card or row to a page (existing text and photos are editable, but the layout is fixed). The feature chips on the Indoor Shades cards are the exception: add, remove and reorder those in TinaCMS.
- Text that a script writes on the page, such as Find a Dealer messages, form error messages and the shade fabric and color lists.
- Link destinations on buttons and menu items.

## Setup

### 1. Tina Cloud (free plan)

1. Sign in at [app.tina.io](https://app.tina.io) with GitHub and create a project from this repo.
2. Under **Configuration**, set the site URL, and add the branch you deploy from.
3. Copy the **Client ID**, and create a **Content (read-only) token** under **Tokens**.
4. Invite editors under **Collaborators**.

### 2. Netlify or Vercel

Connect the repo, then add two environment variables: `TINA_CLIENT_ID` and `TINA_TOKEN`. Settings are already in the repo:

- **Netlify:** `netlify.toml` (build `npm run build`, publish `_site`, Node 22, redirects).
- **Vercel:** `vercel.json` (same build, clean URLs, redirects).

Without the two variables the site still builds; only `/admin` is skipped.

Until launch, also add `NOINDEX` = `true`. It keeps the whole site out of search results so the preview doesn't compete with onyxshutters.com. Delete it on launch day.

### 3. Staging and publishing

Edits in TinaCMS save to the `staging` branch, not straight to the live site.

1. In Netlify, go to **Site configuration > Build & deploy > Branches and deploy contexts**. Set the production branch to `main`, and under **Branch deploys** add `staging`.
2. In Tina Cloud, make sure the project indexes the `staging` branch.

Netlify then keeps a private preview at `staging--<your-site>.netlify.app`, which updates about a minute after each save. Staging and pull request previews are hidden from search engines. Reviewers can leave comments on preview pages with Netlify's comment toolbar.

**To publish,** open a pull request from `staging` into `main` on GitHub and merge it. The live site updates in about a minute.

### Safety checks

Every build ends with a site check (`scripts/check-site.mjs`). If it finds a problem, Netlify marks the deploy as failed and keeps the last good version online. The end of the deploy log lists each problem in plain words. It checks that:

- every page and article was built
- no page shows "undefined" or other leftover code, and no image is blank or missing
- every link to another page or section on the site works
- the menu, footer, forms and dealer search are in place

### Comparing pages before and after a change

Run these before a big code change goes to staging. They list every page that would change, and what changed on it:

```bash
npm run compare            # your changes against your last commit
npm run compare -- main    # your current files against the live version
npm run check              # run the safety checks by hand
```

### Running it locally

```bash
npm install
npm run dev        # site at http://localhost:8080, editor at http://localhost:8080/admin/
```

Locally, TinaCMS saves straight to the files in `content/`, with no sign-in. Commit and push the changes as usual.

## How it's organized

| Folder | What's in it |
| --- | --- |
| `content/pages/` | Copy and image paths for each page, one JSON file per page |
| `content/blog/` | Blog articles, one Markdown file each |
| `content/faqs/` | FAQs, one JSON file each |
| `content/dealers/dealers.json` | Dealer list (also published at `/data/dealers.json`) |
| `content/site/` | Header, footer, blog labels and blog topics |
| `src/` | Page templates. Placeholders like `{{ c.hero.f3 }}` pull text from `content/pages/` |
| `public/` | Images and the Find a Dealer ZIP and city data, copied to the site as is |
| `tina/config.ts` | The TinaCMS editor setup |
| `eleventy.config.js` | Build setup: Markdown, FAQ placement, blog list and related articles |
| `scripts/` | The build, the safety checks and the before/after comparison |
| `tools/` | `compare.py` checks a build against a saved copy of the original static site. Don't rerun `make_tina_config.py`: it would erase later changes to `tina/config.ts`. `migration/` has the one-time scripts that converted the static HTML |

## Pages

| Live URL | Template | Notes |
| --- | --- | --- |
| / | src/index.njk | Home |
| /shutters | src/shutters.njk | |
| /shades | src/shades.njk | Indoor shades |
| /outdoor-shades | src/outdoor-shades.njk | |
| /window-treatment-dealers | src/window-treatment-dealers.njk | Dealer program, showroom visit and dealer application |
| /dealer-locator | src/dealer-locator.njk | Find a Dealer. Dealers come from `content/dealers/dealers.json` |
| /faq | src/faq.njk | All FAQs, with a Homeowners and Dealers filter |
| /contact-us | src/contact-us.njk | |
| /blog | src/blog.njk | Article cards and topic filters are built from `content/blog/` |
| /blog/shutter-shade-blog-1/&lt;article&gt; | src/blog-articles.njk | One page per file in `content/blog/`, same URLs as the live posts |
| /privacy-policy | src/privacy-policy.njk | Have it reviewed before launch, and set the effective date to the launch day |
| (dealer portal) | src/dealer-login.njk | New design for the sign-in page at admin.onyxshutters.com |

## Redirects (301)

Already set in `netlify.toml` and `vercel.json`:

| Old URL | Redirects to |
| --- | --- |
| /become-a-dealer | /window-treatment-dealers#apply |
| /roller-shades | /shades#roller |
| /shutters-shades-faq-products-lead-times-dealer-support-onyx | /faq |
| /blog/shutter-shade-blog-1/tag/* | /blog |

## Still to build

- **Contact form.** Set the form's `data-endpoint` in `src/contact-us.njk` to the form URL (Odoo, or another form service). It then posts there and shows the success screen.
- **Dealer form submission.** Set `data-endpoint` on the form in `src/window-treatment-dealers.njk`. It posts every field, including the resale certificate file, and shows the success screen, or an error if the send fails.
- **Sample kit code.** Sample kits aren't offered, so the dealer form's hidden sample kit markup and code (`data-for="sample"`) is unused and can be deleted.
- **Dealer locator data and search.** Dealers are sorted by `priority` (1 is first). California and Texas ZIP codes and cities are looked up in `public/data/zips.js` and `public/data/cities.js` (US Census, public domain), so searches need no outside service. Other states show no results. If the Esri map tiles can't load, the locator draws an outline map from `public/data/basemap.js`.

## Launch checklist

- [ ] Connect both forms. Until `data-endpoint` is set, the contact form and the dealer form show their success screens but send nothing. Send one test from each.
- [ ] Restyle the portal sign-in at admin.onyxshutters.com to match the dealer-login page, then point the header Sign In links to https://admin.onyxshutters.com.
- [ ] Set the Privacy Policy's effective date to the launch day.
- [ ] Set up Tina Cloud and the two environment variables, then make a test edit in `/admin`.
- [ ] Delete the `NOINDEX` variable in Netlify so search engines can index the site.

## Shade colors

The Colors section on `/shades` comes from Onyx's fabric code sheet. Color families (white, beige, grey and so on) were judged from each color's name, not from samples, so a few counts may be off by one or two.
