import { fromServer, type ChatMessageView } from './messages'

/**
 * Die Aufrufe an das Gateway.
 *
 * Alle Adressen beginnen mit /api/ und gehen an dieselbe Herkunft, von
 * der auch die Seite kam. nginx reicht sie an den chat-service weiter
 * (Spezifikation 3) — deshalb steht hier nirgends ein Hostname.
 */

/**
 * Holt den Verlauf eines Raums, aelteste zuerst.
 *
 * Wirft, wenn der Server nicht mit 200 antwortet. Der Aufrufer
 * entscheidet, was er anzeigt — hier wird nichts verschluckt.
 */
export async function fetchHistory(roomId: string): Promise<ChatMessageView[]> {
  const response = await fetch('/api/messages?roomId=' + roomId + '&limit=50')
  if (!response.ok) {
    throw new Error('Verlauf nicht geladen: Status ' + response.status)
  }
  const raw = await response.json()
  const history: ChatMessageView[] = []
  for (const entry of raw) {
    const message = fromServer(entry)
    history.push(message)
  }
  return history
}

/**
 * Oeffnet den Live-Stream eines Raums.
 *
 * Der zurueckgegebene EventSource gehoert dem Aufrufer: Er muss ihn beim
 * Raumwechsel mit close() schliessen, sonst bleiben zwei Streams offen.
 *
 * Neu verbunden wird hier NICHT von Hand. Das macht der Browser von
 * selbst, nach der Wartezeit aus der retry-Zeile des Servers, und er
 * schickt dabei die zuletzt gesehene id als Last-Event-ID mit.
 */
export function openStream(
  roomId: string,
  onMessage: (message: ChatMessageView) => void,
  onError: () => void,
  onOpen: () => void
): EventSource {
  const stream = new EventSource('/api/stream?roomId=' + roomId)

  stream.onmessage = (event: MessageEvent) => {
    const raw = JSON.parse(event.data)
    const message = fromServer(raw)
    onMessage(message)
  }

  stream.onerror = () => {
    onError()
  }

  stream.onopen = () => {
    onOpen()
  }

  return stream
}

/**
 * Was beim Senden herausgekommen ist.
 *
 * Ein Ergebnis statt einer Ausnahme: Der Aufrufer muss beide Faelle
 * behandeln, und beim Lesen sieht man sofort, welche es gibt.
 */
export type SendOutcome =
  | { ok: true; id: string; sentAt: string }
  | { ok: false; reason: string }

/**
 * Sendet eine Nachricht (Spezifikation 3.1).
 *
 * Entschieden wird am STATUSCODE, nicht am Koerper. Der Koerper wird als
 * Text gelesen; nur die 400 traegt JSON. Ein blindes response.json()
 * wuerde bei der 503 einen SyntaxError werfen, weil dort Klartext steht
 * — und die Benutzerin saehe eine Meldung, die mit dem Problem nichts zu
 * tun hat.
 *
 * Angezeigt wird ohnehin ein eigener Satz pro Fall und nicht der Text
 * des Servers.
 */
export async function sendMessage(
  roomId: string,
  senderId: string,
  senderName: string,
  content: string
): Promise<SendOutcome> {
  let response: Response
  try {
    response = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, senderId, senderName, content })
    })
  } catch {
    // fetch wirft nur, wenn gar keine Antwort kam: kein Netz, Server tot.
    return { ok: false, reason: 'Keine Verbindung zum Server. Der Text bleibt stehen.' }
  }

  if (response.status === 202) {
    const accepted = await response.json()
    return { ok: true, id: accepted.id, sentAt: accepted.sentAt }
  }

  const reason = reasonFor(response.status)
  return { ok: false, reason }
}

/**
 * Ein verstaendlicher deutscher Satz pro Statuscode.
 *
 * Die 502 kommt vom Gateway und nicht vom chat-service: Ist der Dienst
 * gestoppt, kann er selbst gar nichts antworten, und nginx antwortet an
 * seiner Stelle (Szenario S7).
 */
function reasonFor(status: number): string {
  if (status === 400) {
    return 'Die Nachricht wurde abgelehnt. Steht wirklich Text im Feld?'
  }
  if (status === 502 || status === 504) {
    return 'Der Chat-Dienst ist gerade nicht erreichbar. Der Text bleibt stehen.'
  }
  if (status === 503) {
    return 'Nicht gesendet: der Broker ist nicht erreichbar. Der Text bleibt stehen.'
  }
  return 'Nicht gesendet, unerwartete Antwort vom Server (Status ' + status + ').'
}
