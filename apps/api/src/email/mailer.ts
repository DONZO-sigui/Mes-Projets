import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env.js";

let transporter: Transporter | undefined;

function getTransporter(): Transporter {
  if (!transporter) {
    const port = env.SMTP_PORT ?? 1025;
    const auth = env.SMTP_USER && env.SMTP_PASSWORD
      ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
      : undefined;

    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST ?? "127.0.0.1",
      port,
      secure: port === 465,
      ...(auth ? { auth } : {}),
    });
  }
  return transporter;
}

export async function sendVerificationEmail(
  email: string,
  verificationUrl: string,
  locale: "fr" | "en",
): Promise<void> {
  const isFrench = locale === "fr";
  await getTransporter().sendMail({
    from: env.SMTP_FROM ?? "no-reply@visite-guinee.test",
    to: email,
    subject: isFrench ? "Confirmez votre adresse e-mail" : "Verify your email address",
    text: isFrench
      ? `Pour confirmer votre adresse e-mail, ouvrez ce lien (valable 30 minutes) :\n\n${verificationUrl}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.`
      : `To verify your email address, open this link (valid for 30 minutes):\n\n${verificationUrl}\n\nIf you did not request this, you can ignore this message.`,
  });
}
