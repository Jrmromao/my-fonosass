import { ChevronDown } from 'lucide-react';
import { getImageProps } from 'next/image';

export interface HelpShot {
  /** <dir>/<file>.webp (computer) and <dir>/<file>-m.webp (phone). */
  file: string;
  alt: string;
}

export interface HelpStep {
  title: string;
  text: string;
  shot?: HelpShot;
}

export interface HelpSection {
  id: string;
  title: string;
  steps: HelpStep[];
  /** False for lists where the order does not matter. Default true. */
  numbered?: boolean;
}

/** A computer image, or the phone one on narrow screens. */
function Screenshot({
  dir,
  file,
  alt,
  unoptimized,
}: HelpShot & { dir: string; unoptimized?: boolean }) {
  const { props: phone } = getImageProps({
    src: `${dir}/${file}-m.webp`,
    alt,
    width: 390,
    height: 520,
    sizes: '100vw',
    unoptimized,
  });
  const { props: computer } = getImageProps({
    src: `${dir}/${file}.webp`,
    alt,
    width: 1024,
    height: 640,
    sizes: '(min-width: 896px) 810px, 100vw',
    unoptimized,
  });

  return (
    <picture>
      <source
        media="(max-width: 639px)"
        srcSet={phone.srcSet ?? phone.src}
        sizes="100vw"
      />
      <img
        {...computer}
        alt={alt}
        className="mt-4 h-auto w-full max-w-sm rounded-xl border border-violet-200 bg-white sm:max-w-none"
      />
    </picture>
  );
}

/** Collapsible topics with numbered steps and screenshots. */
export function HelpGuide({
  sections,
  imageDir,
  unoptimized,
}: {
  sections: HelpSection[];
  imageDir: string;
  /** For images behind sign-in: the image optimizer sends no cookies. */
  unoptimized?: boolean;
}) {
  return (
    <div className="mt-8 space-y-3">
      {sections.map((section) => (
        <details
          key={section.id}
          id={section.id}
          className="group scroll-mt-28 rounded-xl border border-violet-200 bg-white text-violet-950"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 [&::-webkit-details-marker]:hidden">
            <h2 className="font-display text-lg font-bold">{section.title}</h2>
            <ChevronDown
              aria-hidden
              className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180"
            />
          </summary>
          <ol className="space-y-8 border-t border-violet-200 px-5 py-6">
            {section.steps.map((step, index) => (
              <li key={step.title}>
                <h3 className="font-semibold">
                  {section.numbered === false ? '' : `${index + 1}. `}
                  {step.title}
                </h3>
                <p className="mt-2 max-w-2xl leading-relaxed text-neutral-600">
                  {step.text}
                </p>
                {step.shot && (
                  <Screenshot
                    dir={imageDir}
                    unoptimized={unoptimized}
                    {...step.shot}
                  />
                )}
              </li>
            ))}
          </ol>
        </details>
      ))}
    </div>
  );
}
