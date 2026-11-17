# Daykit: expansion research and growth roadmap

Written 18 November 2026, alongside the release that took Daykit from 29 to 56 tools and added a PDF editor. This document separates what the evidence supports from what is a bet, so it can be used to plan and, later, to pitch.

## December release priorities

| Competitor | Observable search pattern | Daykit response |
|---|---|---|
| [iLovePDF](https://www.ilovepdf.com/compress_pdf) | Dedicated PDF task pages backed by detailed [workflow documentation](https://www.ilovepdf.com/help/documentation) | Feature the editor and compressor. Explain what happens to selectable text during compression. |
| [Smallpdf](https://smallpdf.com/pdf-tools) | PDF directory links to individual tools with task-specific titles and instructions | Link directly to PDF editor, compression, and PDF-to-image pages from campaigns. |
| [TinyWow](https://tinywow.com/) | Broad categories and a featured tool on the homepage | Use the homepage to highlight everyday tools and give each its own shareable address. |
| [123apps](https://123apps.com/) | Clear video, audio, PDF, and converter categories with action-oriented names | Keep media tools grouped and prioritize exact-size image exports before adding more categories. |

This compares visible page structure and messaging. Search Console impressions and acquisition data are still needed to evaluate ranking and progress toward 100,000 users.

## 1. What the evidence says

**PDF utilities are the proven category.** Free PDF sites are among the largest utility sites on the web, and they grew mostly through search. A February 2026 profile reports that iLovePDF drew more Indian web traffic than Amazon in October 2024, driven by SEO on queries like "merge PDF online" and "compress PDF" ([YourStory](https://yourstory.com/2026/02/ilovepdf-beats-amazon-india-traffic)). Third-party traffic estimators disagree on size: roughly 217M to 265M monthly visits for iLovePDF ([Semrush](https://www.semrush.com/website/ilovepdf.com/overview/), [TechList](https://techlist.ai/ilovepdf.com)) and about 37M to 40M for Smallpdf ([Semrush](https://cw.semrush.com/website/smallpdf.com/overview), [TechList](https://techlist.ai/smallpdf.com)). Treat these as order-of-magnitude figures; they come from modeled data, not the sites themselves.

**What we could not verify.** Searches for monthly volumes of "PDF editor", "sign PDF", "EMI calculator", "BMI calculator" and "age calculator" returned nothing usable. Third-party sources only point to merge, compress, PDF to Word and JPG to PDF as the high-volume PDF queries, without a verified ranking. Before committing engineering time to the backlog below, check these keywords in Google Keyword Planner, Ahrefs or Semrush for your target countries. The tool choices in this release are informed judgment, not measured demand.

**Why these tools were chosen.** Each new tool meets at least one of these: it is a known high-intent search ("edit PDF", "sign PDF", "compress PDF", "EMI calculator"); it is cheap to build on what already exists; or it is a repeat-use tool that brings people back (calculators, developer utilities, the random picker for teachers).

## 2. What shipped (27 new tools)

| Group | Tools |
|---|---|
| PDF | Editor, Sign, Delete pages, Page numbers, Watermark, PDF to images, PDF to text, Compress |
| Image | Rotate and flip, Black and white, Remove photo metadata |
| Money and health | Loan EMI, Savings/SIP, Discount and GST, Tip splitter, BMI, Age |
| Developer and text | JWT, Unix time, Number base, HTML entities, Colors, JSON to CSV, URL slugs, Remove line breaks, Lorem ipsum |
| Productivity | Random name picker |

**PDF editor scope.** Text, highlight, whiteout, box, freehand drawing, images, drawn signature, page reorder, rotate and delete, undo, zoom. It is a markup-and-fill editor, not a Word-style editor: it cannot change existing text in the PDF. That is the honest limit of browser-side editing without a heavy engine, and the marketing copy should say "add text, sign, annotate", not "edit any text".

## 3. Known limits to keep visible

- Editor text is Latin-1 only, so Hindi, Arabic, Chinese and other scripts need a font-embedding step first. This is the most likely reason an Indian or Middle-East audience would bounce, so it is the first thing to build if those are target markets.
- Whiteout hides content visually but does not remove it. It must not be sold as redaction.
- A drawn signature is a signature image, not a legally certified e-signature with an audit trail. Do not claim legal validity.
- Compress PDF rasterizes pages. Good for scans, wrong for text PDFs.
- No OCR, no PDF to Word, no Word to PDF. These are the next most-searched PDF tasks and the real gap against the large competitors.

## 4. Backlog, ranked by value for effort

1. **Font support for non-Latin text** in the editor and text-to-PDF (embed Noto subsets on demand). Unlocks India and MENA.
2. **PDF form filling** (detect AcroForm fields, fill and flatten). Common with "sign PDF" intent.
3. **True redaction**: rasterize redacted pages. Small once the compress path exists.
4. **OCR** with a lazy-loaded WASM engine, run locally. Large download, so gate it behind an explicit button.
5. **Image crop**, **background remover** (on-device model), **image to text**. Image tools have wide demand.
6. **PDF to Word/Excel** is hard to do well locally; ship only a plain-text and table-extraction version, labeled as such.
7. Small tools that cost an afternoon each: text diff, find and replace, regex tester, Markdown preview, unit prices, timezone converter, word frequency, countdown.
8. **Multi-language UI** (Hindi first if the audience is India). Localized tool pages are a cheap SEO multiplier.

## 5. Turning users into a user base

Free with no sign-up is a strength for trust and a weakness for retention. The levers that fit your privacy promise:

- **Installable app and offline use** are already in place. Prompt an install after a second successful task.
- **Search is the main channel.** Every tool already has its own page, title, description and structured data. After deploying, submit the sitemap in Google Search Console and Bing Webmaster Tools. This costs nothing and gives the first real demand data without adding tracking.
- **Result-page sharing** ("Share this tool") exists. A lightweight addition is a "Made with Daykit" line only on exported QR images, not on PDFs, so it never feels like a watermark.
- **Optional email list** ("tell me when OCR and PDF to Word ship"). It needs a backend or a form provider, so it is a decision for you, not something added silently.

## 6. Measuring, without breaking the promise

The site currently says there are no analytics. Pitching later needs numbers, so decide deliberately; do not add tracking quietly.

| Option | What you learn | Cost to the promise |
|---|---|---|
| A. Search Console and host logs only | Which queries and pages bring people | None |
| B. Cookieless aggregate counters (for example self-hosted Plausible, Umami or GoatCounter) | Visits, tool opens, referrers, country, no personal data | Update the privacy text to say so; still no file content ever leaves the device |
| C. Opt-in anonymous usage, off by default | Tool-level usage from willing users | Lowest volume, highest trust |

Recommended: A now, B once traffic exists, and change the wording in the privacy dialog the same day. Count tool opens and completed runs, never file names, sizes or text.

## 7. Insights worth publishing, and a pitch for a next product

Once option B is on, publishable and pitch-ready metrics are: most-used tool categories, share of PDF versus image versus calculator use, completion rate (opened versus finished), device split, offline installs, and returning-visitor rate. Honest framing beats big claims: a "privacy-first, zero-upload document toolkit" with real retention numbers is a stronger story than raw traffic.

Product directions that follow from the evidence above, in rising order of effort:
1. **Daykit for teams or schools**: shared branding, no-upload policy as the selling point for legal, HR and education. Paid tier for admin and white-label.
2. **A signing product** with audit trail and certified signatures. This is where free PDF tools usually monetize, and it is exactly where the current drawn-signature tool stops.
3. **An API or embeddable widgets** for sites that want PDF tools without sending files to a third party.

## 8. Risks

- The big incumbents have years of search ranking and brand. Expect SEO to take months, and pick long-tail, locale-specific and privacy-led angles instead of fighting for "merge PDF" head-on.
- Browser-only processing caps what is possible (very large files, OCR quality). Say so clearly; it protects trust.
- Tool count is not the goal. Each tool should be finished, tested and have an honest limit statement, as with the existing ones.
