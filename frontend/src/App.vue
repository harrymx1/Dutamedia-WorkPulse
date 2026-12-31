<script setup lang="ts">
import { computed, watch } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import { useAuthStore } from './stores/auth';
import { useDivisionsStore } from './stores/divisions';
import EnterpriseSidebar from './components/EnterpriseSidebar.vue';
import { useLayout } from './composables/useLayout';
import { useUnreadNotifications } from './composables/useUnreadNotifications';
import { getUserInitials } from './utils/initials';
import { canAccessRoute } from './router/navigation';
import { AlertTriangle, Bell, Menu } from 'lucide-vue-next';

const route = useRoute();
const auth = useAuthStore();
const divisionsStore = useDivisionsStore();
const { openSidebar } = useLayout();
const { globalUnreadCount } = useUnreadNotifications();

watch(
  () => auth.isAuthenticated,
  (loggedIn) => {
    if (loggedIn) {
      divisionsStore.fetchDivisions().catch(() => {});
    }
  },
  { immediate: true },
);

// Tampilkan Enterprise Shell 2-kolom hanya untuk pengguna login pada halaman aplikasi non-guest & non-error
const showAppShell = computed(() => {
  return auth.isAuthenticated && !route.meta.guestOnly && !route.meta.errorKind;
});

const canRaiseBlocker = computed(() => {
  return canAccessRoute('/raise-blockers', auth.user);
});

const mobileUserInitials = computed(() => {
  return getUserInitials(auth.user?.fullName, auth.user?.email);
});

const mobileUserTitle = computed(() => {
  if (!auth.user?.fullName) return 'Profil Pengguna';
  const clean = auth.user.fullName.replace(/\s*\([^)]*\)/g, '').trim();
  return `Profil: ${clean || auth.user.fullName}`;
});
</script>

<template>
  <!-- Halaman Tanpa Shell (Guest / Login, Aktivasi, Error Pages) -->
  <div v-if="!showAppShell" class="standalone-layout">
    <RouterView />
  </div>

  <!-- Enterprise Application Shell (2-Kolom: Sidebar 232px Permanen Desktop + Viewport) -->
  <div v-else class="app" data-testid="app-layout">
    <EnterpriseSidebar />
    <main class="main-viewport" data-testid="main-viewport">
      <!-- Mobile Bar (Hanya muncul di viewport <= 992px) -->
      <header class="mobile-top-header" data-testid="mobile-top-header">
        <div class="mobile-header-left">
          <button
            type="button"
            class="mobile-hamburger-btn"
            data-testid="nav-toggle"
            aria-label="Buka navigasi menu"
            @click="openSidebar"
          >
            <Menu :size="20" />
          </button>
          <div class="mobile-brand-wrap">
            <div class="mobile-brand-mark">WP</div>
            <span class="mobile-brand-title">WorkPulse</span>
          </div>
        </div>

        <div class="mobile-header-right">
          <router-link
            v-if="canRaiseBlocker"
            to="/raise-blockers"
            class="mobile-header-btn blocker-btn"
            title="Laporkan Blocker"
            aria-label="Laporkan Blocker"
            data-testid="mobile-header-raise-blocker"
          >
            <AlertTriangle :size="17" />
          </router-link>

          <router-link
            to="/notifications"
            class="mobile-header-btn"
            :title="globalUnreadCount > 0 ? `Notifikasi (${globalUnreadCount} belum dibaca)` : 'Notifikasi'"
            :aria-label="globalUnreadCount > 0 ? `Notifikasi (${globalUnreadCount} belum dibaca)` : 'Notifikasi'"
            data-testid="mobile-header-notifications"
          >
            <Bell :size="17" />
            <span
              v-if="globalUnreadCount > 0"
              class="mobile-notif-badge"
              data-testid="mobile-header-notif-badge"
            >
              {{ globalUnreadCount > 99 ? '99+' : globalUnreadCount }}
            </span>
          </router-link>

          <router-link
            to="/profile"
            class="mobile-header-avatar"
            :title="mobileUserTitle"
            aria-label="Profil Pengguna"
            data-testid="mobile-header-profile-avatar"
          >
            <span>{{ mobileUserInitials }}</span>
          </router-link>
        </div>
      </header>

      <RouterView />
    </main>
  </div>
