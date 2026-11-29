/**
 * Writes generated assets from src/config so the page, Cloudflare edge, and
 * Vercel share one definition: compiled options/limits/labels, public/_headers,
 * and SEO files (robots.txt, sitemap.xml, manifest.webmanifest) from SITE_URL.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

const root = new URL('../', import.meta.url);
const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 };

/** The output text of a TypeScript transform, or an error naming why it failed. */
function text(source, { outputText, diagnostics = [] }) {
  if (diagnostics.length === 0) return outputText;
  const why = diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' '));
  throw new Error(`${source}: ${why.join('; ')}`);
}

/** Write `body` to `path` under a line (in `comment` syntax) naming its source. */
function emit({ path, source, body, comment = '//' }) {
  const banner = comment
    ? `${comment} Generated from ${source} by scripts/build-assets.mjs. Edit that file, not this one.\n`
    : '';
  writeFileSync(new URL(path, root), banner + body);
}

const read = (path) => readFileSync(new URL(path, root), 'utf8');
const compile = (path) => text(path, ts.transpileModule(read(path), { compilerOptions }));
const declare = (path) => text(path, ts.transpileDeclaration(read(path), { compilerOptions }));

mkdirSync(new URL('public/js/shared/', root), { recursive: true });
for (const name of ['options', 'limits', 'labels']) {
  const source = `src/config/${name}.ts`;
  emit({ path: `public/js/shared/${name}.js`, source, body: compile(source) });
  emit({ path: `public/js/shared/${name}.d.ts`, source, body: declare(source) });
}

const POLICY = 'src/config/security-policy.ts';
const { headersFile } = await import(`data:text/javascript,${encodeURIComponent(compile(POLICY))}`);
emit({ path: 'public/_headers', source: POLICY, body: headersFile(), comment: '#' });

const SITE = 'src/config/site.ts';
const { SITE_URL } = await import(`data:text/javascript,${encodeURIComponent(compile(SITE))}`);
emit({
  path: 'public/robots.txt',
  source: SITE,
  body: `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
  comment: '#',
});
emit({
  path: 'public/sitemap.xml',
  source: SITE,
  body: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${SITE_URL}/</loc>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`,
  comment: '',
});
emit({
  path: 'public/manifest.webmanifest',
  source: SITE,
  body:
    JSON.stringify(
      {
        name: 'BreathePure',
        short_name: 'BreathePure',
        description:
          'Live urban air quality readings, low-emission daily routines, and AI-explained health guidance.',
        start_url: '/',
        id: `${SITE_URL}/`,
        display: 'standalone',
        background_color: '#f6f8f7',
        theme_color: '#0e5a4f',
        icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
      null,
      2,
    ) + '\n',
  comment: '',
});

mkdirSync(new URL('public/.well-known/', root), { recursive: true });
emit({
  path: 'public/.well-known/security.txt',
  source: SITE,
  body: [
    '# RFC 9116. If you have found a vulnerability in BreathePure, this is where to',
    '# send it. Please do not include real personal details in your report; see SECURITY.md.',
    '',
    'Contact: https://github.com/bajaysingh1710/breathepure/security/advisories/new',
    'Expires: 2027-11-20T00:00:00.000Z',
    'Preferred-Languages: en',
    `Canonical: ${SITE_URL}/.well-known/security.txt`,
    'Policy: https://github.com/bajaysingh1710/breathepure/blob/main/SECURITY.md',
    '',
  ].join('\n'),
  comment: '#',
});
