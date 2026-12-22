/**
 * Catalogue sync for dudevr.com.
 *
 *   node --experimental-strip-types scripts/sync.ts            # fetch feeds, rebuild src/data
 *   node --experimental-strip-types scripts/sync.ts --offline  # reuse data/raw (quick mode)
 *
 * Sources (no keys needed):
 *   - VR Bangers network JSON feeds (vrbangers, arporn, vrconk, blowvr, vrbtrans, vrbgay)
 *   - VRSmash pipe-delimited feed (34k rows; only a curated subset gets its own page)
 *   - seed/wp/*.json  = one-time WordPress export (titles, SEO prose, term texts, dates)
 *   - seed/registry.json = slug registry; every URL that ever existed stays forever
 *
 * Output (gitignored): src/data/{scenes,partner,terms,meta}.json
 * Public repo: never print feed bodies, only counts.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'data/raw');
const OUT = join(ROOT, 'src/data');
const SEED = join(ROOT, 'seed');
const OFFLINE = process.argv.includes('--offline');
mkdirSync(RAW, { recursive: true });
mkdirSync(OUT, { recursive: true });

type Studio = { slug: string; name: string; domain: string; token: string; network: 'vrb' | 'vrsmash' };
export const STUDIOS: Studio[] = [
	{ slug: 'vr-bangers', name: 'VR Bangers', domain: 'vrbangers.com', network: 'vrb', token: 'eyJvZmZlcl9pZCI6IjEiLCJhZmZfaWQiOiI4Nzk1IiwiY2FtcGFpZ25faWQiOiIiLCJsaW5rX2lkIjoiNTAyODIiLCJjbGlja19pZCI6ImEwMzkzYmU4LTgzNTItNDkwZi1iOGQwLTdiYTNhMmQ1OTFjOCIsImNyZWF0aXZlX2lkIjoiNzMiLCJ0eXBlIjoibGFuZGluZyJ9' },
	{ slug: 'ar-porn', name: 'AR Porn', domain: 'arporn.com', network: 'vrb', token: 'eyJvZmZlcl9pZCI6IjI4IiwiYWZmX2lkIjoiODc5NSIsImNhbXBhaWduX2lkIjoiIiwibGlua19pZCI6IjUwMjc2IiwiY2xpY2tfaWQiOiJhMDM5M2IxMS1lOTNiLTQwMTUtOGU3MC03OTgzZTQ2NjE0ZDQiLCJjcmVhdGl2ZV9pZCI6Ijg2IiwidHlwZSI6ImxhbmRpbmcifQ==' },
	{ slug: 'vr-conk', name: 'VR Conk', domain: 'vrconk.com', network: 'vrb', token: 'eyJvZmZlcl9pZCI6IjEyIiwiYWZmX2lkIjoiODc5NSIsImNhbXBhaWduX2lkIjoiIiwibGlua19pZCI6IjUwMjc4IiwiY2xpY2tfaWQiOiJhMDM5M2I2Ny0xNzlhLTQ2ZTMtYWNkZS1jMzliNzNkYTQ3YWQiLCJjcmVhdGl2ZV9pZCI6IjYzIiwidHlwZSI6ImxhbmRpbmcifQ==' },
	{ slug: 'blowvr', name: 'BlowVR', domain: 'blowvr.com', network: 'vrb', token: 'eyJvZmZlcl9pZCI6IjE0IiwiYWZmX2lkIjoiODc5NSIsImNhbXBhaWduX2lkIjoiIiwibGlua19pZCI6IjUwMjc3IiwiY2xpY2tfaWQiOiJhMDM5M2IzZC0wNTc5LTQyYWItYTg4MC1kOWEwMzE0MDUwZGMiLCJjcmVhdGl2ZV9pZCI6IjU4IiwidHlwZSI6ImxhbmRpbmcifQ==' },
	{ slug: 'vrb-gay', name: 'VRB Gay', domain: 'vrbgay.com', network: 'vrb', token: 'eyJvZmZlcl9pZCI6IjUiLCJhZmZfaWQiOiI4Nzk1IiwiY2FtcGFpZ25faWQiOiIiLCJsaW5rX2lkIjoiNTAyODAiLCJjbGlja19pZCI6ImEwMzkzYmE0LWU1MWMtNDc3Ny1hMmZkLWVjM2Y1NWY5YjU3NCIsImNyZWF0aXZlX2lkIjoiNDYiLCJ0eXBlIjoibGFuZGluZyJ9' },
	{ slug: 'vrb-trans', name: 'VRB Trans', domain: 'vrbtrans.com', network: 'vrb', token: 'eyJvZmZlcl9pZCI6IjMiLCJhZmZfaWQiOiI4Nzk1IiwiY2FtcGFpZ25faWQiOiIiLCJsaW5rX2lkIjoiNTAyODEiLCJjbGlja19pZCI6ImEwMzkzYmM0LTdlOTktNDJhNy1hMTE2LTA5Zjg5NThjZDZiNiIsImNyZWF0aXZlX2lkIjoiNTIiLCJ0eXBlIjoibGFuZGluZyJ9' },
	{ slug: 'vrsmash', name: 'VRSmash', domain: 'vrsmash.com', network: 'vrsmash', token: '' },
];

const FEEDS: { studio: string; url: string }[] = [
	{ studio: 'vr-bangers', url: 'https://content.vrbangers.com/api/vrbcash/v1/videos' },
	{ studio: 'ar-porn', url: 'https://content.arporn.com/api/vrbcash/v1/videos' },
	{ studio: 'vr-conk', url: 'https://content.vrconk.com/api/vrbcash/v1/videos' },
	{ studio: 'blowvr', url: 'https://content.blowvr.com/api/vrbcash/v1/videos' },
	{ studio: 'vrb-trans', url: 'https://content.vrbtrans.com/api/vrbcash/v1/videos' },
	{ studio: 'vrb-gay', url: 'https://content.vrbgay.com/api/vrbcash/v1/videos' },
];
// 2025-07 → 2024-01 on 22. 11. 2026 (Workers Paid allows 100k files; ~+2.3k curated pages). Next wave: 6K ≥ 20 min, after Bing data.
const VRSMASH_SINCE = process.env.VRSMASH_SINCE || '2024-01-01';
const VRSMASH_FEED = 'https://www.vrsmash.com/api/content/v1/feed/videos';
// Performers with real "{name} vr" search demand (Ahrefs US, 11/2026) whose scenes are mostly on VRSmash:
// their VRSmash scenes get pages and they get a model page even with a single scene.
// List + volumes live in seed/hot-models.json (refresh with Ahrefs keywords-explorer-overview "{name} vr").
const HOT_MODELS = new Set(Object.keys((JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../seed/hot-models.json'), 'utf8')) as { models: Record<string, number> }).models));

// Slugs that must never be used by a scene (they are sections of the site).
const RESERVED = new Set(['category', 'studio', 'model', 'models', 'studios', 'categories', 'vr-porn', 'page', 'search', 'category-archive',
	'dmca', 'affiliate-disclosure', 'privacy-cookies', 'cookie-policy', '2257', 'terms', 'about', 'contact', 'vr-cams', 'wishlist', 'blog', 'feed', 'wp-admin', 'wp-content', 'shuffle', 'tag', 'guides', 'how-to-watch-vr-porn-on-quest', 'best-vr-porn-sites']);

export const slugify = (s: string) =>
	s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const decode = (s: string) =>
	s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
		.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
		.replace(/&rsquo;|&lsquo;/g, "'").replace(/&rdquo;|&ldquo;/g, '"').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&hellip;/g, '…');

const toSec = (len: string) => {
	const p = (len || '').trim().split(':').map((x) => parseInt(x, 10) || 0);
	if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
	if (p.length === 2) return p[0] * 60 + p[1];
	return 0;
};

/** Keep only safe prose: p, br, h2, h3, strong, em, ul/ol/li, internal links. */
function cleanProse(html: string): string {
	let h = html || '';
	h = h.replace(/<div class="video-container">[\s\S]*?<\/div>/gi, '')
		.replace(/<div class="video-buttons">[\s\S]*?<\/div>/gi, '')
		.replace(/<div class="video-info">[\s\S]*?<\/div>/gi, '')
		.replace(/<div class="(?:gallery|video-gallery)[\s\S]*?<\/div>/gi, '')
		.replace(/<(script|style|iframe|img|figure|video)[\s\S]*?(<\/\1>|\/?>)/gi, '')
		.replace(/\[[^\]]+\]/g, '');
	// links: keep internal ones (relative or dudevr.com), drop the rest but keep text
	h = h.replace(/<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, txt: string) => {
		const internal = href.startsWith('/') || /^https?:\/\/(www\.)?dudevr\.com\//.test(href);
		const path = href.replace(/^https?:\/\/(www\.)?dudevr\.com/, '');
		if (internal) return `<a href="${path}">${txt}</a>`;
		// Editorial outbound links (e.g. the dudevr→ecamx linkbuilding pair) stay; inline affiliate links don't.
		if (/^https?:\/\//.test(href) && !/link_data=|[?&](a|aff|aff_id|tracking)=/i.test(href)) return `<a href="${href}">${txt}</a>`;
		return txt;
	});
	h = h.replace(/<(\/?)(p|br|h2|h3|strong|b|em|i|ul|ol|li|a)(\s[^>]*)?>/gi, (m, slash, tag, attrs) => {
		tag = tag.toLowerCase();
		if (tag === 'a' && !slash) return m.replace(/\s(?!href)[a-z-]+=("[^"]*"|'[^']*')/gi, '');
		return `<${slash}${tag === 'b' ? 'strong' : tag === 'i' ? 'em' : tag}>`;
	});
	h = h.replace(/<(?!\/?(p|br|h2|h3|strong|em|ul|ol|li|a)[\s>\/])[^>]+>/gi, '');
	h = h.replace(/(<br>\s*){2,}/g, '</p><p>').replace(/<p>\s*<\/p>/g, '').replace(/\n{2,}/g, '\n').trim();
	if (h && !/^<(p|h2|h3|ul|ol)/.test(h)) h = `<p>${h}</p>`;
	return h;
}

const plain = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

async function fetchText(url: string, file: string): Promise<string | null> {
	const path = join(RAW, file);
	if (!OFFLINE) {
		for (let i = 0; i < 3; i++) {
			try {
				const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DudeVR-sync/1.0)' }, redirect: 'follow', signal: AbortSignal.timeout(180_000) });
				if (!r.ok) throw new Error(String(r.status));
				const t = await r.text();
				const old = existsSync(path) ? readFileSync(path, 'utf8') : '';
				// Guard: a feed that suddenly shrinks below 50 % is treated as broken.
				if (old && t.length < old.length * 0.5) { console.log(`  ${file}: shrank ${old.length}→${t.length}, keeping previous copy`); return old; }
				writeFileSync(path, t);
				return t;
			} catch (e) {
				console.log(`  ${file}: attempt ${i + 1} failed (${(e as Error).message})`);
				await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
			}
		}
	}
	return existsSync(path) ? readFileSync(path, 'utf8') : null;
}

