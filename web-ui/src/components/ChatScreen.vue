<script setup lang="ts">
/**
 * Der Chatbildschirm (Spezifikation 4.2).
 *
 * Er haelt den Stream des offenen Raums, die Liste der Nachrichten, das
 * Senden und den Raumwechsel.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import MessageBubble from './MessageBubble.vue'
import MessageInput from './MessageInput.vue'
import { createMessageStore } from '../messageStore'
import { fetchHistory, openStream, sendMessage } from '../api'
import { ROOMS, findRoom, type Room } from '../rooms'
import type { ChatSession } from '../session'
import type { ChatMessageView } from '../messages'

const props = defineProps<{
  room: Room
  session: ChatSession
}>()

const emit = defineEmits<{ switchRoom: [roomId: string] }>()

// Die Liste wird hier auseinandergenommen, damit messages im Template
// direkt steht und nicht als store.messages.value.
const { messages, addFromServer, addOwnPending, addHistory, clear } = createMessageStore()

const connectionLost = ref(false)
const historyFailed = ref(false)
const sendError = ref('')
const list = ref<HTMLElement | null>(null)
const chosenRoomId = ref(props.room.id)

/** Wartezeit vor einem eigenen Neuversuch. */
const RECONNECT_DELAY_MS = 2000

// Der offene Stream dieses Raums. Nur einer pro Fenster.
let stream: EventSource | null = null
// Laeuft, solange ein eigener Neuversuch geplant ist.
let reconnectTimer: number | null = null

/**
 * Betritt einen Raum: ZUERST den Stream oeffnen, DANACH den Verlauf
 * holen (Spezifikation 4.5).
 *
 * Andersherum entstuende eine Luecke: Eine Nachricht, die zwischen der
 * Antwort des Verlaufs und dem Oeffnen des Streams geschickt wird, waere
 * in keinem von beiden und erschiene erst nach einem Neuladen.
 */
async function connect() {
  closeStream()
  stream = openStream(props.room.id, onStreamMessage, onStreamError, onStreamOpen)
  await loadHistory()
  await scrollToEnd()
}

/**
 * Holt den Verlauf und mischt ihn unter die schon eingetroffenen
 * Stream-Nachrichten. Doppelte faengt der Speicher ueber die id ab.
 */
async function loadHistory() {
  try {
    const history = await fetchHistory(props.room.id)
    addHistory(history)
    historyFailed.value = false
  } catch {
    historyFailed.value = true
  }
}

/**
 * Eine Nachricht aus dem Stream.
 *
 * isAtEnd() wird VOR dem Einfuegen gefragt: Danach ist die Liste schon
 * gewachsen, die Ansicht waere nicht mehr unten, und es wuerde nie mehr
 * nachgescrollt.
 */
async function onStreamMessage(message: ChatMessageView) {
  const wasAtEnd = isAtEnd()
  addFromServer(message)
  connectionLost.value = false
  if (wasAtEnd) {
    await scrollToEnd()
  }
}

/**
 * Die Leitung ist abgerissen.
 *
 * Im Normalfall verbindet der Browser von selbst neu, nach der
 * Wartezeit aus der retry-Zeile des Servers — dafuer ist hier nichts zu
 * tun.
 *
 * Es gibt aber einen Fall, in dem er aufgibt: Antwortet das Gateway auf
 * den Neuversuch mit einer Fehlerseite (504, weil der chat-service
 * gerade neu startet), schliesst EventSource endgueltig und readyState
 * steht auf CLOSED. Dann muss die Seite selbst wieder anklopfen, sonst
 * bleibt sie fuer immer tot — Szenario S5.
 */
function onStreamError() {
  connectionLost.value = true
  if (stream !== null && stream.readyState === EventSource.CLOSED) {
    scheduleReconnect()
  }
}

/** Plant genau einen Neuversuch, nicht einen pro Fehler. */
function scheduleReconnect() {
  if (reconnectTimer !== null) {
    return
  }
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null
    connect()
  }, RECONNECT_DELAY_MS)
}

/**
 * Die Leitung steht wieder.
 *
 * Beim Wiederverbinden wird der Verlauf noch einmal geholt: Waehrend der
 * Unterbrechung kann etwas geschrieben worden sein, das dieser Stream
 * nicht mehr gesehen hat. Doppelte entstehen dabei nicht, der Speicher
 * erkennt sie an der id.
 */
async function onStreamOpen() {
  const wasLost = connectionLost.value
  connectionLost.value = false
  if (wasLost) {
    await loadHistory()
  }
}

