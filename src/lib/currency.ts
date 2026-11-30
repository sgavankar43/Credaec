const SUPPORTED_CURRENCIES = ['USD', 'INR', 'EUR', 'GBP'];

export const normalizeCurrency = (currency?: string): string =>
    SUPPORTED_CURRENCIES.includes(currency || '') ? (currency as string) : 'INR';

// Intl throws when the currency code is missing or unknown, which used to blank
// the whole invoice screen for legacy rows. Always fall back to a valid code.
export const formatCurrency = (amount: number, currency?: string, fractionDigits = 2): string => {
    const code = normalizeCurrency(currency);
    const value = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    try {
        return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
            style: 'currency',
            currency: code,
            minimumFractionDigits: fractionDigits,
            maximumFractionDigits: fractionDigits,
        }).format(value);
    } catch {
        return `${code} ${value.toFixed(fractionDigits)}`;
    }
};
