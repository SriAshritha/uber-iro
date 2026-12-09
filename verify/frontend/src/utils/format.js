export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`

export const SEVERITY = {
    low: { label: 'Minor', cls: 'bg-green-100 text-green-800' },
    medium: { label: 'Moderate', cls: 'bg-amber-100 text-amber-800' },
    high: { label: 'Serious', cls: 'bg-orange-100 text-orange-800' },
    emergency: { label: 'Emergency', cls: 'bg-red-100 text-red-800' },
}

export const PAYMENT_METHODS = {
    cash: { label: 'Cash', icon: 'ri-money-rupee-circle-line', hint: 'Pay the plumber in cash when the work is done' },
    upi: { label: 'UPI', icon: 'ri-qr-code-line', hint: 'Pay the plumber by UPI when the work is done' },
    card: { label: 'Card', icon: 'ri-bank-card-line', hint: 'Pay the plumber by card when the work is done' },
    wallet: { label: 'Wallet', icon: 'ri-wallet-3-line', hint: 'Pay the plumber from your wallet when the work is done' },
}
