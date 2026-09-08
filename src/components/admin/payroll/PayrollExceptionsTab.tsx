import React from 'react';
import { AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';

export interface PayrollException {
    id: string;
    issueType: 'MISSING_RATE' | 'NEGATIVE_HOURS' | 'HIGH_HOURS' | 'DUPLICATE_ENTRY';
    employeeName: string;
    date: string;
    project: string;
    details: string;
    severity: 'HIGH' | 'MEDIUM' | 'LOW';
}

interface PayrollExceptionsTabProps {
    data: PayrollException[];
    onFixIssue: (issue: PayrollException) => void;
}

const PayrollExceptionsTab: React.FC<PayrollExceptionsTabProps> = ({ data, onFixIssue }) => {

    const getSeverityBadge = (severity: PayrollException['severity']) => {
        switch (severity) {
            case 'HIGH':
                return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-rose-100 text-rose-700">High</span>;
            case 'MEDIUM':
                return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-700">Medium</span>;
            case 'LOW':
                return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-600">Low</span>;
        }
    };

    return (
        <div className="space-y-4">
            {data.length > 0 ? (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start">
                    <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 mr-3 flex-shrink-0" />
                    <div>
                        <h3 className="text-sm font-medium text-amber-800">Review Required</h3>
                        <p className="text-sm text-amber-700 mt-1">Found {data.length} potential {data.length === 1 ? 'issue' : 'issues'} that may affect payroll accuracy. Please resolve these before locking the period.</p>
                    </div>
                </div>
            ) : (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex items-start">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 mr-3 flex-shrink-0" />
                    <div>
                        <h3 className="text-sm font-medium text-emerald-800">All Clear</h3>
                        <p className="text-sm text-emerald-700 mt-1">No payroll issues detected for this period.</p>
                    </div>
                </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                        <tr>
                            <th className="px-4 py-3">Severity</th>
                            <th className="px-4 py-3">Issue Type</th>
                            <th className="px-4 py-3">Employee</th>
                            <th className="px-4 py-3">Date</th>
                            <th className="px-4 py-3">Project</th>
                            <th className="px-4 py-3">Problem Details</th>
                            <th className="px-4 py-3 text-center">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {data.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3">{getSeverityBadge(item.severity)}</td>
                                <td className="px-4 py-3 font-medium text-slate-700">{item.issueType.replace(/_/g, ' ')}</td>
                                <td className="px-4 py-3 text-slate-900">{item.employeeName}</td>
                                <td className="px-4 py-3 text-slate-500">{item.date}</td>
                                <td className="px-4 py-3 text-slate-600">{item.project}</td>
                                <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={item.details}>{item.details}</td>
                                <td className="px-4 py-3 text-center">
                                    <button
                                        onClick={() => onFixIssue(item)}
                                        className="text-blue-600 hover:text-blue-700 font-medium text-xs flex items-center justify-center mx-auto hover:underline"
                                    >
                                        Fix Issue <ArrowRight className="h-3 w-3 ml-1" />
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {data.length === 0 && (
                            <tr>
                                <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                                    Nothing to show — no exceptions were found in this period.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default PayrollExceptionsTab;
