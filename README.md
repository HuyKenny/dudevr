# dudevr.com

VR porn trailer directory. Static Astro site on Cloudflare Workers static assets (no Worker script → $0), built nightly in GitHub Actions from the studios' public feeds.

- `scripts/sync.ts` — feeds (VR Bangers network + VRSmash) + one-time WordPress export (`seed/wp`) + slug registry (`seed/registry.json`, URLs only ever get added) → `src/data/*.json`
- `scripts/thumbs.mjs` — incremental 480×270 WebP card thumbnails (`public/t`, cached in Actions)
- `scripts/build-redirects.ts` — `_redirects` for legacy WordPress URLs + `_headers`
- `scripts/check-dist.ts` — post-build guard: every old WordPress URL exists or redirects; file count ≤ 18 500 (Workers Free: 20 000 per deploy)
- File budget (Workers Free since 22. 12. 2026): `scripts/sync.ts` keeps all VR Bangers-network + archived WP scenes and fills the rest with the best VRSmash scenes (`seed/gsc-keep.txt` > hot performers > niche > curated, newest first) up to `(DVR_FILE_BUDGET 17 900 − DVR_LISTING_RESERVE 3 600) ÷ 2` scenes; demoted ones become partner cards and 301 to their performer/category via `fallback.json` `gone` in the 404 Worker. Categories ≤ 10 pages, studios ≤ 40, VRSmash partner pages ≤ 20.
- `public/vr/player.js` — 180° stereo WebXR trailer player (three.js r149)

Quick fixes: push to `main` (rebuild from cached feeds, ~3 min). Full run: nightly 01:30 CET or *Run workflow* with quick off.