// ─── Category normalisation ───────────────────────────────────────────────
const CAT_SYNONYMS: Record<string, string> = {
	'blond': 'blonde', 'czech': 'czech-girls', 'ar-porn': 'passthrough', 'tattooed': 'tattoo', 'shaved-pussy': 'shaved', 'oral': 'blowjob',
	'4k-shemale-vr-porn': 'trans', '5k-shemale-vr-porn': 'trans', '6k-shemale-vr-porn': 'trans', '8k-shemale-vr-porn': 'trans', 'shemale': 'trans', 'transgender': 'trans',
	'4k-gay-vr-porn': 'gay', '8k-gay-vr-porn': 'gay', 'best-vr-porn-of-2025': 'best-of-2025', 'best-vr-porn-of-2024': 'best-of-2024', 'best-vr-porn-of-2023': 'best-of-2023',
	'best-vr-porn-of-2022': 'best-of-2022', '12k-vr-porn': '12k-camera', 'balls-licking': 'ball-sucking', 'balls-sucking': 'ball-sucking', 'ball-licking': 'ball-sucking', 'pov-vr': 'pov', 'pov-sex': 'pov', 'cum-in-pussy': 'creampie',
	'big-boobs': 'big-tits', 'natural-boobs': 'natural-tits', 'small-boobs': 'small-tits', 'boobjob': 'titty-fuck', 'titjob': 'titty-fuck', 'ebony-girls': 'ebony', 'black': 'ebony',
	'stepmother': 'stepmom', 'step-mom': 'stepmom', 'step-sister': 'stepsister', 'step-dad': 'stepdad', '6k': '6k-vr-porn', '8k': '8k-vr-porn', '4k': '4k-vr-porn', '180': '180-vr', '360': '360-vr',
	'passthrough-ar': 'passthrough', 'mixed-reality': 'passthrough', 'cgi': 'cgi-vr-porn', 'red-head': 'redhead', 'ginger': 'redhead', 'ass': 'big-ass', 'pov-blowjob': 'blowjob',
};
// Feed labels that are noise for taxonomy (formats, internal flags).
const CAT_DROP = new Set(['3d', 'hd', 'vr', 'vr-porn', 'virtual-reality', 'free-video', 'the-girl-of-the-month', 'vr-bangers', 'braindance', 'uncategorized', 'bonus-videos', 'nude', 'standing', 'sitting', 'laying', 'moaning']);
const normCat = (name: string) => { const s = slugify(name); if (CAT_DROP.has(s)) return ''; return CAT_SYNONYMS[s] ?? s; };

