// Einstiegspunkt der Oberflaeche. Haengt die Wurzelkomponente an das
// div#app aus der index.html. Mehr passiert hier absichtlich nicht.
import { createApp } from 'vue'
import App from './App.vue'

const app = createApp(App)
app.mount('#app')
