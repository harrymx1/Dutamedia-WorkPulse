import { ref } from 'vue';
import { apiClient } from '../api/client';
import {
  BLOCKER_IMPACT_OPTIONS,
  BLOCKER_TYPE_GROUPS,
  type BlockerImpactOption,
  type BlockerTypeGroup,
  syncDynamicBlockerTaxonomy,
} from '../utils/blockerStatus';

interface PublicTaxonomyResponse {
  groups: BlockerTypeGroup[];
  impacts: BlockerImpactOption[];
  allCategoryMeta?: Record<string, { code: string; name: string; examples?: string }>;
  allImpactMeta?: Record<
    string,
    { code: string; name: string; meaning?: string; examples?: string }
  >;
}

const blockerTypeGroups = ref<ReadonlyArray<BlockerTypeGroup>>(BLOCKER_TYPE_GROUPS);
const blockerImpactOptions = ref<ReadonlyArray<BlockerImpactOption>>(BLOCKER_IMPACT_OPTIONS);
const taxonomyLoaded = ref(false);
const taxonomyVersion = ref(0);
let inflightPromise: Promise<void> | null = null;

export function useBlockerTaxonomy() {
  async function loadBlockerTaxonomy(force = false): Promise<void> {
    if (taxonomyLoaded.value && !force) return;
    if (inflightPromise && !force) return inflightPromise;

    inflightPromise = (async () => {
      try {
        const res = await apiClient<PublicTaxonomyResponse>('/blockers/taxonomy');
        if (res.data) {
          if (Array.isArray(res.data.groups) && res.data.groups.length > 0) {
            blockerTypeGroups.value = res.data.groups;
          }
          if (Array.isArray(res.data.impacts) && res.data.impacts.length > 0) {
            blockerImpactOptions.value = res.data.impacts;
          }
          syncDynamicBlockerTaxonomy({
            allCategoryMeta: res.data.allCategoryMeta,
            allImpactMeta: res.data.allImpactMeta,
          });
          taxonomyLoaded.value = true;
          taxonomyVersion.value += 1;
        }
      } catch {
        // Fallback aman ke kamus baku 16 kategori & 9 dampak
      } finally {
        inflightPromise = null;
      }
    })();

    return inflightPromise;
  }

  return {
    blockerTypeGroups,
    blockerImpactOptions,
    taxonomyLoaded,
    taxonomyVersion,
    loadBlockerTaxonomy,
  };
}
