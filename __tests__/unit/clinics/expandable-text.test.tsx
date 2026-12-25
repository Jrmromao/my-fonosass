/**
 * "Ler mais" for long clinic texts (Apresentação, Nossa história): the whole
 * text stays in the HTML; the button shows only when the text is cut.
 */
import { ExpandableText } from '@/components/clinics/ExpandableText';
import { fireEvent, render, screen } from '@testing-library/react';

function fakeHeights(scrollHeight: number, clientHeight: number) {
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get: () => scrollHeight,
  });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => clientHeight,
  });
}

afterEach(() => {
  // Back to jsdom's defaults (0).
  fakeHeights(0, 0);
});

describe('ExpandableText', () => {
  it('should keep the whole text in the page and show no button when it fits', () => {
    fakeHeights(80, 80);
    render(<ExpandableText text="Texto curto." />);
    expect(screen.getByText('Texto curto.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('should clamp a long text and expand it with an accessible button', () => {
    fakeHeights(400, 120);
    render(
      <ExpandableText
        text={'Uma história longa.\n\nCom vários parágrafos.'}
        lines={4}
        moreLabel="Ler a história completa"
      />
    );
    const text = screen.getByText(/Uma história longa\./);
    expect(text.textContent).toContain('Com vários parágrafos.');
    expect(text.className).toContain('line-clamp-4');

    const button = screen.getByRole('button', {
      name: 'Ler a história completa',
    });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-controls')).toBe(text.id);

    fireEvent.click(button);
    expect(text.className).not.toContain('line-clamp');
    const less = screen.getByRole('button', { name: 'Mostrar menos' });
    expect(less.getAttribute('aria-expanded')).toBe('true');
  });
});
