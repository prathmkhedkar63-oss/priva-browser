import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

async function findJavaScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) return findJavaScriptFiles(fullPath);
      return entry.isFile() && entry.name.endsWith('.js') ? [fullPath] : [];
    })
  );
  return files.flat();
}

for (const [label, outputDirectory] of [
  ['Mobile', 'dist-mobile'],
  ['Desktop renderer', 'dist-renderer'],
]) {
  let files;
  try {
    files = await findJavaScriptFiles(outputDirectory);
  } catch (error) {
    throw new Error(`Could not read ${outputDirectory}; build the app before reporting performance.`, {
      cause: error,
    });
  }

  if (files.length === 0) {
    throw new Error(`No JavaScript bundles found in ${outputDirectory}.`);
  }

  const bundles = await Promise.all(
    files.map(async (file) => {
      const contents = await readFile(file);
      return {
        name: path.relative(outputDirectory, file),
        bytes: contents.byteLength,
        gzipBytes: gzipSync(contents).byteLength,
      };
    })
  );
  bundles.sort((a, b) => a.name.localeCompare(b.name));

  const html = await readFile(path.join(outputDirectory, 'index.html'), 'utf8');
  const initialPaths = [
    html.match(/<script[^>]+src="([^"]+)"/)?.[1],
    ...Array.from(
      html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g),
      (match) => match[1]
    ),
  ].filter((value) => typeof value === 'string');
  const initialBundles = bundles.filter((bundle) =>
    initialPaths.some((assetPath) => bundle.name === assetPath.replace('./', ''))
  );
  const initialGzipBytes = initialBundles.reduce((sum, bundle) => sum + bundle.gzipBytes, 0);

  console.log(`\n${label} JavaScript bundles`);
  for (const bundle of bundles) {
    console.log(
      `  ${bundle.name.padEnd(42)} ${String((bundle.bytes / 1024).toFixed(1)).padStart(7)} KB raw  ${(bundle.gzipBytes / 1024).toFixed(1)} KB gzip`
    );
  }
  const totals = bundles.reduce(
    (sum, bundle) => ({
      bytes: sum.bytes + bundle.bytes,
      gzipBytes: sum.gzipBytes + bundle.gzipBytes,
    }),
    { bytes: 0, gzipBytes: 0 }
  );
  console.log(
    `  ${'All chunks'.padEnd(42)} ${(totals.bytes / 1024).toFixed(1).padStart(7)} KB raw  ${(totals.gzipBytes / 1024).toFixed(1)} KB gzip`
  );
  console.log(
    `  ${'Initial entry + preloads'.padEnd(42)} ${(initialBundles.reduce((sum, bundle) => sum + bundle.bytes, 0) / 1024).toFixed(1).padStart(7)} KB raw  ${(initialGzipBytes / 1024).toFixed(1)} KB gzip`
  );
}
