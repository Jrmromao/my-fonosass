import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { isPublicProfileEnabled } from '@/lib/features';
import { SHARE_IMAGES } from '@/lib/shareImage';
import { ChevronDown } from 'lucide-react';
import { Metadata } from 'next';
import { getImageProps } from 'next/image';
import Link from 'next/link';

const TITLE = 'Como usar o Almanaque da Fala';
const DESCRIPTION =
  'Passo a passo para criar a conta, baixar atividades, gerenciar a assinatura e publicar o seu perfil.';
const URL = 'https://www.almanaquedafala.com.br/ajuda';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: `${TITLE} - Almanaque da Fala`,
    description: DESCRIPTION,
    url: URL,
    images: SHARE_IMAGES,
  },
  alternates: { canonical: URL },
};

interface Shot {
  /** public/ajuda/<file>.webp (computer) and <file>-m.webp (phone). */
  file: string;
  alt: string;
}

interface Step {
  title: string;
  text: string;
  shot?: Shot;
}

interface Section {
  id: string;
  title: string;
  steps: Step[];
  profileOnly?: boolean;
}

const SECTIONS: Section[] = [
  {
    id: 'conta',
    title: 'Criar conta e entrar',
    steps: [
      {
        title: 'Crie sua conta',
        text: 'Clique em "Criar conta". Use o Google ou preencha nome, e-mail e senha (8 caracteres ou mais, com letra maiúscula, minúscula e número). Depois confirme o seu e-mail.',
        shot: { file: 'cadastro', alt: 'Botão Criar conta no formulário' },
      },
      {
        title: 'Entre quando voltar',
        text: 'Clique em "Entrar" e use a mesma forma de acesso. Se esqueceu a senha, clique em "Esqueci minha senha".',
        shot: {
          file: 'entrar',
          alt: 'Link Esqueci minha senha no formulário Entrar',
        },
      },
      {
        title: 'Comece pelo Início',
        text: 'Depois de entrar, clique em "Abrir a biblioteca". No celular, o menu fica na parte de baixo da tela.',
        shot: { file: 'inicio', alt: 'Botão Abrir a biblioteca' },
      },
    ],
  },
  {
    id: 'atividades',
    title: 'Baixar e imprimir atividades',
    steps: [
      {
        title: 'Escolha o fonema ou o tema',
        text: 'Na "Biblioteca", toque no fonema ou no tema. Você também pode usar a busca. Com a conta gratuita, você baixa 2 atividades.',
        shot: { file: 'biblioteca', alt: 'Fonema /s/ na Biblioteca' },
      },
      {
        title: 'Abra a atividade',
        text: 'Clique na atividade para ver os detalhes.',
        shot: { file: 'fonema', alt: 'Atividade do fonema /s/' },
      },
      {
        title: 'Baixe e imprima',
        text: 'Clique em "Baixar" para salvar o arquivo e imprima. "Imprimir instruções" imprime as orientações da atividade.',
        shot: { file: 'atividade', alt: 'Botão Baixar na janela da atividade' },
      },
    ],
  },
  {
    id: 'assinatura',
    title: 'Assinar, trocar o cartão ou cancelar',
    steps: [
      {
        title: 'Para assinar',
        text: 'Em "Planos", escolha anual ou mensal e clique no botão de assinar. Se ainda não tiver conta, você cria uma antes do pagamento.',
        shot: { file: 'planos', alt: 'Botão de assinar o plano anual' },
      },
      {
        title: 'Para trocar o cartão ou ver faturas',
        text: 'Abra "Perfil", depois a aba "Assinatura", e clique em "Gerenciar assinatura". Você vai para o portal de pagamento.',
        shot: { file: 'assinatura', alt: 'Botão Gerenciar assinatura' },
      },
      {
        title: 'Para cancelar',
        text: 'No portal de pagamento, clique no seu plano, use o botão de cancelar o plano e siga as instruções na tela para confirmar.',
        shot: { file: 'portal', alt: 'Opção de cancelar no portal de pagamento' },
      },
    ],
  },
  {
    id: 'perfil-publico',
    title: 'Publicar o seu perfil para as famílias',
    profileOnly: true,
    steps: [
      {
        title: 'Preencha e publique',
        text: 'Com a assinatura ativa, abra "Perfil público" (no celular, em "Mais"). Preencha quem é você, onde atende, o que atende e como falar com você, clicando em cada item. Depois publique.',
        shot: { file: 'perfil-publico', alt: 'Item Nome no editor do perfil' },
      },
      {
        title: 'Compartilhe',
        text: 'Com o perfil no ar, clique em "Copiar link" ou em "Baixar QR code".',
        shot: { file: 'compartilhar', alt: 'Botão Copiar link' },
      },
    ],
  },
  {
    id: 'dados',
    title: 'Alterar meus dados, baixar ou excluir',
    steps: [
      {
        title: 'Nome e e-mail',
        text: 'Em "Perfil", use "Editar" para o nome e "Alterar" para o e-mail.',
        shot: { file: 'conta', alt: 'Botão Editar nos dados da conta' },
      },
      {
        title: 'Baixar seus dados',
        text: 'Na aba "Privacidade" você escolhe suas preferências e baixa os seus dados em "Baixar meus dados".',
        shot: { file: 'privacidade', alt: 'Botão Baixar meus dados' },
      },
      {
        title: 'Excluir a conta',
        text: 'Na mesma aba "Privacidade", role até o fim e clique em "Excluir conta".',
        shot: { file: 'excluir', alt: 'Botão Excluir conta' },
      },
      {
        title: 'Confirmar a exclusão',
        text: 'Digite a palavra pedida e clique em "Excluir conta". Não dá para desfazer, e uma assinatura ativa é cancelada na hora, sem reembolso do período já pago.',
        shot: {
          file: 'excluir-confirmar',
          alt: 'Campo de confirmação da exclusão',
        },
      },
    ],
  },
  {
    id: 'familias',
    title: 'Sou mãe ou pai: como encontrar fonoaudiologia',
    profileOnly: true,
    steps: [
      {
        title: 'Busque pela sua cidade',
        text: 'Clique em "Encontrar fono", escolha o estado e a cidade e clique em "Buscar". No perfil da profissional, fale direto pelo WhatsApp. Não precisa de conta.',
        shot: { file: 'buscar-fono', alt: 'Botão Buscar na busca por cidade' },
      },
    ],
  },
  {
    id: 'roleta',
    title: 'Jogar a Roleta dos Fonemas',
    steps: [
      {
        title: 'Gire e repita',
        text: 'Escolha o fonema, clique em "Girar a roleta", leia a palavra em voz alta e peça para a criança repetir. É grátis e não precisa de conta.',
        shot: { file: 'roleta', alt: 'Roleta do fonema /s/' },
      },
    ],
  },
  {
    id: 'problemas',
    title: 'Algo deu errado',
    steps: [
      {
        title: 'Não recebi o e-mail de confirmação',
        text: 'Veja a caixa de spam e confira se o endereço está certo. Se não encontrar, use "Reenviar link" ou "Reenviar código" na tela de cadastro.',
      },
      {
        title: 'A atividade não baixa',
        text: 'Se aparecer "Não foi possível baixar. Tente de novo.", atualize a página e tente outra vez. Se o botão for "Assinar para baixar", a atividade faz parte da assinatura.',
      },
      {
        title: 'Há um pagamento pendente',
        text: 'Abra "Perfil", depois a aba "Assinatura", e atualize a forma de pagamento.',
      },
      {
        title: 'Continua sem funcionar',
        text: 'Na área logada, use "Reportar problema" no menu (no celular, em "Mais"). Sem acesso à conta, use a página de contato.',
      },
    ],
  },
];

