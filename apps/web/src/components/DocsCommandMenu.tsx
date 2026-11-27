'use client'

import { useEffect, useState } from 'react'
import {
  Command, CommandDialog, CommandInput, CommandList, CommandEmpty,
  CommandGroup, CommandItem,
} from '@/components/ui/command'
import { Button } from '@/components/ui/button'
import { Search } from 'lucide-react'

// Mirrors the left sidebar in docs/page.tsx exactly — same groups, same anchors.
const GROUPS: { heading: string; items: { label: string; href: string }[] }[] = [
  { heading: 'Get started', items: [
    { label: 'Installation', href: '#install' },
    { label: 'Quickstart', href: '#quickstart' },
    { label: 'Modes of use', href: '#modes' },
  ]},
  { heading: 'Stack options', items: [
    { label: 'Frontend', href: '#frontend' },
    { label: 'Backend', href: '#backend' },
    { label: 'Database & ORM', href: '#database' },
    { label: 'API style', href: '#api' },
    { label: 'Auth', href: '#auth' },
    { label: 'Feature flags', href: '#flags' },
    { label: 'Template availability', href: '#availability' },
  ]},
  { heading: 'Presets', items: [
    { label: 'Built-in', href: '#builtin' },
    { label: 'Save your own', href: '#user-presets' },
  ]},
  { heading: 'Templates', items: [
    { label: 'Official', href: '#templates' },
    { label: 'Contributed', href: '#contributed' },
    { label: 'From a URL', href: '#template-url' },
  ]},
  { heading: 'Commands', items: [
    { label: 'list / info', href: '#cmd-list' },
    { label: 'health', href: '#cmd-health' },
    { label: 'cache', href: '#cmd-cache' },
  ]},
  { heading: 'Contributing', items: [
    { label: 'Add a template', href: '#add-template' },
    { label: 'Local development', href: '#dev' },
  ]},
]

export default function DocsCommandMenu() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(o => !o)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  function go(href: string) {
    setOpen(false)
    document.querySelector(href)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      <Button variant="outline" size="sm" className="docs-search-trigger" onClick={() => setOpen(true)}>
        <Search size={13} />
        Search docs
        <kbd className="docs-search-kbd">⌘K</kbd>
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search docs"
        description="Jump to any section of the create-fs-app docs"
      >
        <Command>
          <CommandInput placeholder="Search docs..." />
          <CommandList>
            <CommandEmpty>No matching section.</CommandEmpty>
            {GROUPS.map(group => (
              <CommandGroup key={group.heading} heading={group.heading}>
                {group.items.map(item => (
                  <CommandItem
                    key={item.href}
                    value={`${group.heading} ${item.label}`}
                    onSelect={() => go(item.href)}
                  >
                    {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
