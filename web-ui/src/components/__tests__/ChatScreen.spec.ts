/**
 * Prueft den Raumwechsel (Szenario S4): Der alte Stream wird
 * geschlossen, bevor der neue aufgeht.
 *
 * EventSource und fetch werden durch Doppel ersetzt. Von Hand
 * geschrieben, nicht mit einem Mock-Framework — so sieht man beim Lesen,
 * was sie tun.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ChatScreen from '../ChatScreen.vue'
import { ROOMS } from '../../rooms'

/** Merkt sich jede geoeffnete Verbindung und ob sie geschlossen wurde. */
class FakeEventSource {
  static instances: FakeEventSource[] = []
  static readonly CLOSED = 2

  readyState = 1
  closed = false
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  onopen: (() => void) | null = null

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this)
  }

  close() {
    this.closed = true
    this.readyState = FakeEventSource.CLOSED
  }
}

const session = { senderId: 'ich-1', senderName: 'Alessio' }

beforeEach(() => {
  FakeEventSource.instances = []
  globalThis.EventSource = FakeEventSource as unknown as typeof EventSource
  globalThis.fetch = (async () =>
    new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
})

afterEach(() => {
  FakeEventSource.instances = []
})

describe('ChatScreen', () => {
  it('oeffnet beim Betreten genau einen Stream fuer den Raum', async () => {
    mount(ChatScreen, { props: { room: ROOMS[0], session } })
    await flushPromises()

    expect(FakeEventSource.instances).toHaveLength(1)
    expect(FakeEventSource.instances[0].url).toContain(ROOMS[0].id)
  })

  /**
   * Ohne das close() waeren nach dem Wechsel zwei Streams offen, und die
   * Liste zeigte Raum A und Raum B gemischt.
   */
  it('schliesst den alten Stream beim Raumwechsel und oeffnet den neuen', async () => {
    const screen = mount(ChatScreen, { props: { room: ROOMS[0], session } })
    await flushPromises()

    await screen.setProps({ room: ROOMS[1] })
    await flushPromises()

    expect(FakeEventSource.instances[0].closed).toBe(true)
    expect(FakeEventSource.instances).toHaveLength(2)
    expect(FakeEventSource.instances[1].url).toContain(ROOMS[1].id)
    expect(FakeEventSource.instances[1].closed).toBe(false)
  })

  it('schliesst den Stream, wenn der Bildschirm verschwindet', async () => {
    const screen = mount(ChatScreen, { props: { room: ROOMS[0], session } })
    await flushPromises()

    screen.unmount()

    expect(FakeEventSource.instances[0].closed).toBe(true)
  })
})
