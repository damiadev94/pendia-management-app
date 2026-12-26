/**
 * The strip where Windows draws minimize, maximize and close. The page paints it, so it
 * takes the style's background; dragging it moves the window.
 */
export function TitleBar(): React.JSX.Element {
  return (
    <header className="title-bar flex shrink-0 items-center px-6 text-secondary font-semibold">
      Organizador
    </header>
  )
}
