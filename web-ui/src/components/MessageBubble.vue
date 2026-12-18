<script setup lang="ts">
/**
 * Eine einzelne Nachricht als Blase (Spezifikation 4.2).
 *
 * Eigene Nachrichten stehen rechts, fremde links. Entschieden wird ueber
 * die senderId und nicht ueber den Namen, weil zwei Leute denselben
 * Namen eintippen duerfen.
 */
import { computed } from 'vue'
import { timeOf, type ChatMessageView } from '../messages'

const props = defineProps<{
  message: ChatMessageView
  ownSenderId: string
}>()

const isOwn = computed(() => props.message.senderId === props.ownSenderId)
const time = computed(() => timeOf(props.message))
</script>

<template>
  <!--
    Der Inhalt steht in {{ }} und NIE in v-html. Vue maskiert dabei < und
    >, der Text landet als Textknoten im DOM und wird nie als Markup
    gelesen. Mit v-html wuerde <img src=x onerror=alert(1)> wirklich
    ausgefuehrt - genau das prueft Szenario S6.
  -->
  <li class="row" :class="{ own: isOwn }">
    <div class="bubble" :class="{ own: isOwn }">
      <div class="head">
        <span class="sender">{{ message.senderName }}</span>
        <span class="time">{{ time }}</span>
      </div>
      <div class="content">{{ message.content }}</div>
      <div v-if="message.pending" class="pending" title="unterwegs">o</div>
    </div>
  </li>
</template>

<style scoped>
.row {
  display: flex;
  justify-content: flex-start;
  margin: 0.4rem 0;
}

.row.own {
  justify-content: flex-end;
}

.bubble {
  position: relative;
  max-width: 60%;
  padding: 0.5rem 0.7rem 1.1rem 0.7rem;
  border-radius: 0.6rem;
  background: #eee;
  /*
    Ohne overflow-wrap bricht der Browser nur an Leerzeichen um. Eine
    Nachricht mit 2000 Zeichen ohne ein einziges Leerzeichen wuerde die
    Blase ueber den Rand hinaus ziehen (Szenario S6).
  */
  overflow-wrap: anywhere;
}

.bubble.own {
  background: #d7f0d7;
}

.head {
  display: flex;
  gap: 0.6rem;
  font-size: 0.78rem;
  color: #555;
  margin-bottom: 0.15rem;
}

.sender {
  font-weight: 600;
}

.pending {
  position: absolute;
  right: 0.5rem;
  bottom: 0.3rem;
  font-size: 0.75rem;
  color: #777;
}
</style>
