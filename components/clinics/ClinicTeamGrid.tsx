'use client';

import { ProfileAvatar } from '@/components/public-profile/ProfileAvatar';
import { WhatsAppIcon } from '@/components/public-profile/WhatsAppIcon';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { clinicMemberGreeting } from '@/lib/clinics/options';
import type { ClinicTeamMember } from '@/lib/clinics/service';
import { themeStyle } from '@/lib/clinics/themes';
import { OUTBOUND_REL } from '@/lib/public-profile/social';
import { whatsappLink } from '@/lib/public-profile/whatsapp';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--clinic-ring)] focus-visible:ring-offset-2';

/**
 * Team of the clinic page. A card opens the therapist's details in a popup
 * on the same page, and the button contacts the CLINIC about her: the
 * visitor stays on the clinic's site and the contact goes to the clinic,
 * never to a personal WhatsApp or to the therapist's own profile page.
 */
export function ClinicTeamGrid({
  team,
  clinicWhatsapp,
  theme,
}: {
  team: ClinicTeamMember[];
  clinicWhatsapp: string;
  /** The popup renders outside the themed page: colors set again. */
  theme: string;
}) {
  return (
    <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {team.map((member) => (
        <li key={member.slug}>
          <Dialog>
            <DialogTrigger asChild>
              <button
                type="button"
                aria-label={`Conhecer ${member.displayName}`}
                className={`flex h-full w-full flex-col items-center gap-3 rounded-3xl border border-neutral-200 bg-white p-6 text-center transition-colors hover:border-[color:var(--clinic-primary)] ${focusRing}`}
              >
                <ProfileAvatar
                  name={member.displayName}
                  photoUrl={member.photoUrl}
                />
                <span>
                  <span className="block font-display text-lg font-bold text-neutral-900">
                    {member.displayName}
                  </span>
                  <span className="block text-sm text-neutral-600">
                    Fonoaudiologia · CRFa {member.crfa}
                  </span>
                </span>
                {member.specialties.length > 0 && (
                  <span className="text-sm text-neutral-700">
                    {member.specialties.join(' · ')}
                  </span>
                )}
                <span
                  aria-hidden
                  className="mt-auto text-sm font-semibold text-[color:var(--clinic-primary)]"
                >
                  Conhecer
                </span>
              </button>
            </DialogTrigger>
            <DialogContent
              className="max-h-[90dvh] max-w-lg overflow-y-auto bg-white text-neutral-900 sm:rounded-3xl"
              style={themeStyle(theme) as React.CSSProperties}
            >
              <div className="flex items-center gap-4">
                <ProfileAvatar
                  name={member.displayName}
                  photoUrl={member.photoUrl}
                  size="md"
                />
                <div className="min-w-0">
                  <DialogTitle className="font-display text-xl font-bold">
                    {member.displayName}
                  </DialogTitle>
                  <DialogDescription className="text-sm text-neutral-600">
                    Fonoaudiologia · CRFa {member.crfa}
                  </DialogDescription>
                </div>
              </div>

              <dl className="grid gap-3 text-sm">
                {member.allSpecialties.length > 0 && (
                  <div>
                    <dt className="font-semibold text-neutral-900">Áreas</dt>
                    <dd className="text-neutral-700">
                      {member.allSpecialties.join(' · ')}
                    </dd>
                  </div>
                )}
                {member.ageGroups.length > 0 && (
                  <div>
                    <dt className="font-semibold text-neutral-900">Atende</dt>
                    <dd className="text-neutral-700">
                      {member.ageGroups.join(' · ')}
                    </dd>
                  </div>
                )}
                {member.modalities.length > 0 && (
                  <div>
                    <dt className="font-semibold text-neutral-900">
                      Atendimento
                    </dt>
                    <dd className="text-neutral-700">
                      {member.modalities.join(' · ')}
                    </dd>
                  </div>
                )}
              </dl>

              {member.bio && (
                <p className="whitespace-pre-line text-base leading-relaxed text-neutral-800">
                  {member.bio}
                </p>
              )}

              <a
                href={whatsappLink(
                  clinicWhatsapp,
                  clinicMemberGreeting(member.displayName)
                )}
                target="_blank"
                rel={OUTBOUND_REL}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-whatsapp-700 px-4 text-base font-semibold text-white hover:bg-whatsapp-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-whatsapp-700 focus-visible:ring-offset-2"
              >
                <WhatsAppIcon className="h-5 w-5" />
                Agendar com {member.displayName} pela clínica
              </a>
            </DialogContent>
          </Dialog>
        </li>
      ))}
    </ul>
  );
}
