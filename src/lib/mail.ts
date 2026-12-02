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

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim());
}

export interface GenericMailInput {
  to: string;
  subject: string;
  text: string;
}

/** Generic mail sender. Needs SMTP_HOST only (not CONTACT_NOTIFY_TO). */
export async function sendMail(input: GenericMailInput): Promise<boolean> {
  if (!isSmtpConfigured()) {
    return false;
  }

  try {
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS ?? "";
    const from = process.env.SMTP_FROM?.trim() || user || input.to;

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      auth: user ? { user, pass } : undefined,
    });

    await transporter.sendMail({ from, to: input.to, subject: input.subject.slice(0, 200), text: input.text });
    return true;
  } catch {
    return false;
  }
}

export type MailLocale = "th" | "en";

const MAIL_TEXT = {
  th: {
    resetSubject: "[KT Develop] ตั้งรหัสผ่านผู้ดูแลระบบใหม่",
    resetBody: (link: string) =>
      `มีคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีผู้ดูแลระบบของคุณ\n\nกดลิงก์ด้านล่างภายใน 30 นาที:\n${link}\n\nหากคุณไม่ได้ขอ สามารถเพิกเฉยอีเมลนี้ได้ รหัสผ่านเดิมจะไม่ถูกเปลี่ยน\n`,
    changedSubject: "[KT Develop] รหัสผ่านถูกเปลี่ยนแล้ว",
    changedBody:
      "รหัสผ่านของบัญชีผู้ดูแลระบบของคุณถูกเปลี่ยนแล้ว และทุกอุปกรณ์ถูกออกจากระบบ\n\nหากคุณไม่ได้เป็นผู้เปลี่ยน กรุณาติดต่อผู้ดูแลระบบทันที\n",
  },
  en: {
    resetSubject: "[KT Develop] Reset your admin password",
    resetBody: (link: string) =>
      `A password reset was requested for your admin account.\n\nOpen this link within 30 minutes:\n${link}\n\nIf you did not request this, ignore this email. Your password will not change.\n`,
    changedSubject: "[KT Develop] Your password was changed",
    changedBody:
      "The password for your admin account was changed and all devices were signed out.\n\nIf this was not you, contact your administrator immediately.\n",
  },
} as const;

export function passwordResetMail(locale: MailLocale, link: string): { subject: string; text: string } {
  const m = MAIL_TEXT[locale === "en" ? "en" : "th"];
  return { subject: m.resetSubject, text: m.resetBody(link) };
}

export function passwordChangedMail(locale: MailLocale): { subject: string; text: string } {
  const m = MAIL_TEXT[locale === "en" ? "en" : "th"];
  return { subject: m.changedSubject, text: m.changedBody };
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
