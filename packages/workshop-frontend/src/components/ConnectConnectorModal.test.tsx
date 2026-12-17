// @vitest-environment jsdom
/* eslint-disable react/react-in-jsx-scope */

import { act, type ComponentProps, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupportedResource, VendorDescription } from '@gadgets/workshop-shared/gatekeeper'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('@cloudflare/kumo', () => {
  const Dialog = Object.assign(
    ({ children }: { children: ReactNode }) => <div>{children}</div>,
    {
      Root: ({ children }: { children: ReactNode }) => <>{children}</>,
      Title: ({ children }: { children: ReactNode }) => <h1>{children}</h1>,
      Description: ({ children }: { children: ReactNode }) => <p>{children}</p>,
      Close: () => null,
    },
  )
  return {
    Dialog,
    Input: (props: ComponentProps<'input'>) => <input {...props} />,
    Switch: ({ checked, onCheckedChange, ...rest }: {
      checked: boolean
      onCheckedChange: (next: boolean) => void
    } & Omit<ComponentProps<'input'>, 'onChange' | 'checked'>) => (
      <input type="checkbox" checked={checked} onChange={e => onCheckedChange(e.target.checked)} {...rest} />
    ),
  }
})

vi.mock('./WorkshopControls', () => ({
  WorkshopButton: ({ children, tone: _tone, ...props }: ComponentProps<'button'> & { tone?: string }) => (
    <button type="button" {...props}>{children}</button>
  ),
  WorkshopIconButton: ({ children, ...props }: ComponentProps<'button'>) => (
    <button type="button" {...props}>{children}</button>
  ),
}))

import ConnectConnectorModal from './ConnectConnectorModal'

const resource = (id: string, title: string): SupportedResource => ({
  id, urlPattern: `https://mcp.test/mcp/${id}`, title, description: `${title} server`, grantable: true,
})
const RESOURCES = [resource('staffing', 'Staffing'), resource('wearecommunity', 'Events'), resource('time', 'Time')]

describe('ConnectConnectorModal for a vendor with one account per resource', () => {
  let root: Root | undefined
  let container: HTMLDivElement | undefined

  afterEach(() => {
    act(() => root?.unmount())
    container?.remove()
    root = undefined
    container = undefined
  })

  function render(props: { connected?: string[]; onConfirm?: (ids?: string[]) => void; onOpenChange?: (open: boolean) => void }) {
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    const view = (connected: string[]) => (
      <ConnectConnectorModal
        open
        mode="connect"
        vendorDescription={{ displayName: 'Catalog', accountPerResource: true } as VendorDescription}
        supportedResources={RESOURCES}
        connectedResourceTypeIds={connected}
        onOpenChange={props.onOpenChange ?? (() => {})}
        onConfirm={props.onConfirm ?? (() => {})}
      />
    )
    act(() => root!.render(view(props.connected ?? [])))
    return { container, rerender: (connected: string[]) => act(() => root!.render(view(connected))) }
  }

  const button = (c: HTMLElement, label: string) =>
    [...c.querySelectorAll('button')].find(b => b.textContent === label)
  const toggle = (c: HTMLElement, title: string) =>
    c.querySelector<HTMLInputElement>(`input[aria-label="Enable ${title}"]`)!

  it('preselects nothing and connects the chosen servers one per click', () => {
    const onConfirm = vi.fn<(ids?: string[]) => void>()
    const { container: c, rerender } = render({ onConfirm })

    expect(button(c, 'Continue to Catalog')?.disabled).toBe(true)

    act(() => toggle(c, 'Staffing').click())
    act(() => toggle(c, 'Time').click())
    act(() => button(c, 'Connect 2 (one at a time)')!.click())
    expect(onConfirm).toHaveBeenLastCalledWith(['staffing'])

    rerender(['staffing'])
    act(() => button(c, 'Connect next (1 left)')!.click())
    expect(onConfirm).toHaveBeenLastCalledWith(['time'])
  })

  it('finishes with Done once every chosen server is connected', () => {
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const { container: c, rerender } = render({ onOpenChange })

    act(() => toggle(c, 'Events').click())
    act(() => button(c, 'Continue to Catalog')!.click())
    rerender(['wearecommunity'])

    act(() => button(c, 'Done')!.click())
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('filters the list by the search text and marks connected servers', () => {
    const { container: c } = render({ connected: ['time'] })

    expect(c.textContent).toContain('Connected')
    expect(c.querySelector('input[aria-label="Enable Time"]')).toBeNull()

    const search = c.querySelector<HTMLInputElement>('input[aria-label="Search resources"]')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'event')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(c.textContent).toContain('Events')
    expect(c.textContent).not.toContain('Staffing')
  })
})
