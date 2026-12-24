import {
  instagramUrl,
  OUTBOUND_REL,
  websiteLabel,
} from '@/lib/public-profile/social';
import { Globe } from 'lucide-react';
import { InstagramIcon } from './InstagramIcon';

const linkClass =
  'inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-sm font-semibold text-violet-950 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

/**
 * Instagram and website of a profile, as small secondary links (WhatsApp
 * stays the main action). Every link is nofollow + ugc (no SEO passed).
 */
export function SocialLinks({
  instagram,
  website,
  className = '',
}: {
  instagram: string | null;
  website: string | null;
  className?: string;
}) {
  if (!instagram && !website) return null;
  return (
    <ul
      className={`flex flex-wrap gap-2 ${className}`}
      aria-label="Redes e site"
    >
      {instagram && (
        <li>
          <a
            href={instagramUrl(instagram)}
            target="_blank"
            rel={OUTBOUND_REL}
            className={linkClass}
          >
            <InstagramIcon className="h-4 w-4" />
            <span>@{instagram}</span>
            <span className="sr-only"> no Instagram (abre em nova aba)</span>
          </a>
        </li>
      )}
      {website && (
        <li>
          <a
            href={website}
            target="_blank"
            rel={OUTBOUND_REL}
            className={linkClass}
          >
            <Globe className="h-4 w-4" aria-hidden />
            <span>{websiteLabel(website)}</span>
            <span className="sr-only"> (site, abre em nova aba)</span>
          </a>
        </li>
      )}
    </ul>
  );
}
