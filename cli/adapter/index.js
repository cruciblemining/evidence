/**
 * Custom SvelteKit adapter for building a single executable CLI
 * Based on jesterkit/exe-sveltekit, simplified for our needs
 */

import { join, dirname, extname } from 'path';
import { writeFile, readdir, stat, readFile, mkdir } from 'fs/promises';
import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import { gzipSync } from 'zlib';
import { parse, relative, normalize } from 'path';

// ============================================================================
// Constants
// ============================================================================

const ADAPTER_NAME = 'evd-adapter';
const BUILD_DIR = `.svelte-kit/${ADAPTER_NAME}`;
const TARGETS_MAP = {
	'linux-x64': 'bun-linux-x64',
	'linux-arm64': 'bun-linux-arm64',
	'macos-arm64': 'bun-darwin-arm64',
	'darwin-arm64': 'bun-darwin-arm64',
	'darwin-x64': 'bun-darwin-x64',
	'windows-x64': 'bun-windows-x64'
};

// ============================================================================
// Asset Embedding
// ============================================================================

// Compressible-by-extension; images/fonts are already compressed formats.
const GZIP_EXTENSIONS = new Set([
	'.js',
	'.mjs',
	'.css',
	'.html',
	'.json',
	'.svg',
	'.txt',
	'.xml',
	'.map',
	'.wasm',
	'.webmanifest'
]);
// Below this, gzip framing overhead eats the gain.
const GZIP_MIN_BYTES = 1024;

const MIME_BY_EXT = {
	'.js': 'text/javascript',
	'.mjs': 'text/javascript',
	'.css': 'text/css',
	'.html': 'text/html',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.txt': 'text/plain',
	'.xml': 'application/xml',
	'.map': 'application/json',
	'.wasm': 'application/wasm',
	'.webmanifest': 'application/manifest+json',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.gif': 'image/gif',
	'.webp': 'image/webp',
	'.avif': 'image/avif',
	'.ico': 'image/x-icon',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
	'.otf': 'font/otf',
	'.eot': 'application/vnd.ms-fontobject',
	'.pdf': 'application/pdf'
};

