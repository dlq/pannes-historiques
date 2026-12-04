import { logEvent, requestRoute } from "./logging.js";

const DEFAULT_INSTANCE_NAME = "web";

export async function fetchContainerRequest(request, env, instanceName = DEFAULT_INSTANCE_NAME) {
  const started = Date.now();
  const url = new URL(request.url);
  const container = env.PANNES_CONTAINER.getByName(instanceName);
  let response;
  try {
    response = await container.fetch(request);
  } catch (error) {
    logEvent("container_fetch_failed", {
      level: "ERROR",
      error,
      method: request.method,
      route: requestRoute(url.pathname),
      duration_ms: Date.now() - started,
    });
    throw error;
  }
  const elapsedMs = Date.now() - started;
  logEvent("container_fetch_completed", {
    level: response.status >= 500 ? "ERROR" : "INFO",
    method: request.method,
    route: requestRoute(url.pathname),
    status_code: response.status,
    duration_ms: elapsedMs,
  });
  const headers = new Headers(response.headers);
  headers.set("X-Pannes-Worker-Container-Fetch-Ms", String(elapsedMs));
  headers.set("X-Pannes-Runtime", "container");
  const serverTiming = headers.get("Server-Timing");
  headers.set(
    "Server-Timing",
    [serverTiming, `worker-container;dur=${elapsedMs}`].filter(Boolean).join(", "),
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
