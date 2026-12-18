/**
 * Prueft die Kennung des Fensters: Sie entsteht einmal, landet im
 * sessionStorage und wird von dort wieder gelesen.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { createSession, loadSession } from '../../session'

describe('session', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('legt Name und senderId im sessionStorage ab', () => {
    const session = createSession('Alessio')

    expect(session.senderName).toBe('Alessio')
    expect(session.senderId.length).toBeGreaterThan(0)
    expect(loadSession()).toEqual(session)
  })

  /** Zwei Fenster duerfen nie dieselbe senderId bekommen. */
  it('erzeugt jedes Mal eine andere senderId', () => {
    const first = createSession('Alessio')
    sessionStorage.clear()
    const second = createSession('Alessio')

    expect(first.senderId).not.toBe(second.senderId)
  })

  it('gibt null zurueck, wenn noch nichts abgelegt wurde', () => {
    expect(loadSession()).toBeNull()
  })

  /** Von Hand veraenderter Inhalt faengt neu an, statt halb zu laufen. */
  it('gibt null zurueck bei kaputtem Inhalt', () => {
    sessionStorage.setItem('m321-chat-session', 'kein json')

    expect(loadSession()).toBeNull()
  })
})
