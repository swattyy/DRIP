// Print an ADMIN_PASSWORD_HASH for the given password (read from stdin, first line).
// Usage: printf '%s' 'the password' | node scripts/hash-password.js
import crypto from 'crypto';

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', () => {
  const password = input.split(/\r?\n/)[0];
  if (!password || password.length < 12) {
    console.error('Password must be at least 12 characters');
    process.exit(1);
  }
  const N = 16384, r = 8, p = 1;
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 32, { N, r, p });
  process.stdout.write(`scrypt:${N}:${r}:${p}:${salt.toString('base64')}:${key.toString('base64')}\n`);
});
