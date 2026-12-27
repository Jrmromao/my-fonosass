import type { ClinicOwnerView } from '@/lib/clinics/ownerView';
import type { ClinicThemeId } from '@/lib/clinics/themes';

/** State of the clinic editor; PUT /api/painel/clinica takes all of it. */
export interface FormState {
  name: string;
  handle: string;
  cnpj: string;
  showCnpj: boolean;
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  uf: string;
  cityIbgeCode: string;
  whatsapp: string;
  phone: string;
  hours: string;
  instagram: string;
  website: string;
  bio: string;
  theme: ClinicThemeId;
  services: string[];
  story: string;
  foundedYear: string;
  techLeadName: string;
  techLeadCrfa: string;
  techLeadAuthorized: boolean;
  amenities: string[];
  ageGroups: string[];
}

export const EMPTY: FormState = {
  name: '',
  handle: '',
  cnpj: '',
  showCnpj: false,
  cep: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  uf: '',
  cityIbgeCode: '',
  whatsapp: '',
  phone: '',
  hours: '',
  instagram: '',
  website: '',
  bio: '',
  theme: 'PADRAO',
  services: [],
  story: '',
  foundedYear: '',
  techLeadName: '',
  techLeadCrfa: '',
  techLeadAuthorized: false,
  amenities: [],
  ageGroups: [],
};

export function toForm(c: ClinicOwnerView): FormState {
  return {
    name: c.name,
    handle: c.handle,
    cnpj: c.cnpj,
    showCnpj: c.showCnpj,
    cep: c.cep,
    street: c.street,
    number: c.number,
    complement: c.complement,
    neighborhood: c.neighborhood,
    uf: c.uf,
    cityIbgeCode: String(c.cityIbgeCode),
    whatsapp: c.whatsapp,
    phone: c.phone,
    hours: c.hours,
    instagram: c.instagram,
    website: c.website,
    bio: c.bio,
    theme: c.theme,
    services: c.services,
    story: c.story,
    foundedYear: c.foundedYear,
    techLeadName: c.techLeadName,
    techLeadCrfa: c.techLeadCrfa,
    techLeadAuthorized: c.techLeadAuthorized,
    amenities: c.amenities,
    ageGroups: c.ageGroups,
  };
}

export function toPayload(form: FormState) {
  return {
    ...form,
    cityIbgeCode: Number(form.cityIbgeCode),
    foundedYear: form.foundedYear.trim() ? Number(form.foundedYear) : null,
  };
}

/** Editors of the clinic page: title and the fields each one holds. */
export const SECTIONS = {
  identidade: {
    title: 'Identidade',
    keys: ['name', 'handle', 'cnpj', 'showCnpj'],
  },
  endereco: {
    title: 'Endereço',
    keys: [
      'cep',
      'uf',
      'cityIbgeCode',
      'neighborhood',
      'street',
      'number',
      'complement',
    ],
  },
  contato: { title: 'WhatsApp e telefone', keys: ['whatsapp', 'phone'] },
  horario: { title: 'Horário de atendimento', keys: ['hours'] },
  redes: { title: 'Instagram e site', keys: ['instagram', 'website'] },
  tema: { title: 'Tema da página', keys: ['theme'] },
  apresentacao: { title: 'Apresentação curta', keys: ['bio'] },
  historia: { title: 'Nossa história', keys: ['story', 'foundedYear'] },
  atendimentos: { title: 'Atendimentos', keys: ['services'] },
  publico: { title: 'Quem a clínica atende', keys: ['ageGroups'] },
  estrutura: { title: 'Estrutura', keys: ['amenities'] },
  tecnica: {
    title: 'Responsável técnica',
    keys: ['techLeadName', 'techLeadCrfa', 'techLeadAuthorized'],
  },
} as const satisfies Record<
  string,
  { title: string; keys: readonly (keyof FormState)[] }
>;

export type Section = keyof typeof SECTIONS;

export function sectionOf(field: string): Section | undefined {
  return (Object.keys(SECTIONS) as Section[]).find((s) =>
    (SECTIONS[s].keys as readonly string[]).includes(field)
  );
}

/** Element id of a field (cityIbgeCode is the city select). */
export const fieldId = (key: string) =>
  key === 'cityIbgeCode' ? 'clinic-city' : `clinic-${key}`;
