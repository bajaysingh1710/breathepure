/**
 * Tests for what public/index.html loads and declares: one module script,
 * JSON-LD structured data, four stylesheets, SEO metadata, and no third-party assets.
 */
import { beforeAll, expect, it } from 'vitest';
import { SITE_URL } from '../../src/config/site';
import { html } from '../support/markup.dom';
import { mountPage } from '../support/page.dom';
beforeAll(() => {
  mountPage();
});

it('has one module script, four stylesheets, no inline JS or style, no third-party asset', () => {
  expect([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0])).toEqual([
    '<script type="application/ld+json">',
    '<script type="module" src="/js/main.js">',
  ]);
  expect([...html.matchAll(/<link rel="stylesheet"/g)]).toHaveLength(4);
  expect(html).not.toMatch(/<style\b|\sstyle=/);
  expect(html).not.toMatch(/src="https?:\/\//);
});

it('declares SEO metadata, canonical URL, Open Graph, Twitter card, manifest, and JSON-LD', () => {
  expect(document.title.length).toBeLessThanOrEqual(60);
  const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
  expect(desc.length).toBeGreaterThan(20);
  expect(desc.length).toBeLessThanOrEqual(160);
  expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
    `${SITE_URL}/`,
  );
  expect(document.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe(
    '/manifest.webmanifest',
  );
  expect(document.querySelector('meta[property="og:title"]')).not.toBeNull();
  expect(document.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe(
    'summary',
  );
  const ld = document.querySelector('script[type="application/ld+json"]')?.textContent ?? '{}';
  expect(JSON.parse(ld)).toMatchObject({ '@type': 'WebApplication', name: 'BreathePure' });
});
