const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/common');

const app = express();

app.use(helmet());
app.use(
  cors({
    // Native apps send no Origin header; browsers (admin panel) must be allow-listed.
    origin: (origin, cb) => {
      if (!origin || env.clientOrigins.length === 0 || env.clientOrigins.includes(origin)) return cb(null, true);
      cb(new Error('Origin not allowed'));
    },
  })
);
app.use(express.json({ limit: '1mb' }));
if (env.nodeEnv !== 'test') app.use(morgan('dev'));

app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
