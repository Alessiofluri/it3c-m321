/**
 * Die Kennung dieses Browserfensters (Spezifikation 4.3).
 *
 * Es gibt kein Login, aber senderId ist im Vertrag ein Pflichtfeld. Die
 * Oberflaeche erzeugt sie deshalb einmal beim Betreten und legt sie mit
 * dem Namen ab.
 */
export interface ChatSession {
  senderId: string
  senderName: string
}

/**
 * Der Schluessel im sessionStorage.
 *
 * Bewusst sessionStorage und NICHT localStorage: Zwei Fenster desselben
 * Browsers teilen sich den localStorage. Beide haetten dieselbe senderId,
 * und Szenario S3 — eigene und fremde Nachrichten unterscheiden — waere
 * nicht mehr pruefbar. sessionStorage gilt pro Fenster.
 */
const STORAGE_KEY = 'm321-chat-session'

/**
 * Liest die Kennung dieses Fensters, falls schon eine abgelegt wurde.
 *
 * Gibt null zurueck, wenn noch nichts da ist oder der Inhalt kaputt ist.
 * Kaputt heisst hier: von Hand veraendert — dann faengt man neu an,
 * statt mit halben Daten weiterzumachen.
 */
export function loadSession(): ChatSession | null {
  const stored = sessionStorage.getItem(STORAGE_KEY)
  if (stored === null) {
    return null
  }
  try {
    const session = JSON.parse(stored) as ChatSession
    if (!session.senderId || !session.senderName) {
      return null
    }
    return session
  } catch {
    return null
  }
}

/**
 * Erzeugt die Kennung dieses Fensters und legt sie ab.
 *
 * crypto.randomUUID() kommt vom Browser selbst; eine eigene Zufallszahl
 * waere mehr Code und schlechter. Die senderId ist eine UUID, weil der
 * chat-service sie als Zeichenkette erwartet und zwei Fenster sich auf
 * keinen Fall dieselbe teilen duerfen.
 */
export function createSession(senderName: string): ChatSession {
  const senderId = crypto.randomUUID()
  const session: ChatSession = { senderId, senderName }
  const asText = JSON.stringify(session)
  sessionStorage.setItem(STORAGE_KEY, asText)
  return session
}
