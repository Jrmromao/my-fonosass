/**
 * Clinic page texts: Google title without "fonoaudiologia" twice, and a
 * WhatsApp greeting fit for the clinic's own site.
 */
import {
  CLINIC_WHATSAPP_GREETING,
  clinicPageTitle,
} from '@/lib/clinics/options';

describe('clinicPageTitle', () => {
  it('should not repeat fonoaudiologia when the name already says it', () => {
    expect(clinicPageTitle('Talk Fonoaudiologia', 'Agronômica/SC')).toBe(
      'Talk Fonoaudiologia em Agronômica/SC'
    );
    expect(
      clinicPageTitle('Clínica de Fonoaudióloga Ana', 'Concórdia/SC')
    ).toBe('Clínica de Fonoaudióloga Ana em Concórdia/SC');
    expect(clinicPageTitle('Espaço Fono Kids', 'Joinville/SC')).toBe(
      'Espaço Fono Kids em Joinville/SC'
    );
  });

  it('should add fonoaudiologia when the name does not say it', () => {
    expect(clinicPageTitle('Clínica Fala', 'Concórdia/SC')).toBe(
      'Clínica Fala, fonoaudiologia em Concórdia/SC'
    );
    // "Fonoteca" is not "fono".
    expect(clinicPageTitle('Fonoteca Vozes', 'Lages/SC')).toBe(
      'Fonoteca Vozes, fonoaudiologia em Lages/SC'
    );
  });
});

describe('CLINIC_WHATSAPP_GREETING', () => {
  it('should talk about the clinic page, not a profile or Almanaque da Fala', () => {
    expect(CLINIC_WHATSAPP_GREETING).toMatch(/página da clínica/);
    expect(CLINIC_WHATSAPP_GREETING).not.toMatch(/perfil|Almanaque/i);
  });
});
