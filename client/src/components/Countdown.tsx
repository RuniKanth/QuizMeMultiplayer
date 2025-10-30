import { useEffect, useState } from "react";

interface CountdownProps {
  startTime: number;
}

export function Countdown({ startTime }: CountdownProps) {
  const [timeLeft, setTimeLeft] = useState(5);

  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = Math.max(0, 5 - elapsed);
      setTimeLeft(remaining);
    }, 100);

    return () => clearInterval(interval);
  }, [startTime]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center">
        <h2 className="text-2xl md:text-3xl text-foreground mb-8">
          Starting the game in...
        </h2>
        
        <div
          data-testid="text-countdown"
          className="font-display text-9xl font-bold text-primary"
          style={{
            animation: "pulse 1s ease-in-out infinite",
          }}
        >
          {timeLeft}
        </div>

        <style>{`
          @keyframes pulse {
            0%, 100% {
              transform: scale(1);
              opacity: 1;
            }
            50% {
              transform: scale(1.05);
              opacity: 0.9;
            }
          }
        `}</style>
      </div>
    </div>
  );
}
