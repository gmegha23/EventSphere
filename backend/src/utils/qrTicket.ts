import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key() {
  const secret = process.env.QR_TICKET_ENCRYPTION_KEY ?? process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error("QR_TICKET_ENCRYPTION_KEY or JWT_SECRET must be configured with at least 32 characters");
  return createHash("sha256").update(secret).digest();
}

export function createQrTicketToken() {
  const token = randomBytes(32).toString("base64url");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return {
    token,
    tokenHash: createHash("sha256").update(token).digest("hex"),
    tokenCiphertext: ciphertext.toString("base64url"), tokenIv: iv.toString("base64url"), tokenAuthTag: cipher.getAuthTag().toString("base64url"),
  };
}

export function qrTicketTokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }

export function decryptQrTicketToken(ticket: { tokenCiphertext: string; tokenIv: string; tokenAuthTag: string }) {
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ticket.tokenIv, "base64url"));
  decipher.setAuthTag(Buffer.from(ticket.tokenAuthTag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ticket.tokenCiphertext, "base64url")), decipher.final()]).toString("utf8");
}
