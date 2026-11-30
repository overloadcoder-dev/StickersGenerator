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
  { title: 'Add a file', body: 'Choose a photo, illustration, or short clip. You can also start with the fox example.', icon: ImagePlus },
  { title: 'Edit and preview', body: 'Choose a platform preset, then frame your image, clean up its background, or trim your clip.', icon: SlidersHorizontal },
  { title: 'Download and share', body: 'Check your export, download it, and follow the import guide for your chat app.', icon: Download },
]
</script>

<template>
  <section class="shell home-hero">
    <div class="hero-copy">
      <h1>Make it a<br><em>sticker.</em></h1>
      <p class="hero-description">Turn photos, artwork, and short clips into stickers and custom emoji for your favorite chat apps.</p>
      <div class="flex flex-wrap gap-3 hero-actions">
        <NuxtLink class="button button-primary button-large" to="/generator/">Make a sticker <ArrowRight :size="19" /></NuxtLink>
        <NuxtLink class="button button-secondary button-large" :to="{ path: '/generator/', query: { mode: 'animation' } }"><CirclePlay :size="18" /> Convert animation</NuxtLink>
      </div>
      <p class="hero-privacy"><LockKeyhole :size="15" /> Files stay on your device</p>
    </div>
    <div class="hero-art">
      <div class="art-orbit art-orbit-one" aria-hidden="true"></div>
      <div class="art-orbit art-orbit-two" aria-hidden="true"></div>
      <Sparkles class="art-sparkle one" :size="43" aria-hidden="true" />
      <Sparkles class="art-sparkle two" :size="30" aria-hidden="true" />
      <figure class="art-card">
        <div class="art-board checkerboard">
          <img :src="base + 'examples/fox.webp'" :srcset="`${base}examples/fox-440.webp 440w, ${base}examples/fox.webp 620w`" sizes="(max-width: 540px) 230px, (max-width: 700px) 260px, 345px" alt="Orange plush fox with a white sticker outline" width="620" height="620" fetchpriority="high">
        </div>
        <figcaption class="art-card-caption"><span>Fox sticker</span><span>Transparent WebP</span></figcaption>
      </figure>
      <NuxtLink :to="{ path: '/generator/', query: { example: 'fox' } }" class="art-link">Try this example <ArrowUpRight :size="15" /></NuxtLink>
    </div>
  </section>
  <section class="platform-band" aria-labelledby="platform-title">
    <div class="shell platform-inner">
      <h2 id="platform-title">Choose where to share it</h2>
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
