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

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function taskAssignmentTemplate(user, projectName) {
    const safeName = escapeHtml(user.name);
    const safeProject = escapeHtml(projectName);
    return {
        subject: `You've been assigned to: ${projectName}`,
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${safeName}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">You have been assigned to a new project:</p>
                <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
                    <h3 style="margin: 0 0 8px; color: #0f172a;">${safeProject}</h3>
                    <p style="margin: 0; color: #64748b; font-size: 13px;">Log in to the Timesheet portal to view project details and start tracking your time.</p>
                </div>
                <p style="font-size: 13px; color: #94a3b8;">If you have questions, contact your project manager.</p>
            </div>
        </div>`
    };
}

function taskUpdateTemplate(user, taskName, updateDetails) {
    const safeName = escapeHtml(user.name);
    const safeTask = escapeHtml(taskName);
    const safeDetails = escapeHtml(updateDetails);
    return {
        subject: `Task Update: ${taskName}`,
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${safeName}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">A task you're involved with has been updated:</p>
                <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
                    <h3 style="margin: 0 0 8px; color: #0f172a;">${safeTask}</h3>
                    <p style="margin: 0; color: #64748b; font-size: 13px;">${safeDetails}</p>
                </div>
            </div>
        </div>`
    };
}

function projectThresholdTemplate(user, project, details) {
    const { usedHours, estimatedHours, percent, thresholdPercent, exceeded } = details;
    const safeName = escapeHtml(user.name);
    const safeProject = escapeHtml(project.name);
    const appUrl = escapeHtml(process.env.APP_URL || '');
    const headline = exceeded
        ? `Project estimate exceeded: ${project.name}`
        : `Project at ${Math.round(percent)}% of estimated hours: ${project.name}`;
    const usedLabel = usedHours.toFixed(2);
    const estimatedLabel = estimatedHours.toFixed(2);
    return {
        subject: headline,
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #003D7A; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
                <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.85;">Credence AEC Innovations Pvt Ltd</p>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${safeName}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">
                    ${exceeded
                        ? 'A project you created has logged more time than its estimate.'
                        : 'A project you created has crossed its notification threshold.'}
                </p>
                <div style="background: white; border: 1px solid #e2e8f0; border-left: 4px solid ${exceeded ? '#dc2626' : '#F7941D'}; border-radius: 8px; padding: 16px; margin: 16px 0;">
                    <h3 style="margin: 0 0 12px; color: #0f172a;">${safeProject}</h3>
                    <p style="margin: 0 0 6px; font-size: 14px; color: #334155;"><strong>Logged:</strong> ${usedLabel} h</p>
                    <p style="margin: 0 0 6px; font-size: 14px; color: #334155;"><strong>Estimated:</strong> ${estimatedLabel} h</p>
                    <p style="margin: 0 0 6px; font-size: 14px; color: #334155;"><strong>Utilisation:</strong> ${percent.toFixed(1)}% (alert threshold ${thresholdPercent}%)</p>
                </div>
                ${appUrl ? `<div style="text-align: center; margin: 24px 0;"><a href="${appUrl}" style="background: #0066B3; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; display: inline-block;">Open Timesheet</a></div>` : ''}
                <p style="font-size: 13px; color: #475569;">Review the project budget and remaining scope so the team can adjust before further overruns.</p>
            </div>
        </div>`
    };
}

function passwordResetTemplate(user, resetLink) {
    const safeName = escapeHtml(user.name);
    const safeLink = escapeHtml(resetLink);
    return {
        subject: 'Password Reset Request',
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${safeName}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">We received a request to reset your password. Click the button below:</p>
                <div style="text-align: center; margin: 24px 0;">
                    <a href="${safeLink}" style="background: #3b82f6; color: white; padding: 12px 32px; border-radius: 8px; text-decoration: none; font-weight: 600;">Reset Password</a>
                </div>
                <p style="font-size: 13px; color: #94a3b8;">This link expires in 1 hour. If you didn't request this, ignore this email.</p>
            </div>
        </div>`
    };
}

function welcomeTemplate(user, tempPassword) {
    const safeName = escapeHtml(user.name);
    const safeEmail = escapeHtml(user.email);
    const safePassword = escapeHtml(tempPassword);
    return {
        subject: 'Welcome to Credence Timesheet',
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${safeName}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">Your account has been created. Here are your login details:</p>
                <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
                    <p style="margin: 0 0 8px; font-size: 14px;"><strong>Email:</strong> ${safeEmail}</p>
                    <p style="margin: 0; font-size: 14px;"><strong>Temporary Password:</strong> <code style="background: #f1f5f9; padding: 2px 8px; border-radius: 4px;">${safePassword}</code></p>
                </div>
                <p style="font-size: 13px; color: #ef4444; font-weight: 600;">Please change your password after first login.</p>
            </div>
        </div>`
    };
}

function passwordChangedAlertTemplate(user) {
    const safeName = escapeHtml(user.name);
    return {
        subject: 'Password Changed Successfully',
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #0f172a; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${safeName}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">Your password was changed successfully. If you didn't make this change, contact your administrator immediately.</p>
            </div>
        </div>`
    };
}

function accountSetupTemplate(user, setupLink, appUrl, expiresDays) {
    const safeName = escapeHtml(user.name);
    const safeEmail = escapeHtml(user.email);
    const safeLink = escapeHtml(setupLink);
    const safeAppUrl = escapeHtml(appUrl);
    return {
        subject: 'Set up your password — Credence Timesheet',
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #003D7A; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
                <h2 style="margin: 0;">Credence Timesheet</h2>
                <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.85;">Credence AEC Innovations Pvt Ltd</p>
            </div>
            <div style="background: #f8fafc; padding: 24px; border: 1px solid #e2e8f0; border-radius: 0 0 8px 8px;">
                <p style="font-size: 16px; color: #334155;">Hello <strong>${safeName}</strong>,</p>
                <p style="font-size: 14px; color: #475569;">Your Credence Timesheet account is ready. Set your password to start logging time and using the application.</p>
                <div style="text-align: center; margin: 28px 0;">
                    <a href="${safeLink}" style="background: #0066B3; color: white; padding: 12px 32px; border-radius: 8px; text-decoration: none; font-weight: 600; display: inline-block;">Set Up My Password</a>
                </div>
                <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
                    <p style="margin: 0 0 8px; font-size: 14px; color: #334155;"><strong>Your login email:</strong> ${safeEmail}</p>
                    <p style="margin: 0; font-size: 14px; color: #334155;"><strong>Application:</strong> <a href="${safeAppUrl}" style="color: #0066B3;">${safeAppUrl}</a></p>
                </div>
                <p style="font-size: 13px; color: #475569;">This setup link can be used once and expires in ${expiresDays} days. If it expires, use “Forgot password?” on the login page to request a new link.</p>
                <p style="font-size: 12px; color: #94a3b8; word-break: break-all;">If the button does not work, copy this address into your browser:<br>${safeLink}</p>
                <p style="font-size: 12px; color: #94a3b8;">If you were not expecting this email, you can ignore it — your account stays unchanged until the link is used.</p>
            </div>
        </div>`
    };
}

module.exports = {
    sendEmail,
    taskAssignmentTemplate,
    taskUpdateTemplate,
    projectThresholdTemplate,
    passwordResetTemplate,
    welcomeTemplate,
    passwordChangedAlertTemplate,
    accountSetupTemplate,
};