</template>

<style>
/* Reset & Enterprise Grid Shell */
.standalone-layout {
  min-height: 100vh;
  width: 100%;
}

.app {
  min-height: 100vh;
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  background: var(--color-canvas, #F7FAF9);
}

.main-viewport {
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background: var(--color-canvas, #F7FAF9);
}

.mobile-top-header {
  display: none;
}

/* Pada Desktop (>= 993px), sembunyikan brand-badge dan brand-title duplikat di topbar view karena sudah ada di sidebar */
@media (min-width: 993px) {
  .app .topbar .brand-badge,
  .app .topbar .brand-title {
    display: none !important;
  }
}

@media (max-width: 992px) {
  .app {
    grid-template-columns: 1fr;
  }

  .mobile-top-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    height: 56px;
    padding: 0 16px;
    background: #FFFFFF;
    border-bottom: 1px solid var(--color-border-subtle, #DCE7E2);
    position: sticky;
    top: 0;
    z-index: 40;
    flex-shrink: 0;
  }

  .mobile-header-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .mobile-header-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .mobile-hamburger-btn {
    background: transparent;
    border: 1px solid var(--color-border-subtle, #DCE7E2);
    border-radius: 8px;
    width: 36px;
    height: 36px;
    padding: 0;
    color: var(--color-text-primary, #0E211B);
    display: grid;
    place-items: center;
    cursor: pointer;
    flex-shrink: 0;
  }

  .mobile-brand-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .mobile-brand-mark {
    width: 26px;
    height: 26px;
    border-radius: 6px;
    background: var(--color-brand-primary, #00674D);
    color: #FFFFFF;
    font-size: 11px;
    font-weight: 800;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .mobile-brand-title {
    font-weight: 800;
    font-size: 15px;
    color: var(--color-brand-primary, #00674D);
    white-space: nowrap;
  }

  .mobile-header-btn {
    position: relative;
    width: 36px;
    height: 36px;
    border-radius: 8px;
    border: 1px solid var(--color-border-subtle, #DCE7E2);
    background: var(--color-surface, #FFFFFF);
    color: var(--color-text-secondary, #5C6E68);
    display: grid;
    place-items: center;
    text-decoration: none;
    cursor: pointer;
    transition: all 0.15s ease;
    flex-shrink: 0;
  }

  .mobile-header-btn:hover {
    background: var(--color-surface-subtle, #EFF5F2);
    color: var(--color-brand-primary, #00674D);
    border-color: #A7F3D0;
  }

  .mobile-header-btn.blocker-btn {
    background: #FEF2F2;
    border-color: #FCA5A5;
    color: #B91C1C;
  }

  .mobile-header-btn.blocker-btn:hover {
    background: #DC2626;
    border-color: #DC2626;
    color: #FFFFFF;
  }

  .mobile-notif-badge {
    position: absolute;
    top: -5px;
    right: -5px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: #DC2626;
    color: #FFFFFF;
    font-size: 10px;
    font-weight: 800;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 2px solid #FFFFFF;
    box-shadow: 0 1px 3px rgba(220, 38, 38, 0.35);
    pointer-events: none;
  }

  .mobile-header-avatar {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: #CCFBF1;
    color: var(--color-brand-primary, #00674D);
    font-weight: 800;
    font-size: 13px;
    display: grid;
    place-items: center;
    text-decoration: none;
    cursor: pointer;
    user-select: none;
    flex-shrink: 0;
  }
}

@media print {
  .app {
    display: block !important;
    background: #FFFFFF !important;
  }
  .sidebar-wrapper,
  .mobile-top-header {
    display: none !important;
  }
  .main-viewport {
    background: #FFFFFF !important;
    min-height: auto !important;
  }
}
</style>
