# Hermes Tool Instructions — Mermaid Renderer

Use this project when a user asks to render Mermaid diagrams from Markdown.

## Token-efficient rules

1. Prefer passing a local Markdown file path with `--input`. Do not paste the complete Markdown into the model conversation or command arguments.
2. Ask the Notion MCP/export workflow to write the retrieved Markdown to a temporary `.md` file, then pass only that file path to this CLI.
3. Set `--output-dir` to the destination requested by the user. It may be an absolute path.
4. Always pass `--json` for machine-readable, compact output.
5. Do not read PNG files back into the model unless the user explicitly asks for visual inspection.
6. Report only totals, output directory, manifest path, and failed diagram titles/errors. Do not echo the Markdown source or image contents.

## Preferred invocation

```bash
node /absolute/path/to/mermaid-renderer/src/cli.js render \
  --input /absolute/path/to/notion-export.md \
  --output-dir /absolute/path/to/output/diagrams \
  --json
```

## Stdin invocation

Use stdin only when the Markdown exists in a local pipeline and no temporary file is practical:

```bash
cat /absolute/path/to/notion-export.md | node /absolute/path/to/mermaid-renderer/src/cli.js render \
  --stdin \
  --output-dir /absolute/path/to/output/diagrams \
  --name notion-page \
  --json
```

On PowerShell, use `Get-Content -Raw file.md | node ... --stdin ...`.

## Output contract

The CLI writes one PNG per fenced `mermaid` block and one `manifest.json` to the selected output directory by default. The JSON printed to stdout contains:

- `ok`, `total`, `rendered`, `failed`
- `outputDir`, `manifest`
- `files` (PNG paths)
- `errors` (only failures)

Exit codes:

- `0`: all diagrams rendered
- `1`: one or more diagrams failed, or runtime error
- `2`: invalid CLI arguments
- `3`: no Mermaid blocks found

Never send PNG base64, binary image data, or the entire manifest into the LLM context. Read only the small stdout JSON. The full manifest is available on disk if detailed diagnostics are needed.
