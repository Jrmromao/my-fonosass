import { describe, expect, it } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import ShareButton from '@/components/blog/ShareButton';

// Regression: lucide-react 1.x removed the brand icons (Facebook, Twitter,
// LinkedIn). They are now inline SVGs inside ShareButton and must keep
// rendering in the share menu.

describe('ShareButton', () => {
  it('renders the social share options with icons', () => {
    render(<ShareButton url="/blog/teste" title="Artigo de teste" />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Compartilhar artigo' })
    );

    for (const name of ['Facebook', 'Twitter', 'LinkedIn']) {
      const item = screen.getByRole('menuitem', { name });
      expect(item).toBeInTheDocument();
      expect(item.querySelector('svg')).not.toBeNull();
    }
  });
});
