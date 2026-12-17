const { ApiError } = require('../utils/helpers');

/**
 * Move a booking/purchase to a new status, enforcing the allowed-from list and
 * appending an audit entry. Caller is responsible for authorization.
 */
function transition(doc, to, { from, by, note }) {
  if (!from.includes(doc.status)) {
    throw ApiError.conflict(`Cannot change status from "${doc.status}" to "${to}"`);
  }
  doc.status = to;
  doc.statusHistory.push({ status: to, by, note });
}

/** Contact details are only revealed to the counterparty once a deal is accepted. */
function contactFor(user, revealed) {
  if (!user) return null;
  const base = { _id: user._id, name: user.name, avatar: user.avatar, isVerified: user.isVerified };
  return revealed ? { ...base, phone: user.phone, city: user.city } : base;
}

module.exports = { transition, contactFor };
