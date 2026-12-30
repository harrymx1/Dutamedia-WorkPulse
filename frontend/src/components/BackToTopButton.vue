<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { ArrowUp } from 'lucide-vue-next';

function getVerticalScrollOffset(): number {
  if (typeof window === 'undefined') return 0;
  return Math.max(
    window.scrollY ?? 0,
    window.pageYOffset ?? 0,
    document.documentElement?.scrollTop ?? 0,
    document.body?.scrollTop ?? 0,
  );
}

const isVisible = ref(getVerticalScrollOffset() > 0);

function updateVisibility() {
  isVisible.value = getVerticalScrollOffset() > 0;
}

function scrollToTop() {
  if (typeof window === 'undefined') return;
  try {
    if (typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  } catch {
    if (document.documentElement) {
      document.documentElement.scrollTop = 0;
    }
  }
}

onMounted(() => {
  updateVisibility();
  window.addEventListener('scroll', updateVisibility, { passive: true });
  window.addEventListener('resize', updateVisibility, { passive: true });
});

onUnmounted(() => {
  window.removeEventListener('scroll', updateVisibility);
  window.removeEventListener('resize', updateVisibility);
});
</script>

<template>
  <Transition name="back-to-top-fade">
    <button
      v-if="isVisible"
      type="button"
      class="back-to-top-btn"
      data-testid="btn-back-to-top"
      aria-label="Kembali ke bagian atas halaman"
      title="Kembali ke bagian atas halaman"
      @click="scrollToTop"
    >
      <ArrowUp :size="16" :stroke-width="2.25" />
      <span>Ke Atas</span>
    </button>
  </Transition>
</template>

<style scoped>
.back-to-top-btn {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 60;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--color-brand-primary, #0f6b50);
  background: var(--color-surface, #ffffff);
  color: var(--color-brand-primary, #0f6b50);
  font-size: 13px;
  font-weight: 700;
  font-family: inherit;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(14, 33, 27, 0.14);
  transition: background-color 0.16s ease, color 0.16s ease, transform 0.16s ease, box-shadow 0.16s ease;
}

.back-to-top-btn:hover {
  background: var(--color-brand-primary, #0f6b50);
  color: #ffffff;
  transform: translateY(-2px);
  box-shadow: 0 8px 22px rgba(15, 107, 80, 0.24);
}

.back-to-top-btn:focus-visible {
  outline: 2px solid var(--color-brand-primary, #0f6b50);
  outline-offset: 2px;
}

.back-to-top-fade-enter-active,
.back-to-top-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.back-to-top-fade-enter-from,
.back-to-top-fade-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (max-width: 640px) {
  .back-to-top-btn {
    right: 16px;
    bottom: calc(26px + env(safe-area-inset-bottom, 0px));
    width: 40px;
    height: 40px;
    padding: 0;
    justify-content: center;
  }

  .back-to-top-btn span {
    display: none;
  }
}
</style>
