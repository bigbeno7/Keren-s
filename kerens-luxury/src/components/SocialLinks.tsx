import { brand } from "@/config/brand";
import { cn } from "@/lib/format";

/** KEREN'S own pages on the social networks (config/brand.ts). */
export function SocialLinks({ className }: { className?: string }) {
  return (
    <ul aria-label={`${brand.nameAscii} ברשתות החברתיות`} className={cn("flex flex-wrap gap-x-6 gap-y-2", className)}>
      {brand.socials.map((s) => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="link-luxe hover:text-espresso">{s.he}</a>
        </li>
      ))}
    </ul>
  );
}
