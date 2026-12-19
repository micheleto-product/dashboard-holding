import { loadConfig, loadDotEnv } from "./config.mjs";
import { createStore } from "./store.mjs";
import { syncLinkedIn } from "./sync.mjs";

loadDotEnv(new URL("..", import.meta.url).pathname);
const config = loadConfig();
const store = createStore(config);
const result = await syncLinkedIn({ config, store });
console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);
