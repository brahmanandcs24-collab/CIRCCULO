const nodemailer = require('nodemailer');
const env = require('../config/env');

let transporter = null;
const smtpConfigured = () => Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: { user: env.smtp.user, pass: env.smtp.pass },
    });
  }
  return transporter;
}

/** Sends the reset email; without SMTP it logs the link (development only). */
async function sendPasswordReset(email, token) {
  const link = `${env.appResetUrl}?token=${token}`;
  if (!smtpConfigured()) {
    if (env.nodeEnv !== 'production') console.log(`[mail disabled] Password reset for ${email}: ${link}`);
    return { sent: false };
  }
  await getTransporter().sendMail({
    from: env.smtp.from,
    to: email,
    subject: 'Reset your Circulo password',
    text: `Use this link to reset your password (valid 30 minutes):\n${link}\n\nReset token: ${token}`,
  });
  return { sent: true };
}

module.exports = { sendPasswordReset, smtpConfigured };
