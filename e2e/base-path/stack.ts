// docker compose plumbing for one target's stack.

import { execFileSync, spawnSync, type SpawnSyncReturns } from 'node:child_process';
import path from 'node:path';
import { composeProject, CREDENTIALS, IMAGE, type Target } from './targets.ts';

const HERE = import.meta.dirname;

export const binaryPath = (target: Target) =>
	path.join(HERE, '.bin', target.base ? 'evidence-reports' : 'evidence-root');

export function composeEnv(target: Target, overrides: Record<string, string> = {}) {
	return {
		...process.env,
		E2E_PORT: String(target.port),
		E2E_DEV_PORT: String(target.devPort),
		E2E_BASE_PATH: target.basePathEnv,
		E2E_BINARY: binaryPath(target),
		E2E_IMAGE: IMAGE,
		...overrides
	};
}

function composeArgs(target: Target) {
	return [
		'compose',
		'--project-name',
		composeProject(target),
		'--project-directory',
		HERE,
		'-f',
		path.join(HERE, 'compose.yml'),
		'-f',
		path.join(HERE, target.kind === 'binary' ? 'compose.binary.yml' : 'compose.image.yml')
	];
}

/** Run `docker compose <args>` for the target; returns the result, never throws. */
export function compose(
	target: Target,
	args: string[],
	env: Record<string, string> = {}
): SpawnSyncReturns<string> {
	return spawnSync('docker', [...composeArgs(target), ...args], {
		cwd: HERE,
		env: composeEnv(target, env),
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024
	});
}

/** Like compose(), but throws with the output on a non-zero exit. */
export function composeOrThrow(target: Target, args: string[], env: Record<string, string> = {}) {
	const result = compose(target, args, env);
	if (result.status !== 0) {
		throw new Error(
			`docker compose ${args.join(' ')} failed (${result.status}):\n${result.stdout}\n${result.stderr}`
		);
	}
	return result.stdout;
}

export function logs(target: Target): string {
	const result = compose(target, ['logs', '--no-color', '--timestamps']);
	return `${result.stdout}\n${result.stderr}`;
}

const authHeader = `Basic ${Buffer.from(`${CREDENTIALS.username}:${CREDENTIALS.password}`).toString('base64')}`;

/** Poll a URL until it answers 200. Readiness by response, never by sleeping a fixed time. */
export async function waitForHttp(url: string, timeoutMs = 60_000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	let last = '';
	while (Date.now() < deadline) {
		try {
			const res = await fetch(url, { headers: { authorization: authHeader }, redirect: 'manual' });
			if (res.status === 200) return;
			last = `HTTP ${res.status}`;
		} catch (err) {
			last = err instanceof Error ? err.message : String(err);
		}
		await new Promise((r) => setTimeout(r, 250));
	}
	throw new Error(`${url} not ready after ${timeoutMs} ms (last: ${last})`);
}

export const appUrl = (target: Target, p = '/') =>
	`http://localhost:${target.port}${target.base}${p}`;

/** Bring the target's stack up and wait until the app answers through nginx. */
export async function up(target: Target): Promise<void> {
	down(target);
	composeOrThrow(target, ['up', '--detach', '--wait', 'postgres']);
	composeOrThrow(target, ['up', '--detach', 'app', 'nginx']);
	await waitForHttp(appUrl(target, '/'));
}

export function down(target: Target): void {
	compose(target, ['--profile', 'dev', 'down', '--volumes', '--remove-orphans', '--timeout', '5']);
}

/** Every compose project this harness may have left running. */
export function leftoverProjects(): string[] {
	const out = execFileSync('docker', ['compose', 'ls', '--all', '--quiet'], { encoding: 'utf8' });
	return out
		.split('\n')
		.map((l) => l.trim())
		.filter((l) => l.startsWith('evd-bp-'));
}
