// The CLI binary itself: startup URL, `evidence dev`, and docs/validate parity
// between a root build and this target's build.
import { expect, test } from '../fixtures.ts';
import { binaryPath, compose, composeOrThrow, waitForHttp } from '../stack.ts';
import { TARGETS } from '../targets.ts';

test.describe('CLI binary @binary', () => {
	test('serve prints the startup URL with the base', async ({ target }) => {
		const out = composeOrThrow(target, ['logs', '--no-color', 'app']);
		expect(out).toContain(`Ready at http://localhost:3000${target.base ? `${target.base}/` : ''}`);
	});

	test('evidence dev renders and polls under the base', async ({ page, target }) => {
		composeOrThrow(target, ['--profile', 'dev', 'up', '--detach', 'dev']);
		try {
			const devBase = `http://localhost:${target.devPort}${target.base}`;
			await waitForHttp(`${devBase}/`);
			const logs = composeOrThrow(target, ['logs', '--no-color', 'dev']);
			expect(logs).toContain(
				`Ready at http://localhost:3000${target.base ? `${target.base}/` : ''}`
			);

			const poll = page.waitForResponse((r) => r.url().includes('/api/project-changed'));
			await page.goto(`${devBase}/`);
			await expect(page.getByRole('heading', { name: 'Base path fixture' })).toBeVisible();
			const res = await poll;
			expect(new URL(res.url()).pathname).toBe(`${target.base}/api/project-changed`);
			expect(res.status()).toBe(200);
		} finally {
			compose(target, ['--profile', 'dev', 'stop', 'dev']);
		}
	});

	test('docs and validate match a root build', async ({ target }) => {
		test.skip(!target.base, 'the root build is the reference');
		const root = TARGETS.find((t) => t.name === 'binary-root')!;
		const run = (args: string[], binaryOf = target) =>
			compose(target, ['run', '--rm', '-T', 'app', ...args], {
				E2E_BINARY: binaryPath(binaryOf)
			});
		for (const args of [
			['docs', 'list', '--json'],
			['docs', 'search', 'bar chart', '--json'],
			['validate']
		]) {
			const ours = run(args);
			const reference = run(args, root);
			expect(ours.status, args.join(' ')).toBe(reference.status);
			expect(ours.stdout, args.join(' ')).toBe(reference.stdout);
		}
	});
});
