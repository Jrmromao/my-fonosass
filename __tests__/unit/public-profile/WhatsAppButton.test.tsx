import { WhatsAppButton } from '@/components/public-profile/WhatsAppButton';
import { render, screen } from '@testing-library/react';

describe('WhatsAppButton', () => {
  it('should link to the wa.me chat with the greeting and show the WhatsApp icon', () => {
    render(<WhatsAppButton whatsapp="48991927516" />);
    const link = screen.getByRole('link', { name: 'Falar no WhatsApp' });
    expect(link.getAttribute('href')).toMatch(
      /^https:\/\/wa\.me\/5548991927516\?text=Ol%C3%A1/
    );
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    const icon = link.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
  });
});
