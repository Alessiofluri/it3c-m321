<script setup lang="ts">
/**
 * Eingabefeld und Senden-Knopf (Spezifikation 4.2).
 *
 * Die Komponente kennt weder Raum noch Kennung: Sie meldet nur den Text
 * nach oben und bekommt zurueck, ob er weg darf.
 */
import { computed, ref } from 'vue'

const props = defineProps<{
  // Wird aufgerufen, wenn gesendet werden soll. true heisst: angenommen,
  // das Feld darf geleert werden.
  send: (content: string) => Promise<boolean>
}>()

const content = ref('')
const sending = ref(false)

/**
 * Der Knopf bleibt inaktiv, solange nur Leerzeichen im Feld stehen.
 *
 * Dieselbe Pruefung macht der Server mit @NotBlank auf content und
 * antwortet mit 400 — sie hier zu wiederholen ist keine Doppelung,
 * sondern die Hoeflichkeit: Der Knopf soll gar nicht erst klickbar sein.
 * Verlassen kann man sich nur auf die Pruefung im Server, denn die im
 * Browser laesst sich umgehen.
 */
const nothingToSend = computed(() => content.value.trim().length === 0)

/**
 * Schickt den Text los.
 *
 * Das Feld wird ERST geleert, wenn die 202 da ist. Solange keine da ist,
 * ist nicht bestaetigt, dass die Nachricht angenommen wurde — bei einer
 * 502 wurde sie es gerade nicht, und der getippte Text waere sonst weg
 * (Szenario S7).
 */
async function sendNow() {
  if (nothingToSend.value || sending.value) {
    return
  }
  sending.value = true
  const accepted = await props.send(content.value.trim())
  if (accepted) {
    content.value = ''
  }
  sending.value = false
}
</script>

<template>
  <form class="input" @submit.prevent="sendNow">
    <input
      v-model="content"
      type="text"
      placeholder="Nachricht"
      aria-label="Nachricht"
      :disabled="sending"
    />
    <button type="submit" :disabled="nothingToSend || sending">Senden</button>
  </form>
</template>

<style scoped>
.input {
  display: flex;
  gap: 0.5rem;
  padding: 0.75rem;
  border-top: 1px solid #ccc;
}

input {
  flex: 1;
  padding: 0.5rem;
  font-size: 1rem;
}

button {
  padding: 0.5rem 1rem;
  font-size: 1rem;
  cursor: pointer;
}

button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
