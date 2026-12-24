// Creates .env.local with fresh random secrets. Safe to run again: it never overwrites.
import fs from "node:fs";
import crypto from "node:crypto";
import { Wallet } from "ethers";
if (fs.existsSync(".env.local")) console.log(".env.local already exists, so nothing was changed.");
else {
  const s = Wallet.createRandom();
  fs.writeFileSync(".env.local", fs.readFileSync(".env.example", "utf8")
    .replace(/^SERVER_SIGNER_KEY=.*$/m, `SERVER_SIGNER_KEY=${s.privateKey}`)
    .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${crypto.randomBytes(32).toString("hex")}`));
  console.log("Created .env.local\nServer signer (public address):", s.address, "\nKeep .env.local private. Never upload it to GitHub.");
}