function mimeFor(routePath) {
	return MIME_BY_EXT[extname(routePath).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * @param {Array<{filePath: string, routePath: string, varName: string, isPrerendered: boolean, gzipped?: boolean}>} assets
 * @param {string} buildDir
 */
async function compressAssets(assets, buildDir) {
	let saved = 0;
	for (const asset of assets) {
		if (!GZIP_EXTENSIONS.has(extname(asset.routePath).toLowerCase())) continue;
		const content = await readFile(asset.filePath);
		if (content.length < GZIP_MIN_BYTES) continue;
		const compressed = gzipSync(content, { level: 9 });
		if (compressed.length >= content.length) continue;
		const gzPath = join(
			buildDir,
			'gz',
			asset.isPrerendered ? 'prerendered' : 'client',
			asset.routePath
		);
		await mkdir(dirname(gzPath), { recursive: true });
		await writeFile(gzPath, compressed);
		saved += content.length - compressed.length;
		asset.filePath = gzPath;
		asset.gzipped = true;
	}
	return saved;
}

/**
 * @param {string} filePath
 * @returns {string}
 */
function generateVarName(filePath) {
	const { name, ext } = parse(filePath);
	let cleanName = name
		.replace(/[^a-zA-Z0-9]/g, '_')
		.replace(/_+/g, '_')
		.replace(/^_|_$/g, '');

	if (/^[0-9]/.test(cleanName)) cleanName = `asset_${cleanName}`;
	if (!cleanName) cleanName = 'asset';

	const normalizedPath = normalize(filePath).replace(/\\/g, '/');
	const pathHash = createHash('md5').update(normalizedPath).digest('hex').slice(0, 4);
	const extSuffix = ext.replace('.', '').toUpperCase();

	return `${cleanName}_${extSuffix}_${pathHash}`;
}

/**
 * @param {string} clientDir
 * @param {string} prerenderedDir
 * @returns {Promise<Array<{filePath: string, routePath: string, varName: string, isPrerendered: boolean}>>}
 */
async function discoverAssets(clientDir, prerenderedDir) {
	/** @type {Array<{filePath: string, routePath: string, varName: string, isPrerendered: boolean}>} */
	const assets = [];

	/**
	 * @param {string} dir
	 * @param {boolean} isPrerendered
	 */
	async function walk(dir, isPrerendered) {
		const exists = await stat(dir).catch(() => false);
		if (!exists) return;

		const entries = await readdir(dir);
		for (const entry of entries) {
			const fullPath = join(dir, entry);
			const stats = await stat(fullPath);

			if (stats.isDirectory()) {
				await walk(fullPath, isPrerendered);
			} else {
				const baseDir = isPrerendered ? prerenderedDir : clientDir;
				const routePath = '/' + relative(baseDir, fullPath).replace(/\\/g, '/');
				assets.push({
					filePath: fullPath,
					routePath,
					varName: generateVarName(routePath),
					isPrerendered
				});
			}
		}
	}

	await Promise.all([walk(clientDir, false), walk(prerenderedDir, true)]);
	return assets;
}

/**
 * @param {Array<{filePath: string, routePath: string, varName: string, isPrerendered: boolean}>} assets
 * @param {boolean} unpacked
 * @returns {string}
 */
function generateAssetImports(assets, unpacked) {
	const imports = assets
		.map((asset) => {
			const treeDir = asset.isPrerendered ? 'prerendered' : 'client';
			const relativePath = asset.gzipped
				? `../gz/${treeDir}${asset.routePath}`
				: `../${treeDir}${asset.routePath}`;
			return `import ${asset.varName} from "${relativePath}" with { type: "file" };`;
		})
		.join('\n');

	// In a compiled binary a file import is a path into the embedded filesystem.
	// In an unpacked bundle it's a path relative to the bundle directory, but the
	// CLI chdirs into the project, so resolve it against the bundle's own dir.
	const pathExpr = (varName) => (unpacked ? `resolvePath(import.meta.dir, ${varName})` : varName);

	const mapEntries = assets
		.map(
			(asset) =>
				`  ["${asset.routePath}", { path: ${pathExpr(asset.varName)}, type: "${mimeFor(asset.routePath)}", gzipped: ${asset.gzipped ? 'true' : 'false'} }]`
		)
		.join(',\n');

	return `// Auto-generated asset imports - DO NOT EDIT
// @ts-nocheck
${unpacked ? 'import { resolve as resolvePath } from "node:path";\n' : ''}export interface EmbeddedAsset {
	path: string;
	type: string;
	gzipped: boolean;
}

${imports}

export const assetMap: Map<string, EmbeddedAsset> = new Map([
${mapEntries}
]);
`;
}

/**
 * Overwrite the template's build-info.ts with this build's values, so code
 * outside SvelteKit (server.ts, docs.ts, validate.ts) knows the base path.
 * @param {string} cliDir
 * @param {{ basePath: string, unpacked: boolean }} info
 */
async function writeBuildInfo(cliDir, info) {
	const source = `// Auto-generated by the adapter - DO NOT EDIT
export const BASE_PATH: string = ${JSON.stringify(info.basePath)};
export const UNPACKED: boolean = ${info.unpacked ? 'true' : 'false'};
`;
	await writeFile(join(cliDir, 'build-info.ts'), source, 'utf-8');
}

// ============================================================================
// Adapter
// ============================================================================

/**
 * @param {{ out?: string, binaryName?: string, target?: string }} [options]
 * @returns {import('@sveltejs/kit').Adapter}
 */
export default function adapter(options = {}) {
	return {
		name: ADAPTER_NAME,

		/**
		 * @param {import('@sveltejs/kit').Builder} builder
		 */
		async adapt(builder) {
			// Allow target override from environment (for CI cross-compilation)
			const targetFromEnv = process.env.CLI_BUILD_TARGET;

			const opts = {
				out: 'dist',
				binaryName: 'evidence',
				...options,
				target: options.target || targetFromEnv
			};
			// Unpacked mode (container image): a plain Bun bundle in <out>/app
			// instead of a compiled binary, with assets as ordinary files that are
			// not gzipped, so the image entrypoint can rewrite the base path in them.
			const unpacked = process.env.EVIDENCE_BUILD_UNPACKED === '1';

			// Clean and create directories
			builder.rimraf(BUILD_DIR);
			builder.mkdirp(BUILD_DIR);
			builder.rimraf(opts.out);
			builder.mkdirp(opts.out);

			// Write SvelteKit output
			builder.writeClient(join(BUILD_DIR, 'client'));
			builder.writePrerendered(join(BUILD_DIR, 'prerendered'));
			builder.writeServer(join(BUILD_DIR, 'server'));
			builder.rimraf(join(BUILD_DIR, 'server', '_app'));
			builder.log.success('SvelteKit build complete');

			// Copy our CLI template
			const cliTemplatePath = join(process.cwd(), 'cli');
			builder.copy(cliTemplatePath, join(BUILD_DIR, 'temp-cli'));
			builder.log.success('CLI template copied');

			const basePath = builder.config.kit.paths.base;
			await writeBuildInfo(join(BUILD_DIR, 'temp-cli'), { basePath, unpacked });
			builder.log.success(`Build info written (base path: ${basePath || '/'})`);

			// Generate manifest
			const manifest = builder.generateManifest({ relativePath: './server' });
			const manifestModule = `const manifest = ${manifest};\nexport default manifest;`;
			await writeFile(join(BUILD_DIR, 'manifest.js'), manifestModule, 'utf-8');
			builder.log.success('Manifest generated');

			// Generate asset imports (the embedding magic)
			const assets = await discoverAssets(
				join(BUILD_DIR, 'client'),
				join(BUILD_DIR, 'prerendered')
			);
			if (!unpacked) {
				const savedBytes = await compressAssets(assets, BUILD_DIR);
				builder.log.success(`Assets gzipped (${(savedBytes / (1024 * 1024)).toFixed(1)} MB saved)`);
			}
			const assetImports = generateAssetImports(assets, unpacked);
			await writeFile(join(BUILD_DIR, 'temp-cli', 'assets.generated.ts'), assetImports, 'utf-8');
			builder.log.success(`Asset imports generated (${assets.length} files)`);

			// Compile
			const entryPoint = join(BUILD_DIR, 'temp-cli/index.ts');
			const isWindows = opts.target
				? opts.target.startsWith('windows-')
				: process.platform === 'win32';
			const outFile = join(opts.out, opts.binaryName + (isWindows ? '.exe' : ''));
			const outDir = join(opts.out, 'app');

			// Databricks kernel (CLI is Thrift-only) and vite (source-mode only) never load from the binary.
			// `svelte` condition: some Svelte libraries (e.g. runed 0.28) export nothing else.
			const bunArgs = [
				'build',
				...(unpacked ? ['--target=bun'] : ['--compile']),
				'--minify',
				'--conditions=svelte',
				'--external',
				'@databricks/databricks-sql-kernel-*',
				'--external',
				'vite'
			];
			if (opts.target && !unpacked) bunArgs.push(`--target=${TARGETS_MAP[opts.target]}`);
			bunArgs.push(entryPoint, ...(unpacked ? ['--outdir', outDir] : ['--outfile', outFile]));
			const result = spawnSync('bun', bunArgs, { stdio: 'inherit' });
			if (result.status !== 0) throw new Error(`bun build exited with code ${result.status}`);

			if (unpacked) {
				builder.log.success(`Unpacked bundle written: ${outDir} (run: bun ${outDir}/index.js)`);
				return;
			}

			const stats = await stat(outFile);
			const sizeMb = (stats.size / (1024 * 1024)).toFixed(1);
			builder.log.success(`Binary compiled: ${outFile} (${sizeMb} MB)`);
		},

		supports: {
			read: () => true
		}
	};
}
