import {
  ControllerInfo,
  LegalPage,
  MailLink,
  Section,
} from '@/components/legal/LegalPage';
import { FREE_SAMPLE_COUNT } from '@/lib/access-constants';
import {
  isClinicRegistrationOpen,
  isClinicsEnabled,
  isPublicProfileEnabled,
} from '@/lib/features';
import { COMPANY } from '@/lib/legal/company';
import { PRO_PLAN, formatBRL } from '@/lib/pricing';
import type { Metadata } from 'next';
import Link from 'next/link';

// Prices and the free allowance come from the same constants the product
// uses (lib/pricing.ts, lib/access-constants.ts), so the terms never drift
// from what is charged.

export const metadata: Metadata = {
  title: 'Termos de Uso',
  description:
    'Regras de uso do Almanaque da Fala: conta, plano, cancelamento, direito de arrependimento e uso das atividades.',
  alternates: { canonical: '/termos' },
};

export default function TermsPage() {
  // Sections are numbered in order; the public profile section exists only
  // while the feature is enabled (docs/specs/perfil-publico).
  const publicProfile = isPublicProfileEnabled();
  const clinics = isClinicsEnabled();
  let n = 0;
  const t = (title: string) => `${++n}. ${title}`;

  return (
    <LegalPage
      title="Termos de Uso"
      current="/termos"
      intro={
        <p>
          Estes termos são o acordo entre você e o {COMPANY.brandName}. Ao criar
          uma conta ou assinar, você concorda com eles. Leia também a{' '}
          <Link href="/privacidade">Política de Privacidade</Link>.
        </p>
      }
    >
      <Section id="servico" title={t('O serviço')}>
        <p>
          O {COMPANY.brandName} é uma biblioteca on-line de atividades de
          fonoaudiologia para baixar e imprimir, organizadas por fonema e por
          tema. As atividades são material de apoio e não substituem a
          avaliação, o diagnóstico nem o acompanhamento de um fonoaudiólogo. Ele
          é oferecido por:
        </p>
        <ControllerInfo />
      </Section>

      <Section id="conta" title={t('Sua conta')}>
        <ul>
          <li>
            O serviço é para profissionais e estudantes que trabalham com a
            estimulação da fala, da linguagem e do desenvolvimento infantil,
            como fonoaudiólogos, e também para pais e responsáveis que queiram
            usar as atividades em casa. Para criar a conta, é preciso ter 18
            anos ou mais.
          </li>
          <li>
            Use dados verdadeiros e mantenha sua senha em segredo. A conta é
            pessoal: não compartilhe o acesso com outras pessoas.
          </li>
          <li>
            Você é responsável pelo que for feito com a sua conta. Se suspeitar
            de uso indevido, troque a senha e avise-nos.
          </li>
        </ul>
      </Section>

      <Section id="gratis" title={t('O que é grátis')}>
        <p>
          Com uma conta gratuita, você baixa as {FREE_SAMPLE_COUNT} atividades
          marcadas como &ldquo;Grátis&rdquo;. As demais atividades exigem
          assinatura. Podemos mudar quais são as atividades grátis.
        </p>
      </Section>

      <Section id="assinatura" title={t('Assinatura e pagamento')}>
        <ul>
          <li>
            Plano {PRO_PLAN.name}: {formatBRL(PRO_PLAN.monthlyPrice)} por mês ou{' '}
            {formatBRL(PRO_PLAN.yearlyPrice)} por ano. Dá acesso a todas as
            atividades da biblioteca enquanto a assinatura estiver ativa.
          </li>
          <li>
            O pagamento é feito pelo Stripe. A assinatura renova automaticamente
            no fim de cada período, com cobrança no mesmo meio de pagamento, até
            você cancelar.
          </li>
          <li>
            Se um pagamento falhar, o acesso às atividades pagas pode ser
            suspenso até a regularização.
          </li>
          <li>
            Se o preço mudar, avisaremos por email antes. O novo valor só vale a
            partir da renovação seguinte ao aviso, e você pode cancelar antes
            dela.
          </li>
        </ul>
      </Section>

      <Section id="cancelamento" title={t('Cancelamento e arrependimento')}>
        <ul>
          <li>
            Você cancela quando quiser, sem multa, em{' '}
            <strong>Perfil → Assinatura</strong>. O acesso continua até o fim do
            período já pago, e não há nova cobrança.
          </li>
          <li>
            <strong>Direito de arrependimento:</strong> em até 7 dias da
            contratação, você pode desistir e receber de volta o valor pago
            (art. 49 do Código de Defesa do Consumidor). Peça por{' '}
            <MailLink email={COMPANY.contactEmail} />.
          </li>
          <li>
            Excluir a conta cancela a assinatura na hora e encerra o acesso,
            inclusive ao período restante. Se quiser usar o período já pago,
            cancele a assinatura em vez de excluir a conta.
          </li>
        </ul>
      </Section>

      <Section id="licenca" title={t('Uso das atividades')}>
        <p>
          As atividades, imagens e textos são protegidos por direitos autorais
          (Lei nº 9.610/1998) e pertencem ao {COMPANY.brandName}. Ao baixar uma
          atividade, você recebe uma licença pessoal e intransferível para:
        </p>
        <ul>
          <li>imprimir e usar a atividade nos seus atendimentos;</li>
          <li>
            usar a atividade em casa com crianças sob a sua responsabilidade, se
            você for pai, mãe ou responsável;
          </li>
          <li>
            entregar cópias impressas a pacientes e familiares, para prática em
            casa.
          </li>
        </ul>
        <p>Não é permitido:</p>
        <ul>
          <li>
            revender, distribuir ou compartilhar os arquivos digitais, inclusive
            em grupos, redes sociais ou sites;
          </li>
          <li>
            remover ou esconder a marca d&rsquo;água ou o aviso de direitos
            autorais;
          </li>
          <li>
            usar as atividades para criar produtos concorrentes ou para treinar
            sistemas de inteligência artificial.
          </li>
        </ul>
        <p>
          A licença das atividades baixadas durante a assinatura continua
          valendo para os usos acima depois do cancelamento.
        </p>
      </Section>

      <Section id="responsabilidade" title={t('Uso profissional')}>
        <p>
          As atividades são material de apoio. A escolha, a adaptação e o uso
          com cada paciente dependem da avaliação e do julgamento do
          profissional responsável pelo atendimento. Não garantimos resultados
          terapêuticos.
        </p>
      </Section>

      {publicProfile && (
        <Section id="perfil-publico" title={t('Perfil público')}>
          <p>
            Assinantes podem criar um perfil público com nome de usuário
            (&ldquo;@usuario&rdquo;), que aparece em uma página própria e nas
            páginas de busca por cidade. Ao publicar, você declara e se
            compromete que:
          </p>
          <ul>
            <li>
              é fonoaudióloga ou fonoaudiólogo, e o número do CRFa informado é
              seu e está ativo;
            </li>
            <li>
              as informações são verdadeiras e você as mantém atualizadas;
            </li>
            <li>
              o conteúdo segue o Código de Ética da Fonoaudiologia e as normas
              do CFFa sobre publicidade: sem promessa de resultado, sem
              depoimentos ou imagens de pacientes, sem preços e sem títulos de
              especialista que você não tenha;
            </li>
            <li>
              a foto é sua e você tem o direito de usá-la, e o nome de usuário
              não imita outra pessoa, marca ou instituição.
            </li>
            <li>
              o Instagram e o site informados são seus, e o conteúdo deles
              também segue essas regras.
            </li>
          </ul>
          <p>
            O {COMPANY.brandName} não verifica o registro no conselho, não
            indica nem recomenda profissionais e não participa do atendimento: o
            contato pelo WhatsApp e qualquer acordo são diretamente entre você e
            quem procura atendimento.
          </p>
          <p>
            Podemos ocultar ou suspender um perfil que descumpra estas regras ou
            receba denúncia fundamentada, retirar um nome de usuário que imite
            outra pessoa e remover links para redes ou sites que descumpram
            estas regras. O perfil sai do site quando você o despublica, quando
            a assinatura termina ou quando você exclui a conta.
          </p>
        </Section>
      )}

      {clinics && (
        <Section id="clinicas" title={t('Clínicas e equipe')}>
          <p>
            {isClinicRegistrationOpen()
              ? 'Assinantes podem cadastrar uma clínica'
              : 'O cadastro de clínicas ainda não está aberto ao público. Uma clínica cadastrada tem'}{' '}
            {isClinicRegistrationOpen() ? 'com' : ''} página própria
            (&ldquo;@clinica&rdquo;) e pode convidar profissionais para a
            equipe. Ao cadastrar, a responsável declara e se compromete que:
          </p>
          <ul>
            <li>
              responde pela clínica, e o CNPJ e o endereço informados são
              verdadeiros e da clínica;
            </li>
            <li>
              só convida profissionais que atendem na clínica, com o e-mail que
              elas usam, e só para aparecerem na equipe se aceitarem;
            </li>
            <li>
              a responsável técnica informada autorizou a publicação do nome e
              do CRFa dela, e o registro está ativo;
            </li>
            <li>
              a logo, a capa e as fotos são da clínica ou podem ser usadas por
              ela, e não mostram pacientes;
            </li>
            <li>
              o conteúdo segue as mesmas regras de publicidade do perfil
              público.
            </li>
          </ul>
          <p>
            Toda clínica passa por aprovação antes de ir ao ar. Podemos recusar
            ou suspender uma clínica que descumpra estas regras; suspensa, ela
            sai do site.
          </p>
          <p>
            <strong>Equipe na página da clínica.</strong> Ao aceitar o convite,
            a profissional concorda que a página da clínica mostre o nome, o
            CRFa, a foto, as áreas, as faixas etárias, as formas de atendimento
            e a apresentação do perfil público dela. Nessa página o contato é
            feito pelo WhatsApp da clínica, e não pelo dela. Ela pode sair da
            equipe a qualquer momento.
          </p>
          <p>
            <strong>Acesso pago pela clínica.</strong> A clínica escolhe, para
            cada profissional, entre &ldquo;A clínica paga&rdquo; (a
            profissional tem acesso completo enquanto estiver na equipe) e
            &ldquo;Só vincular&rdquo; (ela aparece na equipe e paga a própria
            assinatura). A conta, o perfil e o @ da profissional continuam sendo
            dela, e a clínica não pode editá-los.
          </p>
          <p>
            Se a profissional já assina e aceita &ldquo;A clínica paga&rdquo;, a
            assinatura dela é cancelada no fim do período já pago, só com o
            aceite dela, sem novas cobranças e sem reembolso do período em
            curso. Quando a clínica deixa de pagar (saída, remoção, troca para
            &ldquo;Só vincular&rdquo;, suspensão ou fim da assinatura da
            responsável), a profissional mantém o acesso por mais 14 dias e
            escolhe entre assinar por conta própria, manter a conta gratuita ou
            excluir a conta. Sem resposta, a conta continua gratuita: nada é
            apagado nem cobrado sem pedido dela.
          </p>
          <p>
            A responsável pela clínica responde pela cobrança e pelos dados
            legais. Ela pode tornar administradora uma profissional da equipe, e
            desfazer isso quando quiser.
          </p>
          <ul>
            <li>
              A administradora edita contato, horário, textos, fotos, logo, capa
              e tema da página, convida (sem vaga paga) e remove profissionais,
              e vê os nomes da equipe, os e-mails convidados, os cliques e o
              histórico da clínica.
            </li>
            <li>
              Só a responsável altera nome, endereço, CNPJ, nome de usuário e
              responsável técnica, publica ou tira a página do ar, decide quem
              paga e escolhe administradoras.
            </li>
            <li>
              A administradora usa o que vê só para cuidar da clínica. A
              responsável responde pelo que autorizar.
            </li>
          </ul>
        </Section>
      )}

      <Section id="disponibilidade" title={t('Disponibilidade')}>
        <p>
          Trabalhamos para manter o serviço no ar, mas ele pode ficar
          indisponível em manutenções ou falhas de fornecedores. Podemos
          incluir, atualizar ou retirar atividades da biblioteca.
        </p>
      </Section>

      <Section id="suspensao" title={t('Suspensão')}>
        <p>
          Se você descumprir estes termos, por exemplo distribuindo os arquivos,
          podemos suspender ou encerrar sua conta, depois de avisar por email
          sempre que possível.
        </p>
      </Section>

      <Section id="alteracoes" title={t('Alterações destes termos')}>
        <p>
          Quando estes termos mudarem, atualizaremos a data no topo da página e
          avisaremos por email sobre mudanças relevantes. Se não concordar, você
          pode cancelar a assinatura e excluir a conta.
        </p>
      </Section>

      <Section id="lei" title={t('Lei e foro')}>
        <p>
          Estes termos seguem as leis do Brasil. Eventuais disputas serão
          resolvidas no foro do seu domicílio.
        </p>
      </Section>

      <Section id="contato" title={t('Contato')}>
        <p>
          Dúvidas sobre estes termos, a assinatura ou pagamentos:{' '}
          <MailLink email={COMPANY.contactEmail} />. Assuntos de privacidade:{' '}
          <MailLink email={COMPANY.privacyEmail} />.
        </p>
      </Section>
    </LegalPage>
  );
}
