import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import {
    authService,
    type BulkEmployeeRow,
    type BulkUploadResult,
    type UserProfile,
} from '../../../services/authService';
import { useToast } from '../../../hooks/useToast';
import { downloadCsv } from '../../../lib/csv';

interface BulkUploadModalProps {
    isOpen: boolean;
    existingUsers: UserProfile[];
    onClose: () => void;
    onSuccess: () => void;
}

interface ParsedRow {
    rowNum: number;
    input: BulkEmployeeRow;
    issue?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SAMPLE_CSV = [
    'employeeCode,name,email,role,department,designation,password',
    'EMP/101,Aarav Mehta,aarav@credaec.in,EMPLOYEE,Structural Department,Structural Engineer,Credence@2026',
    'EMP/102,Priya Sharma,priya@credaec.in,EMPLOYEE,MEP Department,MEP BIM Specialist,Credence@2026',
].join('\n');

function splitCsvLine(line: string): string[] {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i += 1;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            out.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    out.push(current.trim());
    return out;
}

function parseCsvText(raw: string, existingEmails: Set<string>): ParsedRow[] {
    const lines = raw
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);
    if (lines.length === 0) return [];

    const firstCols = splitCsvLine(lines[0]).map(c => c.toLowerCase().replace(/[^a-z]/g, ''));
    const hasHeader = firstCols.includes('name') && firstCols.includes('email');
    const colIndex = (aliases: string[], fallback: number): number => {
        if (!hasHeader) return fallback;
        return firstCols.findIndex(c => aliases.includes(c));
    };

    const iCode = colIndex(['employeecode', 'code', 'empcode'], 0);
    const iName = colIndex(['name', 'fullname', 'employeename'], 1);
    const iEmail = colIndex(['email', 'emailaddress'], 2);
    const iRole = colIndex(['role'], 3);
    const iDept = colIndex(['department', 'dept'], 4);
    const iDesig = colIndex(['designation', 'title', 'jobtitle'], 5);
    const iPass = colIndex(['password'], 6);

    const dataLines = hasHeader ? lines.slice(1) : lines;
    const seen = new Set(existingEmails);

    return dataLines.map((line, idx) => {
        const cols = splitCsvLine(line);
        const employeeCode = iCode >= 0 ? (cols[iCode] || '').trim().toUpperCase() : '';
        const name = iName >= 0 ? (cols[iName] || '').trim() : '';
        const email = iEmail >= 0 ? (cols[iEmail] || '').trim().toLowerCase() : '';
        const roleRaw = iRole >= 0 ? (cols[iRole] || 'EMPLOYEE').trim().toUpperCase() : 'EMPLOYEE';
        const role: 'ADMIN' | 'EMPLOYEE' = roleRaw === 'ADMIN' ? 'ADMIN' : 'EMPLOYEE';
        const department = iDept >= 0 ? (cols[iDept] || '').trim() : '';
        const designation = iDesig >= 0 ? (cols[iDesig] || '').trim() : '';
        const password = iPass >= 0 ? (cols[iPass] || '').trim() : '';

        let issue: string | undefined;
        if (!name || !email) issue = 'Missing name or email';
        else if (!EMAIL_RE.test(email)) issue = 'Invalid email format';
        else if (roleRaw && roleRaw !== 'ADMIN' && roleRaw !== 'EMPLOYEE') issue = `Invalid role "${roleRaw}"`;
        else if (password && password.length < 8) issue = 'Password under 8 chars';
        else if (seen.has(email)) issue = 'Duplicate or existing email';

        if (!issue && email) seen.add(email);

        return {
            rowNum: idx + 1,
            input: {
                employeeCode: employeeCode || undefined,
                name,
                email,
                role,
                department,
                designation,
                password: password || undefined,
            },
            issue,
        };
    });
}

