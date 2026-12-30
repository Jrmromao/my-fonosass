/**
 * @jest-environment node
 */
// Dark theme of the clinic and public profile panels: a light surface or a
// dark text colour without a `dark:` counterpart is unreadable (white dialog
// with white title).
import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';

const FILES = [
  'components/ui/use-confirm.tsx',
  'components/panel/SectionTabs.tsx',
  'components/public-profile/profileFields.tsx',
  'components/public-profile/ProfileSetup.tsx',
  'components/public-profile/ProfileHeader.tsx',
  'components/panel/Rows.tsx',
  'components/kits/KitEditor.tsx',
  'components/kits/KitSkeletons.tsx',
  'components/kits/kitShared.ts',
  'components/kits/KitPageLoader.tsx',
  'components/kits/SheetZoom.tsx',
  'components/kits/KitsPanel.tsx',
  'components/kits/KitShelf.tsx',
  'components/kits/SortableActivities.tsx',
  'components/kits/ActivityPicker.tsx',
  'components/panel/EmptyState.tsx',
  'components/panel/SetupShell.tsx',
  'components/clinics/ClinicFields.tsx',
  'components/clinics/ClinicHeader.tsx',
  'components/clinics/ClinicMedia.tsx',
  'components/public-profile/PreviewFrame.tsx',
  'components/public-profile/PublicProfileForm.tsx',
  'components/public-profile/ClickStats.tsx',
  'components/public-profile/ProfileAvatar.tsx',
  'components/public-profile/ProfileChips.tsx',
  'components/public-profile/ShareProfileButton.tsx',
  'components/public-profile/ShortLinkCard.tsx',
  'components/clinics/ClinicPanel.tsx',
  'components/clinics/ClinicTeam.tsx',
  'components/clinics/MyClinics.tsx',
  'components/clinics/ClinicAccessBanner.tsx',
  'components/clinics/clientApi.tsx',
  'components/dashboard/ClinicModerationPanel.tsx',
];

const RULES: [light: RegExp, dark: RegExp][] = [
  [
    /(?<![:\w-])bg-(white|neutral-(50|100)|coral-(50|100)|violet-(50|100)|sun-100)(?![\w/-])/,
    /(?<![\w-])dark:bg-/,
  ],
  [
    /(?<![:\w-])text-(neutral-[5-9]00|violet-950|coral-[89]00)(?![\w/-])/,
    /(?<![\w-])dark:text-/,
  ],
  [/(?<![:\w-])border-neutral-[23]00(?![\w/-])/, /(?<![\w-])dark:border-/],
];

describe.each(FILES)('%s', (file) => {
  it('should give every light colour a dark counterpart', () => {
    const bad = readFileSync(file, 'utf8')
      .split('\n')
      // A QR code must stay on white to be scanned.
      .filter((line) => !line.includes('h-40 w-40'))
      .filter((line) =>
        RULES.some(([light, dark]) => light.test(line) && !dark.test(line))
      )
      .map((line) => line.trim());

    expect(bad).toEqual([]);
  });
});
