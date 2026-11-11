import * as Sentry from "@sentry/react-native";
import { env } from "@config/env";

if (env.sentryDsn) {
  Sentry.init({
    dsn: env.sentryDsn,
    environment: __DEV__ ? "development" : "production",
    tracesSampleRate: 0.2,
    enableNativeFramesTracking: true,
    enableStallTracking: true,
    // Never ship credentials or request bodies.
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        if (event.request.headers) for (const k of Object.keys(event.request.headers)) if (/^(authorization|cookie)$/i.test(k)) delete event.request.headers[k];
      }
      return event;
    },
    beforeBreadcrumb(b) {
      if (b.data && typeof b.data === "object") delete (b.data as Record<string, unknown>).Authorization;
      return b;
    },
  });
}

export { Sentry };
