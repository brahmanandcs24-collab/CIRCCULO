const Notification = require('../models/Notification');

/**
 * Create an in-app notification. Failures never break the main request.
 * (Expo push delivery can be layered on here using user.pushToken.)
 */
async function notify(userId, type, title, body, data = {}) {
  try {
    return await Notification.create({ user: userId, type, title, body, data });
  } catch (err) {
    console.error('notify failed:', err.message);
    return null;
  }
}

module.exports = { notify };