const BulkUploadModal: React.FC<BulkUploadModalProps> = ({ isOpen, existingUsers, onClose, onSuccess }) => {
    const { success, error: showError } = useToast();
    const [csvText, setCsvText] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [result, setResult] = useState<BulkUploadResult | null>(null);

    const existingEmails = useMemo(
        () => new Set(existingUsers.map(u => u.email.toLowerCase())),
        [existingUsers],
    );

    const parsed = useMemo(() => parseCsvText(csvText, existingEmails), [csvText, existingEmails]);
    const validRows = useMemo(() => parsed.filter(r => !r.issue), [parsed]);
    const invalidCount = parsed.length - validRows.length;

    if (!isOpen) return null;

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            setCsvText(String(reader.result || ''));
            setResult(null);
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    const handleDownloadTemplate = () => {
        downloadCsv(
            'credence-employee-onboarding-template.csv',
            ['employeeCode', 'name', 'email', 'role', 'department', 'designation', 'password'],
            [
                ['EMP/101', 'Aarav Mehta', 'aarav@credaec.in', 'EMPLOYEE', 'Structural Department', 'Structural Engineer', 'Credence@2026'],
                ['EMP/102', 'Priya Sharma', 'priya@credaec.in', 'EMPLOYEE', 'MEP Department', 'MEP BIM Specialist', 'Credence@2026'],
            ],
        );
    };

    const handleImport = async () => {
        if (validRows.length === 0) {
            showError('No valid rows ready for import');
            return;
        }
        setSubmitting(true);
        try {
            const res = await authService.bulkCreateUsers(validRows.map(r => r.input));
            const createdCount = res.summary?.createdCount ?? res.createdCount ?? res.created.length;
            const skippedCount = res.summary?.skippedCount ?? res.skippedCount ?? res.errors.length;
            setResult({
                ...res,
                emailsSent: res.emailsSent ?? createdCount,
                summary: res.summary ?? {
                    totalRows: validRows.length,
                    createdCount,
                    skippedCount,
                    errorCount: skippedCount,
                },
            });
            success(`Imported ${createdCount} employees (${skippedCount} skipped)`);
            onSuccess();
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Bulk import failed');
        } finally {
            setSubmitting(false);
        }
    };

    const handleClose = () => {
        setResult(null);
        setCsvText('');
        onClose();
    };

    return (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="bulk-modal-title">
            <div className="erp-modal max-w-3xl w-full">
                <div className="px-6 py-4 border-b border-rule flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <FileSpreadsheet className="w-5 h-5 text-accent" />
                        <div>
                            <h3 id="bulk-modal-title" className="text-base font-semibold text-ink">
                                Bulk Employee Onboarding (CSV)
                            </h3>
                            <p className="text-xs text-muted-ink">
                                Upload CSV or paste rows to onboard multiple engineers at once.
                            </p>
                        </div>
                    </div>
                    <button type="button" onClick={handleClose} className="p-1 text-muted-ink hover:text-ink">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <label className="erp-btn erp-btn-secondary cursor-pointer text-xs">
                                <Upload className="w-3.5 h-3.5" />
                                Upload CSV File
                                <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
                            </label>
                            <button
                                type="button"
                                onClick={() => {
                                    setCsvText(SAMPLE_CSV);
                                    setResult(null);
                                }}
                                className="erp-btn erp-btn-secondary text-xs"
                            >
                                Load Sample Rows
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={handleDownloadTemplate}
                            className="erp-btn erp-btn-secondary text-xs"
                        >
                            <Download className="w-3.5 h-3.5" />
                            Download CSV Template
                        </button>
                    </div>

                    <textarea
                        rows={6}
                        value={csvText}
                        onChange={e => {
                            setCsvText(e.target.value);
                            setResult(null);
                        }}
                        placeholder="employeeCode,name,email,role,department,designation,password"
                        className="erp-input font-mono text-xs"
                    />

                    {parsed.length > 0 && (
                        <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-ink">
                                    Preview: {validRows.length} valid, {invalidCount} skipped/invalid
                                </span>
                            </div>
                            <div className="max-h-48 overflow-y-auto border border-rule rounded">
                                <table className="erp-table text-xs">
                                    <thead>
                                        <tr>
                                            <th>#</th>
                                            <th>Code</th>
                                            <th>Name</th>
                                            <th>Email</th>
                                            <th>Dept & Role</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {parsed.map(r => (
                                            <tr key={r.rowNum}>
                                                <td className="font-mono">{r.rowNum}</td>
                                                <td className="font-mono">{r.input.employeeCode || 'Auto'}</td>
                                                <td>{r.input.name || '-'}</td>
                                                <td className="font-mono">{r.input.email || '-'}</td>
                                                <td>
                                                    {r.input.department || 'General'} ({r.input.role})
                                                </td>
                                                <td>
                                                    {r.issue ? (
                                                        <span className="inline-flex items-center gap-1 text-error">
                                                            <AlertCircle className="w-3.5 h-3.5" />
                                                            {r.issue}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-success">
                                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                                            Ready
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {result && (
                        <div className="p-3 rounded border border-rule bg-paper-2 text-xs text-ink">
                            Created <strong>{result.summary.createdCount}</strong> accounts, skipped{' '}
                            <strong>{result.summary.skippedCount}</strong>, errors{' '}
                            <strong>{result.summary.errorCount}</strong>. Welcome emails sent:{' '}
                            <strong>{result.emailsSent}</strong>.
                        </div>
                    )}

                    <div className="flex justify-end gap-3 pt-3 border-t border-rule">
                        <button type="button" onClick={handleClose} className="erp-btn erp-btn-secondary">
                            Close
                        </button>
                        <button
                            type="button"
                            disabled={submitting || validRows.length === 0}
                            onClick={handleImport}
                            className="erp-btn erp-btn-primary"
                        >
                            {submitting ? 'Importing...' : `Import ${validRows.length} Employee(s)`}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BulkUploadModal;
