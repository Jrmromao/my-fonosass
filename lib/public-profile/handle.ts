/**
 * Public username ("@ana.souza"), chosen by the subscriber, like Instagram.
 * The profile lives at /@<usuario>. Safe for client code.
 *
 * Rules: 3 to 30 characters, lowercase letters, digits, "." and "_"; no "."
 * at the start or end and no "..". Stored lowercase, without the "@".
 */
export const HANDLE_LIMITS = { min: 3, max: 30 } as const;

/** Never available: they would read as site sections or impersonate us. */
const RESERVED = new Set([
  'admin',
  'administracao',
  'almanaque',
  'almanaquedafala',
  'almanaque.da.fala',
  'api',
  'ajuda',
  'atividades',
  'blog',
  'cadastro',
  'contato',
  'cookies',
  'dpo',
  'entrar',
  'equipe',
  'faq',
  'fono',
  'fonoaudiologia',
  'lgpd',
  'null',
  'oficial',
  'painel',
  'privacidade',
  'root',
  'suporte',
  'termos',
  'undefined',
  'www',
]);

/** "  @Ana.Souza " -> "ana.souza". */
export function normalizeHandle(input: string): string {
  return input.trim().replace(/^@+/, '').toLowerCase();
}

/** pt-BR message explaining what is wrong, or null when the handle is valid. */
export function handleProblem(handle: string): string | null {
  if (handle.length < HANDLE_LIMITS.min || handle.length > HANDLE_LIMITS.max) {
    return `O nome de usuário deve ter de ${HANDLE_LIMITS.min} a ${HANDLE_LIMITS.max} caracteres.`;
  }
  if (!/^[a-z0-9._]+$/.test(handle)) {
    return 'Use só letras sem acento, números, ponto (.) e sublinhado (_).';
  }
  if (handle.startsWith('.') || handle.endsWith('.') || handle.includes('..')) {
    return 'O nome de usuário não pode começar ou terminar com ponto, nem ter dois pontos seguidos.';
  }
  if (RESERVED.has(handle)) {
    return 'Este nome de usuário não está disponível.';
  }
  return null;
}

export function isValidHandle(handle: string): boolean {
  return handleProblem(handle) === null;
}

/** Suggestion from the display name: "Dra. Ana Luíza Souza" -> "ana.luiza.souza". */
export function suggestHandle(displayName: string): string {
  const words = displayName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !['dra', 'dr', 'fga', 'fgo', 'fono'].includes(w));
  let handle = '';
  for (const word of words) {
    const next = handle ? `${handle}.${word}` : word;
    if (next.length > HANDLE_LIMITS.max) break;
    handle = next;
  }
  if (handle.length < HANDLE_LIMITS.min)
    handle = `fono.${handle}`.replace(/\.$/, '');
  return isValidHandle(handle)
    ? handle
    : `${handle}.fono`.slice(0, HANDLE_LIMITS.max);
}
