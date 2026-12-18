/**
 * Prueft das Eingabefeld, vor allem Szenario S7: Geht das Senden schief,
 * bleibt der getippte Text stehen.
 *
 * Ausgeloest wird ueber submit auf dem Formular und nicht ueber einen
 * Klick auf den Knopf: Ein Klick auf einen submit-Knopf schickt das
 * Formular in jsdom nicht ab, der Test waere sonst gruen, ohne je
 * gesendet zu haben.
 */
import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import MessageInput from '../MessageInput.vue'

describe('MessageInput', () => {
  it('leert das Feld erst, wenn die Nachricht angenommen wurde', async () => {
    const accepting = async () => true
    const input = mount(MessageInput, { props: { send: accepting } })
    await input.get('input').setValue('Hallo')

    await input.get('form').trigger('submit')
    await flushPromises()

    expect(input.get('input').element.value).toBe('')
  })

  /**
   * Der Pflichtfall aus S7: chat-service gestoppt, das Gateway antwortet
   * mit 502. Der Text darf nicht verloren gehen — sonst muesste man ihn
   * neu tippen.
   */
  it('behaelt den Text im Feld, wenn das Senden fehlschlaegt', async () => {
    let wasCalled = false
    const failing = async () => {
      wasCalled = true
      return false
    }
    const input = mount(MessageInput, { props: { send: failing } })
    await input.get('input').setValue('Hallo')

    await input.get('form').trigger('submit')
    await flushPromises()

    expect(wasCalled).toBe(true)
    expect(input.get('input').element.value).toBe('Hallo')
  })

  it('haelt den Knopf bei leerem Feld inaktiv', () => {
    const input = mount(MessageInput, { props: { send: async () => true } })

    expect(input.get('button').attributes('disabled')).toBeDefined()
  })

  it('haelt den Knopf bei lauter Leerzeichen inaktiv', async () => {
    const input = mount(MessageInput, { props: { send: async () => true } })

    await input.get('input').setValue('    ')

    expect(input.get('button').attributes('disabled')).toBeDefined()
  })

  /** Der getrimmte Text geht raus, nicht der mit Leerzeichen aussen. */
  it('sendet den Text ohne Leerzeichen aussen herum', async () => {
    let sent = ''
    const recording = async (content: string) => {
      sent = content
      return true
    }
    const input = mount(MessageInput, { props: { send: recording } })
    await input.get('input').setValue('  Hallo  ')

    await input.get('form').trigger('submit')
    await flushPromises()

    expect(sent).toBe('Hallo')
  })
})
