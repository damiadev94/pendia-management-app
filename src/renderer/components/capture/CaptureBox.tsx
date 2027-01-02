import { useRef, useState } from 'react'
import { Button } from '@renderer/components/ui/button'
import { useProjects, useWrite } from '@renderer/queries/projects'
import { CaptureField } from './CaptureField'

interface CaptureBoxProps {
  today: string
  onOpenInbox: () => void
}

/** The capture zone at the top of Hoy. Enter saves to the inbox and the field is ready again. */
export function CaptureBox({ today, onOpenInbox }: CaptureBoxProps): React.JSX.Element {
  const { data: projects = [] } = useProjects('activo')
  const [text, setText] = useState('')
  const [savedCount, setSavedCount] = useState(0)
  const capture = useWrite('inbox:capture', { inlineError: true })
  const inputRef = useRef<HTMLInputElement>(null)

  function save(): void {
    if (text.trim() === '' || capture.isPending) return
    capture.mutate(
      { text },
      {
        onSuccess: () => {
          setText('')
          setSavedCount((count) => count + 1)
        }
      }
    )
  }

  return (
    <section aria-label="Captura" className="capture-panel">
      <CaptureField
        value={text}
        onChange={(value) => {
          setText(value)
          if (capture.isError) capture.reset()
        }}
        onSubmit={save}
        today={today}
        projects={projects}
        inputRef={inputRef}
        label="Anotá lo que sea. Después lo ordenás en la bandeja."
        footer={
          // Always in the page, so it is announced; the counter makes each save a new message.
          <p role="status" className="flex items-center gap-2">
            {capture.isError ? (
              <span className="font-medium text-destructive">
                No se guardó: {capture.error.message} El texto sigue en el campo.
              </span>
            ) : (
              savedCount > 0 && (
                <>
                  <span key={savedCount}>Guardado en la bandeja.</span>
                  <Button variant="ghost" onClick={onOpenInbox}>
                    Ordenar
                  </Button>
                </>
              )
            )}
          </p>
        }
      />
    </section>
  )
}
