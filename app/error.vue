<script setup lang="ts">
defineProps<{ error: { statusCode: number } }>()
useSeoMeta({ title: 'Page unavailable — Sticker Studio', robots: 'noindex, nofollow' })
</script>

<template>
  <NuxtLayout>
    <section class="shell content-page">
      <h1>{{ error.statusCode === 404 ? 'Page not found' : 'Something went wrong' }}</h1>
      <p>Return to the home page or open a fresh editor.</p>
      <div class="flex flex-wrap gap-3 mt-6">
        <button class="button button-primary" @click="clearError({ redirect: '/' })">Go home</button>
        <button class="button button-secondary" @click="clearError({ redirect: '/generator/' })">Open editor</button>
      </div>
    </section>
  </NuxtLayout>
</template>
