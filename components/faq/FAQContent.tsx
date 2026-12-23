import { FAQ_CATEGORIES, FAQ_DATA } from '@/lib/faq';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import FAQCategoryNav from './FAQCategoryNav';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

function categoryId(category: string): string {
  return `faq-${category
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;
}

const CATEGORIES = FAQ_CATEGORIES.map((category) => ({
  id: categoryId(category),
  label: category,
  count: FAQ_DATA[category].length,
}));

/**
 * All answers are in the HTML (native <details>), so Ctrl+F works and
 * crawlers read the same text the FAQPage markup describes. Only the
 * category nav needs JavaScript.
 */
export default function FAQContent() {
  return (
    <div className="mx-auto max-w-6xl px-6">
      <header className="mb-10 max-w-2xl">
        <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
          Perguntas frequentes
        </h1>
        <p className="mt-3 text-base leading-relaxed text-neutral-600">
          Respostas sobre a plataforma, os planos e os materiais. Se a sua
          dúvida não estiver aqui, fale com a gente.
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[15rem_1fr] lg:gap-12">
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <FAQCategoryNav categories={CATEGORIES} />

          <div className="mt-8 hidden rounded-2xl border border-neutral-200 bg-white p-5 lg:block">
            <h2 className="text-sm font-semibold text-neutral-900">
              Ainda com dúvidas?
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">
              Respondemos em até 24 horas úteis.
            </p>
            <Link
              href="/contato"
              className={`mt-4 inline-flex h-9 items-center rounded-md bg-neutral-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 ${focusRing}`}
            >
              Falar com a equipe
            </Link>
          </div>
        </aside>

        <div className="min-w-0 space-y-12">
          {FAQ_CATEGORIES.map((category) => {
            const id = categoryId(category);
            return (
              <section
                key={category}
                id={id}
                aria-labelledby={`${id}-titulo`}
                className="scroll-mt-28"
              >
                <h2
                  id={`${id}-titulo`}
                  className="mb-4 font-display text-xl font-bold text-violet-950"
                >
                  {category}
                </h2>
                <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
                  {FAQ_DATA[category].map((faq) => (
                    <details
                      key={faq.question}
                      className="group border-b border-neutral-100 last:border-b-0"
                    >
                      <summary
                        className={`flex cursor-pointer list-none items-center justify-between gap-6 px-6 py-5 text-base font-medium text-neutral-900 transition-colors hover:bg-neutral-50 group-open:bg-neutral-50 [&::-webkit-details-marker]:hidden ${focusRing} focus-visible:ring-inset focus-visible:ring-offset-0`}
                      >
                        {faq.question}
                        <ChevronDown
                          className="h-4 w-4 shrink-0 text-neutral-600 transition-transform duration-200 group-open:rotate-180"
                          aria-hidden
                        />
                      </summary>
                      <p className="max-w-2xl px-6 pb-6 pt-1 text-base leading-relaxed text-neutral-600 group-open:bg-neutral-50">
                        {faq.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </section>
            );
          })}

          <section className="rounded-2xl border border-neutral-200 bg-white p-6 lg:hidden">
            <h2 className="text-base font-semibold text-neutral-900">
              Ainda com dúvidas?
            </h2>
            <p className="mt-1.5 text-sm text-neutral-600">
              Respondemos em até 24 horas úteis.
            </p>
            <Link
              href="/contato"
              className={`mt-4 inline-flex h-10 items-center rounded-md bg-neutral-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 ${focusRing}`}
            >
              Falar com a equipe
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
