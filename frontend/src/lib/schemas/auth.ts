import { z } from "zod";

export const AuthInfoSchema = z.object({
  name: z.string(),
  organizationName: z.string().nullable(),
});

export const AuthSessionSchema = z.discriminatedUnion("authenticated", [
  z.object({ authenticated: z.literal(false) }),
  z.object({
    authenticated: z.literal(true),
    user: AuthInfoSchema,
  }),
]);

export type AuthInfo = z.infer<typeof AuthInfoSchema>;
export type AuthSession = z.infer<typeof AuthSessionSchema>;

export function parseAuthInfo(body: unknown): AuthInfo {
  return AuthInfoSchema.parse(body);
}

const GeoIdTokenSchema = z.object({ accessToken: z.string().min(1) });

export function parseGeoIdToken(
  body: unknown,
): z.infer<typeof GeoIdTokenSchema> {
  return GeoIdTokenSchema.parse(body);
}
