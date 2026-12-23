// npm ci && npm run build:loaders
import { build } from 'esbuild';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const vendor = path.join(root, 'vendor');
const addons = path.join(root, 'node_modules/three/examples/jsm');
const three = runInNewContext(await readFile(path.join(vendor, 'three.min.js'), 'utf8') + '\nTHREE');
const { version } = JSON.parse(await readFile(path.join(root, 'node_modules/three/package.json'), 'utf8'));
if (version.split('.')[1] !== three.REVISION) throw new Error('Three.js 与本地加载器版本不一致');

// Only expose exports actually present in the existing r186 runtime. A missing
// import fails at build time, and the IIFEs never bundle a second Three.js.
const useLocalThree = {
  name: 'aquarium-three',
  setup(builder) {
    // An IIFE has no import.meta.url. Resolve the default transcoder paths
    // against the project root, just like the HTML script tags.
    builder.onLoad({ filter: /\/KTX2Loader\.js$/ }, async ({ path: file }) => ({
      contents: (await readFile(file, 'utf8')).replace(
        /new URL\( '\.\.\/libs\/basis\/(basis_transcoder\.\w+)', import\.meta\.url \)\.toString\(\)/g,
        "'vendor/basis/$1'",
      ),
    }));
    builder.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'local-three' }));
    builder.onLoad({ filter: /.*/, namespace: 'local-three' }, () => ({
      contents: Object.keys(three).map(name =>
        `export const ${name} = /* @__PURE__ */ (() => globalThis.THREE.${name})();`).join('\n'),
    }));
  },
};

async function bundle(source, name, credit) {
  await build({
    stdin: { contents: source, resolveDir: root },
    outfile: path.join(vendor, name),
    bundle: true, format: 'iife', minify: true, target: 'es2020',
    banner: { js: `/* ${credit} */` },
    plugins: [useLocalThree],
  });
}

await bundle(`import { MeshoptDecoder } from 'meshoptimizer/decoder';
  window.MeshoptDecoder = MeshoptDecoder;`, 'meshopt_decoder.js', 'Meshoptimizer, MIT license in LICENSE-meshoptimizer.txt.');
await bundle(`import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
  window.AquariumKTX2Loader = KTX2Loader;`, 'ktx2-loader.min.js', 'Three.js KTX2Loader, MIT license in LICENSE-three.txt. See LICENSE-ktx-parse.txt, LICENSE-zstddec.txt and basis/.');

await copyFile(path.join(root, 'node_modules/meshoptimizer/LICENSE.md'), path.join(vendor, 'LICENSE-meshoptimizer.txt'));
await copyFile(path.join(root, 'node_modules/ktx-parse/LICENSE'), path.join(vendor, 'LICENSE-ktx-parse.txt'));
// The embedded zstddec module ships without a notice in three/addons.
// vendor/LICENSE-zstddec.txt comes from https://unpkg.com/zstddec@0.2.0/LICENSE.
await mkdir(path.join(vendor, 'basis'), { recursive: true });
await copyFile(path.join(root, 'node_modules/@gpu-tex-enc/basis/LICENSE'), path.join(vendor, 'basis/LICENSE'));
for (const file of ['basis_transcoder.js', 'basis_transcoder.wasm', 'README.md']) {
  await copyFile(path.join(addons, 'libs/basis', file), path.join(vendor, 'basis', file));
}
