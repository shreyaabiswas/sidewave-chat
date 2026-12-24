import { createApp, nextTick } from 'vue'
import { pageMeta } from '../shared/seo.js'
import { createRouter, createWebHistory } from 'vue-router'
import '@fontsource-variable/manrope/wght.css'
import '@fontsource-variable/space-grotesk/wght.css'
import 'rootcap/widget'
import './assets/main.scss'
import App from './App.vue'
import Home from './Home.vue'
import InfoPage from './InfoPage.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: Home, meta: { title: 'A little more human' } },
    { path: '/terms', component: InfoPage, meta: { title: 'Terms of Service' } },
    { path: '/privacy', component: InfoPage, meta: { title: 'Privacy' } },
    { path: '/error', component: InfoPage, meta: { title: 'Something went wrong' } },
    { path: '/:pathMatch(.*)*', component: InfoPage, meta: { title: 'Page not found' } },
  ],
  async scrollBehavior(to, from, saved) {
    if (to.path !== from.path) {
      await nextTick()
      document.getElementById('main')?.focus({ preventScroll: true })
    }
    if (saved) return saved
    if (to.hash) {
      await nextTick()
      return { el: document.getElementById(to.hash.slice(1)) ?? 'main', top: 24 }
    }
    return { top: 0 }
  },
})

router.afterEach((to) => {
  const meta = pageMeta[to.path.toLowerCase().replace(/\/$/, '') || '/'] ?? pageMeta.notFound
  document.title = meta.title
  for (const [selector, value] of [
    ['meta[name="description"]', meta.description],
    ['meta[property="og:title"]', meta.title],
    ['meta[property="og:description"]', meta.description],
    ['meta[name="twitter:title"]', meta.title],
    ['meta[name="twitter:description"]', meta.description],
    ['meta[name="robots"]', meta.noindex ? 'noindex, follow' : 'index, follow'],
  ]) document.querySelector(selector)?.setAttribute('content', value)
})
const app = createApp(App)
app.config.errorHandler = (error) => {
  console.error(error)
  if (router.currentRoute.value.path !== '/error') void router.replace('/error')
}
app.use(router).mount('#app')
