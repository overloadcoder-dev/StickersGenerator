<script setup lang="ts">
useStudioMeta('About — Sticker Studio', 'Learn what Sticker Studio can make and how the browser-based editor works.', 'about/')
</script>

<template>
  <section class="shell content-page">
    <h1>About Sticker Studio</h1>
    <p>A small browser editor for turning images and short clips into stickers and custom emoji.</p>
    <div class="prose-block">
      <h2>What you can make</h2>
      <p>Frame, rotate, or clean up a single photo, then export a PNG, WebP, or JPEG. The animation editor can export looping GIF or APNG for supported destinations. WhatsApp animated WebP and Telegram VP9 video are currently unavailable while verification is improved.</p>
      <h2>What happens to your file</h2>
      <p>The editor processes your file in this browser. Download the finished image before leaving the page if you want to keep it. Your project and edit history live in memory.</p>
      <h2>Browser and file limits</h2>
      <p>Photo imports are capped at 25 MB. Motion imports are capped at 20 MB on touch-first devices and 40 MB elsewhere, and clips are limited to 10 seconds. Maximum source dimensions are 4096 px per side. Available image encoders and video decoders depend on your browser.</p>
      <NuxtLink class="text-link" to="/generator/">Open the editor</NuxtLink>
    </div>
  </section>
</template>
