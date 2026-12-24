import { WHATSAPP_GREETING } from '@/lib/public-profile/options';
import { whatsappLink } from '@/lib/public-profile/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

/** "Falar no WhatsApp" (R4): a wa.me link; nothing about the visitor is stored. */
export function WhatsAppButton({
  whatsapp,
  className = '',
}: {
  whatsapp: string;
  className?: string;
}) {
  return (
    <a
      href={whatsappLink(whatsapp, WHATSAPP_GREETING)}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-md bg-coral-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-coral-800 ${focusRing} ${className}`}
    >
      <WhatsAppIcon />
      Falar no WhatsApp
    </a>
  );
}
