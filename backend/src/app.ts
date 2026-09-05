import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import passport from "passport";
import rateLimit from "express-rate-limit";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import { uploadsDir } from "./modules/profile/storage";
import authRouter from "./modules/auth/auth.router";
import profileRouter from "./modules/profile/profile.router";
import phoneRouter from "./modules/profile/phone.router";
import verificationRouter from "./modules/profile/verification.router";
import supportRouter from "./modules/support/support.router";
import discoveryRouter from "./modules/discovery/discovery.router";
import swipesRouter from "./modules/discovery/swipes.router";
import matchesRouter from "./modules/chat/chat.router";
import likesRouter from "./modules/likes/likes.router";
import reportsRouter from "./modules/safety/reports.router";
import blocksRouter from "./modules/safety/blocks.router";
import interestsRouter from "./modules/interests/interests.router";
import locationsRouter from "./modules/locations/locations.router";
import adminRouter from "./modules/admin/admin.router";
import notificationsRouter, { pushRouter } from "./modules/notifications/notifications.router";
import campaignsRouter from "./modules/campaigns/campaigns.router";
import unsubscribeRouter from "./modules/campaigns/unsubscribe.router";
import eventsRouter from "./modules/events/events.router";
import communityRouter from "./modules/community/community.router";
import cupidoIaRouter from "./modules/cupidoIa/cupidoIa.router";
import legalRouter from "./modules/legal/legal.router";
import settingsRouter from "./modules/settings/settings.router";
import saraIntegrationRouter from "./modules/integrations/sara.router";
import accountClaimsRouter from "./modules/accountClaims/accountClaims.router";
import { maintenanceMode } from "./middleware/maintenanceMode";

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

export function createApp() {
  const app = express();

  // Sin esto, detrás de un load balancer/proxy Express ve la IP del proxy para
  // TODAS las peticiones — lo que colapsa a todos los usuarios reales en un
  // solo cupo compartido de rate-limit (generalLimiter, los límites de /auth,
  // etc). "1" asume un solo salto de proxy (el caso típico de un load
  // balancer/nginx delante de una sola instancia); si la topología real en AWS
  // tiene más saltos (ej. CloudFront + ALB) hay que ajustar este número.
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(cookieParser());
  app.use(express.json());
  app.use(passport.initialize());
  app.use(generalLimiter);

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  // Las fotos de perfil son imágenes públicas que tiene que poder incrustar una
  // página de otro origen. helmet() pone Cross-Origin-Resource-Policy:
  // same-origin en TODA respuesta, y el navegador bloquea un <img> cross-origin
  // con esa cabecera — en producción no se nota porque frontend y backend
  // comparten dominio, pero en local (Vite en :5173/:5174 contra el backend en
  // :4000) ninguna foto carga, y volvería a romperse el día que el frontend
  // viva en otro dominio. Se relaja SOLO en /uploads: son archivos públicos sin
  // autenticación y con nombre UUID, no hay nada que CORP proteja ahí.
  // maxAge+immutable: cada subida genera un nombre uuid nuevo (ver storage.ts),
  // nunca se sobreescribe un archivo existente, así que una vez servida, esa
  // URL nunca cambia de contenido — sin esto express.static manda
  // "max-age=0" por defecto y el navegador revalida cada foto en cada carga.
  app.use(
    "/uploads",
    helmet.crossOriginResourcePolicy({ policy: "cross-origin" }),
    express.static(uploadsDir, { maxAge: "1y", immutable: true })
  );

  // Va después de /health y de los estáticos, y antes de todo lo de producto:
  // durante el mantenimiento el monitoreo debe seguir viendo la app viva y las
  // fotos ya subidas deben seguir sirviéndose.
  app.use(maintenanceMode);

  app.use("/auth", authRouter);
  app.use("/profile", profileRouter);
  app.use("/profile/phone", phoneRouter);
  app.use("/profile/verification", verificationRouter);
  app.use("/support", supportRouter);
  app.use("/discovery", discoveryRouter);
  app.use("/swipes", swipesRouter);
  app.use("/matches", matchesRouter);
  app.use("/likes", likesRouter);
  app.use("/reports", reportsRouter);
  app.use("/blocks", blocksRouter);
  app.use("/interests", interestsRouter);
  app.use("/locations", locationsRouter);
  app.use("/admin", adminRouter);
  app.use("/admin/campaigns", campaignsRouter);
  app.use("/notifications", notificationsRouter);
  app.use("/push", pushRouter);
  app.use("/events", eventsRouter);
  app.use("/community", communityRouter);
  app.use("/cupido-ia", cupidoIaRouter);
  app.use("/legal", legalRouter);
  app.use("/settings", settingsRouter);
  app.use("/integrations/sara", saraIntegrationRouter);
  // Sin auth a propósito — quien hace clic en el link de un correo no tiene
  // una sesión iniciada en el navegador que lo abre.
  app.use(unsubscribeRouter);
  // Tampoco requiere sesión — quien reclama justo perdió acceso a la suya.
  app.use(accountClaimsRouter);

  app.use(errorHandler);

  return app;
}
