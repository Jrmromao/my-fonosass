import { mockDeep } from 'jest-mock-extended';

export const prismaMock = mockDeep<import('@prisma/client').PrismaClient>();

export const Prisma = {
  PrismaClientKnownRequestError: class extends Error {
    code: string;
    constructor(message: string, code: string) {
      super(message);
      this.code = code;
    }
  },
  UserRole: {
    ADMIN: 'ADMIN',
    USER: 'USER',
  },
};

export const PrismaClient = jest.fn(() => prismaMock);

// Enums used at runtime (e.g. z.nativeEnum in lib/actions/activity.action.ts).
// Values must match prisma/schema.prisma.
const toEnum = <T extends string>(values: readonly T[]) =>
  Object.fromEntries(values.map((v) => [v, v])) as { [K in T]: K };

export const ActivityType = toEnum([
  'ANIMALS',
  'COLOURS',
  'MEANS_OF_TRANSPORT',
  'CLOTHING',
  'LANGUAGE',
  'PROFESSIONS',
  'GEOMETRIC_SHAPES',
  'NUMBERS_AND_LETTERS',
  'MOTOR_SKILLS',
  'HUMAN_BODY',
  'ALPHABET',
  'OTHER',
  'SPEECH',
  'COGNITIVE',
  'MOTOR',
  'SOCIAL',
] as const);
// lib/resources/requestSchemas.ts
export const ResourceType = toEnum([
  'PDF',
  'VIDEO',
  'AUDIO',
  'GUIDE',
  'DOCUMENT',
  'PRESENTATION',
  'WORKSHEET',
  'IMAGE',
  'INTERACTIVE',
] as const);
// lib/consent/requestSchemas.ts
export const ConsentType = toEnum([
  'DATA_PROCESSING',
  'MARKETING_COMMUNICATIONS',
  'ANALYTICS_TRACKING',
  'THIRD_PARTY_SHARING',
  'COOKIES_ESSENTIAL',
  'COOKIES_ANALYTICS',
  'COOKIES_FUNCTIONAL',
  'COOKIES_MARKETING',
  'DATA_EXPORT',
  'DATA_DELETION',
  'PROFILING',
  'AUTOMATED_DECISION_MAKING',
  'PUBLIC_PROFILE',
  'CLINIC_PAGE',
] as const);
export const $Enums = { ActivityType, ResourceType, ConsentType };