// ─── Load seed ────────────────────────────────────────────────────────────
type WpTerm = { id: number; slug: string; name: string; description: string; count: number };
const loadJson = <T>(p: string, d: T): T => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);
const wpPosts: any[] = loadJson(join(SEED, 'wp/posts.json'), []);
const wpCats: WpTerm[] = loadJson(join(SEED, 'wp/terms-categories.json'), []);
const wpModels: WpTerm[] = loadJson(join(SEED, 'wp/terms-model.json'), []);
const wpStudios: WpTerm[] = loadJson(join(SEED, 'wp/terms-studio.json'), []);
const wpMedia: Record<string, string> = loadJson(join(SEED, 'wp/media.json'), {});
type RegEntry = { k: string; first: string };
const registry: Record<string, RegEntry> = loadJson(join(SEED, 'registry.json'), {});
const keyToSlug = new Map(Object.entries(registry).map(([s, e]) => [e.k, s]));
const today = new Date().toISOString().slice(0, 10);

const catById = new Map(wpCats.map((t) => [t.id, t]));
const modelById = new Map(wpModels.map((t) => [t.id, t]));
const studioById = new Map(wpStudios.map((t) => [t.id, t]));

export type Scene = {
	s: string; t: string; st: string; d: string; len: number; m: string[]; c: string[]; p: string; th: string[];
	mp4?: string; mp4hd?: string; emb?: string; aff: string; ix: boolean; desc: string; res: string; fov: string; pov?: string; src: 'vrb' | 'wp' | 'vrsmash'; ext?: string;
};

const scenes = new Map<string, Scene>(); // slug → scene
const modelNames = new Map<string, string>(); // slug → display name
const catNames = new Map<string, string>();
for (const t of wpCats) catNames.set(t.slug, decode(t.name));
for (const t of wpModels) modelNames.set(t.slug, decode(t.name));

function claimSlug(key: string, wanted: string, first: string): string {
	const known = keyToSlug.get(key);
	if (known) return known;
	let base = slugify(wanted) || 'scene';
	if (RESERVED.has(base)) base = `${base}-vr`;
	let s = base, n = 2;
	while (registry[s] && registry[s].k !== key) s = `${base}-${n++}`;
	registry[s] = { k: key, first };
	keyToSlug.set(key, s);
	return s;
}

