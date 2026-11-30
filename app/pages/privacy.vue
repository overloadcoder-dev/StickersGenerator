<script setup lang="ts">
useStudioMeta('Privacy — Sticker Studio', 'See how Sticker Studio handles your files, exports, and appearance settings.', 'privacy/')
</script>

<template>
  <section class="shell content-page">
    <h1>Privacy</h1>
    <p>Your files stay in your browser while you edit and export.</p>
    <div class="prose-block">
      <h2>Files and project state</h2>
      <p>Sticker Studio keeps your active source, edit history, preview, and exports in memory. If you use Save draft, your browser keeps a copy of that source and its current settings. Saved drafts and custom presets stay in this browser. Delete them from Project or clear the site’s browser data.</p>
      <p>Download saves a file to your device. If you choose Share, your device passes the selected export to the destination you choose.</p>
      <h2>Site requests</h2>
      <p>The site loads application code and any examples you open from its host. Animation loads the local processing engine when you start an export. The editor does not send media or filenames with those requests. The hosting provider may log ordinary page requests.</p>
      <p>Optional offline access saves application pages, code, and built-in examples on this device. You can remove those assets from Project.</p>
      <h2>Appearance preferences</h2>
      <p>Your light or dark setting may be saved in your browser’s local storage. The editor works if the browser blocks that storage.</p>
    </div>
  </section>
</template>
