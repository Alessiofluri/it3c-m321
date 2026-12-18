<script setup lang="ts">
/**
 * Wurzelkomponente. Sie entscheidet nur, welcher der beiden Bildschirme
 * sichtbar ist, und haelt die Kennung dieses Fensters.
 *
 * Bewusst kein Router und kein Pinia: Es gibt zwei Bildschirme und drei
 * Werte. Ein ref reicht, und man sieht beim Lesen sofort, was passiert.
 */
import { ref } from 'vue'
import LoginScreen from './components/LoginScreen.vue'
import { createSession, type ChatSession } from './session'
import { findRoom, type Room } from './rooms'

// Solange null, zeigt die Seite den Anmeldebildschirm.
const session = ref<ChatSession | null>(null)
const room = ref<Room | null>(null)

/**
 * Nimmt den Beitritt entgegen: Kennung erzeugen, Raum merken.
 *
 * Die senderId entsteht genau hier, einmal pro Fenster, und nicht erst
 * beim ersten Senden — sie gehoert zur Identitaet, nicht zur Nachricht.
 */
function enterRoom(senderName: string, roomId: string) {
  const chosenRoom = findRoom(roomId)
  if (chosenRoom === null) {
    return
  }
  session.value = createSession(senderName)
  room.value = chosenRoom
}
</script>

<template>
  <LoginScreen v-if="session === null" @enter="enterRoom" />

  <main v-else class="chat">
    <header>
      <span>{{ room?.name }}</span>
      <span>{{ session.senderName }}</span>
    </header>
    <p>Der Chatbildschirm kommt in Schritt 4.</p>
  </main>
</template>

<style scoped>
.chat {
  font-family: system-ui, sans-serif;
}

header {
  display: flex;
  justify-content: space-between;
  padding: 0.75rem;
  border-bottom: 1px solid #ccc;
}
</style>