const resOf = (cats: string[], trailers: Record<string, string> = {}) => {
	const all = [...cats, ...Object.keys(trailers)].join(' ');
	for (const r of ['12K', '8K', '6K', '5K', '4K']) if (new RegExp(`\\b${r}\\b`, 'i').test(all)) return r;
	return '4K';
};
const uploadDate = (url: string) => { const m = /\/uploads\/(20\d\d)\/(\d\d)\//.exec(url || ''); return m ? `${m[1]}-${m[2]}-01` : ''; };
const stripToken = (u: string) => (u || '').replace(/\?secure=[^/]*\/?$/, '').replace(/\/$/, '');

// ─── 1. WordPress posts (baseline: every old URL keeps existing) ─────────
const wpBySlug = new Map<string, any>();
for (const p of wpPosts) {
	if (!p.studio?.length) continue; // guides etc. are handled as pages
	wpBySlug.set(p.slug, p);
	// Pre-claim every WordPress slug so no new scene can ever take an old URL.
	if (!registry[p.slug]) { registry[p.slug] = { k: `wp:${p.id}`, first: p.date.slice(0, 10) }; keyToSlug.set(`wp:${p.id}`, p.slug); }
}
for (const p of wpPosts) if (!p.studio?.length && !registry[p.slug]) registry[p.slug] = { k: `page:${p.id}`, first: p.date.slice(0, 10) };

// ─── 2. VR Bangers network feeds ─────────────────────────────────────────
const stats: Record<string, number> = {};
const feedUrlToWp = new Map<string, any>();
for (const p of wpBySlug.values()) {
	const m = /href="https:\/\/(?:www\.)?([a-z]+\.com)\/video\/([^/?"]+)/.exec(p.content || '');
	if (m) feedUrlToWp.set(`${m[1]}/${m[2]}`, p);
}
const matchedWp = new Set<number>();

for (const f of FEEDS) {
	const txt = await fetchText(f.url, `${f.studio}.json`);
	if (!txt) { console.log(`  ${f.studio}: no data`); continue; }
	let items: any[] = [];
	try { items = JSON.parse(txt); } catch { console.log(`  ${f.studio}: invalid JSON`); continue; }
	const studio = STUDIOS.find((s) => s.slug === f.studio)!;
	stats[f.studio] = items.length;
	for (const v of items) {
		const feedSlug = String(v.url || '').replace(/\/$/, '').split('/').pop() || '';
		if (!feedSlug) continue;
		const key = `${studio.domain}/${feedSlug}`;
		const wp = feedUrlToWp.get(key) ?? (wpBySlug.get(feedSlug)?.studio?.length ? wpBySlug.get(feedSlug) : undefined);
		const wpStudioOk = wp && wp.studio.some((id: number) => studioById.get(id)?.slug === studio.slug);
		const w = wpStudioOk ? wp : undefined;
		if (w) matchedWp.add(w.id);
		const date = w ? w.date.slice(0, 10) : registry[keyToSlug.get(key) ?? '']?.first || uploadDate(v.video_poster || v.thumbnails?.[0]) || today;
		let slug: string;
		if (w) { slug = w.slug; registry[slug] = { k: key, first: registry[slug]?.first || date }; keyToSlug.set(key, slug); } // WP slug stays canonical
		else slug = claimSlug(key, feedSlug, date);
		if (scenes.has(slug)) continue;
		const cats = new Set<string>();
		for (const c of v.category || []) { const s = normCat(c); if (s) { cats.add(s); if (!catNames.has(s)) catNames.set(s, decode(c)); } }
		if (w) for (const id of w.categories) { const t = catById.get(id); if (t && t.slug !== 'uncategorized') cats.add(t.slug); }
		const models = new Set<string>();
		for (const n of v.models || []) { const s = slugify(n); if (s) { models.add(s); if (!modelNames.has(s)) modelNames.set(s, decode(n).trim()); } }
		if (w) for (const id of w.model) { const t = modelById.get(id); if (t) models.add(t.slug); }
		const tr: Record<string, string> = v.trailers || {};
		const pick = (re: RegExp) => stripToken(Object.entries(tr).find(([k]) => re.test(k))?.[1] || '');
		const mp4 = pick(/HQ/) || pick(/HD/) || Object.values(tr).map(stripToken)[0] || '';
		const mp4hd = pick(/4K/) || pick(/5K/) || '';
		const embM = /src='([^']+)'/.exec(v.embed_link || '') || /src="([^"]+)"/.exec(v.embed_link || '');
		const desc = w ? cleanProse(w.content) : cleanProse(v.description || '');
		const poster = v.video_poster || v.slider_image || v.thumbnails?.[0] || (w && wpMedia[w.featured_media]) || '';
		scenes.set(slug, {
			s: slug, t: decode(w?.title || v.name || '').trim(), st: studio.slug, d: date || today, len: toSec(v.length),
			m: [...models], c: [...cats], p: poster, th: (v.thumbnails || []).slice(0, 5),
			...(mp4 ? { mp4 } : {}), ...(mp4hd ? { mp4hd } : {}), ...(embM ? { emb: embM[1].replace(/\/$/, '') + '/' } : {}),
			aff: `https://${studio.domain}/video/${feedSlug}/?link_data=${studio.token}`,
			ix: true, desc, res: resOf(v.category || [], tr), fov: String(v.degrees?.[0] || '180'), pov: v.POV || undefined, src: 'vrb',
		});
	}
}

