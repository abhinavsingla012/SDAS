import { pathToFileURL } from 'node:url';
import './config/env.js';
import { connectDB, disconnectDB } from './utils/db.js';
import { User } from './models/User.js';
import { RefreshToken } from './models/RefreshToken.js';

const MIN_LENGTH = 8;

// Staff can't change their own password in the app yet, so this resets one
// from the command line and signs that user out of every session.
export async function setUserPassword(email, password) {
  if (!password || password.length < MIN_LENGTH) {
    throw new Error(`The new password must be at least ${MIN_LENGTH} characters`);
  }

  const user = await User.findOne({ email: String(email ?? '').trim().toLowerCase() });
  if (!user) throw new Error(`No user with email ${email}`);

  user.password = password;
  await user.save();
  const { modifiedCount } = await RefreshToken.updateMany(
    { userId: user.id, revokedAt: null },
    { revokedAt: new Date() }
  );
  return { email: user.email, sessionsRevoked: modifiedCount };
}

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error('Usage: node setPassword.js <email>, with the new password in NEW_PASSWORD');

  const connection = await connectDB();
  console.log(`Database: ${connection.name} on ${connection.host}`);

  try {
    const { email: updated, sessionsRevoked } = await setUserPassword(email, process.env.NEW_PASSWORD);
    console.log(`Password changed for ${updated}; signed out ${sessionsRevoked} session(s).`);
  } finally {
    await disconnectDB();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