/** A cropped computer image, or the phone one on narrow screens. */
function Screenshot({ file, alt }: Shot) {
  const {
    props: { srcSet: phone },
  } = getImageProps({
    src: `/ajuda/${file}-m.webp`,
    alt,
    width: 390,
    height: 520,
    sizes: '100vw',
  });
  const { props: computer } = getImageProps({
    src: `/ajuda/${file}.webp`,
    alt,
    width: 1024,
    height: 640,
    sizes: '(min-width: 896px) 810px, 100vw',
  });

  return (
    <picture>
      <source media="(max-width: 639px)" srcSet={phone} sizes="100vw" />
      <img
        {...computer}
        alt={alt}
        className="mt-4 h-auto w-full max-w-sm rounded-xl border border-violet-200 bg-white sm:max-w-none"
      />
    </picture>
  );
}

export default function AjudaPage() {
  const sections = SECTIONS.filter(
    (s) => !s.profileOnly || isPublicProfileEnabled()
  );

  return (
    <div className="min-h-screen bg-violet-100 text-violet-950">
      <SharedNavbar tone="lavender" />
      <main id="main-content" className="pb-16 pt-28 md:pb-20 md:pt-32">
        <div className="mx-auto max-w-4xl px-6">
          <h1 className="font-display text-3xl font-bold md:text-4xl">
            {TITLE}
          </h1>
          <p className="mt-4 max-w-2xl text-neutral-600">{DESCRIPTION}</p>
          <p className="mt-2 text-sm text-neutral-600">
            Imagens ilustrativas. Os números e as atividades podem ser
            diferentes.
          </p>

          <div className="mt-8 space-y-3">
            {sections.map((section) => (
              <details
                key={section.id}
                id={section.id}
                className="group scroll-mt-28 rounded-xl border border-violet-200 bg-white"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 [&::-webkit-details-marker]:hidden">
                  <h2 className="font-display text-lg font-bold">
                    {section.title}
                  </h2>
                  <ChevronDown
                    aria-hidden
                    className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180"
                  />
                </summary>
                <ol className="space-y-8 border-t border-violet-200 px-5 py-6">
                  {section.steps.map((step, index) => (
                    <li key={step.title}>
                      <h3 className="font-semibold">
                        {section.id === 'problemas' ? '' : `${index + 1}. `}
                        {step.title}
                      </h3>
                      <p className="mt-2 max-w-2xl leading-relaxed text-neutral-600">
                        {step.text}
                      </p>
                      {step.shot && <Screenshot {...step.shot} />}
                    </li>
                  ))}
                </ol>
              </details>
            ))}
          </div>

          <p className="mt-10 border-t border-violet-200 pt-8 text-neutral-600">
            Ainda com dúvidas? Veja as{' '}
            <Link href="/faq" className="font-semibold underline">
              perguntas frequentes
            </Link>{' '}
            ou{' '}
            <Link href="/contato" className="font-semibold underline">
              fale com a gente
            </Link>
            .
          </p>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
