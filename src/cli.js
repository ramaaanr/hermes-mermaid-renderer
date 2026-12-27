#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractMermaidBlocks } from './parser.js';
import { renderBlocks } from './renderer.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultConfig = path.join(projectRoot, 'config', 'mermaid.json');

const HELP = `Hermes Mermaid Renderer

Usage:
  mermaid-renderer render --input <file.md> --output-dir <directory> [options]
  cat document.md | mermaid-renderer render --stdin --output-dir <directory> [options]

Required (choose one):
  -i, --input <file>             Markdown file to process
      --stdin                    Read Markdown from stdin

Output:
  -o, --output-dir <directory>   Directory for rendered PNG files (default: ./artifacts)
      --name <name>              Output filename prefix (default: input filename)
      --manifest <file>          Manifest JSON path (default: <output-dir>/manifest.json)

Rendering:
      --config <file>            Mermaid config JSON (default: project config/mermaid.json)
      --puppeteer-config <file>  Optional Puppeteer browser config JSON
      --theme <theme>            Mermaid theme: default, neutral, dark, forest (default: default)
      --background <color>       PNG background color (default: white)
      --scale <number>           Integer render scale, 1–5 (default: 2)
      --timeout <ms>             Per-diagram timeout (default: 120000)

Agent output:
      --json                     Print compact machine-readable JSON to stdout
      --quiet                    Suppress human summary (manifest is still written)
  -h, --help                     Show this help
`;

function parseArgs(argv) {
  const result = {
    command: 'render',
    input: null,
    stdin: false,
    outputDir: './artifacts',
    name: null,
    manifest: null,
    configPath: defaultConfig,
    puppeteerConfigPath: null,
    theme: 'default',
    background: 'white',
    scale: 2,
    timeoutMs: 120_000,
    json: false,
    quiet: false,
    help: false,
  };

  const args = [...argv];
  if (args[0] && !args[0].startsWith('-')) result.command = args.shift();

  const valueOptions = new Map([
    ['-i', 'input'], ['--input', 'input'],
    ['-o', 'outputDir'], ['--output-dir', 'outputDir'],
    ['--name', 'name'], ['--manifest', 'manifest'],
    ['--config', 'configPath'], ['--puppeteer-config', 'puppeteerConfigPath'],
    ['--theme', 'theme'], ['--background', 'background'],
    ['--scale', 'scale'], ['--timeout', 'timeoutMs'],
  ]);

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--stdin') result.stdin = true;
    else if (arg === '--json') result.json = true;
    else if (arg === '--quiet') result.quiet = true;
    else if (arg === '-h' || arg === '--help') result.help = true;
    else if (valueOptions.has(arg)) {
      const key = valueOptions.get(arg);
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
      result[key] = value;
      index += 1;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  result.scale = Number(result.scale);
  result.timeoutMs = Number(result.timeoutMs);
  if (!Number.isInteger(result.scale) || result.scale < 1 || result.scale > 5) {
    throw new Error('--scale must be an integer from 1 to 5.');
  }
  if (!Number.isInteger(result.timeoutMs) || result.timeoutMs < 1000) {
    throw new Error('--timeout must be an integer of at least 1000 milliseconds.');
  }
  if (result.input && result.stdin) throw new Error('Use either --input or --stdin, not both.');
  if (!result.input && !result.stdin && !process.stdin.isTTY) result.stdin = true;
  if (!result.input && !result.stdin && !result.help) {
    throw new Error('Provide --input <file> or --stdin.');
  }
  if (result.command !== 'render' && result.command !== 'help') {
    throw new Error(`Unknown command: ${result.command}`);
  }
  return result;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

function emitHumanSummary(result, manifestPath) {
  console.log(`Mermaid render: ${result.rendered}/${result.total} rendered, ${result.failed} failed`);
  console.log(`Output: ${result.outputDir}`);
  console.log(`Manifest: ${manifestPath}`);
  for (const diagram of result.diagrams) {
    const marker = diagram.status === 'rendered' ? 'OK' : 'FAIL';
    console.log(`${marker} ${diagram.index}. ${diagram.title}${diagram.file ? ` -> ${diagram.file}` : ''}`);
    if (diagram.error) console.log(`  ${diagram.error}`);
  }
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: 'ARGUMENT_ERROR', message: error.message }));
    process.exitCode = 2;
    return;
  }

  if (args.help || args.command === 'help') {
    console.log(HELP);
    return;
  }

  try {
    const markdownText = args.stdin ? await readStdin() : await readFile(path.resolve(args.input), 'utf8');
    const inputLabel = args.stdin ? 'stdin' : path.resolve(args.input);
    const blocks = extractMermaidBlocks(markdownText);

    if (blocks.length === 0) {
      const result = {
        ok: false,
        error: 'NO_MERMAID_BLOCKS',
        message: 'No fenced ```mermaid blocks were found in the Markdown input.',
        input: inputLabel,
        total: 0,
        rendered: 0,
        failed: 0,
      };
      if (args.json) console.log(JSON.stringify(result));
      else console.error(result.message);
      process.exitCode = 3;
      return;
    }

    const inferredName = args.name || (args.input ? path.basename(args.input) : 'notion-document');
    const result = await renderBlocks(blocks, {
      ...args,
      name: inferredName,
      inputLabel,
    });

    const manifestPath = path.resolve(args.manifest || path.join(args.outputDir, 'manifest.json'));
    const manifest = {
      ...result,
      generatedAt: new Date().toISOString(),
      settings: {
        format: 'png',
        theme: args.theme,
        background: args.background,
        scale: args.scale,
      },
    };
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    if (args.json) {
      console.log(JSON.stringify({
        ok: result.ok,
        total: result.total,
        rendered: result.rendered,
        failed: result.failed,
        outputDir: result.outputDir,
        manifest: manifestPath,
        files: result.diagrams.filter((item) => item.file).map((item) => item.file),
        errors: result.diagrams.filter((item) => item.error).map((item) => ({
          index: item.index,
          title: item.title,
          error: item.error,
        })),
      }));
    } else if (!args.quiet) {
      emitHumanSummary(result, manifestPath);
    }

    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    const result = {
      ok: false,
      error: 'RENDER_ERROR',
      message: String(error?.message ?? error).replace(/\s+/g, ' ').slice(0, 1500),
    };
    console.error(JSON.stringify(result));
    process.exitCode = 1;
  }
}

await main();
