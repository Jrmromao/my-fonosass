/** Expected refusals in the clinics feature; routes map `status` to the response. */
export class ClinicError extends Error {
  constructor(
    public status: 400 | 403 | 404 | 409 | 410 | 422 | 429 | 502,
    message: string,
    /** Extra, safe data for the client (e.g. the date of a cancellation). */
    public data?: Record<string, string | number | boolean | null>
  ) {
    super(message);
    this.name = 'ClinicError';
  }
}

export const HANDLE_TAKEN = 'Este nome de usuário já está em uso.';
export const CLINIC_NOT_FOUND = 'Clínica não encontrada.';
export const INVITE_NOT_FOUND = 'Convite não encontrado.';
