import passport from "passport";
import { Strategy as GoogleStrategy, Profile } from "passport-google-oauth20";
import { env, googleOAuthEnabled } from "../../config/env";
import { prisma } from "../../lib/prisma";

if (googleOAuthEnabled) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: env.GOOGLE_CLIENT_ID as string,
        clientSecret: env.GOOGLE_CLIENT_SECRET as string,
        callbackURL: env.GOOGLE_CALLBACK_URL as string,
      },
      async (_accessToken: string, _refreshToken: string, profile: Profile, done) => {
        try {
          const existing = await prisma.user.findUnique({ where: { googleId: profile.id } });
          // isNew solo es true para una cuenta creada en este mismo request — se usa
          // para mostrar el cuadro de términos una sola vez, justo después de crear
          // la cuenta, no en cada login de alguien que ya la tenía.
          if (existing) return done(null, existing, { isNew: false });

          const email = profile.emails?.[0]?.value.toLowerCase();
          if (!email) return done(new Error("Google account has no email"));

          const byEmail = await prisma.user.findUnique({ where: { email } });
          if (byEmail) {
            // Si esa cuenta nunca se había verificado, alguien pudo haberla
            // pre-registrado con una contraseña que no es la del dueño real
            // (ver [[growth_features_2026_08_26]]/auditoría de seguridad) — Google
            // ya confirma que quien está entrando controla este correo, así que se
            // confía en esa verificación Y se invalida la contraseña que hubiera
            // quedado ahí, en vez de dejarla utilizable por quien la haya puesto.
            // Una cuenta que YA estaba verificada (alguien agregando Google a una
            // cuenta que ya usaba normalmente) no se toca.
            const linked = await prisma.user.update({
              where: { id: byEmail.id },
              data: byEmail.emailVerified ? { googleId: profile.id } : { googleId: profile.id, emailVerified: true, passwordHash: null },
            });
            return done(null, linked, { isNew: false });
          }

          const created = await prisma.user.create({
            data: { email, googleId: profile.id, emailVerified: true, signupSource: "google" },
          });
          done(null, created, { isNew: true });
        } catch (err) {
          done(err as Error);
        }
      }
    )
  );
}
