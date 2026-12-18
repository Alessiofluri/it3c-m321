/**
 * Prueft das Zusammenfuehren der beiden Wege, auf denen Nachrichten
 * ankommen: Verlauf und Stream.
 *
 * Diese Regeln sind der Kern von S3 (genau einmal) und S5 (nach einer
 * Neuverbindung nichts doppelt), deshalb werden sie ohne Komponente und
 * ohne Browser geprueft.
 */
import { describe, expect, it } from 'vitest'
import { createMessageStore } from '../messageStore'
import type { ChatMessageView } from '../messages'

const ROOM = 'b49adbc3-ac2e-4cad-8906-bf2979ba9120'

function message(id: string, sentAt: string, content: string): ChatMessageView {
  return {
    id,
    roomId: ROOM,
    senderId: 's1',
    senderName: 'Lea',
    content,
    sentAt,
    pending: false
  }
}

describe('messageStore', () => {
  it('zeigt den Verlauf mit der aeltesten Nachricht oben', () => {
    const store = createMessageStore()

    store.addHistory([
      message('a', '2026-12-18T10:00:00.000Z', 'eins'),
      message('b', '2026-12-18T10:00:01.000Z', 'zwei')
    ])

    expect(store.messages.value.map((m) => m.content)).toEqual(['eins', 'zwei'])
  })

  /**
   * Der Pflichttest aus dem Auftrag: Nach einer Neuverbindung liefert
   * der Server ab der Last-Event-ID nach. Kommt dabei eine Nachricht
   * mit, die schon dasteht, darf sie nicht ein zweites Mal erscheinen.
   */
  it('nimmt eine Nachricht nach der Neuverbindung nicht doppelt auf', () => {
    const store = createMessageStore()
    const wieder = message('a', '2026-12-18T10:00:00.000Z', 'eins')

    store.addFromServer(wieder)
    store.addFromServer(wieder)

    expect(store.messages.value).toHaveLength(1)
  })

  /**
   * Beim Betreten wird zuerst der Stream geoeffnet und danach der
   * Verlauf geholt. Dieselbe Nachricht kann deshalb ueber beide Wege
   * kommen — sie darf trotzdem nur einmal dastehen.
   */
  it('mischt Verlauf und Stream ohne Doppelte', () => {
    const store = createMessageStore()
    const ueberschneidung = message('b', '2026-12-18T10:00:01.000Z', 'zwei')

    store.addFromServer(ueberschneidung)
    store.addHistory([message('a', '2026-12-18T10:00:00.000Z', 'eins'), ueberschneidung])

    expect(store.messages.value.map((m) => m.content)).toEqual(['eins', 'zwei'])
  })

  /** Ein spaeter eintreffender Verlauf rutscht nach oben, nicht ans Ende. */
  it('sortiert nach Sendezeit, egal in welcher Reihenfolge es ankommt', () => {
    const store = createMessageStore()

    store.addFromServer(message('c', '2026-12-18T10:00:02.000Z', 'drei'))
    store.addFromServer(message('a', '2026-12-18T10:00:00.000Z', 'eins'))
    store.addFromServer(message('b', '2026-12-18T10:00:01.000Z', 'zwei'))

    expect(store.messages.value.map((m) => m.content)).toEqual(['eins', 'zwei', 'drei'])
  })

  it('leert die Liste beim Raumwechsel', () => {
    const store = createMessageStore()
    store.addFromServer(message('a', '2026-12-18T10:00:00.000Z', 'eins'))

    store.clear()

    expect(store.messages.value).toHaveLength(0)
  })

  /**
   * Die eigene Nachricht: erst die Blase mit Ladezeichen, dann kommt sie
   * ueber den Stream zurueck. Es darf keine zweite Blase entstehen, nur
   * das Ladezeichen verschwindet.
   */
  it('nimmt der eigenen Nachricht das Ladezeichen, statt sie zu verdoppeln', () => {
    const store = createMessageStore()
    const own = message('a', '2026-12-18T10:00:00.000Z', 'meins')
    own.pending = true

    store.addOwnPending(own)
    store.addFromServer(message('a', '2026-12-18T10:00:00.000Z', 'meins'))

    expect(store.messages.value).toHaveLength(1)
    expect(store.messages.value[0].pending).toBe(false)
  })

  /**
   * Derselbe Fall andersherum, und genau so ist er im Browser
   * aufgetreten: Der Stream ist schneller als die Antwort auf den POST.
   * Dann steht die Nachricht schon da, wenn die eigene Blase angelegt
   * werden soll.
   */
  it('legt keine zweite Blase an, wenn der Stream schneller war als die 202', () => {
    const store = createMessageStore()
    const own = message('a', '2026-12-18T10:00:00.000Z', 'meins')
    own.pending = true

    store.addFromServer(message('a', '2026-12-18T10:00:00.000Z', 'meins'))
    store.addOwnPending(own)

    expect(store.messages.value).toHaveLength(1)
    expect(store.messages.value[0].pending).toBe(false)
  })
})