// ─── 3. WordPress scenes no longer in any feed: keep them (archived) ─────
let archived = 0;
for (const w of wpBySlug.values()) {
	if (matchedWp.has(w.id)) continue;
	const key = `wp:${w.id}`;
	const slug = claimSlug(key, w.slug, w.date.slice(0, 10));
	if (scenes.has(slug)) continue;
	const st = studioById.get(w.studio[0])?.slug || 'vr-bangers';
	const studio = STUDIOS.find((s) => s.slug === st) ?? STUDIOS[0];
	const c = w.content || '';
	const ifr = /<iframe[^>]+src="([^"]+)"/.exec(c)?.[1] || '';
	const aff = /class="btn-unlock"[^>]*href="([^"]+)"/.exec(c)?.[1] || /href="(https:\/\/[^"]+link_data=[^"]+)"/.exec(c)?.[1]
		|| `https://${studio.domain}/video/${w.slug}/?link_data=${studio.token}`;
	const len = /Length:<\/strong>\s*([\d:]+)/.exec(c)?.[1] || '';
	const isMp4 = /\.mp4/.test(ifr);
	scenes.set(slug, {
		s: slug, t: decode(w.title).trim(), st, d: w.date.slice(0, 10), len: toSec(len),
		m: w.model.map((id: number) => modelById.get(id)?.slug).filter(Boolean), c: w.categories.map((id: number) => catById.get(id)?.slug).filter((x: string) => x && x !== 'uncategorized'),
		p: wpMedia[w.featured_media] || '', th: [], ...(isMp4 ? { mp4: stripToken(ifr) } : ifr ? { emb: ifr } : {}),
		aff: aff.replace(/&amp;/g, '&'), ix: true, desc: cleanProse(c), res: /8k/i.test(c) ? '8K' : '4K', fov: '180', src: 'wp',
	});
	archived++;
}

