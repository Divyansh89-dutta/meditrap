import { Router } from "express";
import { env } from "../config/env.js";
import { authenticate } from "../middlewares/authenticate.js";
import { requireActiveAccount } from "../middlewares/requireActiveAccount.js";
import { backstopLimiter, tieredLimiter } from "../middlewares/rateLimiter.js";
import admin from "./admin.js";
import ads from "./ads.js";
import announcements from "./announcements.js";
import auth from "./auth.js";
import billing from "./billing.js";
import company from "./company.js";
import demand from "./demand.js";
import medicine from "./medicine.js";
import payment from "./payment.js";
import purchaser from "./purchaser.js";
import purchasingCard from "./purchasingCard.js";
import staff from "./staff.js";
import stockist from "./stockist.js";
import urgentRequest from "./urgentRequest.js";
import user from "./user.js";

export const apiRouter = Router();
apiRouter.use(backstopLimiter); // IP backstop; per-user budgets are applied after authenticate (tieredLimiter)

// 0. Public app config: lets old app versions learn they must update, before anyone can sign in.
apiRouter.get("/app-config", (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({
    minVersion: env.APP_MIN_VERSION ?? "1.0.0",
    latestVersion: env.APP_LATEST_VERSION ?? "1.0.0",
    storeUrl: {
      ...(env.APP_STORE_URL_IOS && { ios: env.APP_STORE_URL_IOS }),
      android: env.APP_STORE_URL_ANDROID ?? "https://play.google.com/store/apps/details?id=com.meditrap.app",
    },
  });
});

// 1. Public (auth routes authenticate themselves where needed).
apiRouter.use("/auth", auth);

// 2. Authenticated only: reachable while unpaid / pending verification so the user can pay, see status, or delete their account.
apiRouter.use("/user", authenticate, tieredLimiter, user);
apiRouter.use("/billing", authenticate, tieredLimiter, billing);
apiRouter.use("/payment", authenticate, tieredLimiter, payment); // POST /payment/webhook is mounted separately in app.ts, before the JSON parser

// 3. Everything else: authenticate FIRST, then the subscription gate (req.user exists by then).
const guarded = Router();
guarded.use(authenticate, requireActiveAccount, tieredLimiter);
guarded.use("/demand", demand);
guarded.use("/urgent-request", urgentRequest);
guarded.use("/medicine", medicine);
guarded.use("/company", company);
guarded.use("/stockist", stockist);
guarded.use("/staff", staff);
guarded.use("/purchaser", purchaser);
guarded.use("/purchasing-card", purchasingCard);
guarded.use("/ads", ads);
guarded.use("/announcements", announcements);
guarded.use("/admin", admin);
apiRouter.use(guarded);
