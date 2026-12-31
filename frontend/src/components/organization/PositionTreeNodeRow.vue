<script setup lang="ts">
import { ref } from 'vue';
import type { OrganizationPositionItem } from '../../stores/positions';
import {
  Plus,
  Pencil,
  Trash2,
  Power,
  UserPlus,
  Users,
  ChevronDown,
  ChevronRight,
} from 'lucide-vue-next';

defineOptions({ name: 'PositionTreeNodeRow' });

const props = defineProps<{
  node: OrganizationPositionItem;
  depth?: number;
}>();

const emit = defineEmits<{
  (e: 'add-child', pos: OrganizationPositionItem): void;
  (e: 'fill-position', pos: OrganizationPositionItem): void;
  (e: 'edit', pos: OrganizationPositionItem): void;
  (e: 'deactivate', pos: OrganizationPositionItem): void;
  (e: 'reactivate', pos: OrganizationPositionItem): void;
  (e: 'delete', pos: OrganizationPositionItem): void;
}>();

const showHolders = ref(false);

const ROLE_LABELS: Record<string, string> = {
  EMPLOYEE: 'Karyawan',
  SUPERVISOR: 'Supervisor',
  HEAD: 'Kepala Divisi',
  PROJECT_MANAGER: 'Manajer Proyek',
  HRGA: 'HRGA',
  CEO_MANAGEMENT: 'Direktur / CEO',
  SYSTEM_ADMIN: 'Admin Sistem',
};

function formatRole(role: string): string {
  return ROLE_LABELS[role] || role;
}
</script>

<template>
  <div class="tree-node-wrap" :style="{ '--node-depth': Math.min(props.depth || 0, 5) }">
    <div
      class="pos-card"
      :class="{
        'pos-vacant': node.holderCount === 0 && node.isActive,
        'pos-inactive': !node.isActive,
      }"
      :data-testid="`position-tree-node-${node.code}`"
    >
      <div class="pos-main">
        <div class="pos-title-row">
          <strong class="pos-title">{{ node.title }}</strong>
          <span class="div-pill">{{ node.divisionName }}</span>
          <span class="role-pill">{{ formatRole(node.defaultRole) }}</span>
          <span v-if="!node.isActive" class="inactive-pill">Nonaktif</span>
        </div>

        <div class="pos-occupancy-row">
          <template v-if="node.holderCount === 0">
            <span class="occ-pill vacant">Belum Terisi</span>
            <span
              v-if="node.temporaryHandlers.length > 0"
              class="temp-handler-note"
              data-testid="temp-handler-note"
            >
              Ditangani sementara oleh:
              <strong>{{ node.temporaryHandlers.map((h) => h.fullName).join(', ') }}</strong>
            </span>
          </template>

          <template v-else-if="node.holderCount === 1">
            <span class="occ-pill filled">
              Terisi — {{ node.holders[0].fullName }}
              <em v-if="node.holders[0].status === 'INVITED'" class="invited-tag">
                (Belum Aktivasi)
              </em>
            </span>
          </template>

          <template v-else>
            <button
              type="button"
              class="occ-pill filled clickable"
              @click="showHolders = !showHolders"
            >
              <Users :size="13" />
              <span>Terisi ({{ node.holderCount }} orang)</span>
              <ChevronDown v-if="showHolders" :size="13" />
              <ChevronRight v-else :size="13" />
            </button>
          </template>
        </div>

        <div v-if="showHolders && node.holderCount > 1" class="holders-drawer">
          <div v-for="h in node.holders" :key="h.assignmentId" class="holder-item">
            <span class="holder-name">{{ h.fullName }}</span>
            <span v-if="h.status === 'INVITED'" class="invited-tag">(Belum Aktivasi)</span>
            <span class="holder-email">{{ h.email }}</span>
          </div>
        </div>
      </div>

      <div class="pos-actions">
        <button
          v-if="node.isActive"
          type="button"
          class="btn-xs btn-fill"
          :data-testid="`btn-fill-position-${node.code}`"
          @click="emit('fill-position', node)"
        >
          <UserPlus :size="13" />
          <span>{{ node.holderCount === 0 ? 'Isi Posisi' : 'Tambah Pengisi' }}</span>
        </button>

        <button
          v-if="node.isActive"
          type="button"
          class="btn-xs btn-ghost"
          :data-testid="`btn-add-child-${node.code}`"
          @click="emit('add-child', node)"
        >
          <Plus :size="13" />
          <span>Bawahan</span>
        </button>

        <button
          type="button"
          class="btn-xs btn-ghost"
          :data-testid="`btn-edit-position-${node.code}`"
          @click="emit('edit', node)"
        >
          <Pencil :size="13" />
          <span>Ubah</span>
        </button>

        <button
          v-if="node.isActive"
          type="button"
          class="btn-xs btn-amber"
          :disabled="!node.canDeactivate"
          :title="node.canDeactivate ? 'Nonaktifkan posisi' : node.deactivateBlockReasons.join(' · ')"
          :data-testid="`btn-deactivate-position-${node.code}`"
          @click="emit('deactivate', node)"
        >
          <Power :size="13" />
        </button>

        <button
          v-else
          type="button"
          class="btn-xs btn-green"
          title="Aktifkan kembali posisi"
          @click="emit('reactivate', node)"
        >
          <Power :size="13" />
        </button>

        <button
          type="button"
          class="btn-xs btn-danger"
          :disabled="!node.canDelete"
          :title="node.canDelete ? 'Hapus permanen posisi' : node.deleteBlockReasons.join(' · ')"
          :data-testid="`btn-delete-position-${node.code}`"
          @click="emit('delete', node)"
        >
          <Trash2 :size="13" />
        </button>
      </div>
    </div>

    <div v-if="node.children && node.children.length > 0" class="tree-children">
      <PositionTreeNodeRow
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :depth="(props.depth || 0) + 1"
        @add-child="emit('add-child', $event)"
        @fill-position="emit('fill-position', $event)"
        @edit="emit('edit', $event)"
        @deactivate="emit('deactivate', $event)"
        @reactivate="emit('reactivate', $event)"
        @delete="emit('delete', $event)"
      />
    </div>
  </div>
