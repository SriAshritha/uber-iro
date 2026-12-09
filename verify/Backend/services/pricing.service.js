const COMMISSION = () => ({
    customerFeePct: Number(process.env.CUSTOMER_FEE_PCT ?? 5),        // platform fee added on top for the customer
    plumberCommissionPct: Number(process.env.PLUMBER_COMMISSION_PCT ?? 10), // taken from the plumber's share
});

const roundTo = (n, step) => Math.round(n / step) * step;
module.exports.roundTo = roundTo;

/** Commission model: both sides pay LeakLens. */
module.exports.breakdown = (basePrice) => {
    const { customerFeePct, plumberCommissionPct } = COMMISSION();
    const customerFee = Math.round((basePrice * customerFeePct) / 100);
    const plumberCommission = Math.round((basePrice * plumberCommissionPct) / 100);
    return {
        basePrice,
        customerFeePct,
        customerFee,
        total: basePrice + customerFee,                         // what the customer pays
        plumberCommissionPct,
        plumberCommission,
        plumberEarning: basePrice - plumberCommission,          // what the plumber keeps
        platformRevenue: customerFee + plumberCommission,
    };
};
