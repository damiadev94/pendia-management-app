import { useMutation } from '@tanstack/react-query'
import { UserIcon } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { signOut } from '@renderer/lib/api'
import { downloadCopy } from '@renderer/lib/daily-backup'
import { useToday } from '@renderer/lib/today'

export function AccountMenu(): React.JSX.Element {
  const today = useToday()
  const download = useMutation({ mutationFn: () => downloadCopy(today) })
  const leave = useMutation({ mutationFn: signOut })

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="justify-start gap-3 px-3 font-normal nav:w-full">
          <UserIcon aria-hidden />
          <span className="max-sm:sr-only">Cuenta</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => download.mutate()}>Descargar una copia</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => leave.mutate()}>Cerrar sesión</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
