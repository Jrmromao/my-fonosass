import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { isPublicProfileEnabled } from '@/lib/features';
import { SHARE_IMAGES } from '@/lib/shareImage';
import { Metadata } from 'next';
import Image from 'next/image';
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
  file: string;
  alt: string;
  phone?: boolean;
}

interface Step {
  title: string;
  text: string;
  shots: Shot[];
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
        text: 'Clique em "Criar conta". Use o Google ou preencha nome, e-mail e senha. A senha precisa de pelo menos 8 caracteres, com letra maiúscula, minúscula e número. Depois confirme o seu e-mail.',
        shots: [{ file: 'cadastro', alt: 'Formulário Criar conta' }],
      },
      {
        title: 'Entre quando voltar',
        text: 'Clique em "Entrar" e use a mesma forma de acesso. Se esqueceu a senha, clique em "Esqueci minha senha".',
        shots: [{ file: 'entrar', alt: 'Formulário Entrar' }],
      },
      {
        title: 'Conheça o Início',
        text: 'Depois de entrar, o Início mostra as novidades da biblioteca e os atalhos. No celular, o menu fica na parte de baixo da tela.',
        shots: [
          { file: 'inicio', alt: 'Tela Início no computador' },
          {
            file: 'celular-inicio',
            alt: 'Tela Início no celular',
            phone: true,
          },
        ],
      },
    ],
  },
  {
    id: 'atividades',
    title: 'Baixar atividades',
    steps: [
      {
        title: 'Abra a Biblioteca',
        text: 'No menu, clique em "Biblioteca" e escolha um fonema ou um tema. Você também pode usar a busca. Com a conta gratuita, você baixa 2 atividades.',
        shots: [
          { file: 'biblioteca', alt: 'Biblioteca organizada por fonema' },
          {
            file: 'celular-biblioteca',
            alt: 'Biblioteca no celular',
            phone: true,
          },
        ],
      },
      {
        title: 'Escolha a atividade',
        text: 'Clique na atividade para ver os detalhes.',
        shots: [{ file: 'fonema', alt: 'Atividades do fonema /s/' }],
      },
      {
        title: 'Baixe e imprima',
        text: 'Clique em "Baixar" para salvar o arquivo e imprima. O botão "Imprimir instruções" imprime as orientações da atividade.',
        shots: [
          { file: 'atividade', alt: 'Janela da atividade com o botão Baixar' },
        ],
      },
    ],
  },
  {
    id: 'assinatura',
    title: 'Assinar, gerenciar e cancelar',
    steps: [
      {
        title: 'Escolha o plano',
        text: 'Em "Planos", escolha anual ou mensal e clique no botão de assinar. Se ainda não tiver conta, você cria uma antes do pagamento.',
        shots: [{ file: 'planos', alt: 'Planos anual e mensal' }],
      },
      {
        title: 'Gerencie ou cancele',
        text: 'Abra "Perfil" e a aba "Assinatura". Em "Gerenciar assinatura" você troca o cartão, vê as faturas e cancela quando quiser.',
        shots: [
          { file: 'assinatura', alt: 'Aba Assinatura com o plano atual' },
        ],
      },
    ],
  },
  {
    id: 'perfil-publico',
    title: 'Publicar o seu perfil',
    profileOnly: true,
    steps: [
      {
        title: 'Preencha o perfil',
        text: 'Com a assinatura ativa, clique em "Perfil público". Preencha quem é você, onde atende, o que atende e como falar com você. Ao lado aparece a prévia do que as famílias vão ver. Depois publique.',
        shots: [
          {
            file: 'perfil-publico',
            alt: 'Editor do perfil público com prévia',
          },
        ],
      },
      {
        title: 'Compartilhe',
        text: 'Com o perfil no ar, copie o seu link, baixe o QR code ou o cartão de visita. A mesma tela mostra os cliques dos últimos 30 dias.',
        shots: [
          {
            file: 'compartilhar',
            alt: 'Link, QR code, cliques e cartão de visita',
          },
        ],
      },
    ],
  },
  {
    id: 'dados',
    title: 'Sua conta e seus dados',
    steps: [
      {
        title: 'Altere nome e e-mail',
        text: 'Em "Perfil", use "Editar" para o nome e "Alterar" para o e-mail.',
        shots: [{ file: 'conta', alt: 'Aba Perfil com os dados da conta' }],
      },
      {
        title: 'Cuide da privacidade',
        text: 'Na aba "Privacidade" você escolhe suas preferências, baixa os seus dados em "Baixar meus dados" ou pede a exclusão da conta.',
        shots: [{ file: 'privacidade', alt: 'Aba Privacidade' }],
      },
    ],
  },
  {
    id: 'familias',
    title: 'Para famílias: encontrar fonoaudiologia',
    profileOnly: true,
    steps: [
      {
        title: 'Busque pela sua cidade',
        text: 'Clique em "Encontrar fono", escolha o estado e a cidade e clique em "Buscar". No perfil da profissional, fale direto pelo WhatsApp. Não precisa de conta.',
        shots: [{ file: 'buscar-fono', alt: 'Busca por estado e cidade' }],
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
        shots: [{ file: 'roleta', alt: 'Roleta do fonema /s/' }],
      },
    ],
  },
];

function Screenshot({ file, alt, phone }: Shot) {
  return (
    <Image
      src={`/ajuda/${file}.webp`}
      alt={alt}
      width={phone ? 780 : 1280}
      height={phone ? 1688 : 800}
      sizes={phone ? '240px' : '(min-width: 896px) 848px, 100vw'}
      className={`h-auto rounded-xl border border-violet-200 bg-white ${
        phone ? 'mx-auto w-60' : 'w-full'
      }`}
    />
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

          <nav aria-label="Nesta página" className="mt-8">
            <ul className="flex flex-wrap gap-3">
              {sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="inline-block rounded-md border border-violet-200 bg-white px-4 py-2 text-sm font-medium hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700"
                  >
                    {section.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="mt-16 scroll-mt-28"
            >
              <h2 className="font-display text-2xl font-bold">
                {section.title}
              </h2>
              <ol className="mt-6 space-y-10">
                {section.steps.map((step, index) => (
                  <li key={step.title}>
                    <h3 className="font-display text-lg font-bold">
                      {index + 1}. {step.title}
                    </h3>
                    <p className="mt-2 max-w-2xl leading-relaxed text-neutral-600">
                      {step.text}
                    </p>
                    <div className="mt-4 space-y-4">
                      {step.shots.map((shot) => (
                        <Screenshot key={shot.file} {...shot} />
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}

          <p className="mt-16 border-t border-violet-200 pt-8 text-neutral-600">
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
