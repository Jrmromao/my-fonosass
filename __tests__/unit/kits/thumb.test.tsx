/**
 * @jest-environment jsdom
 */
// A sheet that cannot be loaded shows a blank sheet, not a broken image.
import { SheetImg } from '@/components/kits/SheetImg';
import { KitStack } from '@/components/kits/KitStack';
import { fireEvent, render } from '@testing-library/react';

it('should replace a sheet that fails to load with a blank one', () => {
  const { container } = render(<KitStack ids={['a', 'b']} />);
  expect(container.querySelectorAll('img')).toHaveLength(2);
  fireEvent.error(container.querySelector('img')!);
  expect(container.querySelectorAll('img')).toHaveLength(1);
  expect(container.querySelectorAll('[data-sheet="blank"]')).toHaveLength(1);
});

// The public page is server rendered: the image can fail before React is there
// to hear the error.
it('should catch a sheet that failed before the page was interactive', () => {
  const proto = window.HTMLImageElement.prototype;
  jest.spyOn(proto, 'complete', 'get').mockReturnValue(true);
  jest.spyOn(proto, 'naturalWidth', 'get').mockReturnValue(0);
  const { getByRole, container } = render(
    <SheetImg src="/x.webp" alt="Sapo, ampliar" />
  );
  expect(container.querySelector('img')).toBeNull();
  // A link around it keeps its name.
  expect(getByRole('img', { name: 'Sapo, ampliar' })).toBeTruthy();
});
