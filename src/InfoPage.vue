<script setup>
import { useRoute } from 'vue-router'
import { ArrowLeft, FileText, ShieldCheck, Radio } from '@lucide/vue'

const route = useRoute()
</script>

<template>
  <main id="main" class="wrap info-page" tabindex="-1">
    <RouterLink class="back-link" to="/"><ArrowLeft :size="17" /> Back to the lobby</RouterLink>

    <article v-if="route.path.toLowerCase().replace(/\/$/, '') === '/terms'" class="document">
      <div class="document-icon"><FileText :size="25" /></div>
      <p class="kicker">THE GROUND RULES</p>
      <h1>Terms of Service</h1>
      <p class="document-intro">Sidewave is a place to talk to someone new. Keep it kind, consensual, and safe.</p>
      <h2>Who can join</h2>
      <p>You must be at least 18 to use Sidewave. By entering the lobby, you agree to these terms.</p>
      <h2>How to treat others</h2>
      <p>Do not harass, threaten, impersonate, scam, or share someone’s personal information. Sexual content, hate speech, and illegal activity are not allowed. Do not use automation to spam or interfere with the service.</p>
      <h2>Respect the person on the other side</h2>
      <p>Start with a friendly hello and respect a person’s boundaries. Don’t pressure anyone to share photos, contact details, or information they’d rather keep private.</p>
      <h2>Leave whenever you need to</h2>
      <p>You can leave a chat at any time. Use Block &amp; leave to stop being paired with that person while both connections stay open. Sidewave has no live moderation or emergency response.</p>
      <h2>Use the service fairly</h2>
      <p>Use your own browser to join, and don’t try to disrupt conversations, bypass the check before searching, or interfere with the service for other people.</p>
      <h2>What to expect</h2>
      <p>Matches and uninterrupted service are not guaranteed. Other people may copy anything you send, so avoid sharing contact details, passwords, or other sensitive information.</p>
      <RouterLink class="back-link" to="/privacy">Read the Privacy notice <span aria-hidden="true">↗</span></RouterLink>
    </article>

    <article v-else-if="route.path.toLowerCase().replace(/\/$/, '') === '/privacy'" class="document">
      <div class="document-icon"><ShieldCheck :size="25" /></div>
      <p class="kicker">THE PRIVACY NOTES</p>
      <h1>Privacy</h1>
      <p class="document-intro">You don’t need to give Sidewave your name, email address, or phone number to chat.</p>
      <h2>What the app handles</h2>
      <p>The app uses short-lived connection IDs, your selected interests, and temporary matchmaking and blocking state. A spam check runs on the same service to discourage automated requests. The server temporarily uses network addresses to limit verification requests.</p>
      <h2>While you’re looking</h2>
      <p>Your chosen interests help find a shared topic when another waiting visitor has picked one too. You may still be matched without a shared interest. You can cancel your search at any time.</p>
      <h2>What happens to messages</h2>
      <p>Messages are encrypted in your browser and decrypted by your chat partner’s browser. The server relays ciphertext without saving a transcript. Your chat is cleared from the page when you leave or lose the connection. Your partner can still copy or screenshot messages.</p>
      <h2>Check your connection</h2>
      <p>The server introduces anonymous chat partners and could substitute encryption keys. To check that your connection has not been intercepted, compare the full security code shown in your chats through a separate trusted channel. A matching code does not establish who the other person is. The website supplies the app code, so you also need to trust the service operator. The server can still see connection details, interests, message timing and size, and typing activity.</p>
      <h2>When you leave</h2>
      <p>Your browser clears the conversation from the page when you leave or disconnect. Blocking applies to the current connections and is cleared when either person disconnects.</p>
      <h2>Storage and hosting</h2>
      <p>The app does not set tracking cookies, load third-party analytics, or store chat history in your browser. The hosting provider may process and log network and request details as part of running the service.</p>
      <RouterLink class="back-link" to="/terms">Read the Terms of Service <span aria-hidden="true">↗</span></RouterLink>
    </article>

    <article v-else class="document status-document">
      <div class="document-icon"><Radio :size="26" /></div>
      <p class="kicker">{{ route.path.toLowerCase().replace(/\/$/, '') === '/error' ? 'SIGNAL INTERRUPTED' : '404 / LOST FREQUENCY' }}</p>
      <h1>{{ route.meta.title }}</h1>
      <p class="document-intro">{{ route.path.toLowerCase().replace(/\/$/, '') === '/error' ? 'Give it another try from the lobby. If the problem keeps happening, try again later.' : 'There’s nobody on this frequency. Head back to the lobby to find a conversation.' }}</p>
      <div class="status-help">
        <h2>{{ route.path.toLowerCase().replace(/\/$/, '') === '/error' ? 'Try getting back on the same page.' : 'Looking for somewhere to start?' }}</h2>
        <p>{{ route.path.toLowerCase().replace(/\/$/, '') === '/error' ? 'Check your connection, return to the lobby, and try the check again. A fresh page can help if your connection was interrupted.' : 'Head to the lobby for a conversation, or get to know the ground rules and privacy notes first.' }}</p>
        <div class="status-links"><RouterLink to="/terms">Ground rules ↗</RouterLink><RouterLink to="/privacy">Privacy notes ↗</RouterLink></div>
      </div>
      <RouterLink class="button button-ink" to="/">Go to the lobby <ArrowLeft :size="17" /></RouterLink>
    </article>
  </main>
</template>
