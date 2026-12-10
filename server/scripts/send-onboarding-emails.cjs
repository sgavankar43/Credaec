/*
 * Sends a one-time "set up your password" email to every active user.
 *
 *   node server/scripts/send-onboarding-emails.cjs                    (dry run — lists recipients)
 *   node server/scripts/send-onboarding-emails.cjs --send             (sends to all active users)
 *   node server/scripts/send-onboarding-emails.cjs --send --only=a@x  (single recipient, for retries)
 *   ... --days=7 --role=EMPLOYEE
 *
 * Tokens are stored in the live database and expire after --days (default 7).
 * Sending an email does not change anyone's password; the recipient chooses a
 * new password through the normal reset-password screen.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const crypto = require('crypto');
const db = require('../db.cjs');
const emailService = require('../services/emailService.cjs');
const { writeAudit } = require('../services/audit.cjs');

const args = process.argv.slice(2);
const hasFlag = name => args.includes(`--${name}`);
const option = name => {
    const hit = args.find(arg => arg.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : '';
};

const shouldSend = hasFlag('send');
const days = Math.max(1, Math.min(30, parseInt(option('days') || '7', 10) || 7));
const roleFilter = (option('role') || '').toUpperCase();
const only = option('only')
    .split(',')
    .map(value => value.trim().toLowerCase())
    .filter(Boolean);

const appUrl = String(process.env.APP_URL || '').replace(/\/+$/, '');

if (!appUrl) {
    console.error('APP_URL is not set in .env — cannot build setup links.');
    process.exit(1);
}

if (shouldSend) {
    const missing = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'].filter(key => !process.env[key]);
    if (missing.length) {
        console.error(`Cannot send: missing ${missing.join(', ')} in .env`);
        process.exit(1);
    }
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
    await db.init();
    const { rows: activeUsers } = await db.query("SELECT * FROM users WHERE status = 'ACTIVE' AND email IS NOT NULL AND email <> ''");
    let recipients = activeUsers;
    if (only.length) {
        recipients = recipients.filter(user => only.includes(user.email.toLowerCase()));
    }
    if (roleFilter) {
        if (!['ADMIN', 'EMPLOYEE'].includes(roleFilter)) {
            console.error('--role must be ADMIN or EMPLOYEE');
            process.exit(1);
        }
        recipients = recipients.filter(user => user.role === roleFilter);
    }

    if (recipients.length === 0) {
        console.error('No matching active users found.');
        process.exit(1);
    }

    console.log(`\nCredence PMS — account setup emails`);
    console.log(`  Mode:      ${shouldSend ? 'SEND' : 'DRY RUN (add --send to deliver)'}`);
    console.log(`  App URL:   ${appUrl}`);
    console.log(`  From:      ${process.env.SMTP_FROM || process.env.SMTP_USER}`);
    console.log(`  Link life: ${days} day(s)`);
    console.log(`  Recipients: ${recipients.length}`);
    if (/^https?:\/\/(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(appUrl)) {
        console.log('  NOTE: APP_URL is a LAN address — only devices on the office network can open these links.');
    }
    console.log('');

    const delivered = [];
    const failed = [];
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

    for (const user of recipients) {
        if (!shouldSend) {
            console.log(`  [dry] ${user.role.padEnd(8)} ${user.name} <${user.email}>`);
            continue;
        }

        await db.query('UPDATE password_reset_tokens SET used = TRUE WHERE user_id = $1 AND used = FALSE', [user.id]);

        const token = crypto.randomBytes(32).toString('hex');
        await db.query(
            'INSERT INTO password_reset_tokens (token, user_id, expires_at, used) VALUES ($1, $2, $3, FALSE)',
            [token, user.id, expiresAt]
        );

        const setupLink = `${appUrl}/reset-password?token=${token}`;
        const template = emailService.accountSetupTemplate(user, setupLink, appUrl, days);

        try {
            const result = await emailService.sendEmail(user.email, template.subject, template.html);
            if (result.sent || result.logged) {
                delivered.push(user.email);
                console.log(`  SENT  ${user.role.padEnd(8)} ${user.name} <${user.email}>`);
            } else {
                failed.push({ email: user.email, error: result.error || 'unknown error' });
                console.log(`  FAIL  ${user.role.padEnd(8)} ${user.name} <${user.email}> — ${result.error || 'unknown error'}`);
            }
        } catch (error) {
            failed.push({ email: user.email, error: error.message });
            console.log(`  FAIL  ${user.role.padEnd(8)} ${user.name} <${user.email}> — ${error.message}`);
        }

        await delay(2000);
    }

    if (shouldSend) {
        writeAudit({
            actor: { id: 'system', name: 'Onboarding Mailer', role: 'SYSTEM', email: process.env.SMTP_USER },
            module: 'SECURITY',
            action: 'CREATE',
            severity: 'INFO',
            target: { type: 'USER', name: 'Account setup emails' },
            summary: `Sent account setup emails to ${delivered.length} of ${recipients.length} recipients`,
            details: delivered.join(', '),
        });

        console.log(`\n  Delivered: ${delivered.length}/${recipients.length}`);
        if (failed.length) {
            console.log('  Failed:');
            failed.forEach(item => console.log(`   - ${item.email}: ${item.error}`));
            console.log('  Re-run failed addresses with: --send --only=email1,email2');
        }
    } else {
        console.log('\n  Dry run only — no email was sent and no tokens were created.');
    }

    await db.close().catch(() => {});
    process.exit(shouldSend && failed.length ? 1 : 0);
})().catch(error => {
    console.error('Onboarding mailer failed:', error.message);
    process.exit(1);
});
