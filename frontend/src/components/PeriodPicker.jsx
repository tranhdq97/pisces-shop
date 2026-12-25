import { ChevronLeft, ChevronRight } from 'lucide-react'
import IconButton from './IconButton'

/** ‹ label › */
export default function PeriodPicker({ label, onStep, prevLabel, nextLabel }) {
  return (
    <div className="flex items-center">
      <IconButton icon={ChevronLeft} size={18} label={prevLabel} onClick={() => onStep(-1)} />
      <span className="min-w-28 text-center text-sm font-semibold text-slate-700">{label}</span>
      <IconButton icon={ChevronRight} size={18} label={nextLabel} onClick={() => onStep(1)} />
    </div>
  )
}
