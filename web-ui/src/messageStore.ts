import { ref } from 'vue'
import type { ChatMessageView } from './messages'

/**
 * Haelt die Nachrichten eines Raums und fuehrt die beiden Wege zusammen,
 * auf denen sie ankommen: den Verlauf (GET /messages) und den Stream.
 *
 * Warum ueberhaupt zusammenfuehren: Beim Betreten wird zuerst der Stream
 * geoeffnet und danach der Verlauf geholt (Spezifikation 4.5). In der
 * Mitte ueberschneiden sich beide, dieselbe Nachricht kann also zweimal
 * ankommen. Entschieden wird ueber die id — dieselbe Regel haelt auch
 * Szenario S5 sauber, wenn der Server nach einer Neuverbindung
 * nachliefert.
 *
 * Eine Funktion statt einer Klasse, und kein Pinia: Jedes Fenster hat
 * genau einen Raum offen, und der Zustand ist eine Liste.
 */
export function createMessageStore() {
  const messages = ref<ChatMessageView[]>([])

  /** Die Stelle einer Nachricht in der Liste, oder -1. */
  function indexOfId(id: string): number {
    for (let i = 0; i < messages.value.length; i = i + 1) {
      const message = messages.value[i]
      if (message.id === id) {
        return i
      }
    }
    return -1
  }

  /**
   * Sortiert nach Sendezeit, bei Gleichstand nach id.
   *
   * Dieselbe Ordnung, die auch der Server benutzt. Noetig, weil der
   * Verlauf nach den ersten Stream-Nachrichten eintreffen kann und dann
   * sonst unter ihnen staende.
   */
  function sortByTime() {
    messages.value.sort((left, right) => {
      if (left.sentAt < right.sentAt) {
        return -1
      }
      if (left.sentAt > right.sentAt) {
        return 1
      }
      return left.id.localeCompare(right.id)
    })
  }

  /**
   * Nimmt eine Nachricht auf, die vom Server kam.
   *
   * Drei Faelle:
   *
   * Unbekannte id: neue Blase.
   *
   * Bekannte id, die noch auf Zustellung wartet: Das ist die eigene
   * Nachricht, die ueber den Stream zurueckkommt. Es entsteht KEINE
   * zweite Blase — die vorhandene verliert nur ihr Ladezeichen.
   *
   * Bekannte id, die schon zugestellt ist: nichts tun. Das passiert nach
   * einer Neuverbindung, wenn der Server ab der Last-Event-ID nachliefert
   * (S5), und bei der Ueberschneidung von Verlauf und Stream beim
   * Betreten (S3).
   */
  function addFromServer(incoming: ChatMessageView) {
    const known = indexOfId(incoming.id)
    if (known !== -1) {
      const existing = messages.value[known]
      existing.pending = false
      return
    }
    messages.value.push(incoming)
    sortByTime()
  }

  /**
   * Haengt die eigene Nachricht an, bevor sie ueber den Stream
   * zurueckkommt (Spezifikation 4.2).
   *
   * Sie traegt die id aus der 202-Antwort. Genau dafuer gibt es die id
   * dort: Kommt dieselbe Nachricht gleich darauf ueber den Stream, wird
   * sie daran wiedererkannt.
   */
  function addOwnPending(own: ChatMessageView) {
    const known = indexOfId(own.id)
    if (known !== -1) {
      // Der Stream war schneller als die Antwort auf den POST: Die
      // Nachricht steht schon in der Liste und ist zugestellt. Ohne
      // diese Pruefung staende sie ein zweites Mal da, mit Ladezeichen,
      // das nie mehr verschwindet.
      return
    }
    messages.value.push(own)
    sortByTime()
  }

  /** Nimmt den ganzen Verlauf auf, Nachricht fuer Nachricht. */
  function addHistory(history: ChatMessageView[]) {
    for (const message of history) {
      addFromServer(message)
    }
  }

  /** Leert die Liste, zum Beispiel beim Raumwechsel. */
  function clear() {
    messages.value = []
  }

  return { messages, addFromServer, addOwnPending, addHistory, clear, indexOfId }
}
