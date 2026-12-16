// Pages, links and assets in a browser. Every test also runs the same-origin
// catch-all from fixtures.ts.
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures.ts';
import { CREDENTIALS } from '../targets.ts';

/** Load a page and wait until it has hydrated, so clicks go through the router. */
async function open(page: Page, url: string) {
	await page.goto(url, { waitUntil: 'networkidle' });
}

test.describe('pages and data', () => {
	test('home renders query results under the base @ci', async ({ page, under }) => {
		await page.goto(under('/'));
		await expect(page.getByRole('heading', { name: 'Base path fixture' })).toBeVisible();
		await expect(page.getByText('Total amount: 250')).toBeVisible();
		expect(new URL(page.url()).pathname).toBe(under('/'));
	});

	test('cold load of a nested page', async ({ page, under }) => {
		await page.goto(under('/finance/margins'));
		await expect(page.getByRole('heading', { name: 'Margins' })).toBeVisible();
	});

	test('sidebar links point under the base and mark the current page', async ({
		browser,
		baseURL,
		page,
		under
	}) => {
		// First server render (no JavaScript): the nested page's link is active.
		const ssr = await browser.newContext({
			baseURL,
			javaScriptEnabled: false,
			httpCredentials: { ...CREDENTIALS, send: 'always' }
		});
		try {
			const ssrPage = await ssr.newPage();
			await ssrPage.goto(under('/finance/margins'));
			await expect(
				ssrPage.locator(`[data-sidebar="sidebar"] a[href="${under('/finance/margins')}"]`)
			).toHaveAttribute('data-active', 'true');
		} finally {
			await ssr.close();
		}

		const sidebar = page.locator('[data-sidebar="sidebar"]');

		await open(page, under('/detail'));
		await expect(page.getByRole('heading', { name: 'Detail page' })).toBeVisible();
		await expect(sidebar.locator(`a[href="${under('/detail')}"]`)).toHaveAttribute(
			'data-active',
			'true'
		);

		// Active state follows client-side navigation too.
		await sidebar
			.locator(`a[href="${under('/')}"]`)
			.first()
			.click();
		await expect(page).toHaveURL((u) => u.pathname === under('/'));
		await expect(sidebar.locator(`a[href="${under('/')}"][data-active="true"]`)).toHaveCount(1);
	});

	test('fonts and the custom_echart sandbox runtime load under the base', async ({
		page,
		under,
		sameOrigin
	}) => {
		await open(page, under('/charts'));
		await expect(page.getByRole('heading', { name: 'Charts' })).toBeVisible();
		await expect(page.locator('iframe').first()).toBeVisible();
		const frame = page.frameLocator('iframe').first();
		await expect(frame.locator('canvas').first()).toBeVisible({ timeout: 20_000 });

		const paths = sameOrigin.map((s) => new URL(s.url).pathname);
		expect(paths).toContain(under('/sandbox/echart-runtime.js'));
		const fonts = sameOrigin.filter((s) => /\.woff2?$/.test(new URL(s.url).pathname));
		expect(fonts.length).toBeGreaterThan(0);
		for (const f of fonts) expect(f.status).toBe(200);
	});

	test('area map fetches geojson_url from project static/ under the base', async ({
		page,
		under
	}) => {
		const geojson = page.waitForResponse((r) => r.url().endsWith('/regions.geojson'));
		await page.goto(under('/charts'));
		const response = await geojson;
		expect(new URL(response.url()).pathname).toBe(under('/regions.geojson'));
		expect(response.status()).toBe(200);
		await expect(page.locator('.maplibregl-canvas').first()).toBeAttached({ timeout: 20_000 });
	});
});

