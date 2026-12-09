/**
 * Diagnosis from a text description using the hard-coded catalogue (data/issues.catalog.js).
 * Returns the likely cause, severity, parts, labour and a transparent price.
 */
const { PRICING, ISSUES, FALLBACK } = require('../data/issues.catalog');
const { breakdown, roundTo } = require('./pricing.service');

const httpError = (message, status) => Object.assign(new Error(message), { status });

const normalize = (s) => ` ${String(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()} `;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parseKeyword(raw) {
    const [ k, w ] = raw.split('*');
    return { k, w: w ? Number(w) : (k.includes(' ') ? 3 : 1) };
}

function score(text, issue) {
    let total = 0;
    for (const raw of issue.keywords) {
        const { k, w } = parseKeyword(raw);
        const re = new RegExp(`\\b${esc(k)}(s|es|ed|ing)?\\b`);
        if (re.test(text)) total += w;
    }
    return total;
}

const URGENT = /\b(urgent|urgently|emergency|asap|immediately|right now|flooding|flooded|gushing)\b/;

function buildReport(issue, { confidence, urgent, alternatives }) {
    const [ hMin, hMax ] = issue.labourHours;
    const partsMin = issue.parts.reduce((a, p) => a + p.min, 0);
    const partsMax = issue.parts.reduce((a, p) => a + p.max, 0);
    const midHours = (hMin + hMax) / 2;
    const partsMid = Math.round((partsMin + partsMax) / 2);

    const emergency = urgent || issue.severity === 'emergency';
    const mult = emergency ? 1 + PRICING.urgentSurchargePct / 100 : 1;

    const lineItems = [
        { label: 'Inspection visit', amount: PRICING.visitCharge },
        { label: `Labour (about ${midHours} h)`, amount: Math.round(midHours * PRICING.hourlyRate) },
        { label: 'Parts (estimate)', amount: partsMid },
    ];
    const subtotal = lineItems.reduce((a, l) => a + l.amount, 0);
    if (emergency) lineItems.push({ label: `Emergency call-out (+${PRICING.urgentSurchargePct}%)`, amount: Math.round(subtotal * (mult - 1)) });

    const low = PRICING.visitCharge + hMin * PRICING.hourlyRate + partsMin;
    const high = PRICING.visitCharge + hMax * PRICING.hourlyRate + partsMax;
    const basePrice = roundTo(subtotal * mult, 10);

    return {
        issueKey: issue.key,
        title: issue.title,
        icon: issue.icon,
        category: issue.category,
        severity: emergency && issue.severity !== 'emergency' ? 'high' : issue.severity,
        urgent: emergency,
        confidence,
        cause: issue.cause,
        explanation: issue.explanation,
        fixSteps: issue.fixSteps,
        parts: issue.parts,
        labourHours: issue.labourHours,
        warranty: issue.warranty,
        lineItems,
        rangeMin: roundTo(low * mult, 10),
        rangeMax: roundTo(high * mult, 10),
        alternatives,
        pricing: breakdown(basePrice),
    };
}

/**
 * @param {{description?: string, issueKey?: string}} input  issueKey = the customer picked it from the list
 */
module.exports.diagnose = ({ description = '', issueKey } = {}) => {
    const text = normalize(description);
    const urgent = URGENT.test(text);

    if (issueKey) {
        const picked = [ ...ISSUES, FALLBACK ].find((i) => i.key === issueKey);
        if (!picked) throw httpError('Unknown issue', 400);
        return buildReport(picked, { confidence: 1, urgent, alternatives: [] });
    }
    if (text.trim().length < 5) throw httpError('Please describe the problem (a few words are enough)', 400);

    const ranked = ISSUES.map((issue) => ({ issue, s: score(text, issue) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s);

    if (!ranked.length) return buildReport(FALLBACK, { confidence: 0.3, urgent, alternatives: [] });

    const best = ranked[ 0 ];
    const second = ranked[ 1 ]?.s || 0;
    const confidence = Math.max(0.35, Math.min(0.95, 0.3 + 0.1 * best.s - 0.05 * second));
    const alternatives = ranked.slice(1, 3).map((r) => ({ issueKey: r.issue.key, title: r.issue.title }));
    return buildReport(best.issue, { confidence: Number(confidence.toFixed(2)), urgent, alternatives });
};

module.exports.listIssues = () => ISSUES.map(({ key, title, icon, category, severity }) => ({ key, title, icon, category, severity }));
