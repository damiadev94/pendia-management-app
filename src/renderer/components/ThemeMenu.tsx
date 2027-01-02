import { PaletteIcon } from 'lucide-react'
import { THEMES } from '@shared/domain'
import { themeSchema } from '@shared/schemas'
import { Button } from '@renderer/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { THEME_LABEL } from '@renderer/lib/labels'
import { useTheme } from '@renderer/lib/theme'
import { useWrite } from '@renderer/queries/projects'

/** Switches the visual style. It applies at once and is remembered. */
export function ThemeMenu(): React.JSX.Element {
  const theme = useTheme()
  const setTheme = useWrite('theme:set')

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="nav-item justify-start gap-3 px-3 font-normal nav:w-full"
        >
          <PaletteIcon aria-hidden />
          <span className="max-sm:sr-only">Estilo</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => setTheme.mutate({ theme: themeSchema.parse(value) })}
        >
          {THEMES.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {THEME_LABEL[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
