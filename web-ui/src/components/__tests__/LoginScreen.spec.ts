/**
 * Prueft den Anmeldebildschirm: Der Knopf bleibt ohne Namen inaktiv, und
 * beim Betreten geht der Name ohne Leerzeichen aussen herum nach oben.
 */
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import LoginScreen from '../LoginScreen.vue'
import { ROOMS } from '../../rooms'

describe('LoginScreen', () => {
  it('haelt den Knopf ohne Namen inaktiv', () => {
    const screen = mount(LoginScreen)

    const button = screen.get('button')

    expect(button.attributes('disabled')).toBeDefined()
  })

  /**
   * Ein Feld mit nur Leerzeichen sieht gefuellt aus, ist aber keiner.
   * Der Server lehnt so einen Namen mit 400 ab, also darf der Knopf
   * gar nicht erst klickbar sein.
   */
  it('haelt den Knopf bei lauter Leerzeichen inaktiv', async () => {
    const screen = mount(LoginScreen)

    await screen.get('input[type="text"]').setValue('   ')

    expect(screen.get('button').attributes('disabled')).toBeDefined()
  })

  it('meldet Name und Raum nach oben', async () => {
    const screen = mount(LoginScreen)

    await screen.get('input[type="text"]').setValue('  Alessio  ')
    await screen.get('button').trigger('click')

    const events = screen.emitted('enter')
    expect(events).toHaveLength(1)
    expect(events![0]).toEqual(['Alessio', ROOMS[0].id])
  })

  it('zeigt alle vier Raeume zur Auswahl', () => {
    const screen = mount(LoginScreen)

    const radios = screen.findAll('input[type="radio"]')

    expect(radios).toHaveLength(4)
  })
})
