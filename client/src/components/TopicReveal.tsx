import { Badge } from "@/components/ui/badge";
import { Sparkles } from "lucide-react";

interface TopicRevealProps {
  topics: string[];
}

export function TopicReveal({ topics }: TopicRevealProps) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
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

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 max-w-5xl mx-auto">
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
        `}</style>
      </div>
    </div>
  );
}
