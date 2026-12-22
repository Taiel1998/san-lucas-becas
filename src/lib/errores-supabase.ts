// Supabase contesta en inglés. Acá se traduce lo que puede ver una persona; los mensajes que
// escribe nuestra propia base ya vienen en castellano y pasan sin cambios.
type Falla = { message: string; code?: string; status?: number }

const POR_CODIGO: Record<string, string> = {
  user_already_exists: 'Ya hay una cuenta con ese correo. Ingresá con tu clave.',
  email_exists: 'Ya hay una cuenta con ese correo. Ingresá con tu clave.',
  invalid_credentials: 'El correo o la clave no coinciden.',
  email_not_confirmed: 'SIN_VERIFICAR',
  otp_expired: 'El código no coincide o ya venció. Revisalo o pedí uno nuevo.',
  weak_password: 'La clave es muy fácil de adivinar. Elegí una de al menos 8 caracteres.',
  same_password: 'La clave nueva tiene que ser distinta de la anterior.',
  email_address_invalid: 'Ese correo no es válido. Revisalo.',
  validation_failed: 'Hay un dato mal escrito. Revisá el correo y la clave.',
  over_email_send_rate_limit: 'Ya te enviamos un correo hace instantes. Esperá un minuto y probá de nuevo.',
  over_request_rate_limit: 'Hubo demasiados intentos. Esperá unos minutos y probá de nuevo.',
  email_address_not_authorized: 'No pudimos enviar el correo. Avisale a la Fundación.',
  signup_disabled: 'El registro está cerrado por ahora.',
  session_not_found: 'Tu sesión venció. Ingresá de nuevo.',
  session_expired: 'Tu sesión venció. Ingresá de nuevo.',
  PGRST301: 'Tu sesión venció. Ingresá de nuevo.',
  PGRST303: 'Tu sesión venció. Ingresá de nuevo.',
  '57014': 'La operación tardó demasiado. Probá de nuevo en un momento.',
}

export function traducir(e: Falla): string {
  if (e.code && POR_CODIGO[e.code]) return POR_CODIGO[e.code]
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(e.message)) return 'No hay conexión. Revisá internet y probá de nuevo.'
  if (/permission denied|row-level security/i.test(e.message)) return 'Tu perfil no tiene permiso para esta acción.'
  if (/error sending .*email/i.test(e.message)) return 'No pudimos enviar el correo. Probá de nuevo en unos minutos.'
  if (/mime type|exceeded the maximum/i.test(e.message)) return 'El archivo tiene que ser PDF, JPG o PNG y pesar hasta 5 MB.'
  if (/object not found/i.test(e.message)) return 'No tenés acceso a ese archivo.'
  return e.message
}
