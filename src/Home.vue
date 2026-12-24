<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  ArrowDown, ArrowRight, ChevronRight, Clapperboard, Dice5, Fingerprint, Heart,
  LockKeyhole, MessageCircle, Music2, Radio, Send, ShieldCheck, Shuffle,
  Telescope, Waves, X, ArrowUpRight, CircleHelp, Coffee, MessageSquareHeart, UserRound,
} from '@lucide/vue'
import { MAX_MESSAGE, MAX_TOPICS, topics } from '../shared/chat.js'
import SignalArt from './SignalArt.vue'
import { useChat } from './useChat.js'
import { searchClock } from './searchClock.js'

const iconFor = { life: Heart, music: Music2, movies: Clapperboard, deep: Telescope, random: Dice5 }
const starters = [
  'What’s a tiny thing that made your day better?',
  'What song would play in the opening credits of your life?',
  'If weekends had a bonus hour, how would you spend it?',
  'Which completely ordinary thing are you oddly good at?',
  'What’s the best thing someone has recommended to you?',
  'If your mood were a weather forecast, what would it say?',
  'What’s a hill you’d die on that absolutely does not matter?',
]
const steps = [
  { icon: Fingerprint, number: '01', title: 'Show up as you are', text: 'No profile to polish. Choose a topic, or leave it to chance.' },
  { icon: Shuffle, number: '02', title: 'Find your frequency', text: 'Get paired one to one. A shared interest gets first dibs when there’s a match.' },
  { icon: MessageCircle, number: '03', title: 'See where it goes', text: 'Say hello, roll an icebreaker, or leave whenever you like.' },
]

const selected = ref([])
const widget = ref(null)
const proofReady = ref(false)
const lobbyHeading = ref(null)
const chatDialog = ref(null)
const chatTitle = ref(null)
const showMatch = ref(false)
let matchAnimationTimer
let searchTimer
const secondsLeft = ref(30)
const searchCycles = ref(0)

const checkMessages = {
  group: 'Spam check', button: 'Start spam check', idle: 'Complete the check',
  verifying: 'Checking…', verified: 'Check complete', error: 'Check failed — try again',
}
const history = ref(null)
const composer = ref(null)
const icebreaker = ref(-1)
const { state, status, presence, match, messages, draft, typing, sending, join, leave, send, sendTyping } = useChat(widget, selected)
const sharedTopics = computed(() => topics.filter(({ id }) => match.value?.shared.includes(id)).map(({ label }) => label))
const presenceLabel = computed(() => presence.value === null ? 'Connecting' : `${presence.value} online`)

function toggle(id) {
  if (selected.value.includes(id)) selected.value = selected.value.filter((topic) => topic !== id)
  else if (selected.value.length < MAX_TOPICS) selected.value = [...selected.value, id]
}

function roll() {
  const previous = icebreaker.value
  const index = Math.floor(Math.random() * (starters.length - Number(previous >= 0)))
  icebreaker.value = previous >= 0 && index >= previous ? index + 1 : index
}

function fillPrompt() {
  draft.value = starters[icebreaker.value]
  composer.value?.focus()
}

watch(state, (next) => {
  clearInterval(searchTimer)
  if (next !== 'waiting') return
  const started = Date.now()
  const tick = () => {
    const clock = searchClock(started, Date.now())
    secondsLeft.value = clock.remaining
    searchCycles.value = clock.cycles
  }
  tick()
  searchTimer = setInterval(tick, 1000)
})

