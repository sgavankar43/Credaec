import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

interface KPICardProps {
    title: string;
    value: string | number;
    trend?: string;
    trendUp?: boolean;
    icon: LucideIcon;
    subValue?: string;
    className?: string;
}

const KPICard: React.FC<KPICardProps> = ({ title, value, trend, trendUp, icon: Icon, subValue, className }) => {
    return (
        <div className={cn("erp-panel p-5", className)}>
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-medium text-muted-ink mb-1">{title}</p>
                    <h3 className="text-2xl font-semibold text-ink num">{value}</h3>
                </div>
                <Icon className="h-4 w-4 text-muted-ink shrink-0 mt-1" aria-hidden="true" />
            </div>

            {(trend || subValue) && (
                <div className="mt-3 flex items-center text-xs gap-2">
                    {trend && (
                        <span className={cn("font-medium num", trendUp ? "text-success" : "text-error")}>
                            {trend}
                        </span>
                    )}
                    {subValue && (
                        <span className="text-muted-ink">{subValue}</span>
                    )}
                </div>
            )}
        </div>
    );
};

export default KPICard;
