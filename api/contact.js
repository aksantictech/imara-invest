const nodemailer = require('nodemailer');

const mailbox = 'contact@imarainvest.org';
const limits = { name: 100, company: 120, phone: 40, email: 254, message: 1500 };
const allowedOrigins = new Set([
  'https://imarainvest.org',
  'https://imarainvest-pied.vercel.app'
]);

module.exports = async function contact(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method === 'GET') {
    return response.json({ available: Boolean(process.env.LWS_SMTP_PASSWORD) });
  }
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'GET, POST');
    return response.status(405).end();
  }
  if (!allowedOrigins.has(request.headers.origin)) return response.status(403).end();
  if (!request.headers['content-type']?.startsWith('application/json')) {
    return response.status(415).end();
  }

  const fields = {};
  for (const [key, limit] of Object.entries(limits)) {
    const raw = request.body?.[key];
    if (typeof raw !== 'string' || raw.length > limit || (key !== 'company' && !raw.trim())) {
      return response.status(400).end();
    }
    fields[key] = raw.trim();
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(fields.email)) {
    return response.status(400).end();
  }
  if (!process.env.LWS_SMTP_PASSWORD) return response.status(503).end();

  const smtp = nodemailer.createTransport({
    host: process.env.LWS_SMTP_HOST || 'mail.imarainvest.org',
    port: 465,
    secure: true,
    auth: { user: mailbox, pass: process.env.LWS_SMTP_PASSWORD },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000
  });
  try {
    const result = await smtp.sendMail({
      from: { name: 'Formulaire IMARA INVEST', address: mailbox },
      to: mailbox,
      replyTo: { address: fields.email },
      subject: 'Nouveau message via imarainvest.org',
      text: [
        'Nom : ' + fields.name,
        'Entreprise : ' + (fields.company || 'Non renseignée'),
        'Téléphone : ' + fields.phone,
        'E-mail : ' + fields.email,
        '',
        fields.message
      ].join('\n')
    });
    if (!result.accepted.length) return response.status(502).end();
    return response.status(204).end();
  } catch (error) {
    console.error('Échec SMTP LWS', error.code);
    return response.status(502).end();
  }
};
