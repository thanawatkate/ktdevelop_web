import nodemailer from "nodemailer";

export interface ContactNotificationInput {
  senderName: string;
  email: string;
  subject: string;
  message: string;
  phone?: string | null;
}

export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.CONTACT_NOTIFY_TO?.trim());
}

function notificationText(input: ContactNotificationInput): string {
  const phone = input.phone?.trim() ? `\nPhone: ${input.phone.trim()}` : "";
  return `New contact form submission\n\nName: ${input.senderName}\nEmail: ${input.email}${phone}\nSubject: ${input.subject}\n\n${input.message}\n`;
}

export async function sendContactNotification(input: ContactNotificationInput): Promise<boolean> {
  if (!isMailConfigured()) {
    return false;
  }

  try {
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS ?? "";
    const to = process.env.CONTACT_NOTIFY_TO!.trim();
    const from = process.env.SMTP_FROM?.trim() || user || to;

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      auth: user ? { user, pass } : undefined,
    });

    await transporter.sendMail({
      from,
      to,
      replyTo: input.email,
      subject: `[KT Develop] ${input.subject}`.slice(0, 200),
      text: notificationText(input),
    });
    return true;
  } catch {
    return false;
  }
}
