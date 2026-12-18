/**
 * Eine Nachricht, so wie die Oberflaeche sie anzeigt.
 *
 * Die ersten sechs Felder kommen genau so vom Server — aus dem Verlauf
 * (GET /messages) und aus dem Stream, beide liefern dasselbe JSON.
 * pending gehoert nur der Oberflaeche: Es sagt, ob die eigene Nachricht
 * noch unterwegs ist.
 */
export interface ChatMessageView {
  id: string
  roomId: string
  senderId: string
  senderName: string
  content: string
  sentAt: string
  pending: boolean
}

/**
 * Baut aus dem JSON des Servers eine Nachricht fuer die Anzeige.
 *
 * Alles, was vom Server kommt, ist bereits zugestellt — also nie
 * pending.
 */
export function fromServer(raw: unknown): ChatMessageView {
  const message = raw as ChatMessageView
  return {
    id: message.id,
    roomId: message.roomId,
    senderId: message.senderId,
    senderName: message.senderName,
    content: message.content,
    sentAt: message.sentAt,
    pending: false
  }
}

/**
 * Die Uhrzeit einer Nachricht, wie sie in der Blase steht.
 *
 * sentAt kommt als ISO-Zeichenkette in UTC; der Browser rechnet sie in
 * die Zeitzone des Rechners um. Angezeigt werden nur Stunden und
 * Minuten — das Datum steht nicht in jeder Blase.
 */
export function timeOf(message: ChatMessageView): string {
  const sentAt = new Date(message.sentAt)
  const hours = String(sentAt.getHours()).padStart(2, '0')
  const minutes = String(sentAt.getMinutes()).padStart(2, '0')
  return hours + ':' + minutes
}
