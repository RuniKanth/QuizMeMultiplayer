interface LogoProps {
  className?: string;
  size?: number;
}

export function LogoOption1Desktop({ className = "", size = 200 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size * 1.35}
      viewBox="0 0 200 270"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle cx="100" cy="100" r="95" fill="url(#grad1)" stroke="#8B5CF6" strokeWidth="4" />
      <circle cx="100" cy="100" r="80" fill="transparent" stroke="#C4B5FD" strokeWidth="2" strokeDasharray="8 4" />
      <text x="100" y="95" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="36" fontWeight="700" fill="white">QuizMe</text>
      <text x="100" y="125" textAnchor="middle" fontFamily="Georgia, serif" fontSize="14" fontStyle="italic" fill="#E9D5FF">trivia that tickles</text>
      <text x="100" y="245" textAnchor="middle" fontFamily="Georgia, serif" fontSize="14" fontStyle="italic" fill="#A78BFA">By TechARuni LLC</text>
      <defs>
        <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function LogoOption1Mobile({ className = "", size = 60 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 60 60"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle cx="30" cy="30" r="28" fill="url(#grad1m)" stroke="#8B5CF6" strokeWidth="2" />
      <text x="30" y="28" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="11" fontWeight="700" fill="white">QuizMe</text>
      <text x="30" y="40" textAnchor="middle" fontFamily="Georgia, serif" fontSize="6" fontStyle="italic" fill="#E9D5FF">trivia that tickles</text>
      <defs>
        <linearGradient id="grad1m" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function LogoOption2Desktop({ className = "", size = 200 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size * 1.35}
      viewBox="0 0 200 270"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle cx="100" cy="100" r="95" fill="#1E1B4B" stroke="#F59E0B" strokeWidth="5" />
      <circle cx="100" cy="100" r="80" fill="transparent" stroke="#FBBF24" strokeWidth="3" />
      <text x="100" y="90" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="32" fontWeight="700" fill="#FBBF24">QuizMe</text>
      <text x="100" y="120" textAnchor="middle" fontFamily="Georgia, serif" fontSize="13" fontStyle="italic" fill="#FDE68A">trivia that tickles</text>
      <circle cx="160" cy="50" r="18" fill="#10B981" />
      <text x="160" y="56" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="18" fontWeight="700" fill="white">?</text>
      <text x="100" y="245" textAnchor="middle" fontFamily="Georgia, serif" fontSize="14" fontStyle="italic" fill="#FBBF24">By TechARuni LLC</text>
    </svg>
  );
}

export function LogoOption2Mobile({ className = "", size = 60 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 60 60"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle cx="30" cy="30" r="28" fill="#1E1B4B" stroke="#F59E0B" strokeWidth="2" />
      <circle cx="30" cy="30" r="22" fill="transparent" stroke="#FBBF24" strokeWidth="1.5" />
      <text x="30" y="28" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="10" fontWeight="700" fill="#FBBF24">QuizMe</text>
      <text x="30" y="40" textAnchor="middle" fontFamily="Georgia, serif" fontSize="5" fontStyle="italic" fill="#FDE68A">trivia that tickles</text>
      <circle cx="48" cy="14" r="8" fill="#10B981" />
      <text x="48" y="18" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700" fill="white">?</text>
    </svg>
  );
}

export function LogoOption3Desktop({ className = "", size = 200 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size * 1.35}
      viewBox="0 0 200 270"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle cx="100" cy="100" r="95" fill="url(#grad3)" />
      <circle cx="100" cy="100" r="78" fill="transparent" stroke="white" strokeWidth="3" />
      <circle cx="100" cy="100" r="68" fill="transparent" stroke="white" strokeWidth="1" strokeOpacity="0.4" />
      <text x="100" y="90" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="34" fontWeight="700" fill="white">QuizMe</text>
      <path d="M55 105 L145 105" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
      <text x="100" y="125" textAnchor="middle" fontFamily="Georgia, serif" fontSize="12" fontStyle="italic" fill="#A7F3D0">trivia that tickles</text>
      <circle cx="100" cy="40" r="12" fill="#34D399" />
      <text x="100" y="45" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="700" fill="#064E3B">?</text>
      <text x="100" y="245" textAnchor="middle" fontFamily="Georgia, serif" fontSize="14" fontStyle="italic" fill="#34D399">By TechARuni LLC</text>
      <defs>
        <linearGradient id="grad3" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="50%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function LogoOption3Mobile({ className = "", size = 60 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 60 60"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle cx="30" cy="30" r="28" fill="url(#grad3m)" />
      <circle cx="30" cy="30" r="22" fill="transparent" stroke="white" strokeWidth="1.5" />
      <text x="30" y="28" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="10" fontWeight="700" fill="white">QuizMe</text>
      <text x="30" y="40" textAnchor="middle" fontFamily="Georgia, serif" fontSize="5" fontStyle="italic" fill="#A7F3D0">trivia that tickles</text>
      <circle cx="30" cy="10" r="6" fill="#34D399" />
      <text x="30" y="13" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="8" fontWeight="700" fill="#064E3B">?</text>
      <defs>
        <linearGradient id="grad3m" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="50%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function LogoShowcase() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-8">
      <h1 className="text-3xl font-bold text-white text-center mb-12">QuizMe Logo Options</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-12 max-w-6xl mx-auto">
        <div className="flex flex-col items-center space-y-6 p-6 rounded-xl bg-slate-800/50 border border-slate-700">
          <h2 className="text-xl font-semibold text-purple-400">Option 1: Purple Gradient</h2>
          <div className="bg-white/10 p-4 rounded-lg">
            <LogoOption1Desktop />
          </div>
          <div className="flex items-center gap-4">
            <span className="text-slate-400 text-sm">Mobile:</span>
            <div className="bg-white/10 p-2 rounded-lg">
              <LogoOption1Mobile />
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center space-y-6 p-6 rounded-xl bg-slate-800/50 border border-slate-700">
          <h2 className="text-xl font-semibold text-amber-400">Option 2: Gold & Navy</h2>
          <div className="bg-white/10 p-4 rounded-lg">
            <LogoOption2Desktop />
          </div>
          <div className="flex items-center gap-4">
            <span className="text-slate-400 text-sm">Mobile:</span>
            <div className="bg-white/10 p-2 rounded-lg">
              <LogoOption2Mobile />
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center space-y-6 p-6 rounded-xl bg-slate-800/50 border border-slate-700">
          <h2 className="text-xl font-semibold text-emerald-400">Option 3: Dark & Emerald</h2>
          <div className="bg-white/10 p-4 rounded-lg">
            <LogoOption3Desktop />
          </div>
          <div className="flex items-center gap-4">
            <span className="text-slate-400 text-sm">Mobile:</span>
            <div className="bg-white/10 p-2 rounded-lg">
              <LogoOption3Mobile />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-16 text-center">
        <h3 className="text-lg text-slate-300 mb-4">Transparency Demo (on different backgrounds)</h3>
        <div className="flex justify-center gap-8 flex-wrap">
          <div className="bg-white p-4 rounded-lg">
            <LogoOption1Mobile size={50} />
          </div>
          <div className="bg-blue-500 p-4 rounded-lg">
            <LogoOption2Mobile size={50} />
          </div>
          <div className="bg-gradient-to-r from-pink-500 to-orange-500 p-4 rounded-lg">
            <LogoOption3Mobile size={50} />
          </div>
        </div>
      </div>
    </div>
  );
}
