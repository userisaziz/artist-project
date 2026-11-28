import { ApiError } from '../../core/api/types';

export type SignupField = 'name' | 'dateOfBirth' | 'email';

const FIELDS: Record<string, SignupField> = {
  first_name: 'name',
  last_name: 'name',
  date_of_birth: 'dateOfBirth',
  email: 'email',
};

/**
 * Which Your details input a failed sign-up is about, so its message lands under that input. A schema error names the
 * field (`ApiError.field`); the server's own age rule (app/user/service.py) raises without one, so its wording decides.
 * Null for anything else: the form shows it as a general error.
 */
export function signupErrorField(e: unknown): SignupField | null {
  if (!(e instanceof ApiError)) return null;
  if (e.code === 'conflict') return 'email'; // the only conflict here: the email belongs to another account
  if (e.code !== 'validation_error') return null;
  if (e.field && FIELDS[e.field]) return FIELDS[e.field];
  if (/years old|birth/i.test(e.message)) return 'dateOfBirth';
  return null;
}
