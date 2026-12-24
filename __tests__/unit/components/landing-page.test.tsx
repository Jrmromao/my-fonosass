import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import HomeLanding from '@/components/landing/HomeLanding';
import HeroSheetStack from '@/components/landing/HeroSheetStack';
import PhonemeLibrary from '@/components/landing/PhonemeLibrary';
import type { FreePreviewActivity } from '@/components/landing/FreePhonemeTile';

jest.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true, userId: 'user_1' }),
}));

const FREE: FreePreviewActivity[] = [
  {
    id: 'a1',
    title: 'Animais',
    phoneme: 'P',
    subject: 'Fonema /p/',
    imageFileId: 'f1',
  },
  {
    id: 'a2',
    title: 'Frutas',
    phoneme: 'P',
    subject: 'Fonema /p/',
    imageFileId: 'f2',
  },
];

const PHONEMES = [
  { phoneme: 'P', count: 2 },
  { phoneme: 'B', count: 0 },
];

const OTHER_TOPICS = [
  { id: 'cores', label: 'Cores', count: 2 },
  { id: 'animais', label: 'Animais', count: 0 },
];

const originalXmas = process.env.NEXT_PUBLIC_XMAS;
beforeAll(() => {
  process.env.NEXT_PUBLIC_XMAS = '0';
});
afterAll(() => {
  if (originalXmas === undefined) delete process.env.NEXT_PUBLIC_XMAS;
  else process.env.NEXT_PUBLIC_XMAS = originalXmas;
});

describe('landing library', () => {
  it('hides entries, groups and topics with no published activities', () => {
    render(
      <PhonemeLibrary
        phonemes={PHONEMES}
        languageTopic={{ id: 'linguagem', label: 'Linguagem', count: 0 }}
        otherTopics={OTHER_TOPICS}
        freePreview={[]}
        totalActivities={2}
      />
    );

    expect(screen.getByText('/p/')).toBeTruthy();
    expect(screen.queryByText('/b/')).toBeNull();
    expect(screen.queryByText('Em breve')).toBeNull();
    expect(screen.getByText('Cores')).toBeTruthy();
    expect(screen.queryByText('Animais')).toBeNull();
    expect(screen.queryByText('Linguagem')).toBeNull();
    expect(
      screen.getByText(/Novos fonemas e temas entram na biblioteca todo mês/)
    ).toBeTruthy();
  });
});

describe('hero sheets', () => {
  it('opens the free-activities preview when a sheet is clicked', () => {
    render(<HeroSheetStack activities={FREE} festive={false} />);

    expect(
      screen.getByText('Clique nas folhas para ver as atividades grátis.')
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Ver a atividade grátis: Animais',
      })
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getAllByText('Atividades grátis').length).toBeGreaterThan(0);
  });
});

describe('landing page', () => {
  function renderLanding() {
    return render(
      <HomeLanding
        phonemes={PHONEMES}
        languageTopic={{ id: 'linguagem', label: 'Linguagem', count: 0 }}
        otherTopics={OTHER_TOPICS}
        samples={[]}
        freePreview={FREE}
        totalActivities={2}
      />
    );
  }

  it('puts founder, plans and library in that order', () => {
    const { container } = renderLanding();
    const text = container.textContent ?? '';

    const founder = text.indexOf('Quem cria os materiais');
    const plans = text.indexOf('Um plano. Sem créditos, sem adicionais.');
    const library = text.indexOf('Pares surdo e sonoro');
    const faq = text.indexOf('Perguntas frequentes');

    expect(text).toContain(
      'Atividades prontas para imprimir, por fonema e por tema.'
    );
    expect(text).toContain('Eliane Mota');
    expect(text).toContain('CRFa 3-10032');
    expect(founder).toBeGreaterThan(-1);
    expect(plans).toBeGreaterThan(founder);
    expect(library).toBeGreaterThan(plans);
    expect(faq).toBeGreaterThan(library);
  });

  it('opens the free preview from the hero CTA', () => {
    renderLanding();
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Ver as atividades grátis' })[0]
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows the 3 steps and the closing CTA after the FAQ', () => {
    const { container } = renderLanding();
    const text = container.textContent ?? '';

    expect(text).toContain('Escolha o fonema ou tema');
    expect(text).toContain('Baixe e imprima');
    expect(text).toContain('Use na sessão');

    const faq = text.indexOf('Perguntas frequentes');
    const closing = text.indexOf('Comece pelas atividades grátis.');
    expect(closing).toBeGreaterThan(faq);
    expect(
      screen.getAllByRole('button', { name: 'Ver as atividades grátis' })
    ).toHaveLength(2);
  });
});
