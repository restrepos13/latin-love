import express from "express";
import http from "http";
import cors from "cors";
import cookieParser from "cookie-parser";
import passport from "passport";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import { initSocket } from "./realtime/socket";
import { uploadsDir } from "./modules/profile/storage";
import authRouter from "./modules/auth/auth.router";
import profileRouter from "./modules/profile/profile.router";
import discoveryRouter from "./modules/discovery/discovery.router";
import swipesRouter from "./modules/discovery/swipes.router";
import matchesRouter from "./modules/chat/chat.router";
import reportsRouter from "./modules/safety/reports.router";
import blocksRouter from "./modules/safety/blocks.router";
import interestsRouter from "./modules/interests/interests.router";
import adminRouter from "./modules/admin/admin.router";

const app = express();

app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(cookieParser());
app.use(express.json());
app.use(passport.initialize());
app.use("/uploads", express.static(uploadsDir));

app.use("/auth", authRouter);
app.use("/profile", profileRouter);
app.use("/discovery", discoveryRouter);
app.use("/swipes", swipesRouter);
app.use("/matches", matchesRouter);
app.use("/reports", reportsRouter);
app.use("/blocks", blocksRouter);
app.use("/interests", interestsRouter);
app.use("/admin", adminRouter);

app.use(errorHandler);

const server = http.createServer(app);
initSocket(server);

server.listen(env.PORT, () => {
  console.log(`latinlove backend listening on port ${env.PORT}`);
});
