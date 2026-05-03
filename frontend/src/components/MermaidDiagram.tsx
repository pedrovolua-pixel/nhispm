import { useEffect, useRef } from 'react'
import mermaid from 'mermaid'

mermaid.initialize({
  startOnLoad: false,
  theme: 'base',
  themeVariables: {
    primaryColor: '#ede9fe',
    primaryTextColor: '#1e1b4b',
    primaryBorderColor: '#7c3aed',
    lineColor: '#64748b',
    secondaryColor: '#e0e7ff',
    tertiaryColor: '#f1f5f9',
    background: '#ffffff',
    mainBkg: '#ede9fe',
    nodeBorder: '#7c3aed',
    clusterBkg: '#f1f5f9',
    titleColor: '#1e293b',
    edgeLabelBackground: '#f8fafc',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  flowchart: {
    useMaxWidth: true,
    htmlLabels: true,
    curve: 'basis',
  },
})

let _counter = 0

interface Props {
  chart: string
  className?: string
}

export function MermaidDiagram({ chart, className }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current || !chart.trim()) return

    const id = `mermaid-${++_counter}`
    let cancelled = false

    mermaid
      .render(id, chart)
      .then(({ svg }) => {
        if (!cancelled && ref.current) {
          ref.current.innerHTML = svg
          // Make SVG responsive
          const svgEl = ref.current.querySelector('svg')
          if (svgEl) {
            svgEl.removeAttribute('height')
            svgEl.style.maxWidth = '100%'
          }
        }
      })
      .catch(() => {
        if (!cancelled && ref.current) {
          ref.current.innerHTML =
            '<p class="text-red-400 text-xs p-2">Failed to render diagram.</p>'
        }
      })

    return () => { cancelled = true }
  }, [chart])

  return <div ref={ref} className={className} />
}
