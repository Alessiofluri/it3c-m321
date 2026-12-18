<script setup lang="ts">
/**
 * Wurzelkomponente. Sie entscheidet, welcher der beiden Bildschirme
 * sichtbar ist, haelt die Kennung dieses Fensters und den offenen Raum.
 *
 * Bewusst kein Router und kein Pinia: Es gibt zwei Bildschirme und zwei
 * Werte. Ein ref reicht, und man sieht beim Lesen sofort, was passiert.
 */
import { ref } from 'vue'
import LoginScreen from './components/LoginScreen.vue'
import ChatScreen from './components/ChatScreen.vue'
import { createSession, type ChatSession } from './session'
import { findRoom, type Room } from './rooms'

// Solange null, zeigt die Seite den Anmeldebildschirm.
const session = ref<ChatSession | null>(null)
const room = ref<Room | null>(null)

/**
 * Nimmt den Beitritt entgegen: Kennung erzeugen, Raum merken.
 *
 * Die senderId entsteht genau hier, einmal pro Fenster, und nicht erst
 * beim ersten Senden — sie gehoert zur Person am Fenster, nicht zur
 * einzelnen Nachricht. Der Stream wird gleich darauf geoeffnet, lange
 * bevor jemand etwas tippt.
 */
function enterRoom(senderName: string, roomId: string) {
  const chosenRoom = findRoom(roomId)
  if (chosenRoom === null) {
    return
  }
  session.value = createSession(senderName)
  room.value = chosenRoom
}

/**
 * Wechselt den Raum, ohne die Seite neu zu laden.
 *
 * Hier wird nur der Raum ausgetauscht. Dass der alte Stream geschlossen
 * und ein neuer geoeffnet wird, macht der ChatScreen in seinem watch —
 * dort, wo der Stream auch lebt. Name und senderId bleiben, die haengen
 * am Fenster und nicht am Raum.
 */
function switchRoom(roomId: string) {
  const chosenRoom = findRoom(roomId)
  if (chosenRoom === null) {
    return
  }
  room.value = chosenRoom
}
</script>

<template>
  <LoginScreen v-if="session === null || room === null" @enter="enterRoom" />
  <ChatScreen v-else :room="room" :session="session" @switch-room="switchRoom" />
</template>
