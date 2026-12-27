# Hermes Mermaid Renderer

Small local CLI for converting Mermaid code fences inside Markdown documents into individual PNG files. It is designed for an agent workflow: Hermes passes a **file path**, chooses an **output directory**, and receives a compact JSON result instead of sending diagram source or images through the model context.

## Requirements

- Node.js `>=22.13.0`
- npm
- Chromium downloaded by Puppeteer during dependency installation (unless an existing compatible browser is configured)

Mermaid CLI 12.2.0 is pinned in this project. Use Node.js 22.13.0 or newer.

## Install

```bash
cd /path/to/mermaid-renderer
npm install
```

The first installation may download the Chromium browser used by Puppeteer.

## Quick start

```bash
node ./src/cli.js render \
  --input ./examples/notion-export.md \
  --output-dir ./artifacts/example \
  --json
```

PowerShell:

```powershell
node .\src\cli.js render `
  --input .\examples\notion-export.md `
  --output-dir .\artifacts\example `
  --json
```

Expected output (paths vary):

```json
{"ok":true,"total":2,"rendered":2,"failed":0,"outputDir":".../artifacts/example","manifest":".../artifacts/example/manifest.json","files":[".../001-sequence-diagram-request-consultation.png",".../002-activity-diagram-approval.png"],"errors":[]}
```

## CLI options

| Option | Description | Default |
|---|---|---|
| `--input`, `-i` | Markdown file to render | Required unless `--stdin` |
| `--stdin` | Read Markdown from stdin | Off |
| `--output-dir`, `-o` | PNG and manifest destination | `./artifacts` |
| `--name` | Prefix for output filenames | Input filename |
| `--manifest` | Custom manifest JSON path | `<output-dir>/manifest.json` |
| `--config` | Mermaid configuration JSON | `config/mermaid.json` |
| `--puppeteer-config` | Optional Puppeteer configuration JSON | None |
| `--theme` | Mermaid theme | `default` |
| `--background` | PNG background | `white` |
| `--scale` | Integer PNG raster scale, 1–5 | `2` |
| `--timeout` | Timeout per diagram in milliseconds | `120000` |
| `--json` | Compact one-line JSON to stdout | Off |
| `--quiet` | Suppress human summary | Off |

Examples:

```bash
# Custom folder and file prefix
node ./src/cli.js render -i ./input.md -o /srv/docs/diagrams --name mcu-sequence --json

# Transparent background and higher scale
node ./src/cli.js render -i ./input.md -o ./output --background transparent --scale 3 --json

# Markdown piped through stdin
cat ./input.md | node ./src/cli.js render --stdin -o ./output --name notion-page --json
```

## Notion + Hermes workflow

Recommended flow:

1. Hermes retrieves a Notion page using the Notion MCP.
2. The integration/agent writes the retrieved Markdown to a local temporary `.md` file. Avoid placing the entire Markdown into a second LLM prompt just to render it.
3. Hermes calls this CLI with the input path and desired output directory.
4. The CLI extracts each fenced `mermaid` block, writes temporary `.mmd` files, and invokes Mermaid CLI to render an individual PNG per block.
5. The CLI writes a `manifest.json` and returns a compact JSON summary.
6. Hermes uses only the summary/path data. It does not need to open or read the generated PNGs.

Read [`HERMES_TOOL.md`](./HERMES_TOOL.md) for agent-facing instructions.

### Why file-path input is preferred

Passing a path instead of the full Markdown text reduces prompt/context usage. The renderer runs locally and only returns a small JSON response containing status, paths, counts, and failed diagram summaries. If the Notion MCP connector only returns Markdown as text and cannot write files, configure a small bridge/tool to save that returned content to disk before calling this renderer.

## Output layout

```text
artifacts/
└── sample-notion-page/
    ├── sample-notion-page-001-sequence-diagram.png
    ├── sample-notion-page-002-activity-diagram.png
    └── manifest.json
```

By default, files are named with a stable document prefix, three-digit diagram index, and slug derived from the nearest Markdown heading. A fence can override the heading-derived title:

````markdown
```mermaid title="Create consultation"
sequenceDiagram
  A->>B: Request
```
````

The parser renders only fenced code blocks whose language is `mermaid`. JavaScript, JSON, plain code blocks, and ordinary Markdown are ignored.

## Configuration

- Mermaid visual defaults: [`config/mermaid.json`](./config/mermaid.json)
- Optional Puppeteer browser arguments: [`config/puppeteer.example.json`](./config/puppeteer.example.json)

For Linux environments where Chromium refuses to start because the process runs as root (for example, a disposable container), copy the example Puppeteer config and explicitly pass `--puppeteer-config`. `--no-sandbox` reduces browser isolation and should not be enabled for an untrusted multi-user service.

## Exit codes

| Code | Meaning |
|---:|---|
| `0` | All diagrams rendered |
| `1` | One or more render failures, or runtime error |
| `2` | Invalid CLI arguments |
| `3` | No fenced Mermaid blocks found |

## Tests

```bash
npm test
npm run check
```

## Notes

- Each diagram is rendered separately as PNG.
- The full manifest stays on disk; use `--json` to keep agent output small.
- Existing files with the same generated names are replaced on rerun.
- This utility does not upload PNGs back to Notion. A separate Notion MCP upload step can be added later if that becomes part of the workflow.
