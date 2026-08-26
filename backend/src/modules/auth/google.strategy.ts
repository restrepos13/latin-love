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

          const email = profile.emails?.[0]?.value;
          if (!email) return done(new Error("Google account has no email"));

          const byEmail = await prisma.user.findUnique({ where: { email } });
          if (byEmail) {
            const linked = await prisma.user.update({
              where: { id: byEmail.id },
              data: { googleId: profile.id },
            });
            return done(null, linked, { isNew: false });
          }

          const created = await prisma.user.create({
            data: { email, googleId: profile.id, emailVerified: true },
          });
          done(null, created, { isNew: true });
        } catch (err) {
          done(err as Error);
        }
      }
    )
  );
}
