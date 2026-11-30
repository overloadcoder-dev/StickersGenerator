<script setup lang="ts">
useStudioMeta('Sticker editor — Sticker Studio', 'Frame, edit, and export an image or short animation without uploading your file.', 'generator/')
</script>

<template>
  <div class="shell studio-page">
    <div class="editor-heading">
      <h1>Sticker editor</h1>
      <p>Make a sticker or custom emoji from a file on your device.</p>
    </div>
    <StickerWorkspace />
  </div>
</template>
