import { Link } from 'react-router'

export function Landing() {
  return (
    <main className="min-h-dvh bg-stone-950 text-stone-100 flex flex-col items-center justify-center p-6">
      <div className="flex gap-1.5" aria-hidden>
        {'TILE'.split('').map((c, i) => (
          <span key={i} className="flex h-14 w-14 items-center justify-center rounded-xl border-b-4 border-amber-400 bg-amber-100 text-3xl font-black text-stone-900 shadow-lg"
            style={{ transform: `rotate(${[-6, 3, -2, 5][i]}deg)` }}>{c}</span>
        ))}
      </div>
      <h1 className="mt-4 text-5xl font-black tracking-tight text-amber-300">Tile Party</h1>
      <p className="mt-2 max-w-xs text-center text-stone-400">Race to build a crossword from every tile in your rack.</p>

      <nav className="mt-10 grid w-full max-w-xs gap-3">
        <Link to="/solo" className="rounded-2xl bg-amber-400 py-4 text-center text-xl font-black text-stone-950 shadow-lg active:bg-amber-300">
          Play Solo
        </Link>
        <Link to="/solo?vs=cpu" className="rounded-2xl bg-sky-400 py-4 text-center text-xl font-black text-stone-950 shadow-lg active:bg-sky-300">
          🤖 Race the CPU
        </Link>
        <Link to="/join" className="rounded-2xl bg-stone-100 py-4 text-center text-xl font-black text-stone-950 shadow-lg active:bg-stone-300">
          👥 Play with friends
        </Link>
        <Soon>Host on TV</Soon>
      </nav>
    </main>
  )
}

function Soon({ children }: { children: React.ReactNode }) {
  return (
    <span aria-disabled className="rounded-2xl bg-stone-800 py-3.5 text-center font-bold text-stone-500">
      {children} <span className="text-xs font-medium">· coming soon</span>
    </span>
  )
}
