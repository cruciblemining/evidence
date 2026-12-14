// `pnpm e2e:base-path [playwright args]`: build whatever the selected targets
// need and is missing, then run Playwright with the given arguments.
//
//   pnpm e2e:base-path                          all targets
//   pnpm e2e:base-path --project image-reports  one target
//   pnpm e2e:base-path --list                   list tests, build nothing
//   E2E_REBUILD=1 pnpm e2e:base-path            rebuild binaries and image first
//   E2E_IMAGE=<tag>                             use an existing image (CI)

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const HERE = path.resolve(import.meta.dirname, '..');
const REPO = path.resolve(HERE, '../..');
const BIN = path.join(HERE, '.bin');
const ALL = ['binary-root', 'binary-reports', 'image-root', 'image-reports', 'image-apps-bi'];

const args = process.argv.slice(2);
const rebuild = process.env.E2E_REBUILD === '1';

function selectedProjects() {
	const picked = [];
	for (let i = 0; i < args.length; i++) {
		if (args[i] === '--project') picked.push(args[++i]);
		else if (args[i].startsWith('--project=')) picked.push(args[i].slice('--project='.length));
	}
	return picked.length ? picked : ALL;
}

function run(cmd, cmdArgs, opts = {}) {
	console.log(`\n$ ${cmd} ${cmdArgs.join(' ')}`);
	const result = spawnSync(cmd, cmdArgs, { stdio: 'inherit', ...opts });
	if (result.status !== 0) process.exit(result.status ?? 1);
}

function buildBinary(name, basePath) {
	const dest = path.join(BIN, name);
	if (existsSync(dest) && !rebuild) return;
	run('pnpm', ['cli:build'], {
		cwd: REPO,
		env: { ...process.env, EVIDENCE_BASE_PATH: basePath, EVIDENCE_BUILD_UNPACKED: '' }
	});
	mkdirSync(BIN, { recursive: true });
	copyFileSync(path.join(REPO, 'cli/dist/evidence'), dest);
}

function buildImage() {
	if (process.env.E2E_IMAGE) return;
	const tag = 'evidence-serve:e2e';
	const exists = spawnSync('docker', ['image', 'inspect', tag], { stdio: 'ignore' }).status === 0;
	if (exists && !rebuild) return;
	run('docker', ['build', '-t', tag, '-f', 'cli/Dockerfile.source', '.'], { cwd: REPO });
}

if (!args.includes('--list')) {
	const projects = selectedProjects();
	if (projects.includes('binary-root')) buildBinary('evidence-root', '');
	if (projects.includes('binary-reports')) buildBinary('evidence-reports', '/reports');
	if (projects.some((p) => p.startsWith('image-'))) buildImage();
}

run('pnpm', ['exec', 'playwright', 'test', ...args], { cwd: HERE });
