// docs/specs/envio-em-lote, R2 and R5.
import {
  missingMetadata,
  PLACEHOLDER_DESCRIPTION,
  placeholderTitle,
  shortName,
} from '@/lib/activities/batch';

it('should name an activity after its file', () => {
  expect(placeholderTitle('sapo-moscas.pdf')).toBe('A completar: sapo-moscas');
  expect(placeholderTitle(`${'x'.repeat(200)}.png`)).toHaveLength(100);
});

it('should say everything is missing on a new batch activity', () => {
  expect(
    missingMetadata({
      name: placeholderTitle('a.pdf'),
      description: PLACEHOLDER_DESCRIPTION,
      type: 'OTHER',
      phoneme: '',
    })
  ).toEqual(['título', 'descrição', 'categoria']);
});

it('should ask for the phoneme only of a "Fonema" activity', () => {
  const done = {
    name: 'Sapo',
    description: 'Sopro e movimento de língua.',
    phoneme: '',
  };
  expect(missingMetadata({ ...done, type: 'SPEECH' })).toEqual(['fonema']);
  expect(missingMetadata({ ...done, type: 'SPEECH', phoneme: 'S' })).toEqual(
    []
  );
  expect(missingMetadata({ ...done, type: 'ANIMALS' })).toEqual([]);
});

it('should call a sheet by its file, or by its number', () => {
  expect(shortName('A completar: sapo')).toBe('sapo');
  expect(shortName('A completar: 00000999-PHOTO-2026-12-29-11-17-53')).toBe(
    'Foto 999'
  );
});
