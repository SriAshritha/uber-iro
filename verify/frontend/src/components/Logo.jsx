const Logo = ({ className = '', dark = false }) => (
    <span className={`inline-flex items-center gap-1 font-extrabold tracking-tight ${dark ? 'text-white' : 'text-slate-900'} ${className}`}>
        <i className='ri-drop-fill text-sky-500'></i>LeakLens
    </span>
)

export default Logo
