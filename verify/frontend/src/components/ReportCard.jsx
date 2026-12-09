import React from 'react'
import SeverityBadge from './SeverityBadge'
import PriceBreakdown from './PriceBreakdown'
import { inr } from '../utils/format'

// the diagnosis report: cause, what will be done, parts, and the transparent price
const ReportCard = ({ report, onPickAlternative }) => (
    <div>
        <div className='flex items-start gap-3'>
            <div className='h-12 w-12 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center text-2xl shrink-0'><i className={report.icon}></i></div>
            <div>
                <h3 className='text-xl font-bold leading-tight'>{report.title}</h3>
                <div className='flex items-center gap-2 mt-1'>
                    <SeverityBadge severity={report.severity} />
                    {report.urgent && <span className='text-xs font-semibold text-red-700'>Urgent</span>}
                    {report.confidence < 1 && <span className='text-xs text-gray-500'>{Math.round(report.confidence * 100)}% match</span>}
                </div>
            </div>
        </div>

        <h4 className='font-semibold mt-4'>Probable cause</h4>
        <p className='text-sm text-gray-700'>{report.cause}</p>
        <p className='text-sm text-gray-600 mt-1'>{report.explanation}</p>

        <h4 className='font-semibold mt-4'>What the plumber will do</h4>
        <ol className='list-decimal ml-5 text-sm text-gray-700'>
            {report.fixSteps.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <p className='text-xs text-gray-500 mt-2'>
            About {report.labourHours[ 0 ]}-{report.labourHours[ 1 ]} h of work · Parts: {report.parts.map((p) => `${p.name} (${inr(p.min)}-${inr(p.max)})`).join(', ')} · {report.warranty}
        </p>

        {report.alternatives?.length > 0 && onPickAlternative && (
            <p className='text-xs text-gray-600 mt-3'>Not quite right?{' '}
                {report.alternatives.map((a) => (
                    <button key={a.issueKey} onClick={() => onPickAlternative(a.issueKey)} className='underline text-sky-700 mr-2'>{a.title}</button>
                ))}
            </p>
        )}

        <div className='mt-4'>
            <PriceBreakdown lineItems={report.lineItems} basePrice={report.pricing.basePrice} customerFee={report.pricing.customerFee}
                customerFeePct={report.pricing.customerFeePct} total={report.pricing.total} rangeMin={report.rangeMin} rangeMax={report.rangeMax} />
        </div>
    </div>
)

export default ReportCard