</template>

<style scoped>
.tree-node-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.tree-children {
  margin-left: 22px;
  padding-left: 14px;
  border-left: 2px solid #D6E4DF;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pos-card {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  background: #FFFFFF;
  border: 1px solid var(--color-border-subtle, #DCE7E2);
  border-radius: 10px;
}
.pos-card.pos-vacant {
  background: #FFFDF7;
  border-color: #FDE68A;
}
.pos-card.pos-inactive {
  opacity: 0.72;
  background: #F8FAFC;
}
.pos-main {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  flex: 1;
}
.pos-title-row {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.pos-title {
  font-size: 14px;
  color: var(--color-text-primary, #0E211B);
}
.div-pill {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: #EFF5F2;
  color: #00674D;
}
.role-pill {
  font-size: 11.5px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: #F1F5F9;
  color: #334155;
}
.inactive-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background: #E2E8F0;
  color: #475569;
}
.pos-occupancy-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.occ-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid transparent;
}
.occ-pill.filled {
  background: #ECFDF5;
  color: #065F46;
  border-color: #A7F3D0;
}
.occ-pill.vacant {
  background: #FEF3C7;
  color: #92400E;
  border-color: #FCD34D;
}
.occ-pill.clickable {
  cursor: pointer;
}
.invited-tag {
  font-style: normal;
  font-size: 11.5px;
  font-weight: 700;
  color: #B45309;
  margin-left: 3px;
}
.temp-handler-note {
  font-size: 12px;
  color: #5C6E68;
}
.holders-drawer {
  margin-top: 4px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #F7FAF9;
  border: 1px solid #E2ECE8;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.holder-item {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12.5px;
}
.holder-name {
  font-weight: 600;
  color: #0E211B;
}
.holder-email {
  color: #5C6E68;
  font-size: 12px;
}
.pos-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  flex-shrink: 0;
}
.btn-xs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 29px;
  padding: 0 9px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}
.btn-xs:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.btn-fill {
  background: #ECFDF5;
  border-color: #6EE7B7;
  color: #00674D;
}
.btn-ghost {
  background: #FFFFFF;
  border-color: #DCE7E2;
  color: #0E211B;
}
.btn-amber {
  background: #FFFBEB;
  border-color: #FCD34D;
  color: #92400E;
}
.btn-green {
  background: #ECFDF5;
  border-color: #6EE7B7;
  color: #065F46;
}
.btn-danger {
  background: #FEF2F2;
  border-color: #FCA5A5;
  color: #B91C1C;
}
@media (max-width: 768px) {
  .pos-card {
    flex-direction: column;
  }
  .tree-children {
    margin-left: 12px;
    padding-left: 10px;
  }
}
</style>
