import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Sparkles } from "lucide-react";
import quizMeLogo from "@assets/QM-pro_1766377683526.png";

interface TopicRevealProps {
  topics: string[];
  countdownStartTime: number | null;
}

export function TopicReveal({ topics, countdownStartTime }: TopicRevealProps) {
  const [timeLeft, setTimeLeft] = useState(5);

  useEffect(() => {
    if (!countdownStartTime) return;
    
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - countdownStartTime) / 1000);
      const remaining = Math.max(0, 5 - elapsed);
      setTimeLeft(remaining);
    }, 100);

    return () => clearInterval(interval);
  }, [countdownStartTime]);

  return (
    <div className="min-h-screen bg-background flex flex-col p-4">
      <div className="flex justify-center py-4">
        <img 
          src={quizMeLogo} 
          alt="QuizMe Pro" 
          className="h-12 w-auto"
          data-testid="img-logo-gameplay"
        />
      </div>
      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-6xl mx-auto text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-primary/10 mb-6">
            <Sparkles className="w-10 h-10 text-primary" />
          </div>
        
        <h1
          data-testid="text-topic-announcement"
          className="font-display text-3xl md:text-4xl font-semibold text-foreground mb-8"
        >
          I have selected the following topics today
        </h1>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 max-w-5xl mx-auto mb-12">
          {topics.map((topic, index) => (
            <Badge
              key={index}
              data-testid={`badge-topic-${index}`}
              variant="outline"
              className="px-6 py-4 text-lg font-medium border-2 rounded-full justify-center hover-elevate"
              style={{
                animationDelay: `${index * 100}ms`,
                animation: "fadeIn 0.5s ease-out forwards",
                opacity: 0,
              }}
            >
              {topic}
            </Badge>
          ))}
        </div>

        {countdownStartTime && (
          <>
            {/* Desktop - inline countdown */}
            <div className="hidden md:block mt-8">
              <p className="text-xl text-muted-foreground mb-4">Starting game in</p>
              <div
                data-testid="text-countdown"
                className="font-display text-7xl font-bold text-primary"
                style={{
                  animation: "pulse 1s ease-in-out infinite",
                }}
              >
                {timeLeft}
              </div>
            </div>
            {/* Mobile - fixed centered countdown overlay */}
            <div className="md:hidden fixed inset-0 flex items-center justify-center z-50 pointer-events-none">
              <div className="text-center bg-background/90 backdrop-blur-sm rounded-2xl p-8 shadow-lg">
                <p className="text-lg text-muted-foreground mb-2">Starting game in</p>
                <div
                  data-testid="text-countdown-mobile"
                  className="font-display text-8xl font-bold text-primary"
                  style={{
                    animation: "pulse 1s ease-in-out infinite",
                  }}
                >
                  {timeLeft}
                </div>
              </div>
            </div>
          </>
        )}

        <style>{`
          @keyframes fadeIn {
            from {
              opacity: 0;
              transform: translateY(10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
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
    </div>
  );
}
