/** The settings each build environment provides (see environment.ts, environment.development.ts and environment.e2e.ts). */
export interface Environment {
  supabaseUrl: string;
  supabaseAnonKey: string;
}
