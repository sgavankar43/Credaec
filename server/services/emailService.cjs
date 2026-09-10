const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
    if (transporter) return transporter;

    if (!process.env.SMTP_HOST || process.env.SMTP_HOST === 'smtp.gmail.com' && process.env.SMTP_USER === 'your-email@gmail.com') {
        console.log('[Email] SMTP not configured — emails will be logged to console only');
        return null;
    }

    transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_PORT === '465',
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    return transporter;
}

async function sendEmail(to, subject, htmlBody) {
    const transport = getTransporter();

    if (!transport) {
        console.log(`\n[Email Service] ─────────────────────────────────`);
        console.log(`  To:      ${to}`);
        console.log(`  Subject: ${subject}`);
        console.log(`  Body:    ${htmlBody.replace(/<[^>]*>/g, '').substring(0, 200)}...`);
        console.log(`─────────────────────────────────────────\n`);
        return { logged: true };
    }

    try {
        const info = await transport.sendMail({
            from: process.env.SMTP_FROM,
            to,
            subject,
            html: htmlBody,
        });
        console.log(`[Email] Sent to ${to}: ${subject} (${info.messageId})`);
        return { sent: true, messageId: info.messageId };
    } catch (err) {
        console.error(`[Email] Failed to send to ${to}:`, err.message);
        return { sent: false, error: err.message };
    }
}

function taskAssignmentTemplate(user, projectName) {
    return {
        subject: `You've been assigned to: ${projectName}`,
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${user.name}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">You have been assigned to a new project:</p>
                <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
                    <h3 style="margin: 0 0 8px; color: #0f172a;">${projectName}</h3>
                    <p style="margin: 0; color: #64748b; font-size: 13px;">Log in to the Timesheet portal to view project details and start tracking your time.</p>
                </div>
                <p style="font-size: 13px; color: #94a3b8;">If you have questions, contact your project manager.</p>
            </div>
        </div>`
    };
}

function taskUpdateTemplate(user, taskName, updateDetails) {
    return {
        subject: `Task Update: ${taskName}`,
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${user.name}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">A task you're involved with has been updated:</p>
                <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
                    <h3 style="margin: 0 0 8px; color: #0f172a;">${taskName}</h3>
                    <p style="margin: 0; color: #64748b; font-size: 13px;">${updateDetails}</p>
                </div>
            </div>
        </div>`
    };
}

function passwordResetTemplate(user, resetLink) {
    return {
        subject: 'Password Reset Request',
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${user.name}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">We received a request to reset your password. Click the button below:</p>
                <div style="text-align: center; margin: 24px 0;">
                    <a href="${resetLink}" style="background: #3b82f6; color: white; padding: 12px 32px; border-radius: 8px; text-decoration: none; font-weight: 600;">Reset Password</a>
                </div>
                <p style="font-size: 13px; color: #94a3b8;">This link expires in 1 hour. If you didn't request this, ignore this email.</p>
            </div>
        </div>`
    };
}

function welcomeTemplate(user, tempPassword) {
    return {
        subject: 'Welcome to Credence Timesheet',
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${user.name}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">Your account has been created. Here are your login details:</p>
                <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
                    <p style="margin: 0 0 8px; font-size: 14px;"><strong>Email:</strong> ${user.email}</p>
                    <p style="margin: 0; font-size: 14px;"><strong>Temporary Password:</strong> <code style="background: #f1f5f9; padding: 2px 8px; border-radius: 4px;">${tempPassword}</code></p>
                </div>
                <p style="font-size: 13px; color: #ef4444; font-weight: 600;">Please change your password after first login.</p>
            </div>
        </div>`
    };
}

function passwordChangedAlertTemplate(user) {
    return {
        subject: 'Password Changed Successfully',
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${user.name}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">Your password was changed successfully. If you didn't make this change, contact your administrator immediately.</p>
            </div>
        </div>`
    };
}

module.exports = {
    sendEmail,
    taskAssignmentTemplate,
    taskUpdateTemplate,
    passwordResetTemplate,
    welcomeTemplate,
    passwordChangedAlertTemplate,
};
