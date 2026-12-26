import { WHATSAPP_GREETING } from '@/lib/public-profile/options';
import { OUTBOUND_REL } from '@/lib/public-profile/social';
import { whatsappLink } from '@/lib/public-profile/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-whatsapp-700 focus-visible:ring-offset-2';

/**
 * "Falar no WhatsApp" (R4): a wa.me link; nothing about the visitor is stored.
 * WhatsApp green (DESIGN_SYSTEM.md, "WhatsApp button").
 */
export function WhatsAppButton({
  whatsapp,
  size = 'md',
  className = '',
  greeting = WHATSAPP_GREETING,
}: {
  whatsapp: string;
  size?: 'md' | 'lg';
  className?: string;
  /** First message; the clinic page passes its own (no "perfil"). */
  greeting?: string;
}) {
  const sizing = size === 'lg' ? 'h-12 px-6 text-base' : 'h-11 px-5 text-sm';
  return (
    <a
      href={whatsappLink(whatsapp, greeting)}
      target="_blank"
      rel={OUTBOUND_REL}
      className={`inline-flex items-center justify-center gap-2 rounded-md bg-whatsapp-700 font-semibold text-white transition-colors hover:bg-whatsapp-800 ${sizing} ${focusRing} ${className}`}
    >
      <WhatsAppIcon className={size === 'lg' ? 'h-6 w-6' : 'h-5 w-5'} />
      Falar no WhatsApp
    </a>
  );
}
