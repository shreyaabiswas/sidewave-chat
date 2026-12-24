<script setup>
import { Activity, ArrowUpRight } from '@lucide/vue'
</script>

<template>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <RouterLink class="brand" to="/" aria-label="Sidewave home">
        <span class="brand-mark"><Activity :size="19" :stroke-width="2.6" /></span>
        <span>sidewave<span class="brand-period">.</span></span>
      </RouterLink>
      <nav class="main-nav" aria-label="Main navigation">
        <RouterLink :to="{ path: '/', hash: '#how' }">How it works</RouterLink>
        <RouterLink to="/terms">Ground rules</RouterLink>
      </nav>
      <RouterLink class="header-cta" :to="{ path: '/', hash: '#station' }">
        Go to lobby <ArrowUpRight :size="15" />
      </RouterLink>
    </div>
  </header>

  <RouterView />

  <footer class="site-footer">
    <div class="wrap footer-inner">
      <RouterLink class="brand footer-brand" to="/" aria-label="Sidewave home">
        <span class="brand-mark"><Activity :size="17" :stroke-width="2.6" /></span>
        <span>sidewave<span class="brand-period">.</span></span>
      </RouterLink>
      <p>Good conversations happen by chance.</p>
      <nav aria-label="Footer navigation">
        <RouterLink to="/terms">Terms</RouterLink>
        <RouterLink to="/privacy">Privacy</RouterLink>
      </nav>
    </div>
  </footer>
</template>
