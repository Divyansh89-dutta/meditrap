// Runs before any test module is loaded (env.ts validates process.env at import time).
// Tests must be hermetic: never read a developer's real apps/api/.env (it would turn on real SMTP, Sentry, Expo push...).
// dotenv/config honours DOTENV_CONFIG_PATH, so point it at a file that does not exist.
Object.assign(process.env, {
  DOTENV_CONFIG_PATH: "/nonexistent/meditrap-test.env",
  NODE_ENV: "test",
  MONGO_URI: "mongodb://127.0.0.1:1/unused", // tests connect to mongodb-memory-server themselves
  JWT_ACCESS_SECRET: "a".repeat(40),
  JWT_REFRESH_SECRET: "b".repeat(40),
  RAZORPAY_KEY_ID: "rzp_test_key",
  RAZORPAY_KEY_SECRET: "rzp_secret_test",
  RAZORPAY_WEBHOOK_SECRET: "wh_secret_test",
  REVENUECAT_WEBHOOK_AUTH: "Bearer rc_webhook_test",
  REVENUECAT_SECRET_KEY: "sk_rc_test",
  CLOUDINARY_CLOUD_NAME: "demo",
  CLOUDINARY_API_KEY: "key",
  CLOUDINARY_API_SECRET: "secret",
  PUBLIC_URL: "https://api.example.test",
});