// ─── 4. VRSmash (curated subset gets a page, the rest is partner-only) ────
// Workers Free (account on Free since 22. 12. 2026): max 20 000 static files per deploy, check-dist stops at 18 500.
// Each scene page costs 2 files (HTML + card thumbnail); listings (categories ≤ 10 pages, models, /vr-porn/, studios),
// sitemaps and assets are reserved below. The VR Bangers network + archived WordPress scenes always keep their page;
// VRSmash fills what is left, best first (GSC impressions > hot performer > niche intent > curated), newest within a tier.
// Demoted VRSmash scenes become partner cards and their URL 301s (404 Worker, fallback.json `gone`) to their model/category.
const FILE_BUDGET = Number(process.env.DVR_FILE_BUDGET || 17900); // hard stop in check-dist: 18 500
const LISTING_RESERVE = Number(process.env.DVR_LISTING_RESERVE || 3600);
const SCENE_MAX = Math.floor((FILE_BUDGET - LISTING_RESERVE) / 2);
const GSC_KEEP = new Set(readFileSync(join(SEED, 'gsc-keep.txt'), 'utf8').split('\n').filter((l) => l.startsWith('/')).map((l) => l.replace(/^\/|\/$/g, '')));
const partner: { t: string; p: string; aff: string; len: number; d: string; m: string[]; c: string[]; res: string }[] = [];
const vsCand: { scene: Scene; score: number; part: (typeof partner)[number] }[] = [];
const gone: Scene[] = [];
let vsIx = 0;
const vsTxt = await fetchText(VRSMASH_FEED, 'vrsmash.txt');
if (vsTxt) {
	const rows = vsTxt.split('\n');
	stats.vrsmash = rows.length;
	for (const line of rows) {
		const f = line.split('| ');
		if (f.length < 10) continue;
		const [id, , url, len, date, title, tags, models, poster] = f;
		const m = /\/video\/([^/?]+)/.exec(url);
		if (!m || !/^https:\/\/(www\.)?vrsmash\.com\//.test(url)) continue;
		const tagList = tags.split(',').map((x) => x.trim()).filter(Boolean);
		const modelList = models.split(',').map((x) => x.trim()).filter(Boolean);
		const cats = [...new Set(tagList.map(normCat).filter(Boolean))];
		const res = resOf(tagList);
		const t = decode(title).trim();
		const lowQuality = /\bPMV\b|compilation|music video/i.test(t) || tagList.includes('PMV') || (tagList.includes('CGI') && !modelList.length);
		const key = `vrsmash.com/${m[1]}`;
		// Never shadow a VRB scene (VRSmash re-lists some of them; the VRB copy has a real trailer).
		const dup = scenes.has(m[1]) && !keyToSlug.get(key);
		// Curated: recent (since 07/2025), 8K+, a named performer, 25+ minutes → ~4k pages. Tune VRSMASH_SINCE to grow it slowly.
		const curated = !lowQuality && date.slice(0, 10) >= VRSMASH_SINCE && (res === '8K' || res === '12K') && modelList.length > 0 && toSec(len) >= 1500;
		// Niche intents where the VRB network is thin but search demand is high (Ahrefs US 11/2026: "vr hentai" 24k, "trans vr porn" 8k,
		// "gay vr porn" 7k, "{name} vr"). Animated scenes are short and have no performer by nature, so they skip the curated rule.
		const pmv = /\bPMV\b|compilation|music video/i.test(t) || tagList.includes('PMV');
		const niche = !pmv && (
			((tagList.includes('Hentai') || tagList.includes('CGI') || tagList.includes('Anime')) && date >= '2024' && toSec(len) >= 90) ||
			(tagList.includes('Gay') && toSec(len) >= 600) ||
			(tagList.some((x) => /^trans/i.test(x)) && date >= '2025' && modelList.length > 0 && toSec(len) >= 600) ||
			(modelList.some((n) => HOT_MODELS.has(slugify(n))) && toSec(len) >= 600) ||
			// Parodies feed the franchise pages ("overwatch vr porn" 600/mo, "star wars vr porn" 300/mo, KD 0–17).
			((/parody/i.test(t) || tagList.includes('Parody')) && date >= '2024' && toSec(len) >= 300));
		const indexable = !dup && !!poster && (curated || niche);
		if (indexable) {
			const slug = claimSlug(key, m[1], date.slice(0, 10));
			for (const n of modelList) { const s = slugify(n); if (s && !modelNames.has(s)) modelNames.set(s, n); }
			for (const tg of tagList) { const s = normCat(tg); if (s && !catNames.has(s)) catNames.set(s, decode(tg)); }
			const scene: Scene = {
				s: slug, t, st: 'vrsmash', d: date.slice(0, 10), len: toSec(len), m: modelList.map(slugify), c: cats, p: poster.trim(), th: [],
				aff: url.trim(), ix: true, desc: '', res, fov: tagList.includes('360') ? '360' : '180', src: 'vrsmash', ext: id,
			};
			const score = (GSC_KEEP.has(slug) ? 1000 : 0) + (modelList.some((n) => HOT_MODELS.has(slugify(n))) ? 100 : 0) + (niche ? 50 : 0) + (curated ? 20 : 0);
			vsCand.push({ scene, score, part: { t, p: poster.trim(), aff: url.trim(), len: toSec(len), d: date.slice(0, 10), m: modelList.slice(0, 3), c: cats.slice(0, 6), res } });
		} else if (!dup && !lowQuality && poster) {
			partner.push({ t, p: poster.trim(), aff: url.trim(), len: toSec(len), d: date.slice(0, 10), m: modelList.slice(0, 3), c: cats.slice(0, 6), res });
		}
	}
}
{
	const room = Math.max(0, SCENE_MAX - scenes.size);
	vsCand.sort((a, b) => b.score - a.score || b.scene.d.localeCompare(a.scene.d) || a.scene.s.localeCompare(b.scene.s));
	for (const [i, c] of vsCand.entries()) {
		if (i < room) { scenes.set(c.scene.s, c.scene); vsIx++; }
		else { gone.push(c.scene); partner.push(c.part); }
	}
	stats.vrsmashCut = gone.length;
}

// ─── 4b. Images that lived on the old WordPress (now locked) → local copies in public/legacy ──
const legacyName = (u: string) => u.split('/').pop()!.replace(/\.[a-z0-9]+$/i, '').toLowerCase().replace(/[^a-z0-9._-]/g, '-') + '.webp';
for (const s of scenes.values()) {
	if (s.p && /\/\/(www\.)?dudevr\.com\/wp-content\/uploads\//.test(s.p)) {
		const f = legacyName(s.p);
		s.p = existsSync(join(ROOT, 'public/legacy', f)) ? `/legacy/${f}` : '';
	}
}

// ─── 5. Taxonomies ────────────────────────────────────────────────────────
const all = [...scenes.values()].sort((a, b) => (b.d === a.d ? a.s.localeCompare(b.s) : b.d.localeCompare(a.d)));
// Money pages (Bing traffic drivers) get the whole matching intent, not just the literal tag:
//  - free-vr-porn: the full free scenes (flag free=1, shown first) + every scene with a free 180° trailer
//  - anime: anime + hentai + CGI-animated scenes
//  - the other keyword pages (content gap 11/2026) collect their synonym tags; the source tags keep their own pages/URLs
// [category slug, display name, title regex]. Existing tag slugs (overwatch, star-wars, marvel…) keep their URLs.
const FRANCHISES: [string, string, RegExp][] = [
	['overwatch', 'Overwatch', /\boverwatch\b|\bd\.va\b|widowmaker/i],
	['star-wars', 'Star Wars', /star wars|\bleia\b|ahsoka|mandalorian|\bjedi\b|\bsith\b|\bpadm[eé]\b/i],
	['cyberpunk', 'Cyberpunk', /cyberpunk/i],
	['one-piece', 'One Piece', /one piece|nico robin|boa hancock/i],
	['marvel', 'Marvel', /marvel|black widow|scarlet witch|spider-?(man|gwen|woman)|\bwanda\b|x-men|deadpool|elektra|avengers|she-hulk|captain marvel/i],
	['dc-comics', 'DC Comics', /harley quinn|batman|catwoman|wonder woman|poison ivy|supergirl|\bdc\b/i],
	['final-fantasy', 'Final Fantasy', /final fantasy|\btifa\b|aerith/i],
	['genshin-impact', 'Genshin Impact', /genshin/i],
	['resident-evil', 'Resident Evil', /resident evil|ada wong|jill valentine|lady dimitrescu/i],
	['league-of-legends', 'League of Legends', /league of legends|\blol:|\bahri\b|\bjinx\b|arcane/i],
	['pokemon', 'Pokémon', /pok[eé]mon/i],
	['wednesday', 'Wednesday Addams', /wednesday addams|\bwednesday\b.*parody/i],
	['the-witcher', 'The Witcher', /witcher|yennefer|triss merigold/i],
	['game-of-thrones', 'Game of Thrones', /game of thrones|daenerys|cersei|khaleesi/i],
	['tomb-raider', 'Tomb Raider', /tomb raider|lara croft/i],
	['mortal-kombat', 'Mortal Kombat', /mortal kombat/i],
	['lord-of-the-rings', 'Lord of the Rings', /lord of the rings|galadriel|hobbit|arwen/i],
	['harry-potter', 'Harry Potter', /harry potter|hermione|hogwarts/i],
	['zelda', 'Zelda', /\bzelda\b/i],
	['naruto', 'Naruto', /naruto|hinata hyuga|tsunade/i],
	['fortnite', 'Fortnite', /fortnite/i],
	['disney', 'Disney', /disney|\b(frozen|moana|rapunzel|cinderella|ariel)\b.*parody/i],
];
const UNIONS: [string, (s: Scene) => boolean][] = [
	['anime', (s) => s.c.includes('hentai') || s.c.includes('cgi-vr-porn')],
	['trans', (s) => s.st === 'vrb-trans' || ['shemale-fucks-girl', 'shemale-fucks-guy', 'trans-fucks-guy', 'trans-fucks-girl', 'ladyboy'].some((c) => s.c.includes(c))],
	['gay', (s) => s.st === 'vrb-gay' || s.c.includes('twinks') || s.c.includes('bear')],
	['passthrough', (s) => s.st === 'ar-porn' || s.c.includes('ai-passthrough')],
	['bbw', (s) => s.c.includes('chubby')],
	['for-women', (s) => s.c.includes('for-girls')],
	['compilation', (s) => s.c.includes('compilations')],
	['feet', (s) => s.c.includes('footjob')],
	['best-vr-porn', (s) => s.c.some((c) => /^best-of-20\d\d$/.test(c) || c === '2025-top-100-videos' || c === 'best-ar-porn-of-2025' || c === 'award-winning')],
	['parody', (s) => /\bparody\b/i.test(s.t)],
	// Franchise pages: the feeds tag parodies inconsistently, the titles don't lie ("Overwatch: Mei (A Porn Parody)").
	...FRANCHISES.map(([slug, , re]) => [slug, (s: Scene) => re.test(s.t)] as [string, (s: Scene) => boolean]),
];
for (const [slug, name] of FRANCHISES) catNames.set(slug, name);
const FRANCHISE_SET = new Set(FRANCHISES.map(([slug]) => slug));
for (const s of all) {
	if (s.c.includes('free-vr-porn') || s.c.includes('free-video')) (s as any).free = 1;
	if ((s as any).free || s.mp4) { if (!s.c.includes('free-vr-porn')) s.c.push('free-vr-porn'); }
	for (const [cat, test] of UNIONS) if (!s.c.includes(cat) && test(s)) s.c.push(cat);
}
catNames.set('best-vr-porn', 'Best VR Porn');
const catCount = new Map<string, number>(), modelCount = new Map<string, number>();
for (const s of all) { for (const c of s.c) catCount.set(c, (catCount.get(c) || 0) + 1); for (const m of s.m) modelCount.set(m, (modelCount.get(m) || 0) + 1); }
const wpCatSet = new Set(wpCats.map((t) => t.slug)), wpModelSet = new Set(wpModels.map((t) => t.slug));
const catPages = [...catCount.keys(), ...wpCatSet].filter((c, i, a) => a.indexOf(c) === i && c !== 'uncategorized' && c !== 'guides')
	.filter((c) => wpCatSet.has(c) || (catCount.get(c) || 0) >= (FRANCHISE_SET.has(c) ? 5 : 12));
// Every VR Bangers-network performer gets a page (studio prose links to them); VRSmash-only names need 2+ scenes.
const vrbModels = new Set(all.filter((s) => s.src !== 'vrsmash').flatMap((s) => s.m));
const modelPages = [...new Set([...modelCount.keys(), ...wpModelSet])].filter((m) => wpModelSet.has(m) || vrbModels.has(m) || (modelCount.get(m) || 0) >= 2 || (HOT_MODELS.has(m) && (modelCount.get(m) || 0) >= 1));
const catKeep = new Set(catPages), modelKeep = new Set(modelPages);
for (const s of all) { s.c = s.c.filter((c) => catKeep.has(c)); s.m = s.m.filter((m) => modelKeep.has(m)); }

// ─── 5b. Internal links inside prose: every href must hit a real page (else remap or unwrap) ──
const studioSet = new Set(STUDIOS.map((x) => x.slug));
const sceneSet = new Set(all.map((x) => x.s));
const feedSlugToScene = new Map<string, string>();
for (const [slug, e] of Object.entries(registry)) { const m = /\/([^/]+)$/.exec(e.k); if (m && sceneSet.has(slug)) feedSlugToScene.set(m[1], slug); }
const STATIC_PATHS = new Set(['/', '/vr-porn/', '/category-archive/', '/studios/', '/models/', '/about/', '/contact/', '/dmca/', '/affiliate-disclosure/',
	'/privacy-cookies/', '/cookie-policy/', '/2257/', '/terms/', '/vr-cams/', '/guides/', '/how-to-watch-vr-porn-on-quest/', '/best-vr-porn-sites/', ...wpPosts.filter((p) => !p.studio?.length).map((p) => `/${p.slug}/`)]);
const ALIAS: Record<string, string> = { '/categories/': '/category-archive/', '/videos/': '/vr-porn/', '/video/': '/vr-porn/', '/pornstars/': '/models/', '/vr-porn-videos/': '/vr-porn/' };
let linkFixed = 0, linkDropped = 0;
function resolvePath(path: string): string | null {
	let p = path.split(/[?#]/)[0].toLowerCase();
	if (!p.endsWith('/')) p += '/';
	if (STATIC_PATHS.has(p)) return p;
	if (ALIAS[p]) return ALIAS[p];
	const seg = p.split('/').filter(Boolean);
	if (seg.length === 1 && sceneSet.has(seg[0])) return p;
	if (seg[0] === 'category' && seg[1]) { const c = catKeep.has(seg[1]) ? seg[1] : CAT_SYNONYMS[seg[1]] ?? normCat(seg[1]); return c && catKeep.has(c) ? `/category/${c}/` : null; }
	if (seg[0] === 'model' && seg[1]) return modelKeep.has(seg[1]) ? `/model/${seg[1]}/` : null;
	if (seg[0] === 'studio' && seg[1]) return studioSet.has(seg[1]) ? `/studio/${seg[1]}/` : null;
	if ((seg[0] === 'video' || seg[0] === 'videos') && seg[1]) { const sc = sceneSet.has(seg[1]) ? seg[1] : feedSlugToScene.get(seg[1]); return sc ? `/${sc}/` : null; }
	return null;
}
const fixLinks = (html: string) => html.replace(/<a href="(\/[^"]*)">([\s\S]*?)<\/a>/g, (m, href: string, txt: string) => {
	const to = resolvePath(href);
	if (to === null) { linkDropped++; if (process.env.DVR_DEBUG_LINKS) console.log("drop", href); return txt; }
	if (to !== href) linkFixed++;
	return `<a href="${to}">${txt}</a>`;
});
for (const s of all) if (s.desc) s.desc = fixLinks(s.desc);

