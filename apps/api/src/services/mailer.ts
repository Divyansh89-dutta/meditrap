import nodemailer, { type Transporter } from "nodemailer";
import { env, isProd } from "../config/env.js";

let transporter: Transporter | undefined;
const getTransporter = (): Transporter | null => {
  if (transporter) return transporter;
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) return null;
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  return transporter;
};

export async function sendMail(to: string, subject: string, text: string, html?: string): Promise<void> {
  const t = getTransporter();
  if (!t) {
    if (isProd) throw new Error("SMTP is not configured");
    console.info(`[mail:dev] SMTP not configured. To: ${to} | ${subject}\n${text}`);
    return;
  }
  await t.sendMail({ from: env.SMTP_USER, to, subject, text, html });
}

export function sendPasswordResetEmail(to: string, link: string): Promise<void> {
  return sendMail(
    to,
    "Reset your Meditrap password",
    `Use this link on the phone where Meditrap is installed to reset your password (valid for 30 minutes):\n${link}\n\nIf you did not request this, ignore this email.`,
    `<p>Open this email on the phone where Meditrap is installed and tap the link to reset your password (valid for 30 minutes):</p><p><a href="${link}">Reset password</a></p><p>If you did not request this, ignore this email.</p>`,
  );
}
