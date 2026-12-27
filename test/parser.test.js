import test from 'node:test';
import assert from 'node:assert/strict';
import { extractMermaidBlocks } from '../src/parser.js';

test('extracts multiple Mermaid blocks and associates the nearest heading', () => {
  const source = [
    '# Sequence Diagram',
    '',
    '```mermaid',
    'sequenceDiagram',
    '  Alice->>Bob: Hello',
    '```',
    '',
    '```js',
    'console.log("not mermaid")',
    '```',
    '',
    '## Activity Diagram',
    '',
    '```mermaid title="Approval Flow"',
    'flowchart TD',
    '  A --> B',
    '```',
  ].join('\n');

  const blocks = extractMermaidBlocks(source);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].title, 'Sequence Diagram');
  assert.equal(blocks[0].slug, 'sequence-diagram');
  assert.equal(blocks[0].line, 3);
  assert.equal(blocks[1].title, 'Approval Flow');
  assert.equal(blocks[1].slug, 'approval-flow');
  assert.match(blocks[1].source, /^flowchart TD/);
});

test('returns an empty array when no Mermaid fences exist', () => {
  assert.deepEqual(extractMermaidBlocks('# Plain document\n\n```js\n1\n```'), []);
});

test('rejects a non-string input', () => {
  assert.throws(() => extractMermaidBlocks(null), /must be a string/i);
});


test('supports tilde fences and defaults titles when no heading exists', () => {
  const blocks = extractMermaidBlocks('~~~mermaid\nflowchart LR\n  A --> B\n~~~');
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].title, 'Diagram 1');
  assert.equal(blocks[0].source, 'flowchart LR\n  A --> B');
});
