/** Configuration lue depuis l'environnement (valeurs de dev sûres, obligatoires en production). */
const prod = () => process.env.NODE_ENV === 'production';

function need(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (prod()) throw new Error(`Variable d'environnement obligatoire en production : ${name}`);
  return devDefault;
}

function superAdminPassword(): string {
  const password = process.env.SUPER_ADMIN_PASSWORD ?? '';

  if (prod() && password.length < 32) {
    throw new Error('SUPER_ADMIN_PASSWORD doit contenir au moins 32 caractères en production.');
  }

  if (prod() && password === 'REMPLACER_PAR_UN_SECRET_UNIQUE') {
    throw new Error('SUPER_ADMIN_PASSWORD doit être remplacé par un secret unique.');
  }

  return password;
}

export const config = {
  get prod() { return prod(); },
  get port() { return +(process.env.PORT ?? 3000); },
  get databaseUrl() { return need('DATABASE_URL', 'postgres://votelibre:votelibre@localhost:5432/votelibre'); },
  get nuiPepper() { return need('NUI_PEPPER', 'dev-pepper-change-me'); },
  get jwtSecret() { return need('JWT_SECRET', 'dev-jwt-secret-change-me'); },
  get corsOrigin() { return (process.env.CORS_ORIGIN ?? '').split(',').map(s => s.trim()).filter(Boolean); },
  get eligibility() { return (process.env.ELIGIBILITY_MODE ?? 'open') as 'open' | 'strict'; },
  get rateLimitOff() { return process.env.RATE_LIMIT_OFF === 'true'; },
  get superAdminUser() { return need('SUPER_ADMIN_USER', 'superadmin'); },
  get superAdminPassword() { return superAdminPassword(); },
  get superAdminNui() { return need('SUPER_ADMIN_NUI', 'MEN-SUPER-ADMIN-001'); },
  get superAdminName() { return need('SUPER_ADMIN_NAME', 'Super Administrateur'); },
  get cookieSecure() { return process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : prod(); },
  get seedDemo() { return !prod() && process.env.SEED_DEMO !== 'false'; },
};