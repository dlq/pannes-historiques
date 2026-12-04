import { Container } from "@cloudflare/containers";
import { logEvent } from "./logging.js";

export class PannesContainer extends Container {
  defaultPort = 8080;
  sleepAfter = "30m";
  pingEndpoint = "pannes/healthz";

  get envVars() {
    return {
      APP_HOST: "0.0.0.0",
      APP_LOG_ENVIRONMENT: "production",
      APP_PORT: "8080",
      AUTO_REFRESH_ON_SEARCH: "0",
      DURABLE_HISTORY_URL: "https://pannes.ca/api/durable/history-nearby",
      DURABLE_NEARBY_URL: "https://pannes.ca/api/durable/nearby",
      DURABLE_RUNTIME_URL: "https://pannes.ca/api/durable/runtime",
      NOMINATIM_USER_AGENT: "pannes-historiques/0.1 (+https://pannes.ca)",
    };
  }

  onStart() {
    logEvent("container_started");
  }

  onStop() {
    logEvent("container_stopped");
  }

  onError(error) {
    logEvent("container_failed", { level: "ERROR", error });
    throw new Error("container_failed");
  }
}
