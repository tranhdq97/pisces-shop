export default function SectionCard({ children, className = '', style }) {
  return (
    <div
      className={`public-landing-rise rounded-2xl border border-white/70 bg-white/75 p-6 shadow-xl shadow-slate-900/[0.06] backdrop-blur-md sm:p-8 ${className}`}
      style={style}
    >
      {children}
    </div>
  )
}
