// Uso: printf 'senha' | node src/hash-password.mjs  (não passe senha como argumento)
import { hashPassword } from "./users.mjs";
let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;
const password = input.replace(/\r?\n$/, "");
if (password.length < 10) { console.error("Use senha com pelo menos 10 caracteres."); process.exit(1); }
console.log(hashPassword(password));
