// Mock auth service. The real backend replaces only this file: the login page and
// routing depend on nothing but `signIn()` and the `AuthResponse` shape.

export type AuthRole = 'nurse' | 'supervisor';

export interface AuthResponse {
  role: AuthRole;
  token: string;
}

export interface SupervisorCredentials {
  role: 'supervisor';
  email: string;
  password: string;
}

export interface NurseCredentials {
  role: 'nurse';
  email: string;
  password: string;
  hospitalId: string;
  dailyCode: string;
}

export type Credentials = SupervisorCredentials | NurseCredentials;

/** Hardcoded for the prototype. Server-side this is generated per hospital every 24 h. */
export const DEMO_DAILY_CODE = 'A1B2C3';
export const DEMO_HOSPITAL_ID = '4F2A9C';

export const HEX_ID = /^[0-9A-F]{4,16}$/i;

export class AuthError extends Error {}

const fakeToken = (role: AuthRole) => `demo.${role}.${Math.random().toString(36).slice(2, 12)}`;

export async function signIn(c: Credentials): Promise<AuthResponse> {
  await new Promise((r) => setTimeout(r, 600));
  if (c.role === 'nurse') {
    if (!HEX_ID.test(c.hospitalId)) throw new AuthError('Hospital ID must be hexadecimal, for example 4F2A9C.');
    if (c.dailyCode.trim().toUpperCase() !== DEMO_DAILY_CODE) throw new AuthError('That daily access code is not valid today. Ask your supervisor for today’s code.');
  }
  return { role: c.role, token: fakeToken(c.role) };
}

/** Google sign-in replaces email + password only; nurses still give hospital ID and daily code. */
export async function signInWithGoogle(role: AuthRole, extra?: { hospitalId: string; dailyCode: string }): Promise<AuthResponse> {
  if (role === 'nurse') return signIn({ role, email: 'google@carenow.demo', password: 'google', hospitalId: extra?.hospitalId ?? '', dailyCode: extra?.dailyCode ?? '' });
  await new Promise((r) => setTimeout(r, 600));
  return { role, token: fakeToken(role) };
}