test.describe('author links', () => {
	test('markdown link navigates client-side under the base @ci', async ({ page, under }) => {
		await open(page, under('/'));
		await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));
		await page.getByRole('link', { name: 'Markdown detail' }).click();
		await expect(page).toHaveURL((u) => u.pathname === under('/detail'));
		await expect(page.getByRole('heading', { name: 'Detail page' })).toBeVisible();
		// Same document: the router navigated without a full load.
		expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(
			1
		);
	});

	test('untouched and prefixed hrefs', async ({ page, under }) => {
		await page.goto(under('/'));
		const href = (name: string) =>
			page.getByRole('link', { name, exact: true }).getAttribute('href');
		expect(await href('Markdown detail')).toBe(under('/detail'));
		expect(await href('Nested margins')).toBe(under('/finance/margins'));
		expect(await href('Relative detail')).toBe('detail');
		expect(await href('Section')).toBe('#section');
		expect(await href('Query string')).toBe('?region=QLD');
		expect(await href('Protocol relative')).toBe('//cdn.example.com/x.png');
		expect(await href('External')).toBe('https://example.com');
		// No prefix detection: /reports/q3 is a project path like any other.
		expect(await href('Already prefixed')).toBe(under('/reports/q3'));
	});

	test('link_button and table link column point under the base', async ({ page, under }) => {
		await open(page, under('/'));
		await expect(page.getByRole('link', { name: 'Link button detail' })).toHaveAttribute(
			'href',
			under('/detail')
		);
		// Table rows link to their `page` column; clicking a row navigates.
		await page.getByRole('cell', { name: 'VIC' }).click();
		await expect(page).toHaveURL((u) => u.pathname === under('/finance/margins'));
	});

	test('html block <a href> navigates under the base', async ({ page, under }) => {
		await open(page, under('/'));
		const frame = page.frameLocator('iframe').first();
		await frame.locator('#html-link').click();
		await expect(page).toHaveURL((u) => u.pathname === under('/detail'));
	});

	test('html block evidence.navigate carries filter params', async ({ page, under }) => {
		await open(page, `${under('/')}?region=QLD`);
		const frame = page.frameLocator('iframe').first();
		await frame.locator('#html-navigate').click();
		await expect(page).toHaveURL(
			(u) => u.pathname === under('/detail') && u.searchParams.get('region') === 'QLD'
		);
	});

	test('filter params carry across a markdown link', async ({ page, under }) => {
		await open(page, `${under('/')}?region=QLD`);
		await page.getByRole('link', { name: 'Markdown detail' }).click();
		await expect(page).toHaveURL(
			(u) => u.pathname === under('/detail') && u.searchParams.get('region') === 'QLD'
		);
	});

	test('browser back and forward stay under the base', async ({ page, under }) => {
		await open(page, under('/'));
		await page.getByRole('link', { name: 'Markdown detail' }).click();
		await expect(page).toHaveURL((u) => u.pathname === under('/detail'));
		await page.goBack();
		await expect(page).toHaveURL((u) => u.pathname === under('/'));
		await expect(page.getByRole('heading', { name: 'Base path fixture' })).toBeVisible();
		await page.goForward();
		await expect(page).toHaveURL((u) => u.pathname === under('/detail'));
		await expect(page.getByRole('heading', { name: 'Detail page' })).toBeVisible();
	});
});

test.describe('author assets', () => {
	test('markdown image and image tag load from static/ under the base', async ({ page, under }) => {
		await page.goto(under('/assets'));
		for (const name of ['Markdown logo', 'Image tag logo']) {
			const img = page.getByRole('img', { name });
			await expect(img).toHaveAttribute('src', under('/logo.png'));
			await expect
				.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
				.toBe(true);
		}
	});

	test('audio, file and iframe tags point under the base', async ({ page, under, request }) => {
		await page.goto(under('/assets'));
		await expect(page.locator('audio source')).toHaveAttribute('src', under('/clip.wav'));
		await expect(page.getByRole('link', { name: /Notes\.txt/ })).toHaveAttribute(
			'href',
			under('/notes.txt')
		);
		await expect(page.locator('iframe').first()).toHaveAttribute('src', under('/detail'));
		for (const p of ['/clip.wav', '/notes.txt']) {
			expect((await request.get(under(p))).status()).toBe(200);
		}
	});
});
