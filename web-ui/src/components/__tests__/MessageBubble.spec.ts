/**
 * Prueft die Darstellung einer Nachricht — vor allem Szenario S6:
 * Fremder Text erscheint als TEXT und nie als HTML.
 */
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import MessageBubble from '../MessageBubble.vue'
import type { ChatMessageView } from '../../messages'

function message(content: string, senderId: string): ChatMessageView {
  return {
    id: 'a1',
    roomId: 'b49adbc3-ac2e-4cad-8906-bf2979ba9120',
    senderId,
    senderName: 'Lea',
    content,
    sentAt: '2026-12-18T10:00:00.000Z',
    pending: false
  }
}

describe('MessageBubble', () => {
  /**
   * Der Pflichttest aus dem Auftrag.
   *
   * Geprueft wird beides: dass der Text Zeichen fuer Zeichen dasteht,
   * UND dass kein img-Element entstanden ist. Die zweite Haelfte ist die
   * wichtigere — mit v-html stuende der Text nicht da, dafuer aber das
   * Element, und onerror liefe.
   */
  it('zeigt fremden Text als Text und baut kein HTML daraus', () => {
    const gefaehrlich = '<img src=x onerror=alert(1)>'
    const bubble = mount(MessageBubble, {
      props: { message: message(gefaehrlich, 'lea-1'), ownSenderId: 'ich-1' }
    })

    expect(bubble.text()).toContain(gefaehrlich)
    expect(bubble.find('img').exists()).toBe(false)
    expect(bubble.html()).toContain('&lt;img')
  })

  /** Auch ein script-Schnipsel bleibt Text. */
  it('macht aus einem script-Schnipsel kein Element', () => {
    const bubble = mount(MessageBubble, {
      props: { message: message('<script>alert(1)<\/script>', 'lea-1'), ownSenderId: 'ich-1' }
    })

    expect(bubble.find('script').exists()).toBe(false)
    expect(bubble.text()).toContain('<script>alert(1)<\/script>')
  })

  /** Eigene Nachrichten stehen rechts, fremde links (Szenario S3). */
  it('kennzeichnet die eigene Nachricht', () => {
    const eigene = mount(MessageBubble, {
      props: { message: message('meins', 'ich-1'), ownSenderId: 'ich-1' }
    })
    const fremde = mount(MessageBubble, {
      props: { message: message('deins', 'lea-1'), ownSenderId: 'ich-1' }
    })

    expect(eigene.get('li').classes()).toContain('own')
    expect(fremde.get('li').classes()).not.toContain('own')
  })

  /** Das Ladezeichen steht nur, solange die Nachricht unterwegs ist. */
  it('zeigt das Ladezeichen nur bei einer wartenden Nachricht', () => {
    const wartend = message('unterwegs', 'ich-1')
    wartend.pending = true

    const bubble = mount(MessageBubble, { props: { message: wartend, ownSenderId: 'ich-1' } })
    const zugestellt = mount(MessageBubble, {
      props: { message: message('da', 'ich-1'), ownSenderId: 'ich-1' }
    })

    expect(bubble.find('.pending').exists()).toBe(true)
    expect(zugestellt.find('.pending').exists()).toBe(false)
  })

  /** Die Uhrzeit steht in der Blase (Szenario S2). */
  it('zeigt Absender und Uhrzeit', () => {
    const bubble = mount(MessageBubble, {
      props: { message: message('hallo', 'lea-1'), ownSenderId: 'ich-1' }
    })

    expect(bubble.text()).toContain('Lea')
    expect(bubble.text()).toMatch(/\d\d:\d\d/)
  })
})
