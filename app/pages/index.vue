<script setup lang="ts">
import { ArrowRight, ArrowUpRight, CirclePlay, Download, Hash, ImagePlus, LockKeyhole, MessageCircle, Send, ShieldCheck, SlidersHorizontal, Sparkles } from 'lucide-vue-next'
useStudioMeta('Sticker Studio — Make your own stickers', 'Make stickers and custom emoji from your own photos, artwork and short animations. Edit and export privately in your browser.', '')
const base = useRuntimeConfig().app.baseURL
const platforms = [
  { name: 'WhatsApp', preset: 'whatsapp-static-sticker', color: '#147742', icon: MessageCircle },
  { name: 'Telegram', preset: 'telegram-static-sticker', color: '#236e99', icon: Send },
  { name: 'Discord', preset: 'discord-static-sticker', color: '#5148b6', icon: Hash },
  { name: 'Slack', preset: 'slack-static-emoji', color: '#682867', icon: Hash },
  { name: 'Signal', preset: 'signal-static-sticker', color: '#235eba', icon: ShieldCheck },
  { name: 'Google Chat', preset: 'google-chat-static-emoji', color: '#19704c', icon: MessageCircle },
]
const steps = [
  { title: 'Add an image', body: 'Start with a photo, an illustration, or the bundled example.', icon: ImagePlus },
  { title: 'Make it yours', body: 'Choose a platform, frame your image, and add an outline or clean up the background.', icon: SlidersHorizontal },
  { title: 'Save and share', body: 'Preview the exported file, download it, then import it in your chat app.', icon: Download },
]
</script>

<template>
  <section class="shell home-hero">
    <div class="hero-copy">
      <p class="hero-kicker"><Sparkles :size="16" /> The browser sticker maker</p>
      <h1>Make it a<br><em>sticker.</em></h1>
      <p class="hero-description">Turn photos, artwork, and short clips into stickers and custom emoji for the chats you love.</p>
      <div class="flex flex-wrap gap-3 hero-actions">
        <NuxtLink class="button button-primary button-large" to="/generator/">Make a sticker <ArrowRight :size="19" /></NuxtLink>
        <NuxtLink class="button button-secondary button-large" :to="{ path: '/generator/', query: { mode: 'animation' } }"><CirclePlay :size="18" /> Convert animation</NuxtLink>
      </div>
      <p class="hero-privacy"><LockKeyhole :size="15" /> Files stay on your device</p>
    </div>
    <div class="hero-art" aria-label="An example sticker made from fox artwork">
      <div class="art-orbit art-orbit-one" aria-hidden="true"></div>
      <div class="art-orbit art-orbit-two" aria-hidden="true"></div>
      <Sparkles class="art-sparkle one" :size="43" aria-hidden="true" />
      <Sparkles class="art-sparkle two" :size="30" aria-hidden="true" />
      <div class="art-card">
        <div class="art-card-top" aria-hidden="true"><i></i><i></i><i></i><span>Sticker preview</span></div>
        <div class="art-board checkerboard">
          <img :src="base + 'examples/fox.webp'" :srcset="`${base}examples/fox-440.webp 440w, ${base}examples/fox.webp 620w`" sizes="(max-width: 540px) 230px, (max-width: 700px) 260px, 345px" alt="Orange plush fox with a white sticker outline" width="620" height="620" fetchpriority="high">
        </div>
        <div class="art-card-bottom"><span>Fox sticker</span><span>Transparent WebP</span></div>
      </div>
      <NuxtLink :to="{ path: '/generator/', query: { example: 'fox' } }" class="art-link">Try this example <ArrowUpRight :size="15" /></NuxtLink>
    </div>
  </section>
  <section class="platform-band" aria-labelledby="platform-title">
    <div class="shell platform-inner">
      <h2 id="platform-title">Choose where<br>to share it</h2>
      <div class="platform-links">
        <NuxtLink v-for="{ name, preset, color, icon } in platforms" :key="preset" :to="{ path: '/generator/', query: { preset } }">
          <span class="platform-mark" :style="{ '--platform': color }" aria-hidden="true"><component :is="icon" :size="16" /></span>{{ name }}
        </NuxtLink>
      </div>
    </div>
  </section>
  <section class="shell home-how" aria-labelledby="how-title">
    <div class="section-heading">
      <h2 id="how-title">From file to sticker</h2>
      <div class="home-section-links"><NuxtLink class="text-link" to="/batch/">Convert multiple photos <ArrowUpRight :size="17" /></NuxtLink><NuxtLink class="text-link" to="/guides/">Read platform guides <ArrowUpRight :size="17" /></NuxtLink></div>
    </div>
    <div class="how-grid">
      <article v-for="step in steps" :key="step.title" class="how-card">
        <span class="soft-icon"><component :is="step.icon" :size="23" /></span>
        <h3>{{ step.title }}</h3>
        <p>{{ step.body }}</p>
      </article>
    </div>
  </section>
</template>
