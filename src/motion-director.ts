type MotionSurface = HTMLElement

const tiltSelector = [
  '.feature-card',
  '.workflow-item',
  '.price-card',
  '.experience-panel',
  '.guest-dish-card',
  '.guest-checkout',
  '.public-cafe-3d article',
  '.owner-workspace-modal .metric-card',
  '.owner-workspace-modal .order-card',
  '.global-command-centre article',
  '.pos-receipt',
].join(',')

const revealSelector = [
  '.workflow-item',
  '.feature-card',
  '.price-card',
  '.experience-panel',
  '.faq-list details',
  '.guest-dish-card',
  '.public-cafe-3d article',
  '.owner-workspace-modal .metric-card',
  '.owner-workspace-modal .order-card',
].join(',')

function closestSurface(target: EventTarget | null): MotionSurface | null {
  return target instanceof Element ? target.closest<MotionSurface>(tiltSelector) : null
}

/**
 * Adds small, pointer-driven 3D tilt, ambient cursor light, scroll progress and
 * viewport reveal. All effects are progressive enhancements: the site works
 * normally if any browser API is unavailable.
 */
export function installRivantoqMotion(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) return () => {}

  const root = document.documentElement
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  if (reducedMotion?.matches) {
    root.classList.add('rq-motion-reduced')
    return () => {}
  }

  root.classList.add('rq-motion-ready')
  const glow = document.createElement('div')
  glow.className = 'rq-pointer-glow'
  glow.setAttribute('aria-hidden', 'true')
  document.body.appendChild(glow)

  const progress = document.createElement('div')
  progress.className = 'rq-scroll-progress'
  progress.setAttribute('aria-hidden', 'true')
  document.body.appendChild(progress)

  let activeSurface: MotionSurface | null = null
  let scrollFrame = 0

  function resetSurface() {
    if (!activeSurface) return
    activeSurface.classList.remove('rq-tilting')
    activeSurface.style.removeProperty('--rq-tilt-x')
    activeSurface.style.removeProperty('--rq-tilt-y')
    activeSurface.style.removeProperty('--rq-light-x')
    activeSurface.style.removeProperty('--rq-light-y')
    activeSurface = null
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerType === 'touch') return

    glow.style.setProperty('--rq-glow-x', event.clientX + 'px')
    glow.style.setProperty('--rq-glow-y', event.clientY + 'px')
    const surface = closestSurface(event.target)
    if (!surface) {
      resetSurface()
      return
    }
    if (activeSurface !== surface) {
      resetSurface()
      activeSurface = surface
      activeSurface.classList.add('rq-tilting')
    }

    const bounds = surface.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width))
    const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height))
    const tiltX = (0.5 - y) * 6
    const tiltY = (x - 0.5) * 8

    surface.style.setProperty('--rq-tilt-x', tiltX.toFixed(2) + 'deg')
    surface.style.setProperty('--rq-tilt-y', tiltY.toFixed(2) + 'deg')
    surface.style.setProperty('--rq-light-x', (x * 100).toFixed(1) + '%')
    surface.style.setProperty('--rq-light-y', (y * 100).toFixed(1) + '%')
  }

  function onPointerOut(event: PointerEvent) {
    if (!activeSurface) return
    const next = event.relatedTarget
    if (!(next instanceof Node) || !activeSurface.contains(next)) resetSurface()
  }

  function updateScrollProgress() {
    scrollFrame = 0
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight
    const fraction = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0
    progress.style.transform = 'scaleX(' + fraction.toFixed(4) + ')'
  }

  function onScroll() {
    if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateScrollProgress)
  }

  document.addEventListener('pointermove', onPointerMove, { passive: true })
  document.addEventListener('pointerout', onPointerOut, { passive: true })
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
  updateScrollProgress()

  let revealObserver: IntersectionObserver | null = null
  let mutationObserver: MutationObserver | null = null
  if ('IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('rq-in-view')
        revealObserver?.unobserve(entry.target)
      }
    }, { threshold: 0.08, rootMargin: '0px 0px -35px 0px' })

    const observeTree = (node: Node) => {
      if (!(node instanceof Element)) return
      if (node.matches(revealSelector) && !node.hasAttribute('data-rq-reveal')) {
        node.setAttribute('data-rq-reveal', 'true')
        revealObserver?.observe(node)
      }
      node.querySelectorAll(revealSelector + ':not([data-rq-reveal])').forEach(element => {
        element.setAttribute('data-rq-reveal', 'true')
        revealObserver?.observe(element)
      })
    }

    observeTree(document.body)
    root.classList.add('rq-reveal-ready')
    mutationObserver = new MutationObserver(records => {
      for (const record of records) record.addedNodes.forEach(observeTree)
    })
    mutationObserver.observe(document.body, { childList: true, subtree: true })
  }

  const onMotionPreferenceChange = (event: MediaQueryListEvent) => {
    if (!event.matches) return
    root.classList.add('rq-motion-reduced')
    resetSurface()
    glow.remove()
    progress.remove()
    revealObserver?.disconnect()
    mutationObserver?.disconnect()
  }
  reducedMotion?.addEventListener?.('change', onMotionPreferenceChange)

  return () => {
    resetSurface()
    document.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('pointerout', onPointerOut)
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onScroll)
    if (scrollFrame) window.cancelAnimationFrame(scrollFrame)
    reducedMotion?.removeEventListener?.('change', onMotionPreferenceChange)
    revealObserver?.disconnect()
    mutationObserver?.disconnect()
    glow.remove()
    progress.remove()
    root.classList.remove('rq-motion-ready', 'rq-reveal-ready')
  }
}
