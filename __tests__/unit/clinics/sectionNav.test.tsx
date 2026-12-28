/**
 * @jest-environment jsdom
 */
// Regression: on phones the last tab of the clinic page was cut off.
import { ClinicSectionNav } from '@/components/clinics/ClinicSectionNav';
import { fireEvent, render, screen } from '@testing-library/react';

const sections = [
  { id: 'inicio', label: 'Início' },
  { id: 'contato', label: 'Contato' },
];

it('should slide the tabs so the current one is fully visible', () => {
  const scrollTo = jest.fn();
  Element.prototype.scrollTo = scrollTo as never;
  render(<ClinicSectionNav sections={sections} />);
  const list = screen.getByRole('list');
  const tab = screen.getByRole('link', { name: 'Contato' });
  // A 300px bar with the tab starting at 320px: it is off screen.
  Object.defineProperty(list, 'clientWidth', { value: 300 });
  Object.defineProperty(tab.parentElement, 'offsetLeft', { value: 320 });
  Object.defineProperty(tab.parentElement, 'offsetWidth', { value: 80 });
  scrollTo.mockClear();

  fireEvent.click(tab);

  expect(scrollTo).toHaveBeenCalledWith({ left: 100, behavior: 'smooth' });
});