watch([state, () => messages.value.at(-1)?.id, typing], async ([next], [previous]) => {
  await nextTick()
  if (history.value) history.value.scrollTop = history.value.scrollHeight
  if (next === 'chat' && previous !== 'chat') {
    document.body.classList.add('chat-open')
    chatDialog.value?.showModal()
    chatTitle.value?.focus({ preventScroll: true })
    showMatch.value = true
    clearTimeout(matchAnimationTimer)
    matchAnimationTimer = setTimeout(() => { showMatch.value = false }, 1500)
  } else if (previous === 'chat' && next !== 'chat') {
    document.body.classList.remove('chat-open')
    clearTimeout(matchAnimationTimer)
    showMatch.value = false
    proofReady.value = false
    lobbyHeading.value?.focus({ preventScroll: true })
  }
})
onBeforeUnmount(() => {
  clearTimeout(matchAnimationTimer)
  clearInterval(searchTimer)
  document.body.classList.remove('chat-open')
})
</script>

<template>
  <main id="main" class="wrap home" tabindex="-1">
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-head">
        <p class="kicker hero-kicker"><Radio :size="15" /> A LITTLE SPACE FOR CONNECTION</p>
        <h1 id="hero-title">Good chats. <em>Unexpected people.</em></h1>
      </div>
      <div class="hero-aside">
        <p>A little corner of the internet for real conversations with someone new.</p>
        <RouterLink :to="{ path: '/', hash: '#station' }" class="jump-link">Tune in below <ArrowDown :size="15" /></RouterLink>
      </div>
    </section>

    <section id="station" class="station-layout" aria-label="Chat lobby">
      <div class="terminal" :class="{ 'terminal-live': state === 'chat' }">
        <header class="terminal-top">
          <span class="terminal-id"><Radio :size="17" /> THE LOBBY</span>
          <span class="presence" :class="{ 'is-online': presence !== null }"><i></i>{{ presenceLabel }}</span>
        </header>

        <div v-if="state !== 'chat'" class="terminal-body">
          <div class="station-art"><SignalArt /></div>
          <h2 v-if="state === 'idle'" ref="lobbyHeading" tabindex="-1">Someone’s out there.</h2>
          <p v-if="state === 'idle'" class="terminal-copy">No accounts. Just a little room for a real conversation.</p>
          <div v-show="state === 'idle'" class="verification">
            <p>Complete this check before you search.</p>
            <rootcap-widget ref="widget" :messages.prop="checkMessages" data-scope="offbeat-chat" data-timeout="25000"
              @rootcap:verified="proofReady = true" @rootcap:reset="proofReady = false"
              @rootcap:expired="proofReady = false" @rootcap:error="proofReady = false" />
          </div>
          <template v-if="state === 'idle'">
            <button type="button" class="button button-lime" :disabled="!proofReady" @click="join"><MessageCircle :size="18" /> Find a stranger <ArrowRight class="button-arrow" :size="18" /></button>
            <p v-if="status" class="terminal-note" role="status">{{ status }}</p>
            <p class="terminal-note"><LockKeyhole :size="13" /> <span>18+ · By joining, you agree to the <RouterLink to="/terms">Terms</RouterLink>.</span></p>
          </template>
          <template v-else>
            <h2>{{ state === 'joining' ? 'Tuning in…' : searchCycles ? 'Still looking for your person…' : 'Looking for a stranger…' }}</h2>
            <p class="terminal-copy" role="status">{{ state === 'joining' ? 'Opening a secure connection.' : 'Your search stays active and continues automatically.' }}</p>
            <div v-if="state === 'waiting'" class="search-countdown" aria-hidden="true"><span>{{ secondsLeft }}<small>SEC</small></span><p>next search update</p></div>
            <button type="button" class="button button-outline" @click="leave()"><X :size="17" /> Cancel search</button>
          </template>
        </div>

        <Teleport to="body">
          <dialog v-if="state === 'chat'" ref="chatDialog" class="chat-screen" aria-labelledby="chat-title" @cancel.prevent="leave()">
            <div v-if="showMatch" class="match-arrival" role="status">
              <div class="match-arrival-icons" aria-hidden="true"><span><UserRound :size="22" /></span><i></i><span><MessageCircle :size="22" /></span></div>
              <strong>Someone’s here.</strong>
              <p>Your conversation is ready.</p>
            </div>
            <div class="conversation">
              <div class="chat-heading">
                <div class="chat-identity">
                  <span class="chat-avatar"><MessageCircle :size="20" /></span>
                  <div><h2 id="chat-title" ref="chatTitle" tabindex="-1">Stranger</h2><p class="kicker"><span class="chat-live-dot"></span> CONNECTED NOW</p></div>
                </div>
                <button type="button" class="button button-outline button-small" @click="leave()">Leave <X :size="15" /></button>
              </div>
              <div class="chat-meta">
                <span v-if="sharedTopics.length" class="shared">Shared: {{ sharedTopics.join(' · ') }}</span>
                <span class="encrypted-label"><LockKeyhole :size="13" /> Encrypted messages</span>
                <details class="security-details">
                  <summary><ShieldCheck :size="14" /> Security code</summary>
                  <div class="security-popover"><p>Compare this full code through a separate trusted channel. Matching codes help detect key substitution.</p><code>{{ match.code }}</code><RouterLink to="/privacy" target="_blank" rel="noopener">Learn about privacy ↗</RouterLink></div>
                </details>
              </div>
              <div ref="history" class="messages" role="log" aria-label="Messages" tabindex="0">
                <div v-if="!messages.length" class="empty-chat">
                  <div class="empty-chat-icon"><MessageCircle :size="24" /></div>
                  <strong>A new conversation.</strong>
                  <p>Say hello, or start with a little question.</p>
                </div>
                <div v-for="message in messages" :key="message.id" class="message" :class="{ own: message.own }">
                  <span>{{ message.own ? 'You' : 'Stranger' }}</span>
                  <p>{{ message.text }}</p>
                </div>
              </div>
              <p class="chat-notice" role="status">{{ status || (typing ? 'Stranger is typing…' : '') }}</p>
              <div class="compose-area">
                <details class="prompt-menu">
                  <summary aria-label="Conversation starters"><Shuffle :size="19" /></summary>
                  <div class="prompt-popover">
                    <p class="kicker">NEED AN OPENER?</p>
                    <p>{{ icebreaker >= 0 ? starters[icebreaker] : 'Roll a question to get the conversation going.' }}</p>
                    <div><button type="button" @click="roll"><Shuffle :size="14" /> {{ icebreaker >= 0 ? 'Another' : 'Roll a question' }}</button><button v-if="icebreaker >= 0" type="button" @click="fillPrompt(); $event.target.closest('details').open = false">Use prompt <ChevronRight :size="14" /></button></div>
                  </div>
                </details>
                <form class="composer" @submit.prevent="send">
                  <input ref="composer" v-model="draft" aria-label="Message" placeholder="Say something nice…" :maxlength="MAX_MESSAGE" autocomplete="off" @input="sendTyping" />
                  <button type="submit" class="send-button" aria-label="Send message" :disabled="sending || !draft.trim()"><Send :size="19" /></button>
                </form>
              </div>
              <div class="chat-bottom"><span><LockKeyhole :size="13" /> Encrypted in your browser</span><button type="button" class="block-link" @click="leave(true)"><ShieldCheck :size="14" /> Block &amp; leave</button></div>
            </div>
          </dialog>
        </Teleport>
      </div>

      <aside class="station-side">
        <section class="preferences" aria-labelledby="mood">
          <p class="kicker section-index"><span>01</span> MAKE IT YOURS</p>
          <h2 id="mood">Set the mood.</h2>
          <p>Pick up to three topics to give chance a little nudge.</p>
          <div class="topic-list" aria-label="Conversation interests">
            <button v-for="topic in topics" :key="topic.id" type="button" class="topic" :aria-pressed="selected.includes(topic.id)" :disabled="state !== 'idle' || (selected.length >= MAX_TOPICS && !selected.includes(topic.id))" @click="toggle(topic.id)">
              <component :is="iconFor[topic.id]" :size="15" /> {{ topic.label }}
            </button>
          </div>
        </section>

        <section class="icebreaker" aria-labelledby="icebreaker-title">
          <div class="ice-icon"><Dice5 :size="21" /></div>
          <div>
            <p class="kicker">THE WILD CARD</p>
            <h2 id="icebreaker-title">Blanking on a hello?</h2>
            <p v-if="icebreaker >= 0" class="ice-quote" role="status">“{{ starters[icebreaker] }}”</p>
            <div class="ice-actions">
              <button type="button" class="text-button" @click="roll"><Shuffle :size="15" /> Roll an icebreaker</button>
              <button v-if="icebreaker >= 0 && state === 'chat'" type="button" class="text-button" @click="fillPrompt">Use prompt <ChevronRight :size="14" /></button>
            </div>
          </div>
        </section>
      </aside>
    </section>



    <section class="story-section" aria-labelledby="story-title">
      <div class="story-heading">
        <p class="kicker"><MessageSquareHeart :size="17" /> MADE FOR REAL CONVERSATIONS</p>
        <h2 id="story-title">A little curiosity goes a long way.</h2>
        <p>Some of the best conversations start without a plan. Bring a story, a question, or just your wonderfully ordinary self.</p>
        <RouterLink class="story-link" :to="{ path: '/', hash: '#station' }">Find your next hello <ArrowUpRight :size="16" /></RouterLink>
      </div>
      <div class="story-cards">
        <article><span><MessageCircle :size="20" /></span><h3>One conversation at a time</h3><p>Meet one person in a private chat and take the conversation wherever you both want it to go.</p></article>
        <article><span><LockKeyhole :size="20" /></span><h3>Your words, your space</h3><p>Message contents are encrypted in your browsers. Leave whenever you’re ready and your chat clears from the page.</p></article>
        <article><span><Coffee :size="20" /></span><h3>Make the first move easy</h3><p>Can’t think of an opener? Pick an icebreaker and make that first hello a little less awkward.</p></article>
      </div>
    </section>

    <section class="faq-section" aria-labelledby="faq-title">
      <div><p class="kicker"><CircleHelp :size="17" /> GOOD TO KNOW</p><h2 id="faq-title">A few things you might be wondering.</h2><p>A little context before you say hello.</p></div>
      <div class="faq-list">
        <details><summary>Do I need an account?<span>+</span></summary><p>No. Complete the quick check, choose up to three interests if you like, and start looking.</p></details>
        <details><summary>How are people matched?<span>+</span></summary><p>You’ll be paired with one waiting person. We prefer a shared interest when one is available, and you can also match without one.</p></details>
        <details><summary>What if I’m not comfortable?<span>+</span></summary><p>You can leave at any time. Block &amp; leave prevents another match with that connection while both of you stay connected.</p></details>
        <details><summary>Are my messages saved?<span>+</span></summary><p>The app doesn’t save chat transcripts, and the page clears your messages when the conversation ends. Your partner can still copy or screenshot what you send. <RouterLink to="/privacy">Read about privacy</RouterLink>.</p></details>
      </div>
    </section>

    <section id="how" class="how" aria-labelledby="how-title">
      <div class="how-heading"><p class="kicker"><Waves :size="17" /> THE SIDEWAVE WAY</p><h2 id="how-title">Just three little steps.</h2></div>
      <div class="step-layout">
        <article v-for="step in steps" :key="step.number" class="step">
          <div class="step-top"><component :is="step.icon" :size="23" /><span>/ {{ step.number }}</span></div>
          <h3>{{ step.title }}</h3><p>{{ step.text }}</p>
        </article>
      </div>
      <p class="privacy-line"><LockKeyhole :size="15" /> No saved chat history. <RouterLink to="/privacy">How privacy works <ChevronRight :size="15" /></RouterLink></p>
    </section>
  </main>
</template>
