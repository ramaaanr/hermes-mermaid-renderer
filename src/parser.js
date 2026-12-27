function cleanHeading(value) {
  return String(value ?? '')
    .replace(/[`*_~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(value) {
  const slug = cleanHeading(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || 'diagram';
}

function titleFromFenceInfo(info) {
  const match = String(info ?? '').match(/(?:^|\s)title=(?:"([^"]+)"|'([^']+)'|([^\s]+))/i);
  return cleanHeading(match?.[1] ?? match?.[2] ?? match?.[3] ?? '');
}

function parseOpeningFence(line) {
  const match = String(line).match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if (!match) return null;
  return { marker: match[1], info: match[2].trim() };
}

function isClosingFence(line, marker) {
  const char = marker[0] === '`' ? '`' : '~';
  const minLength = marker.length;
  const expression = char === '`'
    ? new RegExp(`^ {0,3}\`{${minLength},}[\\t ]*$`)
    : new RegExp(`^ {0,3}~{${minLength},}[\\t ]*$`);
  return expression.test(line);
}

/**
 * Extract standard Markdown fenced Mermaid blocks.
 * Supports backtick/tilde fences, headings, and `title="..."` fence metadata.
 * `line` is one-based and points to the opening code fence.
 */
export function extractMermaidBlocks(markdownText) {
  if (typeof markdownText !== 'string') {
    throw new TypeError('Markdown input must be a string.');
  }

  const lines = markdownText.split(/\r?\n/);
  const blocks = [];
  let currentHeading = '';
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const headingMatch = line.match(/^ {0,3}(#{1,6})[\t ]+(.+?)\s*#*\s*$/);
    if (headingMatch) {
      currentHeading = cleanHeading(headingMatch[2]);
      index += 1;
      continue;
    }

    const fence = parseOpeningFence(line);
    if (!fence) {
      index += 1;
      continue;
    }

    const language = (fence.info.split(/[\t ]+/)[0] ?? '').toLowerCase();
    const startLine = index + 1;
    const codeLines = [];
    index += 1;
    let closed = false;

    while (index < lines.length) {
      if (isClosingFence(lines[index], fence.marker)) {
        closed = true;
        index += 1;
        break;
      }
      codeLines.push(lines[index]);
      index += 1;
    }

    if (!closed) {
      // An unclosed fence consumes the rest of the Markdown, as in CommonMark.
      // It is still eligible for extraction if its info string is `mermaid`.
    }

    if (language !== 'mermaid') continue;

    const customTitle = titleFromFenceInfo(fence.info);
    const title = customTitle || currentHeading || `Diagram ${blocks.length + 1}`;
    blocks.push({
      index: blocks.length + 1,
      title,
      slug: slugify(title),
      source: codeLines.join('\n').trim(),
      line: startLine,
    });
  }

  return blocks;
}
