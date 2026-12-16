import { loadConfig, loadDotEnv } from "./config.mjs";
import { createApp } from "./app.mjs";
import { Store } from "./store.mjs";
import { startScheduler } from "./sync.mjs";
import { log } from "./security.mjs";

loadDotEnv(new URL("..", import.meta.url).pathname);
const config = loadConfig();
const store = new Store(config.dataDir, config.tokenEncryptionKey);
const server = createApp({ config, store });
startScheduler({ config, store });

server.listen(config.port, () => {
  log("info", "sinal-backend ouvindo", {
    port: config.port,
    oauthConfigured: config.missingForOAuth.length === 0,
    missingConfig: config.missingForOAuth.join(",") || "none",
  });
});
