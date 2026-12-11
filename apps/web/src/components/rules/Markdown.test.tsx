import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown, parseMarkdown } from './Markdown.js';

describe('parseMarkdown', () => {
  it('parses headings, lists, and paragraphs', () => {
    expect(
      parseMarkdown(`## Goal
Be first.

## How to play
- One
- Two`),
    ).toEqual([
      { type: 'heading', level: 3, text: 'Goal' },
      { type: 'paragraph', text: 'Be first.' },
      { type: 'heading', level: 3, text: 'How to play' },
      { type: 'list', items: ['One', 'Two'] },
    ]);
  });

  it('joins wrapped paragraph lines and ignores blank lines', () => {
    expect(parseMarkdown('First line\nsecond line\n\n\nNext paragraph')).toEqual([
      { type: 'paragraph', text: 'First line second line' },
      { type: 'paragraph', text: 'Next paragraph' },
    ]);
  });

  it('returns no blocks for empty input', () => {
    expect(parseMarkdown('')).toEqual([]);
  });
});

describe('Markdown', () => {
  it('renders semantic headings, lists, paragraphs, and bold text', () => {
    render(
      <Markdown
        source={`## How to play
Players take turns.

- Mark **X** or **O**
- Complete a line`}
      />,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'How to play' })).toBeInTheDocument();
    expect(screen.getByText('Players take turns.')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('X')).toBeInTheDocument();
    expect(screen.getByText('O')).toBeInTheDocument();
  });

  it('does not interpret raw HTML', () => {
    render(<Markdown source={'<script>alert(1)</script>'} />);

    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument();
    expect(document.querySelector('script')).toBeNull();
  });
});
