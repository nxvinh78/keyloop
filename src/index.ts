import { createApp } from "./app";
import { createDatabase } from "./db";

const port = Number(process.env.PORT ?? 3000);
const database = createDatabase();
const app = createApp({ database });
const server = app.listen(port, () => {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "info",
      event: "server_started",
      port
    })
  );
});

function shutdown(signal: string): void {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "info",
      event: "server_stopping",
      signal
    })
  );
  server.close((error) => {
    database.close();
    if (error) {
      console.error(JSON.stringify({ level: "error", event: "server_shutdown_failed", errorName: error.name }));
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
