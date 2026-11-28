import { Panel } from '@/components/console/panel'
import type { FieldAnswer } from '@/lib/types'

/** "Yes", "Haldi, Mehendi", "40 guests": an answer as the customer gave it. */
function answerText({ value, unit }: FieldAnswer): string {
  const text = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : Array.isArray(value) ? value.join(', ') : String(value)
  return unit ? `${text} ${unit}` : text
}

/** The customer's answers to the subcategory's booking fields, labelled as they read when answered. */
export function BookingAnswers({ answers }: { answers: FieldAnswer[] }) {
  if (answers.length === 0) return null
  return (
    <Panel className="px-5 py-[18px]" aria-label="Customer’s answers">
      <h2 className="mb-3.5 text-sm font-bold">Customer’s answers</h2>
      <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
        {answers.map((a) => (
          <div key={a.key} className="min-w-0">
            <dt className="text-[11.5px] text-muted-foreground">{a.label}</dt>
            <dd className="mt-[3px] text-sm font-semibold break-words">{answerText(a)}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}
