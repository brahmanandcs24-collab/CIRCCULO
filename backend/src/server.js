
const dns = require('node:dns');

// Fix MongoDB Atlas DNS resolution
dns.setServers(['8.8.8.8', '1.1.1.1']);

const env = require('./config/env');
const { connectDB } = require('./config/db');
const app = require('./app');
const { markOverdue, sendReminders } = require('./controllers/rental.controller');

async function main() {
  await connectDB();
  console.log('MongoDB connected');

  // Overdue detection + 24h reminders, every 15 minutes.
  const tick = () =>
    Promise.all([markOverdue(), sendReminders()])
      .catch((e) => console.error('scheduler:', e.message));

  setInterval(tick, 15 * 60 * 1000).unref();
  tick();

  app.listen(env.port, '0.0.0.0', () =>
    console.log(`Circulo API listening on :${env.port}`)
  );
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
