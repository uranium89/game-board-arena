import { Fragment, type ReactNode } from 'react';

/** A parsed Markdown block supported by the rules dialog. */
export type MarkdownBlock =
  | { readonly type: 'heading'; readonly level: number; readonly text: string }
  | { readonly type: 'list'; readonly items: readonly string[] }
  | { readonly type: 'paragraph'; readonly text: string };

/**
 * Parses the small Markdown subset used by game rule descriptions:
 * `#`/`##` headings, `-` unordered lists, blank-line-separated paragraphs, and
 * inline `**bold**`. Raw HTML is never interpreted.
 */
export function parseMarkdown(source: string): readonly MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list.length > 0) {
      blocks.push({ type: 'list', items: [...list] });
      list = [];
    }
  };
  const flush = () => {
    flushParagraph();
    flushList();
  };

  for (const rawLine of source.replace(/\r\n/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (line === '') {
      flush();
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.*)$/.exec(line);
    if (headingMatch) {
      flush();
      const hashes = headingMatch[1] ?? '#';
      blocks.push({
        type: 'heading',
        level: Math.min(6, hashes.length + 1),
        text: headingMatch[2] ?? '',
      });
      continue;
    }

    if (line.startsWith('- ')) {
      flushParagraph();
      list.push(line.slice(2));
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flush();
  return blocks;
}

function renderInline(text: string): ReactNode {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter((part) => part.length > 0)
    .map((part, index) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : (
        <Fragment key={index}>{part}</Fragment>
      ),
    );
}

/** Renders the supported Markdown subset as semantic HTML. */
export function Markdown({ source }: { readonly source: string }) {
  const blocks = parseMarkdown(source);

  return (
    <div className="space-y-3 text-sm leading-relaxed text-[var(--text-muted)]">
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          const Tag = block.level <= 3 ? 'h3' : 'h4';
          return (
            <Tag
              key={index}
              className="text-base font-bold tracking-tight text-[var(--text-primary)]"
            >
              {block.text}
            </Tag>
          );
        }
        if (block.type === 'list') {
          return (
            <ul key={index} className="list-disc space-y-1 pl-5">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        return <p key={index}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}
