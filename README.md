# Closet Console

A closet organizer that inventories your clothes, scores outfits for the season, the weather and current trends, lets you try clothes on a photo of yourself, and picks an outfit when you can't decide.

It runs entirely in the browser. There is no server, no account and no AI.

## Files

| File | What it does |
|---|---|
| `index.html` | The whole app. |
| `trends.json` | The trend list the app shows. It starts as a hand-picked Fall/Winter 2026 list. |
| `scripts/update-trends.mjs` | Reads fashion news feeds, counts how often each trend is mentioned, and rewrites `trends.json`. |
| `.github/workflows/update-trends.yml` | Runs that script every Monday and saves the new `trends.json`. |
| `test/sample-feed.xml` | A small sample feed for testing the script. |

## Where your data lives

Your closet, clothing photos and your own photo are saved in the browser you use. Nothing is uploaded. Other devices and other browsers start with an empty closet.

Browsers can clear saved site data, and Safari may clear it if you don't visit the site for a few weeks. Use **Back up closet** on the Closet tab now and then, and **Restore from backup** to bring a closet back or move it to another device.

## Updating trends

- The workflow runs every Monday. To run it now, open the **Actions** tab, choose **Update trends**, and click **Run workflow**.
- The log lists each feed as `OK` or `SKIP`. If fewer than 2 feeds answer, or fewer than 4 trends are found, the existing `trends.json` is kept.
- To change the news sources or the trends it looks for, edit `FEEDS` and `VOCAB` at the top of `scripts/update-trends.mjs`.
- GitHub may pause scheduled workflows in repositories with no activity for 60 days. If that happens, re-enable it from the Actions tab.

To test the script on your computer with Node 20 or newer:

```bash
node scripts/update-trends.mjs --fixture test/sample-feed.xml
```
