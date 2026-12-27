import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mmdcEntry = path.join(projectRoot, 'node_modules', '@mermaid-js', 'mermaid-cli', 'src', 'cli.js');

function runMmdc(args, timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [mmdcEntry, ...args], {
      cwd: projectRoot,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    const maxOutput = 1024 * 1024;

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      if (stdout.length < maxOutput) stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < maxOutput) stderr += chunk;
    });

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
    }, timeoutMs);

    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });

    child.once('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const detail = (stderr || stdout || `mmdc exited with code ${code ?? 'unknown'}`).trim();
        reject(new Error(signal === 'SIGKILL' ? `Rendering timed out after ${timeoutMs}ms. ${detail}` : detail));
      }
    });
  });
}

function assertCliInstalled() {
  return readFile(mmdcEntry).then(() => true).catch(() => {
    throw new Error('Mermaid CLI is not installed. Run `npm install` in the renderer project.');
  });
}

function safeBaseName(value) {
  const result = String(value ?? 'document')
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .replace(/\.[^.]+$/, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return result || 'document';
}

function shortError(error) {
  return String(error?.message ?? error).replace(/\s+/g, ' ').trim().slice(0, 1200);
}

export async function renderBlocks(blocks, options) {
  await assertCliInstalled();

  const outputDir = path.resolve(options.outputDir);
  const configPath = path.resolve(options.configPath);
  const puppeteerConfigPath = options.puppeteerConfigPath
    ? path.resolve(options.puppeteerConfigPath)
    : null;
  const baseName = safeBaseName(options.name);

  await mkdir(outputDir, { recursive: true });

  const tempDir = await mkdtemp(path.join(tmpdir(), 'hermes-mermaid-'));
  const results = [];

  try {
    for (const block of blocks) {
      const number = String(block.index).padStart(3, '0');
      const filename = `${baseName}-${number}-${block.slug}.png`;
      const outputPath = path.join(outputDir, filename);
      const inputPath = path.join(tempDir, `${number}.mmd`);

      await writeFile(inputPath, `${block.source}\n`, 'utf8');

      const args = [
        '--input', inputPath,
        '--output', outputPath,
        '--configFile', configPath,
        '--theme', options.theme,
        '--backgroundColor', options.background,
        '--scale', String(options.scale),
      ];
      if (puppeteerConfigPath) {
        args.push('--puppeteerConfigFile', puppeteerConfigPath);
      }

      try {
        const processResult = await runMmdc(args, options.timeoutMs);
        results.push({
          index: block.index,
          title: block.title,
          line: block.line,
          status: 'rendered',
          file: outputPath,
          stderr: processResult.stderr.trim() ? shortError({ message: processResult.stderr }) : undefined,
        });
      } catch (error) {
        results.push({
          index: block.index,
          title: block.title,
          line: block.line,
          status: 'failed',
          file: null,
          error: shortError(error),
        });
      }
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }

  return {
    ok: results.length > 0 && results.every((item) => item.status === 'rendered'),
    input: options.inputLabel,
    outputDir,
    total: results.length,
    rendered: results.filter((item) => item.status === 'rendered').length,
    failed: results.filter((item) => item.status === 'failed').length,
    diagrams: results,
  };
}
