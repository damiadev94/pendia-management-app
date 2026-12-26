import { useEffect, useRef, useState } from 'react'
import { callApi } from '@renderer/lib/api'
import { useTheme } from '@renderer/lib/theme'
import { useToday } from '@renderer/lib/today'
import { useProjects } from '@renderer/queries/projects'
import { CaptureField } from './CaptureField'

/** The small window the global shortcut opens. Enter saves and closes; Esc closes and keeps the text. */
export function CaptureWindow(): React.JSX.Element {
  useTheme()
  const today = useToday()
  const { data: projects = [] } = useProjects('activo')
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(
    () =>
      window.events.onCaptureShown(() => {
        const input = inputRef.current
        if (!input) return
        input.focus()
        input.setSelectionRange(input.value.length, input.value.length)
      }),
    []
  )

  // The window takes the height of its content (the "@" list makes it grow).
  useEffect(() => {
    const content = contentRef.current
    if (!content) return
    const observer = new ResizeObserver(() => {
      callApi('capture:resize', { height: content.scrollHeight }).catch((resizeError: unknown) => {
        console.error('Could not resize the capture window', resizeError)
      })
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [])

  function hide(): void {
    callApi('capture:hide', {}).catch((hideError: unknown) => {
      console.error('Could not hide the capture window', hideError)
    })
  }

  async function save(): Promise<void> {
    if (saving) return
    if (text.trim() === '') {
      hide()
      return
    }
    setSaving(true)
    try {
      await callApi('inbox:capture', { text })
      setText('')
      setError(null)
      hide()
    } catch (saveError) {
      // The text stays in the field: nothing is lost (R6).
      const message = saveError instanceof Error ? saveError.message : String(saveError)
      setError(`No se guardó. ${message}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div ref={contentRef} className="border border-input p-4 pb-3">
      <CaptureField
        value={text}
        onChange={(value) => {
          setText(value)
          setError(null)
        }}
        onSubmit={() => void save()}
        onEscape={hide}
        today={today}
        projects={projects}
        inputRef={inputRef}
        label="Anotar en la bandeja"
        labelHidden
        large
        listInFlow
        footer={
          <>
            {error && (
              <p role="alert" className="font-medium text-destructive">
                {error}
              </p>
            )}
            <p className="text-secondary text-muted-foreground">Enter guarda · Esc cierra</p>
          </>
        }
      />
    </div>
  )
}
