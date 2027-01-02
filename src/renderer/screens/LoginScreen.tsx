import { useId, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { signIn } from '@renderer/lib/api'

export function LoginScreen(): React.JSX.Element {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const enter = useMutation({
    mutationFn: () => signIn(email.trim(), password),
    meta: { inlineError: true }
  })
  const id = useId()
  const errorId = `${id}-error`

  return (
    <main className="canvas grid min-h-full place-items-center p-6">
      <div className="card w-full max-w-sm">
        <h1 className="text-screen-title font-semibold">Pendia</h1>
        <form
          className="mt-6 grid gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            if (!enter.isPending) enter.mutate()
          }}
        >
          <div className="grid gap-2">
            <label htmlFor={`${id}-email`} className="font-medium">
              Email
            </label>
            <Input
              id={`${id}-email`}
              type="email"
              autoComplete="username"
              autoFocus
              required
              value={email}
              aria-describedby={enter.isError ? errorId : undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <label htmlFor={`${id}-password`} className="font-medium">
              Contraseña
            </label>
            <Input
              id={`${id}-password`}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              aria-describedby={enter.isError ? errorId : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          {enter.isError && (
            <p id={errorId} role="alert" className="text-destructive">
              {enter.error.message}
            </p>
          )}
          <Button type="submit" variant="primary" disabled={enter.isPending}>
            {enter.isPending ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
      </div>
    </main>
  )
}