// VRSmash has no studio token: reuse the affiliate link_data of its feed (aff_id in every scene URL) on the home page.
const vsLink = /[?&]link_data=([^&]+)/.exec(all.find((x) => x.st === 'vrsmash')?.aff || '')?.[1];
const vrsmashHome = vsLink ? `https://www.vrsmash.com/?link_data=${vsLink}` : 'https://www.vrsmash.com/';
const terms = {
	studios: STUDIOS.map((s) => ({ slug: s.slug, name: s.name, domain: s.domain, aff: s.token ? `https://${s.domain}/?link_data=${s.token}` : vrsmashHome,
		count: all.filter((x) => x.st === s.slug).length, desc: fixLinks(cleanProse(wpStudios.find((w) => w.slug === s.slug)?.description || '')) })),
	categories: catPages.map((slug) => { const w = wpCats.find((t) => t.slug === slug);
		return { slug, name: decode(w?.name || catNames.get(slug) || slug), count: catCount.get(slug) || 0, desc: fixLinks(cleanProse(w?.description || '')) }; })
		.sort((a, b) => b.count - a.count),
	models: modelPages.map((slug) => { const w = wpModels.find((t) => t.slug === slug);
		const first = all.find((x) => x.m.includes(slug));
		return { slug, name: decode(w?.name || modelNames.get(slug) || slug), count: modelCount.get(slug) || 0, desc: fixLinks(cleanProse(w?.description || '')),
			img: first?.th?.[1] || first?.th?.[0] || first?.p || '' }; })
		.sort((a, b) => b.count - a.count),
	franchises: FRANCHISES.map(([slug]) => slug).filter((c) => catKeep.has(c)),
};

