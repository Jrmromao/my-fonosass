import { HelpGuide, type HelpSection } from '@/components/help/HelpGuide';
import { requireAdminPage } from '@/lib/auth/adminPage';
import { isClinicsEnabled, isKitsEnabled } from '@/lib/features';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Guia do admin',
  robots: { index: false, follow: false },
};

const shot = (file: string, alt: string) => ({ file, alt });

const SECTIONS: (HelpSection & { enabled?: () => boolean })[] = [
  {
    id: 'publicar',
    title: 'Enviar, revisar e publicar atividades',
    steps: [
      {
        title: 'Abra o envio em lote',
        text: 'Em "Administração", na aba "Atividades", clique em "Enviar em lote".',
        shot: shot('enviar', 'Link Enviar em lote'),
      },
      {
        title: 'Escolha os arquivos e envie',
        text: 'Arraste os arquivos, escolha a categoria do lote e clique em "Enviar". Para atividades com várias páginas, selecione os arquivos e use "Juntar em uma atividade" antes de enviar.',
        shot: shot('lote', 'Botão de enviar o lote'),
      },
      {
        title: 'Revise e publique',
        text: 'Na aba "Revisão", confira o título, a categoria e o fonema. Clique em "Publicar e ir para a próxima": a atividade aparece na biblioteca na hora. As alterações do formulário são salvas sozinhas ao trocar de atividade.',
        shot: shot('revisao', 'Botão Publicar e ir para a próxima'),
      },
    ],
  },
  {
    id: 'gerenciar',
    title: 'Editar, arquivar, restaurar e excluir',
    numbered: false,
    steps: [
      {
        title: 'Editar',
        text: 'Na aba "Atividades", use a busca ou os filtros e clique em "Editar".',
        shot: shot('editar', 'Botão Editar na lista'),
      },
      {
        title: 'Arquivar',
        text: 'Abra o menu de três pontos e clique em "Arquivar". A atividade sai da biblioteca.',
        shot: shot('arquivar', 'Opção Arquivar no menu'),
      },
      {
        title: 'Restaurar',
        text: 'No menu de uma atividade arquivada, clique em "Restaurar". Atenção: ela é publicada de novo na hora, sem pedir confirmação.',
        shot: shot('restaurar', 'Opção Restaurar no menu'),
      },
      {
        title: 'Excluir',
        text: 'Só atividades em rascunho ou rejeitadas, sem histórico de download, podem ser excluídas. A exclusão apaga os arquivos e não dá para desfazer.',
        shot: shot('excluir', 'Confirmação de exclusão'),
      },
    ],
  },
  {
    id: 'ferramentas',
    title: 'Atividades grátis do mês e modo de teste',
    numbered: false,
    steps: [
      {
        title: 'Escolher as atividades grátis',
        text: 'Em "Administração", aba "Ferramentas", abra "Atividades grátis do mês", escolha o mês, clique em "Escolher atividades", marque a quantidade pedida e salve. Isso muda o que contas sem assinatura podem baixar.',
        shot: shot('gratis', 'Botão Escolher atividades'),
      },
      {
        title: 'Ver o site como assinante ou sem assinatura',
        text: 'Na mesma aba, abra "Ver como" e clique em "Ver como assinante" ou "Ver como usuário sem assinatura". Muda só o que você vê.',
        shot: shot('ver-como', 'Botão Ver como assinante'),
      },
      {
        title: 'Sair do modo de teste',
        text: 'Clique em "Sair do modo de teste" na faixa que aparece no painel.',
        shot: shot('ver-como-sair', 'Botão Sair do modo de teste'),
      },
    ],
  },
  {
    id: 'clinicas',
    title: 'Aprovar clínicas e definir vagas',
    enabled: isClinicsEnabled,
    steps: [
      {
        title: 'Analise o cadastro',
        text: 'Em "Administração", aba "Clínicas", clique em "Ver prévia da página" e confira os dados.',
        shot: shot('clinicas-previa', 'Link Ver prévia da página'),
      },
      {
        title: 'Aprove ou recuse',
        text: 'Clique em "Aprovar" ou "Recusar". Ao recusar, escreva o motivo: a pessoa responsável recebe esse texto e a página sai do ar.',
        shot: shot('clinicas', 'Botão Aprovar'),
      },
      {
        title: 'Defina as vagas',
        text: 'Clique em "Vagas" e informe quantas vagas a clínica paga. O número não pode ser menor que o de vagas em uso.',
        shot: shot('clinicas-vagas', 'Botão Vagas'),
      },
    ],
  },
  {
    id: 'kits',
    title: 'Criar e publicar kits',
    enabled: isKitsEnabled,
    steps: [
      {
        title: 'Crie um kit',
        text: 'Em "Kits", clique em "Novo kit". O que você escreve é salvo sozinho.',
        shot: shot('kits', 'Link Novo kit'),
      },
      {
        title: 'Complete e publique',
        text: 'Preencha o título e "Como eu uso", adicione pelo menos 2 atividades e clique em "Publicar". O kit ganha um link público. "Tirar do ar" faz o link parar de funcionar, e excluir apaga as contagens.',
        shot: shot('kit-editor', 'Botão Publicar do kit'),
      },
    ],
  },
  {
    id: 'correcoes',
    title: 'Responder pedidos de correção (LGPD)',
    steps: [
      {
        title: 'Responda dentro do prazo',
        text: 'Em "Correções LGPD", escreva a resposta e clique em "Marcar como atendida" ou "Recusar". A resposta vai por e-mail para a pessoa, não pode ser alterada depois, e o prazo legal é de 15 dias.',
        shot: shot('correcoes', 'Botão Marcar como atendida'),
      },
    ],
  },
  {
    id: 'auditoria',
    title: 'Consultar a auditoria',
    steps: [
      {
        title: 'Filtre os registros',
        text: 'Em "Auditoria", escolha "Tudo", "Ações de administradores" ou "Eventos de segurança". A tela é só de leitura. Os registros são apagados depois de 6 meses.',
        shot: shot('auditoria', 'Filtro da auditoria'),
      },
    ],
  },
];

export default async function AdminHelpPage() {
  await requireAdminPage();
  const sections = SECTIONS.filter((s) => s.enabled?.() ?? true);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-display text-3xl font-bold text-violet-950 dark:text-violet-100">
        Guia do admin
      </h1>
      <p className="mt-3 text-neutral-600 dark:text-neutral-400">
        Passo a passo das tarefas de administração. Os nomes, e-mails e números
        das imagens são fictícios.
      </p>
      <HelpGuide
        sections={sections}
        imageDir="/api/admin/ajuda-images"
        unoptimized
      />
    </div>
  );
}
