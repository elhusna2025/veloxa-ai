const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = process.cwd();
const stageDir = path.join(rootDir, '.mobile-build-stage');
const outDir = path.join(rootDir, 'out');
const excludedRelativePaths = new Set([
  path.join('src', 'app', 'api'),
  path.join('src', 'middleware.ts'),
]);

function copyFiltered(srcPath, destPath) {
  const rel = path.relative(rootDir, srcPath);
  if (excludedRelativePaths.has(rel)) return;
  const stat = fs.lstatSync(srcPath);
  if (stat.isDirectory()) {
    fs.mkdirSync(destPath, { recursive: true });
    for (const entry of fs.readdirSync(srcPath)) {
      if (entry.endsWith('.test.ts') || entry.endsWith('.test.tsx')) continue;
      copyFiltered(path.join(srcPath, entry), path.join(destPath, entry));
    }
    return;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(srcPath, destPath);
}

try {
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  for (const file of ['package.json', 'next.config.ts', 'tsconfig.json', 'postcss.config.mjs', 'tailwind.config.ts']) {
    const src = path.join(rootDir, file);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(stageDir, file));
  }
  for (const dir of ['public', 'src']) {
    const src = path.join(rootDir, dir);
    if (fs.existsSync(src)) copyFiltered(src, path.join(stageDir, dir));
  }
  const ffprobeMeta = path.join(rootDir, 'scripts', 'youtube-ffprobe-artifacts.json');
  if (fs.existsSync(ffprobeMeta)) {
    fs.mkdirSync(path.join(stageDir, 'scripts'), { recursive: true });
    fs.copyFileSync(ffprobeMeta, path.join(stageDir, 'scripts', 'youtube-ffprobe-artifacts.json'));
  }
  fs.symlinkSync(path.join(rootDir, 'node_modules'), path.join(stageDir, 'node_modules'), 'dir');

  fs.mkdirSync('/tmp/veloxa-ai-cache/fontconfig', { recursive: true });
  const env = {
    ...process.env,
    NEXT_OUTPUT_EXPORT: 'true',
    NODE_ENV: 'production',
    NODE_OPTIONS: '--no-experimental-webstorage',
    XDG_CACHE_HOME: '/tmp/veloxa-ai-cache',
    NEXT_PUBLIC_VELOXA_API_ORIGIN: process.env.NEXT_PUBLIC_VELOXA_API_ORIGIN || 'https://veloxa.dafinicode.com',
  };
  execSync('npx next build', { cwd: stageDir, env, stdio: 'inherit' });

  const stagedOut = path.join(stageDir, 'out');
  if (!fs.existsSync(path.join(stagedOut, 'index.html'))) {
    throw new Error('Mobile export build completed without out/index.html');
  }
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.cpSync(stagedOut, outDir, { recursive: true });
  console.log('[veloxa-mobile] Exported static mobile bundle to ./out');
} finally {
  fs.rmSync(stageDir, { recursive: true, force: true });
}