// ─── 6. Write ─────────────────────────────────────────────────────────────
writeFileSync(join(OUT, 'scenes.json'), JSON.stringify(all));
writeFileSync(join(OUT, 'partner.json'), JSON.stringify(partner.sort((a, b) => b.d.localeCompare(a.d))));
writeFileSync(join(OUT, 'terms.json'), JSON.stringify(terms));
writeFileSync(join(OUT, 'meta.json'), JSON.stringify({ built: new Date().toISOString(), stats, scenes: all.length, archived, vrsmashIndexed: vsIx, partner: partner.length }));
// Fallback index for the 404 Worker (worker/index.ts): only slugs + names, no prose.
writeFileSync(join(OUT, 'fallback.json'), JSON.stringify({
	cats: terms.categories.filter((c) => c.count > 0).map((c) => [c.slug, c.count]),
	syn: Object.fromEntries(Object.entries(CAT_SYNONYMS).filter(([, v]) => catKeep.has(v))),
	models: terms.models.filter((m) => m.count > 0).map((m) => m.slug),
	studios: STUDIOS.map((x) => x.slug),
	scenes: all.map((x) => x.s),
	feed: Object.fromEntries([...feedSlugToScene].filter(([k, v]) => k !== v)),
	// demoted VRSmash scenes (file budget) → their first performer page, else their most specific category, else the studio
	gone: Object.fromEntries(gone.map((g) => {
		const m = g.m.map(slugify).find((x) => modelKeep.has(x) && (modelCount.get(x) || 0) > 0);
		const c = g.c.filter((x) => catKeep.has(x) && (catCount.get(x) || 0) > 0).sort((a, b) => (catCount.get(a) || 0) - (catCount.get(b) || 0))[0];
		return [g.s, m ? `/model/${m}/` : c ? `/category/${c}/` : '/studio/vrsmash/'];
	})),
}));
// Registry only grows; sort for stable diffs.
writeFileSync(join(SEED, 'registry.json'), JSON.stringify(Object.fromEntries(Object.entries(registry).sort(([a], [b]) => a.localeCompare(b))), null, 0).replace(/},"/g, '},\n"') + '\n');

console.log('feeds', stats);
console.log(`internal prose links: ${linkFixed} remapped, ${linkDropped} unwrapped (no such page)`);
console.log(`scene budget ${SCENE_MAX} (files ${FILE_BUDGET} − listings ${LISTING_RESERVE}, ÷2) · VRSmash candidates ${vsCand.length}, cut ${gone.length}`);
console.log(`scenes ${all.length} (archived WP ${archived}, VRSmash pages ${vsIx}) · partner cards ${partner.length} · categories ${catPages.length} · models ${modelPages.length}`);
