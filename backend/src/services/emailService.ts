import nodemailer from "nodemailer";

export async function sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_FROM) throw new Error("Password reset email is not configured");
  const port = Number(SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT is invalid");
  const transporter = nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined });
  await transporter.sendMail({ from: SMTP_FROM, to: email, subject: "Reset your EventSphere password", text: `Use this one-time link within 30 minutes to reset your password: ${resetUrl}`, html: `<p>Use this one-time link within 30 minutes to reset your password:</p><p><a href="${resetUrl}">Reset password</a></p>` });
}