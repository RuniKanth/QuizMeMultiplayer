interface LogoProps {
  className?: string;
  size?: number;
}

export function LogoOption1Desktop({ className = "", size = 200 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size * 1.3}
      viewBox="0 0 200 260"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle cx="100" cy="100" r="95" fill="url(#grad1)" stroke="#8B5CF6" strokeWidth="4" />
      <circle cx="100" cy="100" r="75" fill="transparent" stroke="#C4B5FD" strokeWidth="2" strokeDasharray="8 4" />
      <text x="100" y="85" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="48" fontWeight="700" fill="white">Q</text>
      <text x="100" y="130" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="48" fontWeight="700" fill="white">M</text>
      <text x="100" y="165" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="12" fontWeight="500" fill="#C4B5FD">QUIZ ME</text>
      <text x="100" y="235" textAnchor="middle" fontFamily="Georgia, serif" fontSize="14" fontStyle="italic" fill="#A78BFA">By TechARuni LLC</text>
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
      <text x="30" y="28" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="16" fontWeight="700" fill="white">Q</text>
      <text x="30" y="44" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="16" fontWeight="700" fill="white">M</text>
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
      height={size * 1.3}
      viewBox="0 0 200 260"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle cx="100" cy="100" r="95" fill="#1E1B4B" stroke="#F59E0B" strokeWidth="5" />
      <circle cx="100" cy="100" r="80" fill="transparent" stroke="#FBBF24" strokeWidth="3" />
      <path d="M60 100 Q100 40 140 100 Q100 160 60 100" fill="#F59E0B" opacity="0.3" />
      <text x="100" y="95" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="32" fontWeight="700" fill="#FBBF24">Q</text>
      <text x="100" y="125" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="32" fontWeight="700" fill="#FBBF24">M</text>
      <text x="100" y="160" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="11" fontWeight="600" fill="#FCD34D" letterSpacing="3">TRIVIA</text>
      <circle cx="155" cy="55" r="15" fill="#10B981" />
      <text x="155" y="60" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="700" fill="white">?</text>
      <text x="100" y="235" textAnchor="middle" fontFamily="Georgia, serif" fontSize="14" fontStyle="italic" fill="#FBBF24">By TechARuni LLC</text>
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
      <text x="30" y="28" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="14" fontWeight="700" fill="#FBBF24">Q</text>
      <text x="30" y="42" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="14" fontWeight="700" fill="#FBBF24">M</text>
      <circle cx="45" cy="15" r="8" fill="#10B981" />
      <text x="45" y="19" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700" fill="white">?</text>
    </svg>
  );
}

export function LogoOption3Desktop({ className = "", size = 200 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size * 1.3}
      viewBox="0 0 200 260"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <circle cx="100" cy="100" r="95" fill="url(#grad3)" />
      <circle cx="100" cy="100" r="70" fill="transparent" stroke="white" strokeWidth="3" />
      <circle cx="100" cy="100" r="60" fill="transparent" stroke="white" strokeWidth="1" strokeOpacity="0.5" />
      <text x="75" y="110" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="50" fontWeight="700" fill="white">Q</text>
      <text x="125" y="110" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="50" fontWeight="700" fill="white">M</text>
      <path d="M50 145 L150 145" stroke="#34D399" strokeWidth="3" strokeLinecap="round" />
      <text x="100" y="165" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="500" fill="#A7F3D0" letterSpacing="2">WHERE TEAMS GET SMARTER</text>
      <path d="M85 60 L100 45 L115 60" stroke="#34D399" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="100" cy="35" r="8" fill="#34D399" />
      <text x="100" y="39" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700" fill="#064E3B">!</text>
      <text x="100" y="235" textAnchor="middle" fontFamily="Georgia, serif" fontSize="14" fontStyle="italic" fill="#34D399">By TechARuni LLC</text>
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
      <circle cx="30" cy="30" r="20" fill="transparent" stroke="white" strokeWidth="1.5" />
      <text x="22" y="35" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="16" fontWeight="700" fill="white">Q</text>
      <text x="38" y="35" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="16" fontWeight="700" fill="white">M</text>
      <circle cx="30" cy="12" r="5" fill="#34D399" />
      <text x="30" y="15" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="7" fontWeight="700" fill="#064E3B">!</text>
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
