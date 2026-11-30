const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const router = express.Router();

router.use(authenticate);
router.use(requireAdmin);
const db = require('../db.cjs');

const INVOICE_STATUSES = ['DRAFT', 'SENT', 'PAID', 'PARTIAL', 'OVERDUE', 'CANCELLED'];
const PAYMENT_MODES = ['BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE', 'ONLINE'];
const CURRENCIES = ['USD', 'INR', 'EUR', 'GBP'];

const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
const toNumber = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
};
const todayIso = () => new Date().toISOString().slice(0, 10);

// Sequential invoice numbers per year so two invoices can never share a random number.
function nextInvoiceNo() {
    const prefix = String(db.data.settings?.billing?.invoicePrefix || 'INV-');
    const year = new Date().getFullYear();
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`^${escaped}${year}-(\\d+)$`);
    const highest = (db.data.invoices || []).reduce((max, invoice) => {
        const match = pattern.exec(String(invoice.invoiceNo || ''));
        return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    return `${prefix}${year}-${String(highest + 1).padStart(4, '0')}`;
}

const normalizeItems = items => (Array.isArray(items) ? items : []).map((item, index) => {
    const quantity = toNumber(item?.quantity);
    const unitPrice = toNumber(item?.unitPrice);
    let amount = round2(quantity * unitPrice);
    if (!amount && item?.amount !== undefined) amount = round2(item.amount);
    return {
        id: item?.id || `item_${index + 1}`,
        description: String(item?.description ?? ''),
        quantity,
        unitPrice,
        amount,
    };
});

const normalizePayments = payments => (Array.isArray(payments) ? payments : []).map((payment, index) => ({
    id: payment?.id || `pay_${index + 1}`,
    amount: round2(payment?.amount),
    date: payment?.date || '',
    mode: PAYMENT_MODES.includes(payment?.mode) ? payment.mode : 'BANK_TRANSFER',
    referenceNo: payment?.referenceNo || '',
    notes: payment?.notes || '',
}));

const findClient = invoice => (db.data.clients || []).find(c => c.id === invoice.clientId);
const findProject = invoice => (db.data.projects || []).find(p => p.id === invoice.projectId);

// Legacy invoices were written without currency, items or payments. Every response
// goes through here so the UI can rely on a stable shape no matter how old the row is.
const normalizeInvoice = raw => {
    const invoice = raw || {};
    const client = findClient(invoice);
    const project = findProject(invoice);

    const items = normalizeItems(invoice.items);
    const payments = normalizePayments(invoice.payments);

    const subtotal = items.length > 0
        ? round2(items.reduce((sum, item) => sum + item.amount, 0))
        : round2(invoice.subtotal);
    const taxAmount = round2(invoice.taxAmount);
    const discount = round2(invoice.discount);
    const totalAmount = items.length > 0
        ? round2(subtotal + taxAmount - discount)
        : round2(invoice.totalAmount !== undefined ? invoice.totalAmount : subtotal + taxAmount - discount);

    const paidAmount = payments.length > 0
        ? round2(payments.reduce((sum, payment) => sum + payment.amount, 0))
        : round2(invoice.paidAmount);
    const balanceAmount = Math.max(0, round2(totalAmount - paidAmount));

    let status = INVOICE_STATUSES.includes(invoice.status) ? invoice.status : '';
    if (!status) {
        status = totalAmount > 0 && balanceAmount === 0 ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'DRAFT';
    }
    if (balanceAmount > 0 && (status === 'SENT' || status === 'PARTIAL') && invoice.dueDate && invoice.dueDate < todayIso()) {
        status = 'OVERDUE';
    }

    const currency = CURRENCIES.includes(invoice.currency)
        ? invoice.currency
        : CURRENCIES.includes(client?.currency) ? client.currency : 'INR';

    return {
        ...invoice,
        clientId: invoice.clientId || '',
        clientName: invoice.clientName || client?.companyName || client?.name || '',
        projectId: invoice.projectId || '',
        projectName: invoice.projectName || project?.name || '',
        currency,
        type: invoice.type || 'FIXED',
        items,
        payments,
        subtotal,
        taxAmount,
        discount,
        totalAmount,
        paidAmount,
        balanceAmount,
        status,
    };
};

router.get('/', (req, res) => {
    res.json((db.data.invoices || []).map(normalizeInvoice));
});

router.get('/next-number', (req, res) => {
    res.json({ invoiceNo: nextInvoiceNo() });
});

router.get('/:id', (req, res) => {
    const invoice = (db.data.invoices || []).find(i => i.id === req.params.id);
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    res.json(normalizeInvoice(invoice));
});

router.post('/', (req, res) => {
    const body = req.body || {};
    if (!body.clientId) {
        return res.status(400).json({ error: 'clientId is required' });
    }
    if (body.totalAmount !== undefined && !Number.isFinite(Number(body.totalAmount))) {
        return res.status(400).json({ error: 'totalAmount must be a number' });
    }
    if (body.status !== undefined && !INVOICE_STATUSES.includes(body.status)) {
        return res.status(400).json({ error: 'Invalid invoice status' });
    }

    const items = normalizeItems(body.items);
    const subtotal = items.length > 0
        ? round2(items.reduce((sum, item) => sum + item.amount, 0))
        : round2(body.subtotal);
    const taxAmount = round2(body.taxAmount);
    const discount = round2(body.discount);
    const totalAmount = items.length > 0
        ? round2(subtotal + taxAmount - discount)
        : round2(body.totalAmount !== undefined ? body.totalAmount : subtotal + taxAmount - discount);

    const invoice = normalizeInvoice({
        ...body,
        id: `inv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        invoiceNo: String(body.invoiceNo || '').trim() || nextInvoiceNo(),
        date: body.date || todayIso(),
        items,
        subtotal,
        taxAmount,
        discount,
        totalAmount,
        paidAmount: round2(body.paidAmount),
        payments: body.payments,
        status: body.status || 'DRAFT',
        createdBy: req.user.id,
        createdAt: new Date().toISOString(),
    });

    if (!db.data.invoices) db.data.invoices = [];
    db.data.invoices.unshift(invoice);
    db.save();

    writeAudit({
        req,
        module: 'BILLING',
        action: 'CREATE',
        target: { type: 'INVOICE', id: invoice.id, name: invoice.invoiceNo },
        summary: `Created invoice ${invoice.invoiceNo} for ${invoice.clientName || invoice.clientId}`,
    });

    res.status(201).json(invoice);
});

router.put('/:id', (req, res) => {
    const index = (db.data.invoices || []).findIndex(i => i.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Invoice not found' });

    const body = req.body || {};
    if (body.status !== undefined && !INVOICE_STATUSES.includes(body.status)) {
        return res.status(400).json({ error: 'Invalid invoice status' });
    }

    const current = db.data.invoices[index];
    if (current.status === 'PAID' && body.status !== 'PAID') {
        return res.status(409).json({ error: 'Paid invoices cannot be reopened' });
    }

    db.data.invoices[index] = normalizeInvoice({
        ...current,
        ...body,
        id: current.id,
        paidAmount: current.paidAmount,
        payments: current.payments,
        updatedAt: new Date().toISOString(),
    });
    db.save();

    writeAudit({
        req,
        module: 'BILLING',
        action: 'UPDATE',
        target: { type: 'INVOICE', id: current.id, name: current.invoiceNo },
        summary: `Updated invoice ${current.invoiceNo}`,
    });

    res.json(db.data.invoices[index]);
});

router.post('/:id/payments', (req, res) => {
    const index = (db.data.invoices || []).findIndex(i => i.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Invoice not found' });

    const invoice = normalizeInvoice(db.data.invoices[index]);
    if (invoice.status === 'CANCELLED') {
        return res.status(409).json({ error: 'Cannot record a payment on a cancelled invoice' });
    }

    const amount = round2(req.body.amount);
    if (!(amount > 0)) {
        return res.status(400).json({ error: 'Payment amount must be greater than zero' });
    }
    if (amount > invoice.balanceAmount) {
        return res.status(400).json({ error: `Payment exceeds outstanding balance of ${invoice.balanceAmount}` });
    }

    const payment = {
        id: `pay_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        amount,
        date: req.body.date || todayIso(),
        mode: PAYMENT_MODES.includes(req.body.mode) ? req.body.mode : 'BANK_TRANSFER',
        referenceNo: req.body.referenceNo || '',
        notes: req.body.notes || '',
    };
    invoice.payments.unshift(payment);
    invoice.paidAmount = round2(invoice.paidAmount + amount);
    invoice.balanceAmount = Math.max(0, round2(invoice.totalAmount - invoice.paidAmount));
    invoice.status = invoice.balanceAmount <= 0 ? 'PAID' : 'PARTIAL';
    invoice.updatedAt = new Date().toISOString();

    db.data.invoices[index] = invoice;
    db.save();

    writeAudit({
        req,
        module: 'BILLING',
        action: 'UPDATE',
        target: { type: 'INVOICE', id: invoice.id, name: invoice.invoiceNo },
        summary: `Recorded payment of ${amount} on ${invoice.invoiceNo}`,
    });

    res.status(201).json(invoice);
});

router.delete('/:id', (req, res) => {
    const invoice = (db.data.invoices || []).find(i => i.id === req.params.id);
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

    db.data.invoices = db.data.invoices.filter(i => i.id !== req.params.id);
    db.save();

    writeAudit({
        req,
        module: 'BILLING',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'INVOICE', id: invoice.id, name: invoice.invoiceNo },
        summary: `Deleted invoice ${invoice.invoiceNo}`,
    });

    res.json({ success: true });
});

module.exports = router;
