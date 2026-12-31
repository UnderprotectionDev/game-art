import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { ChevronDown } from "lucide-react";

export function recentPrompts(jobs: readonly GenerationJob[]) {
  return [...new Set(jobs.map(({ request }) => request.prompt))].slice(0, 8);
}

export function RecentPrompts({
  prompts,
  disabled,
  className = "composer-link",
  onPick,
}: {
  prompts: readonly string[];
  disabled: boolean;
  className?: string;
  onPick: (prompt: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className={className}
            disabled={disabled}
          />
        }
      >
        Recent prompts <ChevronDown size={12} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="composer-recent-prompts">
        {prompts.map((recent) => (
          <DropdownMenuItem
            key={recent}
            onClick={() => {
              onPick(recent);
            }}
          >
            {recent}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
