// Test script for crypto + validation helpers
import { hashPassword, verifyPassword, generateToken, hashToken } from '../server/lib/crypto.ts';
import { validateEmail, validatePassword, validateRequired } from '../server/lib/validate.ts';

let pass = 0, fail = 0;
function check(label, cond) {
  if (cond) { console.log(`  ✅ ${label}`); pass++; }
  else       { console.error(`  ❌ ${label}`); fail++; }
}

// Crypto tests
const hash = hashPassword('mypassword123');
check('hashPassword returns salt:hash format', hash.includes(':') && hash.length > 20);
check('verifyPassword correct', verifyPassword('mypassword123', hash));
check('verifyPassword rejects wrong', !verifyPassword('wrongpass', hash));

const token = generateToken();
check('generateToken = 64 chars hex', token.length === 64 && /^[0-9a-f]+$/.test(token));
const tHash = hashToken(token);
check('hashToken = 64 chars hex', tHash.length === 64 && /^[0-9a-f]+$/.test(tHash));
check('hashToken is deterministic', hashToken(token) === tHash);
check('hashToken different tokens differ', hashToken(generateToken()) !== tHash);

// Validation tests
check('validateEmail valid', validateEmail('test@example.com'));
check('validateEmail with subdomain', validateEmail('shop@kirana.in'));
check('validateEmail rejects no @', !validateEmail('notanemail'));
check('validateEmail rejects no domain', !validateEmail('test@'));
check('validatePassword short', !validatePassword('abc').ok);
check('validatePassword exactly 6', validatePassword('abcdef').ok);
check('validatePassword long', validatePassword('supersecure123').ok);

const fullReq = { name: 'Ravi', email: 'ravi@kirana.com', password: 'pass123', shopName: 'Ravi Store' };
check('validateRequired all present', validateRequired(fullReq, ['name','email','password','shopName']) === null);
check('validateRequired missing field', validateRequired({name:'x'}, ['name','email']) !== null);
check('validateRequired empty string', validateRequired({name:''}, ['name']) !== null);

console.log(`\n${'─'.repeat(40)}`);
console.log(`Results: ${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
console.log('✅ All crypto + validation tests PASSED');
