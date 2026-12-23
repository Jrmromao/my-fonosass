import { FREE_SAMPLE_COUNT } from '@/lib/access-constants';
import { COMPANY } from '@/lib/legal/company';
import { PRO_PLAN, YEARLY_DISCOUNT, formatBRL } from '@/lib/pricing';

// FAQ content: shown on /faq (components/faq/FAQContent.tsx) and published as
// FAQPage structured data for search engines (app/faq/page.tsx). One source,
// so what Google shows always matches the page. Client-safe.
//
// Answers about plans, licence and accounts restate the Termos de Uso
// (app/termos/page.tsx). If the terms change, update these too. The 7-day
// right of withdrawal (CDC art. 49) is not in this FAQ on purpose: it is shown
// at the point of purchase (PricingSection, UpgradeDialog) and in the Termos.

export interface FaqEntry {
  question: string;
  answer: string;
}

export const FAQ_CATEGORIES = [
  'Geral',
  'Planos e pagamento',
  'Materiais e uso',
  'Conta e privacidade',
] as const;

export const FAQ_DATA: Record<(typeof FAQ_CATEGORIES)[number], FaqEntry[]> = {
  Geral: [
    {
      question: 'O que é o Almanaque da Fala?',
      answer:
        'Uma biblioteca on-line de atividades de fonoaudiologia para baixar e imprimir, organizadas por fonema e por tema. Os materiais são criados e revisados por fonoaudióloga.',
    },
    {
      question: 'Para quem é a plataforma?',
      answer:
        'Para profissionais que trabalham com o estímulo da fala, da linguagem e do desenvolvimento infantil, como fonoaudiólogos, e também para estudantes da área. Foi pensada para quem precisa de material pronto para as sessões.',
    },
    {
      question: 'Sou mãe ou pai. Posso usar?',
      answer:
        'Pode. A plataforma foi pensada para profissionais, mas pais e responsáveis também podem usar as atividades em casa. Se o seu filho faz terapia, vale combinar com o fonoaudiólogo quais atividades usar.',
    },
    {
      question: 'Substitui a terapia?',
      answer:
        'Não. As atividades são material de apoio. A escolha, a adaptação e o uso com cada paciente dependem da avaliação do profissional responsável pelo atendimento.',
    },
  ],
  'Planos e pagamento': [
    {
      question: 'Quanto custa?',
      answer: `Com a conta gratuita você baixa as ${FREE_SAMPLE_COUNT} atividades com o selo “Grátis”. O plano ${PRO_PLAN.name} libera a biblioteca inteira, com downloads ilimitados, por ${formatBRL(PRO_PLAN.monthlyPrice)}/mês ou ${formatBRL(PRO_PLAN.yearlyPrice)}/ano (${YEARLY_DISCOUNT.percent}% de desconto no plano anual).`,
    },
    {
      question: 'Posso experimentar antes de assinar?',
      answer: `Sim. Com uma conta gratuita você baixa as ${FREE_SAMPLE_COUNT} atividades com o selo “Grátis”, sem cartão de crédito e sem prazo para acabar. As demais fazem parte da assinatura.`,
    },
    {
      question: 'Quais formas de pagamento são aceitas?',
      answer:
        'Cartão de crédito e Pix, processados pelo Stripe. Com Pix, o acesso é liberado assim que o pagamento é confirmado.',
    },
    {
      question: 'A assinatura renova automaticamente?',
      answer:
        'Sim. No fim de cada período (mensal ou anual), a cobrança é feita no mesmo meio de pagamento, até você cancelar. Se o preço mudar, avisamos por e-mail antes, e o novo valor só vale a partir da renovação seguinte ao aviso.',
    },
    {
      question: 'Como cancelo a assinatura?',
      answer:
        'Em Perfil, na aba Assinatura, quando quiser e sem multa. O acesso continua até o fim do período já pago, e não há nova cobrança.',
    },
    {
      question: 'Como troco o cartão de cobrança?',
      answer:
        'Em Perfil, na aba Assinatura, use o botão “Gerenciar assinatura”. Ele abre a página de pagamento do Stripe, onde você atualiza o cartão.',
    },
    {
      // Relies on "Invoice history" being enabled in the Stripe customer
      // portal settings (Dashboard → Settings → Billing → Customer portal).
      question: 'Onde encontro as faturas e os recibos?',
      answer:
        'Em Perfil, na aba Assinatura, use o botão “Gerenciar assinatura”. Ele abre a página do Stripe com o histórico de cobranças, onde você baixa a fatura e o recibo de cada pagamento em PDF.',
    },
    {
      question: 'O que acontece se um pagamento falhar?',
      answer:
        'O acesso às atividades pagas pode ser suspenso até a regularização. Atualize o meio de pagamento em Perfil, na aba Assinatura.',
    },
  ],
  'Materiais e uso': [
    {
      question: 'Quem cria os materiais?',
      answer:
        'Todas as atividades são desenvolvidas e revisadas por fonoaudióloga com experiência clínica em atendimento infantil.',
    },
    {
      question: 'Quais fonemas e tipos de atividade existem?',
      answer:
        'A biblioteca é organizada por fonema e por tema (linguagem, cores, animais, números, alfabeto e outros), com atividades como encontre e circule, caça-palavras, jogo de tabuleiro e colorir e falar. Os fonemas que ainda não têm material aparecem como “Em breve”. A lista completa fica na página inicial.',
    },
    {
      question: 'Com que frequência entram atividades novas?',
      answer: 'Todo mês. As atividades novas entram no plano sem custo extra.',
    },
    {
      question: 'Em que formato as atividades vêm?',
      answer:
        'Em PDF ou em imagem (PNG ou JPG), prontas para imprimir, com a marca d’água e o aviso de direitos autorais do Almanaque da Fala. Quando você baixa várias páginas de uma vez, elas vêm juntas em um arquivo ZIP.',
    },
    {
      question: 'Posso entregar as atividades aos pacientes?',
      answer:
        'Sim. Você pode imprimir e usar as atividades nos seus atendimentos e entregar cópias impressas a pacientes e familiares para a prática em casa. Não é permitido compartilhar os arquivos digitais (em grupos, redes sociais ou sites), revendê-los ou remover a marca d’água.',
    },
    {
      question: 'Se eu cancelar, perco as atividades que já baixei?',
      answer:
        'Não. A licença das atividades baixadas durante a assinatura continua valendo para uso nos seus atendimentos depois do cancelamento. Novos downloads de atividades pagas exigem assinatura ativa.',
    },
  ],
  'Conta e privacidade': [
    {
      question: 'Posso compartilhar a minha conta?',
      answer:
        'Não. A conta é pessoal e não deve ser compartilhada com outras pessoas, mesmo da mesma clínica. Cada profissional precisa da própria conta.',
    },
    {
      question:
        'Qual é a diferença entre cancelar a assinatura e excluir a conta?',
      answer:
        'Cancelar mantém o acesso até o fim do período já pago. Excluir a conta, em Perfil, na aba Privacidade, cancela a assinatura na hora e encerra o acesso, inclusive ao período restante.',
    },
    {
      question: 'Como meus dados pessoais são tratados?',
      answer: `Conforme a LGPD, como explicado na Política de Privacidade. Em Perfil, na aba Privacidade, você baixa uma cópia dos seus dados, pede correções e exclui a conta. Outros pedidos podem ser feitos pelo e-mail ${COMPANY.privacyEmail}.`,
    },
    {
      question: 'Preciso de ajuda com a minha conta. Com quem falo?',
      answer: 'Pela página de contato. Respondemos em até 24 horas úteis.',
    },
  ],
};

/** schema.org FAQPage for every entry, in page order. */
export function faqJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_CATEGORIES.flatMap((category) =>
      FAQ_DATA[category].map((entry) => ({
        '@type': 'Question',
        name: entry.question,
        acceptedAnswer: { '@type': 'Answer', text: entry.answer },
      }))
    ),
  };
}
