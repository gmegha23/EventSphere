import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";

const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);
if (!Number.isInteger(rounds) || rounds < 10 || rounds > 15) throw new Error("BCRYPT_ROUNDS must be an integer from 10 to 15");
let dummyHashPromise: Promise<string> | undefined;

export async function hashPassword(password: string): Promise<string> {
  if (Buffer.byteLength(password, "utf8") > 72) throw new RangeError("Password exceeds bcrypt's 72-byte limit");
  return bcrypt.hash(password, rounds);
}

export async function verifyPassword(password: string, hash?: string): Promise<boolean> {
  const safeHash = hash ?? await (dummyHashPromise ??= bcrypt.hash(randomBytes(24).toString("hex"), rounds));
  try { return await bcrypt.compare(password, safeHash) && Boolean(hash); }
  catch { return false; }
}