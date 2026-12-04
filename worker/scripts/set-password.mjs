#!/usr/bin/env node
/**
 * Setzt das Passwort eines CRM-Benutzers. Das Passwort wird aus der Zwischenablage gelesen,
 * nie angezeigt, und die Zwischenablage danach geleert.
 *
 * Aufruf (im Ordner worker): node scripts/set-password.mjs info@webgmacht.ch
 */
import { execFileSync } from "node:child_process";
import { db } from "../lib/env.mjs";

const email = String(process.argv[2] ?? "").trim().toLowerCase();
if (!email) {
  console.error("Aufruf: node scripts/set-password.mjs <email>");
  process.exit(2);
}

const password = execFileSync("pbpaste").toString().replace(/[\r\n]+$/, "");
if (password.length < 12) {
  console.error(`Die Zwischenablage enthält kein gültiges Passwort (mindestens 12 Zeichen, gefunden: ${password.length}).`);
  process.exit(1);
}

const { data, error: listError } = await db.auth.admin.listUsers({ perPage: 1000 });
if (listError) throw listError;
const user = data.users.find((u) => u.email?.toLowerCase() === email);
if (!user) {
  console.error(`Kein Benutzer mit der E-Mail ${email} gefunden.`);
  process.exit(1);
}

const { error } = await db.auth.admin.updateUserById(user.id, { password });
if (error) {
  console.error(`Passwort konnte nicht gesetzt werden: ${error.message}`);
  process.exit(1);
}
execFileSync("pbcopy", { input: "" });
console.log(`Passwort für ${email} gesetzt (${password.length} Zeichen). Zwischenablage geleert.`);
process.exit(0);
