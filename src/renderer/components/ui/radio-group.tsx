import * as React from 'react'
import { cn } from '@renderer/lib/utils'

export interface RadioOption<Value extends string> {
  value: Value
  label: string
}

interface SegmentedRadioProps<Value extends string> {
  name: string
  legend: string
  /** Visually hidden legend: the context already says what it is. */
  hideLegend?: boolean
  options: ReadonlyArray<RadioOption<Value>>
  value: Value
  onChange: (value: Value) => void
}

/** Native radios styled as segments: arrow keys move between options, as browsers do. */
export function SegmentedRadio<Value extends string>({
  name,
  legend,
  hideLegend = false,
  options,
  value,
  onChange
}: SegmentedRadioProps<Value>): React.JSX.Element {
  return (
    <fieldset>
      <legend className={cn('mb-2 font-medium', hideLegend && 'sr-only')}>{legend}</legend>
      <div className="inline-flex flex-wrap rounded-[var(--radius)] border border-input bg-background">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex h-control cursor-default items-center px-4 select-none not-last:border-r not-last:border-input first:rounded-l-[calc(var(--radius)-1px)] last:rounded-r-[calc(var(--radius)-1px)] has-[:checked]:bg-primary has-[:checked]:font-medium has-[:checked]:text-primary-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
