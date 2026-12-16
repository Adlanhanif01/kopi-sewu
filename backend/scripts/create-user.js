// Membuat akun admin/staf. Password TIDAK disimpan di repo.
// Pakai:  npm run user:create -- <username> "<Nama Lengkap>" <admin|staff> [cart_id]
//kalau folder root npm --prefix backend run user:create -- <username> "<Nama Lengkap>" <admin|staff>
// Password dibaca dari env NEW_USER_PASSWORD, atau diketik saat diminta.
import readline from "node:readline/promises";
import bcrypt from "bcryptjs";
import { query, getPool } from "../src/db/pool.js";

const [username, fullName, role, cartId] = process.argv.slice(2);
if (!username || !fullName || !["admin", "staff"].includes(role)) {
  console.error(
    'Pakai: npm run user:create -- <username> "<Nama Lengkap>" <admin|staff> [cart_id]',
  );
  process.exit(1);
}
let password = process.env.NEW_USER_PASSWORD;
if (!password) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  password = await rl.question("Kata sandi (min. 8 karakter): ");
  rl.close();
}
if (password.length < 8) {
  console.error("Kata sandi minimal 8 karakter.");
  process.exit(1);
}

const userId = `USR-${Date.now().toString(36)}`.slice(0, 15);
const hash = await bcrypt.hash(password, 10);
await query(
  `INSERT INTO users (user_id, full_name, username, password_hash, role, assigned_cart_id)
   VALUES ($1,$2,$3,$4,$5,$6)`,
  [userId, fullName, username, hash, role, cartId || null],
);
console.log(`Akun dibuat: ${username} (${role}) id=${userId}`);
await getPool().end();
