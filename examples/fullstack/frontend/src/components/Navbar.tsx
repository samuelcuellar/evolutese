import { useState } from 'react'

export function Navbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const [open, setOpen] = useState(false)

  return (
    <header className="relative z-30 h-14 border-b border-slate-200 bg-white/80 backdrop-blur-md flex items-center justify-between px-6 shadow-sm">
      <div className="flex items-center gap-3">
        {onMenuClick && (
          <button
            onClick={onMenuClick}
            className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
          >
            ☰
          </button>
        )}
      </div>

      <div className="relative">
        <button
          className="flex items-center gap-2 hover:bg-slate-100 p-1 pr-3 rounded-full transition-colors"
          onClick={() => setOpen(!open)}
        >
          <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center font-medium text-sm">
            U
          </div>
          <span className="text-sm font-medium text-slate-700">User</span>
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50">
            <div className="px-4 py-3 border-b border-slate-100">
              <p className="text-sm font-medium text-slate-800">User</p>
            </div>
            <div className="p-1">
              <button
                className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg"
                onClick={() => setOpen(false)}
              >
                Sign out
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}
