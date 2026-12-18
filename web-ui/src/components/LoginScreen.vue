<script setup lang="ts">
/**
 * Der Anmeldebildschirm (Spezifikation 4.1).
 *
 * Mehr als ein Namensfeld, vier Raeume und einen Knopf braucht er nicht:
 * Es gibt kein Login, keine Passwoerter und keine Raumverwaltung.
 */
import { computed, ref } from 'vue'
import { ROOMS } from '../rooms'

// Das Ereignis, mit dem der Bildschirm den gewaehlten Raum und den Namen
// nach oben meldet. Die Entscheidung, was damit passiert, gehoert nicht
// hierher, sondern in die Wurzelkomponente.
const emit = defineEmits<{ enter: [senderName: string, roomId: string] }>()

const senderName = ref('')
const roomId = ref(ROOMS[0].id)

/**
 * Der Knopf bleibt inaktiv, solange kein echter Name dasteht.
 *
 * Geprueft wird auf den Namen OHNE Leerzeichen aussen herum: Ein Feld mit
 * drei Leerzeichen sieht gefuellt aus, ist aber keiner. Der Server lehnt
 * so einen Namen ohnehin mit 400 ab (@NotBlank auf senderName), aber der
 * Knopf soll gar nicht erst klickbar sein.
 */
const nameIsMissing = computed(() => {
  const trimmedName = senderName.value.trim()
  return trimmedName.length === 0
})

// Meldet den Beitritt nach oben. Der Name geht ohne Leerzeichen aussen
// herum raus, damit im Chat nicht " Alessio " als Absender steht.
function enterRoom() {
  if (nameIsMissing.value) {
    return
  }
  const trimmedName = senderName.value.trim()
  emit('enter', trimmedName, roomId.value)
}
</script>

<template>
  <main class="login">
    <h1>M321 Chat</h1>

    <label class="field">
      Name
      <input
        v-model="senderName"
        type="text"
        maxlength="40"
        placeholder="Dein Name"
        @keyup.enter="enterRoom"
      />
    </label>

    <fieldset class="rooms">
      <legend>Raum</legend>
      <label v-for="room in ROOMS" :key="room.id" class="room">
        <input v-model="roomId" type="radio" :value="room.id" />
        {{ room.name }}
      </label>
    </fieldset>

    <button type="button" :disabled="nameIsMissing" @click="enterRoom">Betreten</button>
  </main>
</template>

<style scoped>
.login {
  max-width: 24rem;
  margin: 4rem auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  font-family: system-ui, sans-serif;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.rooms {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  border: 1px solid #ccc;
}

button {
  padding: 0.6rem;
  font-size: 1rem;
  cursor: pointer;
}

button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
