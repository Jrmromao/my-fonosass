'use client';

import {
  Check,
  Copy,
  Mail,
  MessageCircle,
  Share2,
  Smartphone,
} from 'lucide-react';
import { useEffect, useState, type ReactNode, type SVGProps } from 'react';
import { logger } from '@/lib/logger';

// Brand icons were removed from lucide-react 1.x, so keep the same stroke
// paths locally for the share menu.
function BrandIcon({
  children,
  ...props
}: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {children}
    </svg>
  );
}

function FacebookIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <BrandIcon {...props}>
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </BrandIcon>
  );
}

function TwitterIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <BrandIcon {...props}>
      <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
    </BrandIcon>
  );
}

function LinkedinIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <BrandIcon {...props}>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect width="4" height="12" x="2" y="9" />
      <circle cx="4" cy="4" r="2" />
    </BrandIcon>
  );
}


interface ShareButtonProps {
  url: string;
  title: string;
  description?: string;
}

export default function ShareButton({
  url,
  title,
  description,
}: ShareButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [canUseNativeShare, setCanUseNativeShare] = useState(false);

  const fullUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${url}` : url;
  const encodedTitle = encodeURIComponent(title);
  const encodedDescription = encodeURIComponent(description || '');
  const encodedUrl = encodeURIComponent(fullUrl);

  useEffect(() => {
    setCanUseNativeShare(
      typeof navigator !== 'undefined' &&
        'share' in navigator &&
        !!navigator.canShare?.({ title, text: description, url: fullUrl })
    );
  }, [title, description, fullUrl]);

  const shareOptions = [
    {
      name: 'Facebook',
      icon: FacebookIcon,
      url: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    },
    {
      name: 'Twitter',
      icon: TwitterIcon,
      url: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
    },
    {
      name: 'LinkedIn',
      icon: LinkedinIcon,
      url: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    },
    {
      name: 'Email',
      icon: Mail,
      url: `mailto:?subject=${encodedTitle}&body=${encodedDescription}%0A%0A${encodedUrl}`,
    },
    {
      name: 'WhatsApp',
      icon: MessageCircle,
      url: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`,
    },
  ];

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      logger.error('sharebutton', 'Failed to copy', err);
    }
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({ title, text: description, url: fullUrl });
      setIsOpen(false);
    } catch (err) {
      logger.error('sharebutton', 'Error sharing', err);
    }
  };

  const handleShare = (shareUrl: string) => {
    window.open(shareUrl, '_blank', 'width=600,height=400');
    setIsOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={
          canUseNativeShare ? handleNativeShare : () => setIsOpen(!isOpen)
        }
        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-neutral-600 transition-colors hover:bg-violet-50 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
        aria-label="Compartilhar artigo"
        aria-expanded={isOpen}
      >
        <Share2 className="h-4 w-4" aria-hidden />
        <span className="hidden text-xs sm:inline">Compartilhar</span>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setIsOpen(false)}
            aria-hidden
          />
          <div
            role="menu"
            className="absolute right-0 top-10 z-20 w-52 rounded-xl border border-neutral-200 bg-white py-2 shadow-sm"
          >
            <p className="border-b border-neutral-100 px-4 py-2 text-sm font-semibold text-violet-950">
              Compartilhar
            </p>
            <div className="py-1">
              {canUseNativeShare && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleNativeShare}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-violet-50"
                  >
                    <Smartphone className="h-4 w-4" aria-hidden />
                    Compartilhar
                  </button>
                  <div className="my-1 border-t border-neutral-100" />
                </>
              )}
              {shareOptions.map((option) => (
                <button
                  key={option.name}
                  type="button"
                  role="menuitem"
                  onClick={() => handleShare(option.url)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-violet-50"
                >
                  <option.icon className="h-4 w-4" aria-hidden />
                  {option.name}
                </button>
              ))}
              <div className="my-1 border-t border-neutral-100" />
              <button
                type="button"
                role="menuitem"
                onClick={copyToClipboard}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-neutral-700 hover:bg-violet-50"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-green-700" aria-hidden />
                    <span className="font-medium text-green-800">
                      Link copiado
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden />
                    Copiar link
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