/**
 * Sendet den getippten Text und gibt zurueck, ob das Feld geleert werden
 * darf.
 *
 * Die eigene Blase entsteht erst NACH der 202, mit der id aus der
 * Antwort. Kommt dieselbe Nachricht gleich darauf ueber den Stream,
 * erkennt der Speicher sie an dieser id wieder und nimmt ihr nur das
 * Ladezeichen weg, statt eine zweite Blase zu bauen.
 */
async function send(content: string): Promise<boolean> {
  const outcome = await sendMessage(
    props.room.id,
    props.session.senderId,
    props.session.senderName,
    content
  )

  if (!outcome.ok) {
    sendError.value = outcome.reason
    return false
  }

  const own: ChatMessageView = {
    id: outcome.id,
    roomId: props.room.id,
    senderId: props.session.senderId,
    senderName: props.session.senderName,
    content,
    sentAt: outcome.sentAt,
    pending: true
  }
  addOwnPending(own)
  sendError.value = ''
  await scrollToEnd()
  return true
}

/**
 * Steht die Ansicht ganz unten?
 *
 * Nur dann wird bei einer neuen Nachricht nachgescrollt. Liest jemand
 * weiter oben zurueck, bleibt die Ansicht stehen — sonst risse es ihn
 * bei jeder neuen Nachricht ans Ende.
 */
function isAtEnd(): boolean {
  const element = list.value
  if (element === null) {
    return true
  }
  const distanceToEnd = element.scrollHeight - element.scrollTop - element.clientHeight
  return distanceToEnd < 40
}

async function scrollToEnd() {
  await nextTick()
  const element = list.value
  if (element === null) {
    return
  }
  element.scrollTop = element.scrollHeight
}

/**
 * Schliesst den offenen Stream.
 *
 * Ohne das close() blieben beim Raumwechsel zwei Streams offen, und die
 * Liste zeigte zwei Raeume gemischt (Szenario S4).
 */
function closeStream() {
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (stream !== null) {
    stream.close()
    stream = null
  }
}

// Der Raumwechsel laeuft ueber die Wurzelkomponente: Sie tauscht den
// room-Prop aus, und dieser watch baut die Verbindung neu auf. Kein
// Neuladen der Seite.
watch(
  () => props.room.id,
  async () => {
    chosenRoomId.value = props.room.id
    closeStream()
    clear()
    sendError.value = ''
    await connect()
  }
)

// Meldet die Auswahl aus dem Ausklappfeld nach oben.
function onRoomChosen() {
  const chosen = findRoom(chosenRoomId.value)
  if (chosen === null) {
    return
  }
  emit('switchRoom', chosen.id)
}

onMounted(connect)
onBeforeUnmount(closeStream)
</script>

<template>
  <main class="chat">
    <header>
      <span class="room">{{ room.name }}</span>
      <label class="switch">
        Raum wechseln
        <select v-model="chosenRoomId" @change="onRoomChosen">
          <option v-for="entry in ROOMS" :key="entry.id" :value="entry.id">{{ entry.name }}</option>
        </select>
      </label>
      <span class="name">{{ session.senderName }}</span>
    </header>

    <!--
      Reihenfolge mit Absicht: Was die Benutzerin gerade selbst versucht
      hat, steht zuerst. Ist der Dienst gestoppt, reisst auch der Stream
      ab — dann waere sonst nur "Verbindung unterbrochen" zu sehen, und
      es bliebe offen, ob die eigene Nachricht raus ist (Szenario S7).
    -->
    <p v-if="sendError" class="banner">{{ sendError }}</p>
    <p v-else-if="connectionLost" class="banner">Verbindung unterbrochen — es wird neu verbunden.</p>
    <p v-else-if="historyFailed" class="banner">Der Verlauf konnte nicht geladen werden.</p>

    <ul ref="list" class="messages">
      <MessageBubble
        v-for="message in messages"
        :key="message.id"
        :message="message"
        :own-sender-id="session.senderId"
      />
    </ul>

    <MessageInput :send="send" />
  </main>
</template>

<style scoped>
.chat {
  display: flex;
  flex-direction: column;
  height: 100vh;
  font-family: system-ui, sans-serif;
}

header {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem;
  border-bottom: 1px solid #ccc;
}

.room {
  font-weight: 600;
}

.name {
  margin-left: auto;
}

.switch {
  font-size: 0.85rem;
  color: #555;
}

.banner {
  margin: 0;
  padding: 0.4rem;
  text-align: center;
  background: #ffe6a7;
}

.messages {
  flex: 1;
  overflow-y: auto;
  list-style: none;
  margin: 0;
  padding: 0.75rem;
}
</style>
