import { SiFacebook, SiX, SiInstagram, SiLinkedin, SiYoutube } from "react-icons/si";

const socialLinks = [
  { icon: SiFacebook, href: "https://facebook.com", label: "Facebook" },
  { icon: SiX, href: "https://x.com", label: "X (Twitter)" },
  { icon: SiInstagram, href: "https://instagram.com", label: "Instagram" },
  { icon: SiLinkedin, href: "https://linkedin.com", label: "LinkedIn" },
  { icon: SiYoutube, href: "https://youtube.com", label: "YouTube" },
];

export function Footer() {
  return (
    <footer className="w-full py-3 px-4 mt-auto border-t border-border/40 bg-background/80 backdrop-blur-sm" data-testid="footer">
      <div className="max-w-7xl mx-auto flex flex-col items-center gap-2">
        <div className="flex items-center gap-4">
          {socialLinks.map(({ icon: Icon, href, label }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className="text-muted-foreground hover:text-foreground transition-colors duration-200"
              data-testid={`social-link-${label.toLowerCase().replace(/[^a-z]/g, "")}`}
            >
              <Icon className="w-5 h-5" />
            </a>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          © 2025 TechaRuni LLC
        </p>
      </div>
    </footer>
  );
}
